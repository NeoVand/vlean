/-
Learn to read Lean, chapter 1: why Lean.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# Why Lean

A proof is an argument that leaves no room for doubt. In practice some room is always left. A
proof is written by a person and read by other people, and people get tired, forget a case, or
accept a step because it looks like one they have seen before. Most mistakes are found and
mended. Some stay in print for years.

Lean is a way to close that gap. It is a language in which a statement and its proof are
written so exactly that a computer program can check them. The program follows the proof one
step at a time. It accepts a step only if the step follows, by the rules of logic, from what
was proved before. It does not get tired, and it does not accept the word "clearly". When
Lean accepts a proof, two things are left to trust: the small program that does the checking,
and your own reading of what the theorem says.

## Why people care

**Some proofs are too long for any reader.** In 1998 Thomas Hales announced a proof of
Kepler's conjecture, which says that no way of packing equal balls fills space more tightly
than the way oranges are stacked at a market. The proof was hundreds of pages long and
depended on long computer calculations. Twelve referees worked on it for four years and
reported that they were "99% certain" it was right. They could do no more. Hales and a team
then wrote the whole proof out in a form a computer could check. That took eleven years and
was finished in 2014. (They used two older systems of the same kind as Lean.)

**Mathematics is built by many hands.** Mathlib is a library of mathematics written in Lean
by hundreds of people. It holds well over a hundred thousand theorems, from the arithmetic of
whole numbers to results of the last few years. No one has read all of it, and no one has
to. Every line has been checked, so every part of it can be built on.

**Machines now write proofs.** In 2024 a program wrote correct proofs of three of the six
problems of that year's International Mathematical Olympiad. A proof written by a program
can be long, and it can be wrong in ways that are hard to see. These proofs were written in
Lean, so they did not have to be taken on trust. Lean checked them.

## Why Lean is hard to read

A Lean proof is written for the checker, not for a reader. Take one step of Euclid's proof
that there are infinitely many primes. On paper it reads: "p divides n! and p divides n! + 1,
so p divides 1." In Lean the same step is

```lean
(Nat.dvd_add_iff_right h₁).2 (minFac_dvd _)
```

What a reader needs is not in that line: what the fact named `Nat.dvd_add_iff_right` says,
what is known at this point of the proof, and what is still to be proved. The author had all
of it on the screen while writing, because Lean shows it there. None of it is in the text.

This site puts it back. With each piece of Lean stands a reading: what the step does, what
each named fact says, and what has changed. Below is a small theorem shown that way, and under
it a picture of how its proof moves, with a few words above the picture on how to read it. You
are not expected to follow the Lean yet. Look at how each line and its reading go together.
-/

/-- The sum of two even numbers is even. -/
theorem even_add_even (a b : ℕ) (ha : Even a) (hb : Even b) : Even (a + b) := by
  obtain ⟨k, hk⟩ := ha
  obtain ⟨m, hm⟩ := hb
  use k + m
  rw [hk, hm]
  ring

/-!
## What comes next

The chapters are short. Each one has real Lean in it, checked by Lean, with its reading
beside it. Each ends with a few proofs to read on your own.

1. Why Lean. You are here.
2. A first theorem: its name, its statement, its proof.
3. What is known and what is left to prove: how a proof moves.
4. Rewriting and calculating.
5. And, or, there exists, for all.
6. Facts along the way, and proof by contradiction.
7. Induction.
8. Proofs written as one expression.
9. The library, and how to read its names.
10. A real proof, line by line: Euclid's theorem.

You do not need to install anything, and you do not need to have written a program before.
It is enough to like mathematics.
-/

end Learn
