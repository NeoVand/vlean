# Brainstorm images

Concept images from an image model, made to widen the range of options. They
are not designs. The wording inside them was written by hand in the prompt;
it was not extracted from Lean.

- `round-1/`: six directions for Euclid's theorem (game, machine, storyboard,
  threads, explorable page, worlds).
- `round-2/`: scale. The whole application, zoomed-out views, hard cases, on
  Bertrand's postulate and Schröder–Bernstein with measured numbers. Read
  with `../scale-session.md`. Each prompt is `_style.txt` followed by the
  numbered file.

- `round-3/`: the parts round 2 left open. `01-welcome`: famous proofs as
  books on a shelf, thicker as they get longer. `02-chapter`: a file read as
  a chapter, with no charts. `03-bridge`: each row tied to the Lean that
  produced it, and a definition explained by its docstring and examples Lean
  checked. `04-docking`: the corrected "use a known fact" movement.
  `05-flat`: a machine-written proof with 84 flat claims, read through which
  claims feed which. Step counts on the shelf other than 49, 146 and 276, and
  everything in `05-flat`, are illustrative.

In `round-2/10-tower.jpg` the row of words at the very top is the image model
echoing the style description. It is not part of the design.

- `round-4/`: making it visual. Read with `../visual-session.md`.
  Mock-ups: `01-stage-sets` (a picture of the objects of Schröder–Bernstein
  assembling step by step), `02-stage-numbers` (the numbers of Bertrand's main
  inequality placed by known order only), `03-workbench` (the whole
  application with threads, stage, board and strip), `04-tools` (six small
  tools). Plotted or rendered from the real data, not by the image model:
  `data-weave-four-proofs.png`, `data-weave-schroeder-bernstein.png`,
  `data-weave-machine-proof.png` (made with `../tools/weave_svg.py`) and
  `data-typeset-formulas.png` (the browser's own mathematical layout).
  In the mock-ups: the counts "11 of 16" and "8 of 10" are illustrative; the
  row sentences in `03-workbench` are hand-written; the address in `04-tools`
  is a placeholder, we do not own that domain; the two sentences under the
  title of `02-stage-numbers` are the image model echoing the prompt.

- `round-5/`: the file from far away. Read with `../file-scale.md`. All four
  are plotted from the gallery data with `../tools/file_weave_svg.py`; none
  is from the image model. `data-file-threads-bertrand`, `-konigsberg`,
  `-sensitivity`: each result of a file as a line to the later declarations
  that use it. `-sensitivity-with-definitions`: the same with definitions
  drawn as lines too, kept because it shows why they should not be. A
  dotted ring is a lemma a later proof names in its text that is not in the
  proof Lean built; it is read from the data, like everything else here.
  `data-skyline.png` (made with `../tools/skyline_svg.py`): what each gallery
  theorem stands on, layer by layer, all at one scale. Two of its titles
  ("Finite fields", "Gaussian integers") are file titles the next data round
  replaces.

- `round-6/`: `mock-induction.png`, a hand-coded mock-up (not from an image
  model, not from the application) of the induction picture in
  `../induction.md`: the cases as places, the slot tinted, the rail on the
  number line. The formulas are the real ones from the data, typed in by
  hand. The case names in part 4 are illustrative.
