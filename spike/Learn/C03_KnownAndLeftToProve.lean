/-
Learn to read Lean, chapter 3: what is known and what is left to prove.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# What is known and what is left to prove

A proof that begins with `by` is a list of instructions. To read an instruction you have to
know what it acts on. At every moment of such a proof Lean keeps two things.

- **What is known.** The numbers and other things the proof is talking about, and the facts
  it has about them. Each has a name.
- **What is left to prove.** One statement. Lean calls it the *goal*.

Each instruction changes one of the two, or both. The proof is finished when nothing is left
to prove.

The text of a proof holds only the instructions. The author watched what was known and what
was left change after every line, on the screen. The reading shows the same to you. Its
sentence for a line says what changed there. “Known here”, at the end of the sentence, opens
the whole of it: everything that is known at that line, and what is left to prove.

Three instructions do most of the moving: `exact`, `intro` and `apply`.

## exact: this is it
-/

theorem le_add_one (a b : ℕ) (h : a ≤ b) : a ≤ b + 1 := by
  exact Nat.le_add_right_of_le h

/-!
When the proof begins, everything in the brackets is known: a and b are natural numbers, and
h says that a ≤ b. Left to prove is the statement after the colon, a ≤ b + 1.

`exact` says: what follows is exactly what is left to prove. What follows here is a fact of
the library, `Nat.le_add_right_of_le`, which says that if n ≤ m then n ≤ m + k. It is given
h. Nothing is left, and the proof is finished.

## intro: take any, and suppose
-/

theorem le_add_one_every : ∀ a b : ℕ, a ≤ b → a ≤ b + 1 := by
  intro a b h
  exact Nat.le_add_right_of_le h

/-!
This is the same theorem, stated in another way. No brackets stand before the colon. The
numbers and the condition are inside the statement. The sign ∀ reads "for every", and the
arrow → reads "if … then …". So the statement is: for every a and b, if a ≤ b then
a ≤ b + 1.

When this proof begins, nothing is known, and all of that is left to prove. `intro a b h`
moves three things across. On paper one would write: "Take any natural numbers a and b, and
suppose that a ≤ b." Lean also wants a name for the assumption, and the author chose h.

After `intro`, a, b and h are known and a ≤ b + 1 is left to prove. That is where the proof
before this one began, and it ends in the same way.

## apply: it is enough to prove
-/

theorem sq_le_sq_of_le (a b : ℕ) (h : a ≤ b) : a ^ 2 ≤ b ^ 2 := by
  apply Nat.pow_le_pow_left
  exact h

/-!
`apply` works backwards from what is left to prove. The library's fact
`Nat.pow_le_pow_left` says: if n ≤ m, then n ^ i ≤ m ^ i. Its conclusion has the shape of
what is left to prove here, with a for n, b for m and 2 for i. So it is enough to prove its
condition, a ≤ b.

After `apply`, a ≤ b is left to prove. It is h.

On paper: "It is enough to show that a ≤ b, because raising both sides to the same power
keeps the order."

## All three together
-/

theorem le_three_steps : ∀ a b c : ℕ, a ≤ b → b ≤ c → a ≤ c + 1 := by
  intro a b c hab hbc
  apply Nat.le_add_right_of_le
  apply Nat.le_trans hab
  exact hbc

/-!
Follow what is left to prove, line by line.

1. At the start, the whole statement.
2. After `intro`: a ≤ c + 1. Known now: a, b and c, hab which says a ≤ b, and hbc which
   says b ≤ c.
3. After the first `apply`: a ≤ c. The fact used says that if n ≤ m then n ≤ m + k.
4. After the second `apply`: b ≤ c. The fact `Nat.le_trans` says that if n ≤ m and m ≤ k
   then n ≤ k. It was given hab as its first condition, so only its second is left.
5. `exact hbc` gives exactly that.

Here is the same proof once more, written as one expression.
-/

theorem le_three_steps' (a b c : ℕ) (hab : a ≤ b) (hbc : b ≤ c) : a ≤ c + 1 :=
  Nat.le_add_right_of_le (Nat.le_trans hab hbc)

/-!
Read it from the inside out. `Nat.le_trans hab hbc` is the fact that a ≤ c. It is handed to
`Nat.le_add_right_of_le`, which turns it into a ≤ c + 1. Many proofs in the library are
written like this. Chapter 8 is about reading them.

## To read alone

Before you look at the reading of each line, say what is known and what is left to prove
after it.
-/

theorem lt_chain (a b c : ℕ) : a < b → b < c → a < c := by
  intro h₁ h₂
  exact Nat.lt_trans h₁ h₂

theorem dvd_mul_of_dvd (a b c : ℕ) (h : a ∣ b) : a ∣ b * c := by
  apply Nat.dvd_mul_right_of_dvd
  exact h

/-!
Two questions to answer before you go on.

1. In `lt_chain`, a, b and c are in brackets before the colon, and the two conditions are
   not. What is known when the proof begins, and what does `intro h₁ h₂` add?
2. In `dvd_mul_of_dvd`, the sign ∣ reads "divides". What is left to prove after `apply`?

The answers. First: at the start a, b and c are known and nothing else. `intro` adds h₁,
which says a < b, and h₂, which says b < c, and a < c is left to prove. Second: a ∣ b is
left, the condition of the library's fact. It is h.
-/

end Learn
