/-
Learn to read Lean, chapter 5: and, or, there exists, for all.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# And, or, there exists, for all

Statements are built from smaller statements with a few words of logic. Lean writes each
word as a sign.

- `p ∧ q` reads "p and q".
- `p ∨ q` reads "p or q".
- `∃ x, p` reads "there is an x such that p".
- `∀ x, p` reads "for every x, p".
- `p → q` reads "if p then q".
- `p ↔ q` reads "p if and only if q".

Each word can stand on either side of a proof. It can be in a fact that is **known**, and
then the proof *uses* it. Or it can be in what is **left to prove**, and then the proof has
to *give* it. Lean has one instruction for each case. Once you know these few, you can read
most of the instructions in most proofs.

## And

A known "and" holds two facts. `obtain` takes them out and gives each a name.
-/

theorem eq_three (a : ℕ) (h : 2 < a ∧ a < 4) : a = 3 := by
  obtain ⟨h₁, h₂⟩ := h
  omega

/-!
Before `obtain`, one fact is known: h, which says that 2 < a and a < 4. After it, two facts
are known: h₁ says 2 < a, and h₂ says a < 4. The names in the pointed brackets are the
author's choice. Then `omega` finishes: a whole number above 2 and below 4 is 3.

To prove an "and" is to prove both of its parts. `constructor` splits what is left to prove
into the two.
-/

theorem pos_and_pos (a b : ℕ) (h₁ : 0 < a) (h₂ : a ≤ b) : 0 < a ∧ 0 < b := by
  constructor
  · exact h₁
  · exact Nat.lt_of_lt_of_le h₁ h₂

/-!
After `constructor`, two things are left to prove: 0 < a, and 0 < b. Each raised dot `·`
begins the proof of one of them, in order. The lines under a dot, set further in, belong
to that part.

The first part is h₁. The second uses the library's fact `Nat.lt_of_lt_of_le`: if n < m and
m ≤ k, then n < k.

On paper: "We prove the two parts in turn."

## Or

A known "or" says that one of two things holds, and does not say which. So the proof must
work in both cases. `rcases` splits it in two.
-/

theorem le_of_lt_or_eq (a b : ℕ) (h : a < b ∨ a = b) : a ≤ b := by
  rcases h with h₁ | h₂
  · exact Nat.le_of_lt h₁
  · exact Nat.le_of_eq h₂

/-!
After `rcases`, the same statement a ≤ b is left to prove twice. In the first case h₁ is
known, which says a < b. In the second case h₂ is known, which says a = b. The upright bar
between the two names separates the cases. Again each dot begins one of them.

On paper: "There are two cases."

To prove an "or" it is enough to prove one side. The author says which: `left` or `right`.
-/

theorem zero_or_pos (a : ℕ) (h : 0 < a) : a = 0 ∨ 0 < a := by
  right
  exact h

/-!
After `right`, only the right side is left to prove: 0 < a. It is h.

## There exists

To prove that something exists, name one. `use` does that.
-/

theorem exists_bigger (a : ℕ) : ∃ b, a < b := by
  use a + 1
  exact Nat.lt_add_one a

/-!
Left to prove at the start: there is a b with a < b. `use a + 1` says: take a + 1 for b.
What is left is the statement about that number, a < a + 1.

On paper: "Take b = a + 1."

A known "there exists" is used with `obtain`, as a known "and" is. It gives two things: the
number, and the fact about it.
-/

theorem even_of_double (a : ℕ) (h : ∃ k, a = 2 * k) : Even a := by
  obtain ⟨k, hk⟩ := h
  use k
  rw [hk, Nat.two_mul]

/-!
h says that there is a k with `a = 2 * k`. After `obtain`, such a k is known by name, and hk
says `a = 2 * k`.

`Even a` is the library's way of saying that a is even. Its meaning is: there is an r with
a = r + r. So it is a "there exists" too, and `use k` names the r. Left is a = k + k. The
two rewrites turn a into `2 * k` and then `2 * k` into k + k, and both sides are the same.

You can now read every line of the proof in chapter 1.

## For all, and if … then …

To prove "for every" or "if … then …", the instruction is `intro`, which chapter 3 showed:
"take any", and "suppose".

