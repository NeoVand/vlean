# A place to work: our own directions, before the research

Written 2026-12-04, the day the user set stage 2 (`CLAUDE.md`, "Scope right
now"), and before any of the three research reports ordered that day was
read (`research/running-lean-for-users.md`, `hosting-accounts-funding.md`,
`ai-access-and-lean-agents.md`). It exists so that our ideas can be told from
borrowed ones. Nothing here is decided. The user chooses among options.

## What "running Lean for you" is

A function. Source text and a pinned Lean and Mathlib go in; the reader's
data and Lean's messages come out. The same input gives the same output.
Three things follow.

1. **The answer can be kept by its fingerprint.** A file anyone has run
   before costs nothing to show again. The famous proofs are computed once.
   Reading never needs a computer of ours to be awake.
2. **A link to a reading is the fingerprint.** It cannot change under the
   reader. It carries its stamp: which Lean, which Mathlib, which extractor,
   which axioms.
3. **The machine that runs Lean needs to know nothing.** It takes text and
   returns data. It holds no accounts, no keys, no files. Lean can run any
   program while it checks a file, so this machine is treated as hostile
   ground: no network, nothing to write to, hard limits on time and memory.

## The lens is not an editor that answers every keystroke

The usual web Lean keeps one Lean process alive for each person at the page.
That cost grows with people present. A lens can ask less: you change the
text, you ask (or pause), Lean checks it in some seconds, the picture
changes. Cost then grows with runs, and runs can share a few warm workers.
Whether seconds are short enough to learn with is the thing to measure
first. If they are not, the next step is keeping a file's checked prefix for
a few minutes, not a process per person.

## Three places Lean can run

- **Ours.** Free within an allowance, a visible queue when busy. One pinned
  Lean and Mathlib, renewed on a calendar.
- **Yours.** A mathematician's files live in a Lean project with its own
  dependencies and versions. No shared machine can stand in for that
  project. So: a small helper on their own computer, or a step in their
  repository's own automation, that runs the extractor and hands the reader
  its data. It costs us nothing, works with any version, and keeps private
  work private. The reader opened on any public Lean repository by address
  belongs here too.
- **The browser.** Only if Lean with what a lesson needs can really be
  loaded there. Unknown to us; the research should say.

## Keeping files

- Without an account the browser keeps your files. Nothing about you is
  stored by us. This matters twice over for school students.
- Signing in adds what one browser cannot do: the same files on another
  device, a copy that survives, a link to share.
- For people whose Lean already lives on GitHub, their repository is the
  natural place to open from and save to.
- Getting everything out as plain `.lean` files is always one action.

## What costs money, and who it is asked of

Three costs: runs, stored files, model tokens. Reading costs next to
nothing. So: reading and a fair allowance of runs are free and anonymous;
storage and a larger allowance come with sign-in; AI is paid by whoever
brings the model (their key, their account) or by a subscription that
covers what we pay.

## The reader is not yet a lens for unfinished work

Everything drawn so far is a finished proof. A learner's file is mostly not
finished: an open goal, an error, a `sorry`. Stage 2 needs these drawn as
carefully and as honestly as the rest: what is still to show, where Lean
stopped and what it said, what was assumed without proof. This is design
work of ours, whatever the hosting.

## For the agent harness, later

The same function is what an agent needs: change the file, run, read the
states. And the reader is where a person watches that work and checks it:
the claim the agent proved is on the page in the reader's own words, with
its axioms. No direction beyond this yet.

## Questions the research should answer

- Seconds per run on a warm worker, and memory per worker.
- Whether one pinned Mathlib is acceptable to learners (surely) and to
  mathematicians (only with "Yours").
- Whether a page on our address may talk to a helper on the person's own
  computer in today's browsers.
- What isolation those who already run Lean for the public rely on.
- Which "sign in with your AI account" routes are permitted by their
  providers.
- What having school-age users obliges us to do, and whether "no account to
  learn" avoids most of it.
