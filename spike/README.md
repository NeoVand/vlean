# Extraction spike: Lean elaboration data as JSON

A Lean metaprogram (`Extract.lean`) elaborates a `.lean` file with Lean's own frontend, walks
the InfoTrees Lean records, and writes JSON: declarations, every tactic step with its goals
before and after, and selected term-level steps. Every string is printed by Lean's `ppExpr`
in the local and metavariable context recorded for that node. Nothing is reconstructed.

## Pinned versions

| What | Version |
|---|---|
| Lean | `leanprover/lean4:v4.36.0` (`lean-toolchain`) |
| Mathlib | tag `v4.36.0`, commit `fc4f59e577feb1a4956671bc04ac18aaaf8cd842` (`lake-manifest.json`) |

Why the stable tag: on 2026-12-03 the newest Mathlib tags were `v4.36.0` (stable) and
`v4.37.0-rc2`. A tag is reproducible and its cache is guaranteed to exist. Master moves daily.
`v4.36.0` set up without problems (no build from source, cache complete).

## Reproduce from a clean machine

```bash
cd spike
./setup.sh            # elan + toolchain + Mathlib cache + build; idempotent
export PATH="$HOME/.elan/bin:$PATH"
lake exe extract Bench/Euclid.lean      out/Euclid.json
lake exe extract Bench/TacticHeavy.lean out/TacticHeavy.json
lake exe extract Bench/AIGenerated.lean out/AIGenerated.json
```

Optional checks (Python 3, no dependencies):

```bash
python3 tools/dump.py out/Euclid.json --terms --anatomy   # human-readable steps and goals
python3 tools/check_links.py out/TacticHeavy.json           # do the ids link up?
```

`lake exe extract FILE` with no second argument prints the JSON to stdout. The exit code is
2 if Lean reported an error in the file. Options:

| Option | Effect |
|---|---|
| `--no-tagged` | no `targetSpans` and no typed spans (`targetTerms`, `typeTerms`, `valueTerms`) |
| `--type-depth N` | typed spans carry the type of subterms nested at most N deep (default 8) |
| `--no-goal-skeleton` | no `targetSkeleton` on goals (declarations keep theirs) |
| `--tower` | per declaration, what it stands on (`tower`, see below); loads the imports a second time |
| `--decl NAME` | repeatable; elaborate the whole file, but write steps, goals, hypotheses, anatomies, declarations and messages only for the commands defining these declarations (comments: those inside them, plus every module doc) |

Environment: `VLEAN_PROFILE=1` prints where the time went; `VLEAN_NOCACHE=1` turns off the
print caches (same output, slower; used to check that caching changes nothing).

## Files

| Path | What |
|---|---|
| `lakefile.toml`, `lean-toolchain`, `lake-manifest.json` | Lake project, pinned |
| `setup.sh` | setup from a clean machine, exactly as tested |
| `Extract.lean` | the extractor (`lake exe extract`) |
| `Bench/Euclid.lean` | Mathlib's `Nat.exists_infinite_primes` (term mode) plus its tactic-mode corollary, verbatim |
| `Bench/TacticHeavy.lean` | Mathlib's Schröder-Bernstein proof (`schroeder_bernstein_of_rel`), verbatim |
| `Bench/AIGenerated.lean` | DeepSeek-Prover-V2's proof of miniF2F `induction_sumkexp3eqsumksq` (sum of cubes) |
| `out/*.json` | extractor output per benchmark |
| `out/Euclid.txt` | `tools/dump.py --terms --anatomy` rendering of `out/Euclid.json` |
| `tools/dump.py`, `tools/check_links.py` | reading aids, not part of the extraction |
| `tools/gallery.py` | extracts the welcome-page gallery into `out/gallery/` (`index.json` lists it) |
| `out/gallery/*.json` | famous proofs from Mathlib and its Archive, with `--tower` and `--decl` |

## JSON schema (brief): `vlean-spike/3`, compact

Each goal, hypothesis, constant signature and step anatomy is stored once, in a table; steps
refer to it by id. One table entry or array element per line.