A *known* "for every" is used by saying for which thing you want it. Write the thing after
the fact's name.
-/

theorem eq_zero_of_le_every (a : ℕ) (h : ∀ n : ℕ, a ≤ n) : a = 0 := by
  apply Nat.eq_zero_of_le_zero
  exact h 0

/-!
h says that a ≤ n for every n. So `h 0` is the fact that a ≤ 0: it is h, used for the
number 0.

The library's fact `Nat.eq_zero_of_le_zero` says: if n ≤ 0, then n = 0. After `apply`, what
is left is a ≤ 0, and `h 0` is exactly that.

A known "if … then …" is used in the same way: write the proof of its condition after its
name. You have seen this many times already. `Nat.le_of_lt h₁`, a few lines above, is the
library's fact "if n < m then n ≤ m", given h₁ as its condition.

## If and only if

"p if and only if q" is two statements: if p then q, and if q then p. The reading beside
the Lean says "p exactly when q", which means the same. To prove it, `constructor` splits
it into the two directions.
-/

theorem add_one_eq_one_iff (a : ℕ) : a + 1 = 1 ↔ a = 0 := by
  constructor
  · intro h
    omega
  · intro h
    rw [h]

/-!
The first dot proves the direction from left to right: suppose a + 1 = 1, called h; then
a = 0, by `omega`. The second dot proves the direction from right to left: suppose a = 0;
then rewriting a makes what is left 0 + 1 = 1, which Lean sees to be true.

A known "if and only if" can be used in either direction. Two short endings say which:
`.mp` for left to right, `.mpr` for right to left.
-/

theorem le_of_lt_add_one (a b : ℕ) (h : a < b + 1) : a ≤ b := by
  exact Nat.lt_add_one_iff.mp h

/-!
The library's fact `Nat.lt_add_one_iff` says: m < n + 1 if and only if m ≤ n. With `.mp` it
becomes "if m < n + 1 then m ≤ n". It is given h as its condition.

## The pointed brackets

`use` and `constructor` are instructions. A proof written as one expression has no
instructions, and builds an "and" or a "there exists" with pointed brackets.
-/

theorem exists_bigger' (a : ℕ) : ∃ b, a < b :=
  ⟨a + 1, Nat.lt_add_one a⟩

/-!
This is `exists_bigger` again. The brackets hold the number and then the proof of the fact
about it. For an "and" they hold the two proofs.

You have now seen the brackets on both sides. After `obtain` they take a fact apart. On
their own they put one together.

## The words, side by side

- **And.** Known: `obtain ⟨h₁, h₂⟩ := h`. To prove: `constructor`, then both parts.
- **Or.** Known: `rcases h with h₁ | h₂`, then both cases. To prove: `left` or `right`.
- **There exists.** Known: `obtain ⟨x, hx⟩ := h`. To prove: `use`, then the fact about it.
- **For every.** Known: `h x`. To prove: `intro x`.
- **If … then.** Known: `h hp`, where hp proves the condition. To prove: `intro hp`.
- **If and only if.** Known: `h.mp` or `h.mpr`. To prove: `constructor`, then both
  directions.

## To read alone

Before you look at the reading of each line, say what is known and what is left to prove
after it.
-/

theorem exists_between (a b : ℕ) (h : a + 2 ≤ b) : ∃ c, a < c ∧ c < b := by
  use a + 1
  constructor
  · exact Nat.lt_add_one a
  · omega

theorem or_swap (a b : ℕ) (h : a = 0 ∨ b = 0) : b = 0 ∨ a = 0 := by
  rcases h with ha | hb
  · right
    exact ha
  · left
    exact hb

/-!
Two questions to answer before you go on.

1. In `exists_between`, what is left to prove after `use a + 1`? What does `constructor`
   make of it?
2. In `or_swap`, why does the first case say `right` and the second `left`?

The answers. First: after `use`, what is left is a < a + 1 ∧ a + 1 < b, an "and".
`constructor` splits it into a < a + 1 and a + 1 < b. Second: in the first case ha is known,
which says a = 0. That is the right side of what is left to prove, so the author chooses
`right`. In the second case hb says b = 0, which is the left side.

The next chapter is about facts that a proof states along the way, and about proof by
contradiction.
-/

end Learn
