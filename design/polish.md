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

- Never inside a name: `Finset.range` is one piece.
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
