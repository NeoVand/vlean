# Reading test results

One entry per run of `reading-test.md`. A stand-in's entry is marked as one
and is never counted as a person's.

## 1. Stand-in, 2026-12-04, Sheet A, two pages

**Reader:** a fresh model, not a person. It saw the pages only as pictures
through a browser at 1440 px, could press, scroll and hover (at most 30
actions a page), and had no access to the Lean source, the data or this
repository. For every answer it had to say whether the page told it or it
knew already. That distinction is the result: a model cannot forget
mathematics, so this run shows only **what the page does not say**.

**Pages:** `Nat.sum_four_squares` (26 actions) and
`MyListSpace3.reverse_append` (20 actions), on the reader as of polish
round 1.

### Marks

| | Four squares | Reverse of a joined list |
|---|---|---|
| 1. What it claims | Right, from the page | Right, from the page |
| An example with numbers | Own knowledge: the page has none | Own knowledge: the page has none |
| 2. How the proof goes | The cases and what each uses: from the page. That it is an induction on prime factors, and that `hm`, `hn` are what the induction grants: own knowledge | From the page, through the rewrite chains. "Assume it for the shorter list": own knowledge |
| 3. The Lean of two steps | Reached in 1 press each | Reached in 1 press each |

### Where it was lost

Its words, shortened. Items 1 to 7 I checked on its pictures or in the code;
the rest are as it reported them.

1. **Why the proof splits as it does.** The row says "4 cases" and the Lean
   word "induction"; pointing at the word gives Lean's general text on the
   tactic. On what the induction runs, by which principle, what `mul`
   means, that `hm` and `hn` are the claim at two smaller numbers: not on
   the page. The author's own sentence on it ("The proof is by induction on
   prime factorization …") was found only in the Lean drawer, cut at the
   right edge.
2. **The `cons` case has no row of its own.** `nil` has a boxed row with
   its goal; the step that proves `cons` hangs at the outer level and looks
   like a step after the split.
3. **A definition is drawn as a proof.** The page of `reverse` says "still
   to show `List α → List α`", "term-mode proof", shows an empty "By ✓",
   nine granted things of which it uses one, and never shows its two rules.
4. **The strip disagrees with the board.** With the `prime` case chosen the
   strip says "… = n" and the board "… = p".
5. **The mark for "By" is a triangle** and was pressed as a fold. It does
   nothing.
6. **Cut text.** A fact and the closed goal fade out at the board's edge;
   a card's statement is cut in the middle (`a :: / bs)`); a card opens
   below the window; a card for `2 : ℕ` stays over the words being read.
7. **With Typeset on, `++` has no space around it** and the grouping cannot
   be seen; the statement and the strip stay in the plain form beside it.
8. **Signs of ours that do not explain themselves where they stand:** "to
   say it: 105 · to prove it: 9,385", the grey of an unused fact, the gold
   diamond, `⊢`. The "?" panel explains them; nothing at the place does.
9. **The "shape" button changes nothing** on these two statements.
10. **Things move:** turning Threads on shifts the page; the browser's Back
    returns to a half-scrolled page.
11. **After a fact is opened** (`rcases hm with ⟨a, b, c, d, rfl⟩`) it is
    gone from the board and new names (`a_1`) appear later. Nothing says
    what became of it.
