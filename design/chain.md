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

The same drawing. The lines are the steps' right-hand sides under the first
left-hand side; each step's relation sign stands in the aligned column; each
step's justification is the reason between the lines (chips for a term, a
block that unfolds for `by`). At the foot, the relation the block proves as a
whole, which is the goal Lean had for the block. It is read from the data,
not composed by us.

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
