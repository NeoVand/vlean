# Data in parts

Design note, 2026-12-04. Two items of `done.md` have one cause: a theorem's
page is not usable within three seconds on a slowed phone, and the large
proof's data (35 MB) is above what a static host takes in one file. The
page fetches a whole file's data in one piece and paints nothing until all
of it has arrived and every model is built.

## What was measured

- On a slowed phone a theorem's page paints its first thing after 2.5 to
  4.3 s, the same moment it becomes usable. Cutting the type faces from 630
  to 160 KB did not move it. The page is not drawn at build time
  (`ssr = false` on the theorem route), and its loader waits for the whole
  file.
- What a file's data holds, by weight (Bertrand, 2.9 MB before
  compression): the anatomies of steps 46 %, the steps 23 %, the goals
  11 %, the constants' documentation 8 %, the rest 12 %. Four squares and
  the machine proof divide the same way. Inside the anatomies, the trees
  of arguments are 85 % of the weight (1,145 of 1,350 KB); what the page
  reads from every anatomy at once (the head, its statement, the facts it
  uses, which the threads need) is the other 15 %. The reader reads
  anatomies in ten places today; which of them need the trees before a
  row is unfolded has to be found out first.
- A file with eight theorems sends all eight to show one.

## The design

**1. What needs no data is drawn at build time.** The header, the
theorem's name, the statement in its shape, the author's words, the counts
and the tower's numbers are in the page as built. They paint with the first
bytes, before any script runs. The rows' place says "fetching the proof"
(`when-it-goes-wrong.md`, case 3) until they arrive.

**2. A file's data is cut into parts when the site is built.**

| Part | Holds | Fetched |
|---|---|---|
| The file's index | its declarations with statements, kinds, lines, counts | by the file's page, and by a theorem's page for the way to its neighbours |
| One per declaration | its steps, goals, hypotheses, diffs, relations, and of each anatomy everything but its tree of arguments | by that theorem's page, at once |
| Its trees of arguments | the inside of lemma applications | when a row that draws one is unfolded or comes near the screen |
| The constants | names, kinds, documentation | at the first card, and when idle |
| The Lean text | the source file | when idle, right after the rows are drawn, so the Lean button never waits |

**3. A very large declaration is cut again**, at its outermost claims: the
outline first (the rows at the default fold), the inside of a claim when it
is unfolded or comes near the screen. This is the same cut as rows built
only near the eye (`large-proof.md`), made in the data as well.

**4. One source of truth.** The extractor still writes one file per Lean
file, and that file is what is kept in the repository. The parts are made
by the reader's build, never by hand and never kept. A test puts the parts
of every file back together and compares them with the whole.

## What must hold after

- Slowed phone: the statement painted within 1.5 s, the page usable within
  3 s, on every proof of the shelf.
- No part above 1 MB compressed on the shelf, and none above 25 MB before
  compression anywhere, the large proof included.
- A theorem's page of a file with many theorems fetches that theorem's part
  and no other.
- With scripts off, the statement, the author's words and a link to the
  Lean text are on the page (`when-it-goes-wrong.md`, case 8).
- Nothing drawn changes: the reference pictures pass as they are.
