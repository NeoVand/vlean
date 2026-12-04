# Reader v0: build spec

The first coded prototype. It reads the extractor's JSON and renders real
proofs. Read `CLAUDE.md` first; its principles bind every choice here. The
mock-ups in `design/brainstorm/round-2/` show the intended feel (`01-page`,
`02-player`, `07-cast`, `08-phone`, `06-kinetics`); `design/scale-session.md`
says what was kept from them and why. Where a mock-up and this spec disagree,
this spec wins. Where this spec is silent, use judgement and say what you
chose.

## Who it is for

Two readers. The newcomer who loves mathematics, tried to read Lean and felt
defeated: for them every row pairs a plain statement of what happened with the
Lean that did it, so reading teaches Lean. The mathematician who wants to read
a proof comfortably: for them the exact state, the exact Lean text and where a
fact is used are always one action away.

## Three rules that outrank everything below

1. **Faithful.** Every word on screen is one of: Lean's own printed text
   (expressions, names, the source); a phrase from one fixed phrasebook keyed
   on the kind and measured effect of a step; a count computed from the data.
   Never compose mathematical prose. Never guess. When a step is not
   understood, show its Lean text and its measured effect.
2. **Compress.** At its default folding a proof must take fewer rows than its
   source has lines. A one-line proof renders as one row.
3. **Scale.** Nothing may assume a small proof. 5 steps and 5,000 steps both
   have to work: folded blocks do not render their children, long lists are
   capped with "show n more", and the strip stays one screen tall.

## Data

Schema `vlean-spike/2`, described in `spike/README.md`. Development files are
in `app/static/data/`: `Euclid` (term-mode proof plus a 4-step tactic proof),
`TacticHeavy` (Schröder–Bernstein, 49 steps, a state with 27 hypotheses),
`AIGenerated` (66 steps, long flat run of `have`s, targets up to 251
characters), `Bertrand` (8 declarations, 146 steps), `Vitali` (276 steps, a
state with 68 hypotheses, 4 MB). A richer schema (`vlean-spike/3`: spans that
identify variables and constants, docstrings, statement skeletons, comments)
is being built separately and is additive; write the loader so new optional
fields can be taken up later.

## The derived model (`src/lib/derive/`, pure TypeScript, unit-tested)

**Rows.** A row is a step the author wrote. In tactic proofs the rows are the
nodes with `isSeqItem`; a row's parent is its nearest `isSeqItem` ancestor
through `parentTacticId`. Other nodes are plumbing and are never shown as
rows. In term-mode proofs the rows come from `termSteps` (`fun` binders,
`have`, `let`, `show`, `suffices`, anonymous constructors, `calc`, `match`,
and the application at the head), each read through its `expectedType`,
`ctx` and `anatomy`; a `by` inside a term continues with tactic rows.