```text
{ schema: "vlean-spike/3", file, leanVersion,
  source        the whole input file; every `range` slices it (`source[sb:eb]` as UTF-8 bytes)
  selected?     the `--decl` names, if any
  stats         counts (termsMismatched: renderings where the tagged printer, which the typed
                spans index, printed differently from the plain one; then the tagged text is
                given as targetTermsText / typeTermsText / valueTermsText. Seen only in Vitali:
                96 cases, `IsClosed[inst] s` in plain printing, `IsClosed s` in the infoview)
  declarations: [ { name, kind, range, type, valueConstants[], typeConstants[],
                    doc?, skeleton?, tower? } ]
  messages:     [ { severity, pos: [line, col], text } ]     -- errors, warnings, linter output
  comments:     [ { range, kind, text } ]   kind: line (--), block (/- -/), doc (/-- -/),
                moduleDoc (/-! -/); text without delimiters. Read from the syntax: whitespace
                trivia of the tokens, and the docComment / moduleDoc nodes, so nothing inside a
                string or char literal is reported
  goals:        { key: Goal }       key = mvar id, or "mvarId#k" if the same mvar was later
                                    rendered differently (in practice: its case tag changed)
  hyps:         { fvarId: Hyp }
  constants:    { name: { type, binders: [[name, binderInfo, type]], kind, doc?, module? } }
                -- heads of anatomies, and every constant named in a typed span
                -- kind: theorem / definition / axiom / opaque / quot / inductive / structure /
                --   class / constructor / recursor / projection / instance
                -- module absent: declared in this file
  constantNames:[ name ]            -- anatomy `constants` are indices into this list
  anatomies:    [ Anatomy ]
  diffs:        [ Diff ]
  fvarAliases:  [ { id, baseId, userName } ]   -- Lean's FVarAliasInfo nodes, as recorded
  tacticSteps:  [ TacticStep ]
  termSteps:    [ TermStep ] }

Range = [startLine, startCol, startByte, stopLine, stopCol, stopByte]
        lines 1-based; columns 0-based in Unicode codepoints; bytes 0-based UTF-8 offsets

Goal = { mvarId, caseTag?, type, hyps: [fvarId],
         hypOverrides?: [ { fvarId, userName } | { fvarId, hyp: Hyp } ],
                  -- where this goal displays a hypothesis differently from the `hyps` table
                  -- (in practice only the name: `n✝` once a later `n` shadows it)
         targetSpans?: [ { s, e, tag } ],    -- ppExprTagged: [s, e) codepoint offsets into
                                             -- `type`, tag = SubExpr.Pos of that subterm
         targetTerms?: [ Term ], targetTermsText?,  -- what every printed piece of `type` is
         targetSkeleton?: Skeleton }         -- absent if the target is a single leaf
Hyp  = { userName (as the infoview shows it, ✝ for inaccessible or shadowed), inaccessible,
         type, value? (let only), isProp, isInstImplicit, isImplementationDetail, isAuxDecl,
         typeTerms?: [ Term ], valueTerms?: [ Term ], typeTermsText?, valueTermsText? }

Term = { s, e, k, ref?, head?, type? }   -- one tagged piece of a printed formula, outer first;
         [s, e) codepoint offsets into the printed text. k:
         fvar   a hypothesis or variable of the context: ref = its id in `hyps`
         bound  a variable bound inside the formula (∀, ∃, fun, ∑ ...): ref = its name
         const  ref = full constant name (in `constants`)
         lit    numeric or string literal (`2` is `OfNat.ofNat 2`; its type says ℕ or ℝ)
         sort   Prop, Type u
         mvar   an open metavariable: ref = its id
         sub    compound subterm: head = its head constant, if any (`∣` is Dvd.dvd)
         type = the subterm's type, printed, for bound/lit/mvar/sub nested at most
         --type-depth deep

Skeleton -- the logical shape of a proposition, read off the connectives Lean prints; leaves
         -- are printed text; no definition is unfolded
  { k: "forall",  binders: [ { name, type, binder, prop, bound? } ], body }
  { k: "implies", premises: [ Skeleton ], body }     -- non-dependent propositional ∀
  { k: "exists",  binders: [ { name, type, prop, bound? } ], body }   -- nested ∃ merged
  { k: "and" | "or", args: [ Skeleton ] }           -- flattened as printed (a ∧ b ∧ c)
  { k: "iff", args: [a, b] }   { k: "not", arg }   { k: "leaf", text }
  bound: the binder predicate Lean prints in the binder, `∀ x ∈ s, …`, `∃ n > 0, …`
         (x ∈ s, x ∉ s, <, ≤, >, ≥, ≠, ⊆, ⊂, ⊇, ⊃ with the bound variable on the left)

Tower (`--tower`) = { all: T, statement: T }   -- statement: theorems' proofs not followed
  T = { total, theorems, definitions, other, axioms: [name], layers,
        areas: [[area, count]] }   -- everything reachable through types and values, the
        declaration itself included (as in tools/Tower.lean); layers = longest dependency
        chain counted in constants; area = first two module components (Mathlib.Topology),
        Init/Std/Lean = "Lean core", declarations of this file = "this file"

TacticStep  -- one per TacticInfo node of the InfoTree, nested ones included, in pre-order
  id, parentId, parentTacticId, depth, range, original, kind, elaborator
  goalsBefore[], goalsAfter[]   goal keys
  assigned[]      goalsBefore mvar ids assigned in the after-state (worked on)
  dropped[]       goalsBefore ids missing from goalsAfter but still unassigned (focusing)
  produced[]      goalsAfter ids not in goalsBefore
  anatomy[]       one anatomy index per assigned goal
  replaces[]      [ { newFVar, oldFVar, basis, heuristic } ]   see below
  diff?           index into `diffs`, for nodes whose goal list changed
  isSeqItem       original node whose parent tactic node is tacticSeq1Indented/Bracketed
  isContainer     has a seq item among its descendants

Anatomy  -- the term assigned to a goal, instantiated in the step's own mctxAfter, with
         -- delayed assignments expanded where their goal is already solved, so open goals
         -- show up as holes
  goal?          the assigned goal (tactic steps)
  headKind       const / fvar / mvar / lambda / let / proj / lit / sort / forall / other
  head?          constant name, fvar id, or (mvar) the goal it stands for;
                 headKind `bound` (inside a breakdown): a variable bound in the term, by name
  lambdaBinders?
  args[]         { idx, binder (explicit/implicit/instImplicit/strictImplicit/unknown),
                   kind: newGoal | hole | hyp | bound | term, ref? (mvar or fvar id),
                   text? (pretty-printed if size ≤ 400, truncated), size,
                   goals? fvars? (what a term argument contains),
                   head? headKind? args? (explicit term arguments, broken down 3 levels deep)
                   lambda? body? (for functions) }
                 args are omitted for terms over 5000 objects (automation)
  usedFVars[]    every local the term reads
  constants[]    indices into constantNames
  size           structurally distinct subterms (the term as a maximally shared DAG)
  text?          the whole term, if small
  derived[]      { newFVar, fromFVars[] }: a new hypothesis introduced through a delayed
                 assignment whose value is built from these fvars (read from the term)

replaces.basis   proofTerm   new hypothesis's value built from the vanished one (`derived`)
                 fvarAlias   Lean recorded an FVarAliasInfo
                 sameName    vanished and new hypothesis share a name (heuristic: true); this
                             is exactly what the infoview's own diff (`diffHypothesesBundle`) does

Diff = { before: [GoalDiff], after: [GoalDiff] }   -- the infoview's own goal diff
GoalDiff = { mvarId, inserted?, removed?, type, spans: [{s, e, tag}],
             hyps: [ { fvarIds, names, inserted?, removed?, type, spans } ] }   (marked only)
           tag: wasChanged / wasInserted / wasDeleted (after), willChange / ... (before)

TermStep -- TermInfo of structural terms (have, let, fun, ⟨..⟩, show, suffices, by, match,
         -- calc), their direct sub-terms, and the top-level term of exact, refine, apply, ...
  id, parentId, parentTacticId, range, original, kind, elaborator
  expectedType, type, headConst
  ctx[], ctxOverrides?    local context (fvar ids into `hyps`)
  anatomy                 index; `?_` and `by` holes in the source stay holes
```

