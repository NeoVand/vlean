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
panel. Lines: 1 px. The text inset, 10 px, is on the scale by that name and
used for nothing else (see "Decisions after round 1"). Line heights are whole
pixels.

### Kinds of box

Every box on the page is one of these and says which (an attribute the tests
read). A box that fits none is a design question, not a new kind. (Six kinds
in round 1; the icon control joined them after it.)

| Kind | What it is | Geometry |
|---|---|---|
| **Chip** | A name in Lean's type: a lemma, a hypothesis, a case, a key, the Lean word at the row's edge | Mono 12 px. Height 20. Side padding 6. Radius 4. One line, never broken. Filled or outlined, same outer size |
| **Tag** | A small fact in the serif face hung on something: `Prime p` under a mark, a fact in the cast | Serif 14 px. Height 22. Side padding 6. Radius 4 |
| **Formula box** | A statement set apart: still to show, the target, a case's goal, a fact a step added, a label on the stage | The face and size of its place. Padding 6 above and below, 10 at the sides. Radius 6 |
| **Control** | Something to press | Sans. Small (in a panel): height 24, side padding 8, radius 4. Regular (the header, the tools): height 30, side padding 12, radius 6. Joined controls share one outline, the chosen one filled |
| **Icon control** | A control whose content is one picture: a dialog's close button, the pin, the theme and find on a phone | A square. Small: side 24, radius 4. Regular: side 30, radius 6 |
| **Panel** | The board, the stage, a card, the find dialog, a card in the deck | Padding 16 on all four sides. Radius 8 |
| **Row fill** | The selected row | Padding 4 above and below, 8 at the sides. Radius 6 |

A highlight inside a formula (the part a rewrite changed, the slot of an
induction) is not a box. It has no padding of its own, radius 2, and reaches
1 px past the glyphs on each side without moving them.

Not boxes either: a fold triangle is a mark (pointing at it changes its
colour, never a fill); a text button (the counts on the stage, "show more")
draws no box in any state, its dotted underline turning solid when pointed
at; textures (the hatching over automation) and pictures (a book's spine, a
swatch, a disc, the stage's drawing) are not boxes.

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
8. A line that continues a formula is indented to show what it belongs to:
   one step (1 em) for each level of the term tree it is under, at most
   three. The `= …` of a relation is one step in; a `* …` inside that right
   side is two; the body under a binder's head is one step in from the head.
   (Added after looking at round 2's build: with every line starting at the
   same place, `* (…)` read as a third side of the equation.)
9. A label stays with its formula: `ih :`, `⊢`, a case's name. The formula
   starts on the label's line and its further lines hang from where the
   formula starts. A label stands alone on a line only when the formula's
   first piece cannot fit beside it.
10. A closing bracket never stands alone on a line; it ends the last line of
    what it closes. There is no empty line inside a formula.
11. A mark that belongs to the end of a sentence (the tick, a count) does
    not go to a new line alone; it takes the last word with it.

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
  that reaches the goal by a fact ("By") is an arrow with a shaft. Drawn in
  the mark's 14 px square, in the teal it has today: a shaft from 2.2 to 8
  on the middle line, 1.8 px, round ends; a filled head with its corners at
  (7.2, 3.3), (12.2, 7), (7.2, 10.7). Chosen from four drawn beside a fold
  triangle in both themes; an open arrowhead read as a second fold.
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

### Seen on round 2's build, before it was accepted

Whole pages at 1440 and 390 px, both themes, Typeset off and on, looked at
on 2026-12-04. The breaking by Lean's tree works; these are what it still
gets wrong, and what else showed.

Formulas:

42. An empty line after a binder's head when the body goes under it
    (`∃ a_1 b_1 c_1 d_1,` in the closed goal of four squares;
    `∀ {a b c d : ℤ} {k : ℕ},` in `natAbs_iff` on the board).
43. A closing bracket alone on the last line (`hmin` on the board of
    `Nat.Prime.sum_four_squares`).
44. No indentation: every line of a broken formula starts at the same
    place. Rule 8.
45. A label alone on a line: `⊢` after a case's name, `ih :` (the cases of
    `reverse_append` at 390 px). Rule 9.
