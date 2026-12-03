# First-principles design directions

Written 2026-12-03, before any research report was read. It records what we
thought on our own, so later we can tell our ideas from borrowed ones. Overlaps
with prior art noted here are from memory and unchecked.

Nothing here is decided. These are directions to prototype and test.

## What a reader needs, by scale

| Scale | The reader's question | What Lean can give us |
|---|---|---|
| Project / file | What does this establish, and what rests on what? | Declarations and which constants each one uses |
| Statement | What exactly is being claimed? | The type: objects, assumptions, conclusion |
| Proof outline | What is the strategy? | The tree of goals and how it branches |
| Step | Why does this step follow? | Goal state before and after each tactic |
| Term | What is this expression, exactly? | Types of subterms, implicit arguments, instances |

One metaphor that holds from the top row to the bottom is the prize.

## Observations

1. **A proof is a tree of goal transformations, and every subtree proves one
   exact goal.** So any part of a proof can be collapsed to a label that is
   exactly true: "this block proves G from context C". Collapsing hides the how
   and never the what. Zoom level is expansion depth.

2. **Two things converge.** What we know grows forward; what we want shrinks
   backward; the proof ends when they meet. Each step moves one front or
   transfers something between them. Tactic text does not show which.

3. **Most steps change very little.** Showing the whole state at every step is
   noise. Show the change: what appeared, what was consumed, which subterm of
   the goal was rewritten.

4. **Classify steps by their effect on the state, not by tactic name.** Lean
   has hundreds of tactics and anyone can add more, but comparing the goals
   before and after yields a small vocabulary of moves (below). This keeps
   working for custom tactics and for odd machine-written proofs.

5. **Objects, facts and structure are different kinds of thing.** Lean lists
   `x : ℝ`, `h : x > 0` and `[TopologicalSpace α]` uniformly. A reader thinks
   of them as a thing, a known fact, and a property of a thing. The distinction
   is computable (is the type a proposition; is it an instance argument).

6. **Facts have lifetimes.** A hypothesis is born at one step and used at
   others. "Where did we use compactness?" is a question mathematicians ask and
   the text cannot answer at a glance. Whether Lean's data answers it cleanly
   needs checking in the extraction spike.

7. **Lemma names are opaque.** `Nat.succ_le_of_lt` means nothing to a
   non-expert, but its statement is available and says everything.

8. **Order matters.** Step 3 uses what step 2 produced. Any layout that
   scrambles reading order (free-form treemaps, force-directed graphs) is out.

9. **Every visual element maps to a source span.** The text is the source of
   truth, so the reader can always get from a picture to the exact code.

## The visual vocabulary, in layers

### Typography: how a statement looks