12. **The heart of the proof is one line.** The `prime` case is
    "By `.sum_four_squares`". That this one line stands on the long proof
    above it in the same file is said only by a card ("proved in this file,
    line 115").
13. Notation a newcomer has not met (`ℕ`, `∃`, `::`, `++`, `Type u_1`) is
    nowhere explained.

### What it liked

The board: exactly what is granted and what is left at each step. The
rewrite chains ("the clearest thing on either page"). The Lean drawer
following the chosen step. Pointing at `ih` lighting up where it is used.

### Read as evidence

**Confirms.** The induction picture (`induction.md`) answers the first and
largest failure, and its acceptance test was the right one. The board and
the chains carry the reading. The Lean is one press away.

**Rules out.** Leaving a proof's opening comment to the Lean drawer. That
was our rule ("comments outside the proof's rows are left where the Lean
drawer shows them") and it hides the one sentence in which the author says
how the proof goes.

**We missed.**

- An author's comment between `by` and the first step is the plan of the
  proof. It belongs at the head of the rows, as the author's words.
- A case can be proved by steps that Lean does not group under it. It still
  needs its row.
- Every sign of ours needs its one sentence where it stands, not only in
  the "?" panel.
- A use of a lemma proved in the same file should show how much stands
  behind it.
- A newcomer wants one example with numbers. That is Lean evaluating the
  statement, already listed as "try it with values", not started.

### Where each goes

| Finding | Goes to |
|---|---|
| 1, 2, 3, 4, 7, the opening comment | The round that reads the newer data and builds the induction picture |
| 5 | A decision on the marks: no mark of ours is a triangle |
| 6, 9, 10 | Polish round 3 |
| 8, 13 | A card for every sign of ours and for notation, from the data's documentation: `what-a-step-does.md`, part 3 |
| 11, 12 | `what-a-step-does.md`, parts 1 and 2. Part of 11 is a fault in the data (a statement printed twice, differently), in extractor round 8 |

## Counted actions: the mathematician's three tasks (2026-12-04)

`done.md` asks that the mathematician reach a step's exact state, where a
fact is used, and the Lean text in two actions or fewer from a cold page.
Counted on round 2's build by a helper that drove the pages as a reader
would (looking at pictures, not at the code), on four proofs: Euclid's
theorem (A), Bertrand's main inequality (B), the machine-written proof (C),
the prime lemma of four squares (D). An action is a click, a key, or a
hover that is needed. Cells are first try / best found; after the bar, by
keyboard alone.

| | A step's state | Uses of a fact | One step's Lean | The whole proof's Lean |
|---|---|---|---|---|
| A | 1 / 1 · 3 | 1 / 1 · 3 | 1 / 1 · 4 | view 1, copy 3 · 1 |
| B | 1 / 1 · 3 | 1 / 1 · 3 | 1 / 1 · 4 | view 1, copy 3 or more · 1 |
| C | 2 / 1 · 4 | 2 / 2, **wrong** · 3, wrong | 1 / 1 · 5 | view 1 · 1 |
| D | 4 / 3 · 3 | 1 / 1 · 3 | 2 / 2 · 4 | view 1 · 1 |

With a mouse the target is met nearly everywhere. It is not met for copying
a whole proof, for a step inside a folded case (D), and by keyboard it is
met only for opening the Lean.

### What it found, most serious first

14. **A wrong answer.** For the induction hypothesis `ih` of the machine
    proof the page says "made at line 45 · silent use at 69". Lean's record
    says it comes in with the `succ` case at line 34 and is named by the
    rewrite at line 35. Reproduced. Every hypothesis that a case of an
    induction or a case split brings in is affected: its making is put at
    the first later step that replaces it, and every use before that is
    dropped. A fault in how the reader finds where a fact is made, not in
    the data. Being fixed first, with a test over every file that no use
    Lean records is ever dropped.
15. No way to copy a whole proof: open the Lean, drag across 10 to 84
    lines, copy.
16. Find takes names letter for letter: `h7` does not find `h₇`.
17. Nothing on a row says which part does what. Pressing a claim's formula
    chooses the fact, pressing the word "Claim" chooses the step; pressing
    a case's card chooses the case and does not open it.
18. The state is not always all there in one action: the board says
    "granted 16" and shows 12 until "show 4 more" is pressed.
19. The Lean word at the right of a row (`have`, `rcases`) is a button that
    opens the step's Lean, and looks like a label.
20. The state is not always Lean's to the letter: "in order" lists things
    before facts, which is not Lean's order; a variable made by `let` is
    shown without its value (`f` in Bertrand, where the data has the value;
    `p` in Euclid's term proof, where the data lacks it).
21. The bar that says where a fact is used pushes the page down 36 px when
    it appears, and a tooltip opens under the pointer.
22. In the Lean drawer: the shading of the chosen step runs into the start
    of the next line; the theorem's own lines are not marked; the drawer
    opens above the proof (lines 10 to 50 shown for a proof at 24 to 79);
    long lines are cut and scroll sideways.
23. By keyboard there is no key for a step's Lean, for copying, or for
    "show more"; the step's Lean button is five Tab presses from a chosen
    row.

### Decisions

- 17: in a row, the row is what is pressed. A formula belongs to its row
  and chooses the step. A fact's name (its label, a name chip) is its own
  target and shows it on pointing. A case's card opens and closes the case
  like any row with steps inside.
- 18 and 20: "in order" is Lean's context exactly: its order, every
  hypothesis, a `let` with its value, nothing folded. It is the
  mathematician's view. "By object" stays the reader's own grouping and may
  fold.
- 15 and 23: a button and a key to copy the chosen step's Lean, and the
  same for the whole proof; a key that opens the chosen step's Lean in
  place. All listed in the "?" panel.
- 16: Find folds what a keyboard cannot type: `h7` finds `h₇`, `hk0` finds
  `hk₀`, `a'` and `a′` are one.
- 19: a Lean word at the right of a row has the dotted underline every
  pressable word has.
- 21: the bar takes its room without moving what is under the pointer.
- 22: the drawer opens with the proof's first line at its top, the proof's
  lines marked, the chosen step's shading ending where the step ends.

14 goes into the round now running. The rest is the round after it.

## A condition the page hides (2026-12-04)

Found while reading the extractor's round 8 against the pages, not by a
reader.

24. **The page leaves out a condition of the theorem.** Wilson's lemma is
    stated in Lean as `∀ (p : ℕ) [Fact (Nat.Prime p)], ↑(p - 1)! = -1`.
    Its page says "for every `p : ℕ` · 1 instance" and then the equation.
    That `p` is prime is behind "1 instance", in the statement and on the
    board alike. Fermat's little theorem the same. A newcomer asked "what
    does the theorem claim?" would answer with a false statement, and the
    page told them so. The two squares theorem shows it ("if
    `Fact (Nat.Prime p)`") only because the older data happened to record
    that one as a premise.

### Decisions

- An instance argument that is a proposition is a condition of the
  theorem. It is drawn as one: an "if" in the statement, a granted fact on
  the board, in Lean's text (`Fact (Nat.Prime p)`), with the card of
  `Fact` one pointing away. It is never counted among "instances".
- The count stays for instances that give a type its structure
  (`[PseudoMetricSpace α]`). Those are the setting, not a condition. How
  the setting should be drawn is its own question, below.
- Built with the swap to round 8's data, which records every such argument
  the same way, as Lean prints it.

### An idea to try, not decided

"2 instances" on Vitali's theorem hides that `α` is a metric space with a
measure. A structure instance is nearly always about one thing: the class
applied to a variable. So it can be drawn as a tag on that variable in the
"for every" line, where the reader meets the variable: `α` with the tags
`PseudoMetricSpace`, `MeasurableSpace`. An instance that ties several
variables together (`Module R M`) is listed after them. It needs a coded
trial on Vitali and Sensitivity before it counts.

## Stand-in, a definition's page (2026-12-04)

The acceptance test of `not-a-proof.md`: a fresh reader with one picture of
the page of `reverse` (the book's solution: a table of two rows), told to
answer as a student who has never seen Lean or a functional language, and
to say for each answer whether the page told it. A stand-in, reported as
one. A still picture: nothing that needs pointing was available to it,
which is also how a page is first met on a phone.

**It passed the test the note set.** It worked out
`reverse [1, 2, 3] = [3, 2, 1]` step by step from the table, and said the
steps came from the page.

### Where it guessed

| What | What it said | Read as |
|---|---|---|
| `a :: as`, `++` | "The page explains neither"; guessed `::` from the shape of the row, knew `++` from elsewhere | Missed. The forms and Lean's signs have no card yet, and nothing on the still page names them |
| The dot and the tint | Guessed right (the function using itself). "Nothing on the page links the dot to the sentence 'Calls are on smaller parts'" | Missed, and cheap: our rule is that a sign answers for itself where it stands |
| "Calls are on smaller parts." | Understood only by knowing recursion from coding | The sentence is ours and is too short to say why it is there |
| The tower, "to state its type: 25 · to define it: 25" | "No idea really." 25 what? | Missed. The numbers have no noun, on every page that has a tower |
| `Type u_1` | "no idea" | Lean's print of a universe the author never wrote (`Type*`). Faithful and useless to this reader. Open |
| "given", "to build" | Read rightly | Confirmed |

Its one wish: the definition run on a real value on the page. That is the
list "Tried" (`not-a-proof.md`, "Questions to Lean"): the author's own
`#eval` lines, with Lean's answers, beside the definition. Where the
author tried nothing, the page shows nothing; an example of ours would be
invented.

### Decisions

- The line under a table begins with the dot it explains and says what the
  dot marks: "● the definition used inside itself, each time on a smaller
  part of the argument". With a given measure: "● the definition used
  inside itself. Lean was told why this ends:" and the measure.
- A form in a table has a card, by pointing, focus or tap: the
  constructor's name and its places by Lean's own names for them
  ("`a :: as` is the form `List.cons`: head `a`, tail `as`"), with the
  link to the type. Only if the data names the constructor of a pattern;
  it is not read off the text.
- The tower's line says what it counts: "stands on 25 earlier definitions
  and facts to state its type, 25 to define it" (`polish.md`, 110).
- Signs of Lean inside a formula (`++`, `::`) get their cards with the
  cards for Lean's signs (`what-a-step-does.md`); not before.
