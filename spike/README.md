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

Environment: `VLEAN_PROFILE=1` prints where the time went (and the peak of our own memory);
`VLEAN_NOCACHE=1` turns off the print caches (slower; used to check what caching changes);
`VLEAN_ELIM_LOG=<file>` appends why a step has no `elim`, and per `slotsFrom: target` case
whether its goal matched; `VLEAN_INFOVIEW_CHECK=1` compares every stored goal with the
infoview's (see "One printer"); `VLEAN_EXTRACT_BIN=<path>` makes `tools/gallery.py` run that
binary (through `lake env`) instead of `lake exe extract`, so that editing `Extract.lean`
during a long run does not rebuild it halfway.

Function application (round 10c). A function is printed the way the file writes it. From the
file's elaboration (`sourceForms`) every application the author wrote is counted per constant:
function form (`c a`, `Nat.sqrt x`, `@c …`: the head an identifier resolving to `c`) or the dot
(`e.c`, `x.c a` with `x` a local, `e |>.c`). Not counted: a mention of `c` not applied, `match`
patterns, structure projections (which the option does not change), syntax a macro made. A
constant written in function form more often than with the dot is printed `c a` at every
application of it, in every string of the file (goals, hypotheses, terms, library statements);
every other constant keeps Lean's default. Both are Lean's own printing: the option
`pp.fieldNotation.generalized` is set to false at those positions only, through the
delaborator's per-position options (`functionFormPositions`, `delabForm`). A file with no
function-form constant, and any expression that mentions none, prints exactly as Lean's default.
Patterns of a `match` printed inside a term are delaborated from the matcher's alternatives, not
at positions of the term, so they keep Lean's default. `VLEAN_DOT_FORM=1`: Lean's default
everywhere; `VLEAN_FUNCTION_FORM=1`: `f x` everywhere (round 10). `VLEAN_INFOVIEW_CHECK=1`
prints in the dot form, since the infoview has no per-position rule: the check then compares
everything else (context, caches) with Lean, and `VLEAN_NOCACHE=1` checks that the rule's prints
are cached exactly.

```
sourceForms: { constant: { function, dot, functionDefaultDot, dotDefaultDot, printed } }
  -- (round 10c) the applications the file writes, per form; of each, how many Lean's default
  -- would print with the dot (`fieldNotationCandidate?`); printed: "function" or "default"
```

## Files

| Path | What |
|---|---|
| `lakefile.toml`, `lean-toolchain`, `lake-manifest.json` | Lake project, pinned |
| `setup.sh` | setup from a clean machine, exactly as tested |
| `Extract.lean` | the extractor (`lake exe extract`) |
| `Bench/Euclid.lean` | Mathlib's `Nat.exists_infinite_primes` (term mode) plus its tactic-mode corollary, verbatim |
| `Bench/TacticHeavy.lean` | Mathlib's Schröder-Bernstein proof (`schroeder_bernstein_of_rel`), verbatim |
| `Bench/AIGenerated.lean` | DeepSeek-Prover-V2's proof of miniF2F `induction_sumkexp3eqsumksq` (sum of cubes) |
| `Bench/Kinds.lean` | Lean that is not a proof: one of each kind of declaration (original, round 8; see "Declarations that are not proofs"); round 9b adds `#eval`, `#check`, `#print` lines before `end Kinds` |
| `Bench/Large.lean` | DeepSeek-Prover-V2's 2,108-line proof of miniF2F `aime_1984_p7`, verbatim (not in `Bench.lean`: it takes 75 s to compile; its JSON, 32 MB, is not in `out/`) |
| `out/*.json` | extractor output per benchmark |
| `out/Euclid.txt` | `tools/dump.py --terms --anatomy` rendering of `out/Euclid.json` |
| `tools/dump.py`, `tools/check_links.py` | reading aids, not part of the extraction |
| `tools/gallery.py` | extracts the welcome-page gallery into `../app/static/data/gallery/` (`index.json` lists it) |
| `../app/static/data/gallery/*.json` | famous proofs from Mathlib and its Archive, with `--tower` and `--decl` |
| `../app/static/data/books/mil/` | second shelf: nine sections of Mathematics in Lean, text and solutions files (`tools/gallery.py --mil`; `NOTICE`, `LICENSE`) |

## JSON schema (brief): `vlean-spike/3`, compact

Each goal, hypothesis, constant signature and step anatomy is stored once, in a table; steps
refer to it by id. One table entry or array element per line.

