/-
Learn to read Lean, chapter 8: proofs written as one expression.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# Proofs written as one expression

So far most proofs began with `by` and went on as a list of instructions. Open the library
and you will find that many proofs have no `by` at all. After the `:=` stands one
expression, and that expression is the proof.

Such a proof has no "known" and "left to prove" that change from line to line. It is built
like a sentence, out of parts that fit together. This chapter is about its parts.

## A fact, given what it needs
-/

theorem le_chain (a b c : ℕ) (h₁ : a ≤ b) (h₂ : b ≤ c) : a ≤ c :=
  Nat.le_trans h₁ h₂

/-!
The library's fact `Nat.le_trans` says: if n ≤ m and m ≤ k, then n ≤ k. It has two
conditions. Written after it, with spaces between, are the proofs of the two: h₁ and h₂.
What results is a proof of its conclusion, a ≤ c, and that is the theorem.

You have read this form since chapter 2, after `exact`. Without `by` it stands alone.

A part can itself be a fact given what it needs. Then it is put in round brackets.
-/

theorem le_chain_add_one (a b c : ℕ) (h₁ : a ≤ b) (h₂ : b ≤ c) : a ≤ c + 1 :=
  Nat.le_add_right_of_le (Nat.le_trans h₁ h₂)

/-!
There are two ways to read this, and both are worth having.

**From the inside out**, as it is built. The bracket is a proof that a ≤ c. The fact
`Nat.le_add_right_of_le` says that if n ≤ m then n ≤ m + k. Given the bracket, it proves
a ≤ c + 1.

**From the outside in**, as you would find the proof. What is to be proved is a ≤ c + 1.
The first name says how: by `Nat.le_add_right_of_le`, for which a ≤ c is enough. The
bracket then says why a ≤ c holds. This is the proof with `apply` from chapter 3, read in
the same order.

## Fewer brackets

Brackets inside brackets are tiring to read. The sign `<|` saves a pair: everything after
it is taken together, as if it stood in brackets.
-/

theorem le_chain_add_one' (a b c : ℕ) (h₁ : a ≤ b) (h₂ : b ≤ c) : a ≤ c + 1 :=
  Nat.le_add_right_of_le <| Nat.le_trans h₁ h₂

/-!
This is the proof above, written with `<|`. Read it from the left as a chain of "it is
enough": it is enough to prove a ≤ c, and that holds by `Nat.le_trans`.

## The dot after a fact

The library has a second way of writing "this fact, used with that one".
-/

theorem le_chain_dot (a b c : ℕ) (h₁ : a ≤ b) (h₂ : b ≤ c) : a ≤ c :=
  h₁.trans h₂

/-!
`h₁.trans h₂` says the same as `Nat.le_trans h₁ h₂`. The fact h₁ is a statement with ≤, and
statements with ≤ have a fact named `trans` that belongs to them. The dot means: take the
fact of that name, and give it h₁ as its first condition. Then h₂ is its second.

You met two such endings in chapter 5: `.mp` and `.mpr` after an "if and only if". Two more
are `.1` and `.2` after an "and": the first part and the second part.

## The blank

Lean can often see for itself what a fact is used for. Then the author may write a blank,
`_`, and let Lean fill it in.
-/

theorem lt_add_one_blank (a : ℕ) : a < a + 1 :=
  Nat.lt_add_one _

/-!
`Nat.lt_add_one` says that n < n + 1 for every n. It wants to be told the number. But what
is to be proved is a < a + 1, so the number can only be a. The blank says: work it out.

The reading tells you what Lean put in each blank.

## fun: suppose

In a list of instructions, `intro h` says "suppose h". An expression has no instructions.
It says the same with `fun h =>`.
-/

theorem le_add_one_fun (a b : ℕ) : a ≤ b → a ≤ b + 1 :=
  fun h => Nat.le_add_right_of_le h

/-!
The statement is an "if … then …". Read the proof as: suppose a ≤ b, and call that h; then
`Nat.le_add_right_of_le h` proves a ≤ b + 1.

The word `fun` is short for "function", and that is exact. A proof of "if p then q" is a
rule that turns any proof of p into a proof of q, and `fun h => …` writes such a rule down:
given h, here is the result.

A "not" is an "if … then …" too, as chapter 6 showed. So it is proved in the same way.
-/

theorem not_lt_zero (a : ℕ) : ¬ a < 0 :=
  fun h => Nat.not_lt_zero a h

/-!
Suppose a < 0, and call that h. The library's fact `Nat.not_lt_zero` says that n < 0 is
never true. Used for a and given h, it yields the contradiction.

## The pointed brackets

An "and" is proved by giving both parts, and a "there exists" by giving the thing and the
fact about it. In an expression both are written with pointed brackets, as chapter 5
showed.
-/

theorem and_swap (a b : ℕ) (h : 0 < a ∧ 0 < b) : 0 < b ∧ 0 < a :=
  ⟨h.2, h.1⟩

theorem exists_between' (a b : ℕ) (h : a + 2 ≤ b) : ∃ c, a < c ∧ c < b :=
  ⟨a + 1, Nat.lt_add_one a, by omega⟩

/-!
In the first proof, h is an "and". Its second part, `h.2`, says 0 < b, and its first part,
`h.1`, says 0 < a. The brackets put them together in the other order.

The second proof gives three things: the number a + 1, a proof that a < a + 1, and a proof
that a + 1 < b. The third is `by omega`. So an expression may hold a `by` wherever a proof
is wanted, and then that part is done with instructions. The two ways of writing mix
freely, and real proofs mix them all the time.

## How to read a long one

1. Read the statement first. The expression proves exactly that.
2. Find the outermost fact: the first name. Its conclusion must have the shape of the
   statement.
3. Each thing after it proves one of its conditions. Read those in the same way.
4. `fun h =>` is "suppose h". Pointed brackets give the parts. A blank is filled in by
   Lean.

The reading beside the Lean does this for you. For each part it says what the part proves.

## To read alone

Say what each part proves before you look at the reading.
-/

theorem lt_add_one_of_chain (a b c : ℕ) (h₁ : a < b) (h₂ : b ≤ c) : a < c + 1 :=
  Nat.lt_add_one_of_le <| Nat.le_of_lt <| Nat.lt_of_lt_of_le h₁ h₂

theorem exists_smaller (a : ℕ) (h : 0 < a) : ∃ b, b < a :=
  ⟨0, h⟩

/-!
Two questions to answer before you go on.

1. In `lt_add_one_of_chain`, the three facts say: if n ≤ m then n < m + 1; if n < m then
   n ≤ m; if n < m and m ≤ k then n < k. What does each of the three parts prove?
2. In `exists_smaller`, what are the two things in the brackets?

The answers. First, from the right: `Nat.lt_of_lt_of_le h₁ h₂` proves a < c. Then
`Nat.le_of_lt` turns that into a ≤ c. Then `Nat.lt_add_one_of_le` turns that into a < c + 1,
which is the theorem. Second: the number 0, and the proof that 0 < a, which is h.

The next chapter is about the library: how its facts are named, and how to read their
statements.
-/

end Learn