**Effect.** For each row compute from the data, not from the tactic's name:
goals closed; goals produced; for each produced goal, the hypotheses added,
removed or replaced (`replaces`) relative to the goal worked on, and whether
the target changed (use the row's `diff`); locals the step used
(`anatomy.usedFVars`); library facts it used (`anatomy.constants`, head
first).

**Move.** One of a small set, chosen from the effect and refined by the syntax
kind: take (a new object), suppose (a new assumption moved out of the claim),
choose (we supply a witness), claim (an intermediate statement with its own
proof), known (an intermediate statement justified in one term), define
(`let`, `set`), use (a library fact or hypothesis turns the claim into its
premises, or closes it), rewrite (the claim or a hypothesis changes in place),
split (several goals: cases, both halves of an "and", induction arms), machine
(automation: `simp`, `norm_num`, `omega`, `linarith`, `nlinarith`, `ring`,
`decide`, `grind`, `aesop`, `positivity`, `gcongr` and the like), restate
(`show`, `change`), contradiction (the claim is `False` and it is closed), and
unknown. Bullets, `case`, `next`, `·` are not moves: they are the headers of
the blocks they open.

**Blocks and weights.** A row with child rows is a block. Its label is the
exact thing it proves: the stated type of a `have` or `suffices`; for a
branch, its case tag if any and its target. Its weight is the number of rows
inside it, recursively.

**Choices.** Flag rows where the author supplied something the goal did not
determine: `witness` (a term for an ∃ or a structure field), `definition`,
`splitOn` (a case split on a proposition or term the author picked, not on a
hypothesis already there), `induction`, `reduction` (`suffices`), `claim`
(`have`/`obtain` with a stated type). The UI marks the first five with a gold
diamond; `claim` gets its own mark. This rule is a hypothesis under test:
print, for each development file, the flagged rows.

**Sameness.** Sibling branches whose rows have the same sequence of move,
syntax kind and head library fact form a group. Do not merge rows whose Lean
text differs without showing what differs.

## Screens

**Welcome (`/`).** Title, one sentence, and a list of the development proofs
as cards ordered by size: name, statement as Lean prints it, step count. A
quiet drop zone that says dropping your own Lean is not available yet and
shows the local command instead.

**File (`/read/[file]`).** The declarations in source order, like a chapter:
kind, name, statement, and "proof, n steps". No thumbnails made of bars. Opens
a declaration.

**Reader (`/read/[file]/[decl]`).** Three coordinated parts sharing one
selection.

- *Page* (centre, a comfortable reading column). The statement at the top, in
  the large serif, exactly as Lean prints it, with the step count. Then the
  spine: rows hanging off a thin vertical rule, indented by nesting. A row
  shows: a small mark for its move; the phrase for the move with the formula
  it concerns; if the step added facts, those as compact `name : type`
  lines; if it changed the claim, the claim after, with Lean's own diff spans
  tinted; the facts it used as small chips; and at the right a quiet
  monospace tag with the Lean keyword (`intro`, `obtain`, `rw`). Clicking the
  tag opens that step's exact Lean text under the row. A block shows a fold
  triangle and its weight; folded, it is one row stating what it proves.
  Automation rows are hatched and say what went in (hint terms) and what came
  out (closed, or the new claim). Initial folding: open blocks until about 24
  rows are visible, outermost first. Controls: fold all, unfold one more
  level, unfold all.
- *Still to show* (sticky bar above the page): the chain of claims enclosing
  the current row, from the theorem down. Each is clickable.
- *Board* (right on wide screens, a bottom sheet on narrow ones): where things
  stand after the selected row. Left "Granted": objects first, then facts.
  What the selected step used is at full contrast; what it added is outlined;
  everything else is pale. Instance arguments are folded into "n instances".
  Long lists are capped. Right "To show": the remaining claim, changed parts
  tinted, or a check if this goal is closed, with the other open goals listed
  under it. Between them the move, in the same words as the row. Do not group
  facts under objects yet: that needs the identified spans of schema 3, and
  matching names in printed text would be guessing.
- *Strip* (a narrow column at the far right of the page): the whole proof as
  a miniature of the page itself. One thin block per row, indented by nesting
  and tinted like its row, diamonds for choices, a window showing what is on
  screen. Hover names the block; click goes there, unfolding as needed. It
  must read as "the page from far away", not as a chart.
- *Lean* (a button in the header): opens the full source in a drawer with the
  selected row's range highlighted and scrolled into view. Closed by default.

**Keys.** Up/down or j/k move the selection among visible rows; right/left
unfold/fold; Enter toggles; `l` toggles the Lean drawer; `?` lists the keys.

## Phrasebook

One table in one file. Entries are short and literal, with slots filled only
by Lean's printed text. Examples: take → "Take any {name} : {type}"; suppose →
"Suppose {name} : {type}"; choose → "Choose {term}"; claim → "Claim {name} :
{type}"; known → "{name} : {type}"; define → "Let {name} := {value}"; use,
with premises left → "By {fact}, enough to show"; use, closing → "By {fact}";
rewrite → "Rewrite with {facts}"; split → "{n} cases" or "Two things to
show"; machine → "{tactic}"; contradiction → "Contradiction"; unknown → the
Lean text. Do not render predicates in English (`Nat.Prime p` stays as it is).

## Look

Warm paper, deep ink, few colours with fixed meanings. Starting tokens, to be
tuned by eye: paper `#FBF8F1`, surface `#FFFDF8`, hairline `#E6DFD0`, ink
`#14312F`, secondary ink `#5E6B68`; choice gold `#D99A1E` on `#FBEBC4`;
suppose and contradiction coral `#D9634C` on `#FBE3DC`; rewrite violet
`#6F5FC2` on `#E9E5FA`; closed green `#2F8F62` on `#DDF1E5`; split amber
`#D9822B`; use teal `#1F6F6B` on `#DCEEEB`; machine grey `#8A8F8C` with a
diagonal hatch. Text contrast at least WCAG AA.

Type, self-hosted (no requests to other hosts at run time): a serif with real
italics and wide mathematical coverage for statements and formulas (STIX Two
Text with STIX Two Math behind it is the first candidate); a quiet sans for
labels; a monospace with full Lean Unicode coverage for source (JuliaMono is
the first candidate). Check that `ℕ ≤ ∑ ∏ ∣ ᶜ ⁻¹ ₁ √ ↑ ⟨⟩ ‖‖ ∘ ⊢ ↔ ¬` all
render from the chosen fonts and not from a fallback of a different size.
Formulas are Lean's printed text, never converted to another notation. Keep
Lean's line breaks in long expressions.

Plain CSS with custom properties, scoped in components. No CSS framework.

**Motion.** Only to show what became what: a block unfolding in place; a new
fact arriving on the board; a claim changing with its changed part tinted; a
goal closing. 150–250 ms. None at all under `prefers-reduced-motion`.

Text is selectable everywhere. Every control is reachable by keyboard and has
a visible focus ring. The reader works at 390 px wide.

## Engineering

- Svelte 5 in runes mode, SvelteKit, TypeScript strict, static adapter. Read
  `app/.claude/skills/svelte-code-writer/SKILL.md` and
  `app/.claude/skills/svelte-core-bestpractices/SKILL.md` before writing
  Svelte, look things up with `npx @sveltejs/mcp get-documentation`, and run
  `npx @sveltejs/mcp svelte-autofixer` on every `.svelte` file until it is
  clean. The installed versions are newer than most training data.
- `npm run check`, `npm run lint` and the unit tests pass. The static build
  succeeds (the fresh scaffold fails with "Encountered dynamic routes" until
  prerendering or a fallback page is configured).
- Unit tests on the derived model against the real files: every sequence item
  becomes exactly one row; weights add up; a snapshot of Euclid's rows.
- Playwright: use the pre-installed Chromium at `/opt/pw-browsers/chromium`
  when it exists (never run `playwright install`; remove it from the
  `test:e2e` script). One smoke test per development file: loads, no console
  errors, a block unfolds.

## What Euclid must read as

The term-mode proof in `Euclid.json` should come out close to this, each line
carrying its Lean tag:

```
Take any n : ℕ
Let p := minFac (n ! + 1)                         ◆
f1 : n ! + 1 ≠ 1          by ne_of_gt …
pp : Prime p              by minFac_prime, using f1
Claim np : n ≤ p          by le_of_not_ge          ▾ 4
    Suppose h : p ≤ n
    h₁ : p ∣ n !          by dvd_factorial, using h
    h₂ : p ∣ 1            using h₁
    Contradiction         by Prime.not_dvd_one, using pp, h₂
Choose p                  with np, pp               ◆
```

## Order of work

Phase A: the derived model with its tests, the welcome and file screens, the
page with folding, the Lean tags and drawer, the sticky bar. Stop and report.
Phase B, after review: the board, the strip, motion, keys, the narrow layout.

## Not in v0

Dropping in your own Lean; "try it" with values; what a theorem stands on;
statements in words; facts grouped under objects; any AI.

## Light and dark (2026-12-04)

The dark theme is designed, not inverted: a green-black paper in the ink's
family, a warm off-white text, the same gold. Every drawn colour is a token.
Two bars, by use, in both themes:

- Text: 4.5 to 1 against its ground, small labels included. Text in a colour
  uses that colour's ink variant.
- Marks that carry meaning (thread marks, move marks, the choice diamond,
  stage outlines, threads at rest): 3 to 1. Where a fill cannot reach it and
  stay itself (gold and amber on light paper), the fill stays and the mark
  gets a 1 px edge in the ink variant.
- Textures and area fills are neither. Hatching stays quiet under the text it
  lies behind. The tower's "other" stays quieter than a named area.

A test reads the tokens and checks each declared pair, so a token cannot
drift below its bar unnoticed.