```text
{ schema: "vlean-spike/3", file, leanVersion,
  source        the whole input file; every `range` slices it (`source[sb:eb]` as UTF-8 bytes)
  selected?     the `--decl` names, if any
  stats         counts. termsMismatched is an assertion and is always 0: every stored
                formula is the text of the tagged printer (`Widget.ppExprTagged`, the infoview's),
                run in its own context with that context's local instances, and its `…Terms`
                and `…Spans` index that same string (tools/check_links.py fails otherwise).
                No `…TermsText` field is written any more
  declarations: [ { name, kind, range, type, valueConstants[], typeConstants[],
                    doc?, skeleton?, tower?, namedConstants[], sorry?, isProof } ]
                isProof: the declaration's type is a proposition, so its value is a proof
                (theorems, most examples, an instance of a Prop-valued class); false for a
                `def`, `abbrev`, `structure`, an instance of a data class, a `def` whose
                value is a predicate (`FnUb : (ℝ → ℝ) → ℝ → Prop`)
                kind: theorem / def / … / example. An `example` has no name in Lean; it is
                listed as name "example@LINE" (its first line), kind "example", with its range,
                its statement as `type` (its own binders and the `variable`s it uses, as a ∀),
                valueConstants / typeConstants / skeleton / namedConstants as for the others;
                no doc, no tower
                sorry: true when the value contains `sorry` (`sorryAx`), absent otherwise; the
                "declaration uses `sorry`" warning is in `messages` as usual, and the step that
                wrote `sorry` is an ordinary tactic step (kind Lean.Parser.Tactic.tacticSorry) or
                term step whose anatomy head is `sorryAx`
                namedConstants: every constant an identifier inside the declaration's text
                (statement and body) resolves to, the declaration itself left out; see
                TacticStep.namedConstants
  messages:     [ { severity, pos: [line, col], endPos?: [line, col], text } ]   -- errors,
                warnings, linter output, `#eval` / `#check` output; endPos where Lean has one
  commands:     [ { kind, range, term?, constants?, messages: [index] } ]   (round 9b) the
                commands that are not declarations, in source order: every command whose first
                token starts with `#` (`#eval`, `#check`, `#reduce`, `#print`, `#synth`, …, by
                syntax kind, `Lean.Parser.Command.eval`). term: the first argument the info
                tree elaborated (`sumTo 4`; `#print sumTo`'s `sumTo`), printed as a formula
                (text, spans, terms) in the command's context; constants: those it mentions;
                messages: indices into `messages` of those inside the command's range (an
                `#eval`'s result is its message)
  comments:     [ { range, kind, text } ]   kind: line (--), block (/- -/), doc (/-- -/),
                moduleDoc (/-! -/); text without delimiters. Read from the syntax: whitespace
                trivia of the tokens, and the docComment / moduleDoc nodes, so nothing inside a
                string or char literal is reported
  goals:        { key: Goal }       key = mvar id, or "mvarId#k" if the same mvar was later
                                    rendered differently (in practice: its case tag changed)
  hyps:         { fvarId: Hyp }
  constants:    { name: { type, typeSpans?, typeTerms?, binders: [[name, binderInfo, type]], kind,
                          doc?, module? } }
                -- typeSpans / typeTerms (round 11): the pieces of `type`, as a goal's
                --   targetSpans / targetTerms are of its `type` (the same printer, the same
                --   text), when the statement qualifies (see "Statement pieces" below). The
                --   constants they name are not added to this table (that would be a
                --   closure over the library); the binders' types stay text
                -- every constant an anatomy uses (its `constants`, not only its heads), every
                -- constant named in a typed span, and every `impl`
                -- doc: a `module` file's exported view of its imports carries no docstrings,
                --   so they are read from the full import (as for kinds)
                -- kind: theorem / definition / axiom / opaque / quot / inductive / structure /
                --   class / constructor / recursor / projection / instance
                -- module absent: declared in this file
                -- also an entry for every axiom a declaration's tower reaches
                --   (tower.all.axioms: propext, Classical.choice, Quot.sound, sorryAx, …),
                --   with its docstring
                -- type and binders of a constant from the library: printed in the scope of
                --   the file where it is first used (namespace, opens, notation), as the goal
                --   beside it (round 10c; `VLEAN_LIBRARY_SCOPE=1` opens the constant's own
                --   namespace as well, round 10b)
  constantNames:[ name ]            -- anatomy `constants` are indices into this list; also
                                    -- holds every namedConstants entry

Auxiliary constants. The elaborator makes constants of its own: `foo._simp_1` (a simp lemma
restated), `foo._proof_1` (an abstracted proof), `foo.match_1` (a compiled match), `foo.eq_1`,
`_abel_N`, `omega_N`, … A term that came from `simp [bar]` mentions `foo._simp_1`, not `bar`.
Wherever constants are collected (valueConstants, typeConstants, anatomy constants and heads,
term-step headConst, the constants table, towers, namedConstants) an auxiliary constant is
replaced by the non-auxiliary constants its own type and value mention, transitively (its value
read from the full import when the file's view hides it). The test is Lean's own:
`(privateToUserName n).isInternalDetail`: a name component starting with `_`, a numeric one,
or a last component `eq_N`, `match_N`, `proof_N`, `omega_N`. An anatomy head that is
auxiliary has headKind `aux` and no head; in towers auxiliary constants are not counted (what
they stand on is). Private declarations of the file (`_private.<module>.0.foo` inside Lean)
are written as `foo`. Not touched: `elaborator` names of steps, which are names of Lean's
own tactic code (`Lean.Parser.Tactic._aux_Init_Tactics___macroRules_…`,
`_private.Lean.Elab.Tactic.Induction.0.…evalInduction`), not constants of the proof
  anatomies:    [ Anatomy ]
  diffs:        [ Diff ]
  fvarAliases:  [ { id, baseId, userName } ]   -- Lean's FVarAliasInfo nodes, as recorded
  tacticSteps:  [ TacticStep ]
  termSteps:    [ TermStep ]            -- (round 10c) the body of every declaration written
                                        -- as a term (`:= t`) is a root term step whatever its
                                        -- kind (`f a b`, `f <| g x`, `h.trans h₂`, a name),
                                        -- with the anatomy a term after `exact` has
  placeholders: [ { range, term, type, typeSpans?, typeTerms?, isProof, filled, parent, parentTactic } ]
                                        -- (round 10c) every `_`
                                        -- the source writes as a term (not a binder, not in a
                                        -- `match` pattern), sorted by position: term is what
                                        -- Lean put there (printed, with terms; null for a
                                        -- proof, whose type says what it proves), type its type,
                                        -- filled false if it is still a metavariable; parent the
                                        -- nearest step above (`holes` is another table: the
                                        -- holes of a step's shape key)
  tactics:      { kind: TacticDoc }     -- one entry per distinct tacticSteps[].kind, keyed as
                                        -- written there; also the `altOf` target of each
  syntaxDocs:   { kind: SyntaxDoc }     -- one entry per distinct termSteps[].kind
  props:        [ Relation ]            -- the statements of written proof nodes (Anatomy
                                        -- propRel / expectedRel), and (round 11) of every
                                        -- proof node (propAt / expectedAt), stored once
}

SyntaxDoc -- Lean's documentation of a term syntax kind (`⟨…⟩`, `fun`, `<|`, `calc`, …)
  name?, nameSource?  the kind's first token in the `term` category's parser tables, read as
              Lean's `firstTacticTokens` reads them for tactics (nameSource "firstToken";
              `⟨` for the anonymous constructor, `<|` for the pipe). Absent when the kind has
              no leading or trailing token (application, identifier)
  doc?, docOf?  `findDocString?` on the kind (builtin docstrings included; for a `module`
              file, the full import's), verbatim; docOf the declaration it was read from (the
              kind itself). An entry without doc: Lean has no docstring for the kind

TacticDoc -- what Lean itself records about a tactic syntax kind (Lean.Parser.Tactic.Doc,
          -- Lean.Elab.Tactic.Doc in the pinned toolchain); nothing composed by us
  tactic      false for kinds outside the `tactic` category (the structural nodes of a tactic
              block: null, «;», tacticSeq1Indented, byTactic, calcSteps, …); such an entry has
              no other field
  name?       the name the user types, as Lean's tactic documentation shows it
              (allTacticDocs): a custom name registered for the kind (nameSource "custom"),
              else the first token of its syntax as `firstTacticTokens` reads it from the
              parser tables (nameSource "firstToken")
  altOf?      the kind is declared (`tactic_alt`) an alternative form of this tactic
  doc?        `findDocString?`, as the editor's hover shows it: the canonical tactic's
              docstring, verbatim markdown, followed by its `tactic_extension` texts and
              recommended spellings, manual links resolved; read from the full import for a
              `module` file. docOf = the kind whose docstring it is (the kind, or altOf)
  tags?       tactic tags of the canonical kind (`register_tactic_tag`)

Range = [startLine, startCol, startByte, stopLine, stopCol, stopByte]
        lines 1-based; columns 0-based in Unicode codepoints; bytes 0-based UTF-8 offsets

Goal = { mvarId, caseTag?, type, hyps: [fvarId],
         hypOverrides?: [ { fvarId, userName } | { fvarId, hyp: Hyp } ],
                  -- where this goal displays a hypothesis differently from the `hyps` table
                  -- (in practice only the name: `n✝` once a later `n` shadows it)
         targetSpans?: [ { s, e, tag } ],    -- ppExprTagged: [s, e) codepoint offsets into
                                             -- `type`, tag = SubExpr.Pos of that subterm
         targetTerms?: [ Term ],             -- what every printed piece of `type` is
         targetSkeleton?: Skeleton }         -- absent if the target is a single leaf
Hyp  = { userName (as the infoview shows it, ✝ for inaccessible or shadowed), inaccessible,
         type, value? (let only), isProp, isInstImplicit, isImplementationDetail, isAuxDecl,
         typeTerms?: [ Term ], valueTerms?: [ Term ],
         isLet?: true }  -- a `let` (an `ldecl` that is not `nondep`; `set`, `intro` of a let,
                         -- term-mode `let`): it always has `value` and `valueTerms`, in goals
                         -- and term-step contexts alike (one path, `hypOf`, prints both). A
                         -- `have` is a `nondep` ldecl: no value, as in the infoview

Term = { s, e, k, ref?, head?, type?, impl? }  -- one tagged piece of a printed formula, outer first;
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
         impl = for a sub with head HDiv.hDiv, HSub.hSub or HMod.hMod at type ℕ or ℤ: the
         function that computes it, found by unfolding instances (`HDiv.hDiv` → `Div.div` →
         …) until the head is no longer a projection. In v4.36: ℕ `/` Nat.div, `-` Nat.sub,
         `%` Nat.mod; ℤ `/` Int.ediv, `-` Int.sub, `%` Int.emod. ℤ division is Euclidean
         (`Int.ediv`): `⌊x / y⌋` for y > 0, `⌈x / y⌉` for y < 0, so `-7 / 2 = -4`; x / 0 = 0

Skeleton -- the logical shape of a proposition, read off the connectives Lean prints; leaves
         -- are printed text; no definition is unfolded
         Since round 8 a skeleton is a view of the statement's one printed text (`type`): it is
         read from the tagged print's positions, not printed again. Every node the print shows
         has `range: [s, e)`, codepoint offsets into `type` (parentheses around the whole
         node left out); a leaf's `text` is `type[s:e]` (kept for the readers of round 7).
         Binder names are the printer's (`a_1 b_1` where it renames), so no `✝` appears that
         the print lacks. A binder's `type` (and `bound`) is a string, as in round 7; beside it
         `typeRange: [s, e)` (`boundRange`) into `type` where the print shows it, or, when
         the print hides it (`∃ h, …` does not print `h`'s type), `typeTerms` (`boundTerms`):
         the text printed on its own in the printer's context at that binder. (Additive: a
         reader of round 7 sees the same JSON types.) Binders printed as one group
         (`{n m : ℕ}`) share the one printed type's range. The printer annotates a binder's
         *name* with a position that is not the binder's subterm (`∀ {n m : ℕ} {s : …}`: the
         name `s` carries `/0`, which is `n`'s type); such annotations (a variable at a
         position where the term has no variable or a different free one) are not taken as
         prints of their position. As a guard, every text taken from a range is compared with
         the type printed on its own, up to whitespace and the printer's renames (`x✝`, `a_1`);
         where they differ the on-its-own print is used, and the extractor prints the count
         ("skeleton: N binder types not found at their range"; `VLEAN_SKEL_DEBUG=1` lists them). `nameShown: false` on
         a binder whose name the node's print does not show (`[Fact p]`, `∃ (_ : a ∈ s)`).
         Leaves are read in the print's order; a leaf whose position the printer gave to a
         piece of text before the previous leaf (a notation's own binder) is not taken as its
         print: it is `printed: false`, without a range.
         `printed: false` marks a node whose connective the print does not show (`y ∉ s` is
         `¬ (y ∈ s)`; a `∀`/`∃` the printer folded into other notation): that node keeps the
         round 7 reading, has a range only if the subterm has one, and its leaves' texts are
         printed on their own. The extractor prints how many nodes are so marked.
         tools/check_links.py: leaves in order are substrings of `type` at their ranges, and
         every binder name of a printed node occurs in `type` (unless `nameShown: false`), a
         binder `type` / `bound` is a string equal to `type` at its `…Range`, or has `…Terms`
         (inside a `printed: false` node binders are read as in round 7: a string only); a
         `typeRange` follows a `:` and closes its binder group (never on a name or a bound);
         binders sharing a `typeRange` are neighbours of one binder kind and one type.
  { k: "forall",  binders: [ { name, type, typeRange? | typeTerms?, binder, prop,
                                bound?, boundRange? | boundTerms?, nameShown? } ], body }
  { k: "implies", premises: [ Skeleton ], body }     -- non-dependent propositional ∀
  { k: "exists",  binders: [ { name, type, typeRange? | typeTerms?, prop, bound?, … } ], body }   -- nested ∃ merged
  { k: "and" | "or", args: [ Skeleton ] }           -- flattened as printed (a ∧ b ∧ c)
  { k: "iff", args: [a, b] }   { k: "not", arg }   { k: "leaf", text }
  bound: the binder predicate Lean prints in the binder, `∀ x ∈ s, …`, `∃ n > 0, …`
         (x ∈ s, x ∉ s, <, ≤, >, ≥, ≠, ⊆, ⊂, ⊇, ⊃ with the bound variable on the left)

Tower (`--tower`) = { all: T, statement: T }   -- statement: theorems' proofs not followed
  T = { total, theorems, definitions, other, axioms: [name], layers,
        areas: [[area, count]], profile: { areas: [area], rows: [[count]] } }
        axioms: the axioms reached. `sorryAx` is there only when the declaration has `sorry`
        or depends on one in its file that has (checked)
        -- everything reachable through types and values (statement: theorems' values not
        followed), the declaration itself included (as in tools/Tower.lean); area = first two
        module components (Mathlib.Topology), Init/Std/Lean = "Lean core", declarations of
        this file = "this file"
        Layer, exactly: depth(c) = 1 + max depth of the constants c refers to (in its type,
        and in its value as above), 0 for a reference the environment does not have; so a
        constant that refers to nothing has depth 1. depth(c) is the number of constants on
        the longest dependency chain from c down, c included (tools/Tower.lean computes the
        same). layers = depth(declaration). The layer of c is depth(c) - 1: the number of
        constants on the longest chain strictly below c.
        profile.rows[i][j] = how many reachable constants sit at layer i in area
        profile.areas[j] (areas in the order of `areas`). There are `layers` rows, they sum
        to `total`, the declaration alone fills the last row, and column j sums to the count
        of area j (tools/check_links.py checks all four)
  statement.inAll = { rows: [[count]] }   -- the statement placed in the full tower
        The statement's own profile keys depth without proofs, so a theorem met on the way
        sits lower there than in the full tower, and that profile does not nest inside
        all.profile. inAll counts the same constants (the statement closure, proofs not
        followed) at their layer in the full tower (depth computed with proofs), in the
        columns of all.profile.areas: as many rows as all.profile.rows, the cells sum to
        statement.total, the declaration alone fills the last row, and every cell is at most
        the matching cell of all.profile.rows (tools/check_links.py checks all four)

TacticStep  -- one per TacticInfo node of the InfoTree, nested ones included, in pre-order
  id, parentId, parentTacticId, depth, range, original, kind, elaborator
  goalsBefore[], goalsAfter[]   goal keys
  assigned[]      goalsBefore mvar ids assigned in the after-state (worked on)
  dropped[]       goalsBefore ids missing from goalsAfter but still unassigned (focusing:
                  `case`, `·`, `on_goal`, … set goals aside; it is about goals, not hypotheses)
  removed?[]      per goal after: { goal, from, fvars } -- the hypotheses (by id) the goal it
                  comes from had and it no longer has. `from`: the same goal, or the goal before
                  whose assignment contains it (`getMVars`). Implementation details left out;
                  a hypothesis that `replaces` says was replaced by a new one is left out too
  substituted?[]  { goal, fvar, by } | { goal, fvar, byWithheld } -- a variable the step's
                  proof term substitutes away (`subst`, `rfl` patterns, `cases` on an equation):
                  from every `Eq.rec` / `Eq.ndrec` (printed `h ▸ e`) whose equation has the
                  variable alone on one side. `by` is the other side printed (with terms) in the
                  goal after's context. Locals that `revert`/`intro` inside the step remade are
                  traced back through the delayed assignments that link them. Withheld when the
                  term still mentions a local that goal does not have
  produced[]      goalsAfter ids not in goalsBefore
  anatomy[]       one anatomy index per assigned goal
  replaces[]      [ { newFVar, oldFVar, basis, heuristic } ]   see below
  namedConstants[] constants the step's own syntax names: identifiers (original syntax, not
                  binders) that the elaborator resolved to a constant according to the info
                  tree: `exact foo`, `apply foo`, `simp [foo, ← bar, ↓baz]`, `rw [← foo]`,
                  `h.trans` (resolved to `Eq.trans`), generalized field notation on any term
                  (`pp.not_dvd_one` names `Nat.Prime.not_dvd_one`, `(h x).trans_le` names
                  `LT.lt.trans_le`; the field's own constant, read from the info node of the
                  field part, not the head of the application; a projection by number, `h.2`,
                  names nothing, though Lean resolves it to `And.right`), a `with | zero =>` alternative
                  (resolved to `Nat.zero`). The rules of `rw`, `simp_rw`, `nth_rewrite`, … are
                  steps of their own and name their own constants. An identifier inside a term
                  step that is not original syntax counts for the nearest enclosing original
                  step as well. In a tactic `calc` (`have I : … := by calc …`), the names in
                  the written relations land on the `calcSteps` step, the names in a term
                  justification on that justification's term steps (found through `calc`'s
                  `proof` ids), and the `have` row names none of them. Whether or not they end up in the term (`simp only [f_zero]`
                  may leave no trace when the lemma holds by rfl). Innermost step only: an
                  identifier inside a nested `by` or a structural term step belongs to that
                  step. Names the info tree does not resolve are not listed: anything a tactic
                  reads as raw syntax rather than elaborating as a term (see the report for
                  which were checked)
  discarded?      true: an attempt Lean backtracked out of (a failed `first` alternative,
                  a `try` that failed, …). The info tree keeps such attempts, but their work
                  was undone: the outermost tactic node's final metavariable context has lost
                  a goal this step assigned (unassigned again) or produced (not even declared;
                  declarations are only ever removed by restoring a saved state). Descendants
                  inherit it. Also, read from how Lean runs them (Lean/Elab/Tactic/Repeat.lean,
                  BuiltinTactic.lean): the last iteration under `repeat` (`evalRepeat` loops
                  until its body throws, then restores the state), and every alternative of
                  `first` before the last one that has a node (`evalFirst` tries them in
                  order until one succeeds), with their descendants: attempts that failed
                  even when they had assigned nothing. Not detected: an alternative whose
                  assignment was undone and then redone by the next alternative (still
                  assigned at the end)
  directFVars[]   context fvars the step's own term mentions, nested tactic blocks left out:
                  the assigned term instantiated in the step's mctxAfter with the goals of
                  nested blocks left unassigned. A nested block = the first original tactic
                  node, strictly below the step, whose syntax is a tactic sequence, a `by`
                  term, or the bare `by` token (`have h : T := by tac` runs `tac` through a
                  synthetic `case` under it); a step that is itself such a node keeps the
                  chain of block wrappers directly below it (`by` → `tacticSeq` →
                  `tacticSeq1Indented`). For `exact f (by simp [h])`, `h` is not a direct use
                  of the `exact`; for `rw [← hns]`, `hns` is
  namedFVars[]    those of directFVars whose user name is written as an identifier (or the
                  prefix of a dotted one: `hns.symm`) in the step's own syntax, outside nested
                  blocks (for the bare `by` token: the syntax of the block it opens). The
                  others are silent uses: instance arguments, `simp`'s, `omega`'s, `grind`'s
                  and `assumption`'s picks, `this` left implicit. Approximate in one
                  direction: an identifier that names a different, shadowing binder counts
  diff?           index into `diffs`, for nodes whose goal list changed
  closedBy?       { how: "rfl" | "hypothesis", fvar? } on an original rewriting step (`rw`,
                  `rewrite`, `rwa`, `erw`, `nth_rw`, `nth_rewrite`, … , conv `rw` excepted)
                  that closed its goal: the main goal after its last rule (that rule node's
                  first goal) is assigned by the end of the step and not among its goals
                  after. Assigned a hypothesis (the fvar, into `hyps`): `rwa`, through
                  `assumption` at the goal or `closeUsingFVar` (`rwa … at h`, no node of its
                  own); anything else: the `rfl` that `rw` and `rwa` try after the rules
                  (with_reducible rfl: Eq.refl, Iff.refl, HEq.refl, @[refl] lemmas)
  rule?           on a rule node of `rw`, `rewrite`, `rwa`, `nth_rewrite`, `nth_rw`, `erw`,
                  `simp_rw`, `grw`, conv `rw` (the `null` node Lean makes per rule, holding
                  the `rwRule` and its separator): { reversed (`←` written), term (range of
                  the rule's term, without the arrow and the comma) }
  occurrences?    on `nth_rewrite` / `nth_rw`: the occurrence numbers written, [n, …]
  location?       on a step whose syntax has a location clause, whatever the tactic:
                  { hyps: [fvar id], goal, wildcard }. hyps: the written hypotheses resolved
                  as Lean resolves them, by user name in the main goal's context (the latest
                  of that name); goal: `⊢` written; `at *`: wildcard true, goal true, hyps
                  empty. No clause: absent (the goal is meant)
  calc?           on a tactic `calc` (see TermStep.calc)
  elim?           on an original `induction`, `induction'`, `cases`, `cases'`, and an `rcases`
                  / `obtain` that splits a value into two or more cases: the eliminator
                  applied (see Elim below)
  isSeqItem       original node whose parent tactic node is tacticSeq1Indented/Bracketed
  isContainer     has a seq item among its descendants

Anatomy  -- the term assigned to a goal, instantiated in the step's own mctxAfter, with
         -- delayed assignments expanded where their goal is already solved, so open goals
         -- show up as holes
  goal?          the assigned goal (tactic steps)
  headKind       const / fvar / mvar / lambda / let / proj / lit / sort / forall / other
  head?          constant name, fvar id, or (mvar) the goal it stands for;
                 headKind `bound` (inside a breakdown): a variable bound in the term, by name
  lambdaBinders? on a root that is a function applied (`(fun h => …) p`, what `have` and `show`
                 leave): [{ name, type, isProof }] per binder, as on a lambda argument
  args[]         { idx, binder (explicit/implicit/instImplicit/strictImplicit/unknown),
                   kind: newGoal | hole | hyp | bound | term, ref? (mvar or fvar id),
                   text? (pretty-printed if size ≤ 400, truncated), size,
                   goals? fvars? (what a term argument contains),
                   head? headKind? args? (explicit term arguments, broken down 3 levels deep)
                   lambda? body? (for functions),
                   lambdaBinders? [{ name, type, isProof }]: each binder of a function as a
                   hypothesis reads, its type printed in the context of the binders before it
                   (`fun _ hi => …`: x✝ : ℕ, then hi : x✝ ∈ range n, a proof) }
                 args are omitted for terms over 5000 objects (automation)
  usedFVars[]    every local the term reads
  constants[]    indices into constantNames
  size           structurally distinct subterms (the term as a maximally shared DAG)
  text?          the whole term, if small
  derived[]      { newFVar, fromFVars[] }: a new hypothesis introduced through a delayed
                 assignment whose value is built from these fvars (read from the term)
  isProof?, prop?  on the root, on every argument at every depth of the breakdown, and on a
                 lambda's body: isProof true when the term is a proof (its type is a
                 proposition), and prop = that statement, printed in the term's own local
                 context (under the lambda's binders for a body). A plain string: no typed
                 spans. On an argument that is a proof, also expected? = the function's
                 parameter type at that position (instantiated with the arguments before it, then beta-reduced),
                 when it prints differently from prop: what Lean accepted the proof as (by
                 unfolding, coercion, …). In `iff_not_self <| .of_eq <| congrArg (a ∈ ·) ha`,
                 congrArg's argument has prop `(a ∈ f a) = (a ∈ {a | a ∉ f a})` and expected
                 `(a ∈ f a) = (a ∉ f a)`. Implicit arguments are already unified with what was
                 expected, so an application's own prop is in the expected form (Iff.of_eq
                 proves `a ∈ f a ↔ a ∉ f a`)
  propAt?, expectedAt?  (round 11) wherever prop / expected is and the statement qualifies
                 (see "Statement pieces"): an index into `props`, the
                 same statement as a Relation (text byte-identical to prop / expected, with
                 typed spans), printed in the same local context; the root of the anatomy
                 for these spans is the step's context (a lambda's binders are `bound`)
  propRel?, expectedRel?  on written proof nodes: indices into `props`, the same statement
                 (and expected statement) as full Relations with typed spans, printed in the
                 same local context. A written proof node is one whose expression is what a
                 TermInfo node of the author's own syntax inside the step elaborated to
                 (original syntax, in the step's range, not under a nested tactic block of
                 the author's, through the tactic nodes Lean's macros made); a bare
                 hypothesis is not one (its statement is in `hyps`). So `⟨h₁, h₂⟩` counts,
                 and the proof terms Lean generated (a rewrite's motive, `simp`'s, instances)
                 do not. Only in an anatomy with at least two (with one, its statement is the
                 step's own goal or type)

replaces.basis   proofTerm   new hypothesis's value built from the vanished one (`derived`,
                             found by the walk below, or read off the metavariable context
                             without instantiating it: `rw … at h` with later hypotheses
                             reverts them and re-introduces them, and the instantiated term
                             no longer shows `h`'s new value)
                 fvarAlias   Lean recorded an FVarAliasInfo
                 eliminator  case-split copy: `cases n` / `induction n` / `rcases` revert the
                             hypotheses that depend on `n` and re-introduce them in every
                             branch; the new one is the old one with `n` instantiated
                 field       the new hypothesis is a constructor field of the old one, which
                             was the major premise of a recursor or `casesOn` (`obtain h | h
                             := h`). A field is a different fact, not a copy, so such a link
                             is kept only where it confirms a same-name guess
                 binding     the new hypothesis was bound to exactly the old one (revert, then
                             intro)
                 sameName    vanished and new hypothesis share a name (heuristic: true); this
                             is exactly what the infoview's own diff (`diffHypothesesBundle`) does
                 Every basis but sameName is read from Lean's term (heuristic: false). The walk:
                 the step's own term (it stops at goals that descendant steps fill), with
                 arguments applied to lambdas symbolically; at a delayed assignment
                 `?d a₁ … aₖ` (how intro records new hypotheses) each new fvar of ?d is linked
                 to the context fvars aᵢ came from, if they are gone from the goal it lives
                 in. An argument past an eliminator's arity (any constant whose type ends in
                 one of its own binders, the motive, applied) goes to the trailing binders of
                 each minor premise, after the fields: by parametricity in the motive that is
                 the only place it can go. Links whose fvars appear in no goal shown are
                 dropped. A sameName link that some step confirms exactly takes that basis,
                 and so does one that a chain of exact links joins (`rw [a, b] at h`: each
                 rule node replaces h exactly): binding when every link of the chain is one,
                 proofTerm otherwise.
                 The infoview's own diff (`diffHypothesesBundle`) works by name only

