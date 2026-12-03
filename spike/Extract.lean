/-
Visual Lean extraction spike.

Usage (from `spike/`):  lake exe extract <file.lean> [out.json]

Elaborates <file.lean> with Lean's own frontend in the project's environment
(LEAN_PATH as set by `lake exe`), then walks the resulting InfoTrees and writes
JSON with: declarations, every TacticInfo node ("tactic steps"), and the
TermInfo of selected structural terms ("term steps"). Nothing is
reconstructed: every string is produced by `ppExpr` in the local context and
metavariable context that Lean recorded for that node.
-/
import Lean

open Lean Elab Meta

namespace VLean

/-! ## Positions -/

structure Pos where
  line : Nat      -- 1-based
  col : Nat       -- 0-based, in Unicode codepoints (Lean's `Position.column`)
  byte : Nat      -- 0-based UTF-8 byte offset into the file
  deriving ToJson

structure Range where
  start : Pos
  stop : Pos
  deriving ToJson

def mkPos (fm : FileMap) (p : String.Pos.Raw) : Pos :=
  let q := fm.toPosition p
  { line := q.line, col := q.column, byte := p.byteIdx }

/-- Range of a syntax node, including synthetic positions. -/
def stxRange? (fm : FileMap) (stx : Syntax) : Option Range := do
  let s ← stx.getPos? (canonicalOnly := false)
  let e ← stx.getTailPos? (canonicalOnly := false)
  return { start := mkPos fm s, stop := mkPos fm e }

def isOriginalStx (stx : Syntax) : Bool :=
  match stx.getHeadInfo with
  | .original .. => true
  | _ => false

/-! ## Goals and hypotheses -/

structure Hyp where
  fvarId : String
  userName : String         -- as displayed: inaccessible names get a trailing `✝`
  inaccessible : Bool       -- the name carries macro scopes (hygiene)
  type : String
  value? : Option String    -- let-value, if any
  isProp : Bool
  isInstImplicit : Bool
  isImplementationDetail : Bool   -- includes auxiliary declarations (recursive self-reference)
  isAuxDecl : Bool
  deriving ToJson

structure Goal where
  mvarId : String
  caseTag : Option String   -- user-facing case tag (`case h.left => ...`)
  type : String
  hyps : Array Hyp
  deriving ToJson

def displayName (n : Name) : String × Bool :=
  if n.hasMacroScopes then (toString n.eraseMacroScopes ++ "✝", true)
  else (toString n, false)

def ppE (e : Expr) : MetaM String := do
  return toString (← ppExpr (← instantiateMVars e))

def hypsOf (lctx : LocalContext) : MetaM (Array Hyp) := do
  let mut out := #[]
  for d? in lctx.decls do
    let some d := d? | continue
    let (nm, inacc) := displayName d.userName
    let ty ← instantiateMVars d.type
    let isProp ← try Meta.isProp ty catch _ => pure false
    out := out.push {
      fvarId := toString d.fvarId.name
      userName := nm, inaccessible := inacc
      type := ← ppE ty
      value? := ← d.value?.mapM ppE
      isProp
      isInstImplicit := d.binderInfo.isInstImplicit
      isImplementationDetail := d.isImplementationDetail
      isAuxDecl := d.isAuxDecl }
  return out

def goalOf (g : MVarId) : MetaM Goal := do
  let some decl := (← getMCtx).findDecl? g
    | return { mvarId := toString g.name, caseTag := none, type := "<unknown mvar>", hyps := #[] }
  withLCtx decl.lctx decl.localInstances do
    let tag := if decl.userName.isAnonymous then none else some (displayName decl.userName).1
    return { mvarId := toString g.name, caseTag := tag
             type := ← ppE decl.type, hyps := ← hypsOf decl.lctx }

def goalsIn (ci : ContextInfo) (mctx : MetavarContext) (gs : List MVarId) : IO (Array Goal) :=
  { ci with mctx }.runMetaM {} (gs.toArray.mapM goalOf)

/-- Constants occurring in the term that the tactic assigned to each goal it assigned
(read from `mctxAfter`, unassigned subgoals left as mvars). -/
def assignedConsts (ci : ContextInfo) (ti : TacticInfo) (assigned : List MVarId) :
    IO (Array String) :=
  { ci with mctx := ti.mctxAfter }.runMetaM {} do
    let mut acc : NameSet := {}
    for g in assigned do
      let v ← instantiateMVars (mkMVar g)
      for c in v.getUsedConstants do acc := acc.insert c
    return acc.toArray.map toString |>.qsort (· < ·)

/-! ## Steps -/

structure TacticStep where
  id : Nat
  parentId : Option Nat          -- nearest emitted ancestor (tactic or term step)
  parentTacticId : Option Nat    -- nearest TacticInfo ancestor
  depth : Nat                    -- TacticInfo nesting depth
  range : Option Range
  original : Bool                -- false if the syntax is synthetic (from a macro expansion)
  text : String                  -- exact source text of the range
  kind : String                  -- syntax node kind
  elaborator : String
  goalsBefore : Array Goal
  goalsAfter : Array Goal
  assigned : Array String        -- goalsBefore ids that are assigned in mctxAfter (worked on)
  dropped : Array String         -- goalsBefore ids absent from goalsAfter yet still unassigned
                                 -- (hidden by focusing, e.g. `·`, `case`, `focus`)
  produced : Array String        -- mvar ids in goalsAfter but not in goalsBefore
  assignedConstants : Array String
  deriving ToJson

structure TermStep where
  id : Nat
  parentId : Option Nat
  parentTacticId : Option Nat
  range : Option Range
  original : Bool
  text : String
  kind : String
  elaborator : String
  expectedType : Option String
  type : Option String
  headConst : Option String
  hyps : Array Hyp               -- local context in which the term was elaborated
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

structure St where
  nextId : Nat := 0
  tactics : Array TacticStep := #[]
  terms : Array TermStep := #[]
  /-- ranges of term steps already emitted (dedupe: elaborators often record several TermInfos
  for the same syntax, e.g. after coercion/postponement). -/
  seenTerm : Std.HashSet (Nat × Nat × String) := {}

abbrev M := StateT St IO

def fresh : M Nat := modifyGet fun s => (s.nextId, { s with nextId := s.nextId + 1 })

def srcText (input : String) (r? : Option Range) : String :=
  match r? with
  | some r => String.Pos.Raw.extract input ⟨r.start.byte⟩ ⟨r.stop.byte⟩
  | none => ""

/-- Context passed down the tree. -/
structure Down where
  parent : Option Nat := none
  parentTactic : Option Nat := none
  depth : Nat := 0
  /-- inside a term-taking tactic, report the first TermInfo below it -/
  wantTopTerm : Bool := false

partial def walk (input : String) (ctx? : Option ContextInfo) (d : Down) : InfoTree → M Unit
  | .context pci t => walk input (pci.mergeIntoOuter? ctx?) d t
  | .hole _ => pure ()
  | .node info children => do
    let some ci := ctx? | return
    let fm := ci.fileMap
    match info with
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
      let ac ← assignedConsts ci ti assigned
      modify fun s => { s with tactics := s.tactics.push {
        id, parentId := d.parent, parentTacticId := d.parentTactic, depth := d.depth
        range := r, original := isOriginalStx ti.stx, text := srcText input r
        kind := toString ti.stx.getKind, elaborator := toString ti.elaborator
        goalsBefore := gb, goalsAfter := ga
        assigned := assigned.toArray.map (toString ·.name)
        dropped := dropped.toArray.map (toString ·.name)
        produced := produced.toArray.map (toString ·.name)
        assignedConstants := ac } }
      let d' := { parent := some id, parentTactic := some id, depth := d.depth + 1
                  wantTopTerm := termTakingTactics.contains ti.stx.getKind }
      for c in children do walk input ci d' c
    | .ofTermInfo te =>
      let k := te.stx.getKind
      let emit := (d.wantTopTerm || structuralTermKinds.contains k) && !te.isBinder
      let r := stxRange? fm te.stx
      let key := (r.map (·.start.byte) |>.getD 0, r.map (·.stop.byte) |>.getD 0, toString k)
      if emit && !(← get).seenTerm.contains key && r.isSome then
        let id ← fresh
        let (et, ty, hd, hs) ← ci.runMetaM te.lctx do
          let et ← te.expectedType?.mapM ppE
          let e ← instantiateMVars te.expr
          let ty ← try some <$> (ppE (← inferType e)) catch _ => pure none
          let hd := (e.consumeMData.getAppFn.constName?).map toString
          let hs ← hypsOf te.lctx
          return (et, ty, hd, hs)
        modify fun s => { s with seenTerm := s.seenTerm.insert key, terms := s.terms.push {
          id, parentId := d.parent, parentTacticId := d.parentTactic
          range := r, original := isOriginalStx te.stx, text := srcText input r
          kind := toString k, elaborator := toString te.elaborator
          expectedType := et, type := ty, headConst := hd, hyps := hs } }
        -- children of a structural term (the type and value of a `have`, the body of a `fun`, ...)
        -- get their own top-level term reported
        let d' := { d with parent := some id, wantTopTerm := structuralTermKinds.contains k }
        for c in children do walk input ci d' c
      else
        for c in children do walk input ci d c
    | _ => for c in children do walk input ci d c

/-! ## Declarations -/

structure Decl where
  name : String
  kind : String
  range : Option Range
  type : String
  valueConstants : Array String   -- constants referenced directly by the value (proof term)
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
  pos : Pos
  text : String
  deriving ToJson

structure Output where
  file : String
  leanVersion : String
  declarations : Array Decl
  tacticSteps : Array TacticStep
  termSteps : Array TermStep
  messages : Array Message'
  deriving ToJson

def run (path : System.FilePath) : IO Output := do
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
  -- steps
  let (_, st) ← (trees.forM (walk input none {})).run {}
  -- declarations: constants added by this file that have a source range in it
  let fm := inputCtx.fileMap
  let mut decls := #[]
  -- a ContextInfo for pretty-printing declaration types: take namespace/open decls from
  -- the command tree whose range contains the declaration (falls back to root)
  let cmdCtxs : Array (Option Range × CommandContextInfo) := trees.filterMap fun
    | .context (.commandCtx cci) t@(.node i _) => some (stxRange? fm i.stx, cci)
    | _ => none
  for ac in ← finalEnv.getLocalConstantInfos do
    let c := ac.toConstantInfo
    if c.name.isInternalDetail || isAuxRecursor finalEnv c.name || isNoConfusion finalEnv c.name then
      continue
    let some ranges ← (findDeclarationRanges? c.name : CoreM _).run'
        { fileName := path.toString, fileMap := fm } { env := finalEnv } |>.toBaseIO
        |> fun x => do match ← x with | .ok r => pure r | .error _ => pure none
      | continue
    let r : Range := { start := mkPos fm (fm.ofPosition ranges.range.pos)
                       stop := mkPos fm (fm.ofPosition ranges.range.endPos) }
    let cci := (cmdCtxs.find? fun (cr, _) => match cr with
      | some cr => cr.start.byte ≤ r.start.byte && r.stop.byte ≤ cr.stop.byte
      | none => false).map (·.2)
    let ci : ContextInfo := match cci with
      | some cci => { cci with env := finalEnv, mctx := {} }
      | none => { env := finalEnv, fileMap := fm, options := opts, currNamespace := .anonymous
                  openDecls := [], ngen := {} }
    let ty ← ci.runMetaM {} (do return toString (← ppExpr c.type))
    let sortNames (ns : Array Name) := ns.map toString |>.qsort (· < ·)
    decls := decls.push {
      name := toString c.name, kind := declKind finalEnv c, range := some r, type := ty
      -- `allowOpaque`: without it `value?` returns none for theorems, hiding every proof's dependencies
      valueConstants := sortNames ((c.value? (allowOpaque := true)).map (·.getUsedConstants) |>.getD #[])
      typeConstants := sortNames c.type.getUsedConstants }
  let msgs ← s.commandState.messages.toArray.mapM fun m => do
    return { severity := match m.severity with
               | .error => "error" | .warning => "warning" | .information => "info"
             pos := mkPos fm (fm.ofPosition m.pos), text := (← m.data.toString) : Message' }
  return { file := path.toString, leanVersion := Lean.versionString
           declarations := decls, tacticSteps := st.tactics, termSteps := st.terms
           messages := msgs }

end VLean

unsafe def main (args : List String) : IO UInt32 := do
  match args with
  | [inp] | [inp, _] =>
    initSearchPath (← findSysroot)
    enableInitializersExecution
    let out ← VLean.run inp
    let json := (toJson out).pretty
    match args with
    | [_, o] => IO.FS.writeFile o json; IO.eprintln s!"wrote {o}: {out.declarations.size} decls, {out.tacticSteps.size} tactic steps, {out.termSteps.size} term steps, {out.messages.size} messages"
    | _ => IO.println json
    return if out.messages.any (·.severity == "error") then 2 else 0
  | _ =>
    IO.eprintln "usage: lake exe extract <file.lean> [out.json]"
    return 1
