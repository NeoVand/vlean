# The chain: an equation at work

2026-12-04. Follows from `stage.md`, "Measured on the gallery": equations are
the largest kind of fact (231 of 627) and the stage has no drawing for most of
them. This is where their picture belongs: not among the objects, but in the
moves. Not built yet.

## Why

In these proofs a compound equation is used in two ways: as a rule that
replaces one expression by another (`rw`), or as a link in a `calc` block.
Counted over the gallery and the benchmark files: 139 `rw` steps, 10 `calc`
blocks. `rw` is the most common equational move by a wide margin.

`rw [a, b, c]` hides its middle. The source shows three names; Lean went
through four expressions. Those intermediate expressions are in the data
already: under each `rw` node the extractor has one node per rule, each with
the goal before and after it, the changed spans, and what the rule was.

Checked on the machine-written proof, line 36,
`rw [Finset.sum_range_succ, Finset.sum_range_succ, ih]`:

```
∑ k ∈ range (n + 1), k ^ 3     =  (∑ k ∈ range (n + 1), k) ^ 2
      Finset.sum_range_succ
∑ x ∈ range n, x ^ 3 + n ^ 3   =  (∑ k ∈ range (n + 1), k) ^ 2
      Finset.sum_range_succ
∑ x ∈ range n, x ^ 3 + n ^ 3   =  (∑ x ∈ range n, x + n) ^ 2
      ih
(∑ k ∈ range n, k) ^ 2 + n ^ 3 =  (∑ x ∈ range n, x + n) ^ 2
```