Elim -- an eliminator applied, read from the proof term Lean built (the eliminator application
     -- found in the main goal's assignment, through the delayed assignments `intro` and
     -- `generalize` make; its motive; its minor premises) and the goals, never the syntax
     -- (except `using`)
  eliminator     index into constantNames (Nat.rec, Nat.recAux, Nat.casesAuxOn, Nat.recOnMul,
                 Nat.strong_induction_on, Finset.induction_on, List.rec, T.casesOn, …)
  using          a `using` clause is written (outside the alternatives)
  recursive      some case grants an induction hypothesis
  targets[]      per target, in the eliminator's order: { fvar? (a variable: into hyps), text,
                 isProof, terms?, equation? }. `cases h : e`: Lean generalizes `e` to a new
                 variable `x` with `h : e = x` and takes `x` apart; the target is then `e`
                 (text and terms, printed in the goal before) with `equation: "h"`, read from
                 the hypothesis `h : e = x` of a goal in the step's context. No slots anywhere
                 in such an elim (slotsFrom `none`): the claim does not mention `x`
  generalizing[] the arguments past the eliminator's own (Lean reverts them into the motive and
                 re-introduces them in each case) that are variables: written `generalizing`
                 and those Lean added (hypotheses depending on a target)
  slotsFrom      how the slots were found: `motive` (the motive's bound variables) or `target`
                 (`cases x` / `cases' x` on a variable of the context: Lean's motive is then
                 `fun a => x = a → claim` and abstracts nothing; the slots are the positions of
                 the variable itself, by its fvar, in the claim). `target` is used only when
                 every target is a variable of the context, the motive gives no place, and the
                 claim mentions the variable; `rcases` never (its motive has the places)
  slots?         per target, the places the motive abstracts in the goal before, as [s, e]
                 ranges into its printed type (the tagged text, which targetTerms index; each
                 range is one targetTerms entry): the positions (SubExpr.Pos) of the motive's
                 bound variable in its body (slotsFrom `target`: of the variable in the claim),
                 printed as the widest span with that position.
                 Absent when the goal is not the motive's body at the targets
  slotsHidden    places with no printed piece (inside an implicit or instance argument: the
                 `n` of `V n` in the type of a hidden argument)
  cases[]        in the eliminator's order:
    name         the alternative's name (Lean's case tag)
    goal?        the goal the case's proof starts from (key into goals): the first goal, among
                 the step's goals after and those its own alternatives start from, that the
                 goal Lean left after introducing the case's variables leads to
    alternative? the alternative's own tactic step (`| succ n ih => …`)
    values?      per target, what stands in the slot in this case: { text, spans, terms,
                 isProof }, printed in the context right after the case's variables were
                 introduced (`0`, `n + 1`, `a :: as`, `m * n`, `Or.inl h`)
    fields[]     the new variables and proofs the case introduces, in order, without the
                 induction hypotheses (a field that is a proof is a condition: `Nat.Prime p`,
                 `a ∉ s`); hypothesis ids in the case goal's context
    hypotheses[] the induction hypotheses: { fvar, at: [per target: { text, spans, terms,
                 isProof }], binders: the ∀-prefix printed in front of the claim (the
                 eliminator's, `∀ m < n,`, and the generalized hypotheses', `∀ (bs : List ℕ),`)
                 or null, slots?, slotsHidden? (into the hypothesis's printed type, under that
                 prefix) }
    slots?, slotsHidden?  as above, into the case goal's printed type; absent when the goal is
                 not the motive's body at the case's values (Lean cleaned it up in the step).
                 slotsFrom `target`: present only when the case goal is exactly the claim before
                 with the variable replaced by the case's value (instantiated, metadata
                 dropped, compared as expressions), at the same positions
    rewritten?[] slotsFrom `target` only: the hypotheses `cases` rewrote. For each hypothesis
                 of the goal before that mentions the variable: { fvar (its id in the case),
                 from (its id before), slots, slotsHidden }, the case's hypothesis of the same
                 name whose type is exactly the type before with the variable replaced by the
                 case's value (same comparison as for the goal); slots into its printed type
                 (the hyps table's `type`) by the same rule
    rewrittenWithheld?  how many such hypotheses failed the rule (or have no namesake in the
                 case); nothing is given for them
    replacedInStep?  how many of the case's variables Lean replaced in the step itself (they
                 are left out of fields and hypotheses)
  No `elim`: an `rcases` on a proof or a single-constructor value; a target that is a variable
  the step introduces itself with no equation `h : e = x` to read it from; no eliminator found
  in the term.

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
  namedConstants[]        as for tactic steps
  directFVars[], namedFVars[]
                          as for tactic steps: the context fvars the step's term mentions
                          (its anatomy's used fvars), and those written as identifiers in it
  isProof                 its type is a proposition (`{a | a ∉ f a}`, `(a ∈ ·)`: false)
  destructure?            on a `match` step, including the `match` that `let ⟨a, h⟩ := e`,
                          `have ⟨a, h⟩ := e` and `fun ⟨a, h⟩ ↦ …` expand to:
    { discriminants: [ { range?, termStep? } ],   -- what is taken apart; termStep: the term
                                                  -- step for it (its type: what it proves)
      alternatives: [ { patterns: [Range], introduced: [fvarId], rhsRange?, rhs?, rhsTermStep? } ] }
                          rhs: the right-hand side as a step, { table, id } as a calc step's
                          proof: a term step, or (a `by` block) the tactic step of the block.
                          rhsTermStep: the same id when it is a term step (kept for readers of
                          earlier data). Alternatives written directly (`fun | [] => … | a :: as
                          => by …`, a def by equations) expand to a `match` whose right sides
                          Lean wraps in `clear% x; …`: the range is the written side inside.
                          introduced: the pattern's variables, in order, ids into `hyps`
                          (exact: the binders Lean elaborated inside the patterns). One
                          alternative: taking a proof apart (`obtain`). Several: a case split;
                          each alternative's variables and right-hand side are there, but a term
                          match has no goal per alternative (the expected type of the
                          right-hand side's term step is the closest thing). For `fun ⟨a, h⟩`
                          the discriminant is the function's own (unnamed) argument: its range
                          is the pattern's and it has no term step.
                          Pattern sub-terms are not term steps, nor is the scaffolding the
                          `match` elaborator wraps around its own range (`?_` holes, `let_mvar%`,
                          the match elaborated a second time)
  calc?                   on a term-mode `calc` step; on the tactic step of a tactic `calc`:
    { steps: [ { range, proofRange?, proofKind?: "term" | "by",
                 proof?: { table: "termSteps" | "tacticSteps", id },
                 relation?: Relation } ],
      proves?: Relation, expected?: Relation      -- term mode: the type of the block and its
                                                  -- expected type
      goal? }                                     -- tactic mode: the goal key it closes
    range: the step's term as written (`_ ≤ c`); proof: the justification's term step, or the
    tactic step of its `by` block. relation: the statement the step proves, with the `_`
    filled: the expected type Lean elaborated the justification against (for a `by` block:
    its goal). The first step can be a bare term (`calc a` then `_ = b := …`): no proof, no
    relation.
Relation = { text, spans: [Span], terms: [Term], head?, lhs?: [s, e], rhs?: [s, e] }
    text, spans, terms as for a goal target (targetSpans, targetTerms); head: the relation's
    head constant (Eq, LE.le, LT.lt, Iff, …); lhs and rhs: when its last two arguments are
    explicit, their codepoint ranges in text (SubExpr positions /0/1 and /1; the widest span
    with that position, since binder notation such as `∑ p ∈ s, f p` tags the bound variable
    with the side's position too), the one printed first as lhs (`a ∈ s` is
    `Membership.mem s a`); the sign is the text between them. Only for an infix relation: lhs
    starts the text, rhs ends it, and between them is one sign with white space around it
    (`DualBases e ε`, `StrictConcaveOn ℝ s f`: no sides)
```

Index (`tools/gallery.py`, `app/static/data/gallery/index.json`): one entry per gallery
proof. Its `title` is about the theorem, taken from, in order: the title in Mathlib's
`docs/100.yaml` (Freek Wiedijk's 100 theorems) if one of the entry's declarations is listed
there, with its number as `hundred` (titleSource "100"); else the bold lead of the main
declaration's docstring, the text between its first pair of `**` (titleSource "docstring";
the main declaration is the first `--decl`, or the one named in `MAIN` for whole-file
entries); else the first `#` heading of the file's module doc (titleSource "moduleDoc"); else
the first declaration's name (titleSource "name").
`main` is the declaration the title names, `mainSource` how it was chosen: "100" (Mathlib's
`docs/100.yaml` lists it; when it lists several of the entry's declarations, the first it
lists), "100-alias" (the page lists an `alias`; main is the declaration it aliases), "first"
(the first of the entry's `--decl` names), "chosen" (a whole-file entry, chosen by hand in
`MAIN`). `tools/check_links.py index.json` checks that main is one of `names` and its source
one of these.
A file of at most 160 lines (`WHOLE_LINES`) is extracted whole even when its entry names
declarations (round 10: infinitely-many-primes, wilson, schroeder-bernstein); its entry keeps
`main` and `names` and adds `extractedWhole: true`.

Second shelf, Mathematics in Lean (`python3 tools/gallery.py --mil`, into
`app/static/data/books/mil/`). The book's code is Apache 2.0, see `NOTICE` there. To
reproduce: clone https://github.com/leanprover-community/mathematics_in_lean at the commit
named in the index (it states Lean v4.34.0; every selected section compiles unchanged on our
v4.36.0), then

```sh
VLEAN_MIL_REPO=/path/to/clone VLEAN_MIL_BUILD=/path/to/build python3 tools/gallery.py --mil
```

It compiles `MIL/Common.lean` (which every section imports) into `$VLEAN_MIL_BUILD` with our
toolchain, runs nothing else from the clone, and extracts each selected section twice: the
section file (`<slug>.json`: worked examples, and exercises left as `sorry`) and its solutions
file (`<slug>.solutions.json`: the exercises only, solved). Section titles are read from the
book's HTML (`html/C0N_*.html`, the `<h2>` of the section; titleSource "bookHtml"). Index:
`{ book, authors, codeLicense, textLicense, repository, commit, leanToolchain, extractedWith,
entries: [ { slug, chapter, chapterTitle, section, title, titleSource, files: { text,
solutions }, exerciseSolutions } ] }`; each file entry has `file` (path in the book), `json`,
counts (`declarations`, `examples`, `withSorry`, `lines`, `seqItems`, `tacticNodes`,
`termSteps`, `maxHyps`, `errors`), `seconds` and `bytes`. `exerciseSolutions` maps each
declaration of the text file that has `sorry` to the solutions file's declaration that solves
it: same name for named declarations; for `example`s, the solutions-file example with the same
statement (`type`), taken in order.

Ids: `mvarId` and `fvarId` are Lean's internal unique names (`_uniq.N`). They are
deterministic for a given file and toolchain (two runs give byte-identical JSON), not stable
across edits or Lean versions.

## Statement pieces (round 11)

A library statement (a constant's `type`, an anatomy's `prop` / `expected`, a placeholder's
`type`) gets Lean's pieces exactly when its expression holds an application the reader's
typesetter lays out by structure or marks (`laidOutHeads` in Extract.lean, which mirrors
`app/src/lib/derive/pieces.ts`): `HPow.hPow`, `Real.sqrt`, `NNReal.sqrt`, `HDiv.hDiv`,
`Nat.div`, `Int.div`, `Int.ediv`, `Int.emod`, `HSub.hSub` at ℕ, `Nat.sub`, `Finset.sum`,
`Finset.prod`, `abs`, `Int.floor`, `Int.ceil`, `Nat.floor`, `Nat.ceil`, `Nat.choose`,
`Nat.factorial`. A statement that qualifies gets all its pieces, as a goal does; every other
one stays text. `VLEAN_ALL_PIECES=1` gives every statement its pieces (the full form: +54% on
the corpus, against the operator rule's smaller cost; see the measurements).

## Declarations that are not proofs (round 8)

`Bench/Kinds.lean` (original, MIT) has one of each kind: a structural function by cases, one
with `termination_by` / `decreasing_by`, a one-expression `def`, an `abbrev`, an inductive with
a recursive argument, one with its own notation, a structure with data, a law, a default and
`extends`, a class with an instance by fields, an instance by a term, a `deriving` clause, a
`mutual` pair, a `where` helper, theorems by `rw` with equations and by equations, two
`example`s, a `notation` line and a `macro`. tools/check_links.py has named cases for each.

What was there already (round 7):

- a definition by cases is a `match` term step (Lean elaborates `| 0 => … | n + 1 => …` as
  `fun x => match x with …`): `destructure.alternatives` in order, each with its pattern
  ranges, the variables it introduces (`introduced`, ids into `hyps`), its right side's
  range and step;
- `declarations[].kind` (`def`, `structure`, `instance`, `inductive`, `constructor`,
  `recursor`, …; an `abbrev` is a `def`, a class a `structure`), `type`, `isProof`;
- the constructors, recursors and projections as declarations of their own;
- the opening goal's hypotheses carry `isAuxDecl` (the recursive self-reference).

Added, under `declarations[].info` (absent when there is nothing to say):

```text
equations[]       a definition by cases: { range, patterns: [range], rhs: range } in order
                  (from the syntax; the `match` term step has the rest). Round 9b:
                  patternTerms: [formula | null] beside patterns, each pattern as Lean
                  elaborated it (the outermost term node of the info tree at exactly its range,
                  binders included), printed without field notation in the context there:
                  `n + 1` is `Nat.succ n` (head `Nat.succ`, `n` bound, of type ℕ), `a :: as`
                  is `a :: as` (head `List.cons`), a literal its literal, a bare variable or
                  `_` the variable. null when the info tree has no term at that range. A
                  `where` helper's alternatives (`go : … | 0, acc => …`) are not in
                  `equations` (not a `declValEqns`)
recursion?        { kind: structural | wellFounded, block: [names] } from Lean's equation info
                  (`Structural.eqnInfoExt`, `WF.eqnInfoExt`); block: the mutual block or the
                  function alone. Absent: not recursive (a `def` by one expression)
recursiveCalls[]  { range, callee, args: [printed, with terms] }: every application, written in
                  the source, whose head is the auxiliary local standing for a function of the
                  block (`isAuxDecl`): `sumTo n`, `isOdd n`, `go k (acc + (k + 1) ^ 2)`
terminationBy?, decreasingBy?   ranges of those clauses
abbrev?           true for `abbrev`
syntaxCommand?    the parser of a `notation`, `infix` (`mixfix`), `macro`, `syntax` command is a
                  definition; this names the command kind
notation?         (round 9b) for `notation`, `infix`, `infixl`, `infixr`, `prefix`, `postfix`:
                  { symbols: the literal atoms in order as written (`[" ≼ "]`, `["‖", "‖ₜ"]`),
                  kind? (for the mixfix forms: Lean.Parser.Command.infix, …), constants?: the
                  constants the right-hand side names, resolved in the command's scope
                  (namespace, open declarations), head first, each once (`["Kinds.Le3"]`;
                  `["Kinds.Tree.node", "Kinds.Tree.leaf"]`) }. constants is left out when the
                  head is not an identifier naming exactly one constant (a notation variable,
                  `fun`, a literal, an ambiguous name); other identifiers that do not resolve
                  (notation variables, bound names) are skipped. `macro`, `syntax`: nothing
inductive?        { constructors: [ { name, args: [ { name? (only where the source writes
                  one: Lean's names for unnamed arguments carry macro scopes), type (printed,
                  terms), binder, recursive (its type ends in a type of the block),
                  inaccessible (see below) } ],
                  applied: the constructor applied to its parameters and arguments, printed
                  without field notation (round 9b; `Tree.node left value right`,
                  `{ x := x, y := y }`, `Le3.step a✝`), with plain: the same term with all
                  notation off (`pp.notation`, `pp.fieldNotation`, `pp.structureInstances`
                  false), text only (`Point.mk x y`) } ],
                  numParams, numIndices, recursive, mutual, isStructure, isClass,
                  inProp (round 9b: the family's type ends in `Prop`, as `Le3`'s; a
                  universe-polymorphic `Sort u` is not) }

Universes (round 9b): declarations[].universes: [ { name, written } ], the constant's universe
parameters in order (absent when it has none). written: the source has the name in a universe
position (`Type u`, `Sort u`, `.{u}`, a declaration's `foo.{u}`, `universe u`) before the
declaration ends; false: Lean bound it (`Type*`, `Sort*`, `Type _`, a recursor's motive
universe). The printed texts are unchanged (`α : Type u_1`).

Whose name a binder has (round 9b). Every skeleton binder (in printed nodes and in
`printed: false` ones) and every constructor argument has `inaccessible`: true exactly when
Lean made the name up, read from the binder in the term (macro scopes, an inaccessible or an
anonymous name): the `inst` of `[Size α]`, the `a` of `ℕ → ℕ → Prop`. `name` is unchanged (the
printer's). The one test for "did the author write this name" is `inaccessible`. How the others
relate: `nameShown: false` says only that this node's print does not show the name (an
instance binder `[Size α]` is printed without one; a named instance binder `[h : Size α]`
shows its name and is not inaccessible); a `✝` in a printed name (hypotheses, the constants
table's binders) is the printer marking a name you cannot refer to, which is the same thing
for an inaccessible binder, but the skeleton's one print renames instead (`a`, `a_1`), so the
skeleton has no `✝` to test.
structure?        { fields: [ { name, type (at a variable `self`), law (a proposition),
                  default? (the default's value, printed: Lean stores it as `id v`, shown `v`;
                  inherited from a parent without parameters), from? (the parent it comes from) } ],
                  parents: [ { structure, projection, subobject } ] }
instance?         { class, for: the class applied, printed (`Size ℕ`), fields?: [ { name,
                  value (printed, terms, isProof) } ] when the value is the class's constructor
                  applied }
instanceGiven?    fields (`where`), term (`:= ⟨…⟩`), tactic (`:= by …`), deriving (made by a
                  `deriving` clause)
generated?        on an inductive type: { count, names } -- the local constants Lean made at its
                  command (auxiliary ones included: `rec`, `casesOn`, `below`, `brecOn`,
                  `noConfusion`, `injEq`, `sizeOf_spec`, the projections, the derived
                  instances). declarations[].generatedBy names the type on every one of them
                  listed in `declarations`
parameters?       { goal, parameters: [fvar], inScopeOnly: [fvar], bodyIsBy }: in the opening
                  goal (the first `by` block the author wrote inside the declaration; a `by`
                  an attribute elaborates on the same source, as `@[ext]` does for `ext_iff`,
                  is not taken), the hypotheses that are the
                  constant's leading binders, in order (matched by name), and the others: the
                  auxiliary self-reference of a recursive theorem, the pattern variables of an
                  alternative. Not for generated declarations. `bodyIsBy`: the whole body is
                  that `by` (`theorem t : P := by …`), so the goal is the statement with the
                  parameters introduced

Scope (round 9a). Everything printed for a declaration's own statement (`type`, `typeTerms`,
`skeleton`, the `info` prints) is printed in the context of the declaration's command (the
`commandCtx` `ContextInfo` its info tree is wrapped in: namespace, open declarations, options,
and the scoped states of the environment there, so local and scoped notation such as
`local notation "‖" x "‖" => Fintype.card x` or `open Finset` applies as in its goals), over the
file's final environment for the constants. A declaration with a dotted name
(`theorem Nat.Prime.factorization' …`) is elaborated as `namespace Nat.Prime`, `theorem
factorization' …`: its statement is printed in that inner command's context (round 10; with
function application the outer one printed `Nat.factorization p`, its goal `factorization p`). Notation declared later in the file is not in
force (`Le3 n m`, not `n ≼ m`, for `Le3`'s own constructors). The extractor prints
"statements whose body is a `by`: …": the statement against the opening goal, the parameters
introduced by cutting the statement's one print along its skeleton (whole `∀` groups and `→`
premises); a cut inside a binder group or through a node without a range (a non-propositional
`(n : ℕ) → …`) is "not comparable". tools/check_links.py checks the same from the data; a
difference is a failure.
```

`match` term steps add `printedPatterns` per alternative: each pattern as Lean elaborated it,
printed in its own context with terms (`0`, `n.succ` for `n + 1`), or null where no term
node covers it (a variable pattern: see `introduced`).

A rewrite rule naming a definition (`rw [sumTo]`) adds `rule.equations`: the equation lemmas
its proof term uses (`Kinds.sumTo.eq_2`). Lean's records tell this exactly: `rw` with a
definition name rewrites with the definition's equation lemmas, and the one that applied is
in the term.

What Lean does not tell, or we did not take: the pattern of an alternative as a formula
when it is a bare variable (it is a binder); default values of a parent with parameters;
`partial`/`unsafe` definitions as such (no equation info; `recursion` is absent);
which equation an `unfold` or `simp [f]` used is not read (only `rw` rules).

## Shapes (round 8)

For the reader's runs ("188 claims of one shape"): whether two steps are of one shape is
read from Lean's syntax and Lean's resolution of names, not from the text.

```text
TacticStep.shape?          sequence items (isSeqItem): a 12-hex-digit key of the step's syntax
                           tree as written, with holes
TacticStep.alternatives?   [ { group, range, shape } ]  sibling alternatives inside the step's
                           own syntax (nested tactic blocks left out). group:
                           inductionAlt  `| succ n ih => …` of induction / cases / induction'
                           matchAlt      `| p => …` of match (tactic or term inside the step)
                           rcasesAlt     `p | q` of an rcases / obtain / rintro pattern
holes: [ { s, e, k, fvar? } ]   once per file, sorted by position; [s, e) UTF-8 bytes of
                           `source`; k: number | local | new; fvar: the local's id (for
                           local and new, as the info tree gives it). A step's holes are the
                           holes inside its range, in order.
```

The tree is serialised with node kinds and atoms (keywords, punctuation, `←`, `⊢`) verbatim,
whitespace and comments left out, and:

- a number literal (`num`) or decimal literal (`scientific`) is a hole `number`;
- an identifier the elaborator read as a local in scope (a `TermInfo` whose expression is that
  local, not a binder) is a hole `local`, with the local's id;
- an identifier the elaborator read as a binder it made (`TermInfo.isBinder`: `intro x`,
  `obtain ⟨x, hx⟩`, `have h : …`, `fun x =>`, `| succ n ih`) is a hole `new`, with its id;
- an identifier read as a constant is that constant's full name (`Nat.succ_le_of_lt` for
  `succ_le_of_lt` under `open Nat`); two steps naming different lemmas differ;
- any other identifier stays as written.

Where one range is read several times (a step under `<;>` runs on several goals), the first
reading in the info tree is used. Two consecutive siblings with equal keys have the same holes
in the same order, since the kind of every hole is part of the key (tools/check_links.py
tests it for every pair of neighbours).

Edge cases, as decided:

- `this`: an identifier like any other. Where it is read as a local it is a `local` hole;
  `have : p` writes no name, so it has no hole.
- `h.1`, `h.symm`: `h` is the hole (Lean reads the prefix `h` as the local; the info tree has
  a node for it); `.symm` stays as written, and so does `.1` (a field index, not a number).
  A dotted name whose first part is a constant (`Nat.succ_le.mpr`) is the constant's full
  name followed by the rest as written.
- `at h ⊢`: `h` is a `local` hole, `⊢` an atom.
- `simp [foo, h]`: `foo` is its full name, `h` a `local` hole.
- `‹p›`: the brackets are atoms; the type inside is serialised like any term (its locals and
  numbers are holes). The hypothesis it finds is not written, so it is not a hole.
- anonymous-constructor patterns `⟨x, hx⟩`: each name is a `new` hole where the info tree
  records it as a binder; `_` and `-` are atoms; `rfl` in a pattern is as written.
- negative and decimal numbers: `-3` is the atom `-` and a number hole `3`; `2.5` is one
  number hole; `(2 : ℝ)` is a number hole inside a type ascription.
- a local that shadows a constant: what Lean read wins, so it is a `local` hole.
- an identifier resolved to nothing (a case tag in `case succ`, an option or attribute
  name): as written. The alternative's name in `| succ n ih` is never a hole (it is the
  constant if the info tree resolves it, else as written); `n` and `ih` are `new` holes.
- universe names (`Sort u`, `.{u}`) are level syntax, as written. Auto-bound implicits occur
  in signatures, not in steps; where the elaborator reads one as a local it is a hole.

## Measurements (this container: 4 cores, 15 GB RAM)

Setup, tested with an empty `HOME` (no elan, no toolchain, no Mathlib cache) on a copy of
`spike/` without `.lake`: `./setup.sh` took **2 min 5 s** wall (toolchain download, cloning
Mathlib and 8 dependencies, downloading and unpacking 9117 cache files, building the extractor
and the three benchmarks). The JSON produced there was byte-identical to `out/`: ids are
deterministic for a given file and toolchain.
Disk: `spike/.lake` 7.6 GB (Mathlib and dependency sources plus prebuilt oleans), toolchain
in `~/.elan` 3.1 GB, Mathlib download cache `~/.cache/mathlib` 0.5 GB.

Extraction (`lake exe extract`, warm file cache, one process at a time; peak RSS of the
process tree). Schema 2 is the compact schema with anatomy, diffs and tagged targets; schema 1
was the first version; schema 3 adds typed spans, skeletons, comments, docstrings and kinds,
and prints each distinct goal, hypothesis and term once (see "Where the time goes").

| File | Imports | Tactic steps | Term steps | JSON (schema 1 → 2 → 3) | gzip (3) | Wall (1 → 2 → 3) | Peak RSS | Plain `lean` |
|---|---|---|---|---|---|---|---|---|
| Euclid | one Mathlib module | 36 | 33 | 0.10 → 0.07 → 0.08 MB | 12 KB | 1.8 → 1.6 → 2.0 s | 1.6 GB | 1.3 s |
| TacticHeavy | one Mathlib module | 434 | 115 | 4.7 → 0.53 → 0.61 MB | 52 KB | 6.6 → 7.2 → 4.0 s | 1.7 GB | 1.5 s |
| AIGenerated | `import Mathlib` | 627 | 141 | 3.8 → 0.69 → 0.93 MB | 70 KB | 12.9 → 17.0 → 10.7 s | 6.6 GB | 4.9 s |
| Mathlib `NumberTheory/Bertrand.lean` | Mathlib modules | 1,383 | 207 | 2.0 → 2.25 MB | | 43 → 9.0 s | | 3.3 s |
| Mathlib `MeasureTheory/Covering/Vitali.lean` | Mathlib modules | 1,678 | 1,011 | 4.1 → 5.1 MB | | 411* → 60 s | | |
| `Bench/Large.lean` (2,108-line machine proof) | `import Mathlib` | 33,949 | 2,489 | 31.7 MB (schema 3) | | 440 s (elaboration 77 s) | | 75 s |

\* measured while three other extractions ran on the same 4 cores; Bertrand took 136 s that
way and 43 s alone. Peak RSS was not re-measured for schema 3 (`/usr/bin/time` is absent).
`--tower` loads the imports a second time in full (about 4 s and some memory more).

Second round of schema 3 (direct uses, named constants, eliminator links, `discarded`,
auxiliary constants resolved, every used constant in the table with docstrings, `impl`, tower
profiles; all additive): Euclid 0.09 MB; TacticHeavy 0.66 MB, 4.5 s; AIGenerated 1.10 MB,
13.3 s. Gallery (with `--tower` and `--decl`): Bertrand 2.56 MB in 16.2 s, Vitali 2.61 MB in
33.8 s, Sensitivity 4.31 MB in 26.6 s; the 16 entries 17.3 MB in all (15.2 MB before), 191 s
one after another. Most of the growth is the constants table (now every constant a step's
term uses or its text names, with its docstring: Bertrand 199 → 593 entries).
`Bench/Large.lean`: 487 s, 33.2 MB (direct uses 1.4 s and copy links 0.2 s of that).

### Where the time goes (`VLEAN_PROFILE=1`)

Lean's own work is small: on Bertrand, import 1.0 s and elaboration 1.2 to 1.5 s. Under
schema 2 the remaining 35 to 45 s were the extractor's own printing: each of the 1,383 tactic
nodes printed its goals before and after with every hypothesis (2,766 goal renderings for 221
distinct goals, 49,126 `ppExpr` calls: 31 s), recomputed the anatomy of the same term for
every wrapper node (10.5 s, 8 s of it printing small arguments), and re-rendered goals for
Lean's diff (3 s). Schema 3 prints each goal, hypothesis, term and interactive goal once per
distinct key: the instantiated expressions with binder names compared exactly, the displayed
names in the context, the types of the locals mentioned, the open metavariables with their
names and whether those names are still theirs, and the options. Bertrand now spends 5.8 s
in the walk. `VLEAN_NOCACHE=1` turns the caches off; the output is byte-identical with and
without them on the gallery, the book and the three benchmarks (round 8; Vitali differed in
round 7, see "One printer" below).

One meaning change came with the caches: anatomy `size` used to count heap objects
(`numObjs`), which depends on how a term happens to be shared in memory, so a cached term
and a freshly built equal term could differ. `size` now counts structurally distinct
subterms (the term hash-consed). Sizes are smaller, and the size thresholds (400 for an
argument's text, 300 for a term's text, 5000 for an argument breakdown) now admit a few more
texts and breakdowns. Also, the head of a broken-down `fun` body that is a variable bound in
the term itself is now `headKind: bound` with its name, instead of a fresh internal fvar id
that meant nothing and changed with caching.

On the 2,108-line machine proof the walk took 360 to 476 s: 34k tactic nodes whose goals
carry up to 199 hypotheses. Round 7 (output byte-identical on every corpus) brought the file
from 578 s to 233 s:

- The caches live in `initialize` refs. The runtime marks what such a ref holds as shared
  between threads, and a shared object is never updated in place, so every insert into a
  `Std.HashMap` cache copied the whole map: 124 s of 153 s in hypothesis rendering went to
  copying the 79k-entry hypothesis cache. The caches are now `PersistentHashMap`s (an insert
  copies one path).
- The hypothesis cache key holds the whole context's names, so a goal with one new local
  missed for every hypothesis. A second cache now sits behind it, keyed by exactly what
  printing one hypothesis can read (`hypRenderCache`): its type and value; the displayed
  names, types and values of the locals the printer can reach from them (transitively, since
  the tagged printer prints inferred types); the types of their open metavariables; the
  local instances in scope; and the context's other names only when a binder could clash
  with one (`binderClash`: the printer renames a binder only then). Since round 8 it is the
  only hypothesis cache.
- Lean's diff rendered every hypothesis of every goal interactively. `goalToInteractiveCached`
  is `Widget.goalToInteractive` line for line, with each hypothesis bundle printed once per
  exact key (96 s to 10 s).

Round 8 (one printer, exact keys, shapes, the new declaration data): the machine proof takes
200 to 228 s (wall, `VLEAN_PROFILE`), the gallery 168 to 205 s, the book 183 s, on a machine
shared with other work. What remains on the machine proof: Lean's elaboration (90 s), goal keys (24 s), anatomy
(33 s), printing (33 s). Peak memory of our own (anonymous pages, `VLEAN_PROFILE`) went from
2.3 GB to 1.5 GB.

### One printer (round 8)

Every printed string in the data is the text of the tagged printer (`Widget.ppExprTagged`,
what the infoview runs), in the context it belongs to, with that context's local instances.
The plain `ppExpr` is not used for anything stored. Only the tagged printer reads local
instances: Mathlib's `IsClosed[t] s` (plain, an instance annotation the plain printer adds
because it cannot see that `t` is the instance in scope) prints `IsClosed s` now, as in the
infoview.

Local instances. A goal carries the ones Lean had (`MetavarDecl.localInstances`). A term
step's context does not: `TermInfo` keeps only the `LocalContext`. Lean itself adds a local
to the local instances exactly when it is created with a type for which `isClass?` holds
(`withNewLocalInstances`, `mkFreshExprMVarAt` copy that list); the extractor rebuilds the list
the same way, in context order (`localInstancesOf`). That is a reconstruction, not a record.
It is checked where a record exists: with `VLEAN_INFOVIEW_CHECK=1` every goal's recorded
local instances are compared with the reconstruction from its own context. Vitali, Bertrand
and Sensitivity: no goal differs (counts in the round 8 report). A term step whose real
instances differ from that rule (a local added with `withLCtx` and a hand-made instance list,
which no elaborator in our corpora does) would not be detected.

Caches. There is one exact key per print (`PPKey`, `HypKey`, the interactive bundle key, and
`AnatomyKey` for a tactic step's term):
the expression; the displayed names, types and values of the locals the printer can reach
from it (for a local that a later one of the same name shadows, or that is inaccessible: how
many locals of its base name come before and after it, which decides whether it prints `m✝`
or `m✝¹`, as under a `fun m =>` an anatomy entered; before round 8 this was missing, and four
files differed with caches off: four-squares, IMO 1988 Q6 and both MIL primes files); the types of its open metavariables and their names, and for a delayed-assigned one the pending goal as it stands in this step's context (`replace` assigns that goal to the one left after `clear`, so the same term prints `?m.886` after `replace` and `?m.884` inside its `have`; before round 8 the tactic-anatomy key lacked the metavariables altogether and IMO 1988 Q6 differed with caches off); the local instances in scope
(`instsKey`); the options, the current namespace, the open namespaces and the notation in force
(`printOptsKey`: whether a constant prints `instPreorder` or `Real.instPreorder` depends on the
namespaces, before round 8 a print made under one `open` was reused under another; whether
`Fintype.card α` prints as a file's local `‖α‖` depends on the notation, which is the scoped
state of the app-unexpander, delaborator, formatter, parenthesizer and parser extensions,
interned by the states' identity and kept alive, round 9a); the context's other names only when
a binder could clash (`binderClash`), or a local could be read in place of a constant's
shorter name (round 10: Lean prints `DualBases.coeffs`, not `coeffs`, where a local is named
`coeffs`; `unresolveNameGlobalAvoidingLocals`); the constants declared so far (round 10: the
identity of the file's constant map, kept alive; a later constant can make a short name
ambiguous). The old cache keyed by the whole context's names and not the local
instances is gone. `VLEAN_NOCACHE=1` switches all caches off; the output is byte-identical
with caches on and off on the gallery, the book and the three benchmarks (round 8).

`VLEAN_INFOVIEW_CHECK=1`: for every goal, the stored target text and every stored hypothesis
type and value equal `Widget.goalToInteractive` with tags stripped. The one difference
expected: the infoview hides a long let-value as `⋯` (`ppGoal.shouldShowLetValue`), the data
keeps the value; those are counted apart. A summary line goes to stderr.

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
