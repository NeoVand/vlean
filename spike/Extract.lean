/-
Visual Lean extraction spike.

Usage (from `spike/`):  lake exe extract <file.lean> [out.json] [--no-tagged] [--type-depth N]
                          [--no-goal-skeleton] [--tower] [--decl NAME]...

Elaborates <file.lean> with Lean's own frontend in the project's environment
(LEAN_PATH as set by `lake exe`), then walks the resulting InfoTrees and writes
JSON (compact schema, see README): tables of goals, hypotheses and constants,
every TacticInfo node ("tactic steps") with goal ids, step anatomy and Lean's own
goal diff, and the TermInfo of selected terms ("term steps"). Nothing is
reconstructed: every string is produced by `ppExpr` (or the infoview's
`goalToInteractive`) in the local and metavariable context that Lean recorded for
that node. The only heuristic output is marked `heuristic: true`.

By default every goal target also gets the subexpression spans of `ppExprTagged` (the
infoview's interactive rendering): `[start, end)` codepoint offsets plus the `SubExpr.Pos`
of the subterm, and typed spans saying what each printed piece is (also for hypotheses).
`--no-tagged` turns both off. Schema `vlean-spike/3`; see the README for every field.
-/
import Lean

open Lean Elab Meta

namespace VLean

/-! ## Positions -/

/-- `[startLine, startCol, startByte, stopLine, stopCol, stopByte]`; lines 1-based,
columns 0-based in Unicode codepoints, bytes 0-based UTF-8 offsets. -/
structure Range where
  sl : Nat
  sc : Nat
  sb : Nat
  el : Nat
  ec : Nat
  eb : Nat
  deriving Inhabited

instance : ToJson Range := ⟨fun r => toJson #[r.sl, r.sc, r.sb, r.el, r.ec, r.eb]⟩

def mkRange (fm : FileMap) (s e : String.Pos.Raw) : Range :=
  let p := fm.toPosition s
  let q := fm.toPosition e
  { sl := p.line, sc := p.column, sb := s.byteIdx, el := q.line, ec := q.column, eb := e.byteIdx }

/-- Range of a syntax node, including synthetic positions. -/
def stxRange? (fm : FileMap) (stx : Syntax) : Option Range := do
  let s ← stx.getPos? (canonicalOnly := false)
  let e ← stx.getTailPos? (canonicalOnly := false)
  return mkRange fm s e

def isOriginalStx (stx : Syntax) : Bool :=
  match stx.getHeadInfo with
  | .original .. => true
  | _ => false

/-! ## Profiling -/

initialize profRef : IO.Ref (PersistentHashMap String (Nat × Nat)) ← IO.mkRef {}

/-- Accumulate wall time (and call count) of `x` under `k`. -/
@[inline] def timed {m α} [Monad m] [MonadLiftT BaseIO m] (k : String) (x : m α) : m α := do
  let t0 ← (IO.monoNanosNow : BaseIO Nat)
  let r ← x
  let t1 ← (IO.monoNanosNow : BaseIO Nat)
  (profRef.modify fun h => h.insert k (match h.find? k with
    | some (t, n) => (t + (t1 - t0), n + 1) | none => (t1 - t0, 1)) : BaseIO Unit)
  return r

/-! ## Options -/

structure Config where
  tagged : Bool := true          -- `targetSpans` and the typed spans (`*Terms`)
  typeDepth : Nat := 8           -- typed spans: print the type of subterms nested at most this deep
  goalSkeleton : Bool := true    -- `targetSkeleton` on goals
  tower : Bool := false
  decls : Array Name := #[]      -- `--decl` filter (empty: everything)
  cache : Bool := true           -- print each goal/hypothesis/term once (env `VLEAN_NOCACHE` turns off)
  -- how a function applied to its argument prints (round 10c): `source` (the default): the way
  -- this file writes it, `f x` for a constant the file applies in function form more often than
  -- with the dot (`sourceForms`), Lean's default (`x.f` where Lean uses it) for every other one;
  -- `dot` (env `VLEAN_DOT_FORM`, and under `VLEAN_INFOVIEW_CHECK`): Lean's default everywhere;
  -- `function` (env `VLEAN_FUNCTION_FORM`): `pp.fieldNotation.generalized` off everywhere
  form : String := "source"
  -- library statements printed in their own namespace opened in the file's scope (round 10b;
  -- env `VLEAN_LIBRARY_SCOPE`); by default the file's scope alone, as the goals beside them
  libraryScope : Bool := false
  deriving Inhabited

initialize configRef : IO.Ref Config ← IO.mkRef {}

/-- Cache lookup (always a miss when caching is off, to check that caching changes nothing). -/
def lookup {κ α} [BEq κ] [Hashable κ] (r : IO.Ref (PersistentHashMap κ α)) (k : κ) : BaseIO (Option α) := do
  if (← configRef.get).cache then return (← r.get).find? k else return none

/-! ## Rendering helpers -/

/-- A binder name as the infoview shows it: hygienic names get a `✝`. -/
def displayName (n : Name) : String :=
  if n.hasMacroScopes then toString n.eraseMacroScopes ++ "✝" else toString n

/-- Round 10c: the constants this file applies in function form more often than with the dot
(`sourceForms`); set before anything is printed. -/
initialize functionFormRef : IO.Ref (Std.HashSet Name) ← IO.mkRef {}

