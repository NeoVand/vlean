# Reader, phase D: the shelf, the author's words, the shape of a claim, typeset formulas

Read `CLAUDE.md`, `design/reader-v0.md` and `design/visual-session.md`
(section 3) first. Phase D takes up the richer data, schema `vlean-spike/3`,
described in `spike/README.md`.

## Data

- The gallery: `app/static/data/gallery/<slug>.json`, 16 famous proofs, listed
  in `gallery/index.json` (title, declaration names, source file, line range,
  step counts, and per declaration what it stands on). This folder is the one
  place the gallery lives; `spike/tools/gallery.py` writes it.
- The three benchmark files in schema 3 are in `spike/out/` (`Euclid`,
  `TacticHeavy`, `AIGenerated`). Replace the schema-2 copies in
  `app/static/data/` with them. Bertrand and Vitali now come from the gallery;
  remove their old copies. Keep every pinned test number; where schema 3
  changes one, find out why and say so.
- New in schema 3 and used here: `targetTerms`, `typeTerms`, `valueTerms`
  (what each printed piece of a formula is: a variable of the context, a bound
  variable, a constant, a literal, or a compound piece with its head constant
  and its type); `doc`, `kind`, `module` on constants; `doc` and `skeleton` on
  declarations, `targetSkeleton` on goals; `comments`; `tower`.

## 1. Welcome: the shelf

Mock-up: `design/brainstorm/round-3/01-welcome.jpg`. Take the arrangement, not
the wording.

- One book per gallery entry, standing on a shelf, smallest first. A book's
  thickness is its number of steps (the app's own count), with a minimum and a
  maximum so that 4 steps and 300 steps are both usable; the exact count is
  written under each book, so nobody has to read widths.
- The title runs up the spine. A book's cloth colour is the library area of
  its source file (number theory, set theory, measure theory, the Archive and
  so on), from a quiet palette of its own that does not reuse the colours
  which mean something inside a proof. Say on the page what the colours are.
- Pointing at or focusing a book pulls it out a little and opens a card: the
  title; the main declaration's statement; "n steps · stands on N results"
  (`tower.all.total`); the entry's `note` if it has one; a "Read" button.
  The whole shelf is reachable by keyboard.
- The step counts and statements are computed when the site is built, not in
  the browser: the welcome page must not download the proofs.
- On a narrow screen the books lie flat in a stack, same order, same counts.
- The quiet drop zone stays, still saying that dropping your own Lean is not
  available yet. The three benchmark files move to a short list under the
  shelf, labelled as what they are.

## 2. The author's words

A third voice, beside Lean's text and our phrasebook: what the authors wrote
for human readers. It is shown as theirs.

- **File page.** The file's module documentation opens the chapter (Bertrand's
  begins by saying whose proof it follows and how it goes). Each declaration's
  docstring stands above its statement.
- **Proof page.** The docstring under the title. A comment inside the proof is
  attached to the row that follows it; a comment that precedes a run of rows
  at the same depth reads as that run's heading.
- Look: upright, secondary ink, a thin rule at the left, a small label that
  says where it comes from ("from the source", "documentation of Nat.Prime").
  Never italic: italic is our voice.
- Mathlib's documentation is Markdown with `code` spans. Render headings,
  paragraphs, lists, emphasis and code; nothing else, and no raw HTML. A name
  in backticks that is a known constant gets its name card.
- Name cards now show kind, docstring and module when present.

## 3. The shape of a claim

From `skeleton`. A statement is laid out by its logical shape, one level per
line, leaves exactly as Lean prints them:

```
for every   n : ℕ   with n ≠ 0
there is    p       such that
            Prime p   and   n < p   and   p ≤ 2 * n
```

- Phrasebook additions, fixed: "for every", "with" (a bound such as `n ≠ 0` or
  `x ∈ s`), "if … then" (premises), "there is … such that", "and", "or",
  "if and only if", "not". Nothing else is put into words.
- Instance binders are counted, not listed. Implicit binders are listed
  after the explicit ones, paler.
- A switch at the statement: "shape" and "as Lean states it". The second is
  one action away everywhere the first is shown.
- Used for the theorem's statement on the proof page, the file page and the
  book card; and on the board for "to show" when the target has a skeleton
  and is longer than one line.

## 4. Typeset formulas, and every piece a handle

A lens, "Typeset", beside Threads and Lean. Off: formulas as Lean prints them,
as now. On: the same text laid out in two dimensions with the browser's own
mathematical layout (MathML) and STIX Two Math. Rendered test:
`design/brainstorm/round-4/data-typeset-formulas.png`.

Layout rules, driven by the head constant of each compound piece:

