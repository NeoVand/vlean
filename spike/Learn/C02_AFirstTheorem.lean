/-
Learn to read Lean, chapter 2: a first theorem.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# A first theorem

In Lean a theorem has a name, a statement and a proof, written in that order. Here is about
the smallest theorem there can be.
-/

theorem two_add_two : 2 + 2 = 4 := rfl

/-!
Read it from left to right.

- `theorem` says that a theorem follows.
- `two_add_two` is its name. Every theorem has one, so that later proofs can use it.
- The colon comes before the statement, which is `2 + 2 = 4`.
- The sign `:=` comes before the proof.
- `rfl` is the proof. It tells Lean: work out both sides and you will find the same thing.
  The word is short for "reflexivity", the rule that everything is equal to itself.

Every theorem in Lean has this form, however long it is: the word `theorem`, a name, a
colon, a statement, the sign `:=`, a proof.

## A theorem about every number
-/

theorem zero_add_every (n : ℕ) : 0 + n = n := Nat.zero_add n

/-!
Between the name and the colon there is now a bracket, `(n : ℕ)`. Read it as "n is a natural
number". The sign ℕ stands for the natural numbers 0, 1, 2, 3 and so on. What stands in
brackets before the colon is what the theorem is about, so the statement is: for every
natural number n, 0 + n = n.

The proof cannot be a calculation this time, because there are infinitely many n to try. The
proof is `Nat.zero_add n`. The library already holds this fact under the name
`Nat.zero_add`, and the proof uses it for our n.

Most proofs in Lean are like this one. They are put together from facts that were proved
before, each called by its name. To follow such a proof you have to know what the name stands
for. The text does not say. The reading does: it writes the fact out.

## A theorem with a condition
-/

theorem pos_of_two_le (n : ℕ) (h : 2 ≤ n) : 0 < n :=
  Nat.lt_of_lt_of_le Nat.zero_lt_two h

/-!
There are two brackets now. The first is as before. The second, `(h : 2 ≤ n)`, is a
condition. Read it as "suppose 2 ≤ n, and call this assumption h". In Lean an assumption
gets a name just as a number does, because the proof will have to point at it. The statement
is: for every natural number n, if 2 ≤ n then 0 < n.

The proof takes a fact from the library, `Nat.lt_of_lt_of_le`, which says: if a < b and
b ≤ c, then a < c. That fact needs two things, and the proof hands them over one after the
other. The first, 0 < 2, is another fact of the library, `Nat.zero_lt_two`. The second,
2 ≤ n, is our assumption h.

A name followed by the things it needs: this is how Lean writes "by this fact, using those".
You will see it in nearly every proof.

## A proof made of instructions
-/

theorem pos_of_two_le' (n : ℕ) (h : 2 ≤ n) : 0 < n := by
  omega

/-!
This is the same theorem with another proof. (The mark ' after the name is part of the name.
Two theorems cannot have the same name, and authors often add the mark for a second version.)

After `:=` comes the word `by`. It says that the proof is not one expression but a list of
instructions, usually one on each line. Lean calls an instruction a *tactic*. Here there is
only one, `omega`. It is a procedure that settles statements about whole numbers made with
+, <, ≤ and =. It looks for the proof itself, and Lean checks what it finds.

You will meet a handful of tactics of this kind. The common ones are `omega`, `norm_num`,
`simp`, `ring`, `linarith` and `decide`. When you meet one, read: this part is routine, and
Lean has checked it.

## A theorem without a name
-/

example : 3 < 5 := by norm_num

/-!
An `example` is a theorem that has no name. Lean checks it like any other, but nothing later
can use it. Authors write one to show how something is used, or to try something out.

You will also see `lemma`. It means exactly the same as `theorem`. Authors use it for the
smaller facts on the way to a bigger one.

## To read alone

Read each of these before you look at its reading. For each one, say what it claims, and say
what its proof is made of.
-/

theorem mul_comm_two (a b : ℕ) : a * b = b * a := Nat.mul_comm a b

theorem lt_add_one_of_le' (a b : ℕ) (h : a ≤ b) : a < b + 1 := Nat.lt_add_one_of_le h

example (x : ℝ) : 0 ≤ √x := Real.sqrt_nonneg x

/-!
Three questions to answer before you go on.

1. In the second theorem, what is h?
2. In the third, what does ℝ stand for? Lean has not said, but the square root gives it
   away.
3. Why does the third have no name?

The answers. First: h is the assumption that a ≤ b. The proof gives it to the library's fact
`Nat.lt_add_one_of_le`, which needs exactly that. Second: ℝ stands for the real numbers.
Third: it is an `example`, so nothing later can use it, and it needs no name.
-/

end Learn
