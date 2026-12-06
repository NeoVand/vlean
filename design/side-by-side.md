# The reader, begun again: Lean and its reading side by side

Design note, 2026-12-04, late. The owner opened the running site for the
first time today and found that it fails the promise. Their words are in
`CLAUDE.md` ("The owner's first look at the running site"). This note is
the answer. It replaces the layout of the file's page and the proof's page,
the header's switches, the strip, the board as a panel, and the row marks.
What is kept is underneath: Lean's data, the model of steps and states,
the name cards' content, the typeset formulas.

## What went wrong, seen on Euclid's theorem

The Lean is ten lines. Our page showed nine rows like

    f1 : n ! + 1 ≠ 1  by  ne_of_gt  from 1 < n ! + 1  ▸ 3 lemmas      have

with a diamond, a dot or an asterisk before each, no code in sight, and
around them a strip ("STILL TO SHOW"), a panel ("GRANTED 1 · by object /
in order"), a small picture with "to say it: 112 · to prove it: 2,439 · on
3 axioms", and four switches in the header. Every piece was true and none
of it explained anything. A row was the Lean line set in another typeface.
What the lemma says, the one thing the code leaves out, was behind a hover.
The proof itself was behind a link reading "proof, 9 steps".

The page asked the reader to learn our notation before they could read
Lean's. That is the failure. The rules below come from it.

## Five rules

1. **Lean and its reading are seen together**, line beside line. The
   reader never chooses between them and never loses their place.
2. **Everything needed to follow the proof is on the page**, open, in
   reading order. A press or a hover may add; it never reveals something
   the argument needs.
3. **The page speaks in sentences** a person would say to another person.
4. **Nothing is drawn that does not say what it is.** A mark has a word
   beside it. A picture has a caption that says what it shows.
5. **The page teaches.** Where the reader meets a Lean word for the first
   time, the page says what it does.

## The page

One page per file. The whole file is on it and scrolls as one piece. A
declaration's own address (`/read/<file>/<decl>`) is that page scrolled to
the declaration.

Two columns, aligned block by block:

- **Left: the Lean**, as the author wrote it, in a code face, with line
  numbers and syntax colours.
- **Right: the reading** of the block beside it.

A **block** is a piece of the source that means one thing: a comment, a
declaration's statement, one step of a proof, a closing line. Each block is
one row of a two-column grid, so the two columns stay level by layout and
not by script. A step inside a step (the steps that prove a claim) is
indented in both columns by the same amount. Indentation is how nesting is
shown; there is no rule, bar or bracket down the side of anything.

Pointing at a block tints the same block in both columns. That is the only
thing pointing does on this page.

Lines of the file that are not a declaration (imports, `open`, `namespace`,
`section`, `end`) are shown as code. Their reading is one short sentence
the first time each kind appears ("`open Nat`: from here on, names that
begin with `Nat.` can be written without it") and nothing after that.

### The reading of a statement

The statement in words and symbols a mathematician would write, then
nothing else:

> **Theorem.** For every natural number n there is a number p with n ≤ p
> and p prime.

The author's docstring is shown above it as the author's words. The
conditions of a theorem are listed when there are more than fits a
sentence, as the present "shape" does, without its switch: the Lean
statement is already beside it.

### The reading of a step

In this order, all of it visible:

1. **An icon and one word for the kind of step**: Define, Fact, Claim,
   Suppose, Take, Rewrite, Cases, Induction, Calculation, Contradiction,
   Conclusion, and "Lean checks" for a step that closes a goal by
   computation (`norm_num`, `simp`, `decide`, `omega`…). About a dozen
   kinds, each with one icon, the same everywhere.
2. **One sentence** saying what the step does, with the mathematics
   typeset.
3. **Why it holds**: each library fact the step uses, by name, *with its
   statement written out*. This is the thing the code does not show and
   the reason the reading column exists. With more than three, the first
   three and "and 4 more", which opens in place.
4. **What changed**, only when the sentence has not already said it: "Now
   we also know …" for what the step added, "Left to prove: …" when the
   goal is different after the step. Never the whole list of what is
   known; that is one press away, in place, under the step ("Everything
   known at this point").
5. **A note on the Lean word**, the first time the word appears on the
   page (see "Teaching").

A comment the author wrote inside a proof is the author explaining the
proof. It is shown in the reading column, as the author's words, at its
place.

**Three things the whole files showed, 2026-12-05.** With the data that
prints whole files (Wilson, Schröder–Bernstein), three readings failed
"compress":

- *A sentence quoted fifteen lines of Lean.* `let ⟨i, e⟩ := show … from
  Classical.by_contradiction fun h => …` was read as "From" followed by
  the whole term. Lean quoted in a sentence is short or it is not quoted.
  A term over 60 characters is said by the facts it is built from, in
  the order written, and the sentence points at its line ("This follows
  from A, B and C, put together as the Lean on this line does"; `unlong`
  in `reading/read.ts`, guarded by `reading/long.spec.ts`). A `show P by
  …` taken apart is a claim proved on the lines below.
- *A proof written as a term has steps too.* `fun h => have h : … := …;
  let ⟨f, hf⟩ := …; have : f ∈ s := …` is the same proof as `intro h`,
  `have`, `obtain`, `have`, written without `by`. Today it is read as one
  row with one Why line for ten lines of Lean. It must be read step by
  step, from Lean's record of each `have`, `let`, `fun`, `show` and nested
  `by`. This is the same work as chapter 8 (a proof as one expression),
  at full size.
- *A rewrite with seven rules is a wall.* One paragraph, the unchanged
  side of the equation printed seven times. A rewrite with three or more
  rules is a list, a line a rule; a side that no rule touches is said
  once.

### Euclid's theorem, as the page should read

Illustration of the voice and the amount. The statements of the lemmas
come from the data, never from us; the sentences come from the kind of
step.

| Lean | Reading |
|---|---|
| `theorem exists_infinite_primes (n : ℕ) :`<br>`    ∃ p, n ≤ p ∧ Prime p :=` | **Theorem.** For every natural number n there is a number p with n ≤ p and p prime. |
| `let p := minFac (n ! + 1)` | **Define** p to be minFac (n! + 1).<br>*minFac n is the smallest prime factor of n.* (Mathlib's description of `Nat.minFac`.) |
| `have f1 : n ! + 1 ≠ 1 :=`<br>`  ne_of_gt <\| succ_lt_succ <\| factorial_pos _` | **Fact f1.** n! + 1 ≠ 1.<br>Why: `factorial_pos`: 0 < n!. `succ_lt_succ`: if a < b then a + 1 < b + 1. `ne_of_gt`: if a > b then a ≠ b.<br>*`have` states a fact, proves it at once, and gives it a name to use later.* |
| `have pp : Prime p := minFac_prime f1` | **Fact pp.** p is prime.<br>Why: `minFac_prime`: if n ≠ 1 then minFac n is prime. It is given f1. |
| `have np : n ≤ p :=`<br>`  le_of_not_ge fun h =>` | **Claim np.** n ≤ p.<br>Why: `le_of_not_ge`: if a ≥ b is false then a ≤ b. So it is enough to show that p ≤ n is impossible: |
| `    have h₁ : p ∣ n ! :=`<br>`      dvd_factorial (minFac_pos _) h` | **Suppose** h: p ≤ n.<br>**Fact h₁.** p divides n!.<br>Why: `dvd_factorial`: if 0 < m and m ≤ n then m divides n!. `minFac_pos`: 0 < minFac n. |
| `    have h₂ : p ∣ 1 :=`<br>`      (Nat.dvd_add_iff_right h₁).2 (minFac_dvd _)` | **Fact h₂.** p divides 1.<br>Why: `minFac_dvd`: minFac n divides n, so p divides n! + 1. `Nat.dvd_add_iff_right`: if k divides m, then k divides n exactly when k divides m + n. With h₁. |
| `    pp.not_dvd_one h₂` | **Contradiction.** `Prime.not_dvd_one`: a prime does not divide 1. But h₂ says p divides 1. So the claim np holds. |
| `⟨p, np, pp⟩` | **Conclusion.** p is the number asked for: n ≤ p by np, and p is prime by pp. |

Ten lines of Lean, and beside them what a reader needed and did not have:
what each name of the library says.

### Above the two columns

One bar, belonging to the page, with words on every control:

- **View**: Side by side · Reading only · Lean only. (On a narrow screen
  the page is one column: each block's Lean, then its reading under it.)
- **Detail**: Steps · Steps and reasons · Everything (since 2026-12-05,
  in place of "Explain Lean words: on or off"; see "Compress, measured").
  The shelf opens at Steps, the tutorial at Steps and reasons.
- **Symbols**: typeset or as typed.
- Find, and the theme.

Nothing else. No Threads, no Stage, no "?" that opens a list of marks. A
page that needs a legend has too many marks.

Beside the columns on a wide screen, the file's contents: its
declarations by name, each with its kind's icon, the one in view marked.
It is a list of words that scrolls the page. It replaces the map.

### What leaves the page, and where it goes

| Was | Now |
|---|---|
| Strip "STILL TO SHOW" under the header | Gone. "Left to prove" is said at the step that changes it. |
| Board panel (granted, by object / in order) | Gone as a panel. "Everything known at this point" opens under a step. |
| Row marks (diamond, dot, square, asterisk), the Lean word at the row's right | An icon with its word; the Lean itself is in the left column. |
| "▸ 3 lemmas", chips with cards on hover | The lemmas and their statements, written out. |
| Tower and "to say it: 112 · to prove it: 2,439" | Off the proof's page. At a theorem's end, one sentence: "This proof uses 9 facts from the library", and their names. The picture returns only with a caption a newcomer understands. |
| Stage switch in the header | A picture, where there is one, stands at the step it shows, with its caption. No switch. |
| Threads | Gone from the default page. To be reconsidered as "where is this fact used", next to the fact. |
| Brackets and side bars on boxes | Gone. A box is a plain rectangle with even padding, or there is no box. |
| "proof, 9 steps" link on the file's page | Gone. The proof is on the page. |

## The words

- Whole sentences: a capital, a full stop.
- The mathematics first, the Lean word second.
- Ordinary words: "we know", "left to prove", "because", "so", "suppose".
  One word for one thing, everywhere.
- A label is something a person would say aloud: "What we know", "Left to
  prove", "Why".
- No private vocabulary and no telegrams: not "granted", "still to show",
  "9 rows shown", "by object", "to say it: 112".
- A number never stands without its noun and its meaning.
- Lean's own text (a name, a line of code) is in the code face and is
  never bent into a sentence's grammar.
- What we wrote and what Lean or the author wrote are told apart: the
  author's words are marked as the author's, a library description as the
  library's, a note of ours is plain.

Every string of the page is read aloud once before it ships. One that
sounds like a label printer is rewritten.

## Icons

One family of line icons, one weight, used in three places only: the kind
of a step or a declaration (always with its word), a control (always with
its word, except close and theme), and the three kinds of note (author,
library, Lean word). An icon never stands alone as the only way to know
something.

## Syntax colours

The colours follow what a thing *is*, which the data knows: Lean's
keywords, tactic names, names from the library (each can be pressed to see
its statement in place), names local to the proof, numbers and strings,
comments. Light and dark. The code face keeps Lean's symbols aligned.

## Teaching

Three layers, from nearest to the reader outward.

**A note on a Lean word, where it is first met.** One sentence of ours in
plain words ("`intro h` takes the "if" part of what is left to prove and
calls it h"), and under a press, Lean's own description from its
documentation, which the data carries. Ours is written once per word, for
the fifty or so words that make up nearly all proofs, and reviewed like
every other string.

**Learn to read Lean**, a tutorial of its own, linked first on the welcome
page. Short chapters, each a page of prose with real Lean beside its
reading, made with the same two columns from Lean files we write and Lean
checks:

1. Why Lean: what it means for a computer to check a proof, and why
   mathematicians and AI researchers care.
2. A first theorem: a statement, its name, its proof.
3. What is known and what is left to prove: how a proof moves (`intro`,
   `exact`, `apply`).
4. Rewriting and calculating (`rw`, `simp`, `calc`, `norm_num`, `ring`).
5. And, or, there exists, for all (`constructor`, `obtain`, `use`,
   `cases`).
6. Facts along the way and proof by contradiction (`have`, `suffices`,
   `by_contra`).
7. Induction.
8. Proofs written as expressions (`fun`, `⟨ , ⟩`, `<|`).
9. The library: how to read a name like `Nat.dvd_add_iff_right`.
10. Reading a real proof: Euclid's theorem, line by line.

Each chapter ends with two or three proofs to read alone, with questions
and their answers.

**A guide's notes on the famous proofs.** For the proofs on the shelf, a
few sentences of ours at the turns of the argument ("the idea: if p were
at most n it would divide both n! and n! + 1"). Marked as ours, never
mixed with what Lean says, and absent from files nobody has written notes
for. To be shown to the owner on one proof before any more are written.

### How the teaching is made (decided 2026-12-04, while the first version was built)

- **A chapter of the tutorial is one Lean file** (`spike/Learn/`). Its prose
  is in its module docs, its examples are real declarations, and Lean
  checks all of it; `spike/tools/learn.py` writes nothing for a file with
  an error. The page draws it with the reader's own blocks and columns.
  The lines before the first module doc (header, import, namespace) are
  not part of the chapter's text; the foot of the chapter says it is a
  Lean file and links to the whole of it.
- **A module doc is drawn as prose across both columns**, in every file,
  not as code beside a copy of itself. On a shelf file it is the author's
  words. In the "Lean only" view it is the comment as written.
- **To read alone.** At a chapter's end the Lean is open and each reading
  is folded behind "Show the reading". This is the one place where a press
  reveals something, and it is the exercise: the reader tries first.
- **A guide's notes** are a small file per proof
  (`app/src/lib/reading/guides/<slug>.json`): a line, a title, a few
  sentences. First on Euclid's theorem only.
- **Library facts in the tutorial are chosen for how they print.** A fact
  whose statement Lean prints with `m.succ` or five bracketed conditions
  is not used in the first chapters when another says the same plainly
  (`Nat.le_add_right_of_le` and not `Nat.le_succ_of_le`). Chapter 9 is
  where the bracketed conditions are explained.
- **A chapter is the reader's hardest test, and is listed only when the
  reading beside it is right.** The prose says, line by line, what a
  reader should see happen. Where the reading says less, or otherwise,
  the reading is at fault and is fixed; the prose is not bent to it.
  Chapters 4 and 5 (2026-12-05) found: a rewrite with several facts hid
  the states in between; `rw … at h` said a new fact was known; a
  `calc` step left its blank unfilled and its reason unsaid; a known
  "and" taken apart read as a fact; the cases of an "or" carried Lean's
  `inl` and `inr`; `left` and `right` had no sentence; and the picture
  drew a `calc` as the same claim three times. A chapter whose reading
  contradicts its prose is written, checked by Lean and kept off the
  contents until the reading is right.
- **All ten chapters are written (2026-12-05); 1 to 7 are listed.**
  Chapters 6 to 10 found more. Sentences that say something false, which
  alone keep a chapter off the contents: a theorem's condition is lost
  when it is a "not" or a ≠ (chapters 6 and 9); a definition's formula is
  cut in two by the "Known here" control, so that `let p := minFac (n ! +
  1)` reads "Define p to be (n ! + 1)." (chapter 10, and the shelf's
  Euclid). Sentences that say too little: `by_contra` and `contradiction`
  do not say what is supposed or which facts collide (6); the cases of an
  induction are not named with their hypothesis (7); a proof with a blank
  is "not read yet", a part in brackets repeats the Lean and does not say
  what it proves, and pointed brackets do not say their parts (8); "every
  instance of Preorder α", a fact reached with the dot loses its full
  name, and a `variable` line does not say what it declares (9); `obtain`
  from a theorem reads "from what we know", and `.2` after an "if and only
  if" has no direction (10). The contents says of a held chapter that it
  is written and opens once its reading has been checked. Chapter 7 was
  listed the same day, once its reading named the cases of an induction
  with their hypothesis. Chapter 8 waited for data: a proof written as
  one application had no record of what each of its parts proves, so
  its reading was true and said less than its prose promised. Chapters 9
  and 10 read right and waited behind it, since they build on it.
- **All ten are listed (2026-12-05, later).** With Lean's record of each
  part of a term, the reading says a one-expression proof from the
  outside in, one statement at a time ("This is `Nat.le_add_right_of_le`,
  used for a ≤ c. And a ≤ c is `Nat.le_trans`, used for h₁ and h₂."),
  what Lean put in a blank, and, once, what the dot does. I read chapters
  8, 9 and 10 line by line against their prose before listing them.
- **A function is printed the way the file writes it** (decided
  2026-12-05; the data round that builds it is running). Lean prints
  `(2 * n).sqrt` where Bertrand's file writes `sqrt (2 * n)`, and the
  reader has both in front of them. Two rules were tried and measured
  against the sources. Function form everywhere put a long name in 2,330
  of 4,421 changed strings (`SimpleGraph.degree graph v`). Function form
  wherever the name prints short matched the source for half the
  functions it changed and left it for the other half: four-squares
  writes `.natAbs` thirteen times and never `natAbs x`. So the file is
  asked: per file and per function, the form its author uses more often
  is the form of every goal, fact and library statement on that page; a
  function the file never writes keeps Lean's default. Every string is
  still Lean's own printing, with one printing option set at chosen
  positions; nothing is rewritten.
- **A library fact's statement is printed in the file's scope**, with the
  file's own opens and notation and nothing more. Opening the fact's own
  namespace as well was tried: it shortens `Finset.Icc` to `Icc` in the
  statement while the goal above it still says `Finset.Icc`, and the
  reader matches the one against the other.
- **The data round with both rules is accepted (2026-12-05).** Measured
  on 4,654 applications the files write: 86.4% are printed in their
  author's form, against 84.8% with Lean's default. Almost all of what
  remains (589 of 633) is written with the dot where Lean cannot print
  one (a theorem such as `h₁.trans h₂`, `Nat.Prime`); the reading quotes
  such terms from the source. The same round gives every proof written
  as one expression a record of what each of its parts proves, and a
  table of what Lean put in each `_`. Chapter 8 waited for these.
- **A break never depends on a mark inside a box that does not wrap**
  (2026-12-05, measured). Firefox had never wrapped a typeset formula.
  Sixteen forms of break mark were tried on a real formula in the three
  engines GitHub runs. Firefox honours none while the boxes around the
  mark are `nowrap`, not even a real space in a span that wraps; it
  wraps as soon as the boxes may. Chromium and Safari's engine are
  lenient in different ways. So what must stay together is put in a
  no-wrap box of its own, and breaks stand between such boxes, in boxes
  that wrap: in a formula, before "Known here", after a sentence's last
  formula. A guess about an engine that does not run on the building
  machine is settled by a measurement on GitHub, not by reasoning.
- **A "not" is said in words only when it covers the whole statement.**
  Lean's `¬` binds tighter than ∧, ∨, → and ↔. `¬a ∧ b` was read "a ∧ b
  does not hold", which is false; it is now left as Lean prints it.
- **A long term does not belong in a sentence.** Ten sentences on the
  shelf repeated a Lean term of more than 60 characters beside the same
  term in the Lean column. Such a sentence names the facts the term is
  built from and points at the line; the Why lines give their
  statements. With the records of what each part proves, a term of a
  few levels is read part by part instead (chapter 8's way).
- **Statements are drawn from Lean's pieces, or from their text.** A
  library fact's statement once came from Lean as text without pieces,
  and a small reader of Lean's operators (`reading/infix.ts`) read its
  shape from the text. Measured against every formula Lean did give
  pieces for, it never differed (4,752 formulas), but it read shape from
  text, which "faithful" does not allow. Data round 11 gives Lean's
  pieces for a library statement, for what each part of a term proves
  and for what a blank stands for, wherever the statement holds a power,
  a root, a division, a natural subtraction, a sum or product, an
  absolute value, a floor or ceiling, a binomial or a factorial. The
  operator reader is deleted; a statement without pieces is drawn from
  its text by the plain typesetter.

## Compress, measured (2026-12-05)

The charter says a view larger than the text it explains has failed, and
the owner said of the first site that it was "more complicated than the
source code". Measured on the live shelf, at 1440 px: the reading column
is 2.5 to 6.7 times the height of the Lean beside it (Vitali 2.5, Bertrand
3.4, Euclid 4.7, Wilson 6.2, the birthday problem 6.7), and since rows are
aligned, the Lean is pulled apart by as much. On a small proof the room
goes to the guide's notes and the notes on Lean words, which is teaching
and is meant. On a large one it goes to the step sentences, which print
what is left to prove after each step (Bertrand: 143 sentences, 6,600 px),
then to the Why lines (4,000 px).

What follows from it, in the order it is built:

1. **Nothing is said twice.** A fact with a nested term said its lemmas
   in the sentence and again in the Why lines. Why a step holds becomes a
   short derivation, said once: the outermost fact with its statement,
   and under it, indented, each part as "the statement it proves, by the
   fact that proves it". It is the term's tree drawn in words, it is what
   the code leaves out, and it takes half the lines:

       Fact f1. n ! + 1 ≠ 1.
       Why  ne_of_gt: if b < a, then a ≠ b.
              1 < n ! + 1, by Nat.succ_lt_succ: if n < m, then n + 1 < m + 1.
                0 < n !, by Nat.factorial_pos. Lean filled in the blank with n.

2. **A rewrite of several rules is a list**, and a side of the equation
   that no rule touches is said once.
3. **A second scale.** The page has one scale, every step. A long proof
   needs the scale above it: its moves (the facts it establishes on the
   way, its cases, how it ends), a handful of lines at the proof's head,
   each leading to its step. For a small proof the picture "How this
   proof moves" is that scale; for a large one nothing is, yet. And the
   scale above that: the file's declarations, as a list that stays beside
   the page. Not built before the owner has seen the first two and said
   what they make of the page as it is.

4. **What the worst page shows** (the birthday problem, 6.8). One number
   of 59 digits is printed some twenty times, whole, inside a rewrite of
   five rules. A long numeral is set in groups of three digits (typeset
   only; copying still gives Lean's digits), and with item 2 the side it
   stands on is said once. Whether a large part that repeats should get a
   name on the page ("N stands for …") is open: it is how a mathematician
   would write it, and it is a step away from "as Lean prints it".
   `all_goals` reads "Part." twice with the same statement; it should say
   once that the next step is done for every part that is left.

The measure is kept: reading height over Lean height, per shelf page, is
looked at after each round, and a round that raises it says why. On
2026-12-05 after the data swap and chapter 8's reading: Vitali 2.5,
chapter 7 2.9, Schröder–Bernstein 3.2, the IMO problem 3.3, Bertrand 3.4,
four squares 3.4, Königsberg 3.5, Fermat 4.0, two squares 4.1, Euclid 4.3,
Wilson 4.5, √2 4.6, Sensitivity 4.7, Cantor 5.4, the birthday problem 6.8.

### How much the reading says: three levels (under trial, 2026-12-05)

Items 1, 2 and 4 are built and the ratio hardly moved (Euclid 4.3 to 4.1,
the birthday problem 6.8 to 7.0, Bertrand 3.4 to 3.5): what was saved went
to reading what had not been read at all. Where the height goes, measured
on the shelf: the step sentences 15 to 58 per cent, the reasons ("Why") 1
to 26, what changed after a step 0 to 22, the notes on Lean words and the
library's descriptions 5 to 26, the guide's notes up to 33. Turning the
notes on Lean words off takes a tenth to a quarter away and no more. So
saying each thing once is not enough: a page that says everything at every
step is three times its Lean whatever the wording.

The lever that is left is the reader's: how much the reading says. One
control in the bar, in place of "Explain Lean words", with three levels:

- **Steps.** Each step's sentence, and nothing under it. A step that has
  more to say carries a control beside its sentence, with its word
  ("Why"), that opens that step's reasons, what changed and its notes in
  place. The rows stand close, so the Lean column reads nearly as the file
  does.
- **Steps and reasons.** With the Why block and what changed after each
  step. The tutorial's pages open here, as they do today.
- **Everything.** With the notes on Lean words, the library's
  descriptions and the guide's notes at single steps. The shelf's pages
  open here, as they do today.

**Built the same day, and what the first look at it changed.** Reading
height over Lean height at 1440 px, at "Everything", "Steps and reasons"
and "Steps": Euclid 4.1, 2.6, 1.7; Bertrand 3.5, 3.2, 1.7; Wilson 4.6,
3.8, 1.8; four squares 3.4, 2.9, 1.8; Vitali 2.5, 2.2, 1.3; Sensitivity
4.7, 4.3, 3.0; the birthday problem 7.1, 5.9, 3.1. At "Steps" the lines
of Euclid's proof stand one under another again, each with its sentence
beside it. That is the page the first design meant and did not reach.

Three decisions follow, the first of them against what this note said a
few hours earlier ("the default does not change until the owner has
flipped it"):

- **The shelf opens at "Steps".** The charter's rule is that a view larger
  than the text it explains has failed; "Steps" is the only level near
  it, and what a page opens at is the first thing the owner sees. The
  owner's verdict ruled out putting behind a press "what is needed to
  follow a proof". At "Steps" every step of the proof is said on the
  page, in order, and the reason for any one of them is one press away,
  on its own row. Whether that keeps the rule is the owner's to say; it
  is reported to them as a decision of ours that one word reverses. The
  tutorial's pages still open at "Steps and reasons": there the reasons
  are what is being taught.
- **One control on a row, one word.** Round 1 put "Why" (or "More") and
  "Known here" on every row: two chevrons a line. At "Steps" a row has
  one control, "Explain", and "Known here" stands inside what it opens.
- **A note about a whole theorem stands above the theorem.** The guide's
  "What the statement says" and "The idea of the proof" stood in the
  right column between the theorem's line and its first step, and left
  the Lean column empty for 250 px there. They are an introduction, not
  the reading of a line: they are set across the page above the theorem,
  at every level, and the Lean under them is whole.

Still open:

- **A sentence at "Steps" said less than its Lean. Built (f8ffdc4).**
  `have pp : Prime p := minFac_prime f1` read "Fact pp. p is prime." and
  the name of the fact that proves it was only in the Lean. The step's
  sentence now carries a short reason, names without statements: "Fact
  pp. p is prime, by `minFac_prime` from f1." The fact's statement stays
  under "Explain". Read on all 47 pages afterwards; what that reading
  found is with the builder: glue such as `Iff.mpr` named as if it were a
  theorem, "(Lean calls it this.)" said 106 times, a `by` inside a term
  that says "Lean checks this" with nothing for "this" to point at, a
  note on the tactic `ext` shown for a theorem that is named `ext`.
- **What reading all 47 pages found, built (round 11).** Glue such as
  `Iff.mpr` is left out of a sentence and said in the reasons by what it
  does ("read from right to left"; the list is `lean-glue.json`, 14
  names). A fact stated without a name is "Fact `this`", and why is said
  once a page (it was "(Lean calls it this.)" 106 times). A check inside
  a term says what it checks ("Lean checks 0 < 512 by calculation"; 299
  sentences no longer say "Lean checks this"). `conv` names the part it
  works on. No hole's name reaches the page. After "This is" stands one
  name. A note on a Lean word is shown where the word is used as that
  word (a theorem named `ext` no longer shows the tactic's note).
- **Tried and not built: a stated fact said as a theorem's statement
  is.** "Claim A. ∀ a ∈ t', r a ≤ 1." against "Theorem. For every natural
  number n, there is …". On a sample of 23 stated facts it read better
  for one ∀ over a plain binder, worse for ∃ and for nested statements
  ("there is a natural number m such that m < p and 0 < m and there is a
  natural number a, a natural number b, …"), and for 5 of the 23 the
  data has no shape to read from, so the page would say some facts in
  words and some not. The formulas stay. What the newcomer lacks is not
  the rewording but the symbols: nothing on the page says what ∀, ∣, !
  or ↑ mean. Notes on symbols, where first met, as for Lean's words:
  the table is being written and checked against Lean's sources.
- **The tests had come to see less.** With the shelf opening at "Steps",
  the width and line-break tests opened pages that showed only the step
  sentences. They now open each page at "Everything", and the width test
  at 390 px also as the page opens (c86c8d8). A default that hides
  content is a change to every test that opens the page: check what each
  one still sees. (Two Firefox failures at 280 px, which I first took to
  have gone quiet for this reason, pass at "Everything" too: they are
  intermittent, as is a page found 428 px wide at 390 px with nothing
  past its edge. The likely cause is one: a formula too wide for its
  column is drawn, measured, and drawn again, and a slow runner measures
  between the two. With the typesetter.)
- **A control alone on a line.** On the live site "Explain" or "Known
  here" begins a line by itself 228 times at 1440 px and 687 times at
  390 px (of 2,053 controls on 47 pages), after words as well as after
  formulas. With the builder; the measure is that count at zero.
- **It is not the second scale** of item 3. A proof of 140 steps at
  "Steps" is still 140 sentences. The scale above (a proof's moves, a
  file's declarations) is still to come, and still waits for the owner.
- **Measured again with all three decisions live** (3148df6), at
  "Everything", "Steps and reasons" and "Steps": Euclid 3.8, 2.3, 1.5;
  Cantor 4.4, 1.9, 1.5; the square root of 2 3.9, 2.9, 1.6; Wilson 4.3,
  3.4, 1.6; two squares 3.3, 2.1, 1.5; four squares 3.4, 2.9, 1.6;
  Bertrand 3.4, 3.0, 1.5; Schröder–Bernstein 3.6, 2.8, 1.8; Königsberg
  2.4, 1.6, 1.4; the birthday problem 4.7, 3.5, 1.8; the IMO problem 3.1,
  2.9, 2.0; Fermat 3.4, 2.2, 1.5; Sensitivity 3.6, 3.2, 2.0; Vitali 2.5,
  2.2, 1.2. At "Steps" every page of the shelf is between 1.2 and 2.0
  times its Lean. The three pages that stood at 3 came down with the
  reading of Lean that is not a proof and with the notes moved above
  the theorem.
- **Two things seen on the live page**, with the builder: "Explain"
  begins a line by itself when its sentence ends in a formula; and the
  two notes above a theorem keep a rhythm of their own (the second
  begins at 840 px, the reading column at 1045 px) where they should
  stand on the page's two columns. The welcome page's example still
  shows the old look and is to be drawn as a page now opens.

## Every page scanned, not sampled (2026-12-05)

Until today a round was checked by reading the sentences it was meant to
change. That misses classes of fault nobody was looking for. `/side/Kinds`
showed "500" for three hours (one step listed twice in a block; no test
opened the page). Königsberg, on the welcome shelf, said of `inductive Verts` "The proof
of this statement is not read yet", and of a definition by cases
"Conclusion. This is 2." Six sentences on the shelf ended "it is enough to
prove ." with nothing after.

So the reading of all 47 pages (5,514 sentences) was scanned for classes of
faulty text. What it found, by class:

- **Lean that is not a proof read as a proof.** A type, a definition, a
  notation, an instance read with "Conclusion", "used for", or "the proof is
  not read yet"; a notation named `«term√»` of type `Lean.ParserDescr`. The
  model for these kinds exists from the old pages (`derive/defn.ts`); the
  side-by-side reader did not use it. Each kind now has its sentence: a
  definition says what its name applied to its arguments is defined as; a
  type says how many forms it has and each form; a statement defined by rules
  says each rule as a statement; a record its fields and laws; an instance
  what it gives and its fields; a notation what is written for what, from
  where on.
- **A sentence that says nothing.** An empty list after "it is enough to
  prove"; 60 Lean lines with no reading (`section`, `#check`, some
  `namespace`, `set_option … in`).
- **Names that are Lean's, not the author's.** Made-up names (`h✝`), tags
  Lean made for parts (`Case succ.true.true`), `⋯` with no word on what it
  stands for.
- **Wrong words.** `simp [-foo]` read as "using -foo"; "This is assumption".
- **Too long.** 31 sentences over 400 characters. A sentence that lists more
  than three statements sets them one under another.
- **Said again and again.** 101 sentences repeat the one above them in the
  same row.

Two rules follow, for every round from here:

1. A class of fault is closed when a check over every data file counts none
   of it, not when the examples that showed it are fixed.
2. Every page of the reader is opened by a test (`opens.e2e.ts`), and the
   scan (`sloppy.mjs` in the scratch folder, to become a spec) is run before
   a round is called done.

### Symbols get notes, as Lean words do (built 2026-12-05)

The page explained `have` and `rw` where they were first met and explained
no symbol: "Claim A. ∀ a ∈ t', r a ≤ 1.", "Left to prove: p ∣ n !", `↑n`.
A symbol is a Lean word. A table of 100 entries (`reading/lean-symbols.json`),
each checked against Lean's and Mathlib's sources, says for each symbol what
it means and how it is recognised: in a printed formula by the function Lean
recorded for that piece, and its type where the meaning depends on it (`/` on
the natural numbers rounds down and on the reals does not; the four meanings
of `↑`; `→` between statements and between types), in a source line by its
shape. Each entry is noted once a page, at the row where the reader first
meets it, in the Lean or in a formula the reading prints.

- **Nothing is guessed.** Where the data does not say which meaning stands
  there, the note that is true for every meaning is shown if the table has
  one (`→`, `↑`), else nothing. Counted over the pages: a minus, a division
  sign, a bar or a double bar printed in a formula without Lean's pieces
  157 times, noted nowhere unless the same meaning is met elsewhere on the
  page with its pieces.
- **A wall.** A theorem's row with everything shown now carries up to 25
  notes (Vitali's covering theorem: 10 names from the library, 3 Lean
  words, 12 symbols), each a row of its own behind an icon. They are to
  stand in three labelled groups, in the form "Why" has, each label an icon
  with its word once.
- Words that still have no note (`convert`, `conv`, `exacts`, `grind` and
  others) are being written the same way, each against its source.

### What "Steps" must still show (found 2026-12-05)

"Steps" shows each step's first sentence. Over the 47 pages it leaves out
927 lines of 2,968 steps: 490 say what is left to prove after the step, 320
are the numbered rules of a rewrite, and about 115 are neither state nor
reason. They are where a name gets its meaning: a case's assumption ("Now
we also know h: x ≤ n."), an induction hypothesis, a fact that a step has
rewritten ("Now h says p = 1."), and on Euclid the move of the proof itself
("So it is enough to show that p ≤ n cannot be.", which stood hidden between
"Claim np. n ≤ p." and "Suppose h: p ≤ n."). Later sentences cite those
names, and the reader at "Steps" has not been shown them.

The rule, to be stated as a check over every data file: **every name of the
proof that a sentence shown at "Steps" uses was introduced, or last changed,
by a sentence shown at "Steps"**. What is left to prove and the rules of a
rewrite stay with "Explain": the next step's sentence carries on from them
without naming them.

### Three engines, and only one of them seen (2026-12-05)

Chromium is the only engine that runs here; Firefox and Safari's engine run
on GitHub. Their pictures were still of the earlier pages, so the new
reader had never been looked at in two of the three engines a reader may
come with. `shots.e2e.ts` now photographs the new reader in each.

What their tests said on the first round that measured gaps and controls
(364178f): no page is wider than its window in either, and nothing waits
for a page that never settles. Two rules that hold in Chromium do not hold
there. A control ("Explain") begins a line even after a plain word, because
the no-break space that holds it holds in Chromium only; the way that holds
everywhere is a box that does not wrap, around the control and the
sentence's last unbreakable stretch. And the gap between two runs of a
formula exceeds a word space several hundred times, mostly by 2 px after a
square root, sometimes by more after a bracket that holds a script. Which
of these are the engine's own boxes and which are ours is not known until
the pictures are looked at; the limit is not raised to pass.

**The round that fixed it here and never rested there (bec3c2d).** The
control went into a box that does not wrap, the first drawing was made to
fit before it is painted, and a root's box was measured so that it ends
with its bar. Here: 450 tests passed, no control alone on a line in 2,068.
On GitHub, Firefox went from 13 failures to 41 and Safari's engine from 13
to 33, nearly all one fault: on five pages (the three with square roots,
and two with none) the page never says it has settled. The pictures taken after the wait look right.
What happens underneath: every measuring look that changes something asks
for all looks to run again a frame later, and in those two engines some
look reports a change on every pass, so the page lays itself out again for
as long as it is open. Two rules follow, and they are the builder's first
task of the next round:

- A look reports a change only when what is drawn changed.
- The page comes to rest whatever a look does: the passes in a row are
  bounded, and past the bound the page is settled and says in the console
  what was still changing. A fault in one engine may cost a wrong pixel
  there, never a page that works without end.

And one for the way of working: a change to measuring is not published
until GitHub's two other engines have run it, since nothing here can.
The control that begins a line, the relation's two sides and the first
frame all wait on the same signal in those engines, so what they would
say there is still unknown.

**The fix in the other two engines (2192381, GitHub's run on 34014b3).**
Firefox 41 → 17 failed, WebKit 33 → 15, and every page settles in both.
Passing again in both: every page at every width, the gap guard, no
control beginning a line, the first frame. Left that is the new reader's:
the looks reach their bound on two pages, on one shape of formula, a unit
that ends inside another unit ending at the same place (`(∃ r, q = r * r)
→ ∃ y, ↑y = √↑q` on √2; `log (x * (2 * x) ^ √(2 * x)) - log (4 ^ (x / 3))`
on Bertrand at "Everything"). Each one's trim is measured with the
other's in place, so about 5 px pass from one to the other and back on
every pass until the bound stops them: the warning written for this named
the formula and both numbers at the first run. In Firefox alone, 14 of
3,154 relations have unequal sides (a fraction right of the sign, or `↥W`
left of it), and one box of √2's picture is cut sideways at 390 px. The
rest are on the old pages. The rule that came out of it stands: a change
to measuring is not known to work until those two engines have run it,
and today only a push to main runs them, which also publishes. That has
no remedy yet.

**The trim, three more times (d007b48, 9ad94b3, 5710f77, 0949f04).** A
unit's trim is now measured with every trim of its formula taken off, so
it is a function of the untrimmed drawing, and a press that changes what
is on the page wakes the looks again, with the bound. On that (d007b48)
no page reaches the bound in WebKit at any width. Firefox still did on
Euclid at 1440 px: after `{p | Prime p}` it measures a room of 1.15 px on
one pass and none on the next. On the run after (02d07b1) it did not: the
flip comes and goes, which is worse than one that stays. The rule that
ends it is `trimFor` in `ui/settle.ts`, and it took three tries to state:
no trim is begun for a room under 2 px; a trim that is set is compared
with the room measured, not with what would be set; and it gives way
downward only, coming down at once to a smaller room and staying put when
the room then measures larger by no more than 1.5 px. A room that measures
now one value and now another moves its trim twice at most. Each of the
first two statements had a hole a second reader found in an hour (a room
wobbling about 2 px; a trim left standing 1.5 px past a room that shrank),
so the rule is a function with unit tests of the sequences Firefox gave,
not lines inside a component.

GitHub on 02d07b1: Firefox 14 failed, WebKit 14, none of them a page that
does not rest, and every pictured page rests with nothing to note. The
view "Lean and picture" is drawn right in both (its five tests, and the
engine's own pictures of Euclid, √2 and Bertrand). The dagger alone on a
line at 280 px is fixed in both. Left that is the new reader's: Firefox's
14 relations, one box of √2's picture cut sideways at 390 px in Firefox
(it failed with no flip in the run, so it is its own fault), and in WebKit
the Sensitivity page did not show its `main` within 30 s at 360 px, once:
the page is heavy there, which is a fault of weight, not of width.

**A page that opens blank for seconds (found on cc634f2).** WebKit
failed on Sensitivity at 360 px a second time, and at 280 px, the same
way: nothing on the page could be asked for 30 s. Measured here in
Chromium with the processor slowed four times, about a mid-range phone:
opening Sensitivity blocks the browser for 18.7 s, 15.3 s of it in one
task; Bertrand 10 s, one task of 7; Euclid 2.5 s. Unslowed it is about a
quarter of that, on a desk machine. The reading pages are not prerendered
(`ssr = false`: the file is read in the browser), so for all that time
the window is empty. (I first wrote here that the words were on the
screen and no press was answered. That was wrong: I had not looked at
what the server sends, which is a shell of 3 KB.) Nothing in the suite
could see it: every test waits for the page to settle and then looks.

Where the time goes, on Sensitivity slowed four times (the detail
builder's profile, 23.4 s of script): the formulas' looks 10.8 s, of
which 5.6 s is one look that reads the layout and writes to it formula by
formula, so the browser lays the page out again for each; drawing the
formulas 3.6 s; the other components 3.3 s; reading the file 2.5 s; the
weave and the models 1.0 s; the pictures under the proofs 1.5 s. The
order of the fix: the looks read everything and then write everything;
then they run in pieces of a few milliseconds; then the page is drawn a
screen at a time, the first screen at once and the rest behind it, with
any place the address or a press points to drawn before the jump. Each
is a commit pushed alone, because every change to the looks is known to
work only once the other two engines have run it. A test with the
processor slowed holds a bound after.

The first of them (26471cf): a look is written as turns, reads then
writes, and the looks of a pass run turn by turn together. The profile's
5.6 s turned out not to be the look's own reads. Each formula, as it was
mounted, asked the browser for the `display` of its ancestors to find its
column, after the formula before it had changed the page, so the browser
worked out every style again for each of some thousands of formulas.
Found for all formulas together, that look's cost goes from 5.6 s to
6 ms. Sensitivity's longest task at four times slowed: 16.7 s to 12.1 s;
Bertrand's 8.8 s to 6.9 s. What is left is laying out a page this long at
all, which only drawing a screen at a time takes away. Also found: every
formula on a long page was set twice, because any face coming in (the
sans, an italic) was taken for the formula's face.

Measured by me before and after on the same machine under the same load,
two runs each: Sensitivity's longest task 17.2 s and 14.4 s before, 12.9
s and 12.6 s after. A real gain and a small one.

GitHub on it: WebKit is back to its fourteen. Firefox has one new
failure, and it is this step's own: Euclid's page at 390 px does not
come to rest, the lines of the picture under the proof creeping a pixel
a pass. Before, a look was atomic: the one that trims a unit's end took
every trim off, measured and set them again in one call, and no other
look ever saw a formula untrimmed. Spread over turns, its half-written
state is what the other looks measure. In Chromium a trim is mostly
nothing, so nothing showed here; in the other two engines trims are
real. The rule that was missing: a look never sees another look's
half-written state. The looks of a pass run in ranks, those that change
a formula's own drawing first and to their ends, those that measure the
page after. And the lesson repeated: a change to the looks is known to
work only when the other two engines have run it, which today means only
after it is live.

GitHub on 917eb68 (the next push, without the ranks): Firefox 14, WebKit
14, and Euclid at 390 px came to rest in Firefox. So the failure is not
every run's, and the ranks cannot be shown to have cured it by one green
run. What the ranks' own test can show is also less than I wanted: in
Chromium, with room forced on a formula by a hook for tests, the page
comes to rest with ranks and without them, so the test holds the order
of the looks (drawing, then fit, then page) and not the fault itself.
The ranks go on the site as the rule stated above, on its reasoning, and
the other two engines' runs over the next pushes are the evidence.

Before they went out (13d9d60) one browser test failed twice with them
in the tree, a page not settled in time, so they were measured against
the commit just before them, four alternating runs under the same load,
time until the page says it is settled: Sensitivity side by side 12.1 s
with ranks and 13.8 s without; in the picture view 16.3 s and 14.6 s,
with single runs from 12.8 to 19.1 s; Bertrand 6.0 s and 6.3 s. No
difference that the spread does not swallow. The test that failed opens
four heavy pages inside one budget of 30 s and had crept from 19 s to 30
s over four suites as the picture grew and the machine filled; it
becomes four tests. And the numbers say again what the fault is: a
reader waits twelve seconds or more on this machine for Sensitivity, in
either view, whatever the looks do. Only drawing the page a screen at a
time answers that.

The skip rule (a column that reported the same size again is not looked
at again; one that its own look changed is looked at once more) has a
test for each of its cases and, measured alone, changes nothing: the
pages settle in two passes with it and without. It is there for the page
drawn a screen at a time, where without it each new piece made every
look on the page run again (27.8 s and twenty passes in the trial).

## The owner's second look: the pictures are gone (2026-12-05)

Their words: "it looks like all the visual stuff are gone". They are right
in what matters. Counted on the build: 144 pictures of one kind ("How this
proof moves") on 31 of the 47 pages, each of them under its proof's last
step, so the first screen of nearly every page is Lean and sentences. The
skyline of the file, the staged state, the cards: none of it is in the new
reader.

How it came to this. The first look asked "What is that visualization, and
what does it show?" The answer built here was rule 4 (nothing is drawn that
does not say what it is) and, with it, a reading in sentences. Rule 4 is
right. What followed from it was not: the sentences took every round, the
one picture was set under the proof as an afterthought, and about 200
commits polished words. A translation beside the code is a teaching aid;
the goal is a visual lens. The mistake is the first day's again, in another
form: one side polished at length while the other, the one the project is
named for, stood still.

The direction, ours, written before anything else is consulted:

1. **The picture is the column, not a figure under the proof.** "How this
   proof moves" already has one row for each step. Set beside the Lean, row
   for row, it is the reading: at each Lean line, what the proof comes to
   know (left), the step in its icon and word (middle), what is left to
   prove when it changes (right), and a line from a fact to the step that
   uses it. The sentence of the row stays with it, small, or one choice
   away in "View". Then the code and its picture are seen together, which
   is the first thing the owner asked for and the thing the name promises.
   What made the picture fail on long proofs was width (twelve columns of
   cases on the IMO lemma), not length: beside the Lean it scrolls with the
   Lean. So a part that is waiting is a thin rail with its count, and only
   the part being worked on has boxes.
2. **A step is drawn on the formula.** Where a step rewrites, the part it
   replaced is marked in what was left to prove and in what is left now.
   The change is seen, not described ("Left to prove: …" said again in
   full is the sentence form of the same thing).
3. **The file is a map.** At the top of a page, which theorem rests on
   which, in place of the list of names; the place to zoom out to.

Each is put on the site rough, on Euclid, √2 and Bertrand, and shown to the
owner before it is polished. The sentence rounds go on at a lower weight:
they are what the picture's rows say when asked.

**The first trial of 1: "Lean and picture" (65ac01b, live, rough).** A
fourth choice in "View", and `?view=picture` in the address for that page
only. Beside each block of a proof's Lean stand its rows of the picture;
the lanes have their headings once for each proof, under the theorem's
sentence; over the first proof of a page one paragraph says what the lanes
and the lines are. The right lane is one part wide: where a step splits
what is left to prove, the first part stands there and the others wait, a
dotted rail down the right edge with their count ("3 parts wait"), each
taking its place at the first row that works on it. Every one of the 47
pages opens in it at 1440 and at 390 px with no error and none wider than
its window: 3,633 rows of the picture. Only a proof is drawn: a definition
stood with its type under "What is left to prove" until that was seen.

What it shows, before the owner has looked: Euclid's shape can be read off
the page with the Lean beside it (two facts, a claim that opens on the
right, a supposition, two facts, a contradiction, the claim crossing to
the left, the choice). What is wrong with it:

- **The lines are a bundle.** On Bertrand five tracks run a few pixels
  apart for hundreds of pixels, and where one turns off to a step nothing
  says which it was. Which fact feeds which step is the reason for the
  view and cannot be traced there.
- **A row of the page is a block, not a line.** One Lean line with several
  steps has several rows of the picture (Bertrand 136: Part, Claim, Lean
  checks, Conclusion), and tall boxes push the Lean apart: the Lean column
  is mostly white. 268 of the rows are a bare "Part".
- **At "Steps and reasons" the whole sentence stands in the middle lane**,
  10 rem wide, and says its boxes again. The row needs the reason alone.
- **A comment between steps** lies across the picture and the lines run
  through its words. **A calculation** is three boxes under "Calculation"
  and then step words alone. **Lean's case tags** stand as titles ("Case
  hf.hf"). **The claim's crossing has no line.** On a phone the rows are
  stacked under their Lean and there are no lines.

Next, still rough: the lines made traceable (a track ends at its fact's
last use, a dot where it turns off, a name where the fact is far above);
point 2 in this view's boxes (the part that changed marked in the box
before and the box after); the reason as a field of the step's reading.
Nothing is polished until the owner has said what they see.

**The second pass, the same day (ebbc817, 0276484, the marks after
them).** Seen on the three pages:

- **The lines can be followed.** A track belongs to one fact and ends at
  its last use; a dot stands where it turns off to a step; the claim that
  is proved has its crossing, a line from "Nothing left" to "Proved here,
  so now known". Euclid's nine lines can each be named at a glance. On
  Bertrand's first proof three tracks still run side by side for a screen.
- **The first of point 2: a step drawn on the formula.** Where a box
  follows from another and only part of it changed, the part that goes
  has ticks under it in the box above and the part that came is shaded
  with a rule under it in the box below. It shows what no sentence did:
  on √2, `rintro ⟨q', rfl⟩` turns `hq: 0 ≤ q` into `hq: 0 ≤ q' · q'` and
  the `q' · q'` is the marked part; on Bertrand's line 134 the right side
  of the inequality is the part `trans` put there. Rough: a mark can
  begin inside a word ("fun"), and the ticks are faint.
- **No row says nothing.** The 268 bare "Part" rows are gone (the part's
  box carries its title), the lines pass behind a comment's words, and the
  rails of "3 parts wait" stand beside each other.
- The caption over the first proof has grown to six lines with the
  sentence about the marks. It should become a key that draws each mark
  beside its word, not a longer paragraph.

**What a step starts from is Lean's record of that step (96a3b78).** The
reader's builder found that the state before a step was taken from the
row written above it, which can stand in another branch: IMO 2019's line
221 printed two formulas of the sibling branch ("if 1 ^ 2 = 0 + 1 does not
hold"). That is the one thing this reader may never do. Now every sentence
takes its before-state from the step's own `goalsBefore`; a part (`· …`)
starts where the step that made its goal started, found by Lean's own
name for the goal. Nineteen sentences read differently, five of them were
wrong before. A guard over the whole shelf and the tutorial counts the
formulas a sentence says that Lean's record of its step lacks: 5 before,
0 now, pinned. The picture was checked for the same fault: its tactic
rows thread by Lean's goal names and are right; its term rows thread by
source order, and one line on the shelf is wrong for it (Sensitivity 185
joins to the other arm of a match). With the picture's builder.

**A step's reason is a field of its own (2f2c71e).** At "Steps and
reasons" the picture's row printed the whole sentence under the step
word, in a lane ten rem wide, and it said the boxes again. The reading
now gives each step its reason apart from the fact it adds and what it
leaves: "By `minFac_prime` from `f1`.", "p, with `np` and `pp`.", nothing
at all for a take or a suppose. It is built where the sentence is built,
not cut out of its text. The picture's rows take it next.

**The third pass (cc3008b, 502c935, 231ee2d, c2744b7).**

- **The caption is a key.** One sentence ("Beside each step: what is
  known on the left, what is left to prove on the right.") and then each
  mark drawn as the picture draws it, with two or three words beside it:
  a fact's line with its dot, the claim's crossing, the waiting rail, the
  part that goes, the part that came. Only the marks the page has.
- **The reason stands under the step word.** At "Steps and reasons" a row
  shows the step's reason and not its sentence: under "Fact" stands "By
  `minFac_prime` from `f1`.", under "Choose" stands "p, with `np` and
  `pp`.", under "Define" and "Suppose" nothing. A reason longer than two
  lines of the lane runs on under the right lane. Euclid reads there as a
  picture with its reasons, which the squeezed sentence never did.
- **The marks see a wrapper.** A cast, a `¬`, a function put round a
  part, and `↔` kept as `→` are marked as what came or went, on whole
  characters; no mark begins inside a word. √2's 105 to 106 is still
  refused: nearly every character changes.
- Faults that stand: beside a tall row of the picture the Lean column is
  white, most of all between a theorem's line and its first step, where
  the key, the lanes' headings and "At the start" stand; a proof of one
  term has a start and no step in its lanes; a part's title is Lean's raw
  case tag; the samples in the key are faint at their size.

**A test that fails in the engine that is right.** Firefox fails five
relations on Sensitivity (`↥W = …`): the space before the sign measures
6.3 px and the space after 3.8. Firefox, like TeX, adds an italic
letter's correction after it; Chromium and WebKit do not, so there the
W's ink leans to within a hair of the sign while the boxes measure even.
The test measures boxes. It is not loosened, and nothing is built for it
now: giving an italic letter that ends a unit its overhang in two
engines, and measuring ink in the test, is typesetting polish that waits
for the owner's look.

**GitHub on a5447d2.** A fraction now stands in an `mpadded`, on the
hypothesis that Firefox gives a fraction TeX's thin space after a
relation's sign: all nine of Bertrand's relations pass there, and the
other two engines are unmoved. Of Firefox's relations only the five
`↥W =` are left. The cut box of √2's picture at 390 px now names itself:
`k10: 88 px in 85 px`, the fact `hy: ↑y = √↑q`, a formula that ends in a
root. One hypothesis, one commit, one push at a time has cleared every
failure it was tried on today; the three guesses pushed together last
week cleared none.

**The fourth pass (76eef93, 41ff679, 5f15e75).** A proof written as one
term has its step in the picture (thirteen proofs of the shelf had a
start and nothing after it); an alias is not pictured. A part's box is
titled by the reading's words for it and never by Lean's raw tag: of 213
part boxes on the shelf 114 raw tags are gone, 92 parts have words, 121
have none, because the reading has words only for a part with a header
of its own. A reason that only says the step's word again is not printed
under it. Found while doing it: the reading's "Part 1 of 3" at Bertrand's
line 84 stands where the step makes two parts. With the reader's builder,
as a possible false count.

**GitHub on a4f3192, and three more commits (7d45b7c, 2019c8e,
25767bf).** The fourth pass broke nothing in the other two engines:
Firefox and WebKit fail the same fourteen tests each as on a5447d2, and
nothing of the picture view, the map or the definitions by cases is
among them. Then, published together because each was tested alone:

- The count was false, and not once. "Part k of n" had counted the parts
  the reading found; it now counts the goals of the split that made the
  part, from Lean's record. 61 of 343 part leads on the shelf change.
  Bertrand's line 85 reads "Part 1 of 2". What stays open: where the
  second part has no header of its own ("Part 1 of 2" and never a
  "Part 2 of 2"), and a `repeat` inside `all_goals` read as "Part.".
- A case whose value is written under its pattern has its row at the
  pattern's line, not at the value's. Three declarations move (two of
  Sensitivity's definitions, Schröder–Bernstein's `total`); the picture
  of `total` was looked at before publishing.
- One hypothesis for Firefox's box that is 3 px wider than its room
  (`k10`, a fact ending in a root): the root's own box is clipped on the
  line's axis inside its `mpadded`, so that what Firefox adds to a root's
  scroll width is not counted. Chromium is unmoved. Firefox's run on
  25767bf answers it, and its pictures of pages with roots say whether
  any root's ink is cut by the clip.

**GitHub on 25767bf.** Firefox refutes the root's clip: the box is 88 px
in 85 px as before, so the clip comes out again with the next push of
the picture's work. A refuted guess does not stay in the code. The other
thirteen Firefox failures are the same. WebKit went from fourteen to
eighteen, and all four new ones are Sensitivity not opening in time
(`breaks.e2e.ts` at three widths, `rest.e2e.ts` at 280 px: `main` not
found in 20 s). Nothing in those commits makes the page slower; the
runner was. It says how close to the edge that page is in that engine,
and that the opening time is the fault to clear first.

**The column measured against its Lean: it fails our own rule.** "A view
larger than the text it explains has failed." The live site, 1440 px,
"Steps", each page's whole height:

| page | Lean only | Side by side | Lean and picture |
|---|---|---|---|
| Euclid | under a screen | 2,444 px | 1,683 px |
| √2 | under a screen | 2,088 px | 1,932 px |
| Bertrand | 4,175 px | 10,339 px | 13,787 px |
| Sensitivity | 7,319 px | 24,471 px | 30,500 px |

Bertrand's picture is 3.3 times its Lean and Sensitivity's 4.2 times, and
on both the picture is longer than the sentences. The white gaps in the
Lean column are this fault seen from the other side: the Lean is torn
apart to make room for its picture. It was not measured before the trial
was shown, and it should have been: the owner's first verdict was "more
complicated than the source code", and a length is the plainest measure
of that. Seen on two screens of Bertrand: a "Nothing left" row under a
box that the same line opened; the small `by` checks inside a term as
rows of their own, with a claim box and a "Nothing left" each (one line
of Lean, 220 px); seven facts of one `obtain` stacked one a line; a
statement drawn again under itself. This does not wait for the owner's
look, because the rule is the charter's and not a matter of taste. The
picture's builder counts first where the height goes, then takes the
largest part. First aim: on no page is the picture longer than the
sentences. The next aim is chosen from what the height that is left is
spent on.

The builder's count found what my two screens had not. In the rows that
are taller than their Lean, the lane of what is left to prove decides
the height (Bertrand 7,094 px, Sensitivity 16,874 px), and most of that
is the statement redrawn whole after a step that changed a piece of it,
in a lane 250 px wide; on Sensitivity 5,269 px are boxes of six lines or
more. The four things I had listed are together a fifth of that page. So
the order: the small checks inside one line of a term are not rows at
"Steps" (their step says "with two small checks by Lean"); "Nothing
left" is a mark on the step word's line, no box, and a tick in the box
where the same row drew it; the lanes are split 2 : 3 for what is left
to prove, chosen against five other splits by the pages' heights. After
those three: Bertrand 13,787 → 11,569 px, Sensitivity 30,500 → 27,939
px, against 10,339 and 24,471 for the sentences. Not yet the aim. What
decides it is the next one: where only a piece of a long statement
changed, the row shows the piece that went and the piece that came, with
"⋯" for the rest, and the statement whole only at its first box, after
a large change, when it is short, and always at "Everything". That is
what "a step is drawn on the formula" should have meant from the start.
It changes what a box shows, so it is looked at as pictures before it
goes on the site.

**That design was wrong, and the count said so before it was built
in.** With my conditions the four pages get 0, 0, 3 and 12 such boxes,
and the pages grow, because where a long box follows a long box the
change is itself long (an unfolding of six lines). The statement is not
restated after small changes. It is long after large ones and at the
head of every part. Dropped; the code stays on a scratch branch.

So squeezing rows does not reach the aim on a page whose statements are
long, and Lean's own goal display is as long. The charter's answer is
scale, and the scale the reader already has is the level. Like for like:
at "Steps" the sentences say the steps and the structure and print no
state after each step; the picture printed every state. Two experiments,
measured and looked at before anything was committed:

| page, "Steps", 1440 px | Lean only | sentences | picture | E3 | E2 | both |
|---|---|---|---|---|---|---|
| Bertrand | 4,175 | 10,339 | 11,620 | 11,129 | 11,417 | 10,926 |
| Sensitivity | 7,319 | 24,155 | 27,955 | 24,797 | 27,801 | 24,627 |

- E3: at "Steps" a step that changed only a piece of the statement is
  drawn by its word alone, on its Lean line. A box stays at a goal's
  first appearance, at the head of a part or a claim, after a change that
  leaves something else to prove, and "Nothing left". The rule is by the
  kind of change, never by the box's size, so that a reader can tell why
  a row has a box. "Steps and reasons" draws every state as before, and
  the key says so in words.
- E2: the facts one step makes known stand in one card, a line each,
  each line with its own track. Bertrand's line 101 is one card of six
  lines where it was seven boxes.

Seen: Bertrand 145 to 152 still shows how the proof goes (the start, the
two parts, the facts rewritten in place in the left lane, the claim, the
closings). Sensitivity 303 becomes four step words and then a wall of a
statement, and the wall is the Lean's own: one line of Lean there holds
five tactics on a goal of thirteen lines. No drawing of that goal is a
lens yet. Both accepted; neither page is shorter than its sentences yet
(within 6% and 2%).

**Found while looking: the picture says something untrue at a
`suffices`.** Bertrand 100 to 102: the name `this` stands on the wrong
statement, and a box says "Proved here, so now known" of a statement
that is only supposed there and is proved from line 103 on. The picture
reads `suffices` as a `have` turned round. The sentences have had a
guard against Lean's record for many rounds; the picture has had none.
It gets one before anything else: every box in "What is known" is a
hypothesis of Lean's context at that row, one marked proved is new
there, and every box in "What is left to prove" is a goal Lean has at
that point, over every file.

The guard, run over every proof of all 47 files in both readings (about
10,370 boxes), found 63 untrue boxes and 74 more of one kind:

- 39 claims carried a name that Lean gives to another statement (the
  `suffices` shape and its kin). A claim now takes a name only when the
  fact Lean makes with that name has the claim's statement as its type.
- 15 boxes said "Proved here, so now known" of a fact that is only
  supposed inside the claim. Such a fact now says "Supposed here, to
  prove the claim beside it."
- 9 known boxes were facts inside a small check that the row had folded
  away.
- 74 claim boxes on the links of a `calc` chain all showed the chain's
  whole relation. Each link now claims its own.

After the fixes: 0 (a2dff05, on the site; Bertrand 100 to 102 looked at
there). The first form of the guard let a known box be a local of Lean's
context "at its row or at any later step", which a box drawn too early
would pass. Held to the row's own record it found 189 boxes, all of two
constructions where the picture draws at a step what Lean records inside
it (the arms of `induction … with` and `cases … with` with their goals
and `ih`; what a `suffices` supposes inside its claim). Both are written
into the guard as "the blocks the step opens". No box was drawn early,
and a planted fault (a fact moved two rows above its `obtain`) is
caught.

**E3 keeps the box that a closing step closes.** Seen on the welcome
page's second proof: with plain E3 the last statement drawn before
"Choose → Nothing left" was "∀ x, ∃ y ∈ {p | Prime p}, x < y", which the
choice of p does not prove; the statement that was left, "∃ y ∈ {p |
Prime p}, n < y", had been thinned away. So the box right above "Nothing
left" always stays. It costs 845 px on Sensitivity (24,743 → 25,588) and
12 px on Bertrand (10,917 → 10,929); a shorter picture that says the
wrong thing was closed is not a trade.

**An object a step takes is known.** Asked because of the same picture:
after `intro n` nothing in "What is known" said n : ℕ. From the code it
was the rule everywhere: only `obtain` drew the objects it takes. Over
the shelf, 236 rows take a named object that a later drawn box uses
(intro 100, rcases 62, rintro 26, ext 25, refine 13, induction' 6, wlog
3, choose 1), and the name reached the reader only inside a formula.
The lane's own heading promises more. Now: on the row of any step after
which Lean's context has a new named local that is not a proposition,
not an instance and not a name Lean made up, the lane has its object
line, in the card with that step's facts, objects of one type on one
line. A `let` or `set` gets no second box, because its "Define …" box
already says the object and its value. Object boxes on the shelf: 381 →
1,515; the guard now checks 16,438 boxes and a test holds the other
direction too (no named object that a drawn step takes is missing from
its row). The cost: about 22 px where the card of facts was already the
tallest thing in its row, about 17 px on a one-line row that had no box
(Bertrand +52 px, Sensitivity +344 px). Paid, because a lane headed
"What is known" that leaves out what the proof just took is not true to
its heading.

Heights at "Steps", 1440 px, with all of this: Euclid 1,726 and √2 1,998
(sentences 2,444 and 2,088), Bertrand 10,981 (sentences 10,339, Lean
4,175), Sensitivity 25,932 (sentences 24,155, Lean 7,319). The two long
pages are still 6% and 7% over their sentences.

**Seen in the "after" pictures: one split, two rules.** The first part
of a split is drawn on the row of the step that made the split, because
it is what is left after that step; the later parts are drawn on the
rows of their own Lean. So on Bertrand the box "0 ≤ log 4 / 3" stands at
line 97 and the bullet that proves it, line 98, is 260 px further down
with only "Conclusion → Nothing left" beside it, while line 99's part
has its box and its tick on its own row. The same at 149/150 and
103/104. The rule to try: a part's box stands on the row of the first
Lean line that works on that part, which is the line that carries the
reading's lead since round 18. Each statement is then beside the Lean
that proves it, a part proved by one line is one box with its tick, and
the Lean lines of a split stand together again. Counted first (how many
splits, and where goals are taken up out of order), then built.

Built and counted (46952f1): 227 splits on the shelf, every one of
which drew its first part on the splitting row; in 215 the very next
line takes that part up, in 11 a later line, none because of `swap` or
`rotate_left`; 9 splits have a part no row takes up, which stays at the
split. A part box is titled with the reading's lead for the part, word
for word (13 of 519 had no title where the reading had a lead; now
none). Heights: Bertrand 10,981 → 10,813, Sensitivity 25,932 → 25,855.
Less than hoped, because the rows it mends were tall for another reason
too.

**The tactic-heavy benchmark, looked at: a step done for every part at
once is drawn once for each part.** Sensitivity 204 to 209, five lines
of Lean (`cases hp : p 0 <;> cases hq : q 0`, then `all_goals` with a
`simp only` and a `congr 1; simp`): about 850 px of picture. Three
"Cases" rows with two boxes of four lines that differ in one word; then
"Lean simplifies (simp)" four times, each with a four-line box that
again differs in a word or two. The owner's verdict on the old pages,
"more complicated than the source code", is true of this screen. The
sentences were mended in rounds 19 and 20 (such a step is said once;
what differs between the parts is said by the facts that tell them
apart). The picture gets the same two rules, tried as a measured
experiment before any commit:

- One step, one row: its word once, with "in each of the 4 parts". At
  "Steps" no box a part; "Nothing left" once, for how many; at "Steps
  and reasons" the parts' states under the one row.
- A part is told by what tells it apart: where a split's parts differ
  from the statement before the split only in a piece, a part's box at
  "Steps" is its title and the facts the split gave it (`hp: p 0 =
  false`), not the statement again with one word changed.

**The sentences, round 20: a sentence said for several parts is true of
each.** 76 reading rows are said once for several parts; in 26 the parts
differ, and each of those is now said part by part ("In the first:
Suppose `neq`: n = 0. In the second: Suppose `neq`: n = 1."), from each
part's own record. The number of parts is the record's number of goals
(two rows had said "two parts" of one goal). An "or" taken apart names
every alternative where the statement is at hand: 30 of 37 patterns,
where it was 11. The guard, over every file: N is the number of goals,
and every fact a sentence names holds, with the statement it prints, in
every part it speaks for. Found by me on the build before it went out:
Sensitivity 205 ends "…, each proved below: 1. What it gives differs
from part to part", a shared opening cut inside a sentence; the live
row ended "each proved below:" with nothing after the colon, so the cut
is older and the round made it visible. Back to the builder with a guard
of its own: no sentence ends with a colon, and no sentence is a strict
prefix of the one it was cut from.

**The page drawn a screen at a time, rough (not published).**
Sensitivity: words on the page at 0.3 to 0.5 s, the first screen at 2 to
3 s, where the page was blank for 12 to 14 s. But the whole page drawn
at 15 to 18 s, later than before, because each piece's looks ran over
every column already on the page (10 to 22 changing passes). That is
what is cut next: a piece's cost must not grow with the page drawn so
far. While pieces come, a line in the bar at the top says so ("Drawing
the rest of the file: lines 1 to N of M."), because find-in-page cannot
find what is not drawn yet and the line at the foot is out of sight. An
address far down draws everything up to it first and lands within 24 px.
The press on Detail is still one long task (redrawing every row at
once); it is its own piece of work after the opening.

**An open question for the owner's look, not built.** In "Lean and
picture" the reading's sentences are a press away, and the step's word
("Take", "From", "By ConcaveOn.sub") is the shortest form of a sentence.
The first look asked for whole sentences and for nothing needed behind a
press; the second asked for the pictures with the code. Whether the
picture view needs the move's sentence in it ("Take any natural number
n."), at the cost of height, is for the owner to see on the page and
say.

**GitHub on 1623f95, and a tolerance set on the value itself
(39e67a1).** Chromium green, WebKit its known 14, Firefox 15: the known
14 and the test of "one card for a step's facts", for 31 of the page's 33
card lines. A line ends where the card's border begins, so it stands
exactly one border inside the card's outer edge, and the test allowed
exactly 1 px against the outer edge. Chromium gives 1.000000 for all 33;
Firefox works out a right edge as x + width from sixtieths of a pixel and
gives a hair more for most card positions. The test now measures against
the border's inner edge (0 in Chromium), allows half a pixel and says by
how much. The rule for edge tests: the tolerance is never the value the
design gives. GitHub on 39e67a1: Firefox passes it; Chromium green,
Firefox and WebKit at their known 14 each.

**A step done for every part at once, tried (2026-12-06, a switch on a
scratch branch).** Two rules, measured at 1440 px, "Steps".

| | Bertrand | Sensitivity | 204–209 | 217–225 | 303–306 |
|---|---|---|---|---|---|
| today | 10,795 | 25,839 | 1,133 | 799 | 2,549 |
| one step, one row | 10,697 | 22,819 | 392 | 724 | 455 |
| a part told by its facts | 10,817 | 23,959 | 795 | 799 | 986 |
| both | 10,719 | 22,861 | 412 | 724 | 455 |

Euclid and √2 do not change. The sentences at "Steps" are 10,420 and
24,880.

- One step, one row is right, and it goes in: five lines of Lean that
  were 1,133 px of picture are 392 ("Cases", "Cases in each of the two
  parts", "Lean simplifies (simp) in each of the four parts", "congr in
  each of the four parts: nothing left in two of the four parts", …).
  The guard checks a merged row against every row it stands for, and a
  count "in K of N" against what Lean's record closes there.
- What it hid, and the rule that puts it back. In IMO 1988 six different
  obligations were drawn at the six copies of `clear`; with one `clear`
  row they were drawn nowhere until three lines later. A merged row takes
  up no part. The rule from the day before already says where a part's
  box goes: on the first row that is the part's own, which is its bullet.
- Parts that never get a row of their own and differ only in a piece
  (the duality lemma's four) get no box at "Steps". Parts with no row of
  their own that truly differ: to be counted; by default their statements
  stand once under the first merged row.
- A part told by its facts, as built, is dropped: it wrote a known fact
  ("IH: …") into a box of "What is left to prove". What tells parts
  apart are facts, and facts belong in "What is known": to try, one card
  at the split's row, a line a name, its value by part ("hp: p 0 = false
  in parts 1 and 2, p 0 = true in parts 3 and 4").
- When a row's closures leave none of a split's parts open, the row says
  so ("all four parts are done"); N parts going to one row are one line
  with its count, not N lines (Königsberg drew eleven onto one word).

**One step, one row, as built (38dfd73, in its suite; not yet live).**
Sensitivity at "Steps" 25,839 → 22,822 px, Bertrand 10,795 → 10,703.
Over the 17 files of the shelf, 21 splits have parts that no row of
their own takes up: in 17 the parts differ only in a piece (62 parts, no
box, their line runs to the shared row's word), in 4 they truly differ
(14 parts, drawn once under the first shared row). IMO's six
obligations stand at their bullets ("Part 1 of 6." at line 204). The
duality lemma reads "Nothing left in 2 of the 4 parts", then "Nothing
left in the other 2: all 4 parts are done"; the phrases about parts are
one list that the sentences use too. In the picture the count flows on
after the step's word, in digits ("Cases in each of the 2 parts"), which
saves a line a row in a lane 168 px wide. What still reads badly:
Sensitivity 217, five tactics on one line, whose rows spill down beside
the two lines after it; a rail that runs under a row's "Nothing left".

**What a split does to "What is known", counted.** On the shelf and the
machine-written benchmark, 78 splits; 32 give the parts new facts (55
names), 21 write a fact the parts already had again with the case's
value put in (32 names). Today's picture draws 58 cards that repeat a
fact already drawn above, on 21 rows; the worst is one line of the
machine-written proof (`rcases h₆ with (h₆ | h₆) <;> cases n with`),
where "What is known" gets nine cards. To build: new facts as one card
at the split's row, a line a name with its value by part; a fact only
written again is not drawn again at "Steps", and the card says what was
put in.

**The key leaves the statement's row (prototype, accepted).** It was
three sentences in the picture's column on the theorem's row, which left
200 to 270 px of empty paper under the theorem in the Lean column, on
the first screen of every page. It becomes one band across the sheet
above the first proof: one sentence ("Beside each line of Lean, the
picture shows the step it takes. What is known stands to its left, and
what is left to prove to its right."), one line of marks with their
words, each only on a page that uses it, and at "Steps" one quiet line
on what "Steps" leaves out. The lanes' headings stay on the picture.
Every page is 57 px shorter and the hole is gone.

**A mark that begins a hair early (8b), and a refusal.** Of 3,202 marks
on the shelf 1,087 begin or end more than 2 px outside their glyphs:
the mark takes in the space before a sign, so on the first sample it
starts under the tail of "b". Trimming the space in the typesetter
alone breaks a mark into pieces wherever a formula may wrap. The clean
fix needs one line in the formula's component; the permission system
refused the picture builder that edit, so it is not made, by anyone,
and the owner is told. Being tried inside the builder's own files: the
data knows where a change begins and ends, so only those two spaces
need to stand outside the mark.

**A line kept in the bar was wrong (mine).** I asked for the "lines 1
to N of M are drawn" line to have a row of its own in the bar so that
nothing moves. The whole suite said what that costs: the bar at 390 px
is 65 px where its test allows 56. A bar that sticks to the top of a
phone must not grow for a message that lives a few seconds. The line
becomes a tab that hangs from the bar over the page while pieces come;
the page's own top margin makes room for it at the top, and that space
scrolls away. The test stands.

**A press on Detail loses the reader's place, measured.** With a Lean
line at the top of the window, pressing "Steps and reasons" or
"Everything" keeps the scroll offset while every row above grows: the
reader's line ends up 876 to 11,047 px below (Sensitivity line 200,
"Everything", 390 px: 11,047). Live today. Next for the detail builder
after the opening view.

**The loop is stopped; what is parked (2026-12-06).** The owner asked
for a report and for the loop to stop. The three builders finished the
commit in hand and started nothing new. Nothing in this entry is on
`main` or on the site. It is in this session's container only: three
local branches and some patch files in the scratch folder
(`/tmp/claude-0/s/956420042772/scratchpad/`). If the container is
reclaimed before the owner chooses, it is gone, and this entry is what
remains of it.

What the site serves: the app at 97be0fd. GitHub on that commit:
Chromium green, Firefox 14 failed, WebKit 14 failed, each the known
list and nothing new.

- **`shape`, 0560b79, one commit above 97be0fd: one step, one row.**
  All 746 unit tests pass on this tree. The whole Chromium suite passed
  on the same commit before it was rebased (38dfd73, 577 passed), not
  on this tree, and `picture.e2e` was not run on it. Set aside:
  `rule1-7c-guard-wip.diff` (the count in digits after the step's word,
  and the guard on "all N parts are done", which gives false alarms on
  AIGenerated and Sensitivity and has one lint error);
  `8c-proto.diff` (the key's band, without my two changes of wording);
  `8b-mathml.diff` (half of the mark's extent, not to be committed as
  it stands).
- **`scale`, 928460d, nine commits above 97be0fd.** Seven draw a page
  in pieces (b9b395f to 8944501). On that tree the whole suite gave 579
  passed and 2 failed: `side.e2e:503` (the bar at 390 px, see "A line
  kept in the bar" above) and `levels.e2e:93` (not diagnosed; it
  probably counts rows before they are drawn). Then 47e73d4 (a page
  opens in "Lean and picture" from 900 px) and 928460d (the welcome
  page's sample beside its picture). On those two: no type errors, 741
  unit tests pass, and the suite was stopped at about 74 of 588 tests
  with `moves.e2e:42` and `moves.e2e:110` failed. Nobody has looked at
  why. Set aside: `scale9/tab-on-opening-view.patch` (the hanging tab,
  never built) and `scale9/side-fixes.patch` (the `side.e2e` tests ask
  for the view they check, never run).
- **`side`, 9094b33, nine commits above 97be0fd: the sentences, round
  22.** `ext` is said by the fact Lean's record has it use (4 of 38
  wrong before, 0 after; this mends the false "Two functions are
  equal" at Sensitivity 217). Every name written in a step's brackets
  is said (50 of 120 steps left one out before). "Left to prove" says
  "and" where Lean has ∧ (27 before, 3 after; the 24 in named facts
  are not mended). A step done in some parts only says which parts. A
  step said for several parts names the step. The 750 unit tests
  passed one commit below the head; the head only removes two needless
  assertions and had lint alone. The suite was stopped at 131 of 579
  with no failure. Set aside: `r22/kinds-wip.diff` (`specialize` as
  "Use", `constructor` as "Split", `ext` in the picture as "By V.ext"
  instead of "Take"; it fails two √2 picture tests that nobody opened).

None of the three is ready to publish as it stands. If the work goes
on, the order is: `shape` first (`picture.e2e`, then the whole suite on
`main`, then the push); then `scale` (the tab, `levels.e2e:93`, the two
`moves.e2e` failures, a rebase, the whole suite, pieces and the opening
view in one push); then `side` (a rebase onto `PARTS`, the whole
suite). After that the lists in the entries above stand as written.

One finding to keep from the reader builder's last report: at "Steps" a
row with more to show ends in "Explain", which opens its "Known here";
every other row ends in "Known here". Two names for the end of a row is
one too many. Not decided.

Asked of the owner and not answered: whether to land this work and
then stop, to push the three branches to GitHub as they are (their yes
is needed; the rule is `main` only), or to leave them; whether the
underline that shows what changed may be mended in `ui/Formula.svelte`
(a builder was refused that edit and I did not make it for it); which
of the old pictures at `/old` they miss.

**The first proof a newcomer meets, looked at in the picture view
(`even_add_even`, live).** At "Steps and reasons" it is the lens we
want: beside `use k + m` the word "Choose", "k + m." under it, and the
statement it leaves; beside `rw [hk, hm]` the two facts' lines running
in. At "Steps" it has three faults. `use k + m` is drawn by its word
alone, so the picture goes from "a + b is even" to an equation with
nothing between: E3 called the change "a piece" because Lean's term kept
the body of the "there is", while what was drawn before was a word. E3's
test has to be on what is drawn. The key is one sentence of 55 words.
And the key stands in the picture's column on the theorem's row, which
leaves 270 px of empty paper in the Lean column. The first is mended
(d8bf197): a box is kept when it is drawn with other words around its
formula than the box above. Over 638 proofs that changes one box, this
one.

**The opening view changes now, not at "no longer than the sentences"
(decided 2026-12-06).** I had told the owner that "Lean and picture"
would become the view a page opens in once it was no longer than "Side
by side" on every page. It is shorter on the short pages and 3 to 4%
longer on the two long ones, and after one step, one row Sensitivity is
8% shorter and Bertrand under 3% longer. Both views are two and a half
to three and a half times the Lean, so "no longer than the sentences"
was never the rule that matters, and the owner's words are plain: the
pictures are seen with the code. So: where the window is at least 900
px wide a page opens in "Lean and picture"; narrower, as before, because
the stacked picture does not yet say which box is known and which is
left to prove. A reader's own choice still wins. The welcome page's
sample is the proof as its page opens, with the two views that keep the
Lean in sight as a control right above it; the old picture under the
proof leaves the welcome page. The owner is told that the plan changed.

**The sentences, round 21 (six commits), and what reading them against
Lean's record found.** A list's opener is never said without its list
(the cut sentence at Sensitivity 205 and five more; a guard over every
file: no sentence ends with a colon, no list number stands without its
item). `cases hp : p 0 <;> cases hq : q 0` is said from the record:
"Cases on p 0, and in each case on q 0: four parts in all", with what hp
and hq say in each. The tutorial was read again against the page: five
places where prose and page disagreed, mended on the side that was wrong
(three in the prose, two in the reading: `constructor` "splits what is
left to prove", not "Cases"; a calculation step's proof "written after
it, on this line"). Found in review, sent back as round 22:

- "Two functions are equal when they agree on every value" at
  Sensitivity 217, where Lean's record says the fact used was `V.ext`, a
  fact about pairs. The sentence chose "sets" or "functions" by a pattern
  on the goal's text: a guess. The record names the fact for all 41
  `ext` steps on the shelf (Set.ext 26, Finset.ext 5, Q.ext 5, funext 4,
  V.ext 1); the sentence is to follow it.
- `first | … | …` under `all_goals` says the way that worked in the first
  part as if it were all parts.
- "The same step in each part." with no word for what the step does.
- `simp [hp, hq, IH, duality, …]` read "using hp, hq, IH and …" with
  three names that stand on the line left unsaid.

**The page drawn a screen at a time: no longer slower (four commits,
in their suite).** A piece is a time (50 ms), not a count of lines; the
check a sentence asks for after its formulas are set runs with the
others of the same turn, all reads then all writes; and each row of the
sheet is its own stacking context, because every positioned box of the
page sat in one list that the browser walked again in every frame (a
frame after a row was appended took 15 to 22 ms, with it 4 ms).
Sensitivity, whole page drawn: 18.0 s rough → 9.1 s at 390 px, 15.2 →
7.4 s at 1280 px, against 7 to 14 s for the page drawn at once; first
screen at 1.5 to 2 s where the page was blank before. A line under the
bar says how far the drawing has come.

**The sentences: a part that is announced is found (8d57de1,
d0e4678).** Counted on the shelf: 57 "Part 1 of 2." and 28 "Part 2 of
2.", and 25 leads that were the bare word "Part.". Now the first step
that works on a part's goal carries the part's lead whether or not the
part has a header of its own, from Lean's record of the split's goals
(two parts: 73 firsts, 73 seconds), and a bare "Part." is either counted
or, where it was no part at all (`repeat`, `first`), read as the step it
is. Of Lean's 528 parts in 218 splits: 196 counted, 183 named (a
direction, a case, an induction step), 136 done together by one step and
said once, 13 with no row of their own. Left, in the builder's own
words: one false "Second case" in IMO 1988 (a case named by Lean's tag
alone); a step done for six parts at once announced six times and then
again by the bullets; "Part 1 of 2." in front of an ordinary step after
a rewrite whose rule has a condition, where nothing said there were two
things to prove.

**The sentences: the step that makes parts says so (round 19, four
commits).** Those three, and a fourth found on Bertrand's line 97 (two
different splits both saying "Part 1 of 2." and "Part 2 of 2.", one
inside the other).

- A case or a direction is named only where the split that made the goal
  gave that name in Lean's record, never from Lean's tag alone. Three
  leads change on the shelf (IMO 136, Sensitivity 140, one MIL exercise).
- A step done for every part at once is one sentence beside its line
  ("In each of the six parts: …"), and the bullets below carry the
  leads. Lean lines with `<;>` and several reading rows: 37 → 8, and
  each of the 8 holds several steps of its own.
- The step that makes the parts says how many and what they are. For a
  rewrite or an `apply`, the goal that keeps the tag of the goal the
  step worked on is the proof going on and has no lead; the others are
  the rule's conditions: "This leaves two side conditions to prove,
  below: y ≠ 0 and i.succ ≠ 0.", each led "The side condition: …". A
  `have` with its proof below says "It is proved first, on the lines
  below; then the proof goes on with it." Where the record does not tell
  which goal is the main one, "Part k of n." stays. Of 218 splits, 191
  were announced by their own step before and 216 are now; the two left
  are a line read twice (Sensitivity 217) and a split whose parts have
  no rows.
- A counted part inside a counted part is numbered under it: "Part
  2.1.", "Part 2.2.", and the step says "This splits part 2 in two."
  Fourteen leads, never more than one level deep.

Guards over every file: no "Part k of n." whose split's own step does
not say there are parts; no case named by a name its split did not give;
no "Part k of n." inside a counted part. What does not work, in the
builder's words: a step read once for every part says only the first
copy's facts where the parts differ (one exercise reads "In each of the
two parts: Suppose n = 0", and in the second it is n = 1); `rintro (a |
b)` names only the first alternative; Sensitivity 217 is read twice and
its "In each of the 8 parts" miscounts.

**The first trial of 3: the file as a map (d77cc16, 70c5b02, live,
rough).** In the view "Lean and picture" the list "In this file" gives
way to a map: one row for each declaration in the file's order, its
kind's icon, its name, a bar for the steps of its proof; to the left, a
line from each result down to every later row whose proof uses it, with a
dot where it turns off, ending at its last use. It is Lean's record of
what each declaration's term uses, nothing else.

- On Bertrand the map says at a glance what the list never did: eight
  rows climbing to one. On Euclid and √2 it is three and four rows and
  says which theorem the file ends in.
- "What the file is for" was a guess, and it was struck before the owner
  saw it. A name was bold when nothing later used it, which on
  Sensitivity made four small lemmas bold that use nothing and are used
  by nothing. Now bold is a theorem a line reaches and nothing later
  uses, and the sentence says exactly that: "where the lines end".
- Scale. Sensitivity is 43 declarations. Runs of three or more
  definitions fold into one row that names them (35 rows), and a map of
  more than sixteen rows is drawn with lower rows where the window is
  wide: 35 rows end at 776 px, above the first line of Lean on one
  screen. Two columns were not tried: the lines would have to cross.
- A file in which no result is used later (an exercise set of 42
  examples) has no lines to show. A map of it would be the list, longer.
  There the list stays.
- Faults that stand: on Sensitivity ten lines run side by side, most of
  them long, and read as a comb, not as a shape; a run's row is cut at the
  window's edge when it is longer than its line; names keep their full
  namespace; a phone cuts a long name with an ellipsis and drops the
  lines when they need more than 3 rem.

## Pictures: none yet, and one under trial

The first version has no picture. That is a gap against the goal (a
*visual* lens), accepted for the moment because the old pictures failed
the owner's question, "What is that visualization, and what does it
show?" A picture comes back only when it says what it shows, in words,
where it stands, and shows something the two columns do not.

**How this proof moves** (our own direction, written 2026-12-04 before any
other source was consulted; a trial at `/shape/<file>`, linked from
nowhere until it has been judged on real proofs). At every moment Lean
holds what is known and what is left to prove; the text shows neither.
The picture has two lanes and one row per step. Left, each fact at the row
where the proof comes to know it. Right, what is left to prove, each time
it changes, down to "nothing left". Between them the step, with the
reading's icon and word. A line runs from a fact to the step that uses it.
Two things show here and nowhere else: a claim starts on the right, as
something to prove, and crosses to the left when it is proved; and a
forward proof (a tall left lane) looks different from a backward one (a
tall right lane fed from the left). It is the subject of the tutorial's
third chapter, drawn.

**Judged on six proofs, 2026-12-04.** It tells the reader something the
two columns do not on `le_three_steps` (what is left to prove shrinks,
row by row, fed from the left), on Euclid (the claim n ≤ p opens on the
right, runs to a contradiction and crosses to the left) and on √2 (the
"if and only if" forks into two directions side by side, each ending in
"Nothing left"). On Cantor it is correct and adds little. On Bertrand
(27 rows, four columns) and the IMO lemma (74 rows, twelve columns) it
does not read. So: it is drawn **after a proof's last step** (the reader
has read the steps; the picture shows the whole movement), and only when
the proof has 4 to 30 rows and at most 3 columns of "left to prove" (2 on
a narrow screen). For larger proofs nothing is drawn until the folds
below exist.

**After its first hour on real pages, 2026-12-04.** Two rules were added.
A proof of two steps gets no picture (the start and two rows only
restate two lines of reading, and in a chapter they push the prose
apart); hence four rows at least. And a box never reads as a different
statement: on a phone Euclid's first box was cut to "∃ p, n ≤ p" with
nothing to show the cut. A box shows its whole statement up to four
lines, the lanes give way before a formula does, and a statement that is
still cut ends with "…" and says so. A second picture on a page carries
one sentence in place of the caption.

**Induction, 2026-12-05: no picture until it has a form.** The rule that
draws a line for every fact a self-checking step used gave chapter 7's
first proof a picture. It was wrong three ways: "Induction → Nothing
left" at the induction's own row, the two cases drawn as claims of the
author, and the induction hypothesis on the left as "Proved here, so now
known". A newcomer would learn induction wrong from it. I had accepted
"two proofs gain a picture" without looking; a picture that appears on a
page is looked at before it is published, as a rule. No proof with an
induction gets a picture (`hasInduction`, sixteen proofs across the data)
until the picture splits what is left to prove into the cases side by
side, titles each case in the reading's words ("First case: n is 0.",
"Second case: from k to k + 1."), shows what a case brings as what it is
("Induction hypothesis"), and says "Nothing left" only where a case
closes.

**Induction has a form; sixteen looked at; none on a page yet
(2026-12-05, later).** The cases now stand side by side under the goal
("Case 0." and "Step from k to k + 1."), the fact a case brings is
labelled "Induction hypothesis" with a line to the step that uses it, and
"Nothing left" stands under each case and not at the induction. On the
short proofs (the tutorial's `lt_two_pow` and `sumOdd_eq`, the list
lemmas, `f_squared`) the picture says what the proof does at a glance.
Looking at all sixteen before any is published found what a count would
not:

- One split titled in two vocabularies: "Part." beside "Case `cons`",
  "First case." beside "Case `neg`".
- The dagger of an unnamed variable drawn before its letter or inside the
  word in some pictures and after it in others, for the same statement.
- Three of the sixteen are instances (`DecidableEq (V n)` and two more):
  nothing is being proved, and the heading says "What is left to prove".
  A declaration whose type is not a proposition gets no such picture.
- A short goal cut to "∃ p, Nat.Prime p / …", or broken into four lines of
  two words, because the columns of a split further down narrow every box
  above it.
- Step labels cut out of sentences: "Lean checks (h₁)", "By" with nothing
  after it, "Move the “not” inward," with its comma, "The step".
- The words above the picture do not say what boxes side by side mean, or
  what the brackets down the left lane are. Each mark gets its sentence,
  shown when the picture has the mark, or the mark goes.
- The five long ones (two to three screens, lines from the top fact
  crossing everything) are held back by the length rule and stay so.

The gate is lifted for the proofs that pass these, after I have seen them
on their reading pages.

What we expect to be hard: a proof of eighty steps. The folds we would
try: a run of steps that only pass the goal on becomes one row; a claim's
inside folds into its box.

What was measured before choosing (2026-12-04, shelf data): the facts a
proof names and uses form short chains (Euclid 6 facts, longest chain 3;
Wilson 36 steps, 8 facts, chain 1; the hardest IMO lemma 85 steps, 59
facts, chain 8). A picture of fact dependencies alone would be a few
loose pieces for most tactic proofs, because their movement is in what is
left to prove. Hence two lanes, not one graph of facts.

## A lesson of the first day on the site

Pointing at a block turned it dark and unreadable: a colour variable from
the old welcome page was reused, and no picture we looked at had a pointer
in it. Every state the reader can reach (pointer on a step, each control
open, each view, both themes) is looked at and tested before a round is
called done.

## The welcome page

It must do three things before the first scroll: say what this is in one
sentence, show it (a small real proof, Lean beside its reading, on the
page itself), and offer the two ways in: "Learn to read Lean" and "Read a
famous proof". The shelf follows as a plain list with what each theorem
says. A picture that needs explaining is explained there or is not there.

## Order

1. **A first version of the page on three proofs** (Euclid, Cantor, the
   irrationality of √2), on the site at its own address, rough. The owner
   looks. Nothing else is polished before that.
2. With the owner's reaction: the page for every file, replacing the
   present pages; the welcome page.
3. The tutorial's first three chapters, then the rest.
4. Everything that was queued before (runs, the induction picture,
   questions to Lean, the file's page of definitions) is re-read against
   the five rules before any of it is built.
