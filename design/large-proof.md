# The large proof in the reader

Design note, 2026-12-04. The charter's fourth benchmark is "one large
development", and "really large proofs must fit and make sense, and zooming
out must show bigger patterns". The file proving Bertrand's postulate has been
in the reader for a while. This note is the first trial of the other large
thing we hold: `spike/Bench/Large.lean`, a machine-written proof of one
competition problem, 2,107 lines, one theorem. It was built into a separate
copy of the reader; nothing of it is in the repository's app.

## Measured

| | |
|---|---|
| Data file | 35.0 MB; 1.6 MB compressed for transfer |
| Largest parts | tactic steps 15.3 MB, term anatomy 7.0, goals 6.3, term steps 4.5 |
| Page ready (local disk, desktop) | 2.1 s; 107 MB of memory in the page |
| Rows at the default fold | 199, in a page 7,560 px tall |
| One move down (j) | 60 to 90 ms |
| "Unfold all" | 4.1 s; 2,486 rows; 62,800 elements; 334 MB; page 104,000 px tall |
| One move down, all unfolded | 190 to 300 ms |

At 390 px the numbers are the same within a tenth.

## Judged

It works, and at the default fold it is the right reduction: 2,107 lines of
Lean become 199 rows, each a claim with its statement, and any of them opens
to its 5 or 10 steps with their states. The board keeps up: 25 granted facts
are grouped under `f`, the used ones dark, the rest behind "show 13 more".

It fails the charter in three ways.

1. **It does not show the pattern.** The proof is five opening claims
   (`f 1004 = 1001` down to `f 1000 = 997`) and then one idea carried out
   188 times: `f 999 = 998`, `f 998 = 997`, … `f 994`, then `f 989`,
   `f 984`, … down to `f 84 = 997` in steps of five. Each of the 188 is
   proved by the same ten lines with other numbers in them, and each leans
   on the claim for the number five higher. A reader sees a wall of
   near-equal rows and must find the rule alone. Zooming out shows the same
   wall, smaller.
2. **Unfolded, it is slow.** A fifth to a third of a second for each move is
   not smooth.
3. **The author's words are shown raw.** The statement in the source is
   written with TeX (`$f(n)=\begin{cases}…$`) and wiki brackets. The page
   prints the characters.

Not a failure of the reader, but a fact for hosting: a 35 MB file is above
the 25 MB a file may have on the static hosting in `platform-options.md`.
The data of a large proof has to arrive in parts.

## Directions, ours

Mock-up: `brainstorm/round-7/mock-run.png`.

### A run: many steps of one shape

Two steps side by side are **of one shape** when their Lean is the same
except for the numbers and the local names in it: the same kind of step, the
same statement once its numbers are replaced by holes, and the same shape of
sub-proof, compared in the same way all the way down. This is read from the
term trees and step trees in the data. It is never judged from how the text
looks.

A **run** is four or more consecutive steps of one shape. The reader draws a
run as one thing:

- **One row for the run.** The statement once, with its holes shown as
  slots (the tint of a place, as in the induction picture): `f ▢ = ▢`. Next
  to it, how many, and the first and last.
- **What varies, as a table.** One column for each hole. Here: the argument
  (999, 998, …, 84), the value (998 and 997), and the earlier claim each
  one leans on. A long table is drawn small, as a strip one can run a finger
  along; the rule of a column is stated when it is exact (down by five each
  time; 997 and 998 in turn) and only when the data proves it exact.
- **How each is proved, once.** The ten steps with the same slots in them.
  Choosing a rung fills the slots with its numbers.
- **Every rung is still there.** The run opens into its rows as today. A
  link to a step inside a run opens the run at that rung. Nothing is hidden
  that cannot be reached in one action.
- **What breaks the run is shown as a break.** The first five claims here
  use the other hypothesis and five steps; they are a run of their own.
  One odd rung in the middle of a run ends it and stands alone.

Where it sits among the scales: project, theorem, proof outline, **run**,
single step. In the strip at the page's edge a run is one block with a
count, not 193 stripes.

The same idea should serve wherever a proof repeats itself: many cases of
one shape, a list of numbers checked one by one. It is the nearest thing in
a proof to a loop, and it is how a person would tell this proof: "the same
step, 188 times, down from 999 to 84".

### A function by the points known of it

Every fact of the form `f a = b` with numbers for `a` and `b` is a known
point of `f`. The stage can draw them: the numbers `a` along a line, each
with its value, the newest in gold. In this proof that picture is the whole
argument seen at once: the rule `f n = n - 3` from 1000 up as a granted
stretch, and below it the known points appearing one rung at a time,
alternating between two values, walking down to 84.

