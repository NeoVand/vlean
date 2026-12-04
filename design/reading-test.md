# The reading test, for one person and ten minutes

Design note, 2026-12-04. The charter judges a design by two readers. This is
the page to run that judgement with a real person. Anyone can run it: the
user with a friend, a teacher with a student. It needs a laptop or a phone
with the reader open, a timer, and paper.

It is a test of the page, not of the person. Say so before starting.

## Who

Two kinds of reader, tested with different sheets.

- **A newcomer.** Likes mathematics, at the level of the last years of
  school or the first of university. Has not read Lean. May have heard of
  it.
- **A mathematician or Lean user.** Reads proofs for a living or a degree.
  May or may not write Lean.

## Sheet A: the newcomer

Open one theorem's page and hand over the device. Say only: "This is a
proof that a computer has checked. Look around for five minutes. Then I
will ask three things." Do not explain the page. Do not answer questions
about it; write them down instead, with the minute they came.

Use one of these, in this order of preference, taking the first the reader
does not already know the proof of:

1. The sum of an arithmetic series (`gauss-sum`).
2. Cantor's theorem (`cantor`).
3. The four squares theorem (`four-squares`), the last proof on its page.
4. The reversal of a joined list (`reverse_append`, in the book on the
   shelf).

After five minutes, device still in hand, ask:

1. **What does the theorem claim?** In your own words. Then: "Give me an
   example of it with numbers" (or with a small set, a short list).
2. **How does the proof go?** "Tell it to me as you would to a friend, in
   three or four sentences."
3. **Which Lean does each part?** Point at two steps, one early and one
   late. For each: "Show me the Lean that does this step. What does that
   line change?"

Then two more, without a timer:

4. "Was there a moment you were lost? Where?"
5. "Was there anything you liked finding?"

Write down, for each of the three questions: right, partly, or not; and the
reader's words where they differ from the proof. For question 3, the number
of presses it took to reach the Lean.

**It passes** when questions 1 and 2 are right or nearly so, and the Lean
of both steps was reached in two presses or fewer. One reader is one
reading; three readers with the same trouble are a finding.

## Sheet B: the mathematician

Open the page of `Bertrand.real_main_inequality` (or any proof of forty
steps or more that the reader has not studied). Give two minutes to look
around. Then four tasks, each timed from the question to the answer, each
done once in the reader and once in the Lean source in whatever tool the
reader normally uses. Alternate which comes first.

1. **A step's exact state.** Name a step in the middle. "What exactly is
   known, and what is still to show, just after it?"
2. **Where a fact is used.** Name a fact introduced early. "Which later
   steps use it?"
3. **The Lean text.** Name a step. "What is the Lean for it, to the
   character?"
4. **The shape of the argument.** "What are the three or four main moves of
   this proof?" (Reader only, then source only, with a second proof of like
   size for the second run.)

Write down both times for each task, and whether the answer was right.

**It passes** when the reader is faster on tasks 1 to 3 with the same or
better correctness, and task 4's answer from the reader is at least as good
as from the source.

## Sheet C: by ear and by keyboard

For a reader who uses a screen reader every day, with the one they use
(NVDA or JAWS with their browser, VoiceOver on a Mac or a phone, TalkBack).
If none is at hand, a sighted person with the screen off and a screen
reader on finds less, and it is reported as that.

Open the page of Euclid's theorem (`infinitely-many-primes`, its last
proof). Say only what Sheet A says. No mouse. Five minutes, then Sheet A's
three questions. While they work, write down:

1. **A row.** Is a step's sentence heard whole, with its statement? Is it
   pleasant the tenth time, or is something repeated that should be said
   once?
2. **A formula.** Typeset off, then on: is it heard as its Lean text both
   times? Would they rather hear it as mathematics? (`every-hand-and-eye.md`,
   finding 13.)
3. **A move.** After moving to another row, what is heard besides the row?
   Too much, too little? (Finding 12.)
4. **A name.** Open the card of one library name, follow its link, come
   back. Where did the focus land?
5. **The Lean.** Open the Lean of a step, read three lines, close it.
6. **Lost.** Each time they did not know where they were: the minute, and
   what they pressed to find out.

**It passes** when Sheet A's questions 1 and 2 are right or nearly so, the
Lean of a step was reached, and they were lost at most once.

## What comes back

One line per reader: which sheet, which proof, the device, the answers'
marks, the times, the places they were lost, anything they liked. No names.
The lines go in this folder as `reading-test-results.md`, and each trouble
seen three times becomes a defect with a number.

## A stand-in, when no person is at hand

A reader that has never seen the page: a fresh model given only pictures of
the page, or allowed to press and scroll it, with no Lean and no source,
answers Sheet A. A second one answers from the Lean text alone. Both sets
of answers are marked against the proof. This finds what the page fails to
say at all. It does not find what a person would feel, and it is never
reported as a person's result.
