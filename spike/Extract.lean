/-
Visual Lean extraction spike.

Usage (from `spike/`):  lake exe extract <file.lean> [out.json] [--no-tagged]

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
of the subterm. `--no-tagged` turns this off.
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

/-! ## Rendering helpers -/

/-- A binder name as the infoview shows it: hygienic names get a `✝`. -/
def displayName (n : Name) : String :=
  if n.hasMacroScopes then toString n.eraseMacroScopes ++ "✝" else toString n

def ppE (e : Expr) : MetaM String := do
  return toString (← ppExpr (← instantiateMVars e))

/-- Expression size: number of distinct heap objects (sharing-aware, so huge proof terms
with shared subterms are not blown up). -/
def exprSize (e : Expr) : MetaM Nat := (e.numObjs : IO Nat)

/-- Pretty-print only if small; truncate long strings. -/
def ppSmall (e : Expr) (maxSize := 400) (maxChars := 200) : MetaM (Option String) := do
  if (← exprSize e) > maxSize then return none
  let s ← ppE e
  return some (if s.length > maxChars then (s.take maxChars).toString ++ " …" else s)

def collectFVarIds (e : Expr) : Array FVarId :=
  (collectFVars {} e).fvarIds

def binderStr : BinderInfo → String
  | .default => "explicit" | .implicit => "implicit"
  | .strictImplicit => "strictImplicit" | .instImplicit => "instImplicit"

/-- Local context with shadowed and inaccessible names marked `✝`, exactly as the infoview
(`Widget.withGoalCtx`, `Meta.ppGoal`) displays them. -/
def sanitized (lctx : LocalContext) : MetaM LocalContext := do
  return lctx.sanitizeNames.run' { options := (← getOptions) }

/-! ## Goals and hypotheses (tables) -/

structure Hyp where
  userName : String         -- as displayed in this context (`✝` if inaccessible or shadowed)
  inaccessible : Bool       -- the name carries macro scopes (hygiene)
  type : String
  value? : Option String    -- let-value, if any
  isProp : Bool
  isInstImplicit : Bool
  isImplementationDetail : Bool   -- includes auxiliary declarations (recursive self-reference)
  isAuxDecl : Bool
  deriving ToJson, BEq

structure HypOverride where
  fvarId : String
  userName? : Option String := none   -- set when only the displayed name differs
  hyp? : Option Hyp := none           -- set when anything else differs
  deriving ToJson, BEq

structure Span where
  s : Nat                   -- codepoint offsets into the rendered string, [s, e)
  e : Nat
  tag : String              -- diff tag, or subexpression position (`--tagged`)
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
  deriving ToJson, BEq

def hypOf (d : LocalDecl) (orig : LocalDecl) : MetaM Hyp := do
  let ty ← instantiateMVars d.type
  let isProp ← try Meta.isProp ty catch _ => pure false
  return {
    userName := toString d.userName, inaccessible := orig.userName.hasMacroScopes
    type := ← ppE ty, value? := ← d.value?.mapM ppE
    isProp, isInstImplicit := d.binderInfo.isInstImplicit
    isImplementationDetail := d.isImplementationDetail, isAuxDecl := d.isAuxDecl }

/-- Render a local context (sanitized names), returning (fvarId, Hyp) in order. Must run
inside `withLCtx` of the sanitized context. -/
def hypsOf (orig san : LocalContext) : MetaM (Array (String × Hyp)) := do
  let mut out := #[]
  for d? in san.decls do
    let some d := d? | continue
    let some o := orig.find? d.fvarId | continue
    out := out.push (toString d.fvarId.name, ← hypOf d o)
  return out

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