/-- The positions of `e` at which a function applied prints as a function
(`pp.fieldNotation.generalized` false there): the applications, every node of the application
spine, whose head constant is in `fs`. Positions are those of the delaborator (`SubExpr.Pos`:
function 0, argument 1, binder domain 0, body 1, let type, value, body 0, 1, 2, a projection's
structure 0, metadata transparent). -/
partial def functionFormPositions (fs : Std.HashSet Name) (e : Expr) :
    PrettyPrinter.Delaborator.OptionsPerPos :=
  let off : Options := ({} : Options).set `pp.fieldNotation.generalized false
  let rec go (e : Expr) (pos : SubExpr.Pos) (acc : PrettyPrinter.Delaborator.OptionsPerPos) :
      PrettyPrinter.Delaborator.OptionsPerPos :=
    match e with
    | .app f a =>
      let acc := match e.getAppFn.consumeMData with
        | .const c _ => if fs.contains c then acc.insert pos off else acc
        | _ => acc
      go a pos.pushAppArg (go f pos.pushAppFn acc)
    | .lam _ t b _ | .forallE _ t b _ => go b pos.pushBindingBody (go t pos.pushBindingDomain acc)
    | .letE _ t v b _ => go b (pos.push 2) (go v (pos.push 1) (go t (pos.push 0) acc))
    | .mdata _ b => go b pos acc
    | .proj _ _ b => go b (pos.push 0) acc
    | _ => acc
  go e .root {}

/-- The delaborator with the round 10c rule, on the expression exactly as the delaborator
starts from it. A file with no function-form constant, or an expression that mentions none,
prints exactly as Lean's default. -/
def delabForm : PrettyPrinter.Delaborator.Delab := do
  if (← configRef.get).form != "source" then return ← PrettyPrinter.Delaborator.delab
  let fs ← functionFormRef.get
  if fs.isEmpty then return ← PrettyPrinter.Delaborator.delab
  let e ← PrettyPrinter.Delaborator.SubExpr.getExpr
  if (e.find? fun x => match x with | .const c _ => fs.contains c | _ => false).isNone then
    return ← PrettyPrinter.Delaborator.delab
  let m := functionFormPositions fs e
  withReader (fun ctx => { ctx with optionsPerPos := ctx.optionsPerPos.mergeWith (fun _ a _ => a) m })
    PrettyPrinter.Delaborator.delab

/-- `Widget.ppExprTagged` with `delabForm`. -/
def ppTagged (e : Expr) : MetaM Widget.CodeWithInfos := Widget.ppExprTagged e delabForm

/-- `Widget.addInteractiveHypothesisBundle` (Lean v4.36), line for line, printing with
`ppTagged`. -/
def addHypBundle (hyps : Array Widget.InteractiveHypothesisBundle) (ids : Array (String × FVarId))
    (type : Expr) (value? : Option Expr := none) (tactic := false) :
    MetaM (Array Widget.InteractiveHypothesisBundle) := do
  if ids.size == 0 then
    throwError "Can only add a nonzero number of ids as an InteractiveHypothesisBundle."
  let ppLet (value : Expr) : MetaM Widget.CodeWithInfos := do
    if ← ppGoal.shouldShowLetValue tactic value then ppTagged value
    else
      Widget.ppExprTagged value do PrettyPrinter.Delaborator.omission <| .string <|
        if tactic then
          "Value omitted since `pp.showLetValues` is false and \
          the expression's depth exceeds both `pp.showLetValues.tactic.threshold` and `pp.showLetValues.threshold`."
        else
          "Value omitted since `pp.showLetValues` is false and \
          the expression's depth exceeds `pp.showLetValues.threshold`."
  return hyps.push {
    names := ids.map Prod.fst
    fvarIds := ids.map Prod.snd
    type := (← ppTagged type)
    val? := (← value?.mapM ppLet)
    isInstance? := if (← isClass? type).isSome then true else none
    isType? := if (← instantiateMVars type).isSort then true else none
  }

/-- A formula as the infoview prints it: the text of the tagged printer (`Widget.ppExprTagged`),
in the current context with its local instances. The plain printer (`ppExpr`) is never used for
what is stored: it runs without local instances (`PPContext` has none), so instance arguments
can print differently (`IsClosed[t] s` where the infoview prints `IsClosed s`). -/
def ppE (e : Expr) : MetaM String := timed "ppE" do
  return (← ppTagged (← instantiateMVars e)).stripTags

/-- The local instances of a context, as Lean records them when it adds each local
(`withLocalDecl`, `intro`: the local's type `isClass?`), in context order. A term's context
carries none of its own (`TermInfo` keeps only the `LocalContext`); it is printed with these. -/
def localInstancesOf (lctx : LocalContext) (skip : LocalContext := {}) : MetaM LocalInstances :=
  withLCtx lctx {} do
    let mut out : LocalInstances := #[]
    for d in lctx do
      if d.isImplementationDetail || skip.contains d.fvarId then continue
      if let some c ← (try isClass? (← instantiateMVars d.type) catch _ => pure none) then
        out := out.push { className := c, fvar := d.toExpr }
    return out

/-- Expression size: number of structurally distinct subterms (the term as a maximally shared
DAG, so huge proof terms with repeated subterms are not blown up). Counting heap objects
directly (`numObjs` alone) would depend on how the term happens to be shared in memory. -/
def exprSize (e : Expr) : MetaM Nat := ((ShareCommon.shareCommon' e).numObjs : IO Nat)

def collectFVarIds (e : Expr) : Array FVarId :=
  (collectFVars {} e).fvarIds

/-- An expression compared exactly, binder names included (`Expr`'s own `==` ignores binder
names, but the printed text shows them). -/
structure SExpr where
  e : Expr

instance : BEq SExpr := ⟨fun a b => a.e.equal b.e⟩
instance : Hashable SExpr := ⟨fun a => a.e.hash⟩

/-- Unassigned metavariables in `es`, with the user names the pretty-printer may show. -/
def mvarNamesIn (es : Array Expr) : MetaM (Array (Name × Name × Option SExpr)) := do
  let mctx ← getMCtx
  -- a named metavariable whose name now belongs to another one prints as `?n✝`
  let live (m : MVarId) (n : Name) : Name :=
    if n.isAnonymous || mctx.findUserName? n == some m then n else n ++ `dead
  let mut todo := (es.foldl (init := ({} : CollectMVars.State)) fun st e => e.collectMVars st).result
  let mut seen : Std.HashSet MVarId := {}
  let mut out := #[]
  while h : todo.size > 0 do
    let m := todo[todo.size - 1]
    todo := todo.pop
    if seen.contains m then continue
    seen := seen.insert m
    let n := (mctx.findDecl? m).map (live m ·.userName) |>.getD .anonymous
    -- a delayed-assigned metavariable is shown through its pending goal, as that goal stands
    -- now: the pending goal may itself be assigned (`replace` assigns it to the goal left after
    -- `clear`), so its instantiation is part of the key, and so are the metavariables in it
    match mctx.getDelayedMVarAssignmentCore? m with
    | some d =>
      let pv := (instantiateMVarsCore mctx (mkMVar d.mvarIdPending)).1
      let pn := (mctx.findDecl? d.mvarIdPending).map (live d.mvarIdPending ·.userName) |>.getD .anonymous
      out := out.push (m.name, n ++ `delayed ++ d.mvarIdPending.name ++ pn, some ⟨pv⟩)
      todo := (pv.collectMVars {}).result.foldl (init := todo) (·.push ·)
    | none => out := out.push (m.name, n, none)
  return out



/-- Ids for interned keys (`instsKey`, `internNames`): unique, not dense. -/
initialize internCounter : IO.Ref Nat ← IO.mkRef 0

initialize instsIntern : IO.Ref (PersistentHashMap (Array (Name × SExpr)) Nat) ← IO.mkRef {}

/-- A small id for the local instances in scope (their fvars and instantiated types): instance
arguments are printed (or hidden, `IsClosed[t]`) by what they synthesize to, which these decide. -/
def instsKey : MetaM Nat := do
  let lis ← getLocalInstances
  let lctx ← getLCtx
  let ks ← lis.mapM fun li => do
    let f := li.fvar.fvarId!
    return (f.name, SExpr.mk (← match lctx.find? f with
      | some d => instantiateMVars d.type | none => pure (mkConst .anonymous)))
  if let some i := (← instsIntern.get).find? ks then return i
  let i ← internCounter.modifyGet fun n => (n, n + 1)
  instsIntern.modify (·.insert ks i)
  return i

initialize namesIntern : IO.Ref (PersistentHashMap (Array Name) Nat) ← IO.mkRef {}

/-- A small id for a list of names: hashed once per context, not once per hypothesis. -/
def internNames (ns : Array Name) : BaseIO Nat := do
  if let some i := (← namesIntern.get).find? ns then return i
  let i ← internCounter.modifyGet fun n => (n, n + 1)
  namesIntern.modify (·.insert ns i)
  return i

/-- Whether a binder of `e` could be renamed by the printer: its name (`a` for an anonymous
binder, macro scopes erased; `Delaborator.getUnusedName`) is a name of the context or of an
enclosing binder, or a constant's name could be read as a local of the context. Otherwise the
printer prints the same, whatever the other names of the context are. -/
partial def binderClash (taken : Name → Bool) (e : Expr) : Bool :=
  -- a tree walk; past `limit` nodes it answers `true` (keep the whole context in the key)
  let limit := 200000
  let nm (n : Name) : Name := (if n.isAnonymous then `a else n).eraseMacroScopes
  let rec go (e : Expr) (scope : List Name) : StateM Nat Bool := do
    modify (· + 1)
    if (← get) > limit then return true
    match e with
    | .lam n t b _ | .forallE n t b _ =>
      let n := nm n
      if taken n || scope.contains n then return true
      if ← go t scope then return true
      go b (n :: scope)
    | .letE n t v b _ =>
      let n := nm n
      if taken n || scope.contains n then return true
      if ← go t scope then return true
      if ← go v scope then return true
      go b (n :: scope)
    | .app f a =>
      if ← go f scope then return true
      go a scope
    | .mdata _ b | .proj _ _ b => go b scope
    | .const c _ =>
      -- round 10: a constant prints by a shorter name only if no local could be read in its
      -- place (`unresolveNameGlobalAvoidingLocals`: `DualBases.coeffs` when a local is named
      -- `coeffs`); a local named as any run of the constant's components counts
      let cs := c.components.toArray
      return (List.range cs.size).any fun i => (List.range (cs.size - i)).any fun j =>
        let n := (cs.extract i (i + j + 1)).foldl (· ++ ·) .anonymous
        taken n || scope.contains n
    | _ => return false
  ((go e []).run' 0)

/-- What printing `es` in `san` can read besides `es` themselves (see `hypRenderCache`): the
locals the printer can reach (those in `es` and in the types of their open metavariables, then
those in their types and values, transitively) with their displayed names, types and values,
and the types of those metavariables. -/
def renderDeps (es : Array Expr) (san : LocalContext) : MetaM (Array (Name × SExpr)) := do
  let mut seeds := es
  for m in (es.foldl (init := ({} : CollectMVars.State)) fun st e => e.collectMVars st).result do
    if let some md := (← getMCtx).findDecl? m then seeds := seeds.push (← instantiateMVars md.type)
  let mut todo := (seeds.foldl (init := ({} : CollectFVars.State)) fun st e => collectFVars st e).fvarIds
  let mut seen : Std.HashSet FVarId := {}
  let mut refs : Array (Name × SExpr) := #[]
  while !todo.isEmpty do
    let f := todo.back!
    todo := todo.pop
    if seen.contains f then continue
    seen := seen.insert f
    match san.find? f with
    | some fd =>
      let t ← instantiateMVars fd.type
      let fv ← fd.value?.mapM instantiateMVars
      -- the printer marks a local `✝` when a later local of the context has its name
      -- (`m✝` under a `fun m =>` the anatomy entered): that is part of what it prints
      let shadowed := match san.findFromUserName? fd.userName with
        | some d' => d'.fvarId != f
        | none => false
      -- which `✝`, `✝¹`, … it gets depends on the locals of the same base name before and
      -- after it: counted, only for a local that is shadowed or inaccessible (rare)
      let mark : Name ← if shadowed || fd.userName.hasMacroScopes then do
          let base := fd.userName.eraseMacroScopes
          let mut before := 0
          let mut after := 0
          let mut past := false
          for d in san do
            if d.fvarId == f then past := true
            else if d.userName.eraseMacroScopes == base then
              if past then after := after + 1 else before := before + 1
          pure (Name.mkNum (Name.mkNum `shadowed before) after)
        else pure .anonymous
      refs := refs.push (f.name ++ fd.userName ++ mark, ⟨t⟩)
      if let some x := fv then refs := refs.push (f.name ++ `value, ⟨x⟩)
      todo := todo ++ collectFVarIds t ++ (fv.map collectFVarIds |>.getD #[])
    | none => refs := refs.push (f.name, ⟨mkConst .anonymous⟩)
  let sorted := refs.qsort (fun a b => a.1.quickLt b.1)
  return sorted ++ (seeds.extract es.size seeds.size).map fun t => (`mvarType, SExpr.mk t)

/-- The notation in force: the scoped states the printer reads from the environment (app
unexpanders, delaborators, formatters, parenthesizers, the parser tables with their tokens).
Local and scoped notation lives there, so it differs between scopes of one file. Interned by
the states' addresses; the states are kept alive with their id, so an address is never reused
for another state while the id is in use: equal ids mean the very same states. -/
initialize notationIntern : IO.Ref (Std.HashMap (Array USize) (Nat × Array NonScalar)) ← IO.mkRef {}

unsafe def notationIdUnsafe : CoreM Nat := do
  let env ← getEnv
  let st : Array NonScalar := #[
    unsafeCast (PrettyPrinter.Delaborator.appUnexpanderAttribute.ext.ext.getState (asyncMode := .local) env),
    unsafeCast (PrettyPrinter.Delaborator.delabAttribute.ext.ext.getState (asyncMode := .local) env),
    unsafeCast (PrettyPrinter.formatterAttribute.ext.ext.getState (asyncMode := .local) env),
    unsafeCast (PrettyPrinter.parenthesizerAttribute.ext.ext.getState (asyncMode := .local) env),
    unsafeCast (Parser.parserExtension.ext.getState (asyncMode := .local) env)]
  let key := st.map ptrAddrUnsafe
  if let some (i, _) := (← notationIntern.get)[key]? then return i
  let i := (← notationIntern.get).size
  notationIntern.modify (·.insert key (i, st))
  return i

@[implemented_by notationIdUnsafe] opaque notationId : CoreM Nat

/-- The set of constants: interned by the identity of the map of the file's own constants (kept
alive with its id, as for `notationId`). The file only adds constants, so equal ids mean the
same constants. -/
initialize constantsIntern : IO.Ref (Std.HashMap USize (Nat × NonScalar)) ← IO.mkRef {}

unsafe def constantsIdUnsafe : CoreM Nat := do
  let m : NonScalar := unsafeCast (← getEnv).constants.map₂
  let a := ptrAddrUnsafe m
  if let some (i, _) := (← constantsIntern.get)[a]? then return i
  let i := (← constantsIntern.get).size
  constantsIntern.modify (·.insert a (i, m))
  return i

@[implemented_by constantsIdUnsafe] opaque constantsId : CoreM Nat

/-- The options, the current namespace, the open namespaces and the notation in force: how a
constant's name is printed (`instPreorder` or `Real.instPreorder`) depends on the namespaces,
whether `Fintype.card α` prints as a file's `‖α‖` on the notation; every print cache key holds
all four. -/
def printOptsKey : MetaM String := do
  -- round 10: and the constants declared so far. Whether `DualBases.coeffs` prints as `coeffs`
  -- depends on which constants exist (a later declaration can make the short name ambiguous)
  return s!"{← getOptions}|{← getCurrNamespace}|{(← getOpenDecls).map toString}|{← notationId}|{← constantsId}"

/-- `env` with the scoped states (notation, scoped instances, attributes, …) of `scope`: the
environment of a declaration's own scope, with everything declared later in the file. -/
def withScopeOf (env scope : Environment) : IO Environment := do
  let mut env := env
  for ext in ← scopedEnvExtensionsRef.get do
    env := ext.ext.setState (log := .unlogged) env (ext.ext.getState (asyncMode := .local) scope)
  return env

/-- What printing a term depends on (as for hypotheses, see `HypKey`). -/
structure PPKey where
  e : SExpr
  ctxNames : Nat                -- 0, or 1 + the context's names interned when a binder could clash
  refs : Array (Name × SExpr)   -- `renderDeps`
  mvars : Array (Name × Name × Option SExpr)
  opts : String
  insts : Nat                   -- `instsKey`
  deriving BEq, Hashable

initialize ppCache : IO.Ref (PersistentHashMap PPKey String) ← IO.mkRef {}

/-- `ppE`, printed once per term and context. -/
def ppCached (e : Expr) : MetaM String := do
  let e ← instantiateMVars e
  let lctx ← getLCtx
  let clash := binderClash (fun n => (lctx.findFromUserName? n).isSome) e
  let names ← if clash then
      pure ((← internNames (lctx.foldl (init := #[]) fun acc d => acc.push d.userName)) + 1)
    else pure 0
  let key : PPKey := { e := ⟨e⟩, ctxNames := names, refs := ← renderDeps #[e] lctx
                       mvars := ← mvarNamesIn #[e], opts := (← printOptsKey), insts := ← instsKey }
  if let some s := (← lookup ppCache key) then return s
  let s ← ppE e
  ppCache.modify (·.insert key s)
  return s

/-- Pretty-print only if small; truncate long strings. -/
def ppSmall (e : Expr) (maxSize := 400) (maxChars := 200) : MetaM (Option String) := do
  if (← exprSize e) > maxSize then return none
  let s ← ppCached e
  return some (if s.length > maxChars then (s.take maxChars).toString ++ " …" else s)

def binderStr : BinderInfo → String
  | .default => "explicit" | .implicit => "implicit"
  | .strictImplicit => "strictImplicit" | .instImplicit => "instImplicit"

/-- Local context with shadowed and inaccessible names marked `✝`, exactly as the infoview
(`Widget.withGoalCtx`, `Meta.ppGoal`) displays them. -/
def sanitized (lctx : LocalContext) : MetaM LocalContext := do
  return lctx.sanitizeNames.run' { options := (← getOptions) }

/-! ## Goals and hypotheses (tables) -/

structure Span where
  s : Nat                   -- codepoint offsets into the rendered string, [s, e)
  e : Nat
  tag : String              -- diff tag, or subexpression position (`--tagged`)
  deriving ToJson, BEq

/-- A typed span: what one printed piece of a formula is. `[s, e)` are codepoint offsets into
the printed string. `k`: `fvar` (a local hypothesis or variable: `ref` is its id in `hyps`),
`bound` (a variable bound inside the formula: `ref` is its name), `const` (`ref` is the full
constant name), `lit` (numeric or string literal), `sort` (`Prop`, `Type u`), `mvar` (an open
metavariable: `ref` is its id), `sub` (a compound subterm: `head` is its head constant, if any).
`type`: the subterm's type as printed text, for subterms nested at most `typeDepth` deep. -/
structure TermSpan where
  s : Nat
  e : Nat
  k : String
  ref? : Option String := none
  head? : Option String := none
  type? : Option String := none
  impl? : Option String := none   -- `/`, `-`, `%` on ℕ or ℤ: the function that implements it
  deriving ToJson, BEq

/-- For `a / b`, `a - b`, `a % b` at type ℕ or ℤ: the function that actually computes it,
found by unfolding the instance projections (`HDiv.hDiv` → `Div.div` → …) until the head is
no longer a projection. In Lean v4.36: `Nat.div`, `Nat.sub`, `Nat.mod`, `Int.sub`, `Int.ediv`, `Int.emod` (see README). -/
def arithImpl? (x : Expr) : MetaM (Option Name) := do
  let arith := [``HDiv.hDiv, ``HSub.hSub, ``HMod.hMod]
  unless arith.any (x.isAppOfArity · 6) do return none
  let ty := x.getAppArgs[0]!.consumeMData
  unless ty.isConstOf ``Nat || ty.isConstOf ``Int do return none
  let env ← getEnv
  let mut e := x
  for _ in [:8] do
    let .const n _ := e.getAppFn | return none
    unless env.isProjectionFn n do return some n
    let some e' ← withTransparency .instances <| unfoldDefinition? e | return none
    e ← withTransparency .instances <| whnfCore e'
  return none

/-- Flatten interactive code, recording every tagged piece with its nesting depth. -/
partial def flattenInfos (t : Widget.CodeWithInfos) (depth : Nat) :
    StateM (String × Nat × Array (Nat × Nat × Nat × Widget.SubexprInfo)) Unit := do
  match t with
  | .text s => modify fun (acc, n, sp) => (acc ++ s, n + s.length, sp)
  | .append ts => for t in ts do flattenInfos t depth
  | .tag i t =>
    let s := (← get).2.1
    flattenInfos t (depth + 1)
    let e := (← get).2.1
    modify fun (acc, n, sp) => (acc, n, sp.push (s, e, depth, i))

def isLitExpr (e : Expr) : Bool :=
  match e.consumeMData with
  | .lit _ => true
  | e => (e.isAppOfArity ``OfNat.ofNat 3 && e.appFn!.appArg!.consumeMData.isRawNatLit) ||
         (e.isAppOfArity ``OfScientific.ofScientific 5 && e.appFn!.appFn!.appArg!.consumeMData.isRawNatLit)

/-- The subterm of `e` at `p`, as the delaborator numbers positions (application: 0 function,
1 argument; binders: 0 domain, 1 body; `let`: 0 type, 1 value, 2 body; projection: 0;
metadata is passed through without a step). `none` when `p` is not a position in `e`. -/
def subAt? (e : Expr) (p : SubExpr.Pos) : Option Expr :=
  p.toArray.foldlM (init := e) fun e i => match e.consumeMData, i with
    | .app f _, 0 => some f
    | .app _ a, 1 => some a
    | .forallE _ t _ _, 0 => some t
    | .forallE _ _ b _, 1 => some b
    | .lam _ t _ _, 0 => some t
    | .lam _ _ b _, 1 => some b
    | .letE _ t _ _ _, 0 => some t
    | .letE _ _ v _ _, 1 => some v
    | .letE _ _ _ b _, 2 => some b
    | .proj _ _ x, 0 => some x
    | _, _ => none

/-- Typed spans of a printed expression. `root`: the local context the expression lives in
(fvars of it are hypotheses; others were bound inside the formula by the printer). Returns the
printed text, the `SubExpr.Pos` spans (as `targetSpans`), the typed spans and the constants
named. -/
def termsOfFull (root : LocalContext) (e : Expr) :
    MetaM (String × Array Span × Array TermSpan × Array Name × Std.HashMap String (Nat × Nat × LocalContext)) := do
  let cfg ← configRef.get
  let lis ← getLocalInstances
  let c ← timed "ppExprTagged" <| ppTagged e
  let (txt, _, infos) := ((flattenInfos c 0).run ("", 0, #[])).2
  let mut out := #[]
  let mut consts := #[]
  for (s, e, depth, i) in infos do
    let ti? := match i.info.val.info with
      | .ofTermInfo ti => some ti
      | .ofDelabTermInfo ti => some ti.toTermInfo
      | _ => none
    let some ti := ti? | out := out.push { s, e, k := "sub" }; continue
    let x := ti.expr.consumeMData
    let typeOf : MetaM (Option String) :=
      if depth ≤ cfg.typeDepth then do
        -- the printer's context: ours, and the formula's binders (instances among them too)
        let extra ← localInstancesOf ti.lctx root
        withLCtx ti.lctx (lis ++ extra) (try some <$> (ppCached (← inferType x)) catch _ => pure none)
      else pure none
    let sp : TermSpan ← match x with
      | .fvar f =>
        if root.contains f then pure { s, e, k := "fvar", ref? := some (toString f.name) }
        else pure { s, e, k := "bound"
                    ref? := (ti.lctx.find? f).map (displayName ·.userName), type? := ← typeOf }
      | .const n _ => consts := consts.push n; pure { s, e, k := "const", ref? := some (toString n) }
      | .sort _ => pure { s, e, k := "sort" }
      | .mvar m => pure { s, e, k := "mvar", ref? := some (toString m.name), type? := ← typeOf }
      | _ =>
        if isLitExpr x then pure { s, e, k := "lit", type? := ← typeOf }
        else
          let head? := match x.getAppFn.consumeMData with
            | .const n _ => some n | _ => none
          if let some n := head? then consts := consts.push n
          let impl ← withLCtx ti.lctx {} (try arithImpl? x catch _ => pure none)
          if let some n := impl then consts := consts.push n
          pure { s, e, k := "sub", head? := head?.map toString, type? := ← typeOf
                 impl? := impl.map toString }
    out := out.push sp
  let pos := infos.map fun (s, e, _, i) => ({ s, e, tag := i.subexprPos.toString } : Span)
  -- outer spans first
  let sorted := out.qsort fun a b => a.s < b.s || (a.s == b.s && a.e > b.e)
  -- per position: the widest printed range, and the printer's context there
  -- the printer annotates a binder's name with a position that is not the binder's subterm
  -- (`∀ {n m : ℕ} {s : …}`: `s` at `/0`, which is `n`'s type); such an annotation — a variable
  -- at a position where the term has no variable or another free one, or at no position of
  -- the term — is not a
  -- print of that position and is left out of `byTag`
  let rootE := e
  let byTag := infos.foldl (init := ({} : Std.HashMap String (Nat × Nat × LocalContext)))
    fun m (s, e, _, i) => Id.run do
      let x? := match i.info.val.info with
        | .ofTermInfo ti => some ti.expr.consumeMData
        | .ofDelabTermInfo ti => some ti.toTermInfo.expr.consumeMData
        | _ => none
      match subAt? rootE i.subexprPos with
      | none => return m
      | some y =>
        let y := y.consumeMData
        if let some (.fvar f) := x? then
          unless y.isBVar || y == .fvar f do return m
      let tag := i.subexprPos.toString
      let lctx := match i.info.val.info with
        | .ofTermInfo ti => ti.lctx
        | .ofDelabTermInfo ti => ti.toTermInfo.lctx
        | _ => {}
      match m[tag]? with
      | some (a, b, l) => if s ≤ a && b ≤ e && (s < a || b < e) then return m.insert tag (s, e, lctx) else return m.insert tag (a, b, l)
      | none => return m.insert tag (s, e, lctx)
  return (txt, pos, sorted, consts, byTag)

def termsOf (root : LocalContext) (e : Expr) : MetaM (String × Array Span × Array TermSpan × Array Name) := do
  let (t, p, ts, cs, _) ← termsOfFull root e
  return (t, p, ts, cs)

structure Hyp where
  userName : String         -- as displayed in this context (`✝` if inaccessible or shadowed)
  inaccessible : Bool       -- the name carries macro scopes (hygiene)
  type : String
  value? : Option String    -- let-value, if any
  isProp : Bool
  isInstImplicit : Bool
  isImplementationDetail : Bool   -- includes auxiliary declarations (recursive self-reference)
  isAuxDecl : Bool
  typeTerms? : Option (Array TermSpan) := none    -- what each printed piece of `type` is
  valueTerms? : Option (Array TermSpan) := none   -- the same for `value`
  typeTermsText? : Option String := none   -- the text `typeTerms` index, if not `type`
  valueTermsText? : Option String := none  -- the text `valueTerms` index, if not `value`
  isLet? : Option Bool := none    -- true: a `let` (an `ldecl`); then `value` is set
  deriving ToJson, BEq

structure HypOverride where
  fvarId : String
  userName? : Option String := none   -- set when only the displayed name differs
  hyp? : Option Hyp := none           -- set when anything else differs
  deriving ToJson, BEq

structure Goal where
  mvarId : String
  caseTag? : Option String := none
  type : String
  hyps : Array String       -- fvar ids, context order; rendering in the `hyps` table
  /-- hypotheses whose rendering in this goal differs from the `hyps` table entry
  (e.g. a name shadowed later, so displayed with `✝`) -/
  hypOverrides? : Option (Array HypOverride) := none
  targetSpans? : Option (Array Span) := none
  targetTerms? : Option (Array TermSpan) := none   -- what each printed piece of `type` is
  targetSkeleton? : Option Json := none            -- logical skeleton of the target
  targetTermsText? : Option String := none         -- the text `targetTerms` index, if not `type`
  deriving ToJson, BEq

initialize mismatchRef : IO.Ref Nat ← IO.mkRef 0
/-- The syntax kind of every tactic step, by the string written in `kind`. -/
initialize tacticKindsRef : IO.Ref (Std.HashMap String Name) ← IO.mkRef {}
initialize termKindsRef : IO.Ref (Std.HashMap String Name) ← IO.mkRef {}

/-- A formula printed (`ppE`'s text) with, if enabled, its spans and typed terms, which index
that same text. `stats.termsMismatched` counts texts that differ from their terms' text: it is
0 by construction (an assertion). -/
def printedFor (root : LocalContext) (e : Expr) :
    MetaM (String × Option (Array Span) × Option (Array TermSpan) × Array Name) := do
  let e ← instantiateMVars e
  unless (← configRef.get).tagged do return (← ppE e, none, none, #[])
  let (t, pos, terms, cs) ← timed "ppE" <| termsOf root e
  return (t, some pos, some terms, cs)

def hypOf (d : LocalDecl) (orig : LocalDecl) (root : LocalContext) : MetaM (Hyp × Array Name) := do
  let ty ← instantiateMVars d.type
  let isProp ← try Meta.isProp ty catch _ => pure false
  let (tyS, _, tt, c1) ← printedFor root ty
  let (valS, vt, c2) ← match d.value? with
    | some v => do
      let (vs, _, vt, c2) ← printedFor root v
      pure (some vs, vt, c2)
    | none => pure (none, none, #[])
  return ({
    userName := toString d.userName, inaccessible := orig.userName.hasMacroScopes
    type := tyS, value? := valS
    isProp, isInstImplicit := d.binderInfo.isInstImplicit
    isImplementationDetail := d.isImplementationDetail, isAuxDecl := d.isAuxDecl
    typeTerms? := tt, valueTerms? := vt
    isLet? := if d.isLet then some true else none }, c1 ++ c2)

/-- What one hypothesis's rendering depends on: its own instantiated type and value, its
displayed name, the displayed names of the whole context (binder names are chosen to avoid
them), the instantiated types of the locals it mentions (delaborators may infer types), the
unassigned metavariables in it and the options. -/
structure HypKey where
  fvar : Name
  name : Name
  type : SExpr
  value : Option SExpr
  flags : Bool × Bool × Bool × Bool
  ctxNames : Nat                -- the context's displayed names, interned (see `internNames`)
  refs : Array (Name × SExpr)
  mvars : Array (Name × Name × Option SExpr)
  opts : String
  tagged : Bool
  insts : Nat                   -- the local instances in scope, interned (see `instsKey`)
  deriving BEq, Hashable


/-- The renderings, keyed exactly: by what printing one hypothesis can read. The printed text
depends on the hypothesis's own type and value, the displayed names, types and values of the
locals they mention (and, through the types the tagged printer infers, of the locals those
mention, transitively), the types of the open metavariables in them, the local instances in
scope (instance arguments are printed or hidden by what they synthesize to), and the context's
other names only when a binder could clash with one (see `binderClash`). -/
initialize hypRenderCache : IO.Ref (PersistentHashMap HypKey (Hyp × Array Name)) ← IO.mkRef {}

/-- The exact key of one hypothesis's rendering (see `hypRenderCache`). -/
def hypRenderKey (d : LocalDecl) (o : LocalDecl) (ty : Expr) (v : Option Expr) (es : Array Expr)
    (san : LocalContext) (names : Nat) (nameSet : Std.HashSet Name) (opts : String) (tagged : Bool)
    (insts : Nat) (mvars : Array (Name × Name × Option SExpr)) : MetaM HypKey := do
  return { fvar := d.fvarId.name, name := d.userName, type := ⟨ty⟩, value := v.map (⟨·⟩)
           flags := (o.userName.hasMacroScopes, d.binderInfo.isInstImplicit,
                     d.isImplementationDetail, d.isAuxDecl)
           ctxNames := if es.any (binderClash nameSet.contains ·) then names + 1 else 0
           refs := ← renderDeps es san, mvars, opts, tagged, insts }

/-- Render a local context (sanitized names), returning (fvarId, Hyp) in order. Must run
inside `withLCtx` of the sanitized context, with the context's local instances. Each rendering
is printed once per exact key (`hypRenderCache`). -/
def hypsOf (orig san : LocalContext) : MetaM (Array (String × Hyp) × Array Name) := do
  let mut out := #[]
  let mut consts := #[]
  let allNames := san.foldl (init := #[]) fun acc d => acc.push d.userName
  let names ← internNames allNames
  let nameSet : Std.HashSet Name := allNames.foldl (init := {}) (·.insert ·)
  let opts := (← printOptsKey)
  let tagged := (← configRef.get).tagged
  let insts ← instsKey
  for d? in san.decls do
    let some d := d? | continue
    let some o := orig.find? d.fvarId | continue
    let ty ← instantiateMVars d.type
    let v ← d.value?.mapM instantiateMVars
    let es := match v with | some v => #[ty, v] | none => #[ty]
    let rk ← timed "hypRenderKey" <|
      hypRenderKey d o ty v es san names nameSet opts tagged insts (← mvarNamesIn es)
    let (h, cs) ← match (← lookup hypRenderCache rk) with
      | some h => pure h
      | none =>
        let h ← timed "hypOf" <| hypOf d o san
        hypRenderCache.modify (·.insert rk h)
        pure h
    out := out.push (toString d.fvarId.name, h)
    consts := consts ++ cs
  return (out, consts)

/-- Flatten interactive code into a string plus spans. -/
partial def flatten (t : Widget.CodeWithInfos) (f : Widget.SubexprInfo → Option String) :
    StateM (String × Array Span) Unit := do
  match t with
  | .text s => modify fun (acc, sp) => (acc ++ s, sp)
  | .append ts => for t in ts do flatten t f
  | .tag i t =>
    let s := (← get).1.length
    flatten t f
    let e := (← get).1.length
    if let some tag := f i then modify fun (acc, sp) => (acc, sp.push { s, e, tag })

def flattenWith (t : Widget.CodeWithInfos) (f : Widget.SubexprInfo → Option String) :
    String × Array Span :=
  ((flatten t f).run ("", #[])).2

/-! ## Logical skeleton -/

/-- Binary relations that Lean prints as a binder predicate (`∀ x > 0, …`, `∃ x ∈ s, …`), with
the position of the bound variable among the explicit arguments counted from the end. -/
def binderPredRel? (p : Expr) : Option (Expr × Expr) :=
  let p := p.consumeMData
  let rel2 := [``LT.lt, ``LE.le, ``GT.gt, ``GE.ge, ``Ne, ``HasSubset.Subset, ``HasSSubset.SSubset,
               ``Superset, ``SSuperset]
  match p.getAppFn.consumeMData with
  | .const n _ =>
    let as := p.getAppArgs
    if rel2.contains n && as.size ≥ 2 then some (as[as.size - 2]!, as[as.size - 1]!)
    else if n == ``Membership.mem && as.size ≥ 2 then some (as[as.size - 1]!, as[as.size - 2]!)
    else if n == ``Not && as.size == 1 then
      let q := as[0]!.consumeMData
      if q.isAppOf ``Membership.mem && q.getAppNumArgs ≥ 2 then
        let qs := q.getAppArgs
        some (qs[qs.size - 1]!, qs[qs.size - 2]!)
      else none
    else none
  | _ => none

/-- Does `p` bound the variable `x` the way Lean prints as `x op t` in a binder? -/
def boundsVar (x : Expr) (p : Expr) : Bool :=
  match binderPredRel? p with
  | some (lhs, rhs) => lhs.consumeMData == x && !rhs.containsFVar x.fvarId!
  | none => false

def leafJ (e : Expr) : MetaM Json := do
  return Json.mkObj [("k", "leaf"), ("text", ← ppCached e)]

/-- Lean made this binder's name up: it has macro scopes (`inst` of `[Size α]`, the `a` of
`ℕ → ℕ → Prop`) or is otherwise inaccessible; the author did not write it. -/
def madeUpName (n : Name) : Bool :=
  n.isAnonymous || n.hasMacroScopes || n.isInaccessibleUserName

/-- The logical skeleton of a proposition, read off the connectives Lean prints: ∀ binders
(with `→` for non-dependent propositional premises), ∃ (merging nested ones, and bounded forms
`∃ x ∈ s, …`), ∧, ∨ (flattened as printed), ↔ and ¬. Everything else is a leaf, printed. No
definition is unfolded. -/
partial def skeletonOf (e : Expr) : MetaM Json := do
  let e := (← instantiateMVars e).consumeMData
  match e with
  | .forallE .. => forallJ e #[] #[]
  | _ =>
    if e.isAppOfArity ``Exists 2 && e.appArg!.consumeMData.isLambda then existsJ e #[]
    else if e.isAppOfArity ``And 2 then naryJ "and" ``And e
    else if e.isAppOfArity ``Or 2 then naryJ "or" ``Or e
    else if e.isAppOfArity ``Iff 2 then
      return Json.mkObj [("k", "iff"), ("args", toJson #[← skeletonOf e.appFn!.appArg!, ← skeletonOf e.appArg!])]
    else if e.isAppOfArity ``Not 1 then
      return Json.mkObj [("k", "not"), ("arg", ← skeletonOf e.appArg!)]
    else leafJ e
where
  naryJ (k : String) (n : Name) (e : Expr) : MetaM Json := do
    let mut parts := #[]
    let mut x := e
    while x.isAppOfArity n 2 do
      parts := parts.push x.appFn!.appArg!
      x := x.appArg!.consumeMData
    parts := parts.push x
    return Json.mkObj [("k", k), ("args", toJson (← parts.mapM skeletonOf))]
  /-- Collect binders of a ∀ chain; premises (non-dependent propositions) become `implies`. -/
  forallJ (e : Expr) (binders : Array Json) (premises : Array Json) : MetaM Json := do
    match e with
    | .forallE n t b bi =>
      let isP ← try Meta.isProp t catch _ => pure false
      let dep := b.hasLooseBVars
      if isP && !dep then
        -- an implication premise: first close a pending binder group
        if !binders.isEmpty then
          let rest ← forallJ e #[] #[]
          return Json.mkObj [("k", "forall"), ("binders", toJson binders), ("body", rest)]
        let pj ← skeletonOf t
        forallJ b.consumeMData #[] (premises.push pj)
      else
        if !premises.isEmpty then
          let rest ← forallJ e #[] #[]
          return Json.mkObj [("k", "implies"), ("premises", toJson premises), ("body", rest)]
        withLocalDecl n bi t fun x => do
          let b' := (b.instantiate1 x).consumeMData
          let base := [("name", toJson (displayName n)), ("type", toJson (← ppCached t)),
                       ("binder", toJson (binderStr bi)), ("prop", toJson isP),
                       ("inaccessible", toJson (madeUpName n))]
          -- `∀ x, x ∈ s → P` is printed `∀ x ∈ s, P`
          match b' with
          | .forallE _ pt pb _ =>
            if !pb.hasLooseBVars && bi == .default && boundsVar x pt then
              let bj := Json.mkObj (base ++ [("bound", toJson (← ppCached pt))])
              forallJ (pb.instantiate1 x).consumeMData (binders.push bj) #[]
            else forallJ b' (binders.push (Json.mkObj base)) #[]
          | _ => forallJ b' (binders.push (Json.mkObj base)) #[]
    | _ =>
      let body ← skeletonOf e
      if !premises.isEmpty then
        return Json.mkObj [("k", "implies"), ("premises", toJson premises), ("body", body)]
      if !binders.isEmpty then
        return Json.mkObj [("k", "forall"), ("binders", toJson binders), ("body", body)]
      return body
  existsJ (e : Expr) (binders : Array Json) : MetaM Json := do
    let e := e.consumeMData
    if e.isAppOfArity ``Exists 2 && e.appArg!.consumeMData.isLambda then
      let .lam n t b bi := e.appArg!.consumeMData | unreachable!
      withLocalDecl n bi t fun x => do
        let b' := (b.instantiate1 x).consumeMData
        let isP ← try Meta.isProp t catch _ => pure false
        let base := [("name", toJson (displayName n)), ("type", toJson (← ppCached t)), ("prop", toJson isP),
                     ("inaccessible", toJson (madeUpName n))]
        -- `∃ x, x ∈ s ∧ P` is printed `∃ x ∈ s, P`
        if b'.isAppOfArity ``And 2 && boundsVar x b'.appFn!.appArg! then
          let bj := Json.mkObj (base ++ [("bound", toJson (← ppCached b'.appFn!.appArg!))])
          existsJ b'.appArg! (binders.push bj)
        else existsJ b' (binders.push (Json.mkObj base))
    else
      return Json.mkObj [("k", "exists"), ("binders", toJson binders), ("body", ← skeletonOf e)]

/-! ### The skeleton as a view of the one print

The skeleton of a statement is read off the same tagged print as its text: every node carries
`range`, its [s, e) in the statement's printed text (which the statement's terms index), and
every binder the name the printer gave it (its local context at the binder's body). A node whose
connective the print does not show (a `∀` printed as an arrow, a set-builder, a notation that
hides the binder), or whose position has no printed piece, keeps the reading of `skeletonOf`
(printed on its own) and says so: `printed: false`. -/

initialize skelStats : IO.Ref (Nat × Nat) ← IO.mkRef (0, 0)   -- nodes, nodes not printed
/-- Binder types (and bounds) whose text at the range found differs from the type printed on
its own: the on-its-own print is used instead. -/
initialize skelTypeMiss : IO.Ref Nat ← IO.mkRef 0

/-- A printed type's text as compared with the same type printed on its own: whitespace and
what a printer's renaming changes (`x✝`, `x✝¹` against `x`, `a_1` against `a`) left out. -/
def renameFree (t : String) : String := Id.run do
  let cs := t.toList.toArray
  let isId (c : Char) := c.isAlphanum || c == '\'' || c == '_'
  let sup := "⁰¹²³⁴⁵⁶⁷⁸⁹".toList
  let mut out : Array Char := #[]
  let mut i := 0
  while i < cs.size do
    let c := cs[i]!
    if c.isWhitespace then i := i + 1; continue
    if c == '✝' then
      i := i + 1
      while i < cs.size && sup.contains cs[i]! do i := i + 1
      continue
    -- `_N` at the end of an identifier
    if c == '_' && i > 0 && isId cs[i-1]! && i + 1 < cs.size && cs[i+1]!.isDigit then
      let mut j := i + 1
      while j < cs.size && cs[j]!.isDigit do j := j + 1
      if j == cs.size || !isId cs[j]! then i := j; continue
    out := out.push c
    i := i + 1
  return String.ofList out.toList


structure SkelCx where
  chars : Array Char
  byTag : Std.HashMap String (Nat × Nat × LocalContext)
  root : LocalContext
  rootSize : Nat
  lis : LocalInstances
  cursor : IO.Ref Nat   -- where the last leaf read ended: leaves come in the print's order

/-- `[a, b)` without parentheses around the whole of it (the tagged printer's range of a
parenthesized subterm includes them: `(∀ (a : α), R a (f a)) → …`). -/
def unparen (chars : Array Char) (a b : Nat) : Nat × Nat := Id.run do
  let mut a := a
  let mut b := b
  for _ in [0:chars.size] do
    if b < a + 2 || chars[a]! != '(' || chars[b - 1]! != ')' then break
    -- the `(` at `a` must close at `b - 1`
    let mut depth := 0
    let mut closesAtEnd := true
    for i in [a:b] do
      if chars[i]! == '(' then depth := depth + 1
      else if chars[i]! == ')' then
        depth := depth - 1
        if depth == 0 && i + 1 < b then closesAtEnd := false; break
    unless closesAtEnd do break
    a := a + 1
    b := b - 1
  return (a, b)

def SkelCx.range? (cx : SkelCx) (p : SubExpr.Pos) : Option (Nat × Nat) :=
  (cx.byTag[p.toString]?).map fun (a, b, _) => unparen cx.chars a b

def SkelCx.text (cx : SkelCx) (a b : Nat) : String := String.ofList (cx.chars.extract a b).toList

/-- The printer's context at `p` (or below it), cut to the root and the `n` binders entered. -/
def SkelCx.lctxAt? (cx : SkelCx) (p : SubExpr.Pos) (n : Nat) : Option LocalContext := Id.run do
  let t := p.toString
  let pre := if t == "/" then "/" else t ++ "/"
  let l? := match cx.byTag[t]? with
    | some (_, _, l) => some l
    | none =>
      -- the shortest tag below `p` (deterministic: ties broken by the tag text)
      let best := cx.byTag.fold (init := (none : Option (String × LocalContext))) fun acc (k : String) (v : Nat × Nat × LocalContext) => let l := v.2.2
        if !k.startsWith pre then acc else match acc with
          | some ((k' : String), _) => if k.length < k'.length || (k.length == k'.length && k < k') then some (k, l) else acc
          | none => some (k, l)
      best.map (fun (x : String × LocalContext) => x.2)
  let some l := l? | return none
  if l.decls.size < cx.rootSize + n then return none
  let mut out := l
  for i in [cx.rootSize + n : l.decls.size] do
    if let some (some d) := l.decls[i]? then out := out.erase d.fvarId
  return some out

/-- The binder the printer entered as the `n`-th (0-based) below the root. -/
def SkelCx.binderAt? (cx : SkelCx) (l : LocalContext) (n : Nat) : Option LocalDecl :=
  match l.decls[cx.rootSize + n]? with
  | some (some d) => some d
  | _ => none

/-- A formula the statement's print does not show (a hidden binder type): printed on its own
in the printer's context there, with its terms. -/
def SkelCx.aside (cx : SkelCx) (l : LocalContext) (e : Expr) : MetaM Json := do
  let extra ← localInstancesOf l cx.root
  withLCtx l (cx.lis ++ extra) do
    let (t, _, terms, _) ← termsOf cx.root (← instantiateMVars e)
    return Json.mkObj [("text", toJson t), ("terms", toJson terms)]

/-- A node the print does not show as such: `skeletonOf`'s reading, printed on its own. -/
def skelFallback (cx : SkelCx) (e : Expr) (p : SubExpr.Pos) (cur : LocalContext)
    (withRange := true) : MetaM Json := do
  skelStats.modify fun (a, b) => (a, b + 1)
  let extra ← localInstancesOf cur cx.root
  let j ← withLCtx cur (cx.lis ++ extra) (skeletonOf e)
  let j := j.setObjVal! "printed" (toJson false)
  return match cx.range? p, withRange with
    | some (a, b), true => j.setObjVal! "range" (toJson #[a, b])
    | _, _ => j

/-- A statement against its proof's opening goal, the statement's `k` leading binders
introduced: `exact` (equal, whitespace folded), `renamed` (equal up to the printer's renames,
`a✝` against `a_1`), `differs`, or `blocked`: the parameters end inside a binder group of the
print (`∀ {m : ℕ} (v : V m), …` with only `m` introduced), or a node on the way has no range (a
non-propositional `(n : ℕ) → …` is not a printed `∀`), so the goal's text cannot be cut from
the statement's one print. -/
def stmtVsGoal (ty : String) (skel? : Option Json) (k : Nat) (goal : String) : String := Id.run do
  let fold (t : String) : String := Id.run do
    -- whitespace runs to one space, none at the ends
    let mut out : Array Char := #[]
    let mut sp := false
    for c in t.toList do
      if c.isWhitespace then sp := !out.isEmpty
      else
        if sp then out := out.push ' '
        sp := false
        out := out.push c
    return String.ofList out.toList
  let cmp (a b : String) : String :=
    if fold a == fold b then "exact" else if renameFree a == renameFree b then "renamed" else "differs"
  if k == 0 then return cmp ty goal
  let some sk := skel? | return "blocked"
  -- introduce the `k` leading parameters: whole `∀` groups' binders and `→` premises
  let mut node := sk
  let mut k := k
  while k > 0 do
    unless (node.getObjVal? "range").isOk do return "blocked"
    match (node.getObjValAs? String "k").toOption with
    | some "forall" =>
      let n := ((node.getObjValAs? (Array Json) "binders").toOption.getD #[]).size
      if n == 0 || n > k then return "blocked"
      k := k - n
    | some "implies" =>
      let n := ((node.getObjValAs? (Array Json) "premises").toOption.getD #[]).size
      if n == 0 || n > k then return "blocked"
      k := k - n
    | _ => return "blocked"
    node := node.getObjValD "body"
  let some r := (node.getObjValAs? (Array Nat) "range").toOption | return "blocked"
  let some a := r[0]? | return "blocked"
  let some b := r[1]? | return "blocked"
  let cs := ty.toList.toArray
  return cmp (String.ofList (cs.extract a b).toList) goal

initialize stmtGoalStats : IO.Ref (Std.HashMap String Nat) ← IO.mkRef {}

/-- Binders printed as one group (`{n m : ℕ}`, `(a b c : ℤ)`) share one printed type, which
the printer annotates as the last one's: the binders before it in the group (same binder kind,
same type text, no bound, type not found at a range of its own) get that range. -/
def shareGroupTypes (bs : Array Json) : Array Json := Id.run do
  let mut bs := bs
  let str (b : Json) (k : String) : Option String := (b.getObjValAs? String k).toOption
  let mut i := bs.size
  while i > 1 do
    i := i - 1
    let last := bs[i]!
    let some r := (last.getObjVal? "typeRange").toOption | continue
    if (last.getObjVal? "bound").isOk then continue
    let mut j := i
    while j > 0 do
      let b := bs[j-1]!
      if (b.getObjVal? "typeRange").isOk || (b.getObjVal? "bound").isOk then break
      if str b "type" != str last "type" || str b "binder" != str last "binder" then break
      let b := match b with
        | .obj kvs => Json.obj ((kvs.erase "typeTerms").insert "typeRange" r)
        | b => b
      bs := bs.set! (j-1) b
      j := j - 1
  return bs

/-- Binders whose name the node's print does not show (`[Fact p]`, `∃ (_ : a ∈ s)`): marked
`nameShown: false` (the name is the printer's, kept for reference). -/
def markHiddenNames (t : String) (bs : Array Json) : Array Json :=
  bs.map fun b => match b.getObjValAs? String "name" with
    | .ok n =>
      let isId (c : Char) := c.isAlphanum || c == '_' || c == '\'' || c == '.' || c == '✝' ||
        (c.toNat ≥ 0x2080 && c.toNat ≤ 0x209C) || (c.toNat ≥ 0x370 && c.toNat ≤ 0x3FF)
      let parts := t.splitOn n
      -- some occurrence not glued to other identifier characters
      let shown := (List.range (parts.length - 1)).any fun i =>
        let pre := parts[i]!
        let post := parts[i + 1]!
        !(pre.toList.getLast?.any isId) && !(post.toList.head?.any isId)
      if shown then b else b.setObjVal! "nameShown" (toJson false)
    | .error _ => b

partial def skelP (cx : SkelCx) (e : Expr) (p : SubExpr.Pos) (n : Nat) (cur : LocalContext) : MetaM Json := do
  let e := e.consumeMData
  skelStats.modify fun (a, b) => (a + 1, b)
  let r? := cx.range? p
  let fallback : MetaM Json := skelFallback cx e p cur
  let node (k : String) (fields : List (String × Json)) (mark : String) (atStart : Bool) : MetaM Json := do
    let some (a, b) := r? | fallback
    let t := cx.text a b
    let ok := if atStart then t.startsWith mark else (t.splitOn mark).length > 1
    unless ok do return ← fallback
    return Json.mkObj ([("k", toJson k), ("range", toJson #[a, b])] ++ fields)
  match e with
  | .forallE .. => forallP e p n cur #[] #[] p
  | _ =>
    if e.isAppOfArity ``Exists 2 && e.appArg!.consumeMData.isLambda then existsP e p n cur #[] p
    else if e.isAppOfArity ``And 2 || e.isAppOfArity ``Or 2 then
      let (k, c, m) := if e.isAppOfArity ``And 2 then ("and", ``And, "∧") else ("or", ``Or, "∨")
      let mut parts := #[]
      let mut x := e
      let mut q := p
      while x.isAppOfArity c 2 do
        parts := parts.push (← skelP cx x.appFn!.appArg! q.pushAppFn.pushAppArg n cur)
        x := x.appArg!.consumeMData
        q := q.pushAppArg
      parts := parts.push (← skelP cx x q n cur)
      node k [("args", toJson parts)] m false
    else if e.isAppOfArity ``Iff 2 then
      node "iff" [("args", toJson #[← skelP cx e.appFn!.appArg! p.pushAppFn.pushAppArg n cur,
                                     ← skelP cx e.appArg! p.pushAppArg n cur])] "↔" false
    else if e.isAppOfArity ``Not 1 then
      node "not" [("arg", ← skelP cx e.appArg! p.pushAppArg n cur)] "¬" true
    else
      match r? with
      | some (a, b) =>
        -- a range before the previous leaf's end is not this subterm's print (a position the
        -- printer gave to a piece of notation elsewhere): read it as not printed
        if a < (← cx.cursor.get) then return ← skelFallback cx e p cur (withRange := false)
        cx.cursor.set b
        return Json.mkObj [("k", "leaf"), ("range", toJson #[a, b]), ("text", toJson (cx.text a b))]
      | none => fallback
where
  /-- a binder's JSON: its printed name, kind, and its type (and bound) as printed ranges, or
  printed aside when the print hides them -/
  binderJ (l : LocalContext) (d : LocalDecl) (orig : Name) (t : Expr) (tp : SubExpr.Pos) (bi : BinderInfo)
      (isP : Bool) (bound? : Option (Expr × SubExpr.Pos)) : MetaM Json := do
    -- `type` / `bound` stay the text (as before round 8); where it sits goes beside them, flat:
    -- `typeRange` in the statement's print, or `typeTerms` when printed on its own
    -- the text at a range is checked against the type printed on its own (the round 7
    -- reading): where they differ beyond a printer's renaming, the range is not taken
    let piece (key : String) (x : Expr) (q : SubExpr.Pos) : MetaM (List (String × Json)) := do
      let j ← cx.aside l x
      let own := (j.getObjValAs? String "text").toOption.getD ""
      match cx.range? q with
      | some (a, b) =>
        if renameFree (cx.text a b) == renameFree own then
          return [(key, toJson (cx.text a b)), (key ++ "Range", toJson #[a, b])]
        skelTypeMiss.modify (· + 1)
        if (← IO.getEnv "VLEAN_SKEL_DEBUG").isSome then
          IO.eprintln s!"skeleton: {key} of {d.userName} at {a}-{b} is {repr (cx.text a b)}, on its own {repr own}"
      | none => pure ()
      return [(key, j.getObjValD "text"), (key ++ "Terms", j.getObjValD "terms")]
    let base := [("name", toJson (displayName d.userName))] ++ (← piece "type" t tp) ++
                 [("binder", toJson (binderStr bi)), ("prop", toJson isP),
                  ("inaccessible", toJson (madeUpName orig))]
    match bound? with
    | some (x, q) => return Json.mkObj (base ++ (← piece "bound" x q))
    | none => return Json.mkObj base
  forallP (e : Expr) (p : SubExpr.Pos) (n : Nat) (cur : LocalContext) (binders premises : Array Json)
      (start : SubExpr.Pos) : MetaM Json := do
    let close (body : Json) : MetaM Json := do
      let some (a, b) := cx.range? start |
        if !premises.isEmpty then
          skelStats.modify fun (x, y) => (x, y + 1)
          return Json.mkObj [("k", "implies"), ("premises", toJson premises), ("body", body), ("printed", toJson false)]
        else if !binders.isEmpty then
          skelStats.modify fun (x, y) => (x, y + 1)
          return Json.mkObj [("k", "forall"), ("binders", toJson binders), ("body", body), ("printed", toJson false)]
        else return body
      if !premises.isEmpty then
        let t := cx.text a b
        unless (t.splitOn "→").length > 1 do
          skelStats.modify fun (x, y) => (x, y + 1)
          return Json.mkObj [("k", "implies"), ("premises", toJson premises), ("body", body), ("printed", toJson false)]
        return Json.mkObj [("k", "implies"), ("range", toJson #[a, b]), ("premises", toJson premises), ("body", body)]
      if !binders.isEmpty then
        let t := cx.text a b
        unless t.startsWith "∀" do
          skelStats.modify fun (x, y) => (x, y + 1)
          return Json.mkObj [("k", "forall"), ("binders", toJson binders), ("body", body), ("printed", toJson false)]
        return Json.mkObj [("k", "forall"), ("range", toJson #[a, b]), ("binders", toJson (shareGroupTypes (markHiddenNames t binders))), ("body", body)]
      return body
    match e with
    | .forallE bn t b bi =>
      let some l := cx.lctxAt? p.pushBindingBody (n + 1) | close (← skelFallback cx e p cur)
      let some d := cx.binderAt? l n | close (← skelFallback cx e p cur)
      let isP ← withLCtx cur cx.lis (try Meta.isProp t catch _ => pure false)
      let dep := b.hasLooseBVars
      let b' := (b.instantiate1 d.toExpr).consumeMData
      if isP && !dep && bi == .default then
        if !binders.isEmpty then
          return ← close (← forallP e p n cur #[] #[] p)
        let pj ← skelP cx t p.pushBindingDomain n cur
        forallP b' p.pushBindingBody (n + 1) l #[] (premises.push pj) start
      else
        if !premises.isEmpty then
          return ← close (← forallP e p n cur #[] #[] p)
        -- `∀ x, x ∈ s → P` is printed `∀ x ∈ s, P`
        match b' with
        | .forallE _ pt pb _ =>
          if !pb.hasLooseBVars && bi == .default && boundsVar d.toExpr pt then
            if let some l2 := cx.lctxAt? p.pushBindingBody.pushBindingBody (n + 2) then
              if let some d2 := cx.binderAt? l2 (n + 1) then
                let bj ← binderJ l d bn t p.pushBindingDomain bi isP (some (pt, p.pushBindingBody.pushBindingDomain))
                return ← forallP (pb.instantiate1 d2.toExpr).consumeMData p.pushBindingBody.pushBindingBody (n + 2) l2
                  (binders.push bj) #[] start
          forallP b' p.pushBindingBody (n + 1) l (binders.push (← binderJ l d bn t p.pushBindingDomain bi isP none)) #[] start
        | _ => forallP b' p.pushBindingBody (n + 1) l (binders.push (← binderJ l d bn t p.pushBindingDomain bi isP none)) #[] start
    | _ => close (← skelP cx e p n cur)
  existsP (e : Expr) (p : SubExpr.Pos) (n : Nat) (cur : LocalContext) (binders : Array Json)
      (start : SubExpr.Pos) : MetaM Json := do
    let e := e.consumeMData
    let done (body : Json) : MetaM Json := do
      if binders.isEmpty then return body
      match cx.range? start with
      | some (a, b) =>
        if (cx.text a b).startsWith "∃" then
          return Json.mkObj [("k", "exists"), ("range", toJson #[a, b]),
            ("binders", toJson (shareGroupTypes (markHiddenNames (cx.text a b) binders))), ("body", body)]
      | none => pure ()
      skelStats.modify fun (x, y) => (x, y + 1)
      return Json.mkObj [("k", "exists"), ("binders", toJson binders), ("body", body), ("printed", toJson false)]
    if e.isAppOfArity ``Exists 2 && e.appArg!.consumeMData.isLambda then
      let .lam bn t b bi := e.appArg!.consumeMData | unreachable!
      let lp := p.pushAppArg
      let some l := cx.lctxAt? lp.pushBindingBody (n + 1) | done (← skelFallback cx e p cur)
      let some d := cx.binderAt? l n | done (← skelFallback cx e p cur)
      let b' := (b.instantiate1 d.toExpr).consumeMData
      let isP ← withLCtx cur cx.lis (try Meta.isProp t catch _ => pure false)
      -- `∃ x, x ∈ s ∧ P` is printed `∃ x ∈ s, P`
      if b'.isAppOfArity ``And 2 && boundsVar d.toExpr b'.appFn!.appArg! then
        let q := lp.pushBindingBody
        let bj ← binderJ l d bn t lp.pushBindingDomain bi isP (some (b'.appFn!.appArg!, q.pushAppFn.pushAppArg))
        existsP b'.appArg! q.pushAppArg (n + 1) l (binders.push bj) start
      else existsP b' lp.pushBindingBody (n + 1) l (binders.push (← binderJ l d bn t lp.pushBindingDomain bi isP none)) start
    else
      if binders.isEmpty then return ← skelP cx e p n cur
      done (← skelP cx e p n cur)

/-- A statement printed once: its text, spans, terms, constants, and its skeleton read off that
print (see above). -/
def statementOf (root : LocalContext) (e : Expr) (withSkeleton : Bool) :
    MetaM (String × Array Span × Array TermSpan × Array Name × Option Json) := do
  let e ← instantiateMVars e
  let (t, pos, terms, cs, byTag) ← timed "ppE" <| termsOfFull root e
  if !withSkeleton then return (t, pos, terms, cs, none)
  let cx : SkelCx := { chars := t.toList.toArray, byTag, root, rootSize := root.decls.size
                       lis := ← getLocalInstances, cursor := ← IO.mkRef 0 }
  let skel ← timed "skeleton" <| try some <$> skelP cx e .root 0 root catch _ => pure none
  return (t, pos, terms, cs, skel)

/-- Everything a goal's rendering depends on (besides the environment): the goal, its case tag,
its instantiated target and hypotheses with their displayed names, the unassigned
metavariables that remain in them (with their names), and the options. Two nodes with equal
keys print identically, so the goal is printed once. -/
structure GoalKey where
  mvar : Name
  tag : Name
  type : SExpr
  hyps : Array (Name × Name × SExpr × Option SExpr × Bool × Bool × Bool)
  mvars : Array (Name × Name × Option SExpr)
  opts : String
  tagged : Bool
  deriving BEq, Hashable

initialize goalCache : IO.Ref (PersistentHashMap GoalKey (Goal × Array (String × Hyp) × Array Name)) ←
  IO.mkRef {}

def goalKeyOf (g : MVarId) (decl : MetavarDecl) (san : LocalContext) (tagged : Bool) : MetaM GoalKey := do
  let ty ← instantiateMVars decl.type
  let mut hs := #[]
  let mut es := #[ty]
  for d? in san.decls do
    let some d := d? | continue
    let t ← instantiateMVars d.type
    let v ← d.value?.mapM instantiateMVars
    es := es.push t
    if let some v := v then es := es.push v
    hs := hs.push (d.fvarId.name, d.userName, ⟨t⟩, v.map (⟨·⟩), d.binderInfo.isInstImplicit,
                   d.isImplementationDetail, d.isAuxDecl)
  return { mvar := g.name, tag := decl.userName, type := ⟨ty⟩, hyps := hs
           mvars := ← mvarNamesIn es, opts := (← printOptsKey), tagged }

/-- `VLEAN_INFOVIEW_CHECK`: goals checked, strings equal / different, and goals whose local
instances differ from those `localInstancesOf` recovers from the context alone. -/
initialize infoviewStats : IO.Ref (Nat × Nat × Nat × Nat × Nat) ← IO.mkRef (0, 0, 0, 0, 0)

/-- Compare a goal's stored texts with `Widget.goalToInteractive` (tags stripped), and its local
instances with those recovered from its local context. -/
def infoviewCheck (g : MVarId) (ours : String) (hs : Array (String × Hyp)) : MetaM Unit := do
  let some decl := (← getMCtx).findDecl? g | return
  let ig ← Widget.goalToInteractive g
  let byId : Std.HashMap String Hyp := hs.foldl (init := {}) fun m (k, h) => m.insert k h
  let mut eq := 0
  let mut ne := 0
  let mut omitted := 0
  if ig.type.stripTags == ours then eq := eq + 1 else
    ne := ne + 1; IO.eprintln s!"infoview: target {g.name}\n  ours: {ours}\n  lean: {ig.type.stripTags}"
  for b in ig.hyps do
    for f in b.fvarIds do
      let some h := byId[toString f.name]? | continue
      if h.type == b.type.stripTags then eq := eq + 1 else
        ne := ne + 1; IO.eprintln s!"infoview: hyp {f.name}\n  ours: {h.type}\n  lean: {b.type.stripTags}"
      if let (some v, some bv) := (h.value?, b.val?) then
        -- the infoview hides a deep `let` value (`ppGoal.shouldShowLetValue`); we keep it
        if bv.stripTags == "⋯" then omitted := omitted + 1 else
        if v == bv.stripTags then eq := eq + 1 else
          ne := ne + 1; IO.eprintln s!"infoview: value {f.name}\n  ours: {v}\n  lean: {bv.stripTags}"
  let rec' ← localInstancesOf decl.lctx
  let same := rec'.map (·.fvar) == decl.localInstances.map (·.fvar)
  unless same do
    IO.eprintln s!"infoview: local instances of {g.name} differ: recovered {rec'.map (·.fvar)}, Lean {decl.localInstances.map (·.fvar)}"
  infoviewStats.modify fun (n, a, b, c, o) => (n + 1, a + eq, b + ne, c + (if same then 0 else 1), o + omitted)

def goalOf (g : MVarId) (tagged : Bool) : MetaM (Goal × Array (String × Hyp) × Array Name) := do
  let some decl := (← getMCtx).findDecl? g
    | return ({ mvarId := toString g.name, type := "<unknown mvar>", hyps := #[] }, #[], #[])
  let san ← timed "goal.sanitized" <| sanitized decl.lctx
  let key ← timed "goalKey" <| goalKeyOf g decl san tagged
  if let some r := (← lookup goalCache key) then return r
  let r ← timed "goal.miss" <| withLCtx san decl.localInstances do
    let tag := if decl.userName.isAnonymous then none else some (toString decl.userName.eraseMacroScopes)
    let (hs, hc) ← timed "goal.hyps" <| hypsOf decl.lctx san
    let ty ← instantiateMVars decl.type
    let cfg ← configRef.get
    let (tyS, spans, terms, tc, skel) ← statementOf san ty cfg.goalSkeleton
    let (spans, terms) := if cfg.tagged then (some spans, some terms) else (none, none)
    let skel := skel.filter fun j => j.getObjValD "k" != Json.str "leaf"
    return (({ mvarId := toString g.name, caseTag? := tag, type := tyS
               hyps := hs.map (·.1), targetSpans? := spans, targetTerms? := terms
               targetSkeleton? := skel } : Goal), hs, hc ++ tc)
  if (← IO.getEnv "VLEAN_INFOVIEW_CHECK").isSome then infoviewCheck g r.1.type r.2.1
  goalCache.modify (·.insert key r)
  return r

/-! ## Step anatomy -/

/-- One argument of an application (JSON object):
`{idx, binder, kind, ref?, text?, size, goals?, fvars?, headKind?, head?, args?, lambda?, body?}`.
`kind`: newGoal (an mvar for a goal in `produced`), bound (a variable bound by an enclosing
`fun` in this term), hole (another unassigned mvar, or a `?_`
written in the source), hyp (a local fvar), term (anything else). Small `term` arguments are
broken down recursively (`head`, `args`; `lambda` + `body` for functions). -/
abbrev Arg := Json

/-- A new hypothesis that Lean introduced (through a delayed-assigned metavariable) with a
value built from these fvars. Read from the proof term, not guessed. -/
structure Derived where
  newFVar : String
  fromFVars : Array String
  deriving ToJson, Inhabited

structure Anatomy where
  goal? : Option String         -- the goal this term was assigned to (tactic steps)
  headKind : String             -- const / fvar / mvar / lambda / let / proj / lit / sort / forall / other
  head? : Option String         -- constant name, fvar id or mvar id
  lambdaBinders? : Option (Array Json) := none   -- `{name, type, isProof}` per binder
  args : Array Json
  usedFVars : Array String
  constants : Array Nat         -- indices into the top-level `constantNames` list
  size : Nat
  text? : Option String
  derived : Array Derived
  isProof? : Option Bool := none  -- true: the term is a proof (its type is a proposition)
  prop? : Option String := none   -- then: the statement it proves, as Lean prints it
  propRel? : Option Json := none  -- a written proof node: the statement as a Relation (an index
                                  -- into the top-level `props` table once registered)
  propAt? : Option Json := none   -- (round 11) every proof: `prop` with its pieces, a Relation
                                  -- (an index into `props` once registered)
  deriving ToJson, Inhabited

structure ConstInfo where
  type : String
  binders : Array (String × String × String)   -- (name, binder info, pretty-printed type)
  doc? : Option String := none                 -- docstring, if any
  module? : Option String := none              -- home module (absent: declared in this file)
  kind : String := ""                          -- see `constKind`
  typeSpans? : Option (Array Span) := none       -- (round 11) the pieces of `type`, as a goal's
  typeTerms? : Option (Array TermSpan) := none   -- `targetSpans` / `targetTerms` index its text
  deriving ToJson

/-- Follow a delayed assignment and plain mvar-to-mvar assignments to the goal it stands for. -/
partial def resolveMVar (m : MVarId) : MetaM MVarId := do
  if let some d ← getDelayedMVarAssignment? m then return ← resolveMVar d.mvarIdPending
  match (← getExprMVarAssignment? m) with
  | some e => match e.consumeMData.getAppFn with
    | .mvar m' => resolveMVar m'
    | _ => return m
  | none => return m

partial def collectDerived (e : Expr) : MetaM (Array Derived) := do
  let r ← (go e).run #[]
  return r.2
where
  go (e : Expr) : StateT (Array Derived) MetaM Unit := do
    match e with
    | .app .. =>
      let fn := e.getAppFn
      let args := e.getAppArgs
      if let .mvar m := fn then
        if let some d ← getDelayedMVarAssignment? m then
          for i in [:min d.fvars.size args.size] do
            if let .fvar nf := d.fvars[i]! then
              modify (·.push { newFVar := toString nf.name
                               fromFVars := (collectFVarIds args[i]!).map (toString ·.name) })
      go fn
      for a in args do go a
    | .lam _ t b _ | .forallE _ t b _ => go t; go b
    | .letE _ t v b _ => go t; go v; go b
    | .mdata _ b | .proj _ _ b => go b
    | _ => pure ()

/-- New hypotheses and what their values are built from, read off the metavariable context
without instantiating it: from `e`, follow assigned metavariables (beta-reducing their values
applied to arguments) and, at a delayed-assigned one applied to arguments, record each of its
binders against the fvars of the argument it receives, then go on into its pending goal.
Instantiating loses these when the binder occurs only in a nested goal's context (`rw … at h`
with later hypotheses reverted and re-introduced: `?d (Eq.mp pr h)` becomes
`(fun h₁ h₂ => ?e h₁ h₂) h₁ h₂`, the new `h` only in `?e`'s context). -/
partial def rawDerived (e : Expr) (fuel : Nat := 64) : MetaM (Array Derived) := do
  let r ← (go fuel e).run #[]
  return r.2
where
  go (fuel : Nat) (e : Expr) : StateT (Array Derived) MetaM Unit := do
    if fuel == 0 then return
    let e := e.headBeta.consumeMData
    match e.getAppFn.consumeMData with
    | .mvar m =>
      let args := e.getAppArgs
      if let some d ← getDelayedMVarAssignment? m then
        for i in [:min d.fvars.size args.size] do
          if let .fvar nf := d.fvars[i]! then
            let fs := (collectFVarIds args[i]!).map (toString ·.name)
            unless (← get).any (fun x => x.newFVar == toString nf.name && x.fromFVars == fs) do
              modify (·.push { newFVar := toString nf.name, fromFVars := fs })
        go (fuel - 1) (mkAppN (mkMVar d.mvarIdPending) (args.extract d.fvars.size args.size))
      else if let some v ← getExprMVarAssignment? m then
        go (fuel - 1) (mkAppN v args)
    | .lam .. => lambdaTelescope e fun _ b => go (fuel - 1) b
    | _ => pure ()

/-- Replace each delayed-assigned metavariable application `?d a₁ … aₙ` whose pending goal has
been assigned (in the current mctx) by that assignment with the delayed binders substituted by
the arguments, exactly as `instantiateMVars` does for fully assigned ones. Those whose pending
goal is still open (the new goals) are kept, so their arguments show how new hypotheses are
built. -/
partial def expandDelayed (e : Expr) : MetaM Expr := do
  let e ← instantiateMVars e
  Core.transform e (post := fun e => do
    if let .mvar m := e.getAppFn then
      if let some d ← getDelayedMVarAssignment? m then
        let args := e.getAppArgs
        let n := d.fvars.size
        if args.size ≥ n then
          let pv ← instantiateMVars (mkMVar d.mvarIdPending)
          if !pv.isMVar then
            let v ← expandDelayed pv
            let r := (v.abstract d.fvars).instantiateRev (args.extract 0 n)
            return .done (mkAppN r (args.extract n args.size))
    return .continue)

/-! ## Auxiliary constants

The elaborator generates constants of its own: `foo._simp_1` (a `simp` lemma restated as an
equation of propositions), `foo._proof_1` (an abstracted proof), `foo.match_1` (a compiled
`match`), `foo.eq_1` (an equation lemma), `_abel_`, `omega_`, `_aux`, … A term that uses
`simp [bar]` mentions `foo._simp_1`, not `bar`. Wherever constants are collected, such a constant
is replaced by the non-auxiliary constants its own type and value mention, transitively.
The test is Lean's own: `(privateToUserName n).isInternalDetail` (a component starting with `_`,
or one of `eq_N`, `match_N`, `proof_N`, `omega_N`, or numeric). -/

/-- The imports in full (`private` level), when they were loaded: `module` files see only the
exported view of their imports, where theorems (`_simp_1` among them) have no value. -/
initialize fullEnvRef : IO.Ref (Option Environment) ← IO.mkRef none

def isAuxConst (n : Name) : Bool := (privateToUserName n).isInternalDetail

initialize auxCache : IO.Ref (PersistentHashMap Name (Array Name)) ← IO.mkRef {}

/-- `ns` with every auxiliary constant replaced by what it stands on, sorted, without repeats. -/
partial def expandAuxIn (env : Environment) (ns : Array Name) : IO (Array Name) := do
  let full? ← fullEnvRef.get
  let env := env.setExporting false
  let rec go (n : Name) (visiting : List Name) : IO (Array Name) := do
    if !isAuxConst n then return #[n]
    if let some r := (← auxCache.get).find? n then return r
    if visiting.contains n then return #[]
    let ci? := match env.find? n with
      | some ci => if ci.value?.isSome || full?.isNone then some ci else (full?.bind (·.find? n)).orElse fun _ => some ci
      | none => full?.bind (·.find? n)
    let some ci := ci? | return #[]
    let deps := ci.type.getUsedConstants ++ ((ci.value? (allowOpaque := true)).map (·.getUsedConstants) |>.getD #[])
    let mut out : Array Name := #[]
    for d in deps do
      for x in ← go d (n :: visiting) do
        unless out.contains x do out := out.push x
    auxCache.modify (·.insert n out)
    return out
  let mut out : Std.HashSet Name := {}
  for n in ns do
    for x in ← go n [] do out := out.insert x
  return out.toArray.qsort (toString · < toString ·)

def expandAux (ns : Array Name) : MetaM (Array Name) := do
  expandAuxIn (← getEnv) ns

/-- Head of an application. A variable bound inside the term itself (not in `outer`) is
`bound`, named by its display name: its internal id is a fresh, meaningless one. -/
def headOf (outer : LocalContext) (fn : Expr) : MetaM (String × Option String) := do
  match fn with
  | .const n _ => return if isAuxConst n then ("aux", none) else ("const", some (toString n))
  | .fvar f =>
    if outer.contains f then return ("fvar", some (toString f.name))
    else return ("bound", some (displayName (← f.getUserName)))
  | .mvar m => return ("mvar", some (toString (← resolveMVar m).name))
  | .lam .. => return ("lambda", none) | .letE .. => return ("let", none)
  | .proj .. => return ("proj", none) | .lit .. => return ("lit", none)
  | .sort .. => return ("sort", none) | .forallE .. => return ("forall", none)
  | _ => return ("other", none)

/-- A relation (the statement of a `calc` step, what a `calc` block proves, what a proof term
proves), printed with typed spans as goal targets are, and the spans of its two sides: for an
application whose last two arguments are explicit (`a = b`, `a ≤ b`, `p ∧ q`, `a ∈ s`), those
two arguments' spans (`SubExpr` positions `/0/1` and `/1`), the one printed first as `lhs`. -/
def relationJson (root : LocalContext) (e : Expr) : MetaM (Json × Array Name) := do
  let e ← instantiateMVars e
  let (txt, pos, terms, cs) ← termsOf root e
  -- a side printed with binder notation (`∑ p ∈ s, f p`) tags its bound variable with the
  -- side's own position as well: the side is the widest span with that tag
  let side (tag : String) : Option (Nat × Nat) :=
    pos.foldl (init := none) fun acc sp =>
      if sp.tag != tag then acc else match acc with
        | some (a, b) => some (min a sp.s, max b sp.e)
        | none => some (sp.s, sp.e)
  let e' := e.consumeMData
  let fn := e'.getAppFn.consumeMData
  let head := fn.constName?.map toString
  let n := e'.getAppNumArgs
  let explicit2 ← if n ≥ 2 then
      try
        let fi ← getFunInfoNArgs fn n
        pure (fi.paramInfo.size == n && fi.paramInfo[n-1]!.binderInfo.isExplicit &&
              fi.paramInfo[n-2]!.binderInfo.isExplicit)
      catch _ => pure false
    else pure false
  let sides := if explicit2 then
      match side "/0/1", side "/1" with
      | some a, some b =>
        let (l, r) := if a.1 ≤ b.1 then (a, b) else (b, a)
        -- only an infix relation: the sides are the whole printed sides with one sign between
        let mid := (txt.toList.drop l.2).take (r.1 - l.2)
        let sign := ((mid.dropWhile Char.isWhitespace).reverse.dropWhile Char.isWhitespace)
        if l.1 == 0 && r.2 == txt.length && l.2 ≤ r.1 && !sign.isEmpty && !sign.any Char.isWhitespace then
          [("lhs", toJson #[l.1, l.2]), ("rhs", toJson #[r.1, r.2])]
        else []
      | _, _ => []
    else []
  return (Json.mkObj ([("text", toJson txt), ("spans", toJson pos), ("terms", toJson terms)] ++
    (match head with | some h => [("head", toJson h)] | none => []) ++ sides), cs)

/-- `some (statement, type)` when `e` is a proof (its type is a proposition), in the current
local context: the statement as Lean prints it, and the proposition itself. -/
def propOf? (e : Expr) : MetaM (Option (String × Expr)) := do
  try
    let ty ← instantiateMVars (← inferType e)
    if ← isProp ty then return some (← ppCached ty, ty) else return none
  catch _ => return none

/-- (round 11) The applications the reader's typesetter lays out by structure or marks.
THIS LIST MIRRORS THE TYPESETTER (`app/src/lib/derive/pieces.ts` and what it lays out next):
change it when the typesetter learns a new shape. A power; a root; a division (a fraction on a
field, a mark on ℕ and ℤ) and the integer division and remainder functions; a sum or product
over a finset; absolute value; floor and ceiling; binomial; factorial. `HSub.hSub` counts only at
type ℕ (a subtraction that stops at 0), see `laidOutApp`. -/
def laidOutHeads : List Name :=
  [``HPow.hPow, `Real.sqrt, `NNReal.sqrt, ``HDiv.hDiv, ``Nat.div, `Int.div, ``Int.ediv, ``Int.emod,
   ``Nat.sub, `Finset.sum, `Finset.prod, `abs, `Int.floor, `Int.ceil, `Nat.floor, `Nat.ceil,
   `Nat.choose, `Nat.factorial]

/-- Whether `e` is an application the typesetter lays out (`laidOutHeads`, or `HSub.hSub` at ℕ). -/
def laidOutApp (e : Expr) : Bool :=
  match e.getAppFn with
  | .const n _ =>
    laidOutHeads.contains n ||
      (n == ``HSub.hSub && e.getAppNumArgs ≥ 1 && (e.getArg! 0).consumeMData.isConstOf ``Nat)
  | _ => false

/-- (round 11) A statement gets Lean's pieces exactly when it holds an application the typesetter
lays out (anywhere in it; then all its pieces, as a goal has). `VLEAN_ALL_PIECES=1`: every
statement (the full form, measured at +54%). -/
initialize allPiecesRef : IO.Ref Bool ← IO.mkRef false
def wantsPieces (e : Expr) : MetaM Bool := do
  if ← allPiecesRef.get then return true
  let e ← instantiateMVars e
  return (e.find? laidOutApp).isSome

/-- (round 11) A statement already printed as `txt` (by `ppCached`), as a Relation with its
pieces: the same text (a different one is counted in `stats.termsMismatched`). Absent when typed
spans are off. -/
def statementRel (root : LocalContext) (txt : String) (ty : Expr) : MetaM (Option Json) := do
  unless (← configRef.get).tagged do return none
  unless ← wantsPieces ty do return none
  let (j, _) ← timed "statementRel" <| relationJson root ty
  if (j.getObjValAs? String "text").toOption != some txt then mismatchRef.modify (· + 1)
  return some j

/-- `propAt` (and `expectedAt`) for a proof's statement (and the statement expected there). -/
def statementFields (root : LocalContext) (p? : Option (String × Expr))
    (exp? : Option (String × Expr) := none) : MetaM (List (String × Option Json)) := do
  let p ← match p? with
    | some (s, ty) => pure [("propAt", ← statementRel root s ty)]
    | none => pure []
  let x ← match exp? with
    | some (s, ty) => pure [("expectedAt", ← statementRel root s ty)]
    | none => pure []
  return p ++ x

def proofFields (p? : Option (String × Expr)) : List (String × Option Json) :=
  match p? with
  | some (p, _) => [("isProof", some (toJson true)), ("prop", some (toJson p))]
  | none => []

/-- A written proof node (`written` holds what the author's own term syntax in the step
elaborated to): its statement as a full Relation, `propRel`, kept as an object until
`registerAnatomy` puts it in the `props` table. -/
def propRelField (root : LocalContext) (written : Std.HashSet SExpr) (e : Expr)
    (p? : Option (String × Expr)) : StateT (List Name) MetaM (List (String × Option Json)) := do
  match p? with
  | some (_, ty) =>
    if written.contains ⟨e⟩ then
      let (j, cs) ← relationJson root ty
      modify (cs.toList ++ ·)
      return [("propRel", some j)]
    else return []
  | none => return []

def objOpt (fs : List (String × Option Json)) : Json :=
  Json.mkObj (fs.filterMap fun (k, v) => v.map (k, ·))

/-- A binder of a function, as a hypothesis reads: its name, its type (printed in the context
of the binders before it), and whether it is a proof. -/
def binderJson (x : Expr) : MetaM Json := do
  let ty ← instantiateMVars (← inferType x)
  let ip ← try isProp ty catch _ => pure false
  return Json.mkObj [("name", toJson (displayName (← x.fvarId!.getUserName))),
                     ("type", toJson (← ppCached ty)), ("isProof", toJson ip)]

mutual
/-- Arguments of `fn args`, each classified, small `term`s broken down to `depth`. -/
partial def argsJson (outer : LocalContext) (fn : Expr) (args : Array Expr) (produced : List MVarId)
    (rawArgs? : Option (Array Expr)) (depth : Nat) (written : Std.HashSet SExpr := {}) :
    StateT (List Name) MetaM (Array Json) := do
  let finfo ← try some <$> getFunInfoNArgs fn args.size catch _ => pure none
  let mut out := #[]
  for i in [:args.size] do
    let a := args[i]!.consumeMData
    let binder := match finfo with
      | some fi => if h : i < fi.paramInfo.size then binderStr fi.paramInfo[i].binderInfo else "unknown"
      | none => "unknown"
    let raw : Option Expr := (rawArgs?.bind (·[i]?)).map (·.consumeMData)
    let rawHole ← match raw with
      | some (.mvar m) => do
        let k := (← getMCtx).findDecl? m |>.map (·.kind)
        pure (if k.any (·.isSyntheticOpaque) then some m else none)
      | _ => pure none
    let sz ← exprSize a
    let (kind, ref?) ← do
      if let some m := rawHole then pure ("hole", some (toString m.name))
      else match a.getAppFn with
        | .mvar m => do
          let r ← resolveMVar m
          if produced.contains r then pure ("newGoal", some (toString r.name))
          else pure ("hole", some (toString r.name))
        | .fvar f =>
          if !a.isFVar then pure ("term", none)
          else if outer.contains f then pure ("hyp", some (toString f.name))
          else pure ("bound", some (displayName (← f.getUserName)))   -- bound by an enclosing `fun`
        | _ => pure ("term", none)
    let text? ← if kind == "term" || kind == "hole" then ppSmall a else pure none
    let pr ← propOf? a
    -- a bare hypothesis needs no Relation: its statement is in `hyps`
    let isWritten := kind != "hyp" && pr.isSome && written.contains ⟨a⟩
    -- what the function expects at this position (its parameter type, instantiated with the
    -- arguments before it), when it prints differently from what the argument proves: Lean
    -- accepted the one as the other (by unfolding, coercion, …)
    let exp? ← match pr with
      | some (p, _) => do
        try
          let t ← instantiateMVars (← instantiateForall (← inferType fn) (args.extract 0 i))
          match t with
          | .forallE _ d _ _ =>
            -- beta-reduced, as Lean shows an expected type: instantiating the parameter type
            -- with the arguments leaves redexes (`(fun i => i + …) x`)
            let d ← Core.betaReduce (← instantiateMVars d)
            let ds ← ppCached d
            pure (if ds != p then some (ds, d) else none)
          | _ => pure none
        catch _ => pure none
      | none => pure none
    let base := [("idx", some (toJson i)), ("binder", some (toJson binder)), ("kind", some (toJson kind)),
                 ("ref", ref?.map toJson), ("text", text?.map toJson), ("size", some (toJson sz))] ++
                proofFields pr ++ [("expected", exp?.map (toJson ·.1))] ++
                (← statementFields outer pr exp?) ++
                (← if isWritten then propRelField outer written a pr else pure []) ++
                (← match isWritten, exp? with
                  | true, some (_, d) => do
                    let (j, cs) ← relationJson outer d
                    modify (cs.toList ++ ·)
                    pure [("expectedRel", some j)]
                  | _, _ => pure [])
    -- only explicit arguments are broken down (implicit ones are types and instances)
    let extra ← if kind == "term" then termParts outer a produced (if binder == "explicit" then depth else 0) written
      else pure []
    out := out.push (objOpt (base ++ extra))
  return out

/-- For a `term` argument: the goals and fvars it contains, and (if small enough) its
head/arguments or lambda binders/body. -/
partial def termParts (outer : LocalContext) (a : Expr) (produced : List MVarId) (depth : Nat)
    (written : Std.HashSet SExpr := {}) : StateT (List Name) MetaM (List (String × Option Json)) := do
  let goals ← (a.collectMVars {}).result.toList.filterMapM fun m => do
    let r ← resolveMVar m
    return if produced.contains r then some (toString r.name) else none
  let fvs := (collectFVarIds a).filter outer.contains |>.map (toString ·.name)
  let common := [("goals", if goals.isEmpty then none else some (toJson goals.eraseDups)),
                 ("fvars", if fvs.isEmpty then none else some (toJson fvs))]
  if depth == 0 || (← exprSize a) > 400 then return common
  if a.isLambda then
    lambdaTelescope a fun xs body => do
      let names ← xs.mapM fun x => return displayName (← x.fvarId!.getUserName)
      -- each binder as a hypothesis reads: its type in the context of the binders before it,
      -- and whether it is a proof (`Suppose hi : x ∈ range n`) or a value (`Take any x`)
      let binders ← xs.mapM fun x => binderJson x
      let b := body.consumeMData
      let pb ← propOf? b
      let fn := b.getAppFn.consumeMData
      let (hk, h) ← headOf outer fn
      if let .const n _ := fn then modify (n :: ·)
      let args ← if b.isApp then some <$> argsJson outer fn b.getAppArgs produced none (depth - 1) written else pure none
      return common ++ [("lambda", some (toJson names)), ("lambdaBinders", some (toJson binders)),
        ("body", some (objOpt ([("headKind", some (toJson hk)), ("head", h.map toJson),
                               ("args", args.map toJson), ("text", (← ppSmall b).map toJson)] ++
                               proofFields pb ++ (← statementFields outer pb))))]
  else if a.isApp then
    let fn := a.getAppFn.consumeMData
    let (hk, h) ← headOf outer fn
    if let .const n _ := fn then modify (n :: ·)
    let args ← argsJson outer fn a.getAppArgs produced none (depth - 1) written
    return common ++ [("headKind", some (toJson hk)), ("head", h.map toJson), ("args", some (toJson args))]
  else return common
end

/-- Anatomy of `e`. `produced`: goal ids counted as new goals. `rawArgs?`: for term steps, the
un-instantiated arguments, so that `?_`-style holes can be recognised. Returns the anatomy,
the constants appearing as heads (for the constants table) and all constants used. -/
def anatomyOf (e : Expr) (produced : List MVarId) (goal? : Option String)
    (rawArgs? : Option (Array Expr) := none) (written : Std.HashSet SExpr := {}) :
    MetaM (Anatomy × List Name × Array Name) := do
  let e ← timed "ana.expand" <| expandDelayed e
  let e := e.consumeMData
  let size ← timed "ana.size" <| exprSize e
  let usedFVars := (collectFVarIds e).map (toString ·.name)
  let consts ← expandAux e.getUsedConstants
  let fn := e.getAppFn.consumeMData
  let (headKind, head?) ← headOf (← getLCtx) fn
  -- a function applied (`(fun h => …) p`, what `have` and `show` leave): its binders, each as
  -- a hypothesis reads, as on a lambda argument
  let lambdaBinders? ← if fn.isLambda then
      some <$> (try lambdaTelescope fn fun xs _ => xs.mapM binderJson catch _ => pure #[])
    else pure none
  -- huge automation terms: no argument breakdown
  let outer ← getLCtx
  let prop? ← timed "ana.prop" <| propOf? e
  let ((args, rootRel), heads) ← timed "ana.args" <| (do
      let args ← if e.isApp && size ≤ 5000 then argsJson outer fn e.getAppArgs produced rawArgs? 3 written
        else pure #[]
      let rootRel ← if e.isFVar then pure [] else propRelField outer written e prop?
      return (args, rootRel)).run (match fn with | .const n _ => [n] | _ => [])
  let propAt? ← match prop? with
    | some (s, ty) => statementRel outer s ty
    | none => pure none
  let derived ← timed "ana.derived" <| collectDerived e
  let text? ← timed "ana.text" <| ppSmall e 300 300
  return ({ goal?, headKind, head?, lambdaBinders?, args, usedFVars, constants := #[]
            size, text?, derived, isProof? := prop?.map fun _ => true, prop? := prop?.map (·.1)
            propRel? := rootRel.head?.bind (·.2), propAt? },
          (← expandAux heads.toArray).toList, consts)

/-! ## Eliminators applied (`induction`, `cases`, …): the claim with a slot

Read from the proof term: the eliminator application in the step's term, its motive (the goal
with the targets abstracted) and its minor premises (one per case). The slot's places are the
positions of the motive's bound variables in its body (`SubExpr.Pos`), mapped to the printed
spans with that position; never found by searching the text. -/

/-- Positions of each marker fvar in `e`, as `SubExpr.Pos` (the delaborator's). -/
partial def markerPositions (markers : Array FVarId) (e : Expr) (pos : SubExpr.Pos)
    (acc : Array (Array SubExpr.Pos)) : Array (Array SubExpr.Pos) :=
  match e with
  | .fvar f => match markers.findIdx? (· == f) with
    | some i => acc.modify i (·.push pos)
    | none => acc
  | .app f a => markerPositions markers a pos.pushAppArg (markerPositions markers f pos.pushAppFn acc)
  | .lam _ t b _ | .forallE _ t b _ =>
    markerPositions markers b pos.pushBindingBody (markerPositions markers t pos.pushBindingDomain acc)
  | .letE _ t v b _ =>
    markerPositions markers b pos.pushLetBody
      (markerPositions markers v pos.pushLetValue (markerPositions markers t pos.pushLetVarType acc))
  | .mdata _ b => markerPositions markers b pos acc
  | .proj _ _ b => markerPositions markers b pos.pushProj acc
  | _ => acc

/-- `e` with metavariables instantiated and metadata dropped, for comparing shapes. -/
def cleanE (e : Expr) : MetaM Expr := do
  Core.transform (← instantiateMVars e) (post := fun x => match x with
    | .mdata _ b => return .done b
    | _ => return .continue)

/-- The printed range of each position: the widest span the tagged printer gives it. Positions
without a printed piece are counted. -/
def slotRanges (spans : Array Span) (ps : Array (Array SubExpr.Pos)) : Array (Array (Array Nat)) × Nat :=
  ps.foldl (init := (#[], 0)) fun (out, hidden) qs =>
    let (rs, h) := qs.foldl (init := ((#[] : Array (Array Nat)), hidden)) fun (rs, h) q =>
      let tag := q.toString
      let w := spans.foldl (init := none) fun acc sp =>
        if sp.tag != tag then acc else match acc with
          | some (a, b) => some (min a sp.s, max b sp.e)
          | none => some (sp.s, sp.e)
      match w with
      | some (a, b) => if rs.contains #[a, b] then (rs, h) else (rs.push #[a, b], h)
      | none => (rs, h + 1)
    (out.push rs, h)

/-- A printed expression: text, positional spans and typed terms, and whether it is a proof. -/
def printedJson (root : LocalContext) (e : Expr) : MetaM (Json × Array Name) := do
  let (t, pos, terms, cs) ← termsOf root (← instantiateMVars e)
  let ip ← try isProof e catch _ => pure false
  return (Json.mkObj [("text", toJson t), ("spans", toJson pos), ("terms", toJson terms),
                      ("isProof", toJson ip)], cs)

/-- Substitutions in a step's proof term: every `Eq.rec` / `Eq.ndrec` (what `subst` builds,
printed `h ▸ e`) whose equation has, on one side, a local that is one of `vars` (the locals the
step took away), and on the other a term without it, as (that variable, the term read in the
context `after`). The term is followed through assignments and delayed assignments. Lean's
`revert`/`intro` inside the step make new locals for old ones: a delayed assignment `?g x`
whose pending goal's local is `y` says `y` is `x` again, so a local of the equation is traced
back to the variable it was made from, and the locals of the term forward to those of `after`
(through the same links; a variable bound by a `fun` of the term is a placeholder that the
delayed assignment below it names). When the term keeps a local that `after` does not have,
it is `none`. At most `fuel` nodes. -/
partial def eqRecSubsts (e : Expr) (vars : Array FVarId) (after : LocalContext) (fuel : Nat := 100000) :
    MetaM (Array (FVarId × Option Expr)) := do
  let n ← IO.mkRef fuel
  let cands ← IO.mkRef (#[] : Array (FVarId × Expr))
  let fwd ← IO.mkRef (({} : Std.HashMap FVarId FVarId))
  let seen ← IO.mkRef (({} : Std.HashSet Expr))
  let rec go (e : Expr) : MetaM Unit := do
    if (← n.get) == 0 then return
    n.modify (· - 1)
    if (← seen.get).contains e then return
    seen.modify (·.insert e)
    match e with
    | .app .. | .mvar .. =>
      let fn := e.getAppFn
      let args := e.getAppArgs
      -- a `fun` applied (what `revert`, `intro` leave): its variables are the arguments
      if fn.isLambda then return ← go e.headBeta
      if let .mvar m := fn then
        if let some d ← getDelayedMVarAssignment? m then
          for i in [:min d.fvars.size args.size] do
            if let (.fvar p, .fvar f) := (args[i]!.consumeMData, d.fvars[i]!) then
              if p != f then fwd.modify (·.insert p f)
          if let some v ← getExprMVarAssignment? d.mvarIdPending then go v
        else if let some v ← getExprMVarAssignment? m then go (v.beta args)
      if (fn.isConstOf ``Eq.rec || fn.isConstOf ``Eq.ndrec) && args.size ≥ 6 then
        let a := (← instantiateMVars args[1]!).consumeMData
        let b := (← instantiateMVars args[4]!).consumeMData
        for (x, t) in [(b, a), (a, b)] do
          if let .fvar f := x then
            if !t.containsFVar f && !t.hasLooseBVars then cands.modify (·.push (f, t))
      unless fn.isMVar do go fn
      for x in args do go x
    | .lam _ _ b _ =>
      -- binder types are not followed (a substitution is a term, not a type)
      go (b.instantiate1 (.fvar (← mkFreshFVarId)))
    | .letE _ _ v b _ =>
      go v
      go (b.instantiate1 (.fvar (← mkFreshFVarId)))
    | .mdata _ b | .proj _ _ b => go b
    | _ => pure ()
  go e
  let fw ← fwd.get
  let back : Std.HashMap FVarId FVarId := fw.fold (init := {}) fun m p f => m.insert f p
  let origin (f : FVarId) : Option FVarId := Id.run do
    let mut x := f
    for _ in [:64] do
      if vars.contains x then return some x
      match back[x]? with
      | some p => x := p
      | none => return none
    return none
  let forward (f : FVarId) : Option FVarId := Id.run do
    let mut x := f
    for _ in [:64] do
      if after.contains x then return some x
      match fw[x]? with
      | some y => x := y
      | none => return none
    return none
  let mut out : Array (FVarId × Option Expr) := #[]
  for (f, t) in ← cands.get do
    let some v := origin f | continue
    if out.any (·.1 == v) then continue
    let fs := collectFVarIds t
    let tos := fs.map forward
    if tos.all (·.isSome) then
      out := out.push (v, some (t.replaceFVars (fs.map mkFVar) (tos.map fun y => mkFVar y.get!)))
    else out := out.push (v, none)
  return out

/-- The eliminator application in a goal's term, following the goal's assignment and the
delayed assignments (`intro`, `generalize`) above it. Minor premises are left raw (not
instantiated): their delayed assignments say which hypotheses each case introduced. -/
partial def findElim (e : Expr) (fuel : Nat) : MetaM (Option (Expr × Array Expr × ElimInfo)) := do
  if fuel == 0 then return none
  let e := e.consumeMData.headBeta
  match e.getAppFn.consumeMData with
  | .mvar m =>
    let args := e.getAppArgs
    if let some d ← getDelayedMVarAssignment? m then
      if args.size < d.fvars.size then return none
      let some v ← getExprMVarAssignment? d.mvarIdPending | return none
      let r := (v.abstract d.fvars).instantiateRev (args.extract 0 d.fvars.size)
      findElim (mkAppN r (args.extract d.fvars.size args.size)) (fuel - 1)
    else if let some v ← getExprMVarAssignment? m then findElim (mkAppN v args) (fuel - 1)
    else return none
  | .const _ _ =>
    let fn := e.getAppFn.consumeMData
    let args := e.getAppArgs
    let info? ← try some <$> getElimExprInfo fn catch _ => pure none
    if let some info := info? then
      if !info.targetsPos.isEmpty && info.motivePos < args.size && info.targetsPos.all (· < args.size) then
        let motive ← instantiateMVars args[info.motivePos]!
        if motive.consumeMData.isLambda && !motive.hasLooseBVars then
          return some (fn, args, info)
    for a in args do
      if let some r ← findElim a (fuel - 1) then return some r
    return none
  | .lam .. => findElim e.bindingBody! (fuel - 1)
  | .letE _ _ v b _ =>
    if let some r ← findElim v (fuel - 1) then return some r
    findElim b (fuel - 1)
  | _ => return none

/-- A minor premise, raw: its binders (lambdas, across the `intro` layers Lean made) mapped
through the delayed assignments to the hypotheses they became, and the goal the case is left
as. `want`: how many binders the eliminator and the re-introduced (generalized) hypotheses
account for; binders past that are the case's own proof. -/
partial def peelMinor (minor : Expr) (want : Nat) (after : List MVarId) :
    MetaM (Array (Option FVarId) × Option MVarId × Option MVarId) := do
  let mut e := minor
  let mut phs : Array FVarId := #[]
  let mut binders : Array (Option FVarId) := #[]
  let mut goal? : Option MVarId := none
  for _ in [0:64] do
    e := e.consumeMData.headBeta
    if e.isLambda then
      if binders.size ≥ want then break
      let ph ← mkFreshFVarId
      phs := phs.push ph
      binders := binders.push none
      e := e.bindingBody!.instantiate1 (.fvar ph)
      continue
    match e.getAppFn.consumeMData with
    | .mvar m =>
      let args := e.getAppArgs
      if let some d ← getDelayedMVarAssignment? m then
        for i in [:min d.fvars.size args.size] do
          if let .fvar p := args[i]!.consumeMData then
            if let some j := phs.findIdx? (· == p) then
              if let .fvar nf := d.fvars[i]! then binders := binders.set! j (some nf)
        goal? := some d.mvarIdPending
        if binders.size ≥ want then break
        match ← getExprMVarAssignment? d.mvarIdPending with
        | some v => e := mkAppN v (args.extract d.fvars.size args.size)
        | none => break
      else
        goal? := some m
        if binders.size ≥ want then break
        match ← getExprMVarAssignment? m with
        | some v => e := mkAppN v args
        | none => break
    | _ => break
  -- the goal the case is left as: the first of `after` (the step's goals after, and the goals
  -- its own alternatives start from) that the introduced goal's assignment leads to, past what
  -- Lean did to it in the step itself (`clear`, `subst` of the equations `cases` adds, …)
  let mut left? := goal?
  if let some g := goal? then
    if let some r ← findLeft g after 128 then left? := some r
  return (binders, goal?, left?)
where
  /-- The first of `after` that `m`'s assignment leads to, through delayed assignments. -/
  findLeft (m : MVarId) (after : List MVarId) (fuel : Nat) : MetaM (Option MVarId) := do
    if after.contains m then return some m
    if fuel == 0 then return none
    if let some d ← getDelayedMVarAssignment? m then return ← findLeft d.mvarIdPending after (fuel - 1)
    if let some v ← getExprMVarAssignment? m then
      for x in (v.collectMVars {}).result do
        if let some r ← findLeft x after (fuel - 1) then return some r
    return none

/-- One case, as read from the eliminator inside its telescope, with every telescope variable
replaced by the actual arguments and the case's own hypotheses. -/
structure ElimCase where
  name : String
  goal? : Option MVarId        -- the goal the case is left as (in the step's goals after, if there)
  intro? : Option MVarId       -- the goal right after the case's hypotheses were introduced
  values? : Option (Array Expr)
  fields : Array FVarId
  ihs : Array (FVarId × Array FVarId × Array Expr)   -- hypothesis, ∀-prefix vars, at (in them)
  gens? : Option (Array FVarId)

structure ElimRaw where
  json : Json
  elimName : Name
  caseGoals : Array (Option MVarId)
  consts : Array Name
  notes : Array String := #[]   -- for VLEAN_ELIM_LOG only

/-- The claim with the slot: the motive's body, its target binders replaced by `markers`
(`none`: the motive has binders past the targets, or is not a lambda). -/
def motiveBody (motive : Expr) (markers : Array FVarId) (complex : Nat) : Option Expr := Id.run do
  if complex != 0 then return none
  let mut body := motive.consumeMData
  for m in markers do
    match body with
    | .lam _ _ b _ => body := b.instantiate1 (.fvar m)
    | _ => return none
  return some body

/-- `body` with its first `gs.size` `∀`s instantiated with `gs` (the generalized hypotheses). -/
def stripGen (body : Expr) (gs : Array Expr) : Option Expr := Id.run do
  let mut b := body
  for gv in gs do
    match b with
    | .forallE _ _ bb _ => b := bb.instantiate1 gv
    | _ => return none
  return some b

/-- Slots of `actual` (printed in `root`) when it is exactly `pat` with the markers replaced by
`vals`: per marker, the printed ranges of its positions in `pat` under `pfx`, and how many have
no printed piece. `none` when the shapes differ (Lean cleaned the goal up). -/
def slotsFor (markers : Array FVarId) (pat : Expr) (pfx : SubExpr.Pos) (vals : Array Expr)
    (actual : Expr) (root : LocalContext) : MetaM (Option (Json × Nat)) := do
  if (← cleanE (pat.replaceFVars (markers.map mkFVar) vals)) != (← cleanE actual) then return none
  let (_, spans, _, _) ← termsOf root (← instantiateMVars actual)
  let (rs, hidden) := slotRanges spans (markerPositions markers pat pfx (Array.replicate markers.size #[]))
  return some (toJson rs, hidden)

/-- One case's JSON, printed in the case goal's own context. -/
def elimCaseJson (cs : ElimCase) (body? : Option Expr) (markers : Array FVarId) (nGen : Nat)
    (goalPat? : Option Expr := none) :
    MetaM (Json × Array Name × Bool × Option Bool) := do
  let base := [("name", toJson cs.name)]
  let some cg := cs.goal? | return (Json.mkObj base, #[], !cs.ihs.isEmpty, none)
  let some cdecl := (← getMCtx).findDecl? cg | return (Json.mkObj base, #[], !cs.ihs.isEmpty, none)
  let csan ← sanitized cdecl.lctx
  -- the values print in the context right after the case's hypotheses were introduced (what
  -- Lean did to the goal in the step itself, `subst` of an equation, may have replaced them)
  let idecl := (cs.intro?.bind ((← getMCtx).findDecl? ·)).getD cdecl
  let isan ← sanitized idecl.lctx
  let (values?, vconsts) ← withLCtx isan idecl.localInstances do
    match cs.values? with
    | some vs =>
      let mut out := #[]
      let mut cc := #[]
      for v in vs do
        let (j, c) ← printedJson isan v
        cc := cc ++ c; out := out.push j
      pure (some out, cc)
    | none => pure (none, #[])
  withLCtx csan cdecl.localInstances do
    let mut consts : Array Name := vconsts
    let mut hyps := #[]
    for (hf, zs, atv) in cs.ihs do
      let some hd := csan.find? hf | continue
      let T ← instantiateMVars hd.type
      let b := zs.size
      let r ← forallBoundedTelescope T (some b) fun zs' core => do
        if zs'.size != b then return none
        let at' := atv.map (·.replaceFVars (zs.map mkFVar) zs')
        let mut atJ := #[]
        let mut cc := #[]
        for a in at' do
          let (j, c) ← printedJson csan a
          atJ := atJ.push j; cc := cc ++ c
        let same ← match body? with
          | some body => pure ((← cleanE (body.replaceFVars (markers.map mkFVar) at')) == (← cleanE core))
          | none => pure false
        return some (atJ, cc, same)
      let some (atJ, cc, same) := r | continue
      consts := consts ++ cc
      let (t, spans, _, _) ← termsOf csan T
      -- the ∀-prefix printed in front of the claim: the eliminator's (`∀ m < n,`) and the
      -- generalized hypotheses' (`∀ bs,`)
      let pre := b + nGen
      let prePos := (List.range pre).foldl (init := SubExpr.Pos.root) fun p _ => p.pushBindingBody
      let binders : Json := if pre == 0 then Json.null else
        match ((slotRanges spans #[#[prePos]]).1[0]!)[0]? with
        | some r => toJson (String.ofList ((t.toList.take r[0]!).reverse.dropWhile Char.isWhitespace).reverse)
        | none => Json.null
      let pfx := (List.range b).foldl (init := SubExpr.Pos.root) fun p _ => p.pushBindingBody
      let slotsJ := match body?, same with
        | some body, true =>
          let (rs, hidden) := slotRanges spans (markerPositions markers body pfx (Array.replicate markers.size #[]))
          [("slots", toJson rs), ("slotsHidden", toJson hidden)]
        | _, _ => []
      hyps := hyps.push (Json.mkObj ([("fvar", toJson (toString hf.name)), ("at", toJson atJ),
        ("binders", binders)] ++ slotsJ))
    -- `slotsFrom: target`: the claim before the step with the target replaced by the case's
    -- value must be the case goal exactly (`matched` records the check)
    let (slotsJ, matched) ← match goalPat?, cs.values? with
      | some pat, some vs =>
        match ← slotsFor markers pat .root vs cdecl.type csan with
        | some (rs, h) => pure ([("slots", rs), ("slotsHidden", toJson h)], some true)
        | none => pure ([], some false)
      | some _, none => pure ([], some false)
      | none, _ =>
      match body?, cs.values?, cs.gens? with
      | some body, some vs, some gs =>
        match stripGen body (gs.map mkFVar) with
        | some pat =>
          match ← slotsFor markers pat .root vs cdecl.type csan with
          | some (rs, h) => pure ([("slots", rs), ("slotsHidden", toJson h)], none)
          | none => pure ([], none)
        | none => pure ([], none)
      | _, _, _ => pure ([], none)
    return (Json.mkObj (base ++ (match values? with | some v => [("values", toJson v)] | none => []) ++
      [("fields", toJson ((cs.fields.filter csan.contains).map (toString ·.name))), ("hypotheses", toJson hyps)] ++
      (let gone := cs.fields.filter (!csan.contains ·) ++ (cs.ihs.map (·.1)).filter (!csan.contains ·)
       if gone.isEmpty then [] else [("replacedInStep", toJson gone.size)]) ++ slotsJ),
      consts, !cs.ihs.isEmpty, matched)

/-- The cases of an eliminator application, read inside the eliminator's telescope. -/
def elimCases (fn : Expr) (args : Array Expr) (info : ElimInfo) (after : List MVarId) :
    MetaM (Except String (Array Expr × Array Expr × Array ElimCase × Expr)) := do
  forallTelescopeReducing (← inferType fn) fun xs _ => do
    let n := xs.size
    if args.size < n then return .error "eliminator applied to too few arguments"
    let mut altPos : Array Nat := #[]
    for i in [:n] do
      if i != info.motivePos && !info.targetsPos.contains i then
        if (← xs[i]!.fvarId!.getDecl).binderInfo.isExplicit then altPos := altPos.push i
    if altPos.size != info.altsInfo.size then return .error "alternatives do not match the eliminator's"
    let mut argsI := #[]
    for i in [:n] do
      argsI := argsI.push (← if altPos.contains i then pure args[i]! else instantiateMVars args[i]!)
    let extra ← (args.extract n args.size).mapM instantiateMVars
    let targets := info.targetsPos.map (argsI[·]!)
    let motiveX := xs[info.motivePos]!
    let k := targets.size
    let mut cases : Array ElimCase := #[]
    for j in [:altPos.size] do
      let ai := altPos[j]!
      let alt := info.altsInfo[j]!
      let c ← forallBoundedTelescope (← inferType xs[ai]!) (some alt.numFields) fun ys concl => do
        let mut isIH := #[]
        for y in ys do
          isIH := isIH.push (← forallTelescopeReducing (← inferType y) fun _ r => pure (r.getAppFn == motiveX))
        let want := alt.numFields + extra.size
        let (binders, intro?, goal?) ← peelMinor args[ai]! want after
        let fieldF := binders.extract 0 alt.numFields
        let gensF := binders.extract alt.numFields want
        let gens? := if gensF.size == extra.size && gensF.all (·.isSome) then some (gensF.filterMap id) else none
        let mapped := ys.size == alt.numFields && fieldF.size == alt.numFields && fieldF.all (·.isSome)
        let fvs := fieldF.filterMap id
        let σ (e : Expr) : Expr :=
          let e := e.replaceFVars xs argsI
          if mapped then e.replaceFVars ys (fvs.map mkFVar) else e
        let values? := if mapped && concl.getAppFn == motiveX && concl.getAppNumArgs ≥ k then
            some ((concl.getAppArgs.extract 0 k).map σ) else none
        let mut fields := #[]
        let mut ihs := #[]
        for i in [:ys.size] do
          let some (some f) := fieldF[i]? | continue
          if isIH[i]! then
            let r ← forallTelescopeReducing (← inferType ys[i]!) fun zs r =>
              pure (zs.map (·.fvarId!), (r.getAppArgs.extract 0 k).map σ)
            ihs := ihs.push (f, r.1, r.2)
          else fields := fields.push f
        return ({ name := alt.name.eraseMacroScopes.toString, goal?, intro?, values?, fields, ihs, gens? } : ElimCase)
      cases := cases.push c
    return .ok (targets, extra, cases, argsI[info.motivePos]!)

/-- The eliminator object of a step whose main goal before is `g` (see README, `elim`), in
the step's final metavariable context. `valuesOnly`: `rcases`/`obtain`, kept only when it splits
a value. -/
def elimOf (g : MVarId) (after : List MVarId) (usingWritten : Bool) (valuesOnly : Bool) :
    MetaM (Except String ElimRaw) := do
  let some gdecl := (← getMCtx).findDecl? g | return .error "goal not declared"
  let some (fn, args, info) ← findElim (mkMVar g) 64 | return .error "no eliminator in the term"
  let some c := fn.constName? | return .error "eliminator not a constant"
  let gsan ← sanitized gdecl.lctx
  withLCtx gsan gdecl.localInstances do
    match ← elimCases fn args info after with
    | .error e => return .error e
    | .ok (targets, extra, cases, motive) =>
    if valuesOnly then
      for t in targets do
        if ← (try isProof t catch _ => pure false) then return .error "excluded: rcases on a proof"
      if info.altsInfo.size < 2 then return .error "excluded: rcases taking apart a single-constructor value"
    -- `cases h : e`: Lean generalizes `e` to a new variable `x` with `h : e = x` and takes `x`
    -- apart. The target is then read from that equation, in a goal of the step's context
    -- that has it: `e` printed in the goal before, with the equation's name. No slots
    let mut genEqs : Array (Option (Name × Expr)) := #[]
    for t in targets do
      let tf? : Option FVarId := match t.consumeMData with
        | .fvar f => if gdecl.lctx.contains f then none else some f
        | _ => none
      if let some f := tf? then
          let mut found : Option (Name × Expr) := none
          for (_, md) in (← getMCtx).decls do
            unless md.lctx.contains f do continue
            for ld in md.lctx do
              let ty ← instantiateMVars ld.type
              if ty.isAppOfArity ``Eq 3 && ty.appArg!.consumeMData == .fvar f &&
                  (collectFVarIds ty.appFn!.appArg!).all gdecl.lctx.contains then
                found := some (ld.userName, ty.appFn!.appArg!)
                break
            if found.isSome then break
          if found.isNone then return .error "target is a variable the step itself introduced, without an equation `h : e = x` to read it from"
          genEqs := genEqs.push found
      else genEqs := genEqs.push none
    let genEq := genEqs.any (·.isSome)
    let k := targets.size
    let markers ← (List.range k).toArray.mapM fun _ => mkFreshFVarId
    let body? := motiveBody (← instantiateMVars motive) markers info.numComplexMotiveArgs
    let mut tj := #[]
    for i in [:targets.size] do
      let t := targets[i]!
      let ip ← try isProof t catch _ => pure false
      match genEqs[i]?.join with
      | some (h, e) =>
        let (pj, _) ← printedJson gsan e
        tj := tj.push (Json.mkObj [("text", pj.getObjValD "text"), ("terms", pj.getObjValD "terms"),
          ("isProof", toJson ip), ("equation", toJson (displayName h))])
      | none =>
        tj := tj.push (Json.mkObj ([("text", toJson (← ppE t)), ("isProof", toJson ip)] ++
          (match t.consumeMData with | .fvar f => [("fvar", toJson (toString f.name))] | _ => [])))
    let gen := extra.filterMap fun e => match e.consumeMData with
      | .fvar f => some (toString f.name) | _ => none
    let motivePat? := body?.bind (stripGen · extra)
    -- `cases x` on a variable: Lean's motive is `fun a => x = a → claim`, so the motive has no
    -- slot; the slot is then the variable itself, at its own positions in the claim
    let tfv := targets.filterMap fun t => match t.consumeMData with | .fvar f => some f | _ => none
    let gty ← instantiateMVars gdecl.type
    let motiveEmpty := match motivePat? with
      | some pat => (markerPositions markers pat .root (Array.replicate k #[])).all (·.isEmpty)
      | none => true
    let targetPat? : Option Expr :=
      if !valuesOnly && k > 0 && tfv.size == k && motiveEmpty && tfv.any (fun f => gty.containsFVar f) then
        some (gty.replaceFVars (tfv.map mkFVar) (markers.map mkFVar))
      else none
    let before ← match targetPat?, motivePat? with
      | some pat, _ => slotsFor markers pat .root targets gdecl.type gsan
      | none, some pat => slotsFor markers pat .root targets gdecl.type gsan
      | none, none => pure none
    let mut cj := #[]
    let mut consts : Array Name := #[c]
    let mut recursive := false
    let mut notes : Array String := #[]
    -- hypotheses of the context before that mention a target variable (Lean rewrites them too)
    let mut mention : Array LocalDecl := #[]
    if targetPat?.isSome then
      for d in gdecl.lctx do
        if d.isImplementationDetail || tfv.contains d.fvarId then continue
        let ty ← instantiateMVars d.type
        if tfv.any (fun f => ty.containsFVar f) then mention := mention.push d
    for cs in cases do
      let (j, cc, r, matched) ← elimCaseJson cs body? markers extra.size targetPat?
      -- the hypotheses `cases` rewrote: in the case, the hypothesis of the same name whose type
      -- is exactly the type before with the variable replaced by the case's value; its slots
      -- by the same rule as the target's. Where the rule fails, withheld (counted)
      let mut j := j
      if let (some _, some vs, some cg) := (targetPat?, cs.values?, cs.goal?) then
        if let some cd := (← getMCtx).findDecl? cg then
          let csan ← sanitized cd.lctx
          let mut hs := #[]
          let mut withheld := 0
          for d in mention do
            let some d' := cd.lctx.findFromUserName? d.userName | withheld := withheld + 1; continue
            let pat := (← instantiateMVars d.type).replaceFVars (tfv.map mkFVar) (markers.map mkFVar)
            let res ← withLCtx csan cd.localInstances do
              slotsFor markers pat .root vs (← instantiateMVars d'.type) csan
            match res with
            | some (rs, h) =>
              hs := hs.push (Json.mkObj [("fvar", toJson (toString d'.fvarId.name)),
                ("from", toJson (toString d.fvarId.name)), ("slots", rs), ("slotsHidden", toJson h)])
            | none => withheld := withheld + 1
          if !hs.isEmpty then j := j.setObjVal! "rewritten" (toJson hs)
          if withheld > 0 then j := j.setObjVal! "rewrittenWithheld" (toJson withheld)
      cj := cj.push j; consts := consts ++ cc; recursive := recursive || r
      if let some m := matched then
        notes := notes.push s!"target-case\t{if m then "matched" else "withheld"}\t{cs.name}"
        if !mention.isEmpty && cs.goal?.isSome then
          let d := mention[0]!
          let ex ← withLCtx gsan gdecl.localInstances do ppE (← instantiateMVars d.type)
          let inCase ← match cs.goal?.bind ((← getMCtx).findDecl? ·) with
            | some cd => match cd.lctx.findFromUserName? d.userName with
              | some d' => withLCtx cd.lctx cd.localInstances do ppE (← instantiateMVars d'.type)
              | none => pure "(absent)"
            | none => pure "(no goal)"
          notes := notes.push s!"target-mention\t{mention.size}\t{cs.name}\t{d.userName} : {ex}\t=> {inCase}"
    let noSlots (j : Json) : Json := match j with
      | .obj kvs => Json.obj ((kvs.erase "slots").erase "slotsHidden")
      | j => j
    let cjOut := if genEq then cj.map fun c =>
        let c := noSlots c
        match c.getObjValD "hypotheses" with
        | .arr hs => c.setObjVal! "hypotheses" (Json.arr (hs.map noSlots))
        | _ => c
      else cj
    let j := Json.mkObj ([("using", toJson usingWritten), ("recursive", toJson recursive),
        ("targets", toJson tj), ("generalizing", toJson gen),
        ("slotsFrom", toJson (if genEq then "none" else if targetPat?.isSome then "target" else "motive"))] ++
      (match before, genEq with
        | some (rs, h), false => [("slots", rs), ("slotsHidden", toJson h)]
        | _, _ => []) ++
      [("cases", toJson cjOut)])
    return .ok { json := j, elimName := c, caseGoals := cases.map (·.goal?), consts, notes }

/-! ## Copies made by eliminators (`cases`, `induction`, `rcases`, …)

`cases n` with `h : P n` in context reverts `h`, applies an eliminator whose motive is
`fun n => ∀ h : P n, goal`, and re-introduces `h` in each branch: the assigned term is
`elim … minor₁ … minorₖ … n h`, every minor reads `fun fields… h' => ?branch …`, and the
branch goal's new `h'` is exactly the old `h` with `n` instantiated. The walk below follows the
step's own term (it stops at goals that descendant steps fill), applying arguments to lambdas
symbolically, and records for each hypothesis a delayed assignment introduces which context
variables it was bound to. An argument past an eliminator's arity goes to the trailing binders
of every minor premise (by parametricity in the motive, that is the only place it can go). -/

/-- Where a value bound during the walk comes from: context fvars, whether the path went
through an eliminator's extra argument, and whether the value is the fvar itself. -/
structure Origin where
  fvars : Array FVarId := #[]
  viaElim : Bool := false
  exact : Bool := false
  field : Bool := false        -- a constructor field of the eliminated value (recursors, `casesOn`)
  deriving Inhabited

/-- Index of the major premise of a recursor or `casesOn`. -/
def majorIdx? (n : Name) : MetaM (Option Nat) := do
  match (← getEnv).find? n with
  | some (.recInfo r) => return some r.getMajorIdx
  | _ =>
    if isCasesOnRecursor (← getEnv) n then
      let some (.inductInfo i) := (← getEnv).find? n.getPrefix | return none
      return some (i.numParams + 1 + i.numIndices)
    return none

/-- For a constant whose type ends in an application of one of its own binders (the motive):
its arity, and for each minor premise (a binder whose type ends in the motive) its index and
number of fields. -/
initialize elimCache : IO.Ref (PersistentHashMap Name (Option (Nat × Array (Nat × Nat)))) ← IO.mkRef {}

def elimInfo? (n : Name) : MetaM (Option (Nat × Array (Nat × Nat))) := do
  if let some r := (← elimCache.get).find? n then return r
  let r ← try
      let ci ← getConstInfo n
      forallTelescope ci.type fun xs res => do
        let .fvar motive := res.getAppFn | return none
        unless xs.any (·.fvarId! == motive) do return none
        let mut minors := #[]
        for i in [:xs.size] do
          let t ← inferType xs[i]!
          let nf ← forallTelescope t fun ys r => pure (if r.getAppFn == .fvar motive then some ys.size else none)
          if let some nf := nf then minors := minors.push (i, nf)
        return some (xs.size, minors)
    catch _ => pure none
  elimCache.modify (·.insert n r)
  return r

structure WalkSt where
  origins : Std.HashMap FVarId Origin := {}
  links : Array (FVarId × FVarId × String) := #[]   -- new, old, basis
  seen : Std.HashSet Expr := {}
  budget : Nat := 200000

partial def copyLinks (root : MVarId) (stop : Array MVarId) : MetaM (Array (FVarId × FVarId × String)) := do
  let (_, st) ← (go (mkMVar root) #[]).run {}
  return st.links
where
  originOf (a : Expr) : StateT WalkSt MetaM Origin := do
    let a := a.consumeMData
    let os := (← get).origins
    if let .fvar f := a then
      return (os[f]?).getD { fvars := #[f], exact := true }
    let mut r : Origin := {}
    for f in collectFVarIds a do
      match os[f]? with
      | some o => r := { r with fvars := r.fvars ++ o.fvars, viaElim := r.viaElim || o.viaElim }
      | none => r := { r with fvars := r.fvars.push f }
    return r
  bindFresh (body : Expr) (o : Origin) : StateT WalkSt MetaM Expr := do
    let f ← mkFreshFVarId
    modify fun s => { s with origins := s.origins.insert f o }
    return body.instantiate1 (.fvar f)
  go (e : Expr) (pend : Array Origin) : StateT WalkSt MetaM Unit := do
    let e := e.consumeMData
    if !e.hasMVar then return
    if (← get).budget == 0 then return
    modify fun s => { s with budget := s.budget - 1 }
    if pend.isEmpty then
      if (← get).seen.contains e then return
      modify fun s => { s with seen := s.seen.insert e }
    match e with
    | .lam _ _ b _ =>
      if h : 0 < pend.size then go (← bindFresh b pend[0]) (pend.extract 1 pend.size)
      else go (← bindFresh b {}) #[]
    | .letE _ _ v b _ => go v #[]; go (← bindFresh b (← originOf v)) pend
    | .forallE _ t b _ => go t #[]; go (← bindFresh b {}) #[]
    | .mdata _ b | .proj _ _ b => go b #[]
    | .mvar m =>
      if stop.contains m then return
      if let some v ← getExprMVarAssignment? m then go v pend
    | .app .. =>
      let fn := e.getAppFn.consumeMData
      let args := e.getAppArgs
      let argOs ← args.mapM originOf
      let all := argOs ++ pend
      match fn with
      | .mvar m =>
        if let some d ← getDelayedMVarAssignment? m then
          let pendingLCtx := ((← getMCtx).findDecl? d.mvarIdPending).map (·.lctx)
          for i in [:min d.fvars.size all.size] do
            if let .fvar nf := d.fvars[i]! then
              for o in all[i]!.fvars do
                -- a replacement: the old fvar is gone from the goal the new one lives in
                if o != nf && pendingLCtx.any (!·.contains o) then
                  let a := all[i]!
                  let basis := if a.viaElim then "eliminator" else if a.field then "field"
                    else if a.exact then "binding" else "proofTerm"
                  modify fun s => { s with links := s.links.push (nf, o, basis) }
              modify fun s => { s with origins := s.origins.insert nf all[i]! }
          for a in args do go a #[]
          unless stop.contains d.mvarIdPending do
            if let some v ← getExprMVarAssignment? d.mvarIdPending then
              go v (all.extract d.fvars.size all.size)
        else if stop.contains m then
          for a in args do go a #[]
        else if let some v ← getExprMVarAssignment? m then
          for a in args do go a #[]
          go v all
        else for a in args do go a #[]
      | .lam .. => go fn all; for a in args do go a #[]
      | .const n _ =>
        match ← elimInfo? n with
        | some (arity, minors) =>
          if all.size > arity then
            let extras := (all.extract arity all.size).map fun o => { o with viaElim := true }
            -- fields of a recursor's minor premise are the fields of the major premise
            let fieldO : Origin := match ← majorIdx? n with
              | some j => match all[j]? with
                | some o => if o.exact then { o with field := true, exact := false } else {}
                | none => {}
              | none => {}
            for i in [:args.size] do
              match minors.find? (·.1 == i) with
              | some (_, nf) => go args[i]! (Array.replicate nf fieldO ++ extras)
              | none => go args[i]! #[]
          else
            match ← majorIdx? n with
            | some j =>
              match all[j]? with
              | some o =>
                if o.exact then
                  let fieldO := { o with field := true, exact := false }
                  for i in [:args.size] do
                    match minors.find? (·.1 == i) with
                    | some (_, nf) => go args[i]! (Array.replicate nf fieldO)
                    | none => go args[i]! #[]
                else for a in args do go a #[]
              | none => for a in args do go a #[]
            | none => for a in args do go a #[]
        | none => for a in args do go a #[]
      | _ => go fn #[]; for a in args do go a #[]
    | _ => pure ()

/-- Goals filled by tactic nodes strictly below. -/
partial def descendantGoals (ts : PersistentArray InfoTree) : Array MVarId :=
  ts.foldl (init := #[]) fun acc t => acc ++ go t
where
  go : InfoTree → Array MVarId
    | .context _ t => go t
    | .hole _ => #[]
    | .node i cs =>
      let own := match i with | .ofTacticInfo ti => ti.goalsBefore.toArray | _ => #[]
      cs.foldl (init := own) fun acc t => acc ++ go t

/-- What a tactic step's anatomy depends on: the goal (hence its local context), the term
assigned to it with delayed assignments expanded, and which goals count as new. -/
structure AnatomyKey where
  goal : Name
  term : SExpr
  produced : List Name
  opts : String
  written : UInt64 := 0
  mvars : Array (Name × Name × Option SExpr) := #[]   -- `mvarNamesIn`
  deriving BEq, Hashable

initialize anatomyCache : IO.Ref (PersistentHashMap AnatomyKey (Anatomy × List Name × Array Name)) ←
  IO.mkRef {}

/-- What kind of constant this is, read from the environment: theorem, definition, axiom,
opaque, quot, inductive, structure, class, constructor, recursor, projection (a structure
field accessor), instance (a definition registered as an instance). -/

def constKind (env : Environment) (ci : ConstantInfo) : String :=
  let n := ci.name
  match ci with
  | .thmInfo _ => "theorem"
  | .axiomInfo _ => "axiom"
  | .opaqueInfo _ => "opaque"
  | .quotInfo _ => "quot"
  | .ctorInfo _ => "constructor"
  | .recInfo _ => "recursor"
  | .inductInfo _ => if isClass env n then "class" else if isStructure env n then "structure" else "inductive"
  | .defnInfo _ =>
    if env.isProjectionFn n then "projection"
    else if Meta.isInstanceCore env n then "instance"
    else "definition"

/-- Where a library constant's statement is printed (round 10b): in the scope of the file where
it is used (namespace, opens, notation), with the constant's own namespace opened (`open Nat` for
`Nat.minFac_prime`: `minFac n`). A constant of this file, a private one, or one in the root
namespace keeps `ci`. -/
def libraryCtx (ci : ContextInfo) (n : Name) : IO ContextInfo := do
  unless (← configRef.get).libraryScope do return ci
  if (ci.env.getModuleIdxFor? n).isNone || isPrivateName n then return ci
  let ns := n.getPrefix
  if ns.isAnonymous then return ci
  -- round 10b: the file's scope (its namespace, opens and notation) with the constant's own
  -- namespace opened, as `open ns` does: its scoped entries activated, its names resolvable.
  -- Lean prints a short name only where it resolves to the constant alone (`Nat.Prime` stays
  -- whole where the root `Prime` is also in reach)
  let mut env := ci.env
  for ext in ← scopedEnvExtensionsRef.get do
    env := ext.activateScoped env ns
  return { ci with env, openDecls := .simple ns [] :: ci.openDecls }

def constInfoOf (n : Name) : MetaM ConstInfo := do
  let ci ← getConstInfo n
  let ty := ci.type
  let tyStr ← ppE ty
  -- (round 11) the same text with its pieces
  let pieces ← if (← configRef.get).tagged && (← wantsPieces ty) then do
      let (t, pos, terms, _) ← timed "constPieces" <| termsOf {} ty
      if t != tyStr then mismatchRef.modify (· + 1)
      pure (some pos, some terms)
    else pure (none, none)
  let binders ← forallTelescope ty fun xs _ => xs.mapM fun x => do
    let d ← x.fvarId!.getDecl
    return ((displayName d.userName), binderStr d.binderInfo, ← ppE d.type)
  let env ← getEnv
  let full? ← fullEnvRef.get
  -- a `module` file's exported view of its imports carries no docstrings: ask the full view
  let doc? ← match ← findDocString? env n, full? with
    | none, some full => findDocString? full n
    | d, _ => pure d
  let module? := (env.getModuleIdxFor? n).map fun i => toString env.header.moduleNames[i.toNat]!
  -- a `module` file sees its imports' theorems as axioms (their exported view): ask the full view
  let ci' ← match ci, full? with
    | .axiomInfo _, some full => pure ((full.find? n).getD ci)
    | _, _ => pure ci
  return { type := tyStr, binders, doc?, module?, kind := constKind env ci'
           typeSpans? := pieces.1, typeTerms? := pieces.2 }

/-! ## Goal diffs (the infoview's own machinery) -/

structure HypDiff where
  fvarIds : Array String
  names : Array String
  inserted? : Option Bool := none
  removed? : Option Bool := none
  type : String
  spans : Array Span
  deriving ToJson

structure GoalDiff where
  mvarId : String
  inserted? : Option Bool := none
  removed? : Option Bool := none
  type : String
  spans : Array Span
  hyps : Array HypDiff          -- only hypotheses that carry a diff marking
  deriving ToJson

structure Diff where
  before : Array GoalDiff       -- goalsBefore, marked with what will change (`will*`)
  after : Array GoalDiff        -- goalsAfter, marked with what changed (`was*`)
  deriving ToJson

def diffTagStr (d : Widget.DiffTag) : String := match toJson d with
  | .str s => s | j => j.compress

def goalDiffOf (ig : Widget.InteractiveGoal) : GoalDiff :=
  let f := fun (i : Widget.SubexprInfo) => i.diffStatus?.map diffTagStr
  let (ty, sp) := flattenWith ig.type f
  let hs := ig.hyps.filterMap fun h =>
    let (t, s) := flattenWith h.type f
    if s.isEmpty && h.isInserted?.isNone && h.isRemoved?.isNone then none
    else some { fvarIds := h.fvarIds.map (toString ·.name), names := h.names
                inserted? := h.isInserted?, removed? := h.isRemoved?, type := t, spans := s }
  { mvarId := toString ig.mvarId.name, inserted? := ig.isInserted?, removed? := ig.isRemoved?
    type := ty, spans := sp, hyps := hs }

/-- Hypothesis bundles of interactive goals, keyed exactly (as `hypRenderCache`), with the
bundle's displayed names and fvars. -/
initialize bundleCache : IO.Ref (PersistentHashMap (Array (String × Name) × HypKey) Widget.InteractiveHypothesisBundle) ←
  IO.mkRef {}

/-- `Widget.goalToInteractive` (Lean v4.36), line for line, except that each hypothesis bundle
is printed once per exact key (`bundleCache`). -/
def goalToInteractiveCached (mvarId : MVarId) : MetaM Widget.InteractiveGoal := do
  let ppAuxDecls := pp.auxDecls.get (← getOptions)
  let ppImplDetailHyps := pp.implementationDetailHyps.get (← getOptions)
  Widget.withGoalCtx mvarId fun lctx mvarDecl => do
    let tactic := mvarDecl.kind.isSyntheticOpaque
    let allNames := lctx.foldl (init := #[]) fun acc d => acc.push d.userName
    let names ← internNames allNames
    let nameSet : Std.HashSet Name := allNames.foldl (init := {}) (·.insert ·)
    let opts := (← printOptsKey)
    let insts ← instsKey
    let add (hyps : Array Widget.InteractiveHypothesisBundle) (ids : Array (String × FVarId))
        (type : Expr) (value? : Option Expr := none) : MetaM (Array Widget.InteractiveHypothesisBundle) := do
      let es := match value? with | some v => #[type, v] | none => #[type]
      let key : HypKey := { fvar := .anonymous, name := .anonymous, type := ⟨type⟩
                            value := value?.map (⟨·⟩), flags := (tactic, false, false, false)
                            ctxNames := if es.any (binderClash nameSet.contains ·) then names + 1 else 0
                            refs := ← renderDeps es lctx, mvars := ← mvarNamesIn es, opts
                            tagged := true, insts }
      let k := (ids.map fun (n, f) => (n, f.name), key)
      if let some b := (← lookup bundleCache k) then return hyps.push b
      let hs ← addHypBundle #[] ids type value? tactic
      let some b := hs[0]? | return hyps
      bundleCache.modify (·.insert k b)
      return hyps.push b
    let pushPending (ids : Array (String × FVarId)) (type? : Option Expr) (hyps : Array Widget.InteractiveHypothesisBundle)
        : MetaM (Array Widget.InteractiveHypothesisBundle) :=
      if ids.isEmpty then
        pure hyps
      else
        match type? with
        | none      => pure hyps
        | some type => add hyps ids type
    let mut varNames : Array (String × FVarId) := #[]
    let mut prevType? : Option Expr := none
    let mut hyps : Array Widget.InteractiveHypothesisBundle := #[]
    for localDecl in lctx do
      if !ppAuxDecls && localDecl.isAuxDecl || !ppImplDetailHyps && localDecl.isImplementationDetail then
        continue
      else
        match localDecl with
        | LocalDecl.cdecl _index fvarId varName type ..
        | LocalDecl.ldecl _index fvarId varName type (nondep := true) .. =>
          let varName := toString varName
          let type ← instantiateMVars type
          if prevType? == none || prevType? == some type then
            varNames := varNames.push (varName, fvarId)
          else
            hyps ← pushPending varNames prevType? hyps
            varNames := #[(varName, fvarId)]
          prevType? := some type
        | LocalDecl.ldecl _index fvarId varName type val (nondep := false) .. => do
          let varName := toString varName
          hyps ← pushPending varNames prevType? hyps
          let type ← instantiateMVars type
          let val ← instantiateMVars val
          hyps ← add hyps #[(varName, fvarId)] type val
          varNames := #[]
          prevType? := none
    hyps ← pushPending varNames prevType? hyps
    let goalTp ← instantiateMVars mvarDecl.type
    let goalFmt ← ppTagged goalTp
    let userName? := match mvarDecl.userName with
      | Name.anonymous => none
      | name           => some <| toString name.eraseMacroScopes
    return {
      hyps
      type := goalFmt
      ctx := ← Server.WithRpcRef.mk {← Elab.CommandContextInfo.save with }
      userName?
      goalPrefix := getGoalPrefix mvarDecl
      mvarId
    }

initialize interactiveCache : IO.Ref (PersistentHashMap GoalKey Widget.InteractiveGoal) ← IO.mkRef {}

/-- `Widget.goalToInteractive`, computed once per `GoalKey`. The diff below reads only the
text and subexpression positions of the result, which the key determines. -/
def interactiveGoalCached (g : MVarId) : MetaM Widget.InteractiveGoal := do
  let some decl := (← getMCtx).findDecl? g | Widget.goalToInteractive g
  let key ← goalKeyOf g decl (← sanitized decl.lctx) true
  if let some r := (← lookup interactiveCache key) then return r
  let r ← goalToInteractiveCached g
  interactiveCache.modify (·.insert key r)
  return r

/-- Exactly what the language server does for `$/lean/plainGoal` / interactive goals:
render goals in the before (resp. after) mctx, then diff in the after mctx. -/
def diffOf (ci : ContextInfo) (ti : TacticInfo) : IO Diff := do
  let ciAfter := { ci with mctx := ti.mctxAfter }
  let side (useAfter : Bool) : IO (Array GoalDiff) := do
    let ci' := if useAfter then ciAfter else { ci with mctx := ti.mctxBefore }
    let gs := List.toArray <| if useAfter then ti.goalsAfter else ti.goalsBefore
    let igs ← timed "diff.render" <| ci'.runMetaM {} (do
      return (⟨← gs.mapM interactiveGoalCached⟩ : Widget.InteractiveGoals))
    let igs ← timed "diff.diff" <| ciAfter.runMetaM {} (do
      try Widget.diffInteractiveGoals useAfter ti igs catch _ => return igs)
    return igs.goals.map goalDiffOf
  return { before := ← side false, after := ← side true }

/-! ## Steps -/

structure Replace where
  newFVar : String
  oldFVar : String
  basis : String        -- proofTerm / fvarAlias / eliminator / field / binding / sameName (see README)
  heuristic : Bool
  deriving ToJson, Inhabited

structure TacticStep where
  id : Nat
  parentId : Option Nat
  parentTacticId : Option Nat
  depth : Nat
  range : Option Range
  original : Bool
  kind : String
  elaborator : String
  goalsBefore : Array String    -- keys into the `goals` table
  goalsAfter : Array String
  assigned : Array String
  dropped : Array String
  produced : Array String
  anatomy : Array Nat           -- one per assigned goal: indices into the `anatomies` table
  replaces : Array Replace
  diff? : Option Nat            -- index into `diffs`, if the step changed the goal list or a goal
  isSeqItem : Bool := false
  isContainer : Bool := false
  discarded? : Option Bool := none   -- an attempt Lean backtracked out of (see README)
  namedConstants : Array String := #[]  -- constants identifiers in the step's own syntax resolve to
  directFVars : Array String := #[]  -- context fvars the step's own term mentions (nested blocks left out)
  namedFVars : Array String := #[]   -- those of `directFVars` whose name the step's own syntax writes
  calc? : Option Json := none        -- `calc` (tactic mode): see README
  closedBy? : Option Json := none    -- rewriting tactics: how the goal was closed (see README)
  elim? : Option Json := none        -- an eliminator applied (`induction`, `cases`, …; see README)
  removed? : Option (Array Json) := none      -- per goal after: the hypotheses it no longer has
  substituted? : Option (Array Json) := none  -- variables the step's term substitutes (`subst`, `rfl`)
  rule? : Option Json := none        -- a rewrite rule node: { reversed, term }
  occurrences? : Option (Array Nat) := none   -- `nth_rewrite` / `nth_rw`: the occurrence numbers
  location? : Option Json := none    -- a location clause: { hyps, goal, wildcard }
  shape? : Option String := none     -- sequence items: the key of the step's shape (README)
  alternatives? : Option (Array Json) := none  -- sibling alternatives: { group, range, shape }
  deriving ToJson, Inhabited

structure TermStep where
  id : Nat
  parentId : Option Nat
  parentTacticId : Option Nat
  range : Option Range
  original : Bool
  kind : String
  elaborator : String
  expectedType : Option String
  type : Option String
  headConst : Option String
  ctx : Array String            -- fvar ids, keys into `hyps`
  ctxOverrides? : Option (Array HypOverride) := none
  anatomy : Nat                 -- index into the `anatomies` table
  namedConstants : Array String := #[]
  isProof : Bool := false       -- its type is a proposition
  directFVars : Array String := #[]  -- context fvars the term mentions (nested `by` blocks left out)
  namedFVars : Array String := #[]   -- those of `directFVars` whose name the step's syntax writes
  destructure? : Option Json := none   -- `match` (incl. `let ⟨a, h⟩ := e`): see README
  calc? : Option Json := none          -- `calc` (term mode): see README
  deriving ToJson

/-- Term syntax kinds we report as "term steps". -/
def structuralTermKinds : List Name :=
  [``Parser.Term.have, ``Parser.Term.let, ``Parser.Term.fun, ``Parser.Term.anonymousCtor,
   ``Parser.Term.show, ``Parser.Term.suffices, ``Parser.Term.byTactic, ``Parser.Term.match,
   ``Lean.calc]

/-- Tactics whose top-level term argument we report. -/
def termTakingTactics : List Name :=
  [``Parser.Tactic.exact, ``Parser.Tactic.refine, ``Parser.Tactic.refine', ``Parser.Tactic.apply,
   ``Parser.Tactic.specialize, `Lean.Parser.Tactic.tacticHave__, `Lean.Parser.Tactic.tacticLet__,
   `Lean.calcTactic, `Lean.calcSteps,
   `Lean.Parser.Tactic.tacticShow_, `Lean.Parser.Tactic.obtain, `Lean.Parser.Tactic.rcases,
   `Lean.Parser.Tactic.«tacticExists_,,», `Mathlib.Tactic.useSyntax, `Mathlib.Tactic.setTactic]

structure FVarAlias where
  id : String
  baseId : String
  userName : String
  deriving ToJson

structure St where
  nextId : Nat := 0
  tactics : Array TacticStep := #[]
  terms : Array TermStep := #[]
  seenTerm : Std.HashSet (Nat × Nat × String) := {}
  hyps : Std.HashMap String Hyp := {}
  goals : Std.HashMap String Goal := {}
  goalVariants : Nat := 0
  hypVariants : Nat := 0
  consts : Std.HashMap String ConstInfo := {}
  diffs : Array Diff := #[]
  diffKeys : Std.HashMap String Nat := {}
  aliases : Array FVarAlias := #[]
  tagged : Bool := false
  anatomies : Array Anatomy := #[]
  constNames : Array String := #[]
  constIdx : Std.HashMap String Nat := {}
  anatomyKeys : Std.HashMap String Nat := {}
  props : Array Json := #[]                 -- what proof terms prove (Relations), deduplicated
  propKeys : Std.HashMap String Nat := {}
  named : Std.HashMap Nat (Array String) := {}   -- step id -> constants its own syntax names
  namedAt : Array (Nat × String) := #[]          -- byte offset of the identifier, constant
  patBinders : Array (Nat × String) := #[]       -- pattern variables: byte offset, fvar id
  calcWant : Std.HashSet (Nat × Nat) := {}       -- byte ranges of calc step justifications
  calcRel : Std.HashMap (Nat × Nat) Json := {}   -- their expected type: the step's relation
  calcs : Array (Bool × Nat × Array (Range × Option Range × Bool)) := #[]
                                                 -- (term mode?, step id, steps: term, proof, by?)
  calcProves : Std.HashMap Nat (Json × Option Json) := {}  -- term calc: proves, expected
  -- shapes: what each identifier the source writes resolved to (byte range -> kind, fvar id or
  -- constant): `new` (a binder the elaborator made), `local` (a local in scope), `const`
  identRes : Std.HashMap (Nat × Nat) (String × String) := {}
  stepStx : Std.HashMap Nat Syntax := {}         -- original tactic steps' syntax, by step id
  patPrinted : Std.HashMap (Nat × Nat) Json := {}  -- `match` patterns printed, by byte range
  recCalls : Array (Nat × Json) := #[]             -- recursive calls: start byte, { range, callee, args }
  -- round 10c: the byte ranges of declaration bodies written as a term (`:= t`), each a term
  -- step whatever its syntax; and every `_` the source writes, with what Lean put there
  bodyRanges : Std.HashSet (Nat × Nat) := {}
  placeholders : Array (Nat × Json) := #[]

abbrev M := StateT St IO

def fresh : M Nat := modifyGet fun s => (s.nextId, { s with nextId := s.nextId + 1 })

/-- The index of a Relation in the `props` table (added if new). -/
def propIndex (j : Json) : M Nat := do
  let key := j.compress
  match (← get).propKeys[key]? with
  | some i => return i
  | none =>
    let i := (← get).props.size
    modify fun s => { s with props := s.props.push j, propKeys := s.propKeys.insert key i }
    return i

/-- How many written proof nodes (`propRel`) an anatomy's arguments hold, at any depth. -/
partial def countRels (j : Json) : Nat :=
  match j with
  | .obj kvs => kvs.toArray.foldl (init := 0) fun n (k, v) => n + (if k == "propRel" then 1 else 0) + countRels v
  | .arr xs => xs.foldl (init := 0) fun n x => n + countRels x
  | _ => 0

/-- Replace the Relations under `propRel` and `expectedRel` (at any depth of an anatomy's
arguments) by their indices in the `props` table, or drop them (`keep` false). -/
partial def indexProps (keep : Bool) (j : Json) : M Json := do
  match j with
  | .obj kvs =>
    let mut out : Array (String × Json) := #[]
    for (k, v) in kvs.toArray do
      if k == "propAt" || k == "expectedAt" then out := out.push (k, toJson (← propIndex v))
      else if k == "propRel" || k == "expectedRel" then
        if keep then out := out.push (k, toJson (← propIndex v))
      else out := out.push (k, ← indexProps keep v)
    return Json.mkObj out.toList
  | .arr xs => return .arr (← xs.mapM (indexProps keep))
  | _ => return j

/-- Anatomies are stored once: wrapper nodes around a tactic assign the same term. Written
proof nodes keep their Relation only when the anatomy has at least two (with one, its
statement is the step's own goal or type). -/
def registerAnatomy (a : Anatomy) (consts : Array Name) : M Nat := do
  let n := a.args.foldl (init := (if a.propRel?.isSome then 1 else 0)) fun n x => n + countRels x
  let keep := n ≥ 2
  let a := { a with args := ← a.args.mapM (indexProps keep)
                    propRel? := ← if keep then a.propRel?.mapM fun p => do return toJson (← propIndex p)
                                   else pure none
                    propAt? := ← a.propAt?.mapM fun p => do return toJson (← propIndex p) }
  let consts := consts.map toString
  let mut ids := #[]
  for c in consts do
    match (← get).constIdx[c]? with
    | some i => ids := ids.push i
    | none =>
      let i := (← get).constNames.size
      modify fun s => { s with constNames := s.constNames.push c, constIdx := s.constIdx.insert c i }
      ids := ids.push i
  let a := { a with constants := ids }
  let key := (toJson a).compress
  match (← get).anatomyKeys[key]? with
  | some i => return i
  | none =>
    let i := (← get).anatomies.size
    modify fun s => { s with anatomies := s.anatomies.push a, anatomyKeys := s.anatomyKeys.insert key i }
    return i

/-- Register hypotheses; return the overrides (renderings differing from the table). -/
def registerHyps (hs : Array (String × Hyp)) : M (Array HypOverride) := do
  let mut ov := #[]
  for (fid, h) in hs do
    match (← get).hyps[fid]? with
    | none => modify fun s => { s with hyps := s.hyps.insert fid h }
    | some h0 => if h0 != h then
        ov := ov.push (if { h0 with userName := h.userName } == h then { fvarId := fid, userName? := h.userName }
                       else { fvarId := fid, hyp? := h })
        modify fun s => { s with hypVariants := s.hypVariants + 1 }
  return ov

/-- Register a goal; returns its key (the mvar id, or `id#k` for a differing rendering). -/
def registerGoal (g : Goal) (hs : Array (String × Hyp)) : M String := do
  let ov ← registerHyps hs
  let g := { g with hypOverrides? := if ov.isEmpty then none else some ov }
  let mut k := 0
  repeat
    let key := if k == 0 then g.mvarId else s!"{g.mvarId}#{k}"
    match (← get).goals[key]? with
    | none =>
      modify fun s => { s with goals := s.goals.insert key g
                               goalVariants := s.goalVariants + (if k == 0 then 0 else 1) }
      return key
    | some g0 => if g0 == g then return key
    k := k + 1
  return g.mvarId

/-- Syntax kinds that open a nested tactic block: a tactic sequence (after `by`, `·`, `=>` of a
`with` alternative, `case`, …) or a `by` term. -/
def nestedBlockKinds : List SyntaxNodeKind :=
  [``Parser.Tactic.tacticSeq, ``Parser.Tactic.tacticSeq1Indented,
   ``Parser.Tactic.tacticSeqBracketed, ``Parser.Term.byTactic]

def isBlockStx (stx : Syntax) : Bool :=
  nestedBlockKinds.contains stx.getKind || stx.isAtom

/-- Goals of the nested tactic blocks strictly below a tactic node: the first original
block node (tactic sequence, `by`) on each path down, whose goals the block's own steps then
fill. A step that is itself a block (`by`, a tactic sequence) owns the chain of block wrappers
directly below it (`by` → `tacticSeq` → `tacticSeq1Indented`), so they are not counted. -/
partial def nestedBlockGoals (rootStx : Syntax) (ts : PersistentArray InfoTree) : Array MVarId :=
  ts.foldl (init := #[]) fun acc t => acc ++ go (isBlockStx rootStx) t
where
  go (chain : Bool) : InfoTree → Array MVarId
    | .context _ t => go chain t
    | .hole _ => #[]
    | .node (.ofTacticInfo ti) cs =>
      -- (`have h : T := by tac` runs `tac` through a synthetic `case`, under the bare `by` token)
      if isBlockStx ti.stx && chain then cs.foldl (init := #[]) fun acc t => acc ++ go true t
      else if isBlockStx ti.stx && isOriginalStx ti.stx then ti.goalsBefore.toArray
      else cs.foldl (init := #[]) fun acc t => acc ++ go false t
    | .node _ cs => cs.foldl (init := #[]) fun acc t => acc ++ go false t

/-- Identifiers the syntax writes, outside nested tactic blocks. The root and the chain of
block wrappers directly below it are kept. -/
partial def ownIdents (stx : Syntax) (wrappers : List SyntaxNodeKind := [nullKind]) : Array Name :=
  go true stx #[]
where
  go (chain : Bool) (s : Syntax) (acc : Array Name) : Array Name :=
    match s with
    | .ident _ _ n _ => acc.push n.eraseMacroScopes
    | .atom _ v => if v == "this" then acc.push `this else acc
    | .node _ k args =>
      let blk := nestedBlockKinds.contains k
      if !chain && blk then acc
      else args.foldl (init := acc) fun acc a => go (chain && (blk || wrappers.contains k)) a acc
    | .missing => acc

/-- The syntax a tactic node writes: its own, or for the bare `by` token, its direct
children's (the block it opens, which Lean may wrap in a synthetic `( … )`). -/
def ownIdentsOf (stx : Syntax) (cs : PersistentArray InfoTree) : Array Name :=
  if !stx.isAtom then ownIdents stx
  else
    let rec kids : InfoTree → Array Syntax
      | .context _ t => kids t
      | .node (.ofTacticInfo ti) _ => #[ti.stx]
      | _ => #[]
    cs.foldl (init := #[]) fun acc t => (kids t).foldl (init := acc) fun acc s => acc ++ ownIdents s [nullKind, ``Parser.Tactic.paren]

def registerConsts (ci : ContextInfo) (ns : List Name) : M Unit := do
  for n in ns do
    unless (← get).consts.contains (toString n) do
      let lci ← libraryCtx ci n
      let info ← timed "constInfo" <| liftM <| lci.runMetaM {} (try some <$> constInfoOf n catch _ => pure none)
      if let some info := info then
        modify fun s => { s with consts := s.consts.insert (toString n) info }

/-- The index of a constant in the top-level `constantNames` list. -/
def constIndex (n : Name) : M Nat := do
  let ns := toString n
  match (← get).constIdx[ns]? with
  | some i => return i
  | none =>
    let i := (← get).constNames.size
    modify fun s => { s with constNames := s.constNames.push ns, constIdx := s.constIdx.insert ns i }
    return i

/-- A `using` clause written in an `induction` / `cases` step (not inside its alternatives). -/
partial def hasUsing (s : Syntax) : Bool :=
  (s.isAtom && s.getAtomVal == "using") ||
  (s.getKind != ``Lean.Parser.Tactic.inductionAlts && s.getArgs.any hasUsing)

def elimKinds : List Name := [``Lean.Parser.Tactic.induction, ``Lean.Parser.Tactic.cases,
  `Mathlib.Tactic.induction', `Mathlib.Tactic.cases', ``Lean.Parser.Tactic.rcases, ``Lean.Parser.Tactic.obtain]

def goalsIn (ci : ContextInfo) (mctx : MetavarContext) (gs : List MVarId) : M (Array String) := do
  let tagged := (← get).tagged
  let rs ← timed "goalsIn" <| liftM <| { ci with mctx }.runMetaM {} (gs.toArray.mapM (goalOf · tagged))
  for (_, _, cs) in rs do registerConsts ci cs.toList
  timed "registerGoal" <| rs.mapM fun (g, hs, _) => registerGoal g hs

/-- Context passed down the tree. -/
structure Down where
  parent : Option Nat := none
  parentTactic : Option Nat := none
  depth : Nat := 0
  wantTopTerm : Bool := false
  patterns : Array (Nat × Nat) := #[]        -- byte ranges of `match` patterns above
  matchRange : Option (Nat × Nat) := none    -- the innermost `match` above (its scaffolding)
  rootMCtx : Option MetavarContext := none   -- mctxAfter of the outermost tactic node above
  discarded : Bool := false
  origParent : Option Nat := none            -- the nearest step above whose syntax is original

/-- The steps of a `calc` (term `Lean.calc` or tactic `Lean.calcTactic`), from its syntax:
each step's term (`_ ≤ c` as written), its justification's range, and whether that is a `by`
block. The first step may have no justification (`calc a` then `_ = b := …`). -/
def calcStepsOf (fm : FileMap) (stx : Syntax) : Array (Range × Option Range × Bool) := Id.run do
  let steps := stx[1]
  let mut out := #[]
  let first := steps[0]
  if let some tr := stxRange? fm first[0] then
    let opt := first[1]
    if opt.getNumArgs ≥ 2 then
      out := out.push (tr, stxRange? fm opt[1], opt[1].getKind == ``Parser.Term.byTactic)
    else out := out.push (tr, none, false)
  for st in steps[1].getArgs do
    if let some tr := stxRange? fm st[0] then
      out := out.push (tr, stxRange? fm st[2], st[2].getKind == ``Parser.Term.byTactic)
  return out

/-- Alternatives written directly (`fun | … => …`, a `def` by equations) expand to a `match`
whose right sides are wrapped as `clear% x; …` for the hidden discriminants. -/
partial def unclearStx (s : Syntax) : Syntax :=
  if s.getKind == ``Lean.Parser.Term.clear && s.getNumArgs == 4 then unclearStx s[3] else s

/-- A `match`, from its syntax: the discriminants' ranges, and per alternative the range of its
patterns and of its right-hand side. Positions may be synthetic (`let ⟨a, h⟩ := e` and
`fun ⟨a, h⟩ ↦ …` expand to a `match` whose pieces carry the positions of what they came from). -/
def matchPartsOf (fm : FileMap) (stx : Syntax) : Array (Option Range) × Array (Array Range × Option Range) :=
  let discrs := stx[3].getSepArgs.map fun x => stxRange? fm x[1]
  let alts := stx[5][0].getArgs.map fun a =>
    let pats := a[1].getSepArgs.foldl (init := #[]) fun acc ps =>
      acc ++ (ps.getSepArgs.filterMap (stxRange? fm ·))
    -- an unwrapped right side counts only where the author wrote it (a notation's own
    -- generated `match` carries the whole command's position)
    let rhs := if a[3].getKind == ``Lean.Parser.Term.clear then
        (let u := unclearStx a[3]; if isOriginalStx u then stxRange? fm u else none)
      else stxRange? fm a[3]
    (pats, rhs)
  (discrs, alts)

/-- The arguments of a tactic's syntax, with optional parts (`null` nodes) opened one level. -/
def optArgs (stx : Syntax) : Array Syntax :=
  stx.getArgs.foldl (init := #[]) fun acc a =>
    if a.getKind == nullKind then acc.push a ++ a.getArgs else acc.push a

/-- A rewrite rule node: the info node `withRWRulesSeq` (and Mathlib's `withSimpRWRulesSeq`)
make for each rule is a `null` node holding the `rwRule` and its separator. -/
def isRuleNode (stx : Syntax) : Bool :=
  stx.getKind == nullKind && stx.getNumArgs ≥ 1 && stx[0].getKind == ``Lean.Parser.Tactic.rwRule

/-- The last tactic node, in order, below `ts` for the rule whose syntax spans `rr`. -/
partial def lastRuleNode (fm : FileMap) (rr : Range) (ts : PersistentArray InfoTree) : Option TacticInfo :=
  ts.foldl (init := none) fun acc t => go acc t
where
  go (acc : Option TacticInfo) : InfoTree → Option TacticInfo
    | .context _ t => go acc t
    | .node i cs =>
      let acc := match i with
        | .ofTacticInfo ti =>
          if isRuleNode ti.stx && (stxRange? fm ti.stx[0]).any (fun r => r.sb == rr.sb && r.eb == rr.eb)
          then some ti else acc
        | _ => acc
      cs.foldl (init := acc) go
    | .hole _ => acc

/-- What the author's own term syntax inside a step elaborated to: the expressions of the
TermInfo nodes below the step whose syntax is original and inside the step's range, not
descending into original tactic nodes (nested `by` blocks, `rw` rules: steps of their own) but
through the tactic nodes Lean made (a macro's expansion). Binders are left out. -/
partial def writtenTerms (r? : Option Range) (ts : PersistentArray InfoTree) : Array Expr :=
  ts.foldl (init := #[]) fun acc t => go acc t
where
  go (acc : Array Expr) : InfoTree → Array Expr
    | .context _ t => go acc t
    | .node (.ofTermInfo te) cs =>
      let inside := match r?, te.stx.getPos? (canonicalOnly := true), te.stx.getTailPos? (canonicalOnly := true) with
        | some r, some b, some e => r.sb ≤ b.byteIdx && e.byteIdx ≤ r.eb
        | none, some _, some _ => true
        | _, _, _ => false
      let acc := if isOriginalStx te.stx && inside && !te.isBinder then acc.push te.expr else acc
      cs.foldl (init := acc) go
    | .node (.ofTacticInfo ti) cs => if isOriginalStx ti.stx then acc else cs.foldl (init := acc) go
    | .node _ cs => cs.foldl (init := acc) go
    | .hole _ => acc

/-- The written expressions as the anatomy sees them (delayed assignments expanded, in the
step's metavariable context). -/
def writtenSet (xs : Array Expr) : MetaM (Std.HashSet SExpr) :=
  xs.foldlM (init := {}) fun s x => do
    let x := x.consumeMData
    if x.isFVar || x.isMVar || x.isSort then return s
    try return s.insert ⟨(← expandDelayed (← instantiateMVars x)).consumeMData⟩ catch _ => return s

def setHash (s : Std.HashSet SExpr) : UInt64 :=
  s.fold (init := 7) fun h x => h + hash x   -- order-free

partial def walk (ctx? : Option ContextInfo) (d : Down) : InfoTree → M Unit
  | .context pci t => walk (pci.mergeIntoOuter? ctx?) d t
  | .hole _ => pure ()
  | .node info children => do
    let some ci := ctx? | return
    let fm := ci.fileMap
    match info with
    | .ofFVarAliasInfo a =>
      let fa : FVarAlias := { id := toString a.id.name, baseId := toString a.baseId.name
                              userName := toString a.userName }
      modify fun s => { s with aliases := s.aliases.push fa }
    | .ofTacticInfo ti =>
      let id ← fresh
      let r := stxRange? fm ti.stx
      let gb ← goalsIn ci ti.mctxBefore ti.goalsBefore
      let ga ← goalsIn ci ti.mctxAfter ti.goalsAfter
      let isAssigned (g : MVarId) : Bool :=
        ti.mctxAfter.eAssignment.contains g || ti.mctxAfter.dAssignment.contains g
      let assigned := ti.goalsBefore.filter isAssigned
      -- an attempt that `first`, `try`, `<|>`, … backtracked out of. Backtracking restores the
      -- whole metavariable context, so the outermost tactic node's final context has lost the
      -- step's work: a goal it assigned is unassigned there, or a goal it produced is not even
      -- declared there (metavariable declarations are never removed otherwise).
      let final := d.rootMCtx.getD ti.mctxAfter
      let lost (g : MVarId) : Bool :=
        !final.eAssignment.contains g && !final.dAssignment.contains g
      let discarded := d.discarded || assigned.any lost ||
        ti.goalsAfter.any (fun g => !ti.goalsBefore.contains g && !final.decls.contains g)
      let dropped := ti.goalsBefore.filter (fun g => !ti.goalsAfter.contains g && !isAssigned g)
      let produced := ti.goalsAfter.filter (fun g => !ti.goalsBefore.contains g)
      -- anatomy: each assigned goal's term, instantiated in this step's own mctxAfter
      let ciA := { ci with mctx := ti.mctxAfter }
      let wx := writtenTerms r children
      let anas ← timed "tacAnatomy" <| liftM <| ciA.runMetaM {} <| do
       let written ← writtenSet wx
       assigned.toArray.mapM fun g => do
        let some decl := (← getMCtx).findDecl? g | return none
        withLCtx (← sanitized decl.lctx) decl.localInstances do
          -- wrapper nodes assign the same term to the same goal: compute its anatomy once
          let e ← expandDelayed (mkMVar g)
          let key : AnatomyKey := { goal := g.name, term := ⟨e⟩, produced := produced.map (·.name)
                                    opts := (← printOptsKey), written := setHash written
                                    mvars := ← mvarNamesIn #[e] }
          if let some r := (← lookup anatomyCache key) then return some r
          let r ← anatomyOf e produced (some (toString g.name)) (written := written)
          anatomyCache.modify (·.insert key r)
          return some r
      let anas := anas.filterMap (fun x => x)
      -- every constant the term uses gets a table entry, not only the heads
      for (_, hc, cs) in anas do
        registerConsts ci hc
        registerConsts ci cs.toList
      let anatomy := anas.map (·.1)
      -- direct uses: the assigned terms with the nested blocks' goals left unassigned
      let nested := nestedBlockGoals ti.stx children
      let idents := ownIdentsOf ti.stx children
      let (directFVars, namedFVars) ← timed "directFVars" <| liftM <| ciA.runMetaM {} do
        let mut dir : Array FVarId := #[]
        let mut named : Array FVarId := #[]
        let mctx0 ← getMCtx
        modifyMCtx fun mctx => nested.foldl (init := mctx) fun mctx m =>
          { mctx with eAssignment := mctx.eAssignment.erase m, dAssignment := mctx.dAssignment.erase m }
        for g in assigned do
          if nested.contains g then continue
          let some decl := mctx0.findDecl? g | continue
          let fs : Array String ← if nested.isEmpty then
              pure ((anas.find? (·.1.goal? == some (toString g.name))).map (·.1.usedFVars) |>.getD #[])
            else pure ((collectFVarIds (← expandDelayed (mkMVar g))).map (toString ·.name))
          for ld in decl.lctx do
            let f := ld.fvarId
            unless fs.contains (toString f.name) do continue
            if dir.contains f then continue
            dir := dir.push f
            let un := ld.userName
            if !un.hasMacroScopes && idents.any (fun i => un.isPrefixOf i) then named := named.push f
        setMCtx mctx0
        return (dir.map (toString ·.name), named.map (toString ·.name))
      -- copies made by eliminators (and other bindings) in the step's own term
      let stopG := (descendantGoals children).filter (!ti.goalsBefore.contains ·)
      let walkLinks ← timed "copyLinks" <| liftM <| ciA.runMetaM {} do
        let mut ls := #[]
        for g in assigned do ls := ls ++ (← try copyLinks g stopG catch _ => pure #[])
        return ls
      let anatomyIds ← timed "registerAnatomy" <| anas.mapM fun (a, _, cs) => registerAnatomy a cs
      let rawDer ← timed "rawDerived" <| liftM <| ciA.runMetaM {} do
        assigned.toArray.foldlM (init := #[]) fun acc g => do
          return acc ++ (← try rawDerived (mkMVar g) catch _ => pure #[])
      -- replacements: hypotheses of produced goals that are new, against assigned goals' contexts
      let ctxOf (mctx : MetavarContext) (gs : List MVarId) : Array (FVarId × Name) :=
        gs.foldl (init := #[]) fun acc g => match mctx.findDecl? g with
          | some d => d.lctx.foldl (init := acc) fun acc ld =>
              if acc.any (·.1 == ld.fvarId) then acc else acc.push (ld.fvarId, ld.userName)
          | none => acc
      let before := ctxOf ti.mctxAfter assigned
      let after := ctxOf ti.mctxAfter produced
      let newF := after.filter fun (f, _) => !before.any (·.1 == f)
      let goneF := before.filter fun (f, _) => !after.any (·.1 == f)
      let aliases := (← get).aliases
      let mut reps : Array Replace := #[]
      for (nf, nn) in newF do
        let nfs := toString nf.name
        -- 1. proof term: the new fvar's value was built from a vanished fvar
        let fromTerm := anatomy.foldl (init := #[]) fun acc a =>
          a.derived.foldl (init := acc) fun acc dv =>
            if dv.newFVar == nfs then acc ++ dv.fromFVars else acc
        let fromTerm := rawDer.foldl (init := fromTerm) fun acc dv =>
            if dv.newFVar == nfs then acc ++ dv.fromFVars else acc
        -- a vanished fvar that the step re-binds as a copy (`binding`: reverted and
        -- re-introduced around the replaced one) is replaced by its copy, not by this one
        -- (only a copy that survives the step: an intermediate of a chain of rules is not one)
        let isNew (s : String) : Bool := newF.any (toString ·.1.name == s)
        let rebound (f : FVarId) : Bool :=
          walkLinks.any (fun (n', o, _) => o == f && n' != nf && newF.any (·.1 == n')) ||
          rawDer.any fun dv => dv.fromFVars == #[toString f.name] && dv.newFVar != nfs && isNew dv.newFVar
        let gone := goneF.filter fun (f, _) => fromTerm.contains (toString f.name) && !rebound f
        if !gone.isEmpty then
          for (of, _) in gone do
            -- the walk's own basis for the same pair when it has one (`binding`: a copy)
            let basis := ((walkLinks.find? fun (n', o', _) => n' == nf && o' == of).map (·.2.2)).getD "proofTerm"
            reps := reps.push { newFVar := nfs, oldFVar := toString of.name, basis, heuristic := false }
        else if let some a := aliases.find? (·.id == nfs) then
          reps := reps.push { newFVar := nfs, oldFVar := a.baseId, basis := "fvarAlias", heuristic := false }
        else if let some (of, _) := goneF.find? (fun (_, n) => n == nn) then
          -- what the infoview's own diff (`diffHypothesesBundle`) does: same name, new fvar
          reps := reps.push { newFVar := nfs, oldFVar := toString of.name, basis := "sameName", heuristic := true }
      for (nf, o, basis) in walkLinks do
        let nfs := toString nf.name; let os := toString o.name
        -- a value built from a hypothesis that the step re-binds as a copy (reverted and
        -- re-introduced: `binding` to another new fvar) does not replace it
        if basis == "proofTerm" && walkLinks.any (fun (n', o', b') => o' == o && n' != nf && b' == "binding") then
          continue
        if reps.any (fun r => r.newFVar == nfs && r.oldFVar == os && r.basis != "sameName") then continue
        if reps.any (fun r => r.newFVar == nfs && r.oldFVar == os && r.basis == basis) then continue
        reps := reps.push { newFVar := nfs, oldFVar := os, basis, heuristic := false }
      -- a same-name guess that the term confirms is replaced by the exact link
      reps := reps.filter fun r => r.basis != "sameName" ||
        !reps.any (fun q => q.basis != "sameName" && q.basis != "field" && q.newFVar == r.newFVar && q.oldFVar == r.oldFVar)
      -- the infoview's goal diff, deduplicated across nodes with the same goal lists
      let changed := ti.goalsBefore != ti.goalsAfter
      let diff? ← if !changed then pure none else do
        let key := s!"{ti.goalsBefore.map (·.name)}|{ti.goalsAfter.map (·.name)}"
        match (← get).diffKeys[key]? with
        | some i => pure (some i)
        | none =>
          let df ← timed "diff" <| liftM <| diffOf ci ti
          let i := (← get).diffs.size
          modify fun s => { s with diffs := s.diffs.push df, diffKeys := s.diffKeys.insert key i }
          pure (some i)
      tacticKindsRef.modify (·.insert (toString ti.stx.getKind) ti.stx.getKind)
      -- a rewrite rule: `← ` written or not, and the rule's term (`rwRule` = arrow? term)
      let rule? : Option Json := if isRuleNode ti.stx && isOriginalStx ti.stx then
          let rl := ti.stx[0]
          some (objOpt [("reversed", some (toJson !rl[0].isNone)),
                        ("term", (stxRange? fm rl[1]).map toJson)])
        else none
      -- a rule that names a definition (`rw [sumTo]`): the equation lemmas the step's proof
      -- term uses (`sumTo.eq_2`), from the assigned terms
      let rule? ← match rule? with
        | some rj =>
          let used ← ciA.runMetaM {} do
            let mut out : Array String := #[]
            for g in assigned do
              let e ← instantiateMVars (mkMVar g)
              for n in e.getUsedConstants do
                let isEqn := match n with
                  | .str _ s => (s.startsWith "eq_" && (s.drop 3).all Char.isDigit && s.length > 3) ||
                      s == "eq_def" || s == "eq_unfold"
                  | _ => false
                if isEqn && !out.contains (toString n) then out := out.push (toString n)
            return out
          pure (some (if used.isEmpty then rj else rj.setObjVal! "equations" (toJson used)))
        | none => pure none
      let args := optArgs ti.stx
      -- `nth_rewrite n₁ n₂ … [rules]`, `nth_rw …`: `"nth_rewrite" optConfig num+ rwRuleSeq loc?`
      let occurrences? : Option (Array Nat) :=
        if ti.stx[0].isAtom && ["nth_rewrite", "nth_rw", "nth_rewrite ", "nth_rw "].contains ti.stx[0].getAtomVal then
          -- the `num+` part: a `null` node of numerals (after `optConfig` and an empty `group`)
          (ti.stx.getArgs.find? fun a => a.getKind == nullKind && a.getNumArgs > 0 &&
              a.getArgs.all (·.isNatLit?.isSome)).map fun a => a.getArgs.filterMap (·.isNatLit?)
        else none
      -- a location clause (`at h`, `at h₁ h₂ ⊢`, `at *`): its hypotheses resolved as Lean
      -- resolves them, by user name in the main goal's context (the last one of that name)
      let lctxMain? := ti.goalsBefore.head?.bind fun g => (ti.mctxBefore.findDecl? g).map (·.lctx)
      let location? : Option Json ← match args.find? (·.getKind == ``Lean.Parser.Tactic.location) with
        | none =>
          -- `rwa [rules] at h` has its own syntax: the hypothesis is the term after `at`
          if ti.stx.getKind == ``Lean.Parser.Tactic.rwaAt then
            let h := ti.stx.getArgs.back?.getD .missing
            let hs := if h.isIdent then
                ((lctxMain?.bind (·.findFromUserName? h.getId)).map (toString ·.fvarId.name)).toList.toArray
              else #[]
            pure (some (Json.mkObj [("hyps", toJson hs), ("goal", toJson false), ("wildcard", toJson false)]))
          else pure none
        | some loc =>
          let l := loc[1]
          if l.getKind == ``Lean.Parser.Tactic.locationWildcard then
            pure (some (Json.mkObj [("hyps", toJson (#[] : Array String)), ("goal", toJson true),
                                    ("wildcard", toJson true)]))
          else
            let lctx? := ti.goalsBefore.head?.bind fun g => (ti.mctxBefore.findDecl? g).map (·.lctx)
            -- `locationHyp`: one `null` node of hypotheses and, for `⊢`, a `locationType` node
            let items := l.getArgs.foldl (init := #[]) fun acc a =>
              if a.getKind == nullKind then acc ++ a.getArgs else acc.push a
            let hs := items.filterMap fun t =>
              if t.isIdent then (lctx?.bind (·.findFromUserName? t.getId)).map (toString ·.fvarId.name)
              else none
            let goal := items.any (·.getKind == `Lean.Parser.Tactic.locationType)
            pure (some (Json.mkObj [("hyps", toJson hs), ("goal", toJson goal),
                                    ("wildcard", toJson false)]))
      -- how a rewriting tactic closed its goal: the main goal after its last rule (the rule
      -- node's first goal), assigned by the end of the step and gone from its goals. Assigned
      -- a hypothesis: `rwa` (`assumption`, or `closeUsingFVar` for `at h`); anything else:
      -- the `rfl` that `rw` and `rwa` try after the rules
      let closedBy? : Option Json ← do
        let seq? := args.find? (·.getKind == ``Lean.Parser.Tactic.rwRuleSeq)
        let conv := (`Lean.Parser.Tactic.Conv).isPrefixOf ti.stx.getKind
        match seq?, isOriginalStx ti.stx && !conv with
        | some seq, true =>
          let rules := seq[1].getArgs.filter (·.getKind == ``Lean.Parser.Tactic.rwRule)
          match rules.back?.bind (stxRange? fm ·) with
          | none => pure none
          | some rr =>
            match (lastRuleNode fm rr children).bind (·.goalsAfter.head?) with
            | none => pure none
            | some m =>
              if ti.goalsAfter.contains m || !ti.mctxAfter.eAssignment.contains m then pure none
              else
                let e ← ciA.runMetaM {} (instantiateMVars (mkMVar m))
                match e.consumeMData with
                | .fvar f => pure (some (Json.mkObj [("how", toJson "hypothesis"), ("fvar", toJson (toString f.name))]))
                | _ => pure (some (Json.mkObj [("how", toJson "rfl")]))
        | _, _ => pure none
      -- an eliminator applied: the claim with a slot, and its cases (see README, `elim`)
      let elim? : Option Json ← do
        match ti.goalsBefore.head?, isOriginalStx ti.stx && elimKinds.contains ti.stx.getKind with
        | some g, true =>
          let k := ti.stx.getKind
          let valuesOnly := k == ``Lean.Parser.Tactic.rcases || k == ``Lean.Parser.Tactic.obtain
          let er ← timed "elim" <| ciA.runMetaM {} (try elimOf g (ti.goalsAfter ++ (descendantGoals children).toList) (hasUsing ti.stx) valuesOnly
            catch _ => pure (.error "exception while reading the term"))
          match er with
          | .error why =>
            if let some path ← IO.getEnv "VLEAN_ELIM_LOG" then
              let h ← IO.FS.Handle.mk path .append
              let txt := String.ofList (((ti.stx.reprint.getD "").toList.take 80).map fun c => if c == '\n' then ' ' else c)
              h.putStrLn s!"{why}\t{k}\t{(r.map (·.sl)).getD 0}\t{txt}"
            pure none
          | .ok raw =>
            if let some path ← IO.getEnv "VLEAN_ELIM_LOG" then
              unless raw.notes.isEmpty do
                let h ← IO.FS.Handle.mk path .append
                let txt := String.ofList (((ti.stx.reprint.getD "").toList.take 60).map fun c => if c == '\n' then ' ' else c)
                for n in raw.notes do h.putStrLn s!"note\t{n}\t{txt}"
            registerConsts ci raw.consts.toList
            let idx ← constIndex raw.elimName
            let mut keys := #[]
            for g? in raw.caseGoals do
              match g? with
              | some cg => keys := keys.push ((← goalsIn ci ti.mctxAfter [cg])[0]?)
              | none => keys := keys.push none
            let cases := match raw.json.getObjValD "cases" with
              | .arr cs => cs.mapIdx fun i c => match keys[i]?.join with
                | some key => c.setObjVal! "goal" (toJson key)
                | none => c
              | _ => #[]
            pure (some ((raw.json.setObjVal! "cases" (Json.arr cases)).setObjVal! "eliminator" (toJson idx)))
        | _, _ => pure none
      -- what the step takes away: per goal after, the hypotheses of the goal it comes from (the
      -- same goal, or the goal before whose term contains it, as Lean's diff pairs them) that it
      -- no longer has; and the substitutions the step's term records for them
      let (removedRaw, substRaw) ← timed "removed" <| ciA.runMetaM {} do
        let mut rem : Array Json := #[]
        let mut subs : Array Json := #[]
        let gbs := ti.goalsBefore.toArray
        let gas := ti.goalsAfter.toArray
        for j in [:gas.size] do
          let g' := gas[j]!
          let some dA := (← getMCtx).findDecl? g' | continue
          let mut par? : Option Nat := gbs.findIdx? (· == g')
          if par?.isNone then
            for i in [:gbs.size] do
              if (← getMVars (mkMVar gbs[i]!)).contains g' then
                par? := some i; break
          let some i := par? | continue
          if gbs[i]! == g' then continue
          let some dB := (← getMCtx).findDecl? gbs[i]! | continue
          let gone := dB.lctx.foldl (init := #[]) fun acc ld =>
            if ld.isImplementationDetail || dA.lctx.contains ld.fvarId then acc else acc.push ld.fvarId
          if gone.isEmpty then continue
          let (some ka, some kb) := (ga[j]?, gb[i]?) | continue
          rem := rem.push (Json.mkObj [("goal", toJson ka), ("from", toJson kb),
                                       ("fvars", toJson (gone.map (toString ·.name)))])
          for (x, t?) in ← eqRecSubsts (mkMVar gbs[i]!) gone dA.lctx do
            let t ← instantiateMVars (t?.getD (mkConst .anonymous))
            if t?.isSome && (collectFVarIds t).all dA.lctx.contains then
              let san ← sanitized dA.lctx
              let (pj, _) ← withLCtx san dA.localInstances (printedJson san t)
              subs := subs.push (Json.mkObj [("goal", toJson ka), ("fvar", toJson (toString x.name)), ("by", pj)])
            else
              subs := subs.push (Json.mkObj [("goal", toJson ka), ("fvar", toJson (toString x.name)),
                                              ("byWithheld", toJson "the term mentions locals the goal after does not have")])
        return (rem, subs)
      modify fun s => { s with tactics := s.tactics.push {
        removed? := if removedRaw.isEmpty then none else some removedRaw
        substituted? := if substRaw.isEmpty then none else some substRaw
        id, parentId := d.parent, parentTacticId := d.parentTactic, depth := d.depth
        range := r, original := isOriginalStx ti.stx
        kind := toString ti.stx.getKind, elaborator := toString ti.elaborator
        goalsBefore := gb, goalsAfter := ga
        assigned := assigned.toArray.map (toString ·.name)
        dropped := dropped.toArray.map (toString ·.name)
        produced := produced.toArray.map (toString ·.name)
        anatomy := anatomyIds, replaces := reps, diff?, directFVars, namedFVars, closedBy?
        rule?, occurrences?, location?, elim?
        discarded? := if discarded then some true else none } }
      if isOriginalStx ti.stx then
        modify fun s => { s with stepStx := s.stepStx.insert id ti.stx }
      -- a `calc` step justified by a `by` block: the block's goal is the step's relation
      if let some rg := r.map fun r => (r.sb, r.eb) then
        if (← get).calcWant.contains rg && !(← get).calcRel.contains rg then
          if let some g := ti.goalsBefore.head? then
            let res ← ({ ci with mctx := ti.mctxBefore } : ContextInfo).runMetaM {} do
              let some decl := (← getMCtx).findDecl? g | return none
              let san ← sanitized decl.lctx
              withLCtx san decl.localInstances do
                try some <$> relationJson san decl.type catch _ => return none
            if let some (j, cs) := res then
              registerConsts ci cs.toList
              modify fun s => { s with calcRel := s.calcRel.insert rg j }
      if ti.stx.getKind == `Lean.calcTactic then
        let steps := calcStepsOf fm ti.stx
        modify fun s => { s with calcs := s.calcs.push (false, id, steps)
                                 calcWant := steps.foldl (init := s.calcWant) fun w (_, pr?, _) =>
                                   match pr? with | some pr => w.insert (pr.sb, pr.eb) | none => w }
      let d' := { parent := some id, parentTactic := some id, depth := d.depth + 1
                  wantTopTerm := termTakingTactics.contains ti.stx.getKind
                  rootMCtx := some final, discarded
                  origParent := if isOriginalStx ti.stx then some id else d.origParent }
      -- attempts that failed without leaving a trace in the metavariable context: `repeat`
      -- runs its body until it throws and then restores the state (`evalRepeat`), so its last
      -- iteration failed; `first` runs its alternatives in order until one succeeds
      -- (`evalFirst`), so every alternative before the last one run failed
      let isTac : InfoTree → Bool := fun t => match t with
        | .context _ (.node (.ofTacticInfo _) _) => true
        | .node (.ofTacticInfo _) _ => true
        | _ => false
      let kinds := ti.stx.getKind
      let tacIdx := (List.range children.size).filter fun i => isTac children[i]!
      let failed : List Nat :=
        if kinds == ``Lean.Parser.Tactic.tacticRepeat_ then tacIdx.getLast?.toList
        else if kinds == ``Lean.Parser.Tactic.first then tacIdx.dropLast
        else []
      let mut i := 0
      for c in children do
        walk ci (if failed.contains i then { d' with discarded := true } else d') c
        i := i + 1
    | .ofTermInfo te =>
      -- shapes: what an identifier the source writes is (the first reading of a range wins)
      if te.stx.isIdent && isOriginalStx te.stx then
        if let some ir := stxRange? fm te.stx then
          unless (← get).identRes.contains (ir.sb, ir.eb) do
            let x := te.expr.consumeMData
            let res? : Option (String × String) := match x with
              | .fvar f => some (if te.isBinder then "new" else "local", toString f.name)
              | _ => match x.getAppFn.consumeMData with
                | .const n _ => if te.isBinder then none else some ("const", toString n)
                | .fvar f => if te.isBinder then none else some ("local", toString f.name)
                | _ => none
            if let some res := res? then
              modify fun s => { s with identRes := s.identRes.insert (ir.sb, ir.eb) res }
      -- an identifier the source writes, resolved by the elaborator to a constant (`exact foo`,
      -- `simp [foo]`, `rw [← foo]`, `h.trans` resolved to `Eq.trans`): what the text names,
      -- whether or not it survives in the term
      -- Generalized field notation names a constant too: `pp.not_dvd_one` (an `identProj` node,
      -- resolved to `Nat.Prime.not_dvd_one`), `.trans_lt` (a `dotIdent` node). Not `.1` or
      -- other projections by number, which name nothing.
      -- (Lean wraps a numeric field in `identProj` too: `(Nat.dvd_add_iff_right h₁).2` has an
      -- `identProj` node around `fieldIdx "2"`, resolved to `Iff.mpr`; the text names no
      -- constant there, so it is left out)
      let namesStx := te.stx.isIdent ||
        (te.stx.getKind == `Lean.Parser.Term.identProj && te.stx[0].getKind != fieldIdxKind) ||
        te.stx.getKind == `Lean.Parser.Term.dotIdent
      if namesStx && isOriginalStx te.stx && !te.isBinder then
        if let some n := te.expr.consumeMData.getAppFn.consumeMData.constName? then
          unless isAuxConst n do
            let ns := toString n
            registerConsts ci [n]
            modify fun s =>
              let s := match s.constIdx[ns]? with
                | some _ => s
                | none => { s with constNames := s.constNames.push ns
                                   constIdx := s.constIdx.insert ns s.constNames.size }
              let s := { s with namedAt := s.namedAt.push ((stxRange? fm te.stx).map (·.sb) |>.getD 0, ns) }
              -- the step above, and, when that step is an expansion Lean made (the `simp` that
              -- `simp_rw` runs for each rule), also the nearest step the source writes
              let targets := [d.parent, if d.origParent != d.parent then d.origParent else none]
              targets.foldl (init := s) fun s p? => match p? with
                | some p =>
                  let cur := s.named.getD p #[]
                  if cur.contains ns then s else { s with named := s.named.insert p (cur.push ns) }
                | none => s
      let k := te.stx.getKind
      let r := stxRange? fm te.stx
      let rr := r.map fun r => (r.sb, r.eb)
      -- a `match` pattern is not a step: its variables are what the `match` introduces
      let inPattern := rr.any fun (a, b) => d.patterns.any fun (p, q) => p ≤ a && b ≤ q
      -- a whole pattern, printed (`n + 1`), in the pattern's own context
      if inPattern && !te.isBinder then
        if let some (a, b) := rr then
          if d.patterns.contains (a, b) && !(← get).patPrinted.contains (a, b) then
            let pj ← ci.runMetaM te.lctx do
              let san ← sanitized te.lctx
              withLCtx san (← localInstancesOf san) do
                try pure (some (← printedJson san te.expr).1) catch _ => pure none
            if let some pj := pj then
              modify fun s => { s with patPrinted := s.patPrinted.insert (a, b) pj }
      -- a recursive call: an application whose head is the auxiliary local that stands for the
      -- function being defined (`isAuxDecl`)
      if isOriginalStx te.stx && te.stx.getKind == ``Parser.Term.app && !te.isBinder then
        let x := te.expr.consumeMData
        if let .fvar f := x.getAppFn.consumeMData then
          if let some ld := te.lctx.find? f then
            if ld.isAuxDecl && x.getAppNumArgs > 0 then
              if let some ir := r then
                unless (← get).recCalls.any (fun (b, _) => b == ir.sb) do
                  let args ← ci.runMetaM te.lctx do
                    let san ← sanitized te.lctx
                    withLCtx san (← localInstancesOf san) do
                      x.getAppArgs.mapM fun a => do return (← printedJson san a).1
                  modify fun s => { s with recCalls := s.recCalls.push (ir.sb, Json.mkObj [
                    ("range", toJson ir), ("callee", toJson (toString ld.userName)), ("args", toJson args)]) }
      if inPattern && te.isBinder then
        if let .fvar f := te.expr.consumeMData then
          modify fun s => { s with patBinders := s.patBinders.push (rr.map (·.1) |>.getD 0, toString f.name) }
          -- the pattern variable goes into `hyps`, even when no term step lists it in its context
          if te.lctx.contains f && !(← get).hyps.contains (toString f.name) then
            let (hs, hc) ← ci.runMetaM te.lctx do
              let san ← sanitized te.lctx
              withLCtx san (← localInstancesOf san) (hypsOf te.lctx san)
            registerConsts ci hc.toList
            discard <| registerHyps (hs.filter (·.1 == toString f.name))
      -- the scaffolding the `match` elaborator wraps around its own range (`?_` holes, the match
      -- re-elaborated), and `let_mvar%`, are not steps; what they contain is
      let scaffold := !isOriginalStx te.stx && rr.isSome && rr == d.matchRange
      -- a `_` the source writes: what Lean put there
      if k == ``Parser.Term.hole && isOriginalStx te.stx && !te.isBinder && !inPattern then
        if let some ir := r then
          unless (← get).placeholders.any (·.1 == ir.sb) do
            let res ← ci.runMetaM te.lctx do
              let san ← sanitized te.lctx
              withLCtx san (← localInstancesOf san) do
                try
                  let e ← instantiateMVars te.expr
                  -- a proof Lean put there (by unification, or a whole `by` block's term) is
                  -- not printed: what it proves is its type
                  let ip ← try isProof e catch _ => pure false
                  let (pj, cs) ← if ip then pure (Json.null, #[]) else printedJson san e
                  let cs ← expandAux cs
                  let tyE ← try some <$> instantiateMVars (← inferType e) catch _ => pure none
                  let ty ← match tyE with
                    | some t => try some <$> ppE t catch _ => pure none
                    | none => pure none
                  -- (round 11) its type's pieces, as a goal's: the same text
                  let typeP ← match tyE, ty, (← configRef.get).tagged with
                    | some t, some txt, true => do
                      if !(← wantsPieces t) then pure []
                      else
                        try
                          let (t', pos, terms, _) ← termsOf san t
                          if t' != txt then mismatchRef.modify (· + 1)
                          pure [("typeSpans", toJson pos), ("typeTerms", toJson terms)]
                        catch _ => pure []
                    | _, _, _ => pure []
                  return some (pj, cs, ty, e.hasExprMVar, ip, typeP)
                catch _ => return none
            if let some (pj, cs, ty, open?, ip, typeP) := res then
              registerConsts ci cs.toList
              modify fun s => { s with placeholders := s.placeholders.push (ir.sb, Json.mkObj ([
                ("range", toJson ir), ("term", pj), ("type", toJson ty)] ++ typeP ++ [("isProof", toJson ip),
                ("filled", toJson !open?),
                ("parent", toJson d.parent), ("parentTactic", toJson d.parentTactic)])) }
      let bodies := (← get).bodyRanges
      -- the outermost term node at the body's range (a `<|` before the application it expands to)
      let isBody := d.parent.isNone && rr.any bodies.contains && !te.isBinder &&
        -- a body that is a proof (a definition's value is not a step)
        (← ci.runMetaM te.lctx (try isProof te.expr catch _ => pure false))
      let emit := (d.wantTopTerm || structuralTermKinds.contains k || isBody) && !te.isBinder && !inPattern &&
        !scaffold && k != `Lean.Parser.Term.letMVar
      -- a `calc` step's justification: its expected type is the step's relation
      if let some rg := rr then
        if (← get).calcWant.contains rg && !(← get).calcRel.contains rg then
          if let some et := te.expectedType? then
            let res ← ci.runMetaM te.lctx do
              let san ← sanitized te.lctx
              withLCtx san (← localInstancesOf san) do
                try
                  let (j, cs) ← relationJson san et
                  let (hs, hc) ← hypsOf te.lctx san
                  return some (j, cs, hs, hc)
                catch _ => return none
            if let some (j, cs, hs, hc) := res then
              registerConsts ci (cs ++ hc).toList
              discard <| registerHyps hs
              modify fun s => { s with calcRel := s.calcRel.insert rg j }
      let key := (r.map (·.sb) |>.getD 0, r.map (·.eb) |>.getD 0, toString k)
      if emit && !(← get).seenTerm.contains key && r.isSome then
        let id ← fresh
        let (et, ty, hd, hs, hc, ana, ip, dir, nm) ← timed "termStep" <| ci.runMetaM te.lctx do
          let san ← sanitized te.lctx
          withLCtx san (← localInstancesOf san) do
            let et ← te.expectedType?.mapM ppE
            let e ← instantiateMVars te.expr
            let ty ← try some <$> (ppE (← inferType e)) catch _ => pure none
            let ip ← try isProof e catch _ => pure false
            let hd := (e.consumeMData.getAppFn.constName?.filter (!isAuxConst ·)).map toString
            let (hs, hc) ← timed "termHyps" <| hypsOf te.lctx san
            -- keep the holes the source wrote (`?_`, `by …` blocks: synthetic-opaque mvars) as
            -- holes, instead of showing what later filled them
            let mctx0 ← getMCtx
            let holes := (te.expr.collectMVars {}).result.filter fun m =>
              (mctx0.findDecl? m).any (·.kind.isSyntheticOpaque)
            modifyMCtx fun mctx => holes.foldl (init := mctx) fun mctx m =>
              { mctx with eAssignment := mctx.eAssignment.erase m, dAssignment := mctx.dAssignment.erase m }
            let written ← writtenSet ((if isOriginalStx te.stx then #[te.expr] else #[]) ++ writtenTerms r children)
            let ana ← anatomyOf te.expr [] none (rawArgs? := some te.expr.consumeMData.getAppArgs)
              (written := written)
            -- as for tactic steps: the context fvars the term reads (the anatomy keeps `by`
            -- blocks and `?_` as holes, so what they read is left out), and those of them
            -- whose name the step's own syntax writes
            let idents := ownIdents te.stx
            let mut dir : Array String := #[]
            let mut nm : Array String := #[]
            for ld in te.lctx do
              let f := toString ld.fvarId.name
              unless ana.1.usedFVars.contains f && !ld.isImplementationDetail do continue
              dir := dir.push f
              let un := ld.userName
              if !un.hasMacroScopes && idents.any (fun i => un.isPrefixOf i) then nm := nm.push f
            return (et, ty, hd, hs, hc, ana, ip, dir, nm)
        registerConsts ci hc.toList
        registerConsts ci ana.2.1
        registerConsts ci ana.2.2.toList
        let anaId ← registerAnatomy ana.1 ana.2.2
        let ov ← registerHyps hs
        termKindsRef.modify (·.insert (toString k) k)
        modify fun s => { s with seenTerm := s.seenTerm.insert key, terms := s.terms.push {
          id, parentId := d.parent, parentTacticId := d.parentTactic
          range := r, original := isOriginalStx te.stx
          kind := toString k, elaborator := toString te.elaborator
          expectedType := et, type := ty, headConst := hd, ctx := hs.map (·.1)
          ctxOverrides? := if ov.isEmpty then none else some ov, anatomy := anaId, isProof := ip
          directFVars := dir, namedFVars := nm } }
        -- `calc` in term mode: its steps, and what the block proves and was expected to prove
        if k == `Lean.calc then
          let steps := calcStepsOf fm te.stx
          let pj ← ci.runMetaM te.lctx do
            let san ← sanitized te.lctx
            withLCtx san (← localInstancesOf san) do
              let pr ← try some <$> relationJson san (← inferType (← instantiateMVars te.expr)) catch _ => pure none
              let ex ← match te.expectedType? with
                | some et => try some <$> relationJson san et catch _ => pure none
                | none => pure none
              return (pr, ex)
          if let (some (p, pc), ex) := pj then
            registerConsts ci (pc ++ (ex.map (·.2) |>.getD #[])).toList
            modify fun s => { s with calcProves := s.calcProves.insert id (p, ex.map (·.1)) }
          modify fun s => { s with calcs := s.calcs.push (true, id, steps)
                                   calcWant := steps.foldl (init := s.calcWant) fun w (_, pr?, _) =>
                                     match pr? with | some pr => w.insert (pr.sb, pr.eb) | none => w }
        let isMatch := k == ``Parser.Term.match
        let parts := if isMatch then some (matchPartsOf fm te.stx) else none
        let pats := match parts with
          | some (_, alts) => alts.foldl (init := #[]) fun acc (ps, _) => acc ++ ps.map fun p => (p.sb, p.eb)
          | none => #[]
        let d' := { d with parent := some id, wantTopTerm := structuralTermKinds.contains k
                           origParent := if isOriginalStx te.stx then some id else d.origParent
                           patterns := d.patterns ++ pats
                           matchRange := if isMatch then rr else d.matchRange }
        for c in children do walk ci d' c
        -- `match` (and what expands to one: `let ⟨a, h⟩ := e`, `have ⟨a, h⟩ := e`,
        -- `fun ⟨a, h⟩ ↦ …`): what is taken apart, and what each alternative introduces
        if let some (discrs, alts) := parts then
          let st ← get
          let stepAt (r? : Option Range) : Option Nat := r?.bind fun x =>
            (st.terms.find? fun t => t.parentId == some id &&
              t.range.any fun y => y.sb == x.sb && y.eb == x.eb).map (·.id)
          let dj := discrs.map fun r? => objOpt [("range", r?.map toJson), ("termStep", (stepAt r?).map toJson)]
          let aj := alts.map fun (ps, rh?) =>
            let intro := (st.patBinders.filter fun (x : Nat × String) =>
                ps.any fun p => p.sb ≤ x.1 && x.1 < p.eb).map (fun (x : Nat × String) => x.2)
            let intro := intro.foldl (init := (#[] : Array String))
              fun (acc : Array String) (f : String) => if acc.contains f then acc else acc.push f
            -- only for a `match` the source writes (not one in code Lean generated: a
            -- notation's unexpander, a `deriving` handler)
            let origPats : Array (Nat × Nat) := te.stx[5][0].getArgs.foldl (init := #[]) fun acc (a : Syntax) =>
              a[1].getSepArgs.foldl (init := acc) fun acc (grp : Syntax) => grp.getSepArgs.foldl (init := acc) fun acc (p : Syntax) =>
                if isOriginalStx p then match stxRange? fm p with
                  | some r => acc.push (r.sb, r.eb) | none => acc
                else acc
            let printed := ps.map fun (p : Range) =>
              if origPats.contains (p.sb, p.eb) then (st.patPrinted[(p.sb, p.eb)]?).getD Json.null else Json.null
            objOpt [("patterns", some (toJson ps)), ("introduced", some (toJson intro)),
                    ("printedPatterns", if printed.all (· == Json.null) then none else some (toJson printed)),
                    ("rhsRange", rh?.map toJson), ("rhsTermStep", (stepAt rh?).map toJson)]
          let j := Json.mkObj [("discriminants", toJson dj), ("alternatives", toJson aj)]
          modify fun s => { s with terms := s.terms.map fun t =>
            if t.id == id then { t with destructure? := some j } else t }
      else
        for c in children do walk ci d c
    | _ => for c in children do walk ci d c

/-! ## Shapes (see README, "Shapes") -/

/-- A hole of a shape: a number literal, a local in scope, or a name the step introduces. -/
structure Hole where
  s : Nat
  e : Nat
  k : String                     -- "number" | "local" | "new"
  fvar? : Option String := none
  deriving Inhabited

instance : ToJson Hole := ⟨fun h => objOpt [("s", some (toJson h.s)), ("e", some (toJson h.e)),
  ("k", some (toJson h.k)), ("fvar", h.fvar?.map toJson)]⟩

/-- Byte offsets (from the start) of the dots of a dotted identifier as written, outside `«»`. -/
def identDots (raw : String) : Array Nat := Id.run do
  let mut out := #[]
  let mut esc := false
  let mut off := 0
  for c in raw.toList do
    if c == '«' then esc := true
    else if c == '»' then esc := false
    else if c == '.' && !esc && off > 0 then out := out.push off
    off := off + c.utf8Size
  return out

/-- The serialised tree of `stx` with holes, and the holes in order. Atoms and node kinds
stay verbatim; an identifier is a hole when the elaborator read it as a local (`local`) or
as a binder it made (`new`), the full name of a constant when it read a constant, and its
text otherwise; a dotted identifier whose first part is a local (`h.symm`) is a hole for
that part followed by the rest as written. Number and decimal literals are holes. -/
partial def shapeSer (res : Std.HashMap (Nat × Nat) (String × String)) (stx : Syntax) :
    StateM (String × Array Hole) Unit := do
  let emit (x : String) : StateM (String × Array Hole) Unit :=
    modify fun (s, hs) => (s ++ x ++ " ", hs)
  let hole (s e : Nat) (k : String) (f? : Option String) : StateM (String × Array Hole) Unit :=
    modify fun (str, hs) => (str ++ "□" ++ k ++ " ", hs.push { s, e, k, fvar? := f? })
  match stx with
  | .missing => emit "?"
  | .atom _ v => emit ("'" ++ v)
  | .ident _ raw _ _ =>
    let txt := raw.toString
    match stx.getPos? (canonicalOnly := true), stx.getTailPos? (canonicalOnly := true) with
    | some p, some q =>
      let (s, e) := (p.byteIdx, q.byteIdx)
      match res[(s, e)]? with
      | some ("const", c) => emit ("c:" ++ c)
      | some (k, f) => hole s e k (some f)
      | none =>
        -- a prefix read by the elaborator (`h.symm`: `h` is a local, `symm` a field)
        let pre := (identDots txt).reverse.findSome? fun d => (res[(s, s + d)]?).map (d, ·)
        match pre with
        | some (d, ("const", c)) => emit ("c:" ++ c ++ String.Pos.Raw.extract txt ⟨d⟩ txt.rawEndPos)
        | some (d, (k, f)) =>
          hole s (s + d) k (some f)
          emit (String.Pos.Raw.extract txt ⟨d⟩ txt.rawEndPos)
        | none => emit ("i:" ++ txt)
    | _, _ => emit ("i:" ++ txt)
  | .node _ kind args =>
    if kind == numLitKind || kind == scientificLitKind then
      match stx.getPos? (canonicalOnly := true), stx.getTailPos? (canonicalOnly := true) with
      | some p, some q => hole p.byteIdx q.byteIdx "number" none
      | _, _ => emit "□number"
    else
      emit ("(" ++ toString kind)
      for a in args do shapeSer res a
      emit ")"

def shapeKey (str : String) : String :=
  let h := (hash str).toNat
  let hex := String.ofList (Nat.toDigits 16 h)
  ("".pushn '0' (16 - hex.length) ++ hex).take 12 |>.toString

def shapeOf (res : Std.HashMap (Nat × Nat) (String × String)) (stx : Syntax) :
    String × Array Hole :=
  let ((), (s, hs)) := (shapeSer res stx).run ("", #[])
  (shapeKey s, hs)

/-- Sibling alternatives inside a step's own syntax (nested tactic blocks left out):
`| succ n ih => …` of `induction`/`cases`, `| p => …` of `match`, `p | q` of `rcases`
patterns. Each with its group. -/
partial def altNodes (stx : Syntax) : Array (String × Syntax) :=
  go stx #[]
where
  go (stx : Syntax) (acc : Array (String × Syntax)) : Array (String × Syntax) :=
    let k := stx.getKind
    if k == ``Lean.Parser.Tactic.tacticSeq then acc
    else if k == ``Lean.Parser.Tactic.inductionAlt then acc.push ("inductionAlt", stx)
    else if k == ``Lean.Parser.Term.matchAlt then acc.push ("matchAlt", stx)
    else if k == ``Lean.Parser.Tactic.rcasesPatMed && stx[0].getSepArgs.size > 1 then
      stx[0].getSepArgs.foldl (init := acc) fun acc p => go p (acc.push ("rcasesAlt", p))
    else stx.getArgs.foldl (init := acc) fun acc c => go c acc

/-- `shape` for sequence items, `alternatives` for steps with sibling alternatives, and the
file's holes, sorted by position. -/
def shapesOf (fm : FileMap) (res : Std.HashMap (Nat × Nat) (String × String))
    (stxs : Std.HashMap Nat Syntax) (steps : Array TacticStep) : Array TacticStep × Array Hole := Id.run do
  let mut all : Std.HashMap (Nat × Nat) Hole := {}
  let mut out := steps
  -- alternatives belong to the innermost step whose syntax has them (a sequence or `<;>`
  -- around an `rcases` has them too): steps are in pre-order, so go from the last
  let mut altSeen : Std.HashSet Nat := {}
  for i' in [:steps.size] do
    let i := steps.size - 1 - i'
    let t := steps[i]!
    let some stx := stxs[t.id]? | continue
    let mut t := t
    if t.isSeqItem then
      let (k, hs) := shapeOf res stx
      t := { t with shape? := some k }
      for h in hs do all := all.insert (h.s, h.e) h
    let alts := altNodes stx
    let starts := alts.filterMap fun (_, a) => a.getPos?.map (·.byteIdx)
    if alts.size > 1 && !starts.any altSeen.contains then
      for b in starts do altSeen := altSeen.insert b
      let mut js := #[]
      for (g, a) in alts do
        let (k, hs) := shapeOf res a
        for h in hs do all := all.insert (h.s, h.e) h
        js := js.push (objOpt [("group", some (toJson g)), ("range", (stxRange? fm a).map toJson),
                               ("shape", some (toJson k))])
      t := { t with alternatives? := some js }
    out := out.set! i t
  let holes := all.fold (init := #[]) fun acc _ h => acc.push h
  return (out, holes.qsort fun a b => a.s < b.s || (a.s == b.s && a.e < b.e))

/-- Reader-level flags: `isSeqItem` = original node whose parent tactic node is a tactic
sequence; `isContainer` = has a sequence item among its descendants. Nothing is deleted. -/
def markReaderLevel (steps : Array TacticStep) : Array TacticStep := Id.run do
  let seqKinds := ["Lean.Parser.Tactic.tacticSeq1Indented", "Lean.Parser.Tactic.tacticSeqBracketed"]
  let mut idx : Std.HashMap Nat Nat := {}
  for i in [:steps.size] do idx := idx.insert steps[i]!.id i
  let mut steps := steps
  for i in [:steps.size] do
    let s := steps[i]!
    let item := s.original && match s.parentTacticId.bind idx.get? with
      | some j => seqKinds.contains steps[j]!.kind
      | none => false
    if item then
      steps := steps.set! i { s with isSeqItem := true }
      let mut p := s.parentTacticId
      while p.isSome do
        let some j := p.bind idx.get? | break
        steps := steps.set! j { steps[j]! with isContainer := true }
        p := steps[j]!.parentTacticId
  return steps

/-! ## Declarations -/

structure Decl where
  name : String
  kind : String
  range : Option Range
  type : String
  valueConstants : Array String
  typeConstants : Array String
  doc? : Option String := none
  skeleton? : Option Json := none     -- logical skeleton of `type`, read off its print
  typeTerms? : Option (Array TermSpan) := none   -- what each printed piece of `type` is
  tower? : Option Json := none        -- `--tower`
  namedConstants : Array String := #[]   -- constants its text names (statement and body)
  sorry? : Option Bool := none           -- true: the proof uses `sorry` (an exercise left open)
  isProof : Bool := false                -- its type is a proposition: its value is a proof
  info? : Option Json := none            -- Lean that is not a proof (README)
  generatedBy? : Option String := none   -- made by Lean for this declaration, not written
  universes? : Option Json := none       -- its universe parameters, written or made up (README)
  deriving ToJson

/-! ## What a declaration stands on (`--tower`) -/

/-- Library area of a module: its first two name components (`Mathlib.Topology`), with Lean's
own `Init`, `Std` and `Lean` modules grouped as `Lean core`. -/
def areaOf (env : Environment) (n : Name) : String :=
  match env.getModuleIdxFor? n with
  | none => "this file"
  | some i =>
    match env.header.moduleNames[i.toNat]!.components.map toString with
    | "Init" :: _ | "Std" :: _ | "Lean" :: _ => "Lean core"
    | a :: b :: _ => a ++ "." ++ b
    | [a] => a
    | [] => "?"

/-- Where `--tower` looks constants up. A `module` file imports only the exported view of its
imports, in which theorems have no proofs; so the imports are loaded a second time in full
(`private` level, as for a non-module file), and the file's own declarations come from the
elaborated environment. -/
structure TowerEnv where
  full : Environment
  file : Environment

def TowerEnv.find? (te : TowerEnv) (n : Name) : Option (ConstantInfo × String) :=
  if (te.file.getModuleIdxFor? n).isNone then
    match te.file.find? n with
    | some ci => some (ci, "this file")
    | none => (te.full.find? n).map (·, areaOf te.full n)
  else (te.full.find? n).map (·, areaOf te.full n)

structure TowerCache where
  deps : Std.HashMap (Name × Bool) (Array Name) := {}
  depth : Std.HashMap (Name × Bool) Nat := {}
  deriving Inhabited

initialize towerCache : IO.Ref TowerCache ← IO.mkRef {}

abbrev TowerM := StateT TowerCache IO

/-- Constants a constant refers to: its type, and its value unless it is a theorem and
`proofs` is false (the statement-only tower still follows definitions' values). -/
partial def towerDeps (env : TowerEnv) (n : Name) (proofs : Bool) (visiting : List Name := []) :
    TowerM (Array Name) := do
  if let some ds := (← get).deps[(n, proofs)]? then return ds
  let raw : Array Name := match env.find? n with
    | none => #[]
    | some (ci, _) =>
      let v := match ci with
        | .thmInfo _ => if proofs then ((ci.value? (allowOpaque := true)).map (Expr.getUsedConstants ·) |>.getD #[]) else #[]
        | _ => ((ci.value? (allowOpaque := true)).map (Expr.getUsedConstants ·) |>.getD #[])
      ci.type.getUsedConstants ++ v
  -- an auxiliary constant (`_simp_1`, `_proof_1`, `match_1`, …) is not counted: what it stands
  -- on is, as if its type and value were inlined
  let mut seen : Std.HashSet Name := {}
  let mut ds : Array Name := #[]
  for x in raw do
    if isAuxConst x then
      if x == n || visiting.contains x then continue
      for y in ← towerDeps env x proofs (n :: visiting) do
        unless seen.contains y do seen := seen.insert y; ds := ds.push y
    else unless seen.contains x do seen := seen.insert x; ds := ds.push x
  modify fun c => { c with deps := c.deps.insert (n, proofs) ds }
  return ds

/-- Everything reachable from `root` (itself included, as in `tools/Tower.lean`): counts by
kind, the axioms reached, the longest dependency chain (`layers`, counted in constants) and the
counts by library area. Dependencies and depths are cached across declarations. -/
def towerOfM (env : TowerEnv) (root : Name) (proofs : Bool) :
    TowerM (Json × Array (Name × String)) := do
  let mut seen : Std.HashSet Name := {}
  let mut stack : Array (Name × Bool) := #[(root, false)]
  let mut nThm := 0; let mut nDef := 0; let mut nOther := 0
  let mut axioms : Array Name := #[]
  let mut areas : Std.HashMap String Nat := {}
  let mut areaOfN : Array (Name × String) := #[]
  while !stack.isEmpty do
    let (n, expanded) := stack.back!
    stack := stack.pop
    let some (ci, a) := env.find? n | continue
    if expanded then
      if !(← get).depth.contains (n, proofs) then
        let mut d := 0
        for x in ← towerDeps env n proofs do
          d := max d ((← get).depth.getD (x, proofs) 0)
        modify fun c => { c with depth := c.depth.insert (n, proofs) (d + 1) }
    else if seen.contains n then pure ()
    else
      seen := seen.insert n
      match ci with
      | .thmInfo _ => nThm := nThm + 1
      | .defnInfo _ => nDef := nDef + 1
      | .axiomInfo _ => axioms := axioms.push n
      | _ => nOther := nOther + 1
      areas := areas.insert a (areas.getD a 0 + 1)
      areaOfN := areaOfN.push (n, a)
      stack := stack.push (n, true)
      for x in ← towerDeps env n proofs do
        if !seen.contains x then stack := stack.push (x, false)
  let sorted := areas.toArray.qsort fun a b => a.2 > b.2 || (a.2 == b.2 && a.1 < b.1)
  -- profile: row i counts the constants at layer i (layer = depth - 1: the number of constants
  -- in the longest dependency chain strictly below), one column per area, in `sorted` order
  let layers := (← get).depth.getD (root, proofs) 0
  let col : Std.HashMap String Nat := sorted.foldl (init := {}) fun m (a, _) => m.insert a m.size
  let mut rows : Array (Array Nat) := Array.replicate layers (Array.replicate sorted.size 0)
  for (n, a) in areaOfN do
    let l := (← get).depth.getD (n, proofs) 1 - 1
    let c := col.getD a 0
    if h : l < rows.size then
      rows := rows.set l (rows[l].modify c (· + 1))
  let profile := Json.mkObj [("areas", toJson (sorted.map (·.1))), ("rows", toJson rows)]
  return (Json.mkObj [("total", toJson seen.size), ("theorems", toJson nThm),
    ("definitions", toJson nDef), ("other", toJson nOther),
    ("axioms", toJson ((axioms.map toString).qsort (· < ·))),
    ("layers", toJson ((← get).depth.getD (root, proofs) 0)),
    ("areas", toJson (sorted.map fun (a, n) => toJson #[toJson a, toJson n])),
    ("profile", profile)], areaOfN)

/-- Both towers of `root`. `statement.inAll.rows` places the statement's constants (the
closure without proofs) at their layers in the full tower (depth computed with proofs), in the
full tower's area columns: so it nests cell by cell inside `all.profile.rows`. (The statement
tower's own `profile` keys depth without proofs, where a theorem met on the way sits lower.)
The statement closure is a subset of the full one, so every depth is in the cache. -/
def towersOf (env : TowerEnv) (root : Name) : IO Json := do
  let c ← towerCache.modifyGet fun c => (c, {})
  let ((all, _), c) ← (towerOfM env root true).run c
  let ((stmt, stmtNs), c) ← (towerOfM env root false).run c
  towerCache.set c
  let areas : Array String :=
    ((all.getObjValD "profile").getObjValAs? (Array String) "areas").toOption.getD #[]
  let layers := c.depth.getD (root, true) 0
  let col : Std.HashMap String Nat := areas.foldl (init := {}) fun m a => m.insert a m.size
  let mut rows : Array (Array Nat) := Array.replicate layers (Array.replicate areas.size 0)
  for (n, a) in stmtNs do
    let l := c.depth.getD (n, true) 1 - 1
    if h : l < rows.size then
      rows := rows.set l (rows[l].modify (col.getD a 0) (· + 1))
  let stmt := stmt.setObjVal! "inAll" (Json.mkObj [("rows", toJson rows)])
  return Json.mkObj [("all", all), ("statement", stmt)]

/-! ## Lean's documentation of the tactics a file uses -/

/-- One entry per syntax kind in `tacticSteps[].kind`, from Lean's own records
(`Lean.Parser.Tactic.Doc`, `Lean.Elab.Tactic.Doc`):
- `tactic`: the kind is in the `tactic` syntax category (`isTactic`); false for the structural
  nodes of a tactic block (`null`, `«;»`, `tacticSeq1Indented`, …), which then carry nothing else;
- `altOf`: the kind is declared (`tactic_alt`) as another form of that tactic;
- `doc`: `findDocString?`, as the editor's hover shows it: the canonical tactic's docstring (for an
  alternative form, the one of `altOf`), followed by its `tactic_extension` texts and recommended
  spellings, manual links resolved; absent when Lean has none. `docOf` names the kind it belongs
  to (the kind itself, or `altOf`);
- `name`: the user-facing name Lean's tactic documentation shows (`allTacticDocs`): a custom
  name registered for the kind (`nameSource` "custom"), else the first token of its syntax, as
  `firstTacticTokens` reads it from the parser tables (`nameSource` "firstToken"); absent when
  Lean finds neither;
- `tags`: the tactic tags applied to the canonical kind (`register_tactic_tag`, `@[tactic_tag]`). -/
def tacticTable (ci : ContextInfo) (full? : Option Environment) (kinds : Array String) : IO Json := do
  let m ← tacticKindsRef.get
  ci.runMetaM {} do
    let env ← getEnv
    let firsts ← Lean.Elab.Tactic.Doc.firstTacticTokens
    let allTags := Lean.Parser.Tactic.Doc.tacticTagExt.toEnvExtension.getState env |>.importedEntries
      |>.push ((Lean.Parser.Tactic.Doc.tacticTagExt.exportEntriesFn env
                 (Lean.Parser.Tactic.Doc.tacticTagExt.getState env)).exported)
    let mut tagsOf : NameMap (Array Name) := {}
    for arr in allTags do
      for (tac, tag) in arr do
        let ts := tagsOf.getD tac #[]
        unless ts.contains tag do tagsOf := tagsOf.insert tac (ts.push tag)
    let entry (n : Name) : MetaM Json := do
      if !Lean.Parser.Tactic.Doc.isTactic env n then return Json.mkObj [("tactic", false)]
      let alt := Lean.Parser.Tactic.Doc.alternativeOfTactic env n
      let canon := alt.getD n
      let doc ← match ← findDocString? env n, full? with
        | none, some full => findDocString? full n
        | d, _ => pure d
      let custom ← Lean.Parser.Tactic.Doc.customTacticName n
      let (name?, src?) := match custom, firsts.find? n with
        | some c, _ => (some c, some "custom")
        | none, some t => (some t, some "firstToken")
        | none, none => (none, none)
      let tags := (tagsOf.getD canon #[]).map toString |>.qsort (· < ·)
      return Json.mkObj <| [("tactic", toJson true)] ++
        (match name? with | some x => [("name", toJson x), ("nameSource", toJson src?)] | none => []) ++
        (match alt with | some a => [("altOf", toJson (toString a))] | none => []) ++
        (match doc with | some d => [("doc", toJson d), ("docOf", toJson (toString canon))] | none => []) ++
        (if tags.isEmpty then [] else [("tags", toJson tags)])
    let mut out : Array (String × Json) := #[]
    let mut keys : Std.HashSet String := {}
    let mut canons : Array Name := #[]
    for k in kinds do
      let some n := m[k]? | continue
      if keys.contains k then continue
      keys := keys.insert k
      out := out.push (k, ← entry n)
      if let some a := Lean.Parser.Tactic.Doc.alternativeOfTactic env n then canons := canons.push a
    -- the canonical form of an alternative is listed too, so that every `altOf` resolves
    for a in canons do
      unless keys.contains (toString a) do
        keys := keys.insert (toString a)
        out := out.push (toString a, ← entry a)
    return Json.mkObj (out.qsort (·.1 < ·.1)).toList

/-- Documentation of the term syntax the term steps are written in, one entry per kind: the
docstring Lean has for the syntax kind (`findDocString?`, which also reads builtin docstrings),
and as `name` the kind's first token in the `term` category's parser tables (as Lean's
`firstTacticTokens` does for tactics). A kind with no docstring has an entry without `doc`. -/
def syntaxDocTable (ci : ContextInfo) (full? : Option Environment) (kinds : Array String) : IO Json := do
  let m ← termKindsRef.get
  ci.runMetaM {} do
    let env ← getEnv
    let firsts : NameMap String := match (Lean.Parser.parserExtension.getState env).categories.find? `term with
      | some cat => Id.run do
        -- as `firstTacticTokens.addFirstTokens` (Lean/Elab/Tactic/Doc.lean), for `term`
        let mut firsts : NameMap String := {}
        for table in [cat.tables.leadingTable, cat.tables.trailingTable] do
          for (tok, ps) in table do
            if tok == `«$» then continue
            for (p, _) in ps do
              for (k, ()) in p.info.collectKinds {} do
                if cat.kinds.contains k then
                  let t := tok.toString (escape := false)
                  firsts := firsts.alter k (·.getD t)
        return firsts
      | none => {}
    let mut out : Array (String × Json) := #[]
    let mut keys : Std.HashSet String := {}
    for k in kinds do
      let some n := m[k]? | continue
      if keys.contains k then continue
      keys := keys.insert k
      let doc ← match ← findDocString? env n, full? with
        | none, some full => findDocString? full n
        | d, _ => pure d
      out := out.push (k, Json.mkObj <|
        (match firsts.find? n with
          | some t => [("name", toJson t), ("nameSource", toJson "firstToken")] | none => []) ++
        (match doc with | some d => [("doc", toJson d), ("docOf", toJson (toString n))] | none => []))
    return Json.mkObj (out.qsort (·.1 < ·.1)).toList

/-! ## Comments -/

structure Comment where
  range : Range
  kind : String                 -- line (`--`), block (`/- -/`), doc (`/-- -/`), moduleDoc (`/-! -/`)
  text : String                 -- without the delimiters
  deriving ToJson

/-- Comments inside a stretch of whitespace trivia (bytes `[a, b)` of the source). Trivia holds
only whitespace and comments, so a double dash runs to the end of the line and slash-dash
opens a (nested) block comment; doc comments are tokens, never trivia. -/
def lexTrivia (bs : ByteArray) (a b : Nat) : Array (Nat × Nat × String) := Id.run do
  let mut out := #[]
  let mut i := a
  let dash : UInt8 := 45; let slash : UInt8 := 47; let nl : UInt8 := 10
  while i < b do
    if bs[i]! == dash && i + 1 < b && bs[i+1]! == dash then
      let mut j := i + 2
      while j < b && bs[j]! != nl do j := j + 1
      out := out.push (i, j, "line"); i := j
    else if bs[i]! == slash && i + 1 < b && bs[i+1]! == dash then
      let mut j := i + 2
      let mut depth := 1
      while j < b && depth > 0 do
        if bs[j]! == slash && j + 1 < b && bs[j+1]! == dash then depth := depth + 1; j := j + 2
        else if bs[j]! == dash && j + 1 < b && bs[j+1]! == slash then depth := depth - 1; j := j + 2
        else j := j + 1
      out := out.push (i, j, "block"); i := j
    else i := i + 1
  return out

/-- Every comment of the file, from the syntax: whitespace trivia of original tokens, and the
`docComment` / `moduleDoc` nodes. Sorted by position. -/
partial def commentsOf (input : String) (fm : FileMap) (stxs : Array Syntax) : Array Comment := Id.run do
  let bs := input.toUTF8
  let mut trivia : Std.HashSet (Nat × Nat) := {}
  let mut docs : Array (Nat × Nat × String) := #[]
  let mut todo := stxs.toList
  while !todo.isEmpty do
    let stx := todo.head!
    todo := todo.tail!
    match stx with
    | .node _ k args =>
      let last := k.components.getLast?.map toString
      if last == some "docComment" || last == some "moduleDoc" then
        if let (some sp, some ep) := (stx.getPos?, stx.getTailPos?) then
          docs := docs.push (sp.byteIdx, ep.byteIdx, if last == some "docComment" then "doc" else "moduleDoc")
      todo := args.toList ++ todo
    | .atom (.original l _ t _) _ | .ident (.original l _ t _) .. =>
      trivia := trivia.insert (l.startPos.byteIdx, l.stopPos.byteIdx)
      trivia := trivia.insert (t.startPos.byteIdx, t.stopPos.byteIdx)
    | _ => pure ()
  let mut out : Array (Nat × Nat × String) := docs
  for (a, b) in trivia do
    out := out ++ lexTrivia bs a b
  let sorted := out.qsort fun x y => x.1 < y.1
  let text (a b : Nat) : String := String.fromUTF8! (bs.extract a b)
  return sorted.map fun (a, b, k) =>
    let body := match k with
      | "line" => text (a + 2) b
      | "block" => text (a + 2) (b - 2)
      | _ => text (a + 3) (b - 2)
    { range := mkRange fm ⟨a⟩ ⟨b⟩, kind := k, text := body }

def declKind (env : Environment) (c : ConstantInfo) : String :=
  if isStructure env c.name then "structure"
  else if isClass env c.name then "class"
  else if Meta.isInstanceCore env c.name then "instance"
  else match c with
    | .thmInfo _ => "theorem" | .defnInfo _ => "def" | .axiomInfo _ => "axiom"
    | .opaqueInfo _ => "opaque" | .quotInfo _ => "quot" | .inductInfo _ => "inductive"
    | .ctorInfo _ => "constructor" | .recInfo _ => "recursor"

/-! ## Lean that is not a proof (see README, "Declarations that are not proofs") -/

/-- A formula printed in the current context: text, terms, and whether it is a proof. -/
def printedHere (e : Expr) : MetaM Json := do
  let lctx ← getLCtx
  let li ← localInstancesOf lctx
  withLCtx lctx li do return (← printedJson {} e).1

/-- An inductive type: its constructors in order, each with its arguments (after the type's
parameters) and itself applied to them as printed; structure / class flags. -/
def inductiveInfo (v : InductiveVal) : MetaM Json := do
  let env ← getEnv
  let ctors ← v.ctors.toArray.mapM fun cn => do
    let some (.ctorInfo cv) := env.find? cn | return Json.mkObj [("name", toJson (toString cn))]
    forallTelescope cv.type fun xs _ => do
      let params := xs.extract 0 v.numParams
      let args := xs.extract v.numParams xs.size
      let mut aj := #[]
      for x in args do
        let d ← x.fvarId!.getDecl
        let t ← instantiateMVars d.type
        -- recursive: an argument whose type ends in one of the block's types
        let isRec ← forallTelescopeReducing t fun _ r => pure (v.all.any fun n => r.getAppFn.isConstOf n)
        aj := aj.push (objOpt [
          ("name", if d.userName.hasMacroScopes then none else some (toJson (toString d.userName))),
          ("type", some (← printedHere t)), ("binder", some (toJson (binderStr d.binderInfo))),
          ("recursive", some (toJson isRec)), ("inaccessible", some (toJson (madeUpName d.userName)))])
      -- the form: the constructor applied, without field notation (`Tree.node left value right`,
      -- not `left.node value right`); `plain`: the same with all notation off, as text (`a :: as`
      -- is `List.cons a as`, `{ x := x, y := y }` is `Point.mk x y`)
      let app := mkAppN (mkConst cn (cv.levelParams.map mkLevelParam)) (params ++ args)
      let applied ← withOptions (pp.fieldNotation.set · false) (printedHere app)
      let plain ← withOptions (fun o => ((pp.notation.set o false).setBool `pp.fieldNotation false).setBool
          `pp.structureInstances false) do
        let lctx ← getLCtx
        withLCtx lctx (← localInstancesOf lctx) (ppCached app)
      let applied := applied.setObjVal! "plain" (toJson plain)
      return Json.mkObj [("name", toJson (toString cn)), ("args", toJson aj), ("applied", applied)]
  return Json.mkObj [("constructors", toJson ctors), ("numParams", toJson v.numParams),
    ("numIndices", toJson v.numIndices), ("recursive", toJson v.isRec),
    ("mutual", toJson (v.all.map toString)),
    ("isStructure", toJson (isStructure env v.name)), ("isClass", toJson (isClass env v.name)),
    -- the family lives in `Prop` (its type ends in `Prop`; a universe-polymorphic `Sort u` does not)
    ("inProp", toJson (← forallTelescopeReducing v.type fun _ r => return (← whnfD r).isProp))]

/-- A structure or class: its fields (name, type, law or data, default, the parent it comes
from) and its parents. -/
def structureInfo (n : Name) : MetaM (Option Json) := do
  let env ← getEnv
  let some si := getStructureInfo? env n | return none
  let some (.inductInfo v) := env.find? n | return none
  let some cn := v.ctors.head? | return none
  let some (.ctorInfo cv) := env.find? cn | return none
  let parents := getStructureParentInfo env n
  -- the flat constructor's arguments are the fields, in order (with parents' fields inlined)
  let fieldNames := getStructureFieldsFlattened env n (includeSubobjectFields := false)
  forallTelescope cv.type fun xs _ => do
    let params := xs.extract 0 v.numParams
    let mut fs := #[]
    for f in fieldNames do
      -- the field's type: the projection's type at the parameters and a variable `self`
      let some proj := getProjFnForField? env n f <|> (findField? env n f).bind (fun s => getProjFnForField? env s f)
        | fs := fs.push (Json.mkObj [("name", toJson (toString f))]); continue
      let pt ← instantiateForall (← inferType (mkAppN (mkConst proj (cv.levelParams.map mkLevelParam)) params)) #[]
      let fj ← forallBoundedTelescope pt (some 1) fun self t => do
        let law ← try isProp t catch _ => pure false
        let src := findField? env n f
        -- an inherited default: the parent's, when the parent has no parameters to supply
        let dfn := (getDefaultFnForField? env n f) <|> (src.bind fun s =>
          match env.find? s with
          | some (.inductInfo sv) => if sv.numParams == 0 then getDefaultFnForField? env s f else none
          | _ => none)
        let dflt ← match dfn with
          | some dn => do
            let some dc := env.find? dn | pure none
            -- the default function's body at the parameters (`Point.y._default` is `0`)
            let dv := dc.value?.map fun v =>
              let b := (v.beta params).headBeta
              -- Lean stores a default as `id v`
              if b.isAppOfArity ``id 2 then b.appArg! else b
            pure (← dv.mapM printedHere)
          | none => pure none
        let _ := self
        return objOpt [("name", some (toJson (toString f))), ("type", some (← printedHere t)),
          ("law", some (toJson law)), ("default", dflt),
          ("from", src.bind fun s => if s == n then none else some (toJson (toString s)))]
      fs := fs.push fj
    let _ := si
    return some (Json.mkObj [("fields", toJson fs),
      ("parents", toJson (parents.map fun p => Json.mkObj [("structure", toJson (toString p.structName)),
        ("projection", toJson (toString p.projFn)), ("subobject", toJson p.subobject)]))])

/-- An instance: its class, the class applied as printed (what it is for), and the field
values when its value is the class's constructor applied (each printed, with whether it is a
proof). How it is given (fields, term, tactic, deriving) is read from the syntax. -/
def instanceInfo (c : ConstantInfo) : MetaM (Option Json) := do
  let env ← getEnv
  forallTelescope c.type fun xs t => do
    let some cls := t.getAppFn.constName? | return none
    let target ← printedHere t
    let mut fields : Option Json := none
    if let some val := c.value? (allowOpaque := true) then
      let body ← instantiateMVars (val.beta xs)
      let body := body.headBeta
      if let some (.ctorInfo cv) := (body.getAppFn.constName?.bind env.find?) then
        if let some si := getStructureInfo? env cv.induct then
          let args := body.getAppArgs.extract cv.numParams body.getAppNumArgs
          let mut fj := #[]
          for i in [:args.size] do
            let nm := si.fieldNames[i]?.map toString |>.getD s!"#{i}"
            let a := args[i]!
            -- a value that is a whole instance of a parent class is a field too (`toX`)
            fj := fj.push (Json.mkObj [("name", toJson nm), ("value", ← printedHere a)])
          fields := some (toJson fj)
    let _ := xs
    return some (objOpt [("class", some (toJson (toString cls))), ("for", some target), ("fields", fields)])

/-- The recursion of a definition: structural, well-founded, or none; the other declarations
of its recursive block. -/
def recursionInfo (n : Name) : MetaM (Option Json) := do
  let env ← getEnv
  if let some i := Elab.Structural.eqnInfoExt.find? env n then
    return some (Json.mkObj [("kind", "structural"), ("block", toJson (i.declNames.map toString))])
  if let some i := Elab.WF.eqnInfoExt.find? env n then
    return some (Json.mkObj [("kind", "wellFounded"), ("block", toJson (i.declNames.map toString))])
  return none

/-- Nodes of the given kinds inside `[sb, eb)` of a command's syntax, outermost first. -/
partial def nodesIn (stx : Syntax) (kinds : List Name) (sb eb : Nat) : Array Syntax :=
  go stx #[]
where
  go (s : Syntax) (acc : Array Syntax) : Array Syntax :=
    let inside := match s.getPos? (canonicalOnly := true), s.getTailPos? (canonicalOnly := true) with
      | some p, some q => sb ≤ p.byteIdx && q.byteIdx ≤ eb
      | _, _ => false
    if inside && kinds.contains s.getKind then acc.push s
    else s.getArgs.foldl (init := acc) fun acc c => go c acc

/-- A `notation`, `infix`, `infixl`, `infixr`, `prefix` or `postfix` command: its literal symbols
in order as written (`" ≼ "`), and the constants its right-hand side names, resolved in the
command's scope (`ns`, `opens`), head first. `constants` is left out when the head is not a
constant (a notation variable, a `fun`, a literal) or does not resolve to exactly one. -/
partial def notationInfo (env : Environment) (opts : Options) (ns : Name) (opens : List OpenDecl) (stx : Syntax) :
    Option Json := Id.run do
  unless stx.getKind == ``Parser.Command.notation || stx.getKind == ``Parser.Command.mixfix do return none
  let items := if stx.getKind == ``Parser.Command.notation then stx[7].getArgs else #[stx[7]]
  let rhs := stx[9]
  let mut symbols : Array String := #[]
  let mut vars : Array Name := #[]
  for it in items do
    if let some str := it.isStrLit? then symbols := symbols.push str
    else if it.getKind == ``Parser.Command.identPrec then vars := vars.push it[0].getId
    else if let some a := (it.getHead?.bind fun h => match h with | .atom _ v => some v | _ => none) then
      symbols := symbols.push a
  let mixKind := if stx.getKind == ``Parser.Command.mixfix then some (toString stx[3].getKind) else none
  -- identifiers of the right-hand side in source order, the head first
  let rec idents (s : Syntax) : Array Syntax :=
    if s.isIdent then #[s] else s.getArgs.foldl (init := #[]) fun acc c => acc ++ idents c
  let head? : Option Syntax :=
    if rhs.isIdent then some rhs
    else if rhs.getKind == ``Parser.Term.app && rhs[0].isIdent then some rhs[0] else none
  let resolve (i : Syntax) : Option Name :=
    match (ResolveName.resolveGlobalName env opts ns opens i.getId).filter (·.2.isEmpty) with
    | [(n, _)] => some n
    | _ => none
  let mut out : List (String × Option Json) := [("symbols", some (toJson symbols)),
    ("kind", mixKind.map toJson)]
  if let some h := head? then
    if !vars.contains h.getId then
      if let some hn := resolve h then
        let mut cs := #[hn]
        for i in idents rhs do
          if vars.contains i.getId then continue
          if let some n := resolve i then
            unless cs.contains n do cs := cs.push n
        out := out ++ [("constants", some (toJson (cs.map toString)))]
  return some (Json.mkObj (out.filterMap fun (k, v) => v.map (k, ·)))

/-- What a declaration's syntax says: the ranges of `termination_by` / `decreasing_by`; for a
definition by cases, its alternatives in order (each pattern's range, the right side's range);
how an instance is given. -/
def declSyntaxInfo (fm : FileMap) (cmd : Syntax) (r : Range) : List (String × Option Json) :=
  let one (k : Name) : Option Json :=
    (nodesIn cmd [k] r.sb r.eb)[0]?.bind (stxRange? fm ·) |>.map toJson
  let eqns := (nodesIn cmd [``Lean.Parser.Command.declValEqns] r.sb r.eb)[0]?
  let alts : Option Json := eqns.map fun e =>
    toJson <| (nodesIn e [``Lean.Parser.Term.matchAlt] r.sb r.eb).map fun a =>
      -- matchAlt: "| " (term,*) |* " => " rhs
      let pats := a[1].getSepArgs.flatMap fun grp => grp.getSepArgs
      objOpt [("range", (stxRange? fm a).map toJson),
              ("patterns", some (toJson (pats.filterMap (stxRange? fm ·)))),
              ("rhs", (stxRange? fm a[3]).map toJson)]
  let given : Option Json :=
    if (nodesIn cmd [``Lean.Parser.Command.instance] r.sb r.eb).isEmpty then none
    else if !(nodesIn cmd [``Lean.Parser.Command.whereStructInst] r.sb r.eb).isEmpty then some "fields"
    else match (nodesIn cmd [``Lean.Parser.Command.declValSimple] r.sb r.eb)[0]? with
      | some v => some (if v[1].getKind == ``Lean.Parser.Term.byTactic then "tactic" else "term")
      | none => none
  [("terminationBy", one ``Lean.Parser.Termination.terminationBy),
   ("decreasingBy", one ``Lean.Parser.Termination.decreasingBy),
   ("equations", alts), ("instanceGiven", given),
   ("abbrev", if (nodesIn cmd [``Lean.Parser.Command.abbrev] r.sb r.eb).isEmpty then none else some (toJson true))]

/-! ## `example`s

An `example` adds nothing to the environment, so it is read from the info tree: the command's
own syntax gives its range; the elaborated body (the term node spanning the body syntax) gives
the statement (its expected type, closed over the example's own binders and the section
variables it mentions) and the proof term. Name: `example@LINE`, its first line. -/

/-- The term nodes whose syntax spans exactly `[sb, eb)`, binders included (a pattern variable
is a binder), outermost first: context, local context and term. -/
partial def termsAt (fm : FileMap) (sb eb : Nat) (ctx? : Option ContextInfo) :
    InfoTree → Array (ContextInfo × LocalContext × Expr)
  | .context pci t => termsAt fm sb eb (pci.mergeIntoOuter? ctx?) t
  | .hole _ => #[]
  | .node i cs => Id.run do
    let mut acc := #[]
    if let some ci := ctx? then
      if let .ofTermInfo te := i then
        if let some r := stxRange? fm te.stx then
          if r.sb == sb && r.eb == eb then acc := acc.push (ci, te.lctx, te.expr)
    for c in cs do acc := acc ++ termsAt fm sb eb ctx? c
    return acc

/-- Universe names written in the source: identifiers in level position (`Type u`, `Sort u`,
`.{u}`, a declaration's `foo.{u}`, `universe u`), with their byte offsets. -/
partial def levelIdents (stx : Syntax) : Array (Nat × Name) :=
  go false stx #[]
where
  go (lvl : Bool) (s : Syntax) (acc : Array (Nat × Name)) : Array (Nat × Name) :=
    if s.isIdent then
      if lvl then acc.push ((s.getPos?.map (·.byteIdx)).getD 0, s.getId.eraseMacroScopes) else acc
    else
      let k := s.getKind
      let lvl' := lvl || k == ``Parser.Term.type || k == ``Parser.Term.sort ||
        k == ``Parser.Term.explicitUniv || k == ``Parser.Command.universe
      if k == ``Parser.Command.declId then
        -- `foo.{u, v}`: the name, then the universe names
        s.getArgs.extract 1 s.getNumArgs |>.foldl (init := acc) fun a c => go true c a
      else s.getArgs.foldl (init := acc) fun a c => go lvl' c a

/-- The outermost node whose syntax spans exactly `[sb, eb)` and that elaborated it: a term
node (not a binder), or for a `by` body the tactic node. Returns the context, the local
context, the expected type and the value (to instantiate in the context's mctx). -/
partial def findBodyAt (fm : FileMap) (sb eb : Nat) (ctx? : Option ContextInfo) :
    InfoTree → Option (ContextInfo × LocalContext × Option Expr × Expr)
  | .context pci t => findBodyAt fm sb eb (pci.mergeIntoOuter? ctx?) t
  | .hole _ => none
  | .node i cs => Id.run do
    if let some ci := ctx? then
      match i with
      | .ofTermInfo te =>
        if !te.isBinder then
          if let some r := stxRange? fm te.stx then
            if r.sb == sb && r.eb == eb then return some (ci, te.lctx, te.expectedType?, te.expr)
      | .ofTacticInfo ti =>
        if let some r := stxRange? fm ti.stx then
          if r.sb == sb && r.eb == eb then
            if let some g := ti.goalsBefore.head? then
              if let some d := ti.mctxBefore.findDecl? g then
                return some ({ ci with mctx := ti.mctxAfter }, d.lctx, some d.type, mkMVar g)
      | _ => pure ()
    for c in cs do
      if let some x := findBodyAt fm sb eb ctx? c then return some x
    return none

/-- Fvars bound by binder nodes whose syntax lies in `[sb, eb)`. -/
partial def bindersIn (fm : FileMap) (sb eb : Nat) : InfoTree → Array FVarId
  | .context _ t => bindersIn fm sb eb t
  | .hole _ => #[]
  | .node i cs =>
    let own := match i with
      | .ofTermInfo te =>
        if te.isBinder then
          match te.expr, stxRange? fm te.stx with
          | .fvar f, some r => if sb ≤ r.sb && r.eb ≤ eb then #[f] else #[]
          | _, _ => #[]
        else #[]
      | _ => #[]
    cs.foldl (init := own) fun acc c => acc ++ bindersIn fm sb eb c

/-- The command contexts nested in a command's tree (a command another expands to, such as
the `theorem b` of `theorem A.b` inside `namespace A`), with their ranges. -/
partial def innerCmdCtxs (fm : FileMap) : InfoTree → Array (Range × CommandContextInfo)
  | .context (.commandCtx cci) t@(.node i _) =>
    (match stxRange? fm i.stx with | some r => #[(r, cci)] | none => #[]) ++ innerCmdCtxs fm t
  | .context _ t => innerCmdCtxs fm t
  | .node i cs => match i with
    | .ofTermInfo _ | .ofTacticInfo _ => #[]   -- inside an elaboration: no commands below
    | _ => cs.foldl (init := #[]) fun acc c => acc ++ innerCmdCtxs fm c
  | .hole _ => #[]

/-- Statement and proof of an `example` command, if the tree is one. -/
def exampleOf (fm : FileMap) (t : InfoTree) :
    IO (Option (Range × String × Array TermSpan × Option Json × Array Name × Array Name × Bool × Bool)) := do
  let .context (.commandCtx _) (.node cmd _) := t | return none
  let stx := cmd.stx
  unless stx.getKind == ``Parser.Command.declaration && stx[1].getKind == ``Parser.Command.example do
    return none
  let some r := stxRange? fm stx | return none
  let sig := stx[1][1]; let val := stx[1][2]
  let body := if val.getKind == ``Parser.Command.declValSimple then val[1] else val
  let some br := stxRange? fm body | return none
  let some (ci, lctx, ety?, v) := findBodyAt fm br.sb br.eb none t | return none
  let some sr := stxRange? fm sig | return none
  let own := bindersIn fm sr.sb sr.eb t
  let res ← ci.runMetaM lctx do
   withLCtx lctx (← localInstancesOf lctx) do
    let some ety := ety? | return none
    let ety ← instantiateMVars ety
    let v ← instantiateMVars v
    -- the example's own binders, and whatever the statement needs from the section variables
    let mut keep : Std.HashSet FVarId := own.foldl (·.insert ·) {}
    let mut todo := collectFVarIds ety ++ own
    while !todo.isEmpty do
      let f := todo.back!; todo := todo.pop
      let some ld := lctx.find? f | continue
      keep := keep.insert f
      for g in collectFVarIds (← instantiateMVars ld.type) do
        unless keep.contains g do todo := todo.push g
    let xs := lctx.foldl (init := #[]) fun acc ld =>
      if keep.contains ld.fvarId && !ld.isAuxDecl then acc.push (mkFVar ld.fvarId) else acc
    let stmt ← mkForallFVars xs ety
    let (tyStr, _, tyTerms, _, skel) ← statementOf lctx stmt true
    let vc ← expandAux v.getUsedConstants
    let tc ← expandAux stmt.getUsedConstants
    let ip ← try isProp stmt catch _ => pure false
    return some (tyStr, tyTerms, skel, vc, tc, v.hasSorry || vc.contains ``sorryAx, ip)
  return res.map fun (ty, tt, sk, vc, tc, so, ip) => (r, ty, tt, sk, vc, tc, so, ip)

/-! ## Main -/

structure Message' where
  severity : String
  pos : Array Nat               -- [line, col]
  endPos? : Option (Array Nat) := none   -- [line, col], when Lean gives one
  text : String
  deriving ToJson

/-- A command that is not a declaration (`#eval`, `#check`, `#print`, … : its first token
starts with `#`): its syntax kind, its byte range, the term it is about where the info tree
has one (as a formula, with the constants it mentions), and the messages it produced (indices
into `messages`). -/
structure HashCommand where
  kind : String
  range : Range
  term? : Option Json := none
  constants? : Option (Array String) := none
  messages : Array Nat
  deriving ToJson

/-- Sorted-key JSON object from a hash map. -/
def tableJson {α} [ToJson α] (m : Std.HashMap String α) : Json :=
  Json.mkObj (m.toList.map fun (k, v) => (k, toJson v))

/-- One table entry / array element per line, so the file diffs well and stays small. -/
def render (fields : List (String × Json)) : String := Id.run do
  let mut out := "{\n"
  let mut first := true
  for (k, v) in fields do
    unless first do out := out ++ ",\n"
    first := false
    out := out ++ (Json.str k).compress ++ ": "
    match v with
    | .arr xs =>
      if xs.isEmpty then out := out ++ "[]" else
      out := out ++ "[\n" ++ ",\n".intercalate (xs.toList.map Json.compress) ++ "\n]"
    | .obj kvs =>
      let l := kvs.toArray.toList
      if l.isEmpty then out := out ++ "{}" else
      out := out ++ "{\n" ++ ",\n".intercalate (l.map fun (k, v) => (Json.str k).compress ++ ": " ++ v.compress) ++ "\n}"
    | j => out := out ++ j.compress
  return out ++ "\n}\n"

/-- Byte range of a declaration in the file, if Lean recorded one. -/
def declRange? (env : Environment) (path : System.FilePath) (fm : FileMap) (n : Name) : IO (Option Range) := do
  let r ← (findDeclarationRanges? n : CoreM _).run' { fileName := path.toString, fileMap := fm } { env }
    |>.toBaseIO
  match r with
  | .ok (some ranges) =>
    return some (mkRange fm (fm.ofPosition ranges.range.pos) (fm.ofPosition ranges.range.endPos))
  | _ => return none

def overlaps (a : Range) (b : Range) : Bool := a.sb < b.eb && b.sb < a.eb

def mainModuleName : Name := `VLeanExtractTarget

def dedupReplaces (rs : Array Replace) : Array Replace :=
  rs.foldl (init := #[]) fun acc r =>
    if acc.any (fun q => q.newFVar == r.newFVar && q.oldFVar == r.oldFVar && q.basis == r.basis) then acc
    else acc.push r

/-! ## How the file writes a function applied (round 10c) -/

/-- Per constant: the applications the file writes in function form (`c a`, `Nat.sqrt x`,
`@c …`) and with the dot (`e.c`, `x.c a`, `e |>.c`), and of each how many Lean's default would
print with the dot (`fieldNotationCandidate?` with generalized field notation, as the
delaborator's `appFieldNotationCandidate?` uses it). -/
structure FormCount where
  function : Nat := 0
  dot : Nat := 0
  functionDefaultDot : Nat := 0
  dotDefaultDot : Nat := 0
  deriving Inhabited

/-- The byte ranges of the bodies of declarations written as a term (`:= t`, round 10c). -/
partial def declBodyRanges (fm : FileMap) (s : Syntax) (acc : Std.HashSet (Nat × Nat)) :
    Std.HashSet (Nat × Nat) :=
  let acc := if s.getKind == ``Parser.Command.declValSimple then
      match stxRange? fm s[1] with | some r => acc.insert (r.sb, r.eb) | none => acc
    else acc
  s.getArgs.foldl (fun acc c => declBodyRanges fm c acc) acc

/-- The ranges of `match` patterns (`| pat, pat => …`). -/
partial def matchPatternRanges (fm : FileMap) (s : Syntax) (acc : Array Range) : Array Range :=
  let acc := if s.getKind == ``Parser.Term.matchAlt then
      match stxRange? fm s[1] with | some r => acc.push r | none => acc
    else acc
  s.getArgs.foldl (fun acc c => matchPatternRanges fm c acc) acc

/-- Whether Lean's default prints the application `e` with the dot
(`Delaborator.appFieldNotationCandidate?`, line for line). -/
def defaultDot (e : Expr) : MetaM Bool := do
  let args := e.getAppArgs
  let some (_, idx) ← PrettyPrinter.Delaborator.fieldNotationCandidate? e.getAppFn args true
    | return false
  unless idx < args.size do return false
  let obj := args[idx]!
  if obj.isRawNatLit || obj.isAppOfArity ``OfNat.ofNat 3 || obj.isAppOfArity ``OfScientific.ofScientific 5 then
    return false
  return !obj.getAppFn.isMVar

/-- The token that names the function of an application's syntax (`c` in `c a`, `@c a`). -/
def appHeadTok? (s : Syntax) : Option Syntax :=
  if s.getKind != ``Parser.Term.app then none
  else if s[0].isIdent then some s[0]
  else if s[0].getKind == ``Parser.Term.explicit && s[0][1].isIdent then some s[0][1]
  else none

/-- Round 10c. How the file writes each constant it applies, read from its elaboration:
- the dot: a field access Lean recorded (`identProj`: `e.c`, `x.c a`, `e |>.c`, the `c` of
  `n.succ.pred`) naming the constant `c`;
- function form: an identifier written as the head of an application (`c a`, `@c a`, the
  application `f <| x` and `x |> f` make) that resolves to `c` itself, not to a local's field
  (`n.factorization`) nor a constant's field (`Nat.succ_le.mp`).
Not counted: a mention of `c` not applied, `match` patterns, structure projections (the option
does not change them), names a macro wrote. Each written name counts once. Whether Lean's default
would print the application with the dot is asked of the nearest enclosing term (at most eight
levels up) that holds an application of `c`. -/
partial def sourceForms (trees : Array InfoTree) (pats : Array Range) (fm : FileMap) :
    IO (Std.HashMap Name FormCount) := do
  let seen ← IO.mkRef ({} : Std.HashSet (Name × Nat))
  let out ← IO.mkRef ({} : Std.HashMap Name FormCount)
  let visit (ci : ContextInfo) (ti : TermInfo) (anc : List (Syntax × Expr)) : IO Unit := do
    let s := ti.stx
    let k := s.getKind
    let isDot := k == `Lean.Parser.Term.identProj
    unless isDot || s.isIdent do return
    let some p := s.getPos? (canonicalOnly := true) | return
    unless isDot || (anc.take 4).any (fun (a, _) => (appHeadTok? a).any (·.getPos? == some p)) do return
    let some r := stxRange? fm s | return
    if pats.any (fun pr => pr.sb ≤ r.sb && r.eb ≤ pr.eb) then return
    let res? ← ci.runMetaM ti.lctx do
      let e ← instantiateMVars ti.expr
      let .const c _ := e.getAppFn.consumeMData | return none
      if (← getEnv).isProjectionFn c then return none
      unless isDot do
        -- the head names `c` itself: not a local, not a constant's field
        let n := s.getId.eraseMacroScopes
        if (← getLCtx).findFromUserName? n.getRoot |>.isSome then return none
        unless (← resolveGlobalName n).any (fun (c', fs) => c' == c && fs.isEmpty) do return none
      let mut dd := false
      for (_, a) in anc.take 8 do
        let a ← instantiateMVars a
        if let some app := a.find? (fun x => x.isApp && x.getAppFn.consumeMData.isConstOf c) then
          dd ← try defaultDot app catch _ => pure false
          break
      return some (c, dd)
    let some (c, dd) := res? | return
    if (← seen.get).contains (c, p.byteIdx) then return
    seen.modify (·.insert (c, p.byteIdx))
    out.modify fun m =>
      let f := (m[c]?).getD {}
      m.insert c <| if isDot then { f with dot := f.dot + 1, dotDefaultDot := f.dotDefaultDot + (if dd then 1 else 0) }
        else { f with function := f.function + 1, functionDefaultDot := f.functionDefaultDot + (if dd then 1 else 0) }
  let rec go (ctx? : Option ContextInfo) (anc : List (Syntax × Expr)) : InfoTree → IO Unit
    | .context c t => go (c.mergeIntoOuter? ctx?) anc t
    | .node i ts => do
      let mut anc' := anc
      if let some ci := ctx? then
        if let .ofTermInfo ti := i then
          visit ci ti anc
          anc' := ((ti.stx, ti.expr) :: anc).take 8
      for c in ts do go (i.updateContext? ctx?) anc' c
    | .hole _ => pure ()
  for t in trees do go none [] t
  out.get

def run (path : System.FilePath) (tagged : Bool) : IO (String × String) := do
  let cfg ← configRef.get
  let input ← IO.FS.readFile path
  let inputCtx := Parser.mkInputContext input path.toString
  let (header, parserState, messages) ← timed "header" <| Parser.parseHeader inputCtx
  -- round 10: `VLEAN_FUNCTION_FORM` prints every function applied as `f x` (generalized field
  -- notation off); otherwise Lean's default, with round 10c's per-position rule (`delabForm`)
  let opts : Options := ({} : Options) |>.set `Elab.async false |>.set `maxHeartbeats (400000 : Nat)
    |>.set `pp.fieldNotation.generalized (cfg.form != "function")
  let (env, messages) ← timed "import" <| processHeader header opts messages inputCtx (trustLevel := 1024)
    (mainModule := mainModuleName)
  let cmdState := { Command.mkState env messages opts with infoState.enabled := true }
  let s ← timed "elab" <| IO.processCommands inputCtx parserState cmdState
  let finalEnv := s.commandState.env
  let fm := inputCtx.fileMap
  let trees := s.commandState.infoState.trees.toArray
  -- The imports in full (`private` level, as for a non-module file). A `module` file imports
  -- only their exported view, in which theorems are axioms without proofs; the full view gives
  -- the constants table the true kinds and lets `--tower` follow proofs.
  let full? ← if cfg.tower || HeaderSyntax.isModule header then timed "fullImport" do
      some <$> importModules (headerToImports header) opts (trustLevel := 1024) (level := .private)
    else pure none
  fullEnvRef.set full?
  -- `--decl`: the commands that define the named declarations
  let cmdRange? : InfoTree → Option Range
    | .context (.commandCtx _) (.node i _) => stxRange? fm i.stx
    | _ => none
  let mut selRanges : Array Range := #[]
  for n in cfg.decls do
    match ← declRange? finalEnv path fm n with
    | some r => selRanges := selRanges.push r
    | none => throw (IO.userError s!"--decl {n}: no such declaration in {path}")
  let selected (r? : Option Range) : Bool :=
    cfg.decls.isEmpty || r?.any fun r => selRanges.any (overlaps r)
  let cmdRanges := (trees.filterMap cmdRange?).filter (selected <| some ·)
  let walkTrees := trees.filter fun t => selected (cmdRange? t)
  -- round 10c: how the file writes each function it applies, before anything is printed
  let pats := (#[header] ++ s.commands).foldl (init := #[]) fun acc c => matchPatternRanges fm c acc
  let forms ← timed "sourceForms" <| sourceForms trees pats fm
  if cfg.form == "source" then
    -- only constants the option can change: Lean never prints a theorem, a constant marked
    -- `pp_nodot` or one in the root namespace with the dot (`fieldNotationCandidate?`), so
    -- leaving them out changes no string and spares the walk
    functionFormRef.set <| forms.fold (init := {}) fun acc c f =>
      let canDot := !c.getPrefix.isAnonymous && !Lean.hasPPNoDotAttribute finalEnv c &&
        !(match finalEnv.find? c with | some (.thmInfo _) => true | _ => false)
      if f.function > f.dot && canDot then acc.insert c else acc
  let bodyRanges := (#[header] ++ s.commands).foldl (init := ({} : Std.HashSet (Nat × Nat)))
    fun acc c => declBodyRanges fm c acc
  let (_, st) ← timed "walk" <| (walkTrees.forM (walk none {})).run { tagged, bodyRanges }
  let tactics := markReaderLevel st.tactics
  let (tactics, holes) := shapesOf fm st.identRes st.stepStx tactics
  -- links found by walking terms may name an fvar of an internal goal no step shows (a field
  -- `rcases … ⟨v, rfl⟩` substitutes away at once): drop those
  let shown : Std.HashSet String := st.goals.fold (init := {}) fun acc _ g => g.hyps.foldl (·.insert ·) acc
  let tactics := tactics.map fun t =>
    { t with replaces := t.replaces.filter fun r => shown.contains r.newFVar && shown.contains r.oldFVar }
  -- a `field` link (the new hypothesis is a constructor field of the old one) is a different
  -- fact, not a copy: it is kept only where it confirms a same-name guess (`obtain h | h := h`)
  let samePairs : Std.HashSet (String × String) := tactics.foldl (init := {}) fun m t =>
    t.replaces.foldl (init := m) fun m (r : Replace) =>
      if r.basis == "sameName" then m.insert (r.newFVar, r.oldFVar) else m
  let tactics := tactics.map fun t =>
    { t with replaces := t.replaces.filter fun (r : Replace) =>
        r.basis != "field" || samePairs.contains (r.newFVar, r.oldFVar) }
  -- a same-name guess confirmed by an exact link at another step (an inner one) takes its basis
  let exactPairs : Std.HashMap (String × String) String := tactics.foldl (init := {}) fun m t =>
    t.replaces.foldl (init := m) fun m r =>
      if r.basis == "sameName" then m else m.insert (r.newFVar, r.oldFVar) r.basis
  let tactics := tactics.map fun t => { t with replaces := t.replaces.map fun (r : Replace) =>
    match r.basis, exactPairs[(r.newFVar, r.oldFVar)]? with
    | "sameName", some b => { r with basis := b, heuristic := false }
    | _, _ => r }
  -- a same-name guess that a chain of exact links joins (`rw [a, b] at h`: each rule node
  -- replaces `h` exactly, the whole step only by name) takes the chain's basis: `binding`
  -- when every link is one, `proofTerm` otherwise
  let exactEdges : Std.HashMap String (Array (String × String)) := tactics.foldl (init := {}) fun m t =>
    t.replaces.foldl (init := m) fun m r =>
      if r.heuristic || r.newFVar == r.oldFVar then m
      else m.insert r.oldFVar (((m[r.oldFVar]?).getD #[]).push (r.newFVar, r.basis))
  let chainBasis (o n : String) : Option String := Id.run do
    let mut seen : Std.HashSet String := {}
    let mut todo : Array (String × Bool) := #[(o, true)]   -- fvar, all links so far `binding`
    let mut fuel := 4096
    while h : todo.size > 0 do
      if fuel == 0 then return none
      fuel := fuel - 1
      let (x, allB) := todo[todo.size - 1]
      todo := todo.pop
      for (y, b) in (exactEdges[x]?).getD #[] do
        let allB' := allB && b == "binding"
        if y == n then return some (if allB' then "binding" else "proofTerm")
        if !seen.contains y then seen := seen.insert y; todo := todo.push (y, allB')
    return none
  let tactics := tactics.map fun t => { t with replaces := t.replaces.map fun (r : Replace) =>
    if r.basis != "sameName" then r else match chainBasis r.oldFVar r.newFVar with
      | some b => { r with basis := b, heuristic := false }
      | none => r }
  -- an upgraded guess may now repeat a link of the same step
  let tactics := tactics.map fun t => { t with replaces := dedupReplaces t.replaces }
  let tactics := tactics.map fun t => { t with namedConstants := st.named.getD t.id #[] }
  -- `removed`: what the step takes away, not what it changes (an old fvar of `replaces`)
  let tactics := tactics.map fun t =>
    let changed : Std.HashSet String := t.replaces.foldl (init := {}) fun m r => m.insert r.oldFVar
    { t with removed? := t.removed?.bind fun rs =>
        let rs := rs.filterMap fun j =>
          let fs := ((j.getObjValD "fvars").getArr?.toOption.getD #[]).filter fun f =>
            match f.getStr? with | .ok x => !changed.contains x | _ => false
          if fs.isEmpty then none else some (j.setObjVal! "fvars" (Json.arr fs))
        if rs.isEmpty then none else some rs }
  let terms := st.terms.map fun t => { t with namedConstants := st.named.getD t.id #[] }
  -- `calc` blocks: each step's relation (the expected type of its justification), and the
  -- justification as a step (a term step, or the tactic step of its `by` block)
  let sameR (a : Option Range) (b : Range) := a.any fun a => a.sb == b.sb && a.eb == b.eb
  let calcJson (tactics : Array TacticStep) (terms : Array TermStep)
      (steps : Array (Range × Option Range × Bool)) : Json := toJson <| steps.map fun (tr, pr?, isBy) =>
    let proof : Option Json := pr?.bind fun pr =>
      if isBy then (tactics.find? fun (t : TacticStep) => t.kind == "Lean.Parser.Term.byTactic" && sameR t.range pr).map
        fun (t : TacticStep) => Json.mkObj [("table", "tacticSteps"), ("id", toJson t.id)]
      else (terms.find? fun (t : TermStep) => sameR t.range pr).map
        fun (t : TermStep) => Json.mkObj [("table", "termSteps"), ("id", toJson t.id)]
    objOpt [("range", some (toJson tr)), ("proofRange", pr?.map toJson),
            ("proofKind", pr?.map fun _ => toJson (if isBy then "by" else "term")),
            ("proof", proof), ("relation", pr?.bind fun pr => st.calcRel[(pr.sb, pr.eb)]?)]
  let mut tactics := tactics
  let mut terms := terms
  for (isTerm, sid, steps) in st.calcs do
    if isTerm then
      let (pv, ex) := match st.calcProves[sid]? with
        | some (p, e) => (some p, e) | none => (none, none)
      let j := objOpt [("steps", some (calcJson tactics terms steps)), ("proves", pv), ("expected", ex)]
      terms := terms.map fun t => if t.id == sid then { t with calc? := some j } else t
    else
      let j := objOpt [("steps", some (calcJson tactics terms steps)),
        ("goal", (tactics.find? (·.id == sid)).bind (·.goalsBefore[0]?) |>.map toJson)]
      tactics := tactics.map fun t => if t.id == sid then { t with calc? := some j } else t
  -- an eliminator's cases: the alternative's own tactic step (`| succ n ih => …`), the first
  -- original step below the eliminating one that starts from the case's goal
  let parentOf : Std.HashMap Nat Nat := tactics.foldl (init := {}) fun m t =>
    match t.parentTacticId with | some p => m.insert t.id p | none => m
  let isBelow (x anc : Nat) : Bool := Id.run do
    let mut y := x
    for _ in [0:512] do
      match parentOf[y]? with
      | some p => if p == anc then return true else y := p
      | none => return false
    return false
  let baseKey (k : String) : String := (k.splitOn "#").head!
  tactics := tactics.map fun t => match t.elim? with
    | some ej =>
      let cases := match ej.getObjValD "cases" with
        | .arr cs => cs.map fun c => match c.getObjValD "goal" with
          | .str key =>
            match tactics.find? (fun x => x.id > t.id && x.original && isBelow x.id t.id &&
                (x.goalsBefore[0]?.map baseKey) == some (baseKey key)) with
            | some x => c.setObjVal! "alternative" (toJson x.id)
            | none => c
          | _ => c
        | _ => #[]
      { t with elim? := some (ej.setObjVal! "cases" (Json.arr cases)) }
    | none => t
  -- `match` alternatives: the right side as a step, `rhs = {table, id}` as `calc` gives its
  -- justifications (a term step, or the tactic step of a `by` block)
  let rhsOf (id : Nat) (rj : Json) : Option Json := do
    let a ← (fromJson? rj : Except String (Array Nat)).toOption
    let (sb, eb) := (a[2]!, a[5]!)
    let same (r? : Option Range) := r?.any fun y => y.sb == sb && y.eb == eb
    match terms.find? fun (t : TermStep) => t.parentId == some id && same t.range with
    | some t => some (Json.mkObj [("table", "termSteps"), ("id", toJson t.id)])
    | none =>
      (tactics.find? fun (t : TacticStep) => t.kind == "Lean.Parser.Term.byTactic" && same t.range).map
        fun (t : TacticStep) => Json.mkObj [("table", "tacticSteps"), ("id", toJson t.id)]
  terms := terms.map fun t => match t.destructure? with
    | some j =>
      let alts := match j.getObjValD "alternatives" with
        | .arr as => as.map fun aj => match (aj.getObjVal? "rhsRange").toOption.bind (rhsOf t.id) with
          | some r => aj.setObjVal! "rhs" r
          | none => aj
        | other => #[other]
      { t with destructure? := some (j.setObjVal! "alternatives" (Json.arr alts)) }
    | none => t
  let nOverrides := st.goals.fold (init := 0) (fun n _ g => n + (g.hypOverrides?.map (·.size) |>.getD 0))
    + st.terms.foldl (init := 0) (fun n t => n + (t.ctxOverrides?.map (·.size) |>.getD 0))
  let tenv : TowerEnv := match full? with
    | some full => { full, file := finalEnv.setExporting false }
    | none => { full := finalEnv, file := finalEnv }
  let mut decls := #[]
  -- the constants table, plus an entry for every axiom a declaration's tower reaches
  let mut constsOut := st.consts
  let cmdCtxs : Array (Option Range × CommandContextInfo × Syntax) := trees.filterMap fun
    | .context (.commandCtx cci) (.node i _) => some (stxRange? fm i.stx, cci, i.stx)
    | _ => none
  -- round 10: `theorem Nat.Prime.factorization' …` is elaborated as `namespace Nat.Prime`,
  -- `theorem factorization' …`, `end`: its statement's context is that inner command's (the
  -- namespace `Nat.Prime` current), not the outer one's
  let innerCtxs : Array (Range × CommandContextInfo) := trees.foldl (init := #[]) fun acc t =>
    match t with
    | .context (.commandCtx _) (.node _ cs) => cs.foldl (init := acc) fun acc c => acc ++ innerCmdCtxs fm c
    | _ => acc
  let allLocal ← finalEnv.getLocalConstantInfos
  -- universe names the source writes (round 9b), for `universes`
  let writtenLevels := (#[header] ++ s.commands).foldl (init := #[]) fun acc c => acc ++ levelIdents c
  let mut generatedBy : Std.HashMap String String := {}
  let mut generatedOf : Std.HashMap String (Array String) := {}
  for ac in ← finalEnv.getLocalConstantInfos do
    let c := ac.toConstantInfo
    -- in a `module` file declarations are private unless marked `public`, so their names carry
    -- the `_private` prefix: test the user-facing name, not the raw one
    if isAuxConst c.name || isAuxRecursor finalEnv c.name || isNoConfusion finalEnv c.name then
      continue
    let some r ← declRange? finalEnv path fm c.name | continue
    unless selected (some r) do continue
    let cmd? := cmdCtxs.find? fun (cr, _) => match cr with
      | some cr => cr.sb ≤ r.sb && r.eb ≤ cr.eb
      | none => false
    let inner? := innerCtxs.foldl (init := none) fun best (cr, cci) =>
      if cr.sb ≤ r.sb && r.eb ≤ cr.eb then
        match best with
        | some (br, _) => if cr.sb ≥ br.sb && cr.eb ≤ br.eb then some (cr, cci) else best
        | none => some (cr, cci)
      else best
    let cci := (inner?.map (·.2)) <|> cmd?.map (·.2.1)
    -- the declaration's own scope: its command's context (namespace, open declarations,
    -- options, and the notation in force there: local and scoped notation applies exactly as in
    -- the command's goals), over the final environment (every constant of the file)
    let ci : ContextInfo ← match cci with
      | some cci => pure { cci with env := ← withScopeOf finalEnv cci.env, mctx := {} }
      | none => pure ({ env := finalEnv, fileMap := fm, options := opts, currNamespace := .anonymous
                        openDecls := [], ngen := {} } : ContextInfo)
    let (ty, tyTerms, skel) ← timed "declType" <| ci.runMetaM {} do
      let (t, _, terms, _, sk) ← statementOf {} c.type true
      return (t, terms, sk)
    let declIsProof ← ci.runMetaM {} (try isProp c.type catch _ => pure false)
    let doc ← findDocString? finalEnv c.name
    let tower ← if cfg.tower then timed "tower" do
        pure (some (← towersOf tenv c.name))
      else pure none
    if let some t := tower then
      let axs := ((t.getObjValD "all").getObjValD "axioms").getArr?.toOption.getD #[]
      for a in axs do
        let some an := a.getStr?.toOption | continue
        unless constsOut.contains an do
          if let some info ← (← libraryCtx ci an.toName).runMetaM {} (try some <$> constInfoOf an.toName catch _ => pure none) then
            constsOut := constsOut.insert an info
    -- Lean that is not a proof
    let mut info : List (String × Option Json) := []
    if let some (_, _, cstx) := cmd? then info := info ++ declSyntaxInfo fm cstx r
    let sem ← ci.runMetaM {} do
      let mut fs : List (String × Option Json) := []
      if let .inductInfo v := c then
        fs := fs ++ [("inductive", some (← inductiveInfo v)), ("structure", ← structureInfo c.name)]
      if Meta.isInstanceCore finalEnv c.name then fs := fs ++ [("instance", ← instanceInfo c)]
      if let .defnInfo _ := c then fs := fs ++ [("recursion", ← recursionInfo c.name)]
      return fs
    info := info ++ sem
    -- each equation's patterns as Lean elaborated them (round 9b), beside their ranges
    info := ← info.mapM fun (k, v?) => do
      unless k == "equations" do return (k, v?)
      let some (.arr alts) := v? | return (k, v?)
      let alts ← alts.mapM fun a => do
        let some (.arr pats) := a.getObjVal? "patterns" |>.toOption | return a
        let terms ← pats.mapM fun pj => do
          let some ns := (fromJson? pj : Except String (Array Nat)).toOption | return Json.null
          let some sb := ns[2]? | return Json.null
          let some eb := ns[5]? | return Json.null
          let pr : Range := { sl := 0, sc := 0, sb, el := 0, ec := 0, eb }
          let some t := trees.find? (fun t => (cmdRange? t).any fun cr => cr.sb ≤ pr.sb && pr.eb ≤ cr.eb) | return Json.null
          -- the pattern itself: a notation's head (`a :: as` elaborates `@List.cons` at the same
          -- range first) is not it; the first node that is an application, else the first one
          let cands := termsAt fm pr.sb pr.eb none t
          let mut pick? := none
          for (pci, lctx, e) in cands do
            let e' ← pci.runMetaM lctx (instantiateMVars e)
            if e'.consumeMData.isApp then pick? := some (pci, lctx, e'); break
          let some (pci, lctx, e) := pick? <|> cands[0]? | return Json.null
          pci.runMetaM lctx do
            -- without field notation, as `applied`: `Nat.succ n`, not `n.succ`
            withOptions (pp.fieldNotation.set · false) <|
              withLCtx lctx (← localInstancesOf lctx) (printedHere (← instantiateMVars e))
        return a.setObjVal! "patternTerms" (Json.arr terms)
      return (k, some (Json.arr alts))
    -- a `notation`, `infix`, `macro`, `syntax` command: its parser is a definition
    if c.type.isConstOf ``Lean.ParserDescr || c.type.isConstOf ``Lean.TrailingParserDescr then
      info := info ++ [("syntaxCommand", cmd?.map fun (_, _, cs) => toJson (toString cs.getKind))]
      if let some (_, cci, cs) := cmd? then
        info := info ++ [("notation", notationInfo finalEnv cci.options cci.currNamespace cci.openDecls cs)]
    -- what Lean made for an inductive type: the local constants (auxiliary ones included)
    -- declared at the type's command, other than the type and its constructors
    if let (.inductInfo v, some (some cr, _, _)) := (c, cmd?) then
      let mut gen := #[]
      for ac in allLocal do
        let g := ac.toConstantInfo.name
        if g == c.name || v.ctors.contains g then continue
        let inCmd ← match ← declRange? finalEnv path fm g with
          | some gr => pure (cr.sb ≤ gr.sb && gr.eb ≤ cr.eb && !(isStructure finalEnv g || (finalEnv.find? g matches some (.inductInfo _))))
          | none => pure (c.name.isPrefixOf g)
        if inCmd then gen := gen.push (toString g)
      gen := gen.qsort (· < ·)
      for g in gen do generatedBy := generatedBy.insert g (toString c.name)
      generatedOf := generatedOf.insert (toString c.name) gen
    -- parameters: in the opening goal (the first `by` block inside the declaration), the
    -- locals that are the constant's leading binders, in order, and those only in scope
    -- written by the author: a `by` an attribute elaborates on the same source (`@[ext]` makes
    -- `ext_iff` with a `by` at the attribute) is not this declaration's
    let opening? := tactics.find? fun (t : TacticStep) => t.kind == "Lean.Parser.Term.byTactic" &&
      t.original && t.range.any (fun tr => r.sb ≤ tr.sb && tr.eb ≤ r.eb)
    let ownBody := !(c matches .inductInfo _ || c matches .ctorInfo _ || c matches .recInfo _)
    if let some g := (if ownBody then opening? else none).bind (·.goalsBefore[0]?) |>.bind (st.goals[·]?) then
      let rec bnames (e : Expr) (acc : Array String) : Array String := match e with
        | .forallE n _ b _ => bnames b (acc.push (toString n.eraseMacroScopes))
        | _ => acc
      let bs := bnames c.type #[]
      let mut j := 0
      let mut ps := #[]
      let mut sc := #[]
      for f in g.hyps do
        let some h := st.hyps[f]? | continue
        let un := (h.userName.replace "✝" "")
        if !h.isAuxDecl && j < bs.size && (bs[j]! == un || h.inaccessible) then
          ps := ps.push f; j := j + 1
        else sc := sc.push f
      -- the statement should be the opening goal when the whole body is that `by`
      -- (`theorem t : P := by …`), not a `by` inside a term, an instance field or an equation
      let bodyIsBy : Bool := match cmd?, opening?.bind (·.range) with
        | some (_, _, cstx), some br => (nodesIn cstx [``Parser.Command.declValSimple] r.sb r.eb).any fun v =>
            (stxRange? fm v[1]).any fun vr => vr.sb == br.sb && vr.eb == br.eb
        | _, _ => false
      if bodyIsBy then
        let verdict := stmtVsGoal ty skel ps.size g.type
        stmtGoalStats.modify fun m => m.insert verdict (m.getD verdict 0 + 1)
        if ps.size == 0 then stmtGoalStats.modify fun m => m.insert s!"bare {verdict}" (m.getD s!"bare {verdict}" 0 + 1)
        if (verdict == "differs" || verdict == "blocked") && (← IO.getEnv "VLEAN_SKEL_DEBUG").isSome then
          IO.eprintln s!"statement of {c.name} {verdict} (opening goal, {ps.size} binders introduced): {repr ty} / {repr g.type}"
      info := info ++ [("parameters", some (Json.mkObj [("goal", toJson (opening?.bind (·.goalsBefore[0]?))),
        ("parameters", toJson ps), ("inScopeOnly", toJson sc), ("bodyIsBy", toJson bodyIsBy)]))]
    let calls := st.recCalls.filterMap fun (b, j) => if r.sb ≤ b && b < r.eb then some j else none
    if !calls.isEmpty && (c matches .defnInfo _ || c matches .thmInfo _) then
      info := info ++ [("recursiveCalls", some (toJson calls))]
    let info? := if info.all (·.2.isNone) then none else some (objOpt info)
    let sortNames (ns : Array Name) := ns.map toString |>.qsort (· < ·)
    decls := decls.push {
      info?
      name := toString c.name, kind := declKind finalEnv c, range := some r, type := ty
      -- `allowOpaque`: without it `value?` returns none for theorems
      valueConstants := sortNames (← expandAuxIn finalEnv ((c.value? (allowOpaque := true)).map (·.getUsedConstants) |>.getD #[]))
      typeConstants := sortNames (← expandAuxIn finalEnv c.type.getUsedConstants)
      doc? := doc, skeleton? := skel, typeTerms? := if cfg.tagged then some tyTerms else none, tower? := tower
      universes? := if c.levelParams.isEmpty then none else some (toJson (c.levelParams.toArray.map fun u =>
        Json.mkObj [("name", toJson (toString u)),
          ("written", toJson (writtenLevels.any fun (b, n) => n == u && b < r.eb))]))
      sorry? := if (c.value? (allowOpaque := true)).any (·.hasSorry) then some true else none
      isProof := declIsProof
      namedConstants := (st.namedAt.filterMap fun (b, n) =>
          if r.sb ≤ b && b < r.eb && n != toString c.name then some n else none)
        |>.toList.eraseDups.toArray.qsort (· < ·) : Decl }
  decls := decls.map fun (x : Decl) =>
    let x := { x with generatedBy? := generatedBy[x.name]? }
    -- a generated declaration has no opening goal of its own; a generated instance is derived
    let x := if x.generatedBy?.isNone then x else
      { x with info? := x.info?.map fun j => match j with
          | .obj kvs =>
            let j := Json.obj (kvs.erase "parameters")
            if x.kind == "instance" then j.setObjVal! "instanceGiven" (toJson "deriving") else j
          | j => j }
    match generatedOf[x.name]?, x.info? with
    | some gen, some j => { x with info? := some (j.setObjVal! "generated"
        (Json.mkObj [("count", toJson gen.size), ("names", toJson gen)])) }
    | _, _ => x
  for t in walkTrees do
    if let some (r, ty, tt, skel, vc, tc, so, ip) ← (try exampleOf fm t catch _ => pure none) then
      let sortNames (ns : Array Name) := ns.map toString |>.qsort (· < ·)
      decls := decls.push {
        name := s!"example@{r.sl}", kind := "example", range := some r, type := ty
        valueConstants := sortNames vc, typeConstants := sortNames tc, skeleton? := skel
        typeTerms? := if cfg.tagged then some tt else none
        namedConstants := (st.namedAt.filterMap fun (b, n) =>
            if r.sb ≤ b && b < r.eb then some n else none) |>.toList.eraseDups.toArray.qsort (· < ·)
        sorry? := if so then some true else none, isProof := ip : Decl }
  let inSel (p : Position) : Bool :=
    cfg.decls.isEmpty || (let b := (fm.ofPosition p).byteIdx; cmdRanges.any fun r => r.sb ≤ b && b ≤ r.eb)
  let msgs ← (s.commandState.messages.toArray.filter (inSel ·.pos)).mapM fun m => do
    return { severity := match m.severity with
               | .error => "error" | .warning => "warning" | .information => "info"
             pos := #[m.pos.line, m.pos.column], endPos? := m.endPos.map fun p => #[p.line, p.column]
             text := (← m.data.toString) : Message' }
  let msgBytes := (s.commandState.messages.toArray.filter (inSel ·.pos)).map fun m => (fm.ofPosition m.pos).byteIdx
  -- commands that are not declarations, in source order
  let mut hashCmds : Array HashCommand := #[]
  for t in trees do
    let .context (.commandCtx _) (.node i _) := t | continue
    let stx := i.stx
    let isHash := match stx.getHead? with
      | some (.atom _ v) => v.startsWith "#"
      | _ => false
    unless isHash do continue
    let some r := stxRange? fm stx | continue
    unless cfg.decls.isEmpty || cmdRanges.any (fun cr => cr.sb ≤ r.sb && r.eb ≤ cr.eb) do continue
    let mut term? : Option Json := none
    let mut consts? : Option (Array String) := none
    for c in stx.getArgs.extract 1 stx.getNumArgs do
      let some cr := stxRange? fm c | continue
      let some (ci, lctx, _, v) := findBodyAt fm cr.sb cr.eb none t | continue
      let res ← ci.runMetaM lctx do
        withLCtx lctx (← localInstancesOf lctx) do
          let v ← instantiateMVars v
          return (← printedHere v, v.getUsedConstants)
      term? := some res.1
      consts? := some ((← expandAuxIn finalEnv res.2).map toString |>.qsort (· < ·))
      break
    let ms := (List.range msgBytes.size).toArray.filter fun k => r.sb ≤ msgBytes[k]! && msgBytes[k]! ≤ r.eb
    hashCmds := hashCmds.push { kind := toString stx.getKind, range := r, term?, constants? := consts?, messages := ms }
  let comments := timed "comments" <| pure (commentsOf input fm (#[header] ++ s.commands))
  let comments ← comments
  -- with `--decl`: the comments inside the selected commands, and every module doc
  let comments := comments.filter fun c =>
    cfg.decls.isEmpty || c.kind == "moduleDoc" || cmdRanges.any fun r => r.sb ≤ c.range.sb && c.range.eb ≤ r.eb
  let mismatched ← mismatchRef.get
  let tacTable ← timed "tacticDocs" <| tacticTable
    { env := finalEnv, fileMap := fm, options := opts, currNamespace := .anonymous, openDecls := [],
      ngen := {} } full? (tactics.map (·.kind))
  let synTable ← timed "syntaxDocs" <| syntaxDocTable
    { env := finalEnv, fileMap := fm, options := opts, currNamespace := .anonymous, openDecls := [],
      ngen := {} } full? (terms.map (·.kind))
  let json ← timed "render" do
    let fields := [
    ("schema", toJson "vlean-spike/3"),
    ("file", toJson path.toString), ("leanVersion", toJson Lean.versionString),
    ("source", toJson input)] ++
    (if cfg.decls.isEmpty then [] else [("selected", toJson (cfg.decls.map toString))]) ++ [
    ("stats", Json.mkObj [("goals", toJson st.goals.size), ("hyps", toJson st.hyps.size),
       ("goalVariants", toJson st.goalVariants), ("hypOverrides", toJson nOverrides),
       ("tacticSteps", toJson tactics.size), ("termSteps", toJson terms.size),
       ("diffs", toJson st.diffs.size), ("anatomies", toJson st.anatomies.size),
       ("termsMismatched", toJson mismatched)]),
    ("declarations", toJson decls), ("messages", toJson msgs), ("commands", toJson hashCmds), ("comments", toJson comments),
    ("goals", tableJson st.goals), ("hyps", tableJson st.hyps), ("constants", tableJson constsOut),
    ("fvarAliases", toJson st.aliases), ("diffs", toJson st.diffs),
    ("constantNames", toJson st.constNames), ("anatomies", toJson st.anatomies), ("props", toJson st.props),
    ("tacticSteps", toJson tactics), ("termSteps", toJson terms), ("holes", toJson holes),
    ("placeholders", Json.arr <| (st.placeholders.qsort (·.1 < ·.1)).map (·.2)),
    ("tactics", tacTable), ("syntaxDocs", synTable),
    ("sourceForms", Json.mkObj <| (forms.toArray.qsort (fun a b => a.1.toString < b.1.toString)).toList.map fun (c, f) =>
      (c.toString, Json.mkObj [("function", toJson f.function), ("dot", toJson f.dot),
        ("functionDefaultDot", toJson f.functionDefaultDot), ("dotDefaultDot", toJson f.dotDefaultDot),
        ("printed", toJson (if cfg.form == "source" && f.function > f.dot then "function" else "default"))]))]
    let r := render fields
    IO.FS.writeFile "/dev/null" (toString r.length)
    pure r
  let summary := s!"{decls.size} decls, {tactics.size} tactic steps, {st.terms.size} term steps, {st.goals.size} goals ({st.goalVariants} variants), {st.hyps.size} hyps ({nOverrides} overrides), {st.diffs.size} diffs, {msgs.size} messages, {comments.size} comments"
  let summary := if mismatched > 0 then summary ++ s!", {mismatched} renderings where the tagged printer differs (see termsMismatched)" else summary
  let summary := if msgs.any (·.severity == "error") then "ERRORS; " ++ summary else summary
  -- this file's private declarations are named `_private.<module>.0.foo` inside Lean; the
  -- reader knows them as `foo` (no constant of another module can carry this prefix)
  let json := json.replace s!"_private.{mainModuleName}.0." ""
  return (json, summary)

end VLean

def usage : String :=
  "usage: lake exe extract <file.lean> [out.json] [--no-tagged] [--type-depth N] " ++
  "[--no-goal-skeleton] [--tower] [--decl NAME]..."

/-- Parse a dotted Lean name, honouring `«»` quoting. -/
def parseName (s : String) : Lean.Name := s.toName

unsafe def main (args : List String) : IO UInt32 := do
  let mut cfg : VLean.Config := {}
  let mut pos : Array String := #[]
  let mut rest := args
  while !rest.isEmpty do
    match rest with
    | "--no-tagged" :: r => cfg := { cfg with tagged := false }; rest := r
    | "--no-goal-skeleton" :: r => cfg := { cfg with goalSkeleton := false }; rest := r
    | "--tower" :: r => cfg := { cfg with tower := true }; rest := r
    | "--decl" :: n :: r => cfg := { cfg with decls := cfg.decls.push (parseName n) }; rest := r
    | "--type-depth" :: n :: r => cfg := { cfg with typeDepth := n.toNat! }; rest := r
    | a :: r =>
      if a.startsWith "--" then IO.eprintln usage; return 1
      pos := pos.push a; rest := r
    | [] => rest := []
  if (← IO.getEnv "VLEAN_NOCACHE").isSome then cfg := { cfg with cache := false }
  if (← IO.getEnv "VLEAN_ALL_PIECES").isSome then VLean.allPiecesRef.set true
  if (← IO.getEnv "VLEAN_FUNCTION_FORM").isSome then cfg := { cfg with form := "function" }
  -- the infoview check compares with Lean's own printing, which has no per-position rule
  if (← IO.getEnv "VLEAN_DOT_FORM").isSome || (← IO.getEnv "VLEAN_INFOVIEW_CHECK").isSome then
    cfg := { cfg with form := "dot" }
  if (← IO.getEnv "VLEAN_LIBRARY_SCOPE").isSome then cfg := { cfg with libraryScope := true }
  VLean.configRef.set cfg
  match pos.toList with
  | [inp] | [inp, _] =>
    initSearchPath (← findSysroot)
    enableInitializersExecution
    -- with VLEAN_PROFILE: the peak of our own memory (anonymous pages: the heap, not the
    -- mapped .olean files), sampled every 50 ms
    let profiling := (← IO.getEnv "VLEAN_PROFILE").isSome
    let peakAnon ← IO.mkRef (0 : Nat)
    let statusKB (s : String) (key : String) : Option Nat :=
      (s.splitOn "\n").findSome? fun l =>
        if l.startsWith key then ((l.drop key.length).toString.splitOn " ").findSome? (·.toNat?) else none
    if profiling then
      let _ ← IO.asTask (prio := .dedicated) do
        repeat
          let s ← IO.FS.readFile "/proc/self/status"
          if let some k := statusKB s "RssAnon:" then peakAnon.modify (max · k)
          IO.sleep 50
    let (json, summary) ← VLean.timed "total" <| VLean.run inp cfg.tagged
    let (sn, snp) ← VLean.skelStats.get
    IO.eprintln s!"skeleton: {sn} nodes, {snp} not printed as such (printed: false)"
    IO.eprintln s!"skeleton: {← VLean.skelTypeMiss.get} binder types not found at their range"
    let sg ← VLean.stmtGoalStats.get
    let n (k : String) := sg.getD k 0
    IO.eprintln s!"statements whose body is a `by`: {n "exact" + n "renamed" + n "differs" + n "blocked"}; without binders: {n "bare exact"} equal to the goal of {n "bare exact" + n "bare renamed" + n "bare differs"}; with binders introduced: {n "exact" - n "bare exact"} equal, {n "renamed" - n "bare renamed"} equal up to renames, {n "differs" - n "bare differs"} different, {n "blocked"} not comparable"
    if (← IO.getEnv "VLEAN_INFOVIEW_CHECK").isSome then
      let (n, a, b, c, o) ← VLean.infoviewStats.get
      IO.eprintln s!"infoview check: {n} goals, {a} strings equal, {b} different, {o} let values the infoview hides (⋯); local instances not recovered from the context: {c} goals"
    if (← IO.getEnv "VLEAN_PROFILE").isSome then
      let h ← VLean.profRef.get
      for (k, (t, n)) in h.toList.toArray.qsort (fun a b => a.2.1 > b.2.1) do
        IO.eprintln s!"{k}: {t / 1000000} ms ({n} calls)"
    match pos.toList with
    | [_, o] => VLean.timed "writeJson" (IO.FS.writeFile o json); IO.eprintln s!"wrote {o}: {summary}"
    | _ => IO.print json
    if profiling then
      let h ← VLean.profRef.get
      if let some (t, _) := h.find? "writeJson" then IO.eprintln s!"writeJson: {t / 1000000} ms (1 calls)"
      let s ← IO.FS.readFile "/proc/self/status"
      IO.eprintln s!"memory: peak anonymous {(← peakAnon.get) / 1024} MB, peak total (VmHWM) {(statusKB s "VmHWM:").getD 0 / 1024} MB, file-mapped now {(statusKB s "RssFile:").getD 0 / 1024} MB"
    -- exit at once: freeing the imported environments takes longer than the extraction
    IO.Process.exit (if summary.startsWith "ERRORS" then 2 else 0)
  | _ =>
    IO.eprintln usage
    return 1
