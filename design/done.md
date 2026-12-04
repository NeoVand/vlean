# When the reader is finished

Design note, 2026-12-04. The user set stage 1 as: finish the reader, "deeply
polished with every bit beautifully designed and perfected and tested". This
note says what that means as things that can be checked, and where each one
stands today. It is a list to work down, not a promise of order.

"Checked" below means a test that runs with the others and fails when the
thing breaks, unless it says "by eye" or "by a person".

## What is being finished

Three kinds of page: the welcome page (the shelf of famous proofs), a file's
page, a theorem's page. On a theorem's page: the statement in its shape, the
author's words, the rows of the proof, the board, the stage, the strip of
what is still to show, the threads, the map at the edge, the tower, the name
cards, find, the keys, four lenses (Threads, Typeset, Stage, Lean), two
themes.

Every item is checked on the four benchmark kinds of the charter (an elegant
proof, a tactic-heavy one, a machine-written one, a large development), in
both themes, at 390, 768 and 1440 px, with each lens off and on.

## The list

### 1. True

- Everything drawn comes from the data, and the data from Lean. The
  extractor's own checker passes on every file shipped. *Holds; checked.*
- What Lean did not prove is never drawn as proved: a `sorry`, an error, a
  step Lean skipped. *Holds for the exercises of the one book on the shelf.
  The survey in `unfinished-survey.md` lists what the data cannot yet say;
  a file with errors must at least say so at its top. Open.*
- Where the reader falls back to plain text because the data has no tree for
  a formula, it is counted, and the count is known. *Open: counted in polish
  round 2.*
- A statement shows every condition Lean states. *Fails on Wilson's lemma
  and Fermat's little theorem: that `p` is prime is written in Lean as an
  instance argument, and the page counts it as "1 instance"
  (`reading-test-results.md`, finding 24). Decided: such an argument is
  drawn as a condition. Being built, and goes in with the swap to the
  newer data.*

### 2. Readable, by the charter's two tests

- **The newcomer.** After five minutes with one page, can they say what the
  theorem claims, how the proof goes, and which Lean does each part?
- **The mathematician.** Do they reach a step's exact state, where a fact is
  used, and the Lean text faster than in the source?

Three ways to run them, in rising worth:

1. Counted actions. For the mathematician's three tasks, the number of
   presses or clicks from a cold page, on each benchmark. Target: two or
   fewer. *Counted once, on round 2's build (`reading-test-results.md`,
   the second part): met with a mouse nearly everywhere, not for copying a
   whole proof, and by keyboard only for opening the Lean. It found one
   wrong answer (where an induction hypothesis is made and used), which is
   being fixed first, and nine smaller things with decisions. To be counted
   again after they are built.*
2. A stand-in we can run today: a reader that has never seen the proof (a
   fresh model, given only pictures of the page, no Lean) answers the
   newcomer's three questions and says, for each answer, whether the page
   told it. It is a stand-in and is reported as one. *Run once, on two
   pages: `reading-test-results.md`. Thirteen findings. To be run again
   after each round on the same pages. Run a second time on the new page
   of a definition: it worked out `reverse [1, 2, 3]` from the table
   alone, and guessed at four things, each now decided.*
3. People. A written protocol of one page that the user or anyone can run
   with a friend in ten minutes: `reading-test.md`. *Written; not yet run.*

### 3. Beautiful

`polish.md` is the method and the rules. *Round 1 done: the measurement
shows no breach in eight faces. Round 2 done: formulas break by Lean's own
term tree with hanging lines, twenty-five defects closed; at 1440 px the
measurement finds nothing in the plain faces, at 390 px and under Typeset
it finds fifteen things, and the eye found seven more (62 to 68). Round 3
running.* It is finished when the measurement's list of known findings is
empty and a round by eye at both widths, both themes and both lenses finds
nothing, twice running.

A file's page has had less of the eye than a proof's: ten things found on
it in one look (`polish.md`, 100 to 109), among them that a book's
`#check` and `#eval` lines are not on the page at all.

Pictures still to build, already designed: the induction picture
(`induction.md`); what the newer data allows (typeset chain lines, cards on
term rows, the Typeset lens reaching every formula); Lean that is not a
proof (`not-a-proof.md`), which is one declaration in five on the shelf and
is drawn as a proof today; what a step adds, changes and takes away, a
proof of the same file opened in place, and cards for Lean's signs
(`what-a-step-does.md`).