A statement card with three parts: the objects, the assumptions, the claim.
Instance arguments fold into the object they describe ("α, a topological
space") instead of taking their own line. Formulas use Lean's own
pretty-printed output so they are faithful; proper two-dimensional typesetting
for common notation is a later refinement. Any subterm can be asked for its
type.

Nested quantifiers could be drawn as nested scopes, each marked by who chooses
(∀: any value is handed to us; ∃: we must supply one).

### Moves: how a step looks

Each move gets one small, consistent picture.

| Move | Effect on state | Picture |
|---|---|---|
| Introduce | Goal `∀ x, P x` or `A → B` loses its head; context gains it | An item slides from the wanted side to the known side |
| Apply | Goal replaced by a lemma's premises | The lemma as a machine: its output plugs into the goal, its empty input slots become the new goals |
| Derive | Context gains a fact | The same machine, fed existing facts, emitting a new one |
| Rewrite | A subterm of goal or fact changes form | The subterm highlighted, old form to new form |
| Split goal | One goal becomes several parts (∧, ↔, ∃ witness) | The goal breaks into labelled pieces |
| Split cases | A fact or object breaks into alternatives | Parallel worlds, side by side |
| Induct | Split cases plus an induction hypothesis | Base and step, with the borrowed fact marked |
| Close | No goals remain | The fact and the goal shown as the same formula; or a sealed box for automation |
| Contradict | Goal becomes `False` | The goal flips; a contradiction is now what we seek |
| Chain | `calc`: a = b ≤ c < d | A chain of links, each with its justification |

The lemma-as-machine picture is the one I most want to test. Backward
reasoning with `apply` is where newcomers get lost, and "the unfilled slots
are what is left to prove" may explain it without words.

Automation that does everything in one step (`simp`, `omega`, `aesop`) is
drawn as a sealed box. We show what went in and what came out and do not
pretend to know more.

### Structure: how moves are arranged into a proof

Six candidates. They are not exclusive; some may be projections of the same
data.

**A. The Board.** One state, shown large and typeset, and a timeline to scrub
through. The state morphs between steps. Like replaying a chess game. Shows
the hidden state directly. Hides the whole-proof shape; needs time and
interaction. Overlap: this is a better-looking Lean infoview with a timeline.

**B. Two Fronts.** Known at the top growing down, wanted at the bottom growing
up, closing where they meet. Shows the direction of reasoning. Step order has
to be carried by numbering or animation. Overlap: Paperproof arranges
hypotheses and goals in opposing directions inside nested boxes, as I recall.

**C. The Score.** Each object and fact is a horizontal lane; time runs along
the page; each step is a vertical stroke touching the lanes it reads and
starting the lanes it creates. The goal is its own lane that mutates. Like a
musical score or a commit graph. Shows where every assumption is used and the
whole proof at a glance, compactly. Hides formulas unless lanes are labelled;
case splits fork the whole system. Overlap: none I know of in proof tools.

**D. Nested Claims.** The proof as an outline. Every node states what it
proves; children say how; everything folds. Sentences come from fixed
templates driven by the move type, not from AI. Reads like a carefully
structured paper proof. Scales by folding. Least pictorial. Overlap: Lamport's
structured proofs; Massot and Miller's expandable informal proofs.

**E. The Map.** One zoomable canvas. A file is a territory, a theorem a
region, a sub-proof a nested region labelled by what it proves. Sequence runs
down, alternatives sit side by side, so order survives. Region size shows
where the bulk of a proof is. One metaphor across all scales. Risks: text in
small regions, navigation cost. Overlap: nested boxes as in B.

**F. The Circuit.** The proof term as wiring: lemmas are components with typed
ports, hypotheses are input wires, the conclusion is the output. Exact about
how lemmas plug together. Tangles at scale; rewrites and binders fit poorly.
Best used small, as the picture for a single Apply or Derive move. Overlap:
the Incredible Proof Machine.

### File and library

Declarations in source order down a spine, with arcs to the earlier
declarations each one uses. Linear order is kept and the arcs show what rests
on what. At project scale this becomes the top level of the Map.

### Code that is not a proof

Lean is also a programming language, and "any Lean code" includes it.

- **Structure:** a record card. Data fields and law fields (proofs) are shown
  differently.
- **Inductive type:** a family of constructors, each with its arguments as
  slots.
- **Function by pattern matching:** a table from cases to results.
- **Instance:** a card saying which type gains which structure, attached to
  that type.
- **`do` block:** a sequence with the values flowing between steps.

## Working hypothesis

To be tested, not assumed:

- The backbone is D and E merged: ordered nested claims with zoom, each node a
  move showing its change.
- The Board is the detail pane for the step in focus.
- The Score is a second projection of the same data, answering "where is each
  fact used".
- The lemma-as-machine is the picture for Apply and Derive.

## Questions only a prototype can settle

- How to group a long flat run of steps into phases without AI. First guess:
  consecutive moves of the same type.
- Term-mode proofs have no tactic states. Can steps be recovered from the
  expected types of subterms?
- How far Lean's linear pretty-printed output can go before two-dimensional
  typesetting is needed.
- What the lens should do with machine-written proofs that are one long flat
  call to automation with a list of hints.
- Whether fact lifetimes can be read reliably from Lean's data.