Ids: `mvarId` and `fvarId` are Lean's internal unique names (`_uniq.N`). They are
deterministic for a given file and toolchain (two runs give byte-identical JSON), not stable
across edits or Lean versions.

## Measurements (this container: 4 cores, 15 GB RAM)

Setup, tested with an empty `HOME` (no elan, no toolchain, no Mathlib cache) on a copy of
`spike/` without `.lake`: `./setup.sh` took **2 min 5 s** wall (toolchain download, cloning
Mathlib and 8 dependencies, downloading and unpacking 9117 cache files, building the extractor
and the three benchmarks). The JSON produced there was byte-identical to `out/`: ids are
deterministic for a given file and toolchain.
Disk: `spike/.lake` 7.6 GB (Mathlib and dependency sources plus prebuilt oleans), toolchain
in `~/.elan` 3.1 GB, Mathlib download cache `~/.cache/mathlib` 0.5 GB.

Extraction (`lake exe extract`, warm file cache; peak RSS of the process tree). Schema 2 is
the compact schema with anatomy, diffs and tagged targets; schema 1 was the first version.

| File | Imports | Tactic steps | Term steps | JSON (schema 1 → 2) | gzip | Wall (1 → 2) | Peak RSS | Plain `lean` |
|---|---|---|---|---|---|---|---|---|
| Euclid | one Mathlib module | 36 | 33 | 0.10 → 0.07 MB | 9 KB | 1.8 → 1.6 s | 1.6 GB | 1.3 s |
| TacticHeavy | one Mathlib module | 434 | 115 | 4.7 → 0.53 MB | 42 KB | 6.6 → 7.2 s | 1.7 GB | 1.5 s |
| AIGenerated | `import Mathlib` | 627 | 141 | 3.8 → 0.69 MB | 53 KB | 12.9 → 17.0 s | 6.6 GB | 4.9 s |

