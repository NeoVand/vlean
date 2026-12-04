# Induction: the same claim at other places

Design note, 2026-12-04. Written before any build. Read `CLAUDE.md`,
`design/stage.md` (the line) and `design/chain.md` first.
Mock-up: `design/brainstorm/round-6/mock-induction.png`.

## What the page does today

Read as a newcomer, on three proofs:

- `MyListSpace3.reverse_append` (Mathematics in Lean): "2 cases", then two
  lines led by the tags `nil` and `cons`, each a goal with a turnstile.
  The hypothesis `ih` is on the `cons` line and has the same shape as the
  goal. Nothing says so.
- `Nat.sum_four_squares`: "4 cases", tags `zero`, `one`, `prime`, `mul`.
  Nothing says on what the induction runs, that it uses a principle of its own
  (`Nat.recOnMul`), that `prime` means "the number is a prime", or that `mul`
  grants the claim for two smaller numbers.
- The machine-written `induction_sumkexp3eqsumksq`: the word "induction"
  appears once, as the Lean tag at the right edge.

So the best-known shape of proof in mathematics, the one a high-schooler has
met, is drawn as an anonymous split. The stage draws nothing for it.

Counted in the data on 2026-12-04: 19 `induction` and `induction'` steps (the
gallery, the three benchmarks, Mathematics in Lean), and 30 `cases` steps of
which those on a value are the same split without the granted part.

## What an induction is, in Lean's data

An eliminator applied. Lean's proof term holds all of it:

- **the claim with a slot** (the motive): the goal with the value abstracted;
- **the value in the slot** (the target), sometimes several;
- per **case**: the form the value takes (`0`, `n + 1`, `[]`, `a :: as`,
  `p`, `a * b`), the new things that form brings (`n`, `a`, `as`), conditions
  on them (`Nat.Prime p`, `a ∉ s`, `m ≤ n`), and the claim **granted at other
  places** (the induction hypotheses: the same claim with `n` or `as` in the
  slot, or "for every `m < n`").

The claim itself is the same everywhere. Only what stands in the slot changes.
That is the compression: draw the slot's values, not the claim, once per case.

## 1. The cases, drawn as places

Under the induction row, in place of "N cases" and the tag lines, one cell per
case. A cell reads left to right: where the claim is granted, an arrow, where
it is to show.

```
Induction on n                                         induction
    ◌ 0          ● n  ⟶  ◌ n + 1
    zero         succ
```

- `◌` a gold dashed ring: the claim is to show here. `●` a filled dot in the
  granted colour: the claim is granted here. One fixed line under the cells
  says so. No arrow in a case that grants nothing.
- The label beside a mark is the slot's value in Lean's text, typeset when
  the Typeset lens is on.
- A condition on the new things hangs on the ring's label as a tag, in Lean's
  text, as on the stage.
- The case's Lean name (`zero`, `succ`) is small under the cell. It is the
  Lean word, and it opens the case's Lean on a click, like every tag.
- A cell is a button: it selects the case's row. The cell of the case that
  holds the selection is at full contrast, the others pale.

More:

| Proof | Cells |
|---|---|
| `Nat.sum_four_squares` (`using Nat.recOnMul`) | `◌ 0` · `◌ 1` · `◌ p` tagged `Nat.Prime p` · `● a ● b ⟶ ◌ a * b` |
| `reverse_append` | `◌ []` · `● as ⟶ ◌ a :: as` |
| a binary tree (`BinTree.size_flip`) | `◌ empty` · `● l ● r ⟶ ◌ node l r` |
| strong induction (`Nat.strong_induction_on`) | `● m, for every m < n ⟶ ◌ n` |
| a finite set (`Finset.induction_on`) | `◌ ∅` · `● s ⟶ ◌ insert a s` tagged `a ∉ s` |
| induction with `generalizing bs` | `● as, for every bs ⟶ ◌ a :: as` |

The row's sentence is "Induction on `n`". When the principle is not the
type's own, it is named after it as a name chip, with its card:
"Induction on `n` by `Nat.recOnMul`".

Each case's own row is led by its cell in place of the tag, then its goal.

**Splits on a value** (`cases n`, `rcases n with _ | n`, a `match` on a
value) get the same cells with no granted marks: `◌ 0` · `◌ n + 1`. A split on
a fact (`h : a ∨ b`, `by_cases`) is not this: what tells its cases apart is a
fact, and the rows already show it.

**Not a proof.** A definition or an instance built by induction
(`Sensitivity`: `DecidableEq (V n)`) says "to build" and "built" for "to show"
and "granted".

## 2. The slot, tinted in the formulas

