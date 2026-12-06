/-
Learn to read Lean, chapter 6: facts along the way, and proof by contradiction.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# Facts along the way, and proof by contradiction

A proof of any length does not go straight to its end. It first shows something smaller, and
then uses it. On paper: "First we show that …". Lean's word for this is `have`.

The second half of this chapter is about "not", and about the way of proving that begins
with "suppose it were not so".

## have: a fact along the way
-/

theorem add_one_lt_add_one (a b c : ℕ) (h₁ : a < b) (h₂ : b < c) : a + 1 < c + 1 := by
  have h : a < c := Nat.lt_trans h₁ h₂
  exact Nat.add_lt_add_right h 1

/-!
The line with `have` has three parts, like a small theorem. Its name is h. Its statement,
after the colon, is a < c. Its proof, after `:=`, is the library's fact `Nat.lt_trans`
given h₁ and h₂.

After that line h is known, with the other facts. What is left to prove has not changed.
The last line uses h: the library's fact `Nat.add_lt_add_right` says that if n < m then
n + k < m + k, and it is given h, and 1 for k.

On paper: "First, a < c. Adding 1 to both sides gives the result."

## A fact with a proof of its own

The proof of a `have` can be longer than one expression. Then it begins with `by`, and its
lines are set further in.
-/

theorem eq_seven (a b : ℕ) (h₁ : a + b = 10) (h₂ : a = 3) : b = 7 := by
  have hb : 3 + b = 10 := by
    rw [← h₂]
    exact h₁
  omega

/-!
For two lines the proof turns aside. The claim is hb, which says 3 + b = 10. While it is
being proved, *it* is what is left to prove, and b = 7 waits.

1. `rw [← h₂]` uses h₂ from right to left: the 3 becomes a. Left to prove is a + b = 10.
2. That is h₁.

Now the claim is proved. It moves from "left to prove" to "known": from here on hb is a
fact like any other. The proof returns to b = 7, and `omega` finishes. The reading names the
facts that `omega` used, as Lean recorded them: h₁ and h₂. They were enough by themselves, so
hb was not needed in the end. That happens, and the reading is how you find out.

The lines set further in are the whole proof of the claim. You may skip them on a first
reading and take the claim on trust. That is how to read a long proof: first the claims in
order, and then, where you want it, the proof of each.

## Not

`¬ p` reads "not p". In Lean "not p" has an exact meaning: if p were true, a contradiction
would follow. So "not p" is an "if … then …" whose conclusion is the statement that is
never true. Lean calls that statement `False`.

That is why a "not" is proved with `intro`, like every "if … then …": suppose p, and reach
a contradiction.
-/

theorem not_five_lt (a : ℕ) (h₁ : a < 3) : ¬ 5 < a := by
  intro h₂
  omega

/-!
After `intro h₂`, the fact h₂ is known, which says 5 < a. Left to prove is `False`, which the
reading calls "a contradiction". To prove
`False` is to show that the known facts cannot all be true together. Here h₁ says a < 3 and
h₂ says 5 < a. `omega` finds that no number does both.

On paper: "Suppose 5 < a. Then 5 < a < 3, which is absurd."

A *known* "not" is used like a known "if … then …": give it a proof of the thing it denies,
and the result is a contradiction.
-/

theorem not_lt_self (a : ℕ) : ¬ a < a := by
  intro h
  exact Nat.lt_irrefl a h

/-!
The library's fact `Nat.lt_irrefl` says that n < n is never true: ¬ n < n. Used for a, it
says ¬ a < a. Given h, which says a < a, it yields the contradiction that was left to
prove.

The sign ≠ is a "not" as well: a ≠ b means ¬ a = b.

## by_contra: suppose it were not so

To prove a statement by contradiction, suppose that it is false, and reach a contradiction.
The instruction is `by_contra`.
-/

theorem le_of_not_lt (a b : ℕ) (h : ¬ b < a) : a ≤ b := by
  by_contra h'
  apply h
  omega

/-!
At the start a ≤ b is left to prove. `by_contra h'` says: suppose it is false. Now h' is
known, which says ¬ a ≤ b, and `False` is left to prove.

The next line uses the known "not", h. It says that b < a leads to a contradiction. A
contradiction is exactly what is wanted, so by h it is enough to prove b < a. That is what
`apply h` leaves. And b < a follows from h', by `omega`.

On paper: "Suppose not. Then b < a, which contradicts h."

## From a contradiction, anything

If two known facts contradict each other, the case they describe cannot happen, and there
is nothing to prove in it. Lean lets the proof say so in one word.
-/

theorem anything (a : ℕ) (h₁ : a = 2) (h₂ : a ≠ 2) : a = 5 := by
  contradiction

/-!
h₁ says a = 2 and h₂ says a ≠ 2. No number satisfies both, so the theorem promises nothing
about any number, and it holds. `contradiction` looks among the known facts for two that
say opposite things, and finishes.

This is not a trick. It is how the impossible cases of a longer proof are closed: one case
of an "or" may contradict what is already known, and then that case is done.

## To read alone

Before you look at the reading of each line, say what is known and what is left to prove
after it.
-/

theorem pos_of_ne_zero (a : ℕ) (h : a ≠ 0) : 0 < a := by
  by_contra h'
  apply h
  omega

theorem add_self_eq (a b : ℕ) (h₁ : a ≤ b) (h₂ : b ≤ a) : a + a = b + b := by
  have h : a = b := Nat.le_antisymm h₁ h₂
  rw [h]

/-!
Three questions to answer before you go on.

1. In `pos_of_ne_zero`, what does h' say, and what is left to prove after `by_contra h'`?
2. In the same proof, what is left to prove after `apply h`? Remember that a ≠ 0 means
   ¬ a = 0.
3. In `add_self_eq`, what is known after the line with `have`, and what is left to prove
   after `rw [h]`?

The answers. First: h' says ¬ 0 < a, and `False` is left to prove. Second: h says that a = 0
leads to a contradiction, so after `apply h` it is a = 0 that is left. It follows from h',
because a natural number that is not above 0 is 0. Third: h is known, which says a = b. The
library's fact `Nat.le_antisymm` gives it: if n ≤ m and m ≤ n, then n = m. After the rewrite
b + b = b + b is left, both sides are the same, and the proof is finished.

The next chapter is about induction.
-/

end Learn
