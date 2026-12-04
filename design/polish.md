# Polish: boxes, gaps and the way to perfect them

Design note, 2026-12-04. The user, looking at screenshots: "in some cases
where we draw boxes around things the spacing is not clean and the visual
design is not perfect. We will need to hill climb towards absolute
perfection." This note is the method, the system the boxes must obey, and the
first list of defects.

## Method

A climb needs a height to read. So:

1. **Measure.** A script visits a fixed set of pages and states, finds every
   element that draws a box (a border, a fill or a shadow), and records for
   each kind: padding, border, corner radius, type size, height, where the
   capitals sit between the top and bottom edge, the left and right inset of
   the text, the gaps to its neighbours.
2. **Look.** One enlarged cut-out of each kind on a sheet, read by eye at
   three times size. Numbers find inconsistency; only looking finds ugliness.
3. **Rule.** What was found becomes a rule in this note, never a one-off fix.
4. **Pin.** Each rule becomes a test that fails when it is broken.
5. **Again**, until a round finds nothing. Then the other theme, the Typeset
   lens, the narrow page.

The first measurement (light theme, 1440 px wide, eleven pages, 1,290 boxes)
found 64 kinds of box. Among them: side paddings of 2.6, 3.2, 4.8, 5.6, 6,
6.4, 7.2, 8, 8.8, 9.6 and 11.2 px; corner radii of 2, 3, 4, 5, 6 and 8;
five heights for a chip (14, 16, 19.2, 20, 21.6); and in most boxes the text
sits above the middle, by 0.5 to 1.8 px.

## The system

### One scale

Space: 2, 4, 6, 8, 12, 16, 24, 32, 48 px, as tokens. No other distance is
written anywhere. Corner radius: 2 for a highlight inside text, 4 for a chip,
a tag and a small control, 6 for a formula box, a button and a row, 8 for a
panel. Lines: 1 px.

### Six kinds of box

Every box on the page is one of these and says which (an attribute the tests
read). A box that fits none is a design question, not a seventh kind.

| Kind | What it is | Geometry |
|---|---|---|
| **Chip** | A name in Lean's type: a lemma, a hypothesis, a case, a key, the Lean word at the row's edge | Mono 12 px. Height 20. Side padding 6. Radius 4. One line, never broken. Filled or outlined, same outer size |
| **Tag** | A small fact in the serif face hung on something: `Prime p` under a mark, a fact in the cast | Serif 14 px. Height 22. Side padding 6. Radius 4 |
| **Formula box** | A statement set apart: still to show, the target, a case's goal, a fact a step added, a label on the stage | The face and size of its place. Padding 6 above and below, 10 at the sides. Radius 6 |
| **Control** | Something to press | Sans. Small (in a panel): height 24, side padding 8, radius 4. Regular (the header, the tools): height 30, side padding 12, radius 6. Joined controls share one outline |
| **Panel** | The board, the stage, a card | Padding 16 on all four sides. Radius 8 |
| **Row fill** | The selected row | Padding 4 above and below, 8 at the sides. Radius 6 |

A highlight inside a formula (the part a rewrite changed, the slot of an
induction) is not a box. It has no padding of its own, radius 2, and reaches
1 px past the glyphs on each side without moving them.

### Where the text sits

The space above the capitals equals the space under the baseline, to half a
pixel. Each face needs its own correction, because each puts its capitals at
a different place in its line: the serif face sits high by about a tenth of
its size, the mono face by less, the sans face by nothing. The correction is
a token per face, used by every box, measured by the test. Left and right
insets of a box are equal unless it holds a picture.

### Edges in a panel

A panel has one left edge and one right edge. Headings, rules, borders of
boxes and marks hung on facts start on the left edge. Text inside anything
with a mark or a border starts 10 px in. So a boxed fact and an unboxed fact
have their text on the same line down the panel, and no box is wider than the
rule above it. Notes at the right ("between", "numbers and elements") end
10 px before the right edge in every row, boxed or not, and share the
baseline of their row.

Rows in a list keep one pitch. A row that gains a border does not move its
neighbours.

### Breaking a formula

- Never inside a name: `Finset.range` is one piece. (Rewritten after round 1; see "How a formula breaks" below.)
- At the shallowest place first. A statement breaks before its relation
  sign; a side breaks at its outermost `+` or `∧`; what is in parentheses
  moves to the next line whole when it fits there.
- A box around a broken formula has the same padding on every line.

### Highlights

Adjacent highlighted pieces are one shape. No seams, no darker stripe where
two meet.

## Defects found on 2026-12-04

Board:

1. A fact a step added is boxed, and the box is 8 px wider than the column
   on both sides; it does not line up with the "to show" box under it.
2. Its text sits 1.8 px high.
3. "between" and "numbers and elements" are 2 px above their row's baseline.
4. The gaps between facts vary (34, 30, 34, then 6 above the boxed one).
5. The panel's padding is 16 at the top and 17.6 elsewhere; the first
   heading is 30 px from the top edge and the buttons 24 from the bottom.
6. When the heading line is long, the "by object / in order" switch drops
   to a line of its own.

Chips:

7. The same chip is 14 px high inside a sentence (its fill hugs the letters)
   and 19 to 22 px elsewhere. The outlined chip of the current chain line is
   the tightest.
8. Three side paddings (5.6, 6, 6.4), two radii.
9. Text high by 1.1 px in `rfl`, `inl`, `mem_range.mp hi`.
10. The `− simp` chip has a second pale outline on its left that reads as a
    drawing fault.

Formula boxes and tags:

11. A case's goal box: the text is close to the top border, and
    `Finset.range` breaks after the dot.
12. Tags under stage marks (`n ! + 1 ≠ 1`, `Prime p`): 3 px at the sides,
    text high by 1.5 px.
13. The `≤ np` sign box on the line: 3 px at the sides, the sign nearly
    touches.
14. A region's label on the set stage (`f a = {a | ¬a ∈ f a}`): no padding
    at all, the text touches the gold border.
15. A dashed label on the line holding a sum: the `∑` touches top and
    bottom.

Highlights:

16. In an open chain the changed part is drawn as several abutting pieces
    with visible seams.
17. A highlight starts exactly on the glyph: `∑` and `(` touch its edge.

Controls:

18. Radii 3, 4, 5 and 6 across buttons; heights 22, 24.8, 25, 29, 30.6.
19. "shape" sits 1.3 px high.
20. The find box: 26 px from its left edge to the glass, 14 px from the key
    to its right edge.

Formulas:

21. Lines break inside parentheses and after a comma in the middle of a
    sum, when the relation sign was available.

## Tests that pin it

One browser test runs the measurement on the same pages and states and
fails when:

- a box is of no declared kind;
- a box's padding, radius or height is not its kind's;
- the capitals of a one-line box are more than 0.6 px off centre, or its
  side insets differ;
- inside a panel, a border, rule or mark is off the panel's left or right
  edge;
- any text is closer than 2 px to the border of its box, or is cut;
- two highlights are adjacent;
- a name is broken across lines.

It runs in both themes, with the Typeset lens off and on, at 1440 and 390 px.
Pictures of the main components and pages are kept as references, so that an
unintended change shows.

The measuring script lives with the app's tests, so every later round can
run it and print the sheet.

## Not polish

The first measurement also showed things that are design, not finish: the
find box's size against the lens buttons, how much the board should show
when little changed, where the stage's caption sits. They go to their own
notes.

## Round 1, measured and looked at (2026-12-04)

Built and pinned: the scale and radii as tokens, a declared kind on every
box, capitals centred per face, one left and right edge in the board, joined
highlights, sub-terms kept whole in plain formulas. The measurement is taken
in eight faces (two themes, Typeset off and on, 1440 and 390 px). Before the
round each face had between 1,283 and 2,481 breaches. After it, none. Defects 1 to 20 are closed. Defect 21 is half
closed.

Then whole pages were read by eye at 1440 and 390 px. A measurement of boxes
cannot see what is between boxes, and it did not see the first item below.

### Decisions after round 1

- **10 px is the text inset** and is used for nothing else: text starts
  10 px inside the border of a formula box, and 10 px in from a panel's edge.
  It joins the scale under that name.
- **Line heights are whole pixels.**
- **An icon control** is a control whose content is one picture: a square
  with the side of its size (24 small, 30 regular) and that size's radius.
  The close button of a dialog is one.
- **A fold triangle is a mark, not a box.** Pointing at it changes its
  colour; it gets no fill. The keyboard ring is the page's ordinary one.
- **A text button** (the counts on the stage, "as Lean states it") draws no
  box in any state. Its dotted underline turns solid when pointed at.
- **The find dialog and a card in the deck are panels.**
- **On a phone the header uses the small control.** Seven controls must fit
  in one row. Every control keeps a pressing area of at least 44 px, whatever
  it looks like; that is checked in the finishing pass.
- **A box inside a box keeps its distance**: 8 px from its parent's border,
  and it never crosses or shares a border or a corner. A label for a region
  is inside the region.
