# The file from far away: results as threads

2026-12-04. A design check on real data, done while the stage was being built.
Question: does the thread drawing that works inside a proof also work one
scale up, for a whole file? Plots: `brainstorm/round-5/data-file-threads-*.png`,
made by `tools/file_weave_svg.py` from the gallery data.

## What was plotted

Declarations down the page in source order, each as tall as its lines of Lean.
A line from each declaration to the later declarations that use it.

| File | Declarations | Results (theorems) | Lanes needed |
|---|---|---|---|
| Bertrand's postulate | 8 | 8 | 3 |
| Bridges of Königsberg | 11 (26 with their parts) | 5 | 3 |
| Sensitivity conjecture | 38 (40 with their parts) | 25 | 10 |

## What it shows

- **Bertrand.** Two branches that meet: the real inequality feeds the main
  inequality; the factorization lemma feeds the bound that holds when there is
  no prime; both meet in the "eventually" theorem, which with the small-cases
  lemma gives the result. That is the outline the authors wrote in the module
  documentation, and here it is drawn from the data.
- **Sensitivity.** The last theorem takes five earlier results directly, and
  nine definitions and instances. A spine of two long lines (`Q.ext`, `dualBases_e_ε`). A
  middle part (`f_succ_apply`, `f_squared`, `f_image_g`) that lives for a few
  declarations and is consumed.

## Findings

1. **Results are threads at this scale too.** Same drawing, same reading.

2. **Definitions are not.** Plotted as lines they are a wall
   (`data-file-threads-sensitivity-with-definitions.png`): `V` is in 26 later
   declarations, `Q` in 21, the two instances on `V` in 19 and 18. This is the
   rule found inside proofs (objects occur in almost every term), one scale up.

   So the three kinds of thing hold at both scales:

   | Kind | Inside a proof | Inside a file |
   |---|---|---|
   | Moves | steps, on the page | declarations, in order |
   | Facts | hypotheses, as threads | theorems, as threads |
   | Objects | variables, on the stage | definitions, as the file's cast |

3. **A declaration inside another's source range is part of it.**
   Constructors, a generated `ext_iff`, lemmas made by `simps`. Königsberg goes
   from 26 entries to 11 and loses nothing a reader wrote.

4. **The picture was wrong before it was right, twice. Both were gaps in the
   data, both now closed.** At first, 11 of the 25 results in Sensitivity
   looked as if nothing in the file used them. Checked against the source:
   - `f_matrix` ends with `simp [..., Q.adj_iff_proj_eq, Q.adj_iff_proj_adj]`,
     and an earlier line has `simp [Q.not_adjacent_zero]`. The data listed
     `f_matrix._simp_1`, `_simp_2`, `_simp_3` instead: helper constants Lean
     generates. **Uses that went through a generated helper were lost.** Every
     larger file had such names (Bertrand 11, the IMO problem 28, Sensitivity
     24), and in the reader the same gap made a row lose a lemma's chip.
   - `f_squared` has `simp only [..., f_zero, ...]` on line 286. `f_zero` holds
     by definition and leaves no trace in the proof Lean built. **Named in the
     text, not in the term**: the mirror image of a silent use.

   The extractor now replaces each helper by the lemmas behind it, and records
   per step the constants its text names (`namedConstants`, from Lean's info
   tree). With that, the truth for Sensitivity: 6 results are not used in the
   file, 4 of the 11 were used through `simp`, and 1 (`f_zero`) is named and
   not in the built proof. Across the 19 files there are 43 such
   named-but-not-in-the-term pairs.

5. **Guessing from the text is not an option.** To see the second gap before
   the data had it, I matched lemma names in later source text. That guess
   read `card H` as a use of `Q.card`. The plots are now drawn from Lean's
   record only. The reader itself still does a guess of this kind (it matches
   identifiers in a row's text against the constants of its term, in
   `app/src/lib/derive/facts.ts`); it is to be replaced by `namedConstants`.

## The design this leads to

- **The file page gets the proof page's gutter.** Same component, same marks,
  same selection: a filled dot where a result is stated, a ring at each later
  declaration whose proof uses it, the paler ring for a silent use, and one new
  mark, a dotted ring, for "named in the text, not in the proof Lean built".
  The new mark applies inside proofs as well (`simp [h]` where `h` was not
  needed).
