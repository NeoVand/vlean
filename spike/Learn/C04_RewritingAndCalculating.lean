/-
Learn to read Lean, chapter 4: rewriting and calculating.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# Rewriting and calculating

Much of mathematics is calculation: one side of an equation is turned, piece by piece, into
the other. On paper the pieces are written in a row, and the reader is trusted to see why
each one holds. Lean has three ways of writing a calculation, and this chapter is about
reading them.

- `rw` replaces one thing by another that is equal to it.
- `calc` writes the row of pieces out, with a reason for each.
- A few single words, `ring` and `omega` among them, tell Lean to do a whole calculation by
  itself.

## rw: replace equals by equals
-/

theorem double_of_eq (a b : ℕ) (h : a = b) : a + a = b + b := by
  rw [h]

/-!
`rw` is short for "rewrite". The fact h says that a = b. `rw [h]` looks at what is left to
prove, finds every a, and writes b in its place. What is left is then b + b = b + b.

Both sides are now the same, and Lean sees that without being told. Nothing is left to
prove, and the proof is finished. This is why a proof can end with a `rw` and no closing
line.

On paper: "Since a = b, we may write b for a, and then the two sides agree."

The square brackets can hold several facts. They are used one after another, from left to
right.
-/

theorem add_one_of_eq (a b c : ℕ) (h₁ : a = b + 1) (h₂ : b = c) : a = c + 1 := by
  rw [h₁, h₂]

/-!
Follow what is left to prove.

1. At the start: a = c + 1.
2. After h₁, which says a = b + 1: the a becomes b + 1, so b + 1 = c + 1 is left.
3. After h₂, which says b = c: the b becomes c, so c + 1 = c + 1 is left. Both sides are the
   same, and the proof is finished.

## The arrow: from right to left

A fact that is an equation can be used in either direction. `rw [h]` replaces the left side
of h by its right side. `rw [← h]` goes the other way: it replaces the right side by the
left. Here is one theorem proved both ways, with the same fact of the library.

Lean writes multiplication with a star: `2 * a`. The reading sets it as in a book, 2 · a.
-/

theorem add_self (a : ℕ) : a + a = 2 * a := by
  rw [Nat.two_mul]

theorem add_self' (a : ℕ) : a + a = 2 * a := by
  rw [← Nat.two_mul]

/-!
The library's fact `Nat.two_mul` says that `2 * n = n + n`, for every n.

In the first proof it is used from left to right. Lean finds `2 * a` in what is left to
prove and writes a + a for it. Left is a + a = a + a.

In the second proof it is used from right to left. Lean finds a + a and writes `2 * a` for
it. Left is `2 * a = 2 * a`.

The fact speaks of n and the theorem speaks of a. A fact of the library holds for every
number, so Lean looks for a place where the fact's shape fits, and takes n to be whatever
stands there. You do not have to find the place yourself. The reading shows what is left
after the line.

## rw at: rewriting what is known

So far `rw` changed what is left to prove. With the word `at` it changes a known fact
instead.
-/

theorem le_of_eq_and_le (a b c : ℕ) (h₁ : a = b) (h₂ : a ≤ c) : b ≤ c := by
  rw [h₁] at h₂
  exact h₂

/-!
`rw [h₁] at h₂` writes b for a inside h₂. Before the line, h₂ says a ≤ c. After it, h₂ says
b ≤ c. What is left to prove has not changed: it is still b ≤ c. But now h₂ says exactly
that, and `exact h₂` finishes.

This is chapter 3 again. A proof moves by changing what is known, or by changing what is
left to prove. `rw` can do either, and the word `at` says which.

## calc: a calculation written out

On paper a calculation is a chain: a = b + 1 = 2c + 1. `calc` is the same chain, with one
step on each line and the reason for each step after `:=`.
-/

theorem eq_by_calc (a b c : ℕ) (h₁ : a = b + 1) (h₂ : b = 2 * c) : a = 2 * c + 1 :=
  calc a = b + 1 := h₁
    _ = 2 * c + 1 := by rw [h₂]

/-!
Read it line by line.

- The first step is a = b + 1. Its reason is h₁, which says exactly that.
- The blank `_` stands for the right side of the line above. So the second step is
  `b + 1 = 2 * c + 1`. Its reason is a small proof of its own: rewrite with h₂.

The chain begins with a and ends with `2 * c + 1`, so it proves `a = 2 * c + 1`, and that is
the theorem.

A chain may mix its signs, as it may on paper.
-/