46. With Typeset on, a fact that breaks is not typeset at all
    (`natAbs_iff`) beside facts that are; with 37, the lens has to reach
    broken formulas.
47. The tick alone on a line (the last row of four squares at 390 px).
    Rule 11.

The stage and the margins:

48. On the number line, the ray of a drawn claim runs through its own label
    (Bertrand, `real_main_inequality`, the claim `h`).
49. In the picture of sets, a region's label is broken inside a set-builder
    because the region is narrower than its label (Cantor: `f a / = {a /
    | ¬a ∈ f a}`). A region is as wide as its label needs, up to the
    stage's width; only then does the label break.
50. The counts at the ends of threads are about 7 px tall and sit on the
    lines. Nothing is drawn smaller than the smallest text (11 px): the
    count is readable, or it is given on pointing and not drawn.
51. A case box's fold triangle sits on the box's border with a page-coloured
    patch behind it. A mark has no fill and nothing crosses a border.
52. The phone's breadcrumb ends its first line with the slash.

The author's words:

53. A comment that holds Lean (Bertrand's porting note, with the original
    proof in it) is poured into one paragraph. A comment keeps the author's
    line breaks; a long one folds after four lines.

The welcome page and a file's page (for round 3):

54. The first book's title is cut on its spine ("All Primes (1 mod 4) Equal
    the Sum …"). A spine is at least wide enough for its title on two
    lines.
55. A file's outline says "Not used in this file" on nearly every line. A
    sign that says the same on every line says nothing: only "used in 3" is
    shown.
56. The strip at the edge of a file with two theorems is a plain tall bar.
    It should show what the theorem page's strip shows, the rows inside each
    proof, or not be drawn for so short a file.