Honest limits, as for every stage picture: only what is granted is drawn;
"not to scale" unless it is; a point is a point, never a curve through
points.

### Only the rows near the eye are on the page

With thousands of rows open, the page holds only those near what is seen,
and the rest take up their height without being built. Search, links to a
step, the strip and the keyboard must behave exactly as if everything were
there. The target: a move takes one frame at any size.

### The author's TeX

Mathlib's own documentation typesets the TeX in its docstrings, so readers
of Lean expect it. Our rule stays that the author's words are the author's:
typeset what is marked as mathematics, change nothing else, and keep the raw
text one action away. The cost is a typesetting library fetched only by
pages that have TeX in them. Wiki brackets (`[[set]]`) are not Lean's
convention; they stay as written.

## What a run needs from Lean

"Of one shape" must be Lean's judgement, not ours on the text. For every
step that is an item of a sequence, as the author wrote it:

- **A fingerprint of its syntax tree** in which each number and each name of
  a local thing (a hypothesis or variable in scope, or a name the step itself
  introduces) is replaced by a hole. Names of library facts and of tactics
  stay: two steps that call different lemmas are not of one shape.
- **Its holes in order**: where each is in the source, what kind (a number,
  a local in scope with its id, a new name), and its text.

Two steps with equal fingerprints have the same holes in the same places, so
the reader lines them up by position to make the table. A column that is the
same in every rung is not a column: it goes back into the shape (here
`h₁`, the hypothesis every rung applies). Columns that agree in every rung
are one column (here the three places a rung writes its own number). A rule
for a column ("down by five") is computed from the numbers and stated only
when it holds for every rung.

The function's known points need nothing new: a fact `f a = b` with a
function in scope applied to a number is already recognisable in the trees
the data carries.

## Decided before building (2026-12-04, evening)

The data is there: the extractor's round 8 gives every step of a sequence
its key and the file its holes (`spike/README.md`, "Shapes"). Counted on
that data: the machine proof has two runs, of 5 and of 188. On the whole
shelf and the book there is one run (four equal steps in one exercise's
solution); pairs and triples of one shape occur about twenty times and are
not runs. A run is a picture for proofs that repeat themselves, which today
means the machine-written kind. It is built for that benchmark and must cost
the others nothing.

A test file of our own, `spike/Bench/Runs.lean`, has one of each case
below, so that nothing depends on the 35 MB file being at hand.

**The columns.** A rung's places come from two sources: its holes in the
source, in order, and the places where the rungs' printed statements differ
(a claim's statement, a case's goal). Five cases closed by `norm_num` have
no holes at all, and their goals differ in one place; that place is a
column.

- A place that equals a source column in every rung is that column.
- A column equal in every rung goes back into the shape.
- Columns equal to each other in every rung are one column.
- The name a rung gives its own claim labels the rung; it is not a column.
  Names made inside a rung (`s`, `h₇₁`) get no column: they are shown as
  the chosen rung has them.

**A rule is stated only in one of these forms, and only when it holds for
every rung.** Otherwise the column shows its first and last value and the
strip, and says nothing.

| Column | Rule | Said as |
|---|---|---|
| numbers | one difference throughout | "down by 5 each time, from 999 to 84" |
| numbers | one difference, then another, changing once | "down by 1 five times, then down by 5 each time" |
| numbers | two or three values in turn | "998 and 997 in turn" |
| a fact leaned on | its statement fits the run's own shape, and one of its places is this rung's place plus a fixed number | "the claim for the number 5 higher" |

The last one is checked on the statements, not on the order of the rungs:
the first rung of a run leans on a claim made before the run, and the rule
must hold for it too.

**The words.** "188 claims of one shape", "5 cases of one shape",
"4 rewrites of one shape"; for any other kind of step, "4 steps of one
shape". A run with no column says how each is closed instead: "5 cases,
each closed by `norm_num`".

**A run inside a run** is a run: the shape of a rung is shown once, and the
run inside it is drawn there as a run.

**Folded by default.** A run is one row until opened. Opened, it shows its
shape, the first two and last two rungs, the chosen rung with its own rows,
and "N more" between; every rung can be reached.

**The sign** of a run is three short bars. Like every sign of ours it
answers for itself where it stands (`polish.md`).

## Order

None of this is started. Runs and the function's points are one round,
for the second builder once the pages for Lean that is not a proof are in.
Building only the rows near the eye is a round of its own after it: it
touches how every row is found, focused and linked, and comes after the
round on operating the page.
The acceptance test for all of it is this file: after it, the first screen
should say "188 claims of one shape, from 999 down to 84" before the reader
has scrolled.
