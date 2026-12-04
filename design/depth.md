# Depth

Design note, 2026-12-04. Polish round 2 left one thing that is not polish:
on a phone, a row deep inside a proof has no room (`polish.md`, defect 66).
This is the design for it. It is a scale move, so it is not only for
phones.

## What was measured

Rows per level of nesting, everything unfolded:

| Proof | Rows | Deepest level | Rows at level 6 or deeper |
|---|---|---|---|
| Sensitivity, the main theorem | 37 | 4 | 0 |
| Four squares, the prime lemma | 80 | 5 | 0 |
| Bertrand, the main inequality | 87 | 6 | 1 |
| The machine-written proof | 64 | 11 | 53 |

A proof written by a person stays within six levels. The machine-written
one goes to eleven, and its first five levels hold two or three rows each:
claims that restate the claim, one inside the other, before anything
happens. Depth there is mostly ceremony.

At 390 px a level cost 22 px, so a row at level 11 was 60 to 90 px wide.
At 12 px a level it is about 200 px. Better, not solved: the large proofs
people will bring are of the machine's kind.

## Three moves

**1. Ancestors shared by everything in view cost no room.** (Automatic,
under 600 px.)

When every row on the screen lies inside the same claims, those claims'
rails carry no difference between the rows that can be seen. The column
slides left by those levels, and a one-line strip under the header names
what was slid away: the path of claims, each a word or two, the last one
in full. Scrolling back up to a shallower row slides the column back.

- The slide happens when scrolling rests, by whole levels, eased; never
  while the finger moves.
- The steps between the rows in view are untouched: a child is still one
  step in from its parent.
- The path strip is pressable: a name on it scrolls to that claim's row.
- With motion turned off, the column moves without easing.

To be judged on a coded trial with the machine proof and a twelve-level
case before it is kept. If the column's movement reads as jumpy, the
fallback is move 2 alone.

**2. Go inside.** (By the reader, at any width.)

Any row with steps inside can be entered. The page then shows that part as
if it were the whole proof: its claim where the statement stands, what is
granted at its start on the board, its rows from the margin, the map and
the counts for it alone. Above the claim, the way back: the theorem's name
and the claims on the way down, each pressable. Back in the browser goes
out again, to the same scroll.

- It has its own address, so a claim inside a proof can be linked.
- A claim (`have`) is a lemma that was not given a name. Entering it and
  opening a named lemma in place (`what-a-step-does.md`, part 2) are the
  same move in the two directions.
- The large proof's 188 claims each become a page of ordinary size.
- How it is entered: a small "inside" control at the right of the row's
  count ("53 steps"), and Enter on the keyboard when a row with steps is
  chosen and already unfolded.

**3. Ceremony drawn once.**

A claim that restates the claim, holding only another claim that restates
the claim, is one row: "restated 3 times", which opens to the three. The
reader already recognises such a claim (the row says "restates the
claim"); the nest of them is drawn as what it is. The Lean text is
unchanged and one button away.

This belongs with runs (`large-proof.md`): both draw many steps of one
shape as one.

## What it replaces

Nothing is taken away. Levels still step, at 12 px under 600 px and 22 px
above. These three decide how many levels are on the screen at once.

## Acceptance

- The machine proof at 390 px, everything unfolded, scrolled to its
  deepest rows: no row narrower than 250 px; the path strip names where
  they are; the measurement's "narrow column" bucket is empty.
- Entering `h₂` of that proof gives a page that reads like a proof of its
  own, with a working link and Back.
- Its first five levels are two rows.
- Nothing changes on the three hand-written proofs at 1440 px.