(`Finset.` dropped from `range` here for width; the reader prints Lean's text.)
The reader today shows the three chips and the last line only.

## What it is

A row that rewrites, or a `calc` block, opens into a derivation written the
way it is written by hand: one line per expression, the reason between lines.

**Lines.** The expression being rewritten (the goal, or the hypothesis for
`rw … at h`) before the first rule and after each one. Typeset under the
Typeset lens.

**What moved.** The part a rule replaces is marked in the line above it, the
part it produced in the line below, in the violet that already means
"rewritten". Both come from the recorded spans, not from comparing text.

**What stayed.** When the expression is a relation at its root (`=`, `≤`, `<`,
`↔`), the lines align on that sign, and the side a rule did not touch is
drawn paler on the line below. The eye follows the side that changes.

**The reason.** Between two lines, the rule: a chip with its name card. A
hypothesis used as a rule is a handle on its thread. `←` is drawn when the
author wrote it, with the fixed words "right to left".

**The end.** `rw` tries `rfl` after its last rule. When that closes the goal
and the two printed sides are identical, the chain ends with the check mark
and "both sides are the same". When it closes the goal and they are not
identical: "closed by `rfl`". Nothing else is said.

**Folded** (the default), a row reads as now, plus the number of rewrites.
One rule: no chain, but the marks for what moved still apply.

## calc

Revised 2026-12-04, when the data for it arrived (`calc.steps` with one
relation and one justification per step, and what the block proves).

First version of this section: the same drawing as a rewrite, inside one row,
with each justification as the reason between two lines. Wrong for `calc`,
for three reasons found by reading the data against Gauss's sum and the
tactic `calc` blocks in Bertrand and Vitali:

- A rule inside `rw [a, b, c]` is part of one step. A `calc` step is a step:
  the author wrote it on its own line, Lean had a goal for it (`b = c`), and
  its justification can be several tactics long.
- Each step uses its own facts. Drawn inside one row, all their thread marks
  fall on that row and say only "somewhere in here".
- A justification that is itself a rewrite has its own chain. A chain cannot
  sit inside the reason slot of another chain.

So: **a `calc` is a block of rows drawn in the chain's alignment.**

- The block's head says what the block proves, as Lean records it (term mode:
  the block's type; tactic mode: the goal it closes), with the number of
  relations. When what it proves and what was expected print differently,
  "accepted by Lean as" and the second form.
- Open, its first line is the starting expression alone. Then one row per
  step: the relation sign in the aligned column, the right-hand side, and the
  justification drawn as that kind of row is drawn anywhere else (a lemma
  with its chips; "Rewrite with", which opens its own chain; a block of
  several steps that unfolds).
- Selecting a relation row puts the board at that step: to show, the two
  sides of that one relation.
- Too wide to align: the block stacks, as a chain does.
- No marks for what changed between two lines. Lean records none for `calc`,
  and comparing the sides ourselves is a later question.

What the two have in common is the drawing: a column of expressions with the
relation sign aligned. A rewrite's chain shows states the author left out; a
`calc` shows the ones the author wrote.

## The same drawing, a third source: a lemma applied to a lemma

Found 2026-12-04 by opening the smallest books on the shelf as a newcomer
would. They read worst:

- **Gauss's sum** (`Finset.sum_range_id_mul_two`) is a four-line `calc` in
  term mode: the sum written forwards and backwards. The reader shows two
  "Rewrite with" rows and no trace of the four expressions. This proof is the
  acceptance test for `calc`.
- **Cantor's theorem** (`Function.cantor_surjective`):

  ```
  fun hf ↦
    let ⟨a, ha⟩ := hf {a | a ∉ f a}
    iff_not_self <| .of_eq <| congrArg (a ∈ ·) ha
  ```

  The reader shows "Suppose hf", then "By iff_not_self Iff.of_eq", then rows
  for the two small functions inside (`α → Prop`, "Take any a"). The diagonal
  set is nowhere on the page. Nor is `ha`.
- **Fermat's little theorem** ends with `rwa [ZMod.card p] at h`, shown as
  raw text with the "no words yet" mark.

`f <| g <| h x` is a chain with the middle hidden, exactly as `rw [a, b, c]`
is. Lean knows what each inner term proves. For Cantor:

```
ha                        f a = {a | a ∉ f a}
  congrArg (a ∈ ·)        (a ∈ f a) = (a ∈ {a | a ∉ f a})
  Iff.of_eq               a ∈ f a ↔ a ∈ {a | a ∉ f a}
                          accepted by Lean as  a ∈ f a ↔ ¬a ∈ f a
  iff_not_self            False
```

and for `ne_of_gt <| succ_lt_succ <| factorial_pos _` in Euclid's proof:
`0 < n !`, then `succ 0 < succ n !`, then `n ! + 1 ≠ 1`. That is the argument
a person would say aloud, and none of it is in the source.

Rules:

- **Lines** are what each inner term proves, innermost first: the order in
  which the facts come to exist. The reason between two lines is the lemma
  applied, with its other arguments as Lean prints them. A hypothesis fed in
  is a handle on its thread.
- **Folded** (the default) is the row as now: the lemma chips in a line.
  A row with more than one nested lemma gets the disclosure.
- **One inner proof per lemma** is a straight chain. **Several** (a lemma
  taking two proofs that are themselves built from lemmas): each is its own
  short chain, indented, above the line that uses them.
- **"Accepted by Lean as"**: when what a term proves and what was expected of
  it are printed differently, both are shown with those fixed words between.
  Nothing is said about why (unfolding a definition, a coercion). In Cantor
  this line is the proof: being in the diagonal set means not being in `f a`.
- **A function is a move only when it is a proof.** `fun hf ↦ …` proving
  `¬Surjective f` is "Suppose". `{a | a ∉ f a}` and `(a ∈ ·)` are functions
  too, but they are objects inside an expression. They make no rows.
- **Taking a proof apart in term mode** (`let ⟨a, ha⟩ := e`,
  `have ⟨a, ha⟩ := e`, `match e with | ⟨a, ha⟩ => …`) is the same move as
  `obtain` and reads the same: "Obtain a, ha" with their statements, from
  `e`, with what `e` proves.
- No marks for what moved or stayed: the lines are different statements, not
  one expression rewritten. No alignment on a sign.
- Honest about order: Lean's text has these inline, outermost first. The
  chain's head says "written inline; read here from the inside out".

Data this needs: what each inner proof term proves (at every depth); whether
a term step is a proof; the destructuring `let` as a step with the term taken
apart and what it introduces. All of it is in the files since the extractor's
fourth round, and Cantor's missing application with it (the `match`
elaborator's scaffolding had hidden it). One thing is still to come: what an
inner term proves is a plain string, so those lines cannot yet be typeset or
pointed at. Requested with the structure a goal has.

A match with several alternatives is a split: one case per alternative, its
pattern as the case's label, what it introduces listed. Lean records no goal
per alternative; the case shows what its right-hand side was expected to
prove.

## After the first build (2026-12-04)

Built for `rw` and its family (`rw`, `rwa`, `rewrite`, `simp_rw`, with
`at h`, `at h ⊢`, `at *`). On the machine-written proof, line 36, the three
names in the source open into the four expressions, aligned on `=`. On
Gauss's sum the second rewrite shows a sum of a constant become a count
times it, then `n` times it. Two squares ends "which is hp".

- When any line is too wide to align, the whole chain stacks. In plain text
  that is most chains at this column width; typeset, most align.
- The end is said only when the data shows it. In 6 chains it does not (the
  closing step of `rwa … at h` records no goals) and the check stands alone.
- A single rule at a hypothesis is not a chain: the row shows "in h" and h's
  new statement with its marks.
- **Not built: `calc`.** The data has no relation per step. Being added.
- **Selecting a line of the chain: built in the next round.** A line is the
  state after a rule, which is a step and not a row. The reader now has a
  selected line beside the selected row. The board, the stage and "still to
  show" follow the line; the row stays marked as the row the line belongs to.
  Down enters an open chain, up from its first line returns to the row. A
  line has its own address (the rule's position in the source; the state
  before the first rule ends in `b`). Any later source of chain lines (nested
  lemmas, `calc`) gets the same behaviour by giving its lines a state.
  - The board's head must say which rule when a name occurs twice ("after
    rewrite 2 of 3"). Line 36 names `Finset.sum_range_succ` twice.
  - A click on a reason selects the state after that rule. A click on the
    chain's empty space does nothing.

## With the other layers

- **Threads.** A hypothesis used as a rule gets its ring at the chain's row,
  as now.
- **Stage.** A `calc` block whose links are order relations between numbers
  is a walk along the line: its expressions are marks in that order. Selecting
  the block could show them as dashed gold marks that turn solid as the
  selection moves down. Later, after the line exists.

## Scale

A chain longer than 8 lines shows its first three and last two with
"… n more" between them. Long expressions depend on the wrapping of typeset
formulas, which is still open.

## To check when building

- Which tactics give per-rule nodes: `rw`, `rewrite`, `rwa`, `nth_rewrite`,
  `simp_rw`, `erw`. Only those that do get a chain. `simp` and `simp only`
  do not record intermediate goals and stay one step.
- `rw … at h ⊢` and `rw … at *`: several expressions change at once.
- A rule that leaves side goals (`rw [div_add_div _ _ hb hd]`): they are
  listed under the rule, as on any row.
- The states named above (line 36 and line 38 of the machine-written proof)
  as unit tests.
- `rwa`: the chain ends on the hypothesis that matches, as a handle ("which
  is hp"), taken from the term Lean built. Two squares, line 39.
- `rwa [...] at h`: Fermat's little theorem, line 582.

## After the second build: calc and nested lemmas on the page (2026-12-04)

Gauss's sum reads as its four links. Cantor's proof shows the diagonal set,
`ha`, and the three facts down to `False`. Read as a newcomer would, four
things were wrong, and each gave a rule:

- **Folded, a nested application shows its last link, not its names.**
  "Contradiction by iff_not_self Iff.of_eq congrArg using ha" is three names
  and no argument. The row now shows the outermost lemma and what each proof
  fed to it proves: "Contradiction by iff_not_self from a ∈ f a ↔ ¬a ∈ f a".
  That one line is the argument's last move, and it comes from the data. The
  lemmas inside are behind the disclosure.
- **"Accepted by Lean as" is a line of the chain.** As a small note under a
  line it was easy to miss, and in Cantor it is the proof. The fixed words
  stand where a lemma's name stands; the accepted form is a line like the
  others.
- **A lemma reached by field notation is drawn as written.**
  `sum_add_distrib.symm` is one chip with its suffix, not "Eq.symm
  sum_add_distrib". Chips come in source order.
- **A calc's first left side belongs to the block**, not to its first link.

Known and waiting for data: the lines of a nested chain are plain strings
(no typesetting, no handles) until the extractor gives the written proof
nodes the structure a goal has; a function proof's binders have names only.
A relation whose side is printed with binder notation (`∑ p ∈ …`) had a wrong
side in the data; the app sets such a record aside until it is fixed.

## After the third reading (2026-12-04)

- **"From" lists what built proofs prove; "using" names hypotheses fed
  directly.** Euclid's `h₁` said both for `h`.
- **A proof handed to a tactic is a fact.** `irrational_sqrt_two` is
  `simpa using Nat.prime_two.irrational_sqrt`, shown as a box of raw text: the
  whole proof of a famous theorem, and none of it on the page. A proof term
  in a tactic's arguments reads as any other: chips in source order, and
  "from" with what it proves.
- **A chip for a lemma proved in this file leads to its proof.** On √2 the
  argument is one declaration up.
- **Crumbs that print the same are one**, with three known losses: an inner
  claim with the same statement and another name, shadowed variables, and
  goals that differ only in hidden arguments (none found in the data).