In the induction row's claim, in each case's first goal and in each induction
hypothesis wherever it is printed (rows, board, cast), the pieces that stand in
the slot carry one tint, the same as the cell's label. In
`reverse (a :: as ++ bs) = reverse bs ++ reverse (a :: as)` the two
`a :: as`; in `ih` the two `as`. The reader sees that the two formulas are one
claim at two places, which is the whole idea of the method.

- The places come from the motive, by position. Never by searching the text:
  at the case `0` of a claim `0 < n → …` only one of the two `0`s is the slot.
- Only where Lean still holds the claim in that form: the case's first goal
  and the hypotheses. After a rewrite the goal is another formula and carries
  no tint.
- A place Lean does not print (inside a hidden argument) cannot be tinted. The
  row says how many there are.

## 3. On the number line

For an induction on a natural number, in every state inside a case, the stage
has a rail above the axis with the fixed words "the claim":

- a ring on the rail above the mark of the case's value (`0`, or `n + 1`);
- a dot on the rail above each place an induction hypothesis grants it;
- when the case's value is a new number plus one, the two marks are
  neighbours, joined by a short arrow labelled `+ 1`. This is drawn from the
  case's form, not from an order fact, and is not a `<` sign;
- "for every `m < n`" is a filled stretch of the rail to the left of `n`, with
  an open end.

So the step case of the sum of cubes shows `n` with a dot, an arrow, `n + 1`
with a ring: one domino pushing the next. The base case shows the ring at `0`
alone. The ring stays for the whole case, because every row of the case
serves the claim at that place, whatever the current goal has become. A dot
stays while its hypothesis is in the state.

Nothing is drawn on the stage for lists, trees and other types. The cells
carry them.

## 4. From far away

The row's mark for an induction is a dot, an arrow and a ring in the size of
the other marks. In the strip and on the file page an induction is found by
it, and the find box takes "induction".

## What it needs from Lean

On a step that applies an eliminator (`induction`, `induction'`, `cases` and
`rcases` on a value; later a `match`), an object:

- the eliminator's name, and whether it is the type's own;
- the targets (hypothesis ids);
- the slot's places in the claim before the step;
- per case, in Lean's order: its name, its goal, the slot's value (text with
  typed pieces), the new variables, the conditions (hypothesis ids), the
  induction hypotheses, each with the value it grants the claim at, the
  binders in front of it, and the slot's places in its type; the slot's
  places in the case's goal; the count of places not printed.

A slot value that is a proof is left out (induction on a derivation): the
cell then shows the other slots, or the case's name alone.

## Not in this

- A proof written as a function that calls itself (`| n + 1 => … (thm n)`).
  It is the same picture, the recursive call being the granted dot. The data
  for it comes later.
- Checking the claim at small numbers ("try it at 0, 1, 2"). That is
  evaluation by Lean and belongs with "try it with values".
- Any animation of dominoes falling. The picture is static and each mark is a
  fact.

## Added after the first reading test (2026-12-04)

`reading-test-results.md`, findings 1 and 2.

- **Every case has its row**, whether or not Lean groups its steps under
  it. In `reverse_append` the `nil` case is written under a bullet and the
  `cons` case is simply what the next tactic works on. The reader makes the
  `cons` row from the case's goal and puts under it the steps that work on
  that goal, so the two cases look alike.
- **The strip of what is still to show names the case** the chosen step is
  in, also when the case is a single row.
- **The author's plan.** A comment between `by` and the first step speaks
  about the whole proof ("The proof is by induction on prime
  factorization …"). It is shown at the head of the rows as the author's
  words. This holds for every proof, not only inductions.

## Acceptance

- `Nat.sum_four_squares`: four cells as in the table; "by `Nat.recOnMul`".
- `reverse_append`: two cells; the tint on two places in the goal and two in
  `ih`.
- `induction_sumkexp3eqsumksq`, a row inside the step case: the rail with a
  dot at `n`, the arrow, a ring at `n + 1`.
- The strong induction in Mathematics in Lean's chapter on the infinitude of
  primes: one cell, "for every `m < n`"; the filled stretch on the line. The
  `Finset.induction_on` in the same file: the tag `a ∉ s`.
- An instance built by induction in `Sensitivity`: "to build".
- Newcomer test on `reverse_append`: can they say which line is the thing
  assumed and where it gets used (the chain's `ih` step)?
- `reverse_append`: a `cons` row like the `nil` row. `Nat.sum_four_squares`:
  the author's sentence on the induction at the head of the rows; with the
  `prime` case chosen, the strip and the board agree.
- The stand-in reader of `reading-test-results.md`, run again on the same two
  pages, answers its question 6 (why the split, what each case means, what
  each may assume) from the page.