### 4. Large things fit and make sense

- The Bertrand file and the 2,107-line machine proof open and read.
  *Hold.*
- Zooming out shows the pattern. *Fails on the machine proof: 188 claims of
  one shape are 188 rows. Direction written in `large-proof.md` (a run).
  Open.*
- A move is answered within 50 ms on every benchmark with everything
  unfolded. *Fails: 60 to 90 ms at the default fold of the large proof, 190
  to 300 ms unfolded. Rows built only near the eye. Open.*
- A row deep inside a proof keeps room to be read, on a phone too. *Fails
  on the machine proof (eleven levels). Designed in `depth.md`: shared
  ancestors cost no room, going inside a claim, ceremony drawn once. Not
  built.*

### 5. Light and fast

Measured today, compressed for transfer:

| A theorem's page loads | Today | Target |
|---|---|---|
| Program | 137 KB | 150 KB |
| Styles | 36 KB | 40 KB |
| Type faces | 152 to 200 KB (was 630) | 250 KB |
| The proof's data | 13 to 406 KB | 450 KB for a shelf proof |

- The faces were the heaviest thing on every page: the whole mathematical
  face (394 KB) and two faces carried for a handful of signs (140 KB
  each). *Done (2026-12-04): each heavy face is two files, the signs the
  shelf and the app use (247 characters, plus ordinary text) and the rest
  of the face, which the browser fetches only when a page shows a sign
  from it. A theorem's page now fetches 152 to 169 KB of faces; no page of
  the shelf fetches a rest file. Every kept character draws as before,
  byte for byte, and no reference picture changed. A test fails when the
  app or the data gains a sign that is not in the common files
  (`npm run fonts` then rebuilds them). Licences: STIX Two is under the
  SIL Open Font License with no reserved name; DejaVu is under the
  Bitstream Vera licence, which allows changed copies under a name without
  "Bitstream" or "Vera". Both licence texts sit beside the files. The test
  that a rare sign fetches the rest of its face passes in all three
  engines.*
- The page is usable within a second on a laptop and three seconds on a
  slowed phone. *Measured on round 2's build, compressed as a host would
  (2026-12-04). Laptop: 0.3 to 0.8 s on six pages; holds. Slowed phone (a
  processor four times slower, a 1.6 Mbit/s line with 150 ms delay): the
  welcome page 2.8 s; a theorem's page 3.1 to 4.4 s, and nothing is painted
  before that. Fails. Cutting the faces (a theorem's page went from 820 to
  980 KB down to 360 to 520) did not change it: 2.5 to 4.3 s after the
  cut. The faces were never what the reader waits for. A theorem's page is
  not drawn at build time, and it waits for the whole file's data and for
  every model to be built before it paints anything. Open, designed in
  `data-in-parts.md`: the header, the name and the statement are drawn at
  build time and painted at once; the data follows in parts, and only the
  one theorem's.*
- No file above 25 MB, so that any static host takes it. *Holds for the
  shelf (largest 4.9 MB). The large proof's 35 MB must arrive in parts
  before it can be shipped (`data-in-parts.md`).*

### 6. For every hand and eye

Measured once, by machine, on round 2's build (2026-12-04): an automatic
checker in 120 runs, the contrast of every piece of text, every Tab stop,
the tree a screen reader is given, motion, zoom, and the size of every
control on a phone. The findings and a decision for each are in
`every-hand-and-eye.md`. Not built yet; it is one round together with what
counting actions found.

- Everything can be done from the keyboard, the focus is always visible, and
  the order follows the page. *Every key of the "?" panel works and nothing
  traps the keyboard. Fails in five places: three controls show no focus;
  the link in a name's card cannot be followed; the Lean drawer hides the
  focus and its code cannot be scrolled by keys; find and "?" do not give
  the focus back; a page has 55 to 133 Tab stops because every name in
  every row is one.*
- A screen reader hears a tree of steps with their sentences, formulas as
  their Lean text, and a name for every control. *Fails with Typeset off: a
  row's name leaves out its statement. The board is read out whole on every
  move. A pass by ear, by a person, is still to come.*
- Text has a contrast of at least 4.5 to 1 in both themes; colour is never
  the only carrier of a meaning (gold is also dashed, used is also dark).
  *44,404 pieces of text measured: three cases fail (a label on a pale mark
  of the stage, the drawer's line numbers, one book's title in the dark
  theme). Colour alone carries a meaning in four places.*
