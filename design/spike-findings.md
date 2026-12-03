# What the first real data says

Written 2026-12-03 from the extraction spike (`spike/`), before any research
report was read. It tests the ideas in `first-principles.md` against three
real proofs: Euclid's theorem and its corollary, Schröder–Bernstein, and a
machine-generated proof that the sum of cubes is the square of the sum.

## Confirmed

- **Lean records enough to draw faithfully.** Goals before and after every
  step, with stable ids that link across steps. The link checks pass on all
  three files: 167 of 167 consecutive steps agree on the goals between them.
- **Term-mode proofs can be read as steps.** Mathlib's Euclid proof has no
  tactics at all, yet each `have` carries its expected type (the current goal)
  and its local context (what is known). The goal visibly turns into `False`
  inside the contradiction. This settles an open question: one view can serve
  both proof styles.
- **Reader-level steps can be picked out.** A 42-line proof yields 434 tactic
  nodes; the items that sit directly in a tactic sequence number 49, about one
  per line. Roughly nine nodes in ten are plumbing.
- **Classifying by effect works for plain steps.** On the Euclid corollary the
  four steps come out as Rewrite, Introduce, Derive, Close with no knowledge
  of the tactic names. `have`, `set`, `obtain`, `exact`, `omega`, `grind`,
  `rcases` and `split` all land in the right class.

## Amended

- **Containers are not steps.** `induction … with`, `cases … with`, `·`,
  `calc`, `classical` and `a <;> b` hold the rest of the proof inside them, so
  from outside they look like "closes the goal". The tree comes first; effect
  classification applies to leaves and to the moment a container opens.
- **One tactic can make several moves.** `refine ⟨h, ⟨_, _⟩, fun a ↦ ?_⟩`
  supplies a witness, fills two parts and introduces a variable. `intro x hx
  y hy hxy` on a negated goal introduces five things and turns the goal into a
  contradiction. The lens shows the net change and can break it down further
  from the term structure.
- **Two moves were missing.** Substitute: a variable is eliminated and
  replaced everywhere (`rfl` patterns, `subst`). Restate: the goal is changed
  to a definitionally equal form (`dsimp`, `change`, `show`) with no lemma
  involved.
- **Rewrite and Apply cannot be told apart from the list of constants used.**
  The shape of the term the step assigned is needed: which lemma heads it, and
  which of its arguments are the new goals. That same data is what the
  lemma-as-machine picture needs.
- **A rewritten fact gets a new identity.** `rw … at h` removes `h` and adds a
  new `h`. A fact's lane has to follow the name across that change.

## New things the data showed

- **One source step can run many times.** After `a <;> b`, `b` runs once per
  goal and each run has the same source range. A step that never ran (because
  an earlier one already closed the goal) leaves no trace. The model is source
  step × goal, not one box per line.
- **Missing from the goal list does not mean solved.** A `·` bullet sets the
  other goals aside. Solved and set-aside must be told apart.
- **Machine-written redundancy is detectable.** The generated proof contains
  `have h₁ := …; exact h₁` wrappers several levels deep, and Lean itself
  reports fifteen steps that never execute. Both can be shown as such without
  any AI.
- **Cost of running Lean.** Setup from nothing takes about two minutes and
  11 GB of disk. Extraction takes 2 to 13 seconds per file. A file that
  imports all of Mathlib needs 6.6 GB of memory.

## Still open

- Which facts each step reads (fact lifetimes). Not yet extracted.
- The lemma, its slots, and which slot each fact or new goal fills. Not yet
  extracted.
- A compact data shape. Raw output repeats every goal at every node, giving
  4 to 5 MB for a 60-line proof.
