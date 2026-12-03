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
python3 tools/dump.py out/Euclid.json --terms   # human-readable steps and goals
python3 tools/check_links.py out/TacticHeavy.json  # do mvar/fvar ids link up?
```

`lake exe extract FILE` with no second argument prints the JSON to stdout. The exit code is
2 if Lean reported an error in the file.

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
| `out/Euclid.txt` | `tools/dump.py --terms` rendering of `out/Euclid.json` |
| `tools/dump.py`, `tools/check_links.py` | reading aids, not part of the extraction |

## JSON schema (brief)

```text
{ file, leanVersion,
  declarations: [ { name, kind, range, type, valueConstants[], typeConstants[] } ],
  tacticSteps:  [ TacticStep ],
  termSteps:    [ TermStep ],
  messages:     [ { severity, pos, text } ] }      -- errors, warnings and linter output

Range = { start: Pos, stop: Pos }
Pos   = { line (1-based), col (0-based, Unicode codepoints), byte (0-based UTF-8 offset) }

TacticStep  -- one per TacticInfo node of the InfoTree, nested ones included, in pre-order
  id                 unique within the file; shared id space with termSteps
  parentId           nearest emitted ancestor (tactic or term step), or null
  parentTacticId     nearest TacticInfo ancestor, or null
  depth              TacticInfo nesting depth
  range, text        source range and the exact source text of that range
  original           false if the syntax is synthetic (produced by a macro expansion)
  kind, elaborator   syntax node kind, and the elaborator that ran
  goalsBefore[], goalsAfter[]   Goal
  assigned[]         goalsBefore mvar ids that are assigned in the after-state (worked on)
  dropped[]          goalsBefore ids missing from goalsAfter but still unassigned (focusing)
  produced[]         goalsAfter ids not in goalsBefore
  assignedConstants[]  constants in the term this step assigned to its goals (unsolved
                       subgoals left as metavariables). For simp this exposes the lemmas used.

Goal = { mvarId, caseTag (null if none), type, hyps: [Hyp] }
Hyp  = { fvarId, userName (inaccessible names end in ✝), inaccessible, type, value (let only),
         isProp, isInstImplicit, isImplementationDetail, isAuxDecl }

TermStep  -- TermInfo of structural terms: have, let, fun, ⟨..⟩, show, suffices, by, match,
          -- calc; the direct sub-terms of those (a have's type and value, a fun's body);
          -- and the top-level term argument of exact, refine, apply, have, obtain, rcases,
          -- set, use, calc, ...
  id, parentId, parentTacticId, range, original, text, kind, elaborator
  expectedType, type   pretty-printed (null if unavailable)
  headConst            head constant of the elaborated term, if it is a constant application
  hyps[]               the local context the term was elaborated in (same Hyp shape)
```

Ids: `mvarId` and `fvarId` are Lean's internal unique names (`_uniq.N`), stable within one
extraction run and unique within a file. They are not stable across runs or Lean versions.

## Measurements (this container: 4 cores, 15 GB RAM)

Setup, tested with an empty `HOME` (no elan, no toolchain, no Mathlib cache) on a copy of
`spike/` without `.lake`: `./setup.sh` took **2 min 5 s** wall (toolchain download, cloning
Mathlib and 8 dependencies, downloading and unpacking 9117 cache files, building the extractor
and the three benchmarks). The JSON produced there was byte-identical to `out/`: ids are
deterministic for a given file and toolchain.
Disk: `spike/.lake` 7.6 GB (Mathlib and dependency sources plus prebuilt oleans), toolchain
in `~/.elan` 3.1 GB, Mathlib download cache `~/.cache/mathlib` 0.5 GB.

Extraction (`lake exe extract`, warm file cache; peak RSS of the process tree):

| File | Imports | Tactic steps | Term steps | JSON | Wall | Peak RSS | Plain `lean` on same file |
|---|---|---|---|---|---|---|---|
| Euclid | one Mathlib module | 36 | 33 | 0.1 MB | 1.8 s | 1.6 GB | 1.3 s, 1.6 GB |
| TacticHeavy | one Mathlib module | 434 | 115 | 4.7 MB | 6.6 s | 1.7 GB | 1.5 s, 1.6 GB |
| AIGenerated | `import Mathlib` | 627 | 141 | 3.8 MB | 12.9 s | 6.6 GB | 4.9 s, 6.5 GB |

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
* `simp` does not record its lemmas, but the term it assigned (`assignedConstants`) names them.
  `grind` hides its proof in auxiliary `_proof_N` lemmas.