- Nothing moves for a reader who asked for no motion. *Holds: nothing is
  left moving.*
- At twice the text size nothing is lost or cut. *At twice the root size
  nothing scrolls sideways, but chips, Lean words and small code do not
  grow. At 200 % zoom a theorem's page scrolls sideways by 36 to 64 px.*
- On a phone a control that stands alone can be pressed in a 44 px area; a
  name inside a sentence in at least 24 px, with 8 px between neighbours.
  *Fails: 50 to 82 controls per page are under 44 px, and a tap on a name
  does not open its card at all.*

### 7. When something goes wrong

A designed page or line, not a blank: a file or theorem that does not
exist; a link to a step that is no longer there; data that fails to load,
with a way to try again; a theorem with no steps; a file whose Lean has
errors. *Designed in `when-it-goes-wrong.md` (nine cases, one rule, a
test each). Not built: one bare page serves the first two today.*

### 8. In every browser

The tests run in one browser engine here. The other two (Firefox's and
Safari's) cannot be installed in this workshop. They run on the
repository's own automation at GitHub on every change to the app
(`.github/workflows/tests.yml`), together with the type check, the lint and
the unit tests. Reference pictures are compared only here, where they were
made.

*First run, on the state before polish round 2: Chromium 79 of 79; Safari's
engine 71 of 79, all eight failures being the centring of text in controls
by 0.8 px; Firefox's 68 of 79, with a welcome page that scrolls sideways on
a phone, names in the mono face sitting low in their chips, and a copy test
that reads nothing. Listed as defects 58 to 61 in `polish.md`.*

*Second run, on round 2's build: Chromium on GitHub's machine 76 of 84,
Safari's engine 75, Firefox's 73. Round 2 added a layout that only one
engine has: in the other two a row's sentence comes apart and four pages
scroll sideways on a phone (defects 70 to 72). Each run now saves pictures
of nine pages per engine, which is how these were seen. Open until all
three are green; until then the two new jobs report without failing the
run.*

### 9. The house in order

The README says what this is, how to run it, and how to read a file of your
own. The licence and the credit for every proof and book on the shelf are on
the page. *The README is written (it was two lines), with both steps tried
on a fresh file. Both shelves ship their licence and a notice of their
authors beside the data. Open: a Mathlib file's page does not yet say on
the page whose it is (file, authors, licence, as its header states them);
the book's shelf does.*

*A question for the user, before anything is hosted: the two
machine-written proofs (`spike/Bench/AIGenerated.lean`, on the shelf, and
`spike/Bench/Large.lean`) are DeepSeek-Prover-V2's published solutions.
Looked up on 2026-12-04: their repository has no licence file for its
contents. Its only licence file is for the model; the "MIT" badge on its
front page links to a file in another repository; the front page says
nothing about reuse of the published proofs. They are credited in their
headers and in the README. Whether to keep them, ask their publisher, or
replace them with machine-written proofs under a clear licence is the
user's call.*

## Not in stage 1

Running Lean for a visitor, accounts, keeping files, the lens for unfinished
work, anything with AI. The user chooses the route first (`platform-options.md`).

## Order of work

As of 2026-12-04, evening. Two builders work side by side, each in its own
checkout; their work is merged after review.

1. Polish round 3 (running, first builder; its last measurements).
2. Lean that is not a proof (running, second builder), on the newer data.
   Its first commit, the hidden condition shown, is accepted. Its pages
   were looked at early and passed the reading test; eight fixes and the
   column "In this file" are with the builder.
3. The newer data swapped in under the polished app, with that commit.
   The extractor's next round (what the new pages could not read, and the
   answers to `#check` and `#eval`) is running.
4. First builder: the small defects round 3 left (`polish.md`, 80 to 99
   and 110), then the newer data read instead of worked out, and the
   induction picture.
5. Second builder: the file's page (`polish.md`, 100 to 108), questions to
   Lean as rows, then runs and the function's known points
   (`large-proof.md`; its test file is written).
6. Operating the page: by pointer, finger, keys and voice
   (`every-hand-and-eye.md`, and what counting actions found).
7. Rows built only near the eye; the data in parts, and the statement
   painted before the data.
8. When something goes wrong; depth; the remaining items of sections 8
   and 9; then the reading tests of section 2 again.
9. A last round by eye.
