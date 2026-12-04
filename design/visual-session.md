# Design session: making it visual

2026-12-04. The user, looking at the first coded reader: "it is looking pretty
non-visual yet"; no change of route, but more visual aspects, quality-of-life
tools and ways to view things are expected. Images and plots are in
`brainstorm/round-4/`. Files named `data-*` are plotted or rendered from the
real benchmark data; the others are mock-ups.

## Diagnosis

The reader so far uses space for two things only: order (down the page) and
nesting (indent). Colour says what kind of move a step is. Nothing is drawn.

A proof holds three kinds of thing, and the page shows one of them.

| Kind | Question it answers | Where it is shown now |
|---|---|---|
| Moves: what is done | How does the argument go? | The page. Built. |
| Facts: what is known | Where does this come from, where is it used? | A list on the board. No shape. |
| Objects: what it is about | What are we talking about? | Names in a list. No picture. |

And every formula is a line of characters, whatever its structure.

So four additions, one per gap. Each is a layer over the same page and the same
selection, switched on and off, not a separate screen.

## 1. Threads: the facts, drawn

Each fact is a vertical line in a gutter left of the page. It starts at the
row that establishes it and carries a ring at every row that uses it. Thicker
means used more often. A fact nothing uses ends where it starts, as a hollow
red ring. The rows are the page's own rows, so the gutter folds with the page.
From far away (the strip, widened) the same drawing shows the whole proof.

This was plotted from the real data before anything else was decided
(`design/tools/weave_svg.py`; images `data-weave-*`).

| Proof | Steps | Facts | Nothing uses | Needed at once, most | Most used |
|---|---|---|---|---|---|
| Schröder–Bernstein | 44 | 28 | 4 | 11 | `hβ` 7, `hns` 5, `hxy` 4, `g'g` 3 |
| Bertrand, main inequality | 65 | 15 | 0 | 9 | `hf` 3 |
| Machine-written proof | 58 | 20 | 4 | 11 | `h₄` 6, `h₆` 6, `h₃` 4 |
| Vitali covering | 111 | 72 | 2 | 22 | `vu` 10, `hB` 9, `this` 9, `ut` 8 |

Of the unused facts: in Schröder–Bernstein three are parts the author threw
away with `_` and one comes from a case split; in the machine-written proof
all four are real (lines 49 to 53).

(Numbers as of the extractor's second round. Before it linked the copies a
case split makes to their originals, the machine-written proof showed 23 facts
and 6 unused, two of them such copies, and Vitali showed 75 facts.)

What it shows that the text does not:

- **The pivot.** In Schröder–Bernstein one line runs through the middle of the
  proof: `hns`, made at line 41, used at 44, 50, 51, 55 and 63.
- **Dead work.** In the machine-written proof, lines 49 to 56 establish four
  facts that nothing uses. Checked: with those eight lines deleted the file
  still compiles.
- **Wrappers.** The same proof opens three claims at the top that are each used
  once, in the last three lines.
- **Silent use.** `hβ : Nonempty β` is used seven times and never named: every
  term containing `invFun g` needs it as an instance. The source hides this.
- **Phases.** Vitali from far away: a set-up carried to the end, a busy middle
  of facts that live three rows, a later part with a set-up of its own.
- **Load.** "Facts made and still needed" is a measure of how much the reader
  must hold at a step. It peaks at 9 to 23 in these proofs while 14 to 61
  things are in scope.

Rules found while plotting:

- Objects (types, numbers, functions) are in almost every term. Threads are for
  facts only. Objects go on the stage.
- A block's recorded term contains its inner steps. A use is counted once, at
  the innermost step. The extractor should record direct uses.
- A hypothesis rewritten in place is a new variable in Lean. Its line must
  continue the old one (`replaces`), or it shows up as a fact nothing uses.
  The first plot did not do this and reported 7, 7 and 10 unused facts where
  the real numbers are 4, 4 and 2. A case split that re-creates hypotheses
  needs the same link; it has it since the extractor's second round.
- "Nothing uses it" means: it does not occur in the proof term Lean built.
  Say it in those words.
- Uses by name and silent uses (instances, automation picking from the
  context) should look different.

## 2. Stage: the objects, drawn

A picture of what the proof is talking about at the selected step, drawn by
fixed rules from the types and the facts. Mock-ups `01-stage-sets`,
`02-stage-numbers`; inside the application in `03-workbench`.

Rules, first set:

| In the context | Drawn as |
|---|---|
| `α : Type u` | a shape |
| `s : Set α`, and terms `f '' s`, `sᶜ`, `s ∩ t`, `s ∪ t` | regions inside the shape |
| `f : α → β` | an arrow between shapes |
| `Injective f`, `Surjective f`, `Bijective f` | the arrow's tail and head |
| `x : α` with `x ∈ s` or `x ∉ s` | a dot, placed |
| `s ⊆ t`, `s = t`, `s = tᶜ` | nesting, merging, the rest of the shape |
| numbers with `<`, `≤`, `=` between them | ticks on a line, in the known order |
| `Set.Ioi a`, `Set.Icc a b` and the like | a span on that line |
| `0 ≤ f t`, `f t ≤ 0` for a placed `t` | a dot above or below the line at `t` |
| the claim, when it has one of these forms | the same mark, dashed, in gold |

Honesty rules. A picture always shows more than is known: a region has a size,
a dot has a place. So:

1. Every mark comes from one hypothesis, one definition or one type, and
   pointing at it shows which.
2. What is not known is drawn as not known or not drawn. Two numbers of
   unknown order sit on separate rails with the words "order not known". No
   curve is drawn for a function. Nothing is to scale and the stage says so.
3. Nothing is computed. A value is placed only by a fact in the context.
4. The stage counts what it leaves out ("Drawn: 12 of 18 granted") and lists
   the rest as text.
5. A proof with nothing drawable has no stage. No decoration.

Coverage, from a rough count of the fattest state in each benchmark:
Schröder–Bernstein, 11 objects and 13 of 15 facts are of a drawable kind;
Bertrand's main inequality, 3 numbers, a function and 7 order facts out of 10;
Vitali, 24 objects, 24 of 37 facts (membership, subset, order). Quantified
facts are never drawn.

What the mock-ups show that is worth having: in `01` the textbook picture of
Schröder–Bernstein assembles itself step by step, and the step `hns` is the
one where the two halves snap into place. In `02` choosing 18 and 512 visibly
moves the obligation: the ring at `x` closes and two new rings open.

## 3. Formulas, typeset

Lean's printed text is laid out in two dimensions from its own expression
tree: powers raised, quotients as fractions, roots under a radical, `∑` with
its range beneath. Rendered test with the browser's own mathematical layout
and the project's font: `data-typeset-formulas.png`. A switch shows the same
formula as Lean prints it; pointing at any part shows its Lean text.

Rules:

- Layout only. Every operator Lean prints stays visible (`·` for `*`); no
  symbol is renamed; a name stays a name.
- Driven by the head constant of each subterm (schema 3 has it). An unknown
  head is printed as Lean prints it.
- **Division and subtraction on ℕ are not the school operations.** `n / 2`
  rounds down and `n - 1` stops at 0. They are never drawn as a fraction, and
  they carry a mark whose explanation is the constant's own docstring. This is
  the type information the text hides, and it bites newcomers and
  mathematicians alike.

## 4. Lenses and tools

One bar. Lenses switch layers on the same page: Threads, Stage, Typeset, Lean.
Tools (`04-tools`):

- Find: a name, a fact, a step. `/` opens it.
- What is this name: statement, docstring, where it lives, open its proof.
- Where is this used: select a fact, its thread lights up; pin it to keep it.
- Every step has an address: copy a link to the step; copy its Lean.
- Later: text size, a night palette, play through the steps.

## Checked in this session

- Threads plotted for four proofs from the extractor's JSON.
- The dead lines in the machine-written proof: deleted, recompiled, still
  compiles.
- Two-dimensional formulas render in Chromium with STIX Two Math, including
  stretched radicals, fractions inside exponents and limits under `∑`.
- Schema 3 already carries what typesetting and the stage need: for every
  printed piece, what it is, its head constant and its type.

## Order of building (after the board and strip land)

1. Threads in the gutter, where-used, pin. Needs nothing new from Lean.
2. Find, name cards, step addresses, the lens bar.
3. Typeset formulas with the ℕ marks.
4. Stage for numbers (one dimension, order facts), then sets and functions.

## Open

- How far does a fixed rule set carry the stage? What does it draw for three
  sets of unknown relation? When does it give up and say so?
- A drawing table keyed on Mathlib names (`ConcaveOn`, `Monotone`,
  `Set.piecewise`) would make richer pictures and could sprawl. Not started.
- A plotted curve of a function would be computation outside Lean. Not done
  without asking the user.
- Counts in the mock-ups ("11 of 16", "8 of 10") are illustrative. The real
  counts at those steps are 12 of 18 and 12 of 14.
- The sentences in the rows of `03-workbench` are hand-written and are not
  what the phrasebook produces.
