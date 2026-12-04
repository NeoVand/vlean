# When something goes wrong

Design note, 2026-12-04. `done.md` section 7 asks for a designed page or
line wherever the reader cannot show what was asked. Today one bare page
shows a number and a sentence. This note says what each case shows.

## One rule for all of them

Say what happened in the reader's words, say what still works, and give one
way on. Never a number alone, never a blank, never a word that blames. The
page keeps its header, its faces and its two themes; a reader in trouble is
still in the same place.

The sign for "not there" is one the reader already knows: the dashed gold
of what is still to show. What was asked for and not found is drawn as a
claim nobody has proved.

## The cases

**1. An address that leads nowhere** (no such file, no such theorem).

- The title: "There is no page here."
- Under it the address that was asked, in a dashed gold box with `⊢` before
  it, as a claim still to show. It is the one playful thing on the page.
- "Did you mean" with up to five names, when the shelf holds names close to
  the one asked: the same last part (`sum_four_squares` asked without its
  namespace), or one or two letters apart. The names are the shelf's own
  list; nothing is guessed beyond it.
- The find box, with the asked name already in it, and the way to the shelf.

A theorem that is missing from a file that exists says so on the file's own
page, above its outline: "`foo` is not in this file", with the same "did
you mean" from this file first.

**2. A link to a step that is not there** (`#L35.10` on a proof that
changed, or a mistyped link).

The theorem's page opens. One line stands above the rows, pale, with a
close button: "This link pointed at a step on line 35, which this proof no
longer has. The nearest step is chosen." The nearest step by line is chosen
and carries the ordinary mark. Nothing is chosen silently.

**3. The proof's data does not arrive** (the network, or the host).

- While it is on its way, for more than 400 ms: the header and the
  theorem's name (the address holds it), and one line: "Fetching the proof".
  For a large one the line holds its size and a thin rule that fills.
- When it fails: "The proof did not arrive." Then why, when the browser
  knows (it is offline; the host answered that the file is missing; the
  file arrived damaged), a button "Try again", and the way to the shelf.
  When the browser comes back online the page tries once by itself.
- A file that arrives but is of a newer or older make than the reader
  understands says that, and does not draw half a page.

**4. A proof with nothing to step through.**

A theorem proved by one term or by `rfl` has no rows. Instead of an empty
column: the statement, then "Lean accepts this in one piece", the term or
tactic in the code face with its names as chips, and what it stands on (the
tower). No "Fold all" bar, no board, no map.

**5. Lean that has errors, or holes.**

A file's page and each of its theorems' pages carry one line at the top
when the data says Lean reported errors or the proof holds `sorry`: "Lean
reported 2 errors in this file" or "This proof has 1 hole". The line links
to the first. In the rows, a step Lean could not finish carries the open
mark, never the tick, and its goal is drawn dashed gold.

What the data can say here today is listed in `unfinished-survey.md`; this
case shows what the data says and no more. The lens for unfinished work is
stage 2.

**6. Looking for something that is not there.**

Find with no result does not show an empty list: "Nothing called `foo` in
this proof." Then, when true: "In this file: 3. On the shelf: 12.", each a
way on.

**7. Copying fails** (the browser refused the clipboard).

The text to copy appears selected in a small field at the button, with
"Copy it from here". The button never says "Copied" when nothing was.

**8. The browser cannot do what the page needs.**

- Without scripts: the statement, the author's words and the Lean text are
  in the page as built, so a reader, a search engine or a screen reader
  with scripts off gets the theorem and its source. One line says the
  picture needs scripts.
- Settings that cannot be kept (storage refused): the lenses work and are
  forgotten on leaving. Nothing is said.

**9. A formula or a proof beyond what the page draws at once.**

A formula over a size limit (to be measured; a goal of several thousand
characters exists in the large proof) is drawn to its first levels with the
rest behind "… 2,400 more characters". Never a frozen page.

## Tests

One browser test per case: a missing file, a missing theorem with a near
name, a stale step link, the data request refused and then allowed, a
proof of one term, a file with a hole, a find that finds nothing, a refused
clipboard, the page with scripts off. Each in both themes at 390 and
1440 px, with the measurement run on it like any other page.
