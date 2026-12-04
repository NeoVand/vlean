# Design session: scale

2026-12-03. The user's direction: always consider really large proofs, things
must fit and make sense, there must be a way to zoom out and see bigger
patterns; be pedantic and inquisitive. Images are in `brainstorm/round-2/`.
They are mock-ups. Nothing here counts until a coded prototype works on the
benchmark proofs.

## What "large" means, measured

Measured on Mathlib v4.36.0 with `spike/tools/shape.py` and
`spike/tools/Tower.lean`.

| Fact | Number |
|---|---|
| Theorems in Mathlib | about 194,000 in 8,799 files |
| Length of a proof | median 5 lines, 99% under 37, longest about 370 |
| Declarations in a file | median 16, up to 312 |
| Bertrand's postulate, its file | 7 results, 146 steps, 1,383 tactic nodes |
| Largest single proof in that file | 71 steps, nesting 4, 22 of them `norm_num1` |
| Vitali covering theorem, one proof | 199 lines, 115 steps, 27 `have`s, a goal with 68 hypotheses, a 425-character target |
| What Bertrand's postulate stands on | 31,283 results, 216 layers deep, 3 axioms |
| What is needed to state it | 131 |
| Euclid's theorem stands on | 3,175 results, 74 layers; 123 to state it |

Four consequences.

1. **Two kinds of large.** Human proofs are large by composition: thousands of
   small lemmas. Machine proofs are large in one piece. The design treats them
   as the same thing: a lemma is a claim that was given a name, a `have` is a
   claim that was not. Zoom passes through a lemma boundary the same way it
   passes into a `have`.
2. **Small is the common case.** Half of all proofs are five lines or fewer. A
   one-line proof must render as one line.
3. **The claim is small, the proof is an iceberg.** 131 against 31,283. A
   statement about whole numbers is proved with 3,915 results from topology.
   This is real, computable for any theorem, and a non-specialist can feel it.
4. **Fat states are real.** 68 hypotheses in one goal. Showing the whole
   context at every step cannot work.

## Decisions taken into the next prototype (hypotheses until coded)

**Three coordinated views, one identity model.**
- *Page*: the proof as a vertical spine that unfolds in place. A folded block
  is an exact claim with its step count. A sticky bar shows the claims
  currently being worked on ("still to show").
- *Board*: one moment. Left "Granted", right "To show", the current move
  between them.
- *Strip*: the whole proof as strata. Each block is a claim, its length is the
  work it took, nesting stacks. It is the page's overview, the scrub bar, and
  at small size the proof's thumbnail in a file view.

**Granted / To show is the game.** The context is everything the sceptic has
conceded; the goal is what we still claim. `intro` moves a piece of the claim
across to the granted side. A hypothesis that splits makes two boards. A
granted fact that matches the claim closes it. One duality, read from the
connectives, no narration needed.

**Zoom keeps the choices.** Hypothesis for the open salience problem: the
steps that carry a proof's ideas are the ones where the prover had a free
choice (a witness, an intermediate claim, a definition, the thing to induct or
split on, the lemma called). Introductions, bookkeeping and automation are
forced or mechanical. On `Bertrand.real_main_inequality` the free choices are:
define `f`; claim `f` is concave; reduce to finding `x₁ < x₂`; choose 18 and
512. That is the proof's strategy. To test on all benchmarks before relying on
it. The count "6 ideas" in the mock-ups is illustrative.

**Organise the board around objects.** Facts hang under the objects they
mention. Only what the current step uses is lit; the rest is pale or folded
("27 granted, 2 used"). Usage comes from the extractor's `usedFVars`.

**Repetition folds into decks.** Sibling branches closed by the same sequence
of steps stack into one card with a count; the unlike ones are pulled out.
"Same" means same step kinds and same lemmas, which is checkable.

