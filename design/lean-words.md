# Which Lean does each part: Lean's own words on every step

2026-12-04. The newcomer's test has three questions. The third is "which Lean
does each part". Every row already carries its Lean at the right edge (`rw`,
`obtain`, `induction`). Until now that tag was a dead end: the name of a
thing the reader does not know.

The extractor now records Lean's documentation for every tactic a file uses
(121 tactics over the gallery and benchmarks, every one with a doc string),
and is to do the same for term syntax (`⟨a, ha⟩`, `fun`, `<|`, `calc`).

## The card

Pointing at a row's Lean tag, or reaching it with the keyboard, opens a card,
the same card a lemma's name opens. Pressing the tag still shows the row's
Lean text: that stays one action away, as the charter asks.

- The tactic as written, and "tactic".
- **Lean's documentation**, verbatim, under those words. First paragraph;
  the rest opens. Code in it is set as code. We do not rewrite, shorten or
  explain it.
- **How this page reads it**: the move mark and our word for it ("Rewrite"),
  so the two vocabularies meet in one place. Ours is marked as ours.
- **In this proof**: how many steps use it. Pressing the count lights them on
  the page and on the strip.

Two voices, kept apart: Lean's text is Lean's, set as a quotation with its
source. Our words are the move names, in the italic they already have.

## Rules

- A syntax kind that is not a tactic (`by`, the bracket of a rule list, a
  sequence) has no card.
- A kind with no documentation says "Lean has no documentation for this".
  It does not get ours instead.
- A variant shows the documentation of the tactic it is a variant of, and
  says so only when the name written differs from that tactic's name (`rwa …
  at h` is written `rwa`: nothing to say).
- "How this page reads it" uses the word the row uses, with the row's mark.
- The card is wholly in view and never over its own row: under the row, or
  above it when there is no room below.
- The keys panel's list of move marks gains, per mark, the tactics of this
  proof that are read as that move. It is the same pairing seen from the
  other side.

## Not here

A glossary page, a tutorial, our own explanations of tactics. The card
answers "what is this word" where the word is met, in Lean's own text.

## After the first build (2026-12-04)

Built for tactics. Over the gallery every tactic met has documentation.
Term rows have no card yet: the documentation for term syntax is on its way
from the extractor.
