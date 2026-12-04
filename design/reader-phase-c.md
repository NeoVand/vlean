# Reader, phase C: threads and tools

Read `CLAUDE.md` and `design/reader-v0.md` first; their rules still bind.
`design/visual-session.md` (sections 1 and 4) says why these two things come
next. Phase C needs no new data from Lean.

Look and behaviour to aim for: `design/brainstorm/round-4/`
`data-weave-schroeder-bernstein.png`, `data-weave-machine-proof.png` and
`data-weave-four-proofs.png` are plotted from the real data by
`design/tools/weave_svg.py`, which is the reference for the model below.
`03-workbench.jpg` and `04-tools.jpg` are mock-ups: take the arrangement from
them, not the wording.

## Threads

A fact is drawn as a line: from the row that establishes it to the last row
that uses it, with a mark at every use. It answers "where does this come from
and where is it used", and from far away it shows the shape of a proof: its
pivot facts, its dead work, its phases.

### Model (`src/lib/derive/threads.ts`, pure, unit-tested)

- **Fact.** A hypothesis with `isProp` that is not an instance, not an
  implementation detail and not an auxiliary declaration. Objects (types,
  numbers, functions) are not threads: they occur in almost every term.
- **One fact, one thread.** A hypothesis rewritten in place is a new variable
  in Lean. Follow `replaces` (new to old) back to the first variable. The
  thread keeps each variable with the row where it took over, so its label at
  a row is the name and type current there. Remember whether a link was
  `heuristic`.
- **Made at.** The first row whose produced goals hold it while the goals it
  worked on did not. Facts already present at the first row are made "in the
  statement".
- **Used at.** The rows whose step mentions it (`anatomy.usedFVars`, the same
  source the "using" chips have). Count a use at the innermost row only: take
  away from each row whatever its inner rows use. Known limit, to state in a
  comment: a fact used both by a block directly and inside it is counted
  inside only.
- **Named or silent.** A use is named when the fact's name occurs as an
  identifier in the row's own Lean text, outside its inner rows. Otherwise it
  is silent: an instance argument, or automation taking it from the context.
- **Unused.** No use at all. The words on screen are "not in the proof Lean
  built", never "useless".
- Term-mode rows the same way, from their `ctx`.

Tests against the development files. The reference plot gives, for the main
declaration of each: Schröder–Bernstein 28 facts, 4 unused, `hns` made at line
41 and used at lines 44, 50, 51, 55, 63; the machine-written proof 23 facts, 6
unused, among them `h₆`, `h₇`, `h₈`, `h₁₀` made at lines 49 to 53; Bertrand's
`real_main_inequality` 15 facts, none unused; Vitali's
`exists_disjoint_covering_ae` 75 facts, 2 unused. If the model disagrees with
these, find out which is right and say so.

(Since the extractor's second round, 2026-12-04, case-split copies are linked
to their originals: the machine-written proof has 20 facts and 4 unused, all
four at lines 49 to 53, and Vitali has 72 facts. The tests pin these.)

### Drawing

- A gutter left of the rows, in the page's left margin. One lane per thread
  that is alive at some visible row. Lane 0 is nearest the rows. Lanes are
  given first-fit in order of birth, the longer-lived first among threads made
  at the same row. About 7 px per lane; 5 px past 16 lanes.
- A filled dot where the fact is made, joined to its row by a short stem. A
  ring at each named use. A smaller, paler ring at each silent use. Line weight
  grows with the number of uses, 1.25 px to 4 px.
- Colour: the teal that already means "use". An unused fact is a single
  hollow ring in secondary ink (coral means "suppose" and stays that way).
- Folding. A thread that passes a folded block runs straight past it. Uses
  inside a folded block become one ring on the block's row, with a small count
  when there are several. A thread made and finished inside a folded block is
  not drawn.
- Below 900 px wide the gutter shows only the selected or pinned thread.

### Using it

- Every occurrence of a fact is a handle on its thread: its `name : type` line
  in a row, its name after "using", its line on the board, the thread itself.
  Hover lights the thread in gold and fades the others. Click selects the
  fact; this is separate from the selected row and both can be held. A pin
  keeps it. Esc lets go.
- A selected fact shows one line: "made at line 41 · used at 44, 50, 51, 55,
  63", silent uses listed apart. Each number goes to that row, unfolding as
  needed.
- On the board, "n used" becomes "n facts used · m objects mentioned".

### From far away

With the lens on, the strip gains a second column: the same threads at 2 px a
lane on the strip's own vertical scale. It stays one screen tall. Hover names
the fact, click selects it.

## Tools

- **Lens bar** in the header: "Threads" and "Lean" as toggles, state kept
  across pages. `t` toggles threads. Only lenses that work are shown.
- **Find.** `/` or Ctrl/Cmd-K opens a palette over the current declaration:
  facts (name and printed type), steps (their Lean text), library names used.
  Each result says which it is (FACT, STEP, NAME), its line, and for a fact
  how often it is used. Enter goes there: selects, unfolds, scrolls. Substring
  match, case-insensitive, names that start with the query first. Build the
  index once per declaration; it must stay instant at 5,000 rows.
- **Every step has an address.** The selected row is in the URL as
  `#L<line>.<column>`, the start of its range. Opening such a URL selects it,
  unfolds to it and scrolls to it. Two quiet buttons at the foot of the
  board: "Copy link to step" and "Copy Lean" (the exact source text of the
  row), with a brief visible confirmation.
- **What is this name.** Hover or keyboard focus on a library name opens a
  card: the name, and its statement exactly as `constants[name].type` prints
  it. When the richer data is present, also its kind, docstring and module.
  No other words.

## Not in phase C

Typeset formulas, the stage and the bookshelf welcome page. They wait for the
richer data (schema 3).

## Checks

As in phase A: `npm run check`, `npm run lint`, unit tests, static build,
Playwright with the pre-installed Chromium. New e2e: the thread of `hns` in
Schröder–Bernstein lights when its row line is hovered; `/` then "hns" then
Enter selects line 41; a URL with `#L…` opens on that row.

Screenshots at 1440×900 and 390×844 with the threads lens on: Schröder–
Bernstein (with `hns` pinned), the machine-written proof unfolded far enough
to show lines 47 to 57, Vitali at default folding, Euclid; the find palette
open; a name card open.