**Where the words come from.** Three sources only: Lean's own printed
expressions; names, docstrings and source comments; a small fixed phrasebook
for the logical skeleton ("for every", "there is", "suppose", "enough to
show"). `Nat.Prime p` stays `Nat.Prime p`; its docstring is one tap away. The
round-1 images used free English ("p is prime") that this rule cannot produce.

**"Try it" follows the proof.** For n = 30 this proof produces p = 43, not 31,
because it walks a ladder of primes. For n > 511 it argues by contradiction
and names no prime at all. The instrument must show what the proof does, and
say so when the proof gives no witness.

**Motion means something or is absent.** Six movements (`06-kinetics`):
suppose, use a known fact, rewrite, split, close, contradiction. Each shows
what became what.

## Reading the round-2 images

| Image | Verdict |
|---|---|
| `01-page` | 146 steps in 17 rows, readable. Carry forward. The source column may not earn a fifth of the width; the strip needs a legend-free encoding. |
| `02-player` | The board and timeline feel like an instrument. Its move list is the page, so this and `01` are one application, not two. |
| `03-overviews` | Strata reads fastest and is exact. Ledger is the page. Lines suits object lifetimes under a timeline. Seal and Plant are identity marks, not working views. The "still owed" area chart adds nothing over strata: dropped. |
| `04-file` | 249 declarations on one screen in the file's own sections; tiny proofs are tiny. Works. Tiles carry too much detail at that size. |
| `05-deck` | 37 cases in four rows, with the unlike cases surfaced. Carry forward. |
| `06-kinetics` | Carry forward. "Use a known fact" is drawn the wrong way round: the lemma's conclusion should dock onto the claim and its empty premises become the new claims. |
| `07-cast` | 27 things, 2 lit: readable. Carry forward. Links from a multi-object fact to its objects get messy; try highlighting instead of lines. |
| `08-phone` | The page survives a phone; the board stacks. |
| `09-programs` | Data as shapes, a function as a machine with one lane per shape, a run trace. Same vocabulary covers programs. |
| `10-tower` | Real numbers, strong. Depth and library area are drawn as the same axis, which is not true in general; the real picture must be plotted from data. |
| `11-portrait` | A good first screen: statement, source line, five instruments, three doors. |

## Round 3, after the user's reaction (2026-12-04)

The user: all of round 2 looks good except the thumbnails made of little bars
("that is not what a proof should look like"); the Lean code must always be
one button away but not side by side; the welcome page shows famous proofs
from small to large; two readers, the mathematician and the newcomer for whom
this is the gateway into Lean.

| Image | What it settles |
|---|---|
| `01-welcome` | Size shown as the thickness of a book. No chart, read at a glance. On a phone the books lie flat in a stack. |
| `02-chapter` | A file is a chapter: kind, name, statement, a folded proof with its step count. The overview is a table of contents whose entries have height. Replaces the tile view of `round-2/04-file`. |
| `03-bridge` | Every row carries the Lean keyword that produced it; opening it shows the exact source with that part lit, and one fixed line saying what the construct does. This is how reading teaches Lean. A name such as `Nat.Prime` opens its docstring and a few instances Lean itself decided. |
| `04-docking` | A library fact is a piece with inputs and a conclusion. The conclusion meets the claim; the unfilled inputs become the new claims. |
| `05-flat` | A flat machine proof has no nesting to fold, but it has a usage graph. Show which claims feed which in a gutter, hide claims nothing uses, use the file's own comments as headings, and say the counts ("31 of 84 claims lead to the conclusion"). All of it is computable from `usedFVars`. |

New fixed-text source, to add to "where the words come from": a small
glossary with one line per Lean construct (`intro`, `fun`, `obtain`, `rw`
...), shown only inside the opened Lean panel.

## Open

- Does "zoom keeps the choices" pick the right steps on the tactic-heavy and
  machine-written benchmarks? What counts as a choice inside `simp [...]` and
  `nlinarith [...]` hint lists?
- A machine proof with 80 flat `have`s has no nesting to fold. Candidates:
  source comments as headings; grouping by which claims feed which; dimming
  claims that nothing uses.
- Expressions of 400 characters. Candidate: the same subterm gets the same
  mark everywhere, and deep subterms fold.
- A machine-written proof of 2,108 lines is now in `spike/Bench/Large.lean`
  (574 `have`s, 2,674 steps, a goal with 199 hypotheses). No view has been
  tried on it yet.
- Extraction speed. Solved for ordinary files on 2026-12-04: each goal and term
  is printed once, the Bertrand file takes 13 s (43 s before, run alone; the
  136 s and 411 s first written here were taken with four extractions running
  at once). Still slow on the 2,108-line machine-written proof: 487 s and a
  33.2 MB file after the second round. Measured there: the hypothesis lists
  of its 5,351 goals hold 544,234 ids but only 954 distinct prefixes, since a
  context only grows. Storing each list as a pointer into a table of prefixes
  would take 8.3 MB down to 0.05 MB; repeated tactic-kind strings are another
  3 MB. Measured further in the third round: every lossless re-encoding
  together takes the file from 33.2 MB to 11.1 MB, but compressed for
  transfer it is 1.28 MB as it stands and 0.66 MB re-encoded. So the transfer
  is solved by serving the file compressed, and no change of format is made
  for now. What remains to measure is the browser's time and memory to parse
  33 MB, on the day a view is tried on this proof.
- `run_tac` loops produce steps that the extractor shows as one node.
