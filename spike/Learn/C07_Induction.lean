/-
Learn to read Lean, chapter 7: induction.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# Induction

The natural numbers are 0, 1, 2 and so on without end. To prove something for all of them
at once, mathematics has one method above all others. Prove it for 0. Then prove that
whenever it holds for a number k, it also holds for k + 1. From 0 it then reaches 1, from 1
it reaches 2, and so it reaches every number. This is induction.

In Lean the method is one instruction, `induction`, and it leaves the two things to prove.

## A first induction
-/

theorem lt_two_pow (n : ℕ) : n < 2 ^ n := by
  induction n with
  | zero => norm_num
  | succ k ih =>
    rw [Nat.pow_add_one]
    omega

/-!
The theorem says that every number is smaller than 2 raised to that number: 0 < 1, 1 < 2,
2 < 4, 3 < 8.

`induction n with` splits the proof into two cases. Each begins with an upright bar and a
name, and its proof comes after the arrow `=>`.

- `zero` is the case n = 0. Left to prove is `0 < 2 ^ 0`. `norm_num` works out that
  `2 ^ 0` is 1 and finishes.
- `succ k ih` is the step from k to k + 1. The word is short for "successor", the next
  number. Two things are known in this case. One is the number k. The other is ih, which
  says that the theorem holds for k: `k < 2 ^ k`. It is called the *induction hypothesis*,
  and the name ih is the custom. Left to prove is the theorem for the next number:
  `k + 1 < 2 ^ (k + 1)`.

In the second case the library's fact `Nat.pow_add_one` says that `n ^ (m + 1) = n ^ m * n`.
The rewrite turns what is left into `k + 1 < 2 ^ k * 2`. That follows from ih: if k is
below `2 ^ k`, then k + 1 is at most `2 ^ k`, which is below its double. `omega` does this.

On paper: "By induction on n. For n = 0 the claim is 0 < 1. Suppose that k < 2^k. Then
k + 1 ≤ 2^k < 2 · 2^k = 2^(k+1)."

## A definition that goes step by step

Induction goes together with a way of defining things: say what the value is at 0, and how
to get the value at n + 1 from the value at n.
-/

/-- The sum 0 + 1 + 2 + … + n. -/
def sumTo : ℕ → ℕ
  | 0 => 0
  | n + 1 => sumTo n + (n + 1)

/-!
`def` begins a definition, as `theorem` begins a theorem. This one defines `sumTo`. After
the colon, `ℕ → ℕ` says what kind of thing it is: it takes a natural number and gives a
natural number.

The two lines with bars are the definition. For 0 the value is 0. For a number of the form
n + 1, the value is `sumTo n` and n + 1 more. So `sumTo 3` is `sumTo 2` and 3 more, which is
`sumTo 1` and 2 and 3 more, and in the end 0 + 1 + 2 + 3.

Lean writes a function before the thing it is used on, with a space and no brackets:
`sumTo n`, where a book writes sumTo(n).

Lean can work a value out by following the definition.
-/

example : sumTo 4 = 10 := rfl

/-!
`rfl` says that the two sides are the same once everything is worked out. Lean works out
`sumTo 4` and gets 10.

## A famous sum

There is a story that Gauss, as a schoolboy, was told to add up the numbers from 1 to 100,
and saw at once that the answer is 100 · 101 / 2. In general, twice the sum of the numbers
up to n is n · (n + 1).
-/

theorem two_mul_sumTo (n : ℕ) : 2 * sumTo n = n * (n + 1) := by
  induction n with
  | zero => rfl
  | succ k ih =>
    calc 2 * sumTo (k + 1) = 2 * sumTo k + 2 * (k + 1) := by rw [sumTo]; ring
      _ = k * (k + 1) + 2 * (k + 1) := by rw [ih]
      _ = (k + 1) * (k + 1 + 1) := by ring

/-!
The case `zero` asks for `2 * sumTo 0 = 0 * (0 + 1)`. Both sides work out to 0, and `rfl`
says so.

In the case `succ`, ih says `2 * sumTo k = k * (k + 1)`, and the theorem for k + 1 is left to
prove. The proof is a chain of three steps.

1. The definition says that `sumTo (k + 1)` is `sumTo k + (k + 1)`. `rw [sumTo]` puts that
   in, and `ring` multiplies the 2 through. The semicolon lets two instructions stand on
   one line.
2. `rw [ih]` replaces `2 * sumTo k` by `k * (k + 1)`. This is the one place where the
   induction hypothesis is used. Every proof by induction has such a place, and it is the
   first thing to look for when you read one.
3. What remains is an equation between two expressions in k, and `ring` proves it.

## To read alone

Here is another sum: the first n odd numbers, 1 + 3 + 5 and so on. Before you look at the
reading, say what is known and what is left to prove in each case.
-/

/-- The sum of the first n odd numbers. -/
def sumOdd : ℕ → ℕ
  | 0 => 0
  | n + 1 => sumOdd n + (2 * n + 1)

theorem sumOdd_eq (n : ℕ) : sumOdd n = n ^ 2 := by
  induction n with
  | zero => rfl
  | succ k ih =>
    rw [sumOdd, ih]
    ring

/-!
Three questions to answer before you go on.

1. What are `sumOdd 1`, `sumOdd 2` and `sumOdd 3`? What does the theorem say about them?
2. In the case `succ`, what does ih say, and what is left to prove?
3. What is left to prove after `rw [sumOdd, ih]`?

The answers. First: 1, then 1 + 3 = 4, then 1 + 3 + 5 = 9. The theorem says that they are
the squares 1², 2² and 3². Second: ih says `sumOdd k = k ^ 2`, and left to prove is
`sumOdd (k + 1) = (k + 1) ^ 2`. Third: the first rewrite puts the definition in, which gives
`sumOdd k + (2 * k + 1) = (k + 1) ^ 2`. The second replaces `sumOdd k` by `k ^ 2`, which gives
`k ^ 2 + (2 * k + 1) = (k + 1) ^ 2`. That holds by multiplying out, and `ring` proves it.

The next chapter is about proofs written as one expression, without `by`.
-/

end Learn
