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

## After the first build (2026-12-04)

Parts 1 and 2 are built. The rules hold up: on Bertrand's main inequality the
picture is the one hoped for, and choosing 18 and 512 visibly moves the
obligation. Four things were wrong on the screens. These replace what is said
above where they differ.

**1. Where it sits.** At the top of the board the stage is 330 px wide: too
small for the simple cases, cut off in the dense ones. A number line is
horizontal and the sets picture needs two shapes side by side. So the stage
is a band across the reading column, between the "still to show" bar and the
rows, and it stays in view while the rows scroll. A handle folds it to its
counts line. Before any step is selected it shows the statement's own
picture, right under the statement: for Bertrand's postulate, `n < p ≤ 2 * n`
with `Prime p`. It takes at most two fifths of the window's height and never
scrolls inside. The board keeps the cast and the lists. On a narrow screen it
stays in the sheet.

**2. A number of unknown order.** The first build put it on a lower rail and
joined it to the main rail by a slanted dashed line, which crossed the bands
and the claim. No slanted lines. A mark that is not on the main rail has a
known lower bound and upper bound among the main rail's marks, either of
which may be missing. It is drawn below the axis on a thin bar that runs from
the column of its lower bound to the column of its upper bound, and fades out
on a side where it has none. Its tick sits on the bar. Short dotted
verticals join the bar's ends to the axis, each with its sign and the fact it
comes from. The bar is the honest drawing of "somewhere in here". Marks
ordered among themselves share a bar, in order. Example: `512` on a bar from
`0.5` (by value) to `x` (`x_large`); in the small case of the main theorem,
`511` on a bar that starts at `n` (`h`) and fades to the right.

**3. Too much at once.** In the IMO problem and Vitali the line showed every
order fact of a 40 to 60 fact context and nothing could be read. The picture
is about the selected step:
- the main rail stays what the replay built (stability), with the marks the
  step did not touch drawn pale;
- a bar is drawn only for marks that occur in what the step used or added, or
  in the claim;
- marks the step and the claim do not touch, and that are not on the main
  rail, are not drawn. The stage says how many and offers them: "4 more
  numbers", which opens them;
- marks the step is about that have no known order to the main rail at all
  get a rail of their own beneath, with the fixed words "order with the line
  above not known".

**4. The fixed sentence** is put together from fixed clauses, each only when
true: "Not to scale." "Plain numbers are placed by their value." "Solid marks
come from granted facts." "Dashed gold is still to show." The first build
said "everything is placed by a granted fact" under a picture whose marks
came from the claim.

Also: the counts line says "claim drawn" when it is, since "drawn 0" over a
picture reads as a mistake.

## After the second build (2026-12-04)

The band, the bars, focus and Part 3 are built. On Schröder–Bernstein at
`hns` the stage draws the picture the textbooks draw: `α` split into `s` and
its complement, `β` split into `f '' s` and its complement, the piece the
step adds outlined in gold. The line under Bertrand's main inequality reads
across the full column, and `512` sits on its bar. Rules that the screens
showed were missing:

- **What only the claim names is dashed gold.** In Bertrand's statement the
  `p` bound by `∃` was dashed; in the IMO problem `p'.2`, also bound by the
  claim's `∃`, had a solid tick. One rule for both.
- **An element is inside its shape.** In Vitali `e : α` stood beside `α`'s
  label. When no region is known for an element it sits in the undivided
  part of the shape.
- **A mark with several equal names** shows the shortest and "+ n equal". A
  formula is never cut in the middle; a long one fades at the edge, as in the
  rows.
- **Words about two things name both.** "u: relation not known" does not say
  to what.
- **One lane per arrow**, its label clear of the others. At the injectivity
  step three maps share the space above the shapes and the picture is at the
  edge of what can be read. If lanes do not fix it, the focus rule applies to
  maps as it does to numbers: only the maps the step touches are drawn dark.
- **Below 1180 px** the band folds to its one-line head. It does not vanish.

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
- Where the stage sits: see "After the first build".

