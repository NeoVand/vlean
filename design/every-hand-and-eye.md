# For every hand and eye

Design note, 2026-12-04. `done.md` section 6 asks that the reader can be
used by keyboard, by a finger, by a screen reader, at twice the text size
and without motion. This note holds what a measurement of round 2's build
found, and what is decided for each finding. Nothing here is built yet.

## How it was measured

One helper measured the accepted build of round 2 and changed nothing: six
pages (welcome, a file, Euclid, Bertrand's main inequality, the
machine-written proof, the four squares prime lemma), two themes, 1440 and
390 px, in five states each (cold, a row chosen, a name's card open, the
Lean drawer open, find open).

- An automatic checker (axe) on every page and state: 120 runs.
- The contrast of every piece of text against what is really behind it:
  44,404 pieces.
- Every Tab stop, with a picture of the stop focused and unfocused, and
  every key of the "?" panel.
- The tree a screen reader is given, with Typeset off and on.
- Everything that moves, with and without "reduce motion".
- The page at 200 % zoom and at twice the root text size.
- The size of every control on a phone, and the space between neighbours.

It is a measurement by machine. No screen reader was listened to; that pass
needs a person and is listed at the end.

I checked four findings myself before writing this: 2 and 6 in the code
(the card's own open-and-close logic), 4 by comparing the two pictures (not
one pixel differs), 15 in the picture.

## What already holds

- The language of the page is set, every page has its own title and one
  main heading.
- With "reduce motion" nothing moves: no transition, no animation, no
  smooth scroll. (Without it the same probe counts 46 transitions and 8
  animations, so the probe sees them.)
- Every key in the "?" panel does what it says. The stage, the tower,
  find, folding, the lenses and the board's switch work from the keyboard.
  Nothing traps the keyboard.
- At twice the root text size nothing scrolls sideways.
- The chosen row, what is still to show, and the threads never rely on
  colour alone (a bar, a dashed line, dotted and dashed strokes).

## One rule

**What the pointer can do, a finger and the keyboard can do, and a voice is
told what the eye is shown.** A thing that opens on pointing also opens on
a press. A thing that can be pressed shows where the focus is. A formula
has one name, its Lean text, whether it is typeset or not.

## The findings, most serious first, each with its decision

**1. A row's name leaves out its statement when Typeset is off.** The
handle around a fact has no name, so Euclid's row is read as "by ne_of_gt
from 1 < n ! + 1, 3 lemmas, have" without "f1 : n ! + 1 ≠ 1". Six to
sixteen such handles on every theorem's page. With Typeset on the names are
right.

*Decided:* a formula's name is its Lean text in every lens. A row's name is
its sentence as the page reads: the word, the name, the statement, then
"by" and "from". Checked on every row of every benchmark, both lenses: the
name contains the statement's Lean text.

**2 and 6. A name's card.** A click or a tap does not open it: focus opens
it and the same press shuts it. On a phone it cannot be opened at all. From
the keyboard the card opens, but its link ("proved in this file, line 35")
cannot be used: Tab moves into the link, the card closes 150 ms later and
the focus falls to the top of the page. The card of a Lean word opens on
focus alone, above its row, so Tab jumps upward.

*Decided:* a name is a button with one behaviour for every hand.

- Pointing shows the card, as today.
- A press (click, tap, Enter, Space) opens it and it stays: until Esc, a
  press outside it, or a press on the name again.
- Focus alone opens nothing.
- While it stays, Tab goes into the card (its link, its copy), then on to
  what follows the name. Esc closes it and the focus is back on the name.
- It is a small labelled group, not a tooltip, because it holds a link.

**3. The Lean drawer.** The focus stays on the button that opened it, which
the drawer covers; Tab then walks controls nobody can see. The code cannot
be scrolled by keys. On a phone long lines are cut.

*Decided:* opening the drawer moves the focus to its code. The code scrolls
by the arrow keys, Page Up and Down, Home and End. Closing it (Esc, its
button, the Lean key) returns the focus to where it was. At 1440 px the
drawer stands beside the page and covers no control. Under 600 px it covers
the page, and the page behind is out of reach until it closes; long lines
wrap there, hung under their own first character.

**4. Three controls show no focus.** "by object / in order" on every
theorem's page and "Outline / Full" on a file's page: the group clips its
children for its round corners and clips the ring with them.

*Decided:* one ring, the same everywhere, never clipped (drawn inside where
a group clips). A test presses Tab through every stop of every kind of
page, both themes, and fails when a stop looks the same focused and
unfocused.

**5. A finger.** On a phone 50 to 82 controls per page are smaller than
44 px, 21 to 65 smaller than 24 px: the fold triangle 10×18, fact handles
down to 9×16, header controls 24×24; name chips sit 0 to 6 px apart.

*Decided:*

- A control that stands alone is pressed in 44×44 px on a phone: the
  header's controls, the lenses, close, copy, the board's switch, the
  stage's counts, fold. Fold's area is the whole left margin of its row.
- A name inside a sentence stays the size it is drawn (rows must stay
  dense) and gets a pressed area of at least 24 px each way, with 8 px
  between neighbouring chips, so no two areas touch.
- `done.md` said "every control in a 44 px area". It now says this instead.
  The stricter public standard exempts names inside a sentence in the same
  way; that is a check on the rule, not its reason.

**7. At 200 % zoom a theorem's page scrolls sideways** by 36 to 64 px; the
theme button is cut off, the find button's icon and its "/" overlap.