- **One way to choose one of several** ("Outline / Full", "by object / in
  order"): joined controls in one outline, the chosen one filled. The same in
  both places and both themes.
- **The stage is a panel** and has no rule of its own inside the panel or
  under it.
- **Reference pictures** change only on purpose, with the reason in the
  commit.

### How a formula breaks (replaces the three lines above)

The breaking follows Lean's own term tree, which the data carries as the
ranges of sub-terms. It is never guessed from the text.

1. A sub-term that fits on a line is not broken. It moves to the next line
   whole.
2. So the shallowest break comes first: a statement breaks at its relation
   before either side breaks inside.
3. The sign leads the new line: `= …`, `+ …`, `∧ …`, `→ …`. A line never
   ends with a sign that joins it to the next.
4. A binder keeps its head: `∑ i ∈ range n,` stays in one piece, and the
   body may go under it.
5. A name is one piece. Only a name wider than its whole line may break, and
   then only after a dot or an underscore.
6. In a sentence, a connecting word (by, from, using, which proves, such
   that) is never the last word of a line. It goes with what it introduces.
7. The same rules with the Typeset lens on.

### Defects found by eye, for round 2

Lean text:

22. The Lean shown under a row: every line after the first starts four tab
    stops too far right, and a blank line follows the last. At every width.
    (The page's own source has line breaks inside the printed block.) Older
    than round 1; nothing tested it.
23. On a phone a long Lean line is cut by the box's edge. There it should
    wrap, the continuation indented past the line's own start, without a
    number.

Formulas and sentences:

24. Breaks inside a sub-term that fits: `(n - / 1 - x)` in a "from" clause,
    `(∑ k ∈ / Finset.range (n + 1), k) ^ 2` in a case's goal, `b† / ^ 2` in
    the claim drawn through its shape, `m * / n` on a phone.
25. Lines end with `=` or `+` in some places and begin with it in others.
26. "by", "using" and "from" left at the end of a line, with the name they
    introduce on the next.

Stage:

27. On the set stage the label's box crosses the rounded corner of its
    region and lies on the dividing line.
28. A pale rectangle shows behind a caption (`α`): the patch that hides
    lines under a caption is not the colour of the panel it now sits on.
29. Three rules within 30 px: one inside the stage panel at its foot, the
    panel's border, and one under the panel.
30. A stage with nothing drawn and nothing tagged is still a panel
    (Four squares: "drawn 0, tagged 0, listed 1"). On a phone, before a step
    is chosen, it shows "0, 0, 0", folded, and stays stuck to the top.
31. A map's connector meets its two regions exactly where their dividing
    lines end, so the two read as one line.

Board:

32. Objects one step added are boxed one by one (`a : ℕ`, `b : ℕ`, `c : ℕ`,
    `d : ℕ`, wrapping onto two rows), where the step's sentence says
    `a b c d : ℕ`.
33. An added object's box hugs its text and its note sits outside; an added
    fact's box spans the column with the note inside.

Controls:

34. "Outline / Full" is two boxes; "by object / in order" is one joined
    control with a filled choice.
35. In the header the gap before the theme control is 10 px; the others are
    6 within a group and 16 between groups.

Not polish, sent to the round that reads the new data: with the Typeset lens
on, the claim drawn through its shape, the strip of what is still to show,
and the sentences of rows stay in the plain form.

### Found by the first reading test, for round 3

From `reading-test-results.md` (a stand-in reader, two pages). Rules first.

- **A triangle means fold or unfold, and nothing else.** The mark of a step
  that reaches the goal by a fact ("By") is an arrow with a shaft.
- **Nothing in the board is cut.** A formula there breaks by the rules
  above, with the Typeset lens on as well. Only the one-line strip may end
  in an ellipsis, because the board has the whole of it.
- **A card stays inside the window** and never covers the line the pointer
  is on. A statement in a card breaks by the same rules as anywhere.
- **A control that would change nothing is not shown.**
- **A sign of ours answers for itself where it stands**: a mark, the grey of
  an unused fact, the gold diamond, `⊢`, a count such as "to say it: 105".
  Pointing at it or reaching it by keyboard gives its one sentence, the same
  sentence the "?" panel has.
- **Turning a lens on or off moves nothing but what the lens draws.** Going
  back in the browser returns to the place and the step one left.

Defects:

36. The "By" mark is a triangle and is pressed as a fold.
37. With Typeset on, a long fact and the closed goal fade out at the board's
    edge.
38. A card's statement is cut at the column's edge (`a :: / bs)`); a card
    opens below the window's foot; a card for a number stays over the words
    being read.
39. "shape" is shown on statements where it changes nothing.
40. Turning Threads on shifts the page sideways. Back returns to a
    half-scrolled page.
41. No card on our own signs.