| Head | Layout |
|---|---|
| `HPow.hPow` | the exponent raised |
| `HDiv.hDiv` at type ℝ, ℚ, ℂ, ℝ≥0 or ℚ≥0 | a fraction |
| `Real.sqrt` | a radical over its argument |
| `Finset.sum`, `Finset.prod` | everything Lean prints between the sign and the comma goes under the sign |
| `HMul.hMul` | `*` is drawn as `·`; this is the one glyph that changes |
| anything else | exactly as Lean prints it |

- Parentheses that Lean printed only to group an exponent, a radicand, a
  numerator or a denominator are not drawn there. Everywhere else they stay:
  `(∑ …) ^ 2` keeps them, `log (a / b)` keeps them around the fraction.
- **Division and subtraction on ℕ, and division on ℤ, are never drawn as
  school arithmetic.** `/` stays a slash and carries a dotted mark, `-` on ℕ
  carries the same mark. The mark's card says, from a fixed glossary: on ℕ,
  "Division of natural numbers rounds down." and "Subtraction of natural
  numbers stops at 0."; on ℤ, "Division of integers gives an integer; the
  remainder is dropped." The marks are shown in both modes, typeset or not.
- A formula Lean printed over several lines keeps its lines. A piece that
  spans a line break is left as Lean prints it.
- Pointing at any laid-out piece shows its Lean text.
- Text stays selectable, and copying a formula copies Lean's text.

Every piece of a formula is a handle, in both modes:

- a variable of the context lights its line on the board, and its thread if
  it is a fact;
- a constant, or a compound piece through its head, opens the name card
  (`f '' s` answers "what is `''`": `Set.image` and its docstring);
- a literal or a compound piece shows its type (`2 : ℝ`).

Unit tests on the layout tree for these four, taken from the data:
`x * (2 * x) ^ √(2 * x) * 4 ^ (2 * x / 3) ≤ 4 ^ x` (ℝ: a root in an exponent,
a fraction in an exponent, its parentheses gone);
`∑ k ∈ Finset.range n, k ^ 3 = (∑ k ∈ Finset.range n, k) ^ 2` (two sums, the
parentheses under the power kept);
`∑ k ∈ Finset.range n, k = n * (n - 1) / 2` (ℕ: no fraction, two marks);
`0 ≤ log (18 * (2 * 18) ^ √(2 * 18) / 4 ^ (18 / 3))` (a fraction that keeps
the parentheses of the function's argument).

## Not in phase D

The stage; the picture of what a theorem stands on (it waits for per-layer
counts from the extractor; the book card shows the totals as numbers);
"try it".

## Checks

As before. New e2e: the shelf lists 16 books in order of size and "Read"
opens one; with the Typeset lens on, the Bertrand inequality contains a
fraction and a radical and copying it yields Lean's text; pointing at `''` in
Schröder–Bernstein opens the card of `Set.image`.

Screenshots, 1440×900 and 390×844: the shelf, with one book pulled out; the
Bertrand file page showing the module documentation; the statement of
Bertrand's postulate as shape; `real_main_inequality` with Typeset on at the
row that chooses 18 and 512; the machine-written proof with Typeset on
showing the ℕ marks and a mark's card; a variable handle lit in
Schröder–Bernstein.

## After review (2026-12-04)

Built and committed. Seen on the screens and sent back for the next round:

- An inaccessible name (`n✝¹`) is drawn by the math font as "n + ¹" and reads
  as arithmetic. It becomes a small raised mark with a glossary card.
- Row words sit about 6 px below the main line of a tall formula.
- Citations in module documentation (`[text][key]`) print raw.
- Scripts two levels deep are near 8 px.
- Long spine titles are cut.

Left as they are, on purpose: the "still to show" bar keeps Lean's one-line
text under the Typeset lens; a sum's range beneath the sign makes a gap before
the summand when the range is long (`k ∈ Finset.range (n + 1)`).

Still open: formulas Lean prints over several lines are not typeset.

## Wrapping (decided 2026-12-04, not built)

A formula must never be cut without saying so. Seen: the exponent of the
claim cut off at the edge of the board.

- A typeset formula that does not fit breaks first at its outermost relation
  (`=`, `≤`, `<`, `↔`, `∣`, `∈`, `⊆`, `→`). The sign starts the new line,
  indented one step, as in a hand-written derivation.
- A side that still does not fit breaks at its outermost `+` or `-`, then at
  its outermost `·`. The operator starts each new line.
- A piece with no operator at its top (a fraction, a sum with its range, a
  root) is never broken. If it alone is too wide the formula scrolls
  sideways, with a fade at the cut edge so the cut is visible.
- Copying still yields Lean's text on one line.

