# The stage: build spec (phase E)

The picture of what a proof is talking about at the selected step. Read
`CLAUDE.md` and `design/visual-session.md` section 2 first. Mock-ups:
`design/brainstorm/round-4/01-stage-sets.jpg`, `02-stage-numbers.jpg`, and
inside the application `03-workbench.jpg`; earlier, `round-2/07-cast.jpg`.
Take the arrangement from them, not the wording or the counts.

It is built in three parts, each useful alone: the cast, the line, sets and
maps. It needs schema 3 (`typeTerms`, `valueTerms`, `targetTerms`).

## What it is

A function from a proof state to a drawing. Every granted thing is sorted into
exactly one of three places, by fixed rules, and the stage says how many went
where ("drawn 8 · tagged 4 · listed 2").

1. **Drawn.** A rule below turns it into a mark: a shape, a dot, an arrow, a
   position, a link.
2. **Tagged.** No rule draws it, but it mentions exactly one drawn thing
   (types and instances not counted). It hangs on that thing as a small tag in
   Lean's own text: `Prime p` on the mark `p`, `ConcaveOn ℝ (Set.Ioi 0.5) f`
   on the span it speaks about.
3. **Listed.** Everything else, as text under the picture, with the names of
   drawn things in it acting as handles.

The claim is sorted the same way and drawn in gold with a dashed outline.

So the stage is never empty and never decoration: at worst it is the cast.

## Honesty rules

A picture shows more than is known: a region has a size, a dot has a place.

1. Every mark traces to one hypothesis, one definition or one type. Pointing
   at a mark shows it; pointing at a hypothesis lights its marks.
2. What is not known is drawn as not known, in a style of its own, or not
   drawn. Two numbers of unknown order sit on different rails. A dot whose
   region is not known sits in the margin of its shape with a hollow outline.
   No curve is drawn for a function.
3. Nothing is computed, with one exception stated on screen: two plain decimal
   literals are ordered by their value.
4. Position by consequence is allowed: if `a < b` and `b ≤ c` are granted, `a`
   is left of `c`. No new sign is drawn for it.
5. Nothing is to scale, and the stage says so in one fixed line.
6. If the granted order facts cannot all be placed (they contain a cycle), the
   line is not drawn and the facts are listed.

## Stability

The drawing at a step is the drawing at the step before plus what changed.
Layout is a replay: start from the statement, add each thing where the rules
put it when it first appears on the way to the selected row, and never move
it afterwards except when a fact merges two marks. What a step added is
outlined in gold, as on the board. Moving the selection animates only the
difference (150–250 ms, none under reduced motion).

## Part 1: the cast

The board's granted side, arranged by object instead of by order. Works for
every proof.

- Objects first, grouped: types; numbers and elements; functions; sets; other.
  Each is a chip with its name and type.
- Under each object, the facts that mention it and no other object (tags).
- Facts that mention several objects sit in a "between" group; pointing at one
  lights its objects.
- What the selected step used is at full contrast, what it added is outlined,
  the rest is pale, as now. Long groups are capped as now.
- A switch on the board: "by object" (default when the data has typed pieces)
  and "in order" (as now).

## Part 2: the line

For numbers. A horizontal axis per ordered number type that has order facts
(ℕ, ℤ, ℚ, ℝ, ℝ≥0); the type's name at its right end.

**Marks.** Any term of that type that is one side of a drawn fact: a variable
of the context, a literal, or a compound term, labelled with Lean's text.

**Drawn facts.**

| Fact | Drawn as |
|---|---|
| `a < b`, `a ≤ b` (and `>`, `≥`, read the other way) | `a` left of `b`, the sign between them, the hypothesis name small beneath |
| `a = b` | one mark with both labels |
| `a ∈ Set.Icc l u`, `Ioo`, `Ico`, `Ioc`, `Ioi`, `Iio`, `Ici`, `Iic` | the span, open or closed ends, and `a` inside |
| a set of that form appearing in a tagged fact | the span, carrying the tag |
| `c ≤ g t`, `g t ≤ c`, `<` likewise, with `t` a mark, `g` a function of the context and `c` a literal | a dot in a band above or below the axis at `t`; bands are labelled `c ≤ g` and `g ≤ c` |

**Layout.** Column of a mark = length of the longest known chain below it.
The longest chain is the main rail. A mark not ordered against the main rail's
marks in its column goes on a lower rail, offset half a column, joined by a
link to each mark it is ordered against; the lower rail carries the fixed
words "order not known" naming the marks concerned. Even spacing.

**The claim.** `a < b` or `a ≤ b` between marks: the sign in gold, dashed.
A band fact: a dashed gold ring in the band. `∃ p, …` whose body bounds `p`
by order facts: `p` as a dashed gold mark placed by them. Several goals: tabs,
as on the board.

**Check against the data.** `Bertrand.real_main_inequality`, the state after
`obtain ⟨x1, x2, h1, h2, h0, h3, h4⟩ := this`: main rail `0`, `0.5`, `x1`,
`x2`, `x` with `<` (by value), `<` (`h1`), `<` (`h2`), `≤` (`h0`); `512` on a
lower rail, linked to `x` by `x_large` and placed right of `0.5` by value;
`h5 : 0 < x` already shown by the order; the span of `Set.Ioi 0.5` carrying
`h`; a dot above `x1` (`h3`), a dot below `x2` (`h4`); the claim `f x ≤ 0` as
a ring below `x`; `hf'` and `hf` listed. After the next step the two goals
are `0 ≤ f 18` and `f 512 ≤ 0`, and `18`, `512` are the marks. And the main
theorem's claim, `∃ p, Prime p ∧ n < p ∧ p ≤ 2 * n`: `n`, a dashed gold `p`,
`2 * n`, with `Prime p` tagged on `p`.