57. Punctuation at a line's edge, on a phone: a comma starts a line after a
    name chip (", a proof that every natural number …" in the four squares
    file's documentation); a middle dot ends the line of the file's path. A
    comma or full stop stays with what it follows. A separator (slash,
    middle dot) is not drawn where the line breaks. This widens 52.

### In the other two engines

The first run of the browser tests in Firefox's and Safari's engines
(2026-12-04, on the state before round 2; all 79 pass in Chromium). In
Safari's engine 71 of 79 pass and nothing but the centring of text fails.
In Firefox's 68 pass.

58. Firefox, at 390 px: the welcome page is 668 px wide and scrolls
    sideways. The row of towers, which scrolls inside its own strip
    elsewhere, widens the whole page there.
59. Firefox: copying a typeset formula gives an empty text in the test.
    Whether the copy fails or only the test's way of reading it, to be
    settled by hand.
60. Firefox: names in the mono face sit low in their chip (5.2 px of room
    above the letters, 0.8 below, in a name's chip), and the capitals are
    off the middle by 0.7 to 1.2 px in chips and 0.8 px in controls.
61. Safari's engine: the capitals of a control's label are off the middle
    by 0.8 px, of a name by 0.7 px. Every other rule of the measurement
    holds.

The centring was tuned by hand against one engine's rounding of each face's
measures. For 60 and 61 it has to stop depending on that: where the engine
can trim a line of text to its capitals and its baseline, the padding alone
centres it; today's offsets stay as the fallback. Then measure in all three.

### Round 2, accepted (2026-12-04)

Defects 22 to 35 and 42 to 53 are closed, except 46 (with 37: a typeset
formula breaks by none of the rules). At 1440 px the measurement finds
nothing in the plain faces. The browser suite stands at 78 of 84: the six
that fail are the measurement itself, with the rules this round added, at
390 px (eleven findings) and under Typeset (one at 1440, three at 390).
They are listed here and are round 3's first work.

Seen on the accepted build:

62. The stage's gold label for a long expression is cut with a fade and
    then wraps in ragged pieces (the machine proof, at the step chosen on
    arrival: "(∑ x ∈ Finset.range", then "n,", then "x"). A label on the
    stage is one line. Too long, it keeps its head and its end with an
    ellipsis between, and the whole on pointing.
63. A fact that breaks after its binder's head loses its hang when the
    body nearly fills the line (the prime lemma of four squares, the row
    "Obtain m a b c d": "¬(m_1 < p ∧ …" starts under "hmin" and reads as a
    new fact; the same fact in the case below hangs as it should). Further
    lines always hang from the formula's start. When room is short the
    step shrinks or the body breaks inside; the hang is never dropped.
64. A chain of one sign that Lean nests to the right and prints without
    brackets ("A ∧ B ∧ C") steps down a level at every sign. It is one
    chain and one level. Rule 8 counts levels on the printed form: what is
    printed without brackets at one sign is one level.
65. On a phone "⊢" stands alone on its line although the first line of the
    formula fits beside it (the prime lemma, the row "Choose k").
66. On a phone every level of nesting costs 22 px. A row six levels down
    is 60 to 90 px wide and its formulas are towers one word wide. Under
    600 px a level costs 12 px and the rails carry the depth. (What a
    phone does with a proof twelve levels deep is a design still to make:
    the ancestors as a strip, the subtree moved to the margin.)
67. Under Typeset the highlight of a changed part lies on scattered
    letters (the machine proof, "to show"). One region, as in plain.
68. A move got slower: 36 to 50 ms on the Bertrand proof at the default
    fold, 29 to 36 ms on the machine proof; the first drawing 20 % slower.
    The widths that the hang needs are measured once for a formula at a
    width, never on a move.
69. The author's words with TeX between dollar signs are shown raw
    ("$\sum_{k=0}^{n-1}k^3 = …$" above the machine proof). On the shelf it
    is 3 docstrings of 53, but it is the rule for machine-written proofs,
    where the docstring is the statement in a person's notation: the one
    line a newcomer can read. Decided: it is typeset, in the page's own
    mathematical face, by a typesetter fetched only on a page whose words
    hold a dollar sign; the author's source shows on pointing; TeX that
    does not parse stays as written, in the mono face. Not interpreted
    beyond that: it is the author's text, not Lean's.

The measurement as a gate: it fails on any finding that is not in a list
of known ones kept beside it, and on any known one that is no longer found,
so the list can only shrink. Each line of the list names its defect here.
The reader is finished when the list is empty.

### Round 2 in the other two engines, and on another machine

The run on round 2's build (2026-12-04) also saves pictures of nine pages in
each engine, so they can be looked at. Chromium on GitHub's machine: 76 of
84. Safari's engine: 75. Firefox's: 73.

70. Firefox and Safari's engine: a word and the formula after it come apart.
    In Firefox the prime lemma's row reads "Obtain", a gap, the lemma's
    name, "using this", and the things obtained fall to the line below: the
    sentence is out of order. At 390 px four pages scroll sideways in both
    engines (503, 431, 413 and 586 px wide): a row's text runs off the edge
    of a box that cannot shrink. The cause is a layout feature only one
    engine has, with a fallback that does not hold. A phrase is laid out
    one way in all three engines.
71. Both other engines: a sign alone on a line ("↔" in the board's
    `natAbs_iff`, its right side on the next line).
72. The same engine on another machine gives other findings: type is drawn
    a fraction of a pixel differently, and what fitted by less than a pixel
    no longer fits. There the find and theme controls are 23 px wide on a
    phone, not 24, and a fact on the Fermat page breaks. Nothing may depend
    on a text's width to the pixel: sizes that a kind fixes are set
    outright, and a break computed from measured widths keeps a pixel or
    two of slack.

58, 60 and 61 stand as they were. 58's cause is found: the skyline's
drawing is 720 px wide and Firefox does not clip it to its strip.

## Seen while reading the newer data (2026-12-04)

73. A file's page with one declaration (Wilson's lemma, Fermat's little
    theorem): the map at the edge is one empty block of pale teal from the
    top of the window to the bottom. It shows nothing and looks broken. The
    map draws the shape of a file; under three declarations a file has no
    shape to draw, and the map is not drawn. Where it is drawn it is never
    taller than what it maps.
74. A statement's shape counts an instance argument that is a proposition
    among "instances", which hides a condition of the theorem
    (`reading-test-results.md`, finding 24). In hand.
75. A statement's shape: no space before "with". Bertrand's postulate
    reads "for every n : ℕwith n ≠ 0", the sensitivity theorem
    "q : Q m.succwith q ∈ H". Seen on the accepted round 2 build by looking
    at the statements of the shelf's fifteen main theorems side by side.
76. The author's words show a backslash the author did not write. Vitali's
    docstring reads "\(think of the situation … family of balls\)" and
    "\(possibly non-measurable\)". Mathlib's source has plain brackets;
    Lean hands the docstring back with its brackets escaped as Markdown
    allows. A backslash before a punctuation mark is an escape and is not
    drawn, outside code and mathematics.

## The shelf's fifteen main theorems on a phone, side by side (2026-12-04)

Looked at on the accepted round 2 build and on round 3's build in
progress; all of these are in both. One sheet of four phones at a time
shows what one page at a time does not.

77. **A label sits beside the last line of what it labels.** When a name
    or formula after a label wraps, the label lands at its last line, and
    the sentence reads out of order. Two squares, first row:
    "GaussianInt.sq_add_sq_of_" and under it "By
    nat_prime_of_not_irreducible". Fermat's little theorem: "by" beside
    "eq_one", the second half of the name. Cantor's Obtain row: "∃ a, f a"
    stands above "which proves = {a | ¬a ∈ f a}". Rule: a label sits at the
    first line of what it labels; what does not fit beside its label starts
    on the next line, hung, and never above it.
78. A number is parted from its noun: "Chain ↑(p - 1)! = -1 3", and
    "links" on the next line (Wilson). A count and its noun never part.
79. The arrow of a rewrite used backwards stands alone on a line inside its
    chip, the name on the next (Wilson: "←", then
    `Finset.prod_Ico_id_eq_factorial`). The arrow stays with the first
    piece of the name. (The same family as 65 and 71: a sign alone.)
80. The header is two lines on one page and four on the next (68 to
    125 px): "vlean" alone, then the file's title, then the theorem's
    name, each of the later lines beginning with a stray "/", then the
    controls. The controls stand at the left when all are there and at the
    right when one is missing. On a phone the header is two lines: "vlean /
    the file's title", cut with "…" when long; then the controls, always
    from the left. The theorem's name is not repeated there: it is the
    page's heading just below.
81. On a cold page what is still to show is on screen three times: in the
    strip under the header, in the statement, and in the sheet at the
    bottom. Header, strip and sheet together hold 165 to 220 of 844 px.
    On a phone the strip is not drawn; the sheet at the bottom carries
    what is still to show. (To check first: whether the strip ever says
    something the sheet does not, such as the case's name. Then the sheet
    says it.)
82. The proof's own map is a speck at the top right when the proof has one
    or two rows (√2, the arithmetic series, Fermat, two squares). Like 73:
    the map is drawn only when the proof is longer than the window.
83. Königsberg's first fact takes eight lines: "Fintype.card", "↑{v",
    "| Odd (graph.degree v)}", "= 0", and the same again. The set would
    fit on one line at a phone's smaller indent (66), and more so if the
    lines after the first could run under the Lean word at the right,
    which today keeps its column for the whole row.
84. The conditions of a statement do not share a left edge on a phone
    ("n ≤ p" and, under it, "and Prime p" in Euclid's statement); at
    1440 px they do. The board at 1440 px is as narrow as a phone and has
    the same fault: the two sides of "if and only if" in what is still to
    show start 52 px apart (the IMO problem, at "Take any x y").

Not polish, for the extractor: a theorem's statement is printed without
the file's own notation while its goals are printed with it. The birthday
theorem's statement reads `2 * Fintype.card (Fin 23 ↪ Fin 365) < …`, the
strip above it and the sheet below read `2 * ‖Fin 23 ↪ Fin 365‖ < …`, and
the author wrote the second. The sensitivity theorem the same (`#s`). A
statement is printed in the scope of its own declaration.

## The same fifteen, their first rows at 1440 px (2026-12-04)

On the accepted round 2 build. Fewer than on the phone; the rows hold up.

85. The tick touches the name before it when the name has no chip:
    "By euler_four_squares✓" (four squares, last row). Beside a chip or a
    variable it has its space ("using hp ✓"). The tick always keeps one
    word space from what it follows.
86. **The author's line ends are kept inside a comment**, so a paragraph
    breaks twice: once where the box is full and again where the author's
    editor wrapped. Bertrand: "…on the central binomial", then
    "coefficient." alone. Vitali: "…small enough to", "ensure that", "they
    only see…"; and "…all its sets have", "nonempty", "interior." Rule:
    inside a paragraph the author's line end is a space. A blank line
    starts a paragraph. A line the author began with a list sign or an
    indent keeps its own line.
87. A comma begins a line: "using u_disj" and, under it, ", ht, ut"
    (Vitali, `u_count`). A list of names breaks after a comma, never
    before one. (The family of 65, 71 and 79: a sign alone.)
88. "By GaussianInt.sq_add_sq_of_nat_prime_of_not_irreducible, enough to"
    and "show" alone on the next line (two squares). The words of one
    phrase of the page do not part: "enough to show" goes to the next line
    whole.
89. A step the page has no sentence for is shown as its Lean, run together
    as one wrapped paragraph: Bertrand's `run_tac do for i in […] do let
    i : Term := …` in four lines broken wherever the box ends, where the
    author wrote five lines with their own indents; the vieta jumping
    `apply … (H := fun a b => …)` the same. Lean shown as Lean keeps its
    own lines and indents, as the drawer shows them; a line too long for
    the box wraps hung under its own start.

## The board at a chosen step, on the same fifteen (2026-12-04)

Looked at on the accepted build and on round 3's build in progress, at a
step six tenths of the way down each proof, and at three steps that add
several things at once. Numbers 91 and 93 are about how a step's
difference is drawn, which round 3 is building.

90. When a group's note ("other facts") stands on a line of its own above
    a wide first member, that member's bracket runs up beside the note
    (Sensitivity `H_max`, Vitali `hB`), and on the accepted build so does
    its box (Königsberg `h`; on round 3's build Sensitivity `H_max` at
    "Obtain q"). The note names the group. A member's box and bracket span
    the member's own lines and nothing else; with 91, an outline begins
    under the note's line.
91. **What one step adds is drawn as a pile of boxes.** Sensitivity,
    "Obtain y": `y : V m.succ` in a box as wide as the column; under it
    `y_ne : y ≠ 0` in a small box that touches the first; then, after one
    used fact, `y_mem_H` and `y_mem_g` in two boxes 2 px apart. Four
    outlines, three widths, two of them touching. This is the user's
    "where we draw boxes around things the spacing is not clean".
    Rule: **what one step added, standing in rows next to each other, is
    one outline.** An object and the facts about it that came with it are
    one outline; added facts in adjacent rows are one outline. Inside it
    the rows keep the pitch and the indents they have outside. Two
    outlines are therefore never neighbours: something not added always
    stands between them. An outline spans the column, as today. A fact
    added under an object that was there before is outlined at its own
    indent and keeps 4 px from the row above. Here: one outline around `y`
    and `y_ne`, one around `y_mem_H` and `y_mem_g`.
92. A line is cut by the board's edge: Vitali at `choose`, the fact `h't`
    reads "IsClosed[PseudoMetricSpace.toUniformSpa" and stops. Round 3's
    build breaks this name before ".toTopologicalSpace", and the first
    piece is still wider than its line. A name wider than its line breaks
    before a dot as often as it must; this is the only case in which a
    name breaks. The gate says no text is cut and did not see this one:
    it must look at the board at steps with long facts, not only at the
    cold page.
93. One fact opened into three is drawn as three changed facts. Vitali,
    `choose R hR0 hR1 hRμ using this`: Lean's own account of the step is
    `this` removed and `R`, `hR0`, `hR1`, `hRμ` inserted. The page boxes
    `R` and draws the three facts unboxed with the sign of a change (↻),
    because the data also says each was made from `this`. "Changed" is
    for a fact that keeps its name (`what-a-step-does.md`). A fact made
    from another under a new name is added, and the old one is gone; where
    it came from ("from `this`") belongs in the row's sentence and on the
    fact's card. Here: `R` and the three facts added (one outline, by 91,
    where they are neighbours), `this` in "gone with this step".

(92, later the same day: the long name is a fault of the older data. The
extractor's round 8 prints that fact as `∀ a ∈ t, IsClosed (B a)`; all 152
such forms in the file are gone. The rule and the gate's wider look stay.)

94. With the round 8 data a statement names all its objects in one "for
    every" (Vitali has nine), and the list wraps: its second line starts
    at the page's left edge, under the words "for every". A wrapped list
    of objects hangs under its first object; "name : type" is never split
    by the wrap; the count of instances stays with the last object. Given
    to the second builder, whose first commit (an instance argument that
    is a proposition is drawn as a condition; reviewed and accepted) is
    where the longer list comes from.

## The welcome page, whole (2026-12-04)

On round 3's build in progress, 1440 and 390 px.

95. Six of the fifteen names under the towers are cut with "…" ("The
    Irrationality of the …", "Schroeder-Bernstein Theor…", "IMO 1988 Q6
    and constant…"). The name of a famous proof is not cut on the page
    that presents it. A long name takes two lines at the same slant,
    broken at a space.
96. In the list of marks a sign stands above its words whenever the words
    are longer than the column: the last of the steps ("a choice the goal
    did not force"), three of the five threads, the first of the stage.
    Beside them, shorter entries have the sign at the left of the words.
    One row, two layouts. A sign and its words are one row everywhere: the
    sign in its own narrow column, the words beside it, a second line of
    words hung under the first.
97. "⊢ ⊢ stands before what is left to show": the sign is there twice,
    once as the entry's sign and once as the first word of its sentence.
98. On a phone, in "Three more, to compare", the second line of a
    description starts under the file's name, not under the description's
    first line (77's rule: what is beside a label hangs under itself).

## The fifteen at 768 px (2026-12-04)

On round 3's build in progress. The pages themselves hold at this width:
the statement, the rows, the sheet at the foot. The header does not.

99. **At 768 px the header does not fit** on any page that has the
    Threads lens (ten of the fifteen). The find control is squeezed to its
    glass against the end of the theorem's name, its key hint lying over
    both; the theme switch is cut by the right edge ("Ligh", "Li", or the
    sun alone). The file's title and the theorem's name are cut to a dozen
    letters each ("Cantor's…", "Function.cantor…"). The same thing was
    measured as "200 % zoom" (`every-hand-and-eye.md`, 7) and on the phone
    (80). One rule for all three: **the header takes the widest of three
    forms that fits whole, and nothing in it is ever cut by the edge or
    lies over its neighbour.**
    - Wide: one line. "vlean / the file's title / the theorem's name",
      the find box, the lenses, "?", the theme switch with its word.
    - Middle: one line. "vlean / the file's title"; the theorem's name is
      left out, since it is the page's heading just below; find is its
      glass alone; the theme switch is its sign alone.
    - Narrow: two lines, as 80 decides.
    A title too long for its form is cut with "…" at a word's end and
    never under twenty letters; if that cannot be had, the next narrower
    form is taken. The test that walks the width from 320 to 1440 px
    (`every-hand-and-eye.md`, 7) also fails when two things in the header
    overlap or one is cut by the edge.

## A file's page, whole (2026-12-04)

Looked at on the second builder's pages in progress (the test file with
one of each kind, and a section of the book), at 1440 and 390 px, in the
outline and the full view. The rows of a file have had less of the eye than
the rows of a proof, and it shows.

100. **An example is named three times.** "⊢ EXAMPLE  example, line 22
     ∀ …  line 22". An example has no name. The name's place in a row
     holds a name the author gave; in an example's row the statement
     stands there, the label says what it is, and the line stands once.
     Where an example must be called something (the links to the previous
     and the next, the header of its own page) it is "Example, line 22".
101. **An exercise's chip pushes the name out of its column.** Rows with
     the chip start their name 68 px to the right of the others. In a
     book's file the label itself says it: "EXERCISE" in the exercise's
     colour where the others say "EXAMPLE". No chip; one left edge for
     every row.
102. **"a solution from the book" hangs at the page's left edge**, under
     the sign, on a line of its own. It belongs to the row: it stands at
     the row's right, where a definition's row says how it is used.
103. **The cast is said twice.** The chips under the title ("Defined
     here", with a number each) were designed when a file's page listed
     only results. Now every definition is a row with its sign, and the
     same fifteen things stand twice, with two different numbers ("Size 2"
     above, "used in no proof" below: one counts later declarations, the
     other proofs). On a phone the chips are a third of the first screen.
     The rows are the cast: the chips go. What the chips did moves to the
     rows: pointing at a definition's row lights the later rows that
     mention it, told apart as before (the statement mentions it, or only
     the proof does).
104. **Three forms of one sentence** at a row's right: "used in 2 proofs",
     "used in no proof", "Not used in this file". One family, for every
     kind of row: "used by 2 below", "used by 1 below", "not used in this
     file", counting every later declaration of the file that mentions it,
     whatever its kind. Pointing at it says how the number splits.
     Decided when the pages were joined with round 3 (2026-12-04, late):
     defect 55 holds on the file's page too. A row that nothing later uses
     says nothing; a file's main theorem is such a row, and "not used"
     under it reads as a fault. The absence is said once, on the
     declaration's own page ("Nothing later in this file mentions it").
     The family on a file's page is "used by N below", or silence.
105. **The namespace stands on every row** at 1440 px ("Kinds.sumTo",
     fifteen times) and on none at 390 px. When every declaration of a
     file shares a prefix it is said once, under the title, and rows show
     the short name at every width. A declaration outside it shows its
     whole name.
106. **The map beside a short file is a frame around nothing.** A section
     of the book with nineteen examples: one grey block, and the outline of
     the screen over most of it. A map is drawn when the page is more than
     two screens tall; shorter than that it has nothing to say that the
     page does not.
107. **The full view is larger than the Lean it shows.** Each of nineteen
     examples takes 250 px, its statement 130 px wide in a column of 800,
     and under each a switch "shape / as Lean states it". The switch is
     one, for the page, beside "Outline / Full". A statement of three
     conditions or fewer that fits on one line is one line ("for every
     x y z : ℝ, if x ≤ y and y ≤ z then x ≤ z"); it takes the tall form
     only when it does not fit. A row without a "proof, N steps" link
     (line 31: the proof is one expression) says so: "proof, one
     expression".
108. **A file's path breaks inside ".lean"** on a phone. A path breaks
     after a slash, and inside a name only as 92 decides.
109. **A book's `#check`, `#eval` and `#print` lines are not on the page
     at all.** Fifty-six of them in the eleven sections on the shelf;
     twenty-eight in the section looked at, which opens with the lemmas it
     is about to use. Not polish: a kind of Lean the reader does not draw
     yet. Designed in `not-a-proof.md` ("Questions to Lean"); it needs one
     thing from the data first.
110. **The tower's line has numbers without a noun.** "to say it: 1,032 ·
     to prove it: 14,526 · on 3 axioms"; under a definition "to state its
     type: 25 · to define it: 25". A reader who had never seen the page
     could not say what is counted (`reading-test-results.md`, the
     definition's page). The line names it once: "stands on 1,032 earlier
     definitions and facts to say it · 14,526 to prove it · 3 axioms".

## A dark phone with Typeset on, round 3 in progress beside round 2 (2026-12-04)

Sensitivity and Vitali at 390 px, the accepted build and round 3's build
in progress side by side. Round 3 is better nearly everywhere it differs
(a lemma's name stays with its "By", "by" stands at the head of a wrapped
chip, the spacing inside typeset terms is even). What is left:

111. **A short name is broken in the middle.** "Choose u using ut', u_" /
     "count, u_disj": `u_count` is parted at its underscore although it
     fits whole on the next line. In both builds. A name is one word. It
     is broken, before a dot and then at an underscore (92), only when it
     alone is wider than its line.
112. **A formula in slivers beside its label.** "Claim H_q_pos : 0" /
     "< |(ε q)" / "y|": three pieces in the room the label and the row's
     right side left over, the bars of an absolute value on two lines.
     (Round 2 cut the same formula with a fade.) When what is left of the
     label's line cannot hold the formula, and a line of its own can, the
     formula takes a line of its own, hung one step under the label. It
     breaks inside only when a whole line is not enough, and never
     between a pair of bars, brackets or a root and what they hold while
     that group fits on a line.
113. **The strip and the sheet cut a typeset formula at their edge.**
     "…(#(H ∩ q.adjacent).toI" in the strip, "…q.adjacent" in the sheet at
     the foot, cut mid-letter where round 2 ended with "…". One line that
     may be cut is cut with "…" at a term's end, in both prints of a
     formula.

## A statement in a narrow column (2026-12-04)

Seen in the new column beside a definition (Sensitivity's `e`, the fact
`exists_eigenvalue`, a column 340 px wide).

114. **A bound is parted from its variable.** "there is" / "y : V m.succ
     with y" / "∈ Span (e ″ H) ⊓ (g m).range" / "such that" / "y ≠ 0".
     The bound `y ∈ …` is one formula; `y` is left at the end of a line
     and its relation begins the next. A bound breaks as every formula
     does: after its relation sign, hung, and only when it does not fit
     on a line of its own. "with" begins the line of the bound it
     introduces.

## Round 3, what its sharper measurement found and did not fix (2026-12-04)

Round 3 measured four more pages (two squares, Wilson, Vitali, Sensitivity)
and added four checks. The gate's list of known findings is the place
where a finding waits; each line carries the number of its defect here.
Four kinds were new and get their numbers now.

115. **A unit splits where it could have started a new line.** Vitali at
     1440 px: "∧ ∀ a ∈ u, (B a ∩ ball x (R x)).Nonempty → B a ⊆
     closedBall x K" begins on the line of what stands before it and is
     broken, although it fits whole on a line of its own. The rule of 112,
     one level down: a unit that fits a line, but not what is left of the
     line it would start on, starts a new line, hung by the rule of
     breaking.
116. **A stacked mark is not centred as a column.** On the stage's line
     the sign that stands over the name it comes from ("≤" over "np") has
     7.1 px of room above and 4.9 px below. A sign over a name is one
     column: equal room above the sign and below the name.
117. **A one-line typeset formula sits 0.8 px off centre in its box.**
     "To show" with Typeset on (Cantor's "False", Euclid's "∃ p, n ≤ p ∧
     Prime p"). A typeset line is centred on its mathematical line within
     the same half pixel as text.
118. **A tag of two lines has uneven padding.** The induction hypothesis
     as a tag (`ih : ∑ k ∈ Finset.range n, …`) now wraps, with 2 px above
     and none below. A tag of several lines is judged on its first line's
     capitals with its own padding, equal above and below.

## Round 3, reviewed and its follow-up (2026-12-04, late)

Round 3 is accepted. Seen by eye on Vitali and Sensitivity at 1440 px:
86, 87, 93, 111 and 112 are as their rules ask. Three things came out of
the review.

113, finished. The plain print still cut a formula inside a name ("…(#(H
∩ q.a…"). Both prints now cut at the same place, just before the last
sign that fits, and the cut is measured again when a font arrives (it was
measured before the fonts, which is why the sheet at 390 px cut inside a
letter).

119. **A press lost while a chain opens.** For the 180 ms a chain takes to
     open, its lines sat in a box that hides what overflows it, and such a
     box can still be scrolled by a script. Anything that scrolled a line
     into view during the opening (a test did; focus moving into the chain
     would) scrolled that box, and the lines then slid back under the
     pointer, up to 206 px between a press and its release. Rule: a box
     that only clips, clips (`overflow: clip`); it is never a second
     thing that can scroll. Fixed in the chain. To check wherever else an
     opening is clipped.
120. **A picture of a whole page is not the same every time.** About one
     run in twenty a reference picture of a whole page differs (Euclid
     light, Gauss dark, Gauss light), always in what depends on the
     window's height: the sticky strip, the stage's band, the proof's map.
     Taking a picture of the whole page changes the window's height for
     the moment of the picture. Open. Rule for the fix: a reference
     picture is taken with nothing on the page able to change while it is
     taken; a test that fails one time in twenty is a failing test.

The list of known findings grew by one line, in two themes: Bertrand at
390 px with Typeset on, a crumb in the strip whose powers are now drawn
raised, so the formula is tall and sits low in its box. It is an instance
of 117 and goes with the strip on a phone (81).
