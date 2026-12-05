/-
Learn to read Lean, chapter 10: a real proof, line by line. Euclid's theorem.
Written for vlean (MIT). Lean checks every line of this file.

The proof of `exists_infinite_primes` below is Mathlib's proof of
`Nat.exists_infinite_primes`, from Mathlib/Data/Nat/Prime/Infinite.lean:
Copyright (c) 2015 Microsoft Corporation, released under the Apache 2.0 license,
authors Leonardo de Moura, Jeremy Avigad, Mario Carneiro. One word is changed:
`Prime` is written `Nat.Prime`, because this file does not stand in `namespace Nat`.
-/
import Mathlib

namespace Learn

/-!
# A real proof, line by line: Euclid's theorem

About 2,300 years ago Euclid proved that the prime numbers never run out. His proof is one
of the oldest that is still taught as he gave it, and many people call it the most
beautiful proof there is.

This last chapter reads that proof as it stands in Lean's library. It is ten lines long.
The file names Leonardo de Moura, Jeremy Avigad and Mario Carneiro as its authors. Nothing
in it has been made easier for you. Everything you need to read it is in the chapters
before this one, except for three small things, and they come first.

## The proof on paper

A prime number is a number from 2 upward that only 1 and the number itself divide: 2, 3, 5,
7, 11 and so on. The theorem says that for every number n there is a prime number p with
n ≤ p. So however far you go, there is a prime at that point or beyond it, and the primes
cannot stop.

The proof. Take any n. Multiply all the numbers from 1 to n together. The product is
written n! and called the factorial of n. Now look at the number n! + 1, and let p be its
smallest divisor other than 1. Then p is prime, because a divisor of p other than 1 and p
would be a still smaller divisor of n! + 1.

It remains to show that n ≤ p. Of any two numbers, one is at most the other. So it is
enough to show that p ≤ n is impossible. Suppose p ≤ n. Then p is one of the numbers from
1 to n, so p divides their product n!. But p divides n! + 1 as well. A number that divides
both n! and n! + 1 divides 1. No prime number divides 1. So p ≤ n is impossible, and
n ≤ p.

## Three new things

The library's file opens the family `Nat`, so that it can write the short names of facts
about natural numbers (chapter 9). This file does the same.
-/

open Nat

example : 4 ! = 24 := rfl

/-!
First, `n !` is the factorial of n. So `4 !` is 1 · 2 · 3 · 4, which is 24. Lean wants a
space before the mark.
-/

example : minFac 15 = 3 := by norm_num

/-!
Second, `minFac k` is the smallest divisor of k other than 1. The name is short for
"minimal factor". The divisors of 15 are 1, 3, 5 and 15, so `minFac 15` is 3.

The number 1 has no divisor other than 1. For it the library lets `minFac 1` be 1. Keep
that in mind. It will matter.
-/

theorem exists_bigger_let (n : ℕ) : ∃ m, n < m :=
  let m := n + 1
  have h : n < m := Nat.lt_add_one n
  ⟨m, h⟩

/-!
Third, the word `let`. It gives a name to a thing, as `have` gives a name to a fact
(chapter 6). Here both stand in a proof that is one expression (chapter 8). The lines with
`let` and `have` come first, and the last line is the expression that uses them.

Read it so: let m be n + 1. First, n < m, by `Nat.lt_add_one`. Call that h. Then m and h
are the two things that a "there exists" asks for, and the pointed brackets give them.

## The proof

Here it is. It is the library's proof of `Nat.exists_infinite_primes`, letter for letter
but for one word. The library writes `Prime p` where this file writes `Nat.Prime p`. Its
file stands inside `namespace Nat`, where the short name is enough.
-/

/-- Euclid's theorem: at or above every number there is a prime number. -/
theorem exists_infinite_primes (n : ℕ) : ∃ p, n ≤ p ∧ Nat.Prime p :=
  let p := minFac (n ! + 1)
  have f1 : n ! + 1 ≠ 1 := ne_of_gt <| succ_lt_succ <| factorial_pos _
  have pp : Nat.Prime p := minFac_prime f1
  have np : n ≤ p :=
    le_of_not_ge fun h =>
      have h₁ : p ∣ n ! := dvd_factorial (minFac_pos _) h
      have h₂ : p ∣ 1 := (Nat.dvd_add_iff_right h₁).2 (minFac_dvd _)
      pp.not_dvd_one h₂
  ⟨p, np, pp⟩

/-!
## First reading: the claims

