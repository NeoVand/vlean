# What a step does, and what stands behind it

Design note, 2026-12-04. Three findings of the first reading test
(`reading-test-results.md`, numbers 11, 12 and 8 with 13) had no design.
This is it. Each part says what the data already holds; nothing here needs a
guess.

## 1. A step is a difference

The reader said: after `rcases hm with ⟨a, b, c, d, rfl⟩` the fact `hm` "is
gone from the board and new names (`a_1`) appear later. Nothing says what
became of it."

The board shows the state after the chosen step. A step does three things to
a state, and the board marks only one of them today.

| The step | Today | To be |
|---|---|---|
| **adds** a thing or a fact | outlined | as today |
| **changes** a formula in place | the changed part is marked in facts and in a short goal; the mark is lost when the goal is drawn as its shape (any goal over 60 characters), and nothing says what stood there | the changed part carries the highlight wherever the formula is drawn; pointing at it shows what stood there before |
| **takes away** a thing or a fact | nothing | a line at the foot of what is granted, "gone with this step", holding the chips of what left, pale and struck through; pointing at one shows what it was |

All three are Lean's own account of the step: its goal diff marks the places
that will change and that were changed, and the hypotheses removed and
inserted. On that step it marks `m` in `… = m * n` before and
`(a ^ 2 + b ^ 2 + c ^ 2 + d ^ 2)` after, `m` and `hm` removed, `a b c d`
inserted. The reader computes what a step removed and draws none of it; on
this step it also loses the changed mark, because the goal is long.

Rules.

- The marks belong to the chosen step only. One step on, what was new is
  ordinary, what was changed is plain, what was gone is absent.
- A hypothesis that keeps its name and changes its statement is changed, not
  gone and new. Lean says which is which when the step is an eliminator's;
  where the pairing is only by the same name, it is still shown as changed,
  and its card says "same name".
- Many at once (`simp at *` over thirty facts): the gone line holds eight
  chips and a count; changed parts are marked wherever they are, and the
  board's own grouping keeps them findable.
- The row's sentence names what is opened as opened: "Obtain `a b c d : ℕ`
  from `hm`", not "using". When a pattern ends in `rfl`, a variable is
  replaced everywhere. If Lean's records say which variable and by what, the
  sentence says it ("and write `a ^ 2 + b ^ 2 + c ^ 2 + d ^ 2` for `m`"). If
  they do not, the sentence stops, and the marks on the board carry it.
  Asked of the extractor; not assumed.

### The same letter twice

On that step Lean prints the goal as

    ∃ a_1 b_1 c_1 d_1, a_1 ^ 2 + … = (a ^ 2 + b ^ 2 + c ^ 2 + d ^ 2) * n

because the statement's own `a b c d` now clash with the four numbers just
obtained. The reader's shape view prints the statement a second time under
its own binder names and gets the clash the other way round: "there is
`a b c d`" and the granted numbers as `a† b† c† d†`, while their chips on
the board say `a b c d`. Two prints of one statement that disagree is a
fault in the data (5 goals of 1,068 on the shelf). The shape is to be read
from Lean's one print. In extractor round 8.

When Lean renames a bound variable to avoid a clash, the card of the renamed
letter says so: "`a_1`: the statement's own `a`, renamed by Lean because `a`
is taken".

## 2. A step that stands on a proof in this file

The reader said: the `prime` case is one line, "By `.sum_four_squares`".
That the whole long proof above it in the file stands behind that line is
said only by a card.

A fact from the library and a fact proved forty lines up are different
things to a reader. The first is taken on trust. The second is part of what
is being read. It gets three things.

- **Its weight, at the row.** After the chip, in the pale sans: "proved
  above · 69 steps" (or "below"). The number is that proof's count of
  steps, as its own page gives it. A row that looks like one line then says
  how much it stands on.
- **The way there.** Pressing the words goes to that proof. Back returns to
  this row, at this scroll.
- **Open it here.** The row unfolds like any row with steps inside, and
  what unfolds is that proof: a header ("The proof of
  `Nat.Prime.sum_four_squares`", its statement), then its rows, indented and
  set apart by the rule a nested proof has. Choosing a row inside puts its
  state on the board, with the board's header saying whose proof it is. It
  is the lemma as stated, for every `p`; nothing is substituted, because
  Lean did not substitute it either.

The third is the scale move the charter asks for, between the theorem and
the lemmas it stands on, made without leaving the page. On a file like
Bertrand it turns the main theorem's page into the outline of the whole
development: every row that leans on a lemma of the file opens into it, as
deep as the file goes.

Rules.

- "Unfold all" does not open these. They open one at a time, by the reader.
- A proof opened inside another is built only when opened, so a large file
  costs nothing until asked.
- A link to a step inside an opened proof goes to that proof's own page.
  The opened copy is a view, not a second address.
- The header line of the theorem says how much of this file it stands on:
  "on 1 proof of this file · 69 steps", next to the tower's counts.
- The map at the page's edge draws a row with a door as a row with a notch,
  so the heavy lines can be seen from far away.

Definitions of the file get the same door once they have a picture
(`not-a-proof.md`): pressing `reverse` in a row opens its table.

## 3. Signs that explain themselves, and notation

The rule is in `polish.md` (a sign of ours answers for itself where it
stands). This part is about Lean's signs: `ℕ`, `∃`, `::`, `++`.

Lean documents them. Each sign in a printed formula belongs to a term whose
head is a constant, and the data carries that constant's documentation:
`++` is `HAppend.hAppend`, "`a ++ b` is the result of concatenation of `a`
and `b`, usually read "append""; `::` is `List.cons`, "the list whose first
element is `head`, where `tail` is the rest of the list"; `ℕ` is `Nat`, "the
natural numbers, starting at zero".

- Pointing at a sign (not at a letter) shows a card: the sign, how Lean
  spells it (`HAppend.hAppend`), and the first paragraph of Lean's own
  words. Nothing of ours is added.
- Lean's notes for writers of Lean ("Conventions for notations in
  identifiers …") are cut from the card and kept behind "more".
- In the first formula of a page, signs that have a card carry the dotted
  underline that every pressable word has, once. After that they are plain;
  the page must not look like a form.
- A binder word of ours ("there is", "for every") points to the same card as
  the sign it replaces (`∃`, `∀`).

What may be missing: a constant used only as notation is in the data when
some step names it. `Exists` is absent from the list file's constants today.
To check per file; if signs lack their constant, it is a line in an
extractor round.

## Acceptance

- Four squares, the step `rcases hm with ⟨a, b, c, d, rfl⟩`: the board shows
  `a b c d` as new, the changed part of the goal marked, with "`m`" on
  pointing, and "gone with this step: `m`, `hm`". No dagger anywhere on the
  page.
- Four squares, the `prime` row: "proved above" with its count; opens in
  place into the long proof; the board follows a row inside it.
- Bertrand, `Nat.exists_prime_lt_and_le_two_mul`: the row that leans on
  `…_eventually` opens into it; inside, two rows open again
  (`bertrand_main_inequality`, `centralBinom_le_of_no_bertrand_prime`), and
  each of those opens once more. Three levels, the whole development on one
  page.
- `reverse_append`: pointing at `++` and at `::` gives Lean's words.
- The stand-in reader, asked again where it was lost, no longer names
  findings 11 and 12.

## Not in this

- Substituting a lemma's variables with what it was applied to. It would be
  ours, not Lean's.
- A glossary page. The card at the place is the glossary.