## Part 3: sets and maps

For types, sets, elements and functions between them.

| In the context | Drawn as |
|---|---|
| `α : Type u` (or `Sort`) | a shape |
| `s : Set α`; compound sets `f '' s`, `f ⁻¹' t`, `sᶜ`, `s ∩ t`, `s ∪ t`, `s \ t`, `Set.range f` when a drawn fact mentions them | a region in the shape |
| `x : α` | a dot; inside a region by `x ∈ s`, outside by `x ∉ s`, in the margin and hollow when neither is granted |
| `f : α → β` | an arrow from shape to shape; from region to region when `f '' s` is drawn |
| `f x` when a drawn fact mentions it | a dot in the target shape, joined to `x` by a thin arrow labelled `f` |
| `Function.Injective f`, `Surjective`, `Bijective` | the arrow's hooked tail, double head, or both |
| `s ⊆ t` | `s` inside `t` |
| `s = t`, `x = y` | one region, one dot, both labels |
| `s = tᶜ`, `sᶜ = t` | the shape split in two |
| `Disjoint s t` | apart |

- Regions with no granted relation overlap, with dashed outlines, and the
  fixed words "relation not known".
- At most two unrelated regions per shape are drawn. Further ones are chips
  beside the shape with their facts as tags. The stage says so.
- The claim: `x ∈ s`, `s ⊆ t`, `s = t`, `x = y` in gold, dashed.

**Check against the data.** Schröder–Bernstein (`TacticHeavy`), three states:
after `set s`, after `have hns`, after `set h`. After `hns` the shape `α` is
split into `s` and `sᶜ`, `β` into `f '' s` and `(f '' s)ᶜ`, `f` runs from `s`
to `f '' s` and `g` from `(f '' s)ᶜ` to `sᶜ`. At the row
`intro x hx y hy hxy` two dots `x`, `y` appear in `sᶜ`.

## Measured on the gallery (2026-12-04)

Counted from the typed term trees of every hypothesis in the 16 gallery
proofs: 627 facts.

| Kind of fact | Count | What the stage does |
|---|---|---|
| Equation or `≠` | 231 (37%) | 25 are between two plain marks; 150 are between two compound expressions (`a ^ 2 + b ^ 2 + 1 = k * p`) and are listed |
| Order (`<`, `≤`, `≥`) | 139 (22%) | the line. 61 between two plain marks, 41 with one compound side, 37 with two |
| Quantified or implication | 78 (12%) | listed |
| Membership | 58 (9%) | spans on the line, regions in part 3 |
| Everything else | 121 | `¬`, `∣` (17), `∧`, `∨`, `Set.Nonempty`, `Injective`, `Prime` and others; tagged or listed |

Objects: 154 numbers, 27 functions, 24 sets, 7 types, 133 of other types
(`ZMod p`, `Fin n`, measures, vectors).

What this says:

- Numbers are most of the cast and order facts are a fifth of all facts. The
  line is the right first picture.
- More than half of the order facts have a compound side
  (`n.centralBinom ≤ (2 * n) ^ (2 * n).sqrt * 4 ^ (2 * n / 3)`). A mark's
  label is a typeset formula with a width limit; past it the label is cut in
  the middle and shown whole on pointing.
- The stage is strong where a proof is about order and sets (Bertrand, Vitali,
  Schröder–Bernstein) and nearly silent where it is about equations (the IMO
  problem: 88 of 206 facts; Sensitivity: 70 of 111). There the cast with its
  tags is all it shows, and it must look complete, not broken.

## Engineering

- The sorting (drawn, tagged, listed) and the layout are pure functions in
  `src/lib/derive/stage/`, unit-tested against the states named above. The
  components only draw.
- SVG. Text in it stays selectable. Every mark is reachable by keyboard and
  has a text equivalent for screen readers (the fact it comes from).
- The stage sits at the top of the board, above "to show"; on a narrow screen
  it is the first thing in the sheet. It never takes more height than the
  list it replaces would.

## Open

- **What is the picture of an equation?** The largest kind of fact has no
  drawing. In these proofs a compound equation is mostly used as a rewrite
  rule or is the thing a `calc` chain proves, so its picture may belong to the
  moves (what is replaced by what, where) and not to the stage. Not designed.
- Divisibility (`a ∣ b`, 17 facts, in the number-theory proofs) is an order
  too and could have a drawing of its own. Not designed.

- A drawing table keyed on more Mathlib names (`Monotone`, `ConcaveOn`,
  `Set.piecewise`, `Finset`) is tempting and can sprawl. Each addition must
  name the proofs in the gallery it serves.
- Structures (`μ : Measure α`), families (`B : ι → Set α`) and dependent
  types have no rule. They are cast members with tags.
- Natural-number lines could show actual integer positions for small
  literals. Not done: it would mix "to scale" with "not to scale".