- **"Not used in this file"**, in those words. Usually it is what the file is
  for, or a small lemma meant for other files. No judgement.
- **The file's cast.** Definitions, structures and instances as chips at the
  head of the file page, each with the number of later declarations that
  mention it. Pointing at one lights them, told apart: the statement mentions
  it (the declaration is about it), or only the proof does.
- **A strip for the file**, as for a proof: the page in miniature, one screen
  tall, with the threads at their own scale.
- **One movement across scales.** A ring on the file page opens that proof at
  the steps that use the result. The thread continues from the file into the
  proof.

## Above the file: what a theorem stands on

Plotted the same day from the per-layer data the extractor now gives
(`tower.all.profile`): `brainstorm/round-5/data-skyline.png`, made by
`tools/skyline_svg.py`. One tower per gallery theorem, all at one scale. A
layer is a band as wide as the number of things on it, coloured by library
area. A thing sits one layer above the highest thing it refers to; the
theorem is alone at the top.

What the data says:

| Theorem | Needed to say it | Needed to prove it | Layers | Axioms |
|---|---|---|---|---|
| Cantor | 7 | 29 | 6 | none |
| Schröder–Bernstein | 7 | 1,244 | 51 | 3 |
| Infinitely many primes | 112 | 2,439 | 66 | 3 |
| Sum of four squares | 105 | 9,385 | 108 | 3 |
| Bertrand's postulate | 120 | 21,414 | 187 | 3 |

- **Say and prove are far apart**, and that distance is the thing to show.
  Bertrand's postulate takes 120 things to state and 21,414 to prove.
- **The shapes differ and mean something.** Every tower has the same broad
  foot (Lean's core, algebra, order). Bertrand's has a second swell of
  topology and a long upper column of analysis: the real inequality in its
  proof. The elementary ones are short and grey.
- **Fifteen of the sixteen rest on the same three axioms. Cantor's uses none.**
- The towers are drawn apart although they share most of their foot. The data
  has counts, not the shared part, so the picture must not suggest sixteen
  separate foundations. Say "at one scale", not "side by side".

Design:

- **On a theorem's page**, a tower: its own silhouette, with the part needed
  for the statement drawn inside it in gold. The axioms are named at the foot.
  Pointing at a layer gives its counts by area. Words: "to say it: 120 · to
  prove it: 21,414 · on 3 axioms".

  Checked before building, and my first claim was wrong. I wrote that the
  gold part nests exactly because a thing's layer does not depend on who
  asks. In the data it does depend: the statement count does not follow
  proofs, so a theorem met on the way sits lower there than in the full tower
  (7 of the 15 gallery entries have statement rows that exceed the full
  tower's row, up to 21 cells in one entry). The picture is still right; the
  numbers for it were not there. The extractor is to record the statement's
  things a second time at their layers in the full tower
  (`tower.statement.inAll`). Then gold is a subset, row by row, by
  construction. The statement's own layer count is not shown.
- **On the welcome page**, the skyline under the shelf, in the shelf's order,
  one scale. A book and its tower light together.
- No list of the 21,414 names. A layer could open into its names later.

## Open

- Four kinds of use mark now (named and used, silent, named and not used,
  never). They must stay distinguishable at 7 px. To be tried in the gutter,
  not assumed. Tried (phase G): at 1x the dotted ring reads as the pale ring.
  On a thread, "named, not in the proof Lean built" is a short crossbar on
  the lane: the thread is touched and nothing passes through. A chip keeps
  the dotted outline, where there is room for it to read.
- The mark for "not used in this file" must not be the gold diamond the page
  already uses for the steps where the author chose something. Decided: no
  mark. A dot where the result is stated, with no line below it, is the
  drawing of "nothing here uses it"; the words are on the dot. A stub leading
  off the page would claim that something elsewhere uses it, which the data
  does not say.
- A single very large proof (2,674 steps in one theorem) is one row at this
  scale. Its far view is the proof's own strip; nothing here helps it.
