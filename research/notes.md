# Research notes

Six deep-research reports, read 2026-12-03. The reports themselves are not in
this repository. These notes record, for each, what it rules out, what it
confirms, and what we had missed. Our own ideas were written down first, in
`design/first-principles.md` and `design/spike-findings.md`.

Everything here is secondhand until checked. Claims that a decision depends on
are listed under "To verify" and are being checked against primary sources.

## 1. Landscape: tools for reading Lean proofs

**Rules out**
- Drawing a whole project's dependency graph. Every tool that tried reports a
  hairball; the ones that work slice to a neighbourhood of one declaration.
- Graphical *editing* as a route to readability. Holbert's successor project
  reports its graphical rule editing was harder than text.
- A state-over-time view on its own. The Actema authors say it helps locally
  and does not convey a proof's high-level structure.

**Confirms**
- No tool is the default way to read Lean. The report names the gap as a
  compressed, multi-resolution reader that starts from any checked theorem,
  which is our goal.
- Lean's elaboration data is sufficient raw material; Paperproof is built on
  the same data our spike extracts.
- Paperproof handles tactic proofs that begin with `by`, not term-mode proofs.
  Our spike reads both.

**Missed**
- Several 2026 projects we did not know: Lean-TUI, Proof Atlas, VisualProof,
  Verso Blueprint, Axiom's Stacks reader, Axiom's AXLE extraction API, and the
  Lean FRO's Workbench.
- The sharpest objection to our approach: a tactic trace is not an
  explanation. One `simp` can hide a real argument and twenty plumbing steps
  can amount to one dull sentence. Nothing in Lean's data marks which steps
  matter. Our answers so far (collapse to exact claims, classify by effect,
  seal automation) address size, not salience. This is the open design
  problem.

**Its recommendation, not adopted:** align Lean with an authored or
AI-inferred prose narrative. That is outside the current scope.

## 2. Extraction and hosting

**Rules out**
- LSP as the bulk extractor (cursor-at-a-time), and existing REPL servers as
  the semantic layer.
- Running Lean in the browser as the default: roughly 490 MB of assets with
  Mathlib.
- Treating Lean's own timeouts as a security boundary. Elaboration runs
  arbitrary code; an OS-level sandbox is required.

**Confirms**
- The approach our spike already took: a small Lean executable walking
  InfoTrees, built per Lean and Mathlib version.
- Our measurements. The report budgets 8 to 12 GB per busy Mathlib worker; we
  measured 6.6 GB for a file importing all of Mathlib.
- Goals stored once and referenced by id, which is the compact shape we had
  already asked for.

**Missed**
- Return partial results when a file does not compile. Lean keeps the tree up
  to the failure.
- Carry both a structured expression and its pretty-printed text.
- The Lean and Mathlib version must be part of every result's identity.
- Cost: about 500 to 600 USD a month for one always-warm 16-core, 64 GB
  server, before storage. A hosted "paste anything" service has a real running
  cost.

## 3. Visual formalisms

**Rules out**
- One notation for everything. No formalism is best at all scales.
- Proof nets, string diagrams and atomic flows as general views: they do not
  handle dependent types, binders or induction natively.
- Proof trees at any size: they grow wide and repeat assumptions.
- Rendering a whole proof as a dataflow graph.

**Confirms**
- Nested boxes for scope (Fitch style) have the best classroom evidence for
  local reasoning.
- Hierarchy is what scales: Lamport-style proofs of thousands of lines are
  reported as readable by their authors.
- Calculation chains have good evidence and suit the leaves of a hierarchy.
- Wiring diagrams work for a single selected step or term, which is where we
  had put the lemma-as-machine.
- One identity for each hypothesis, lemma and subterm across all views.

**Missed**
- A 113-person study found people preferred graphs and performed better with
  blocks. Preference and performance diverge.

## 4. Visual programming and explorable explanations

**Rules out**
- Pan-and-zoom as the main way to manage size. Unfolding in place, with stable
  positions, costs the reader less than navigating a canvas.
- Permanent edges where linked highlighting would do.
- Autoplay, and animation for its own sake.
- A node for every syntax-tree node.

**Confirms**
- Keep the text as the coordinate system and derive every view from it.
- Scrubbing through state with the source as anchor (Python Tutor) is the most
  widely adopted pattern.
- Animate only to show what became what.
- Show unknowns explicitly. Empty space is ambiguous.
- Judge by comprehension tasks, not by appeal.