theorem lt_by_calc (a b c : ℕ) (h₁ : a ≤ b) (h₂ : b < c) : a < c + 1 :=
  calc a ≤ b := h₁
    _ < c := h₂
    _ < c + 1 := Nat.lt_add_one c

/-!
The steps are a ≤ b, then b < c, then c < c + 1. A ≤ followed by two < gives < between the
two ends: a < c + 1. Lean works out which sign the whole chain proves. The last reason is
the library's fact `Nat.lt_add_one`, which says that n < n + 1. It is used for c.

Of all the ways to write a proof in Lean, `calc` reads most like a page of mathematics,
because every statement along the way is written out.

## One word for a whole calculation

Some steps in a book are justified by "a short calculation shows". Lean has words for that.
Each of them tells Lean to look for a proof of a certain kind by itself. Lean finds one and
checks it. The text of the proof does not show it.
-/

theorem sq_add (a b : ℕ) : (a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2 := by
  ring

/-!
Lean writes a power with a hat: `a ^ 2` is a². `ring` proves equations that hold by the
rules of adding and multiplying alone: the order of the terms does not matter, brackets may
be multiplied out, and like terms may be collected. It uses none of the known facts.

Four more of these words are common.
-/

example : 2 ^ 10 = 1024 := by norm_num

theorem lt_of_add_two_le (a b : ℕ) (h : a + 2 ≤ b) : a < b := by
  omega

theorem pos_of_le_of_pos (x y : ℝ) (h₁ : x ≤ y) (h₂ : 0 < x) : 0 < y := by
  linarith

example (a : ℕ) : a + 0 = a := by simp

/-!
- `norm_num` calculates with actual numbers. Here it works out `2 ^ 10` and compares.
- `omega` settles statements about whole numbers that are built from +, =, < and ≤. It
  uses the known facts: here, h.
- `linarith` does the like for real numbers and fractions. It adds known inequalities
  together to reach the one that is left to prove. Here h₂ and h₁ together give 0 < y.
- `simp` simplifies. The library marks thousands of its facts as simplifications, such as
  a + 0 = a. `simp` uses them wherever they fit, until nothing changes any more.

How should you read such a word? As you read "by a short calculation" in a book. Ask what
kind of calculation it is, and whether you believe that one exists. You are not asked to
redo it, and neither was the author: that is what the word is for. The difference from a
book is that here the calculation was really done, by Lean, when the file was checked.

## A rewrite, then a calculation
-/

theorem sq_of_eq_add_one (a b : ℕ) (h : a = b + 1) : a ^ 2 = b ^ 2 + 2 * b + 1 := by
  rw [h]
  ring

/-!
`ring` alone could not prove this. It uses no known facts, and the statement does not hold
without h. So the proof first brings h in. After `rw [h]`, what is left is
`(b + 1) ^ 2 = b ^ 2 + 2 * b + 1`. That holds by multiplying out, and `ring` does it.

A rewrite followed by a calculation is a common way for a proof to end. You saw it in
chapter 1: the proof that the sum of two even numbers is even ends with `rw [hk, hm]` and
then `ring`.

## To read alone

For each proof, say what is left to prove after every line, before you look at its reading.
-/

theorem add_three_eq (a b c : ℕ) (h₁ : a + b = c) (h₂ : b = 3) : a + 3 = c := by
  rw [← h₂]
  exact h₁

theorem lt_add_one_chain (x y z : ℕ) (h₁ : x < y) (h₂ : y = z) : x < z + 1 :=
  calc x < y := h₁
    _ = z := h₂
    _ < z + 1 := Nat.lt_add_one z

example (n : ℕ) : n * (n + 1) = n ^ 2 + n := by ring

/-!
Three questions to answer before you go on.

1. In `add_three_eq`, what does the arrow in `rw [← h₂]` do, and what is left to prove after
   that line?
2. In `lt_add_one_chain`, what does the second step say when the blank is filled in? Which
   sign does the whole chain prove?
3. Why is `ring` enough for the last one, with no known facts at all?

The answers. First: h₂ says b = 3, and the arrow uses it from right to left, so the 3
becomes b. Left to prove is a + b = c, which is h₁. Second: the blank is y, so the step says
y = z. The steps are <, = and <, so the chain proves x < z + 1. Third: the equation holds
for every number n, by multiplying out the bracket, and that is the kind of statement
`ring` proves.

The next chapter is about the words of logic: and, or, there exists, for all.
-/

end Learn