*Decided:* nothing scrolls sideways at any width from 320 to 1440 px. One
test walks the width in steps of 40 px over four pages and fails on the
first that does. Under 500 px of height only the header stays fixed; the
strip of what is still to show scrolls with the page.

**8. Find and "?"** do not give the focus back on Esc, and Tab walks out of
them into the page behind.

*Decided:* both are real dialogs. The focus goes in, stays in, and on
closing returns to where it came from. The "?" panel's heading is not a
second page header.

**9. The map at the edge** takes the focus but cannot be stepped by keys:
the first arrow key throws the focus into the rows.

*Decided:* the map is a picture for the pointer and leaves the Tab order.
It offers a keyboard reader nothing the rows' own keys do not, provided
every jump it gives by pointer has a key: to check when it is built, and a
key is added for any that has none.

**10. Contrast under 4.5 to 1.** The label on a pale mark of the stage
(2.6 light, 3.7 dark); the drawer's line numbers (3.0 and 3.8); "Basics" on
one book's cloth in the dark theme (4.47).

*Decided:* a label is always in the ink of text; paleness belongs to the
mark's fill, never to its words. Line numbers are text and meet 4.5. The
measurement joins the test suite: no text under 4.5 to 1 in either theme,
except a short named list of signs that say nothing ("/" and "·" between
parts, which are also hidden from a screen reader).

**11. Find's box points at a list that is not there** until there are
results. *Decided:* the list exists, empty, whenever the box does.

**12. The whole board is read out on every move**: 120 to 480 characters
queued per step.

*Decided:* the board is not read out by itself. Moving to a row reads the
row. One short line follows it: what is still to show, when that is under
80 characters, otherwise "the goal changed". The board is one key away and
is read at the reader's pace. "Copied" is said when a copy happens, not the
button's own label. How this sounds is for the pass by ear.

**13. Typeset formulas.** Read as bare text the typeset tree is letter
soup ("x · ( 2 · x ) 2 · x 4 x 3").

*Decided:* as in `done.md`: a formula is heard as its Lean text, in every
lens. Under Typeset the drawn tree is one picture with that name. Whether
a reader whose tools speak mathematics would rather hear the tree is a
question for people who use them, not one to settle by guessing.

**14. A cold page has no row to Tab to.** *Decided:* the proof is one Tab
stop: the chosen row, or the first row when none is chosen.

**The count of Tab stops** (not a finding of the helper's; it follows from
its numbers): 133 on Bertrand's inequality, because every name in every row
is a stop. *Decided:* after the proof's one stop come the parts of the
chosen row only (its names, its facts, its Lean word, its buttons). Parts
of other rows are not stops. The count then depends on a row, not on the
proof.

**15. Some text does not grow** with the reader's text size: chips, Lean
words and small code stay at 12 px, board formulas at 14 px.

*Decided:* no size of type is given in pixels. A test fails on any that is.

**16. Colour alone carries a meaning** in four places.

- A lens that is on differs from one that is off only by its teal.
  *Decided:* an on lens carries a filled dot before its word, an off lens a
  ring.
- A fact not yet used and a used one differ only in lightness. *Decided:*
  the bullet before it: hollow until used, filled after.
- What changed inside a formula is a tint. *Decided:* a dotted underline as
  well.
- The kinds of move in the map are tints. *Decided:* a picture of the map
  in grey must still tell the kinds apart; where two merge, one is hatched.

Also to try, cheaply: the page under a system's forced colours (Windows
high contrast). Every box must be a real border to survive it.

**17. Headings.** The board's headings sit at level three with no level
two above; the file's page jumps from one to three; a heading swallows the
text of the buttons inside it ("Granted 1 by object in order").

*Decided:* a theorem's page: the name at level one; "Statement", "Proof",
"At this step" and "Stage" at level two; the board's parts at level three.
A file's page: sections at two, declarations at three. A control sits
beside a heading, never inside it.

**The smaller ones.**

- 19: the stage's witness mark is a control inside a control: one of the
  two yields. A tower's link is named by the text it shows, first.
- 21: a formula cut with "…" always has its whole Lean text as its name,
  and a press shows it whole.
- 22: "Outline / Full" is one Tab stop; the arrow keys move within it.
- 23: stepping through a formula's parts with ← → says the part.
- 24: the first Tab stop on every page is "Skip to the proof" (on a file:
  "to the outline"), shown when focused.
- 25: a label on a thing with no role, in the phone's strip: given a role.
- 26: four tints sit just above 4.5 to 1 (4.50 to 4.93). Left as they are;
  the test holds them there.

## How it stays true

- The automatic checker runs with the browser tests on the page kinds and
  states above. Its list of known findings starts at today's ten rules and
  can only shrink, as the layout measurement's does.
- The tests named above: a row's name holds its statement; every stop shows
  its focus; nothing scrolls sideways from 320 to 1440 px; no type size in
  pixels; no text under 4.5 to 1; every card opens by click, tap and key,
  and its link can be followed by keyboard.
- The counted actions of `reading-test-results.md` are counted again by
  keyboard alone.

## What a machine cannot say

A pass by ear, by a person, with the screen readers people use (NVDA with
Firefox, VoiceOver on a Mac and on a phone, TalkBack): one page, ten
minutes each. It answers findings 12 and 13 and whether a row's sentence is
pleasant to hear forty times. It cannot be run in this workshop. It goes
into the people's protocol as its own sheet (`reading-test.md`, Sheet C).

## Order

It is one round of its own, together with what counting actions found
(`reading-test-results.md`, findings 15 to 23), because both are about how
the page is operated and touch the same parts. First in it: the card
(2, 6), since on a phone a name's card cannot be opened today.
