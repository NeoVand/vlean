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