## Open

- **What is the picture of an equation?** Answered in two halves, after the
  second build. Where both sides are things the stage can place, an equation
  is one thing with two names: equal numbers share a mark (`m = my`), equal
  sets share a region (`s = (g '' (f '' s)ᶜ)ᶜ`). Where it is a compound
  equation used as a rule, its picture is in the moves: `chain.md`. An
  equation that is neither (granted, between compound terms, never used as a
  rule) stays listed.
- Divisibility (`a ∣ b`, 17 facts, in the number-theory proofs) is an order
  too and could have a drawing of its own. Not designed.

- A drawing table keyed on more Mathlib names (`Monotone`, `ConcaveOn`,
  `Set.piecewise`, `Finset`) is tempting and can sprawl. Each addition must
  name the proofs in the gallery it serves.
- Structures (`μ : Measure α`), families (`B : ι → Set α`) and dependent
  types have no rule. They are cast members with tags.
- Natural-number lines could show actual integer positions for small
  literals. Not done: it would mix "to scale" with "not to scale".

## Typeset on the stage (2026-12-04, found on review)

Two defects appear only with the Typeset lens on, and both come from laying
out for the plain face while drawing the typeset one:

- In a set, two labels collide (Schröder–Bernstein, row `hns`: the label of
  `s` runs under the box of its complement).
- On a number line, a mark's label holding a typeset sum is cut by the band.

The rule, for every stage: nothing is clipped and no two labels overlap. The
layout uses the size of what is drawn. A region grows to its tallest label,
or the label is shortened by the shortening rule and shown whole on pointing.

## A member of a family and a set written by a condition are regions (2026-12-04)

Found by reading the smallest proofs as a newcomer after `calc` and the nested
chains were on the page. Cantor's proof is about a set and a point that can be
neither in it nor out of it, and the stage drew nothing: the two sets in it
are `f a`, a member of the family `f : α → Set α`, and `{a | a ∉ f a}`, a set
written by a condition. Part 3 made regions only of variables and of the
listed compound forms.

Two additions to Part 3, nothing else:

- A term of type `Set X` that is a whole side of a drawn fact or of the claim
  is a region in `X` also when it is a member of a family (`f a`, `B i`) or a
  set written by a condition (`{x | p x}`).
- A function into sets draws no arrow. Its values that facts mention are
  those regions, labelled as written.

Cantor after "Obtain a, ha": the shape `α`; one region with two names, `f a`
and `{a | ¬a ∈ f a}`; the dot `a` hollow in the margin, because no fact says
which side it is on. Honesty rule 2 already said how to draw that. Here the
drawing of "not known" is the theorem.

Measured when it was built (2026-12-04, 15 gallery files and 3 benchmarks):
Cantor 2 states gain a region, Königsberg 2, Vitali 8; no state goes over
the cap of two unrelated regions that was not over it before. Three things
the build showed, and what is decided:

- **A shape with nothing in it is not a picture.** The build kept the shape
  of a family's type even when empty, to show `α` alone at Cantor's start.
  In Vitali that put two empty boxes and an arrow on 16 states that had no
  picture before. Decided: shapes alone are not drawn, as before. Cantor's
  picture appears at the row that gives it something to say.
- **A point granted to be in two regions is drawn inside both.** Vitali line
  409 has `e ∈ B a` and `e ∈ B b`; the build put `e` in the first and
  outside the second, which contradicts a granted fact. Two memberships of
  one point prove the regions meet, so they are drawn meeting, with the
  point in the part they share. "Relation not known" stays on the rest.
- **Nothing sits on a caption.** A hollow dot in the margin and the words
  under a shape each have their own room.

Not in this: membership in `Finset.range n`, `Finset.Ico a b` and their kin
as spans on the line. Counted the same day over the gallery and the three
benchmarks: four hypotheses in all (Bertrand 2, Gauss 1, Wilson 1). Too few
to earn a rule. Not built. The next picture for the line is the induction
rail: `design/induction.md`.