Chapter 6 said how to read a long proof: first the claims in order, and then the proof of
each. Do that now. On each line read the name and the statement, and stop at the `:=`.

- `let p := minFac (n ! + 1)`. Let p be the smallest divisor of n! + 1 other than 1.
- `have f1 : n ! + 1 ≠ 1`. First, n! + 1 is not 1.
- `have pp : Nat.Prime p`. Next, p is prime.
- `have np : n ≤ p`. Next, n ≤ p.
- `⟨p, np, pp⟩`. The statement asks for three things: a number, a proof that n is at most
  that number, and a proof that the number is prime. The pointed brackets give them.

That is the proof on paper, in the same order, with one claim more. The paper never says
that n! + 1 is not 1, because nobody would doubt it. Lean needs it said. Remember that
`minFac 1` is 1, and 1 is not prime. So "the smallest divisor is prime" holds for every
number except 1, and the proof must show that n! + 1 is not that exception.

## Second reading: why each claim holds

**The claim f1.** Its proof is a chain with `<|`, and such a chain is read from the right
(chapter 8). `factorial_pos _` says that 0 < n!, and Lean fills the blank with n.
`succ_lt_succ` adds 1 on both sides of a <, which gives 1 < n! + 1. `ne_of_gt` says that a
number which is greater than another is not equal to it, which gives n! + 1 ≠ 1.

**The claim pp.** `minFac_prime` says that if k ≠ 1 then `minFac k` is prime. It is given
f1.

**The claim np.** This is the heart of the proof, and it takes five lines.

`le_of_not_ge` says that if a ≤ b is not so, then b ≤ a. Here: if p ≤ n is not so, then
n ≤ p. What comes after it must therefore prove "not p ≤ n". A "not" is proved by
`fun h =>` (chapter 8): suppose p ≤ n, call that h, and reach a contradiction. The three
lines set further in do so.

- `have h₁ : p ∣ n !`. The upright bar reads "divides". `dvd_factorial` says that if 0 < m
  and m ≤ n, then m divides n!. The bracket `(minFac_pos _)` proves the first condition: a
  smallest divisor is above 0. And h is the second.
- `have h₂ : p ∣ 1`. `Nat.dvd_add_iff_right` says that if k divides m, then k divides n
  exactly when k divides m + n. Given h₁ it says: p divides 1 exactly when p divides
  n! + 1. After an "if and only if", the ending `.2` is another way to write `.mpr`, the
  direction from right to left. So what is wanted now is that p divides n! + 1, and
  `minFac_dvd _` says it: the smallest divisor of a number divides that number.
- `pp.not_dvd_one h₂`. The dot looks in the family `Nat.Prime` (chapter 9).
  `Nat.Prime.not_dvd_one` says that a prime number does not divide 1. Given pp it says
  "not p ∣ 1". Given h₂ as well, which says p ∣ 1, it yields the contradiction.

Now read the proof once more from top to bottom. Every line should say something to you.

## What you have done

You have read a proof from Lean's library as its authors wrote it. Look at what it took:
the three parts of a theorem from chapter 2, `have` and "not" from chapter 6, `fun`, the
blank, `<|`, the dot and the pointed brackets from chapter 8, and the names of the library
from chapter 9.

From here the way is open. The welcome page has a shelf of famous proofs, from small to
large, each with its reading beside it. Begin with the short ones. When a proof is hard,
do what you did here: first the claims, then why each one holds.

## To read alone

A theorem is proved so that it can be used. Here the theorem of this chapter is used to
prove a little more: above every number, and not only at or above it, there is a prime.
-/

theorem exists_prime_gt (n : ℕ) : ∃ p, n < p ∧ Nat.Prime p := by
  obtain ⟨p, hnp, hp⟩ := exists_infinite_primes (n + 1)
  exact ⟨p, Nat.lt_of_add_one_le hnp, hp⟩

/-!
Three questions to answer.

1. For which number is the theorem `exists_infinite_primes` used?
2. What do p, hnp and hp stand for after the line with `obtain`?
3. What does `Nat.lt_of_add_one_le hnp` prove? Take the name apart.

The answers. First: for n + 1. Second: p is a number, hnp says n + 1 ≤ p, and hp says that
p is prime. Third: the name reads "<, from an add-one ≤". The fact says that if n + 1 ≤ m
then n < m. Given hnp it proves n < p, which is the middle one of the three things the
statement asks for.

This is the end of the tutorial. The proofs are waiting.
-/

end Learn