Memory is dominated by loading the imported `.olean` files (full `import Mathlib` costs about
6.5 GB of RSS with or without the extractor). Extraction overhead is the pretty-printing of
every goal at every node, and Mathlib tactics running in the interpreter (the extractor
binary links only Lean core, so Mathlib tactic code is interpreted, not native).

## What the InfoTree looks like (short version)

See the spike report for the full list. The points a renderer must handle:

* Most TacticInfo nodes are plumbing. `rw [a]` alone yields about 20 nodes (macro expansion to
  `rewrite` plus a `with_reducible rfl` attempt anchored on the `]` token). Filter on
  `original`, `kind` and nesting; never on range alone, since many nodes share a range.
* `original` is not enough: some macro-generated nodes carry original positions (the `]` rfl
  node, the per-rule `null` nodes of `rw`, the per-name `ident` nodes of `intro x y`).
* `have h : T := by tac` expands to `focus (refine (have h : T := ?body; ?_); case body => tac)`,
  so the nested proof sits about 10 synthetic levels below the `have` node.
* `t1 <;> t2` elaborates `t2` once per goal: the same source range appears several times
  with different goals. A tactic that never ran (e.g. `ring` after `rw` already closed the
  goal) has no node at all.
* Term-mode proofs have no tactic nodes. Euclid's main proof appears only as term steps.
* `calc` steps after the first have synthetic ranges spanning the whole `calc`.
* `simp` does not record its lemmas, but the term it assigned (anatomy `constants`) names them.
  `grind` hides its proof in auxiliary `_proof_N` lemmas.
* A goal's case tag can change after the goal is created (`case body =>` clears it), so the
  same mvar id can need two renderings (`goals` keys `id#1`).
* Shadowed names: the infoview shows an older `n` as `n✝` once a newer `n` exists, so a
  hypothesis's displayed name depends on the goal (`hypOverrides`).
* Lean records no link between a hypothesis and its rewritten version. `rw … at h` leaves
  one in the proof term (`replaces`, basis proofTerm); `subst`, `rcases` and `ring_nf at`
  do not, and the infoview itself matches by name.