def goalOf (g : MVarId) (tagged : Bool) : MetaM (Goal × Array (String × Hyp)) := do
  let some decl := (← getMCtx).findDecl? g
    | return ({ mvarId := toString g.name, type := "<unknown mvar>", hyps := #[] }, #[])
  let san ← sanitized decl.lctx
  withLCtx san decl.localInstances do
    let tag := if decl.userName.isAnonymous then none else some (toString decl.userName.eraseMacroScopes)
    let hs ← hypsOf decl.lctx san
    let spans ← if tagged then
        let c ← Widget.ppExprTagged (← instantiateMVars decl.type)
        pure (some (flattenWith c (fun i => some i.subexprPos.toString)).2)
      else pure none
    return ({ mvarId := toString g.name, caseTag? := tag, type := ← ppE decl.type
              hyps := hs.map (·.1), targetSpans? := spans }, hs)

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
  lambdaBinders? : Option (Array String) := none
  args : Array Json
  usedFVars : Array String
  constants : Array Nat         -- indices into the top-level `constantNames` list
  size : Nat
  text? : Option String
  derived : Array Derived
  deriving ToJson, Inhabited

structure ConstInfo where
  type : String
  binders : Array (String × String × String)   -- (name, binder info, pretty-printed type)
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

def headOf (fn : Expr) : MetaM (String × Option String) := do
  match fn with
  | .const n _ => return ("const", some (toString n))
  | .fvar f => return ("fvar", some (toString f.name))
  | .mvar m => return ("mvar", some (toString (← resolveMVar m).name))
  | .lam .. => return ("lambda", none) | .letE .. => return ("let", none)
  | .proj .. => return ("proj", none) | .lit .. => return ("lit", none)
  | .sort .. => return ("sort", none) | .forallE .. => return ("forall", none)
  | _ => return ("other", none)

def objOpt (fs : List (String × Option Json)) : Json :=
  Json.mkObj (fs.filterMap fun (k, v) => v.map (k, ·))

mutual
/-- Arguments of `fn args`, each classified, small `term`s broken down to `depth`. -/
partial def argsJson (outer : LocalContext) (fn : Expr) (args : Array Expr) (produced : List MVarId)
    (rawArgs? : Option (Array Expr)) (depth : Nat) : StateT (List Name) MetaM (Array Json) := do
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
    let base := [("idx", some (toJson i)), ("binder", some (toJson binder)), ("kind", some (toJson kind)),
                 ("ref", ref?.map toJson), ("text", text?.map toJson), ("size", some (toJson sz))]
    -- only explicit arguments are broken down (implicit ones are types and instances)
    let extra ← if kind == "term" then termParts outer a produced (if binder == "explicit" then depth else 0)
      else pure []
    out := out.push (objOpt (base ++ extra))
  return out

/-- For a `term` argument: the goals and fvars it contains, and (if small enough) its
head/arguments or lambda binders/body. -/
partial def termParts (outer : LocalContext) (a : Expr) (produced : List MVarId) (depth : Nat) :
    StateT (List Name) MetaM (List (String × Option Json)) := do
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
      let b := body.consumeMData
      let fn := b.getAppFn.consumeMData
      let (hk, h) ← headOf fn
      if let .const n _ := fn then modify (n :: ·)
      let args ← if b.isApp then some <$> argsJson outer fn b.getAppArgs produced none (depth - 1) else pure none
      return common ++ [("lambda", some (toJson names)),
        ("body", some (objOpt [("headKind", some (toJson hk)), ("head", h.map toJson),
                               ("args", args.map toJson), ("text", (← ppSmall b).map toJson)]))]
  else if a.isApp then
    let fn := a.getAppFn.consumeMData
    let (hk, h) ← headOf fn
    if let .const n _ := fn then modify (n :: ·)
    let args ← argsJson outer fn a.getAppArgs produced none (depth - 1)
    return common ++ [("headKind", some (toJson hk)), ("head", h.map toJson), ("args", some (toJson args))]
  else return common
end

/-- Anatomy of `e`. `produced`: goal ids counted as new goals. `rawArgs?`: for term steps, the
un-instantiated arguments, so that `?_`-style holes can be recognised. Returns the anatomy,
the constants appearing as heads (for the constants table) and all constants used. -/
def anatomyOf (e : Expr) (produced : List MVarId) (goal? : Option String)
    (rawArgs? : Option (Array Expr) := none) : MetaM (Anatomy × List Name × Array String) := do
  let e ← expandDelayed e
  let e := e.consumeMData
  let size ← exprSize e
  let usedFVars := (collectFVarIds e).map (toString ·.name)
  let consts := e.getUsedConstants.map toString |>.qsort (· < ·)
  let fn := e.getAppFn.consumeMData
  let (headKind, head?) ← headOf fn
  let lambdaBinders? := if fn.isLambda then
      some ((Id.run do
        let mut b := fn; let mut ns := #[]
        while b.isLambda do ns := ns.push (displayName b.bindingName!); b := b.bindingBody!
        return ns)) else none
  -- huge automation terms: no argument breakdown
  let outer ← getLCtx
  let (args, heads) ← (if e.isApp && size ≤ 5000 then argsJson outer fn e.getAppArgs produced rawArgs? 3
      else pure #[]).run (match fn with | .const n _ => [n] | _ => [])
  let derived ← collectDerived e
  let text? ← ppSmall e 300 300
  return ({ goal?, headKind, head?, lambdaBinders?, args, usedFVars, constants := #[]
            size, text?, derived }, heads, consts)

def constInfoOf (n : Name) : MetaM ConstInfo := do
  let ci ← getConstInfo n
  let ty := ci.type
  let tyStr ← ppE ty
  let binders ← forallTelescope ty fun xs _ => xs.mapM fun x => do
    let d ← x.fvarId!.getDecl
    return ((displayName d.userName), binderStr d.binderInfo, ← ppE d.type)
  return { type := tyStr, binders }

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

/-- Exactly what the language server does for `$/lean/plainGoal` / interactive goals:
render goals in the before (resp. after) mctx, then diff in the after mctx. -/
def diffOf (ci : ContextInfo) (ti : TacticInfo) : IO Diff := do
  let ciAfter := { ci with mctx := ti.mctxAfter }
  let side (useAfter : Bool) : IO (Array GoalDiff) := do
    let ci' := if useAfter then ciAfter else { ci with mctx := ti.mctxBefore }
    let gs := List.toArray <| if useAfter then ti.goalsAfter else ti.goalsBefore
    let igs ← ci'.runMetaM {} (do return (⟨← gs.mapM Widget.goalToInteractive⟩ : Widget.InteractiveGoals))
    let igs ← ciAfter.runMetaM {} (do
      try Widget.diffInteractiveGoals useAfter ti igs catch _ => return igs)
    return igs.goals.map goalDiffOf
  return { before := ← side false, after := ← side true }

/-! ## Steps -/

structure Replace where
  newFVar : String
  oldFVar : String
  basis : String        -- proofTerm / fvarAlias / sameName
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

abbrev M := StateT St IO

def fresh : M Nat := modifyGet fun s => (s.nextId, { s with nextId := s.nextId + 1 })

/-- Anatomies are stored once: wrapper nodes around a tactic assign the same term. -/
def registerAnatomy (a : Anatomy) (consts : Array String) : M Nat := do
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

def goalsIn (ci : ContextInfo) (mctx : MetavarContext) (gs : List MVarId) : M (Array String) := do
  let tagged := (← get).tagged
  let rs ← liftM <| { ci with mctx }.runMetaM {} (gs.toArray.mapM (goalOf · tagged))
  rs.mapM fun (g, hs) => registerGoal g hs

def registerConsts (ci : ContextInfo) (ns : List Name) : M Unit := do
  for n in ns do
    unless (← get).consts.contains (toString n) do
      let info ← liftM <| ci.runMetaM {} (try some <$> constInfoOf n catch _ => pure none)
      if let some info := info then
        modify fun s => { s with consts := s.consts.insert (toString n) info }

/-- Context passed down the tree. -/
structure Down where
  parent : Option Nat := none
  parentTactic : Option Nat := none
  depth : Nat := 0
  wantTopTerm : Bool := false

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
      let dropped := ti.goalsBefore.filter (fun g => !ti.goalsAfter.contains g && !isAssigned g)
      let produced := ti.goalsAfter.filter (fun g => !ti.goalsBefore.contains g)
      -- anatomy: each assigned goal's term, instantiated in this step's own mctxAfter
      let ciA := { ci with mctx := ti.mctxAfter }
      let anas ← liftM <| ciA.runMetaM {} <| assigned.toArray.mapM fun g => do
        let some decl := (← getMCtx).findDecl? g | return none
        withLCtx (← sanitized decl.lctx) decl.localInstances do
          some <$> anatomyOf (mkMVar g) produced (some (toString g.name))
      let anas := anas.filterMap (fun x => x)
      for (_, hc, _) in anas do registerConsts ci hc
      let anatomy := anas.map (·.1)
      let anatomyIds ← anas.mapM fun (a, _, cs) => registerAnatomy a cs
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
        let gone := goneF.filter fun (f, _) => fromTerm.contains (toString f.name)
        if !gone.isEmpty then
          for (of, _) in gone do
            reps := reps.push { newFVar := nfs, oldFVar := toString of.name, basis := "proofTerm", heuristic := false }
        else if let some a := aliases.find? (·.id == nfs) then
          reps := reps.push { newFVar := nfs, oldFVar := a.baseId, basis := "fvarAlias", heuristic := false }
        else if let some (of, _) := goneF.find? (fun (_, n) => n == nn) then
          -- what the infoview's own diff (`diffHypothesesBundle`) does: same name, new fvar
          reps := reps.push { newFVar := nfs, oldFVar := toString of.name, basis := "sameName", heuristic := true }
      -- the infoview's goal diff, deduplicated across nodes with the same goal lists
      let changed := ti.goalsBefore != ti.goalsAfter
      let diff? ← if !changed then pure none else do
        let key := s!"{ti.goalsBefore.map (·.name)}|{ti.goalsAfter.map (·.name)}"
        match (← get).diffKeys[key]? with
        | some i => pure (some i)
        | none =>
          let df ← liftM <| diffOf ci ti
          let i := (← get).diffs.size
          modify fun s => { s with diffs := s.diffs.push df, diffKeys := s.diffKeys.insert key i }
          pure (some i)
      modify fun s => { s with tactics := s.tactics.push {
        id, parentId := d.parent, parentTacticId := d.parentTactic, depth := d.depth
        range := r, original := isOriginalStx ti.stx
        kind := toString ti.stx.getKind, elaborator := toString ti.elaborator
        goalsBefore := gb, goalsAfter := ga
        assigned := assigned.toArray.map (toString ·.name)
        dropped := dropped.toArray.map (toString ·.name)
        produced := produced.toArray.map (toString ·.name)
        anatomy := anatomyIds, replaces := reps, diff? } }
      let d' := { parent := some id, parentTactic := some id, depth := d.depth + 1
                  wantTopTerm := termTakingTactics.contains ti.stx.getKind }
      for c in children do walk ci d' c
    | .ofTermInfo te =>
      let k := te.stx.getKind
      let emit := (d.wantTopTerm || structuralTermKinds.contains k) && !te.isBinder
      let r := stxRange? fm te.stx
      let key := (r.map (·.sb) |>.getD 0, r.map (·.eb) |>.getD 0, toString k)
      if emit && !(← get).seenTerm.contains key && r.isSome then
        let id ← fresh
        let (et, ty, hd, hs, ana) ← ci.runMetaM te.lctx do
          let san ← sanitized te.lctx
          withLCtx san {} do
            let et ← te.expectedType?.mapM ppE
            let e ← instantiateMVars te.expr
            let ty ← try some <$> (ppE (← inferType e)) catch _ => pure none
            let hd := (e.consumeMData.getAppFn.constName?).map toString
            let hs ← hypsOf te.lctx san
            -- keep the holes the source wrote (`?_`, `by …` blocks: synthetic-opaque mvars) as
            -- holes, instead of showing what later filled them
            let mctx0 ← getMCtx
            let holes := (te.expr.collectMVars {}).result.filter fun m =>
              (mctx0.findDecl? m).any (·.kind.isSyntheticOpaque)
            modifyMCtx fun mctx => holes.foldl (init := mctx) fun mctx m =>
              { mctx with eAssignment := mctx.eAssignment.erase m, dAssignment := mctx.dAssignment.erase m }
            let ana ← anatomyOf te.expr [] none (rawArgs? := some te.expr.consumeMData.getAppArgs)
            return (et, ty, hd, hs, ana)
        registerConsts ci ana.2.1
        let anaId ← registerAnatomy ana.1 ana.2.2
        let ov ← registerHyps hs
        modify fun s => { s with seenTerm := s.seenTerm.insert key, terms := s.terms.push {
          id, parentId := d.parent, parentTacticId := d.parentTactic
          range := r, original := isOriginalStx te.stx
          kind := toString k, elaborator := toString te.elaborator
          expectedType := et, type := ty, headConst := hd, ctx := hs.map (·.1)
          ctxOverrides? := if ov.isEmpty then none else some ov, anatomy := anaId } }
        let d' := { d with parent := some id, wantTopTerm := structuralTermKinds.contains k }
        for c in children do walk ci d' c
      else
        for c in children do walk ci d c
    | _ => for c in children do walk ci d c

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
  deriving ToJson

def declKind (env : Environment) (c : ConstantInfo) : String :=
  if isStructure env c.name then "structure"
  else if isClass env c.name then "class"
  else if Meta.isInstanceCore env c.name then "instance"
  else match c with
    | .thmInfo _ => "theorem" | .defnInfo _ => "def" | .axiomInfo _ => "axiom"
    | .opaqueInfo _ => "opaque" | .quotInfo _ => "quot" | .inductInfo _ => "inductive"
    | .ctorInfo _ => "constructor" | .recInfo _ => "recursor"

/-! ## Main -/

structure Message' where
  severity : String
  pos : Array Nat               -- [line, col]
  text : String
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

def run (path : System.FilePath) (tagged : Bool) : IO (String × String) := do
  let input ← IO.FS.readFile path
  let inputCtx := Parser.mkInputContext input path.toString
  let (header, parserState, messages) ← Parser.parseHeader inputCtx
  let opts : Options := ({} : Options) |>.set `Elab.async false |>.set `maxHeartbeats (400000 : Nat)
  let (env, messages) ← processHeader header opts messages inputCtx (trustLevel := 1024)
    (mainModule := `VLeanExtractTarget)
  let cmdState := { Command.mkState env messages opts with infoState.enabled := true }
  let s ← IO.processCommands inputCtx parserState cmdState
  let finalEnv := s.commandState.env
  let trees := s.commandState.infoState.trees.toArray
  let (_, st) ← (trees.forM (walk none {})).run { tagged }
  let tactics := markReaderLevel st.tactics
  let nOverrides := st.goals.fold (init := 0) (fun n _ g => n + (g.hypOverrides?.map (·.size) |>.getD 0))
    + st.terms.foldl (init := 0) (fun n t => n + (t.ctxOverrides?.map (·.size) |>.getD 0))
  let fm := inputCtx.fileMap
  let mut decls := #[]
  let cmdCtxs : Array (Option Range × CommandContextInfo) := trees.filterMap fun
    | .context (.commandCtx cci) (.node i _) => some (stxRange? fm i.stx, cci)
    | _ => none
  for ac in ← finalEnv.getLocalConstantInfos do
    let c := ac.toConstantInfo
    if c.name.isInternalDetail || isAuxRecursor finalEnv c.name || isNoConfusion finalEnv c.name then
      continue
    let some ranges ← (findDeclarationRanges? c.name : CoreM _).run'
        { fileName := path.toString, fileMap := fm } { env := finalEnv } |>.toBaseIO
        |> fun x => do match ← x with | .ok r => pure r | .error _ => pure none
      | continue
    let r := mkRange fm (fm.ofPosition ranges.range.pos) (fm.ofPosition ranges.range.endPos)
    let cci := (cmdCtxs.find? fun (cr, _) => match cr with
      | some cr => cr.sb ≤ r.sb && r.eb ≤ cr.eb
      | none => false).map (·.2)
    let ci : ContextInfo := match cci with
      | some cci => { cci with env := finalEnv, mctx := {} }
      | none => { env := finalEnv, fileMap := fm, options := opts, currNamespace := .anonymous
                  openDecls := [], ngen := {} }
    let ty ← ci.runMetaM {} (do return toString (← ppExpr c.type))
    let sortNames (ns : Array Name) := ns.map toString |>.qsort (· < ·)
    decls := decls.push {
      name := toString c.name, kind := declKind finalEnv c, range := some r, type := ty
      -- `allowOpaque`: without it `value?` returns none for theorems
      valueConstants := sortNames ((c.value? (allowOpaque := true)).map (·.getUsedConstants) |>.getD #[])
      typeConstants := sortNames c.type.getUsedConstants : Decl }
  let msgs ← s.commandState.messages.toArray.mapM fun m => do
    return { severity := match m.severity with
               | .error => "error" | .warning => "warning" | .information => "info"
             pos := #[m.pos.line, m.pos.column], text := (← m.data.toString) : Message' }
  let json := render [
    ("schema", toJson "vlean-spike/2"),
    ("file", toJson path.toString), ("leanVersion", toJson Lean.versionString),
    ("source", toJson input),
    ("stats", Json.mkObj [("goals", toJson st.goals.size), ("hyps", toJson st.hyps.size),
       ("goalVariants", toJson st.goalVariants), ("hypOverrides", toJson nOverrides),
       ("tacticSteps", toJson tactics.size), ("termSteps", toJson st.terms.size),
       ("diffs", toJson st.diffs.size), ("anatomies", toJson st.anatomies.size)]),
    ("declarations", toJson decls), ("messages", toJson msgs),
    ("goals", tableJson st.goals), ("hyps", tableJson st.hyps), ("constants", tableJson st.consts),
    ("fvarAliases", toJson st.aliases), ("diffs", toJson st.diffs),
    ("constantNames", toJson st.constNames), ("anatomies", toJson st.anatomies),
    ("tacticSteps", toJson tactics), ("termSteps", toJson st.terms)]
  let summary := s!"{decls.size} decls, {tactics.size} tactic steps, {st.terms.size} term steps, {st.goals.size} goals ({st.goalVariants} variants), {st.hyps.size} hyps ({nOverrides} overrides), {st.diffs.size} diffs, {msgs.size} messages"
  let summary := if msgs.any (·.severity == "error") then "ERRORS; " ++ summary else summary
  return (json, summary)

end VLean

unsafe def main (args : List String) : IO UInt32 := do
  let tagged := !args.contains "--no-tagged"
  match args.filter (· != "--no-tagged") with
  | [inp] | [inp, _] =>
    initSearchPath (← findSysroot)
    enableInitializersExecution
    let (json, summary) ← VLean.run inp tagged
    match args.filter (· != "--no-tagged") with
    | [_, o] => IO.FS.writeFile o json; IO.eprintln s!"wrote {o}: {summary}"
    | _ => IO.print json
    return if summary.startsWith "ERRORS" then 2 else 0
  | _ =>
    IO.eprintln "usage: lake exe extract <file.lean> [out.json] [--no-tagged]"
    return 1