**Missed**
- A view wins when its structure matches the question being asked. Graphs
  beat text on dependency questions and lose on following a sequence. So
  "one metaphor from top to bottom" is the wrong prize. The better aim is a
  small set of coordinated views that share one identity model.

## 5. How people read proofs

**Rules out**
- Hierarchy on its own as a comprehension aid. In a 300-student experiment,
  structured proofs improved recognising a summary on one of two proofs, gave
  no general gain on justification or transfer, and lowered one application
  score from 91% to 63%. Readers said the proof "jumped around".
- Visual cues and commentary on their own. Students liked e-Proofs; they
  learned no more, and retained less after two weeks.
- Clicks, gaze and time spent as evidence of understanding.

**Confirms**
- Local checking and global grasp are different and must be measured
  separately. A view can help one and hurt the other.
- Readers need to move between a block and the lines that realise it without
  search or memory load.

**Missed**
- Each block should state what it accomplishes *and why that is useful*. The
  second half is derivable for us: where the block's result is used later.
- The best-supported intervention changes what the reader does: brief
  training in explaining each step to oneself (effect size 0.95 in one study).
- Our five-minute test measures only the ability to summarise.

**Its recommendation, not adopted:** prompts that ask the reader to predict or
justify before revealing. That is a new feature, outside the current scope.

## 6. AI-generated proofs, audience, funding

**Confirms**
- The need. Machine-written Lean now runs from thousands of lines per contest
  problem to millions per repository, and named mathematicians (Tao, Buzzard,
  Avigad, Morrison, Massot) separate "checked" from "understood".
- Funders treat reading as infrastructure.

**Missed**
- A project very close to ours has funding. The report says the AI for Math
  Fund's 2026 round funded "A Visual Proof Environment for Understanding
  AI-Generated Mathematics": in-browser Lean, multi-zoom visualisation, and
  an LLM proposing lemma decompositions.
- Readers first ask what exactly is claimed: the precise statement, the
  definitions it rests on, the axioms used, and which dependencies belong to
  the statement rather than the proof.
- Other neighbours: Explorable Proofs, LeanArchitect, Palomar.

**Its recommendation, not adopted:** frame the project as an audit and trust
layer. Showing a statement and its dependencies is already in scope; an axiom
audit would be new.

## What this changes in our design

All within the goal and current scope.

| Our idea | Verdict | Why |
|---|---|---|
| One metaphor at every scale | Dropped | Fit to the question beats uniformity (reports 3, 4). Replace with coordinated views sharing one identity model. |
| The Map (zoomable canvas) | Demoted | Unfold in place before pan-and-zoom (4). Keep the nested-region idea, not the canvas. |
| Nested Claims as backbone | Kept, amended | Must be a linear spine that unfolds in place and never relocates, or it reproduces the "jumped around" failure (5). |
| The Board (scrub through state) | Kept as detail view | Strongest adoption pattern (4); insufficient alone (1). |
| The Score (fact lanes) | Must earn its place | It answers a dependency question, where graphics do help (3, 4), but linked highlighting may answer it more cheaply (4). Test both. |
| Lemma as machine | Kept, local only | Wiring works for one selected step (3). |
| Classify by effect | Kept | No report contradicts it. No listed tool is described as doing it; to verify. |
| Sealed box for automation | Kept, generalised | Show every unknown explicitly: automation, steps that never ran, errors (4). |

New requirements taken on:
- Each folded block shows what it proves and where that result is used.
- Linked highlighting everywhere, keyed on Lean's own identities.
- Partial results for code that does not compile.

## Questions for the user

Raised by the research; not acted on.

1. A funded project overlaps ours. Does that change anything for you, once
   verified?
2. Hosting a paste-anything service costs hundreds of dollars a month. Start
   with a gallery plus a command people run locally, or host from the start?
3. Should the judging test in `CLAUDE.md` be widened to check local
   understanding as well as summary, and to treat liking as no evidence?
4. Three features the research argues for and the scope excludes: an axiom
   and trust view, reader prompts, an AI or authored narrative.

## To verify against primary sources

- The funded Visual Proof Environment: who, what exactly, any code or demo.
- What Proof Atlas, Lean-TUI and Paperproof actually show, and whether any
  takes pasted Lean with no setup.
- Explorable Proofs and its 16-person study.
- Whether Massot and Miller's informal rendering is public.
- AXLE's terms and limits.
- Whether any existing tool classifies steps by their effect on the state.
