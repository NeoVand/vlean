/-
Learn to read Lean, chapter 9: the library, and how to read its names.
Written for vlean (MIT). Lean checks every line of this file.
-/
import Mathlib

namespace Learn

/-!
# The library, and how to read its names

Almost no line of a real proof stands on its own. It names a fact that somebody proved
before, and uses it. Those facts are kept in a library. Lean's library of mathematics is
called Mathlib. Hundreds of people have written it, it holds more than two hundred thousand
theorems, and it grows every day.

Nobody knows it by heart, and you do not need to. To read a proof you need two smaller
skills. One is to read the statement of a fact when you are shown it, and the reading
shows it under every line that uses one. The other is to guess the statement from the
name, because the names follow rules. This chapter teaches both.

## A name says what the fact states
-/

theorem le_of_lt_use (a b : ℕ) (h : a < b) : a ≤ b :=
  Nat.le_of_lt h

/-!
Take the name `Nat.le_of_lt` apart.

- `Nat.` says that the fact is about natural numbers. What stands before the last dot is
  the part of the library where the fact lives.
- `le` is short for "less than or equal": the sign ≤.
- `of` reads "from".
- `lt` is short for "less than": the sign <.

Together: "≤ from <". The fact says that if n < m then n ≤ m. The conclusion comes first in
the name, and what it follows from comes after `of`.

When a fact has two conditions, each gets its own `of`, in the order in which the fact
takes them.
-/

theorem lt_of_lt_of_le_use (a b c : ℕ) (h₁ : a < b) (h₂ : b ≤ c) : a < c :=
  Nat.lt_of_lt_of_le h₁ h₂

/-!
"< from < and ≤": if n < m and m ≤ k, then n < k.

## The words that names are made of

A few dozen short words make up most names. These are the ones you will meet first.

- `eq` is =, `ne` is ≠, `le` is ≤ and `lt` is <.
- `add` is plus, `sub` is minus, `mul` is times, `pow` is a power and `dvd` is "divides".
- `zero`, `one` and `two` are the numbers.
- `pos` says "is above 0", and `nonneg` says "is 0 or above".
- `comm` says that two things may change places, as in a + b = b + a. The word is short
  for "commutative".
- `assoc` says that brackets may be moved, as in (a + b) + c = a + (b + c). It is short for
  "associative".
- `left` and `right` say on which side something stands.
- `self` says that the same thing appears twice.
- `not`, `and`, `or`, `iff`, `exists` and `forall` are the words of logic from chapter 5.

The words stand in the order in which the signs stand in the statement, read from left to
right. A stroke at the end, as in `lt_chain'` further down, marks a second version of a
fact that already has the name.
-/

theorem add_comm_use (a b : ℕ) : a + b = b + a :=
  Nat.add_comm a b

theorem pos_of_ne_zero_use (a : ℕ) (h : a ≠ 0) : 0 < a :=
  Nat.pos_of_ne_zero h

theorem add_le_add_right_use (a b c : ℕ) (h : a ≤ b) : a + c ≤ b + c :=
  Nat.add_le_add_right h c

/-!
`Nat.add_comm`: the two numbers that are added may change places. `Nat.pos_of_ne_zero`:
"above 0, from not equal to 0". `Nat.add_le_add_right`: "a sum ≤ a sum, on the right". It
says that if n ≤ m then n + k ≤ m + k, and `right` tells you that the k is added on the
right.

A name is a hint and not the whole statement. `Nat.add_le_add_right` does not mention its
condition n ≤ m at all. So guess from the name, and then check your guess against the
statement in the reading.

## Round brackets and curly brackets

Chapter 2 said that what stands in brackets before the colon is what the theorem is about.
In the library some of those brackets are curly.
-/

theorem le_add_two {a b : ℕ} (h : a ≤ b) : a ≤ b + 2 :=
  Nat.le_add_right_of_le h

theorem le_add_two_use (x y : ℕ) (h : x ≤ y) : x ≤ y + 2 :=
  le_add_two h

/-!
The first theorem is about two numbers a and b, and they stand in curly brackets. Its
statement is what it would be with round ones: for all natural numbers a and b, if a ≤ b
then a ≤ b + 2. The difference shows where the theorem is used.

The second proof uses it as `le_add_two h`. It does not say which numbers a and b are to
be. It does not have to. The condition asks for a ≤ b and it is given h, which says x ≤ y,
so a can only be x and b can only be y. Curly brackets mean: Lean works these out, and the
author does not write them.

With round brackets the use would read `le_add_two x y h`, and the two numbers would be
said twice, once outright and once inside h. The library avoids that. As a rule, a thing
stands in curly brackets when a later condition mentions it, and in round brackets when
nothing else would tell Lean what it is. `Nat.le_of_lt` has its numbers in curly brackets,
which is why the first proof of this chapter gave it h and nothing more. `Nat.add_comm` has
no condition, so its two numbers stand in round brackets and are written out:
`Nat.add_comm a b`.

Chapter 8 showed the blank, `_`, which asks Lean to fill something in. A curly bracket is a
blank that is always there.

## Square brackets, and facts about more than numbers

So far every fact was about natural numbers. But from a < b and b ≤ c it follows that a < c
for real numbers too, and for fractions, and for anything that can be put in order. The
library does not prove this once for each. It proves it once for all of them.
-/

theorem lt_chain {α : Type*} [Preorder α] {a b c : α} (h₁ : a < b) (h₂ : b ≤ c) : a < c :=
  lt_of_lt_of_le h₁ h₂

/-!
There are three new things before the colon.

- `{α : Type*}` reads "α is a type". A type is a kind of thing: ℕ is a type, and so is ℝ,
  the real numbers. So α stands for any kind of thing at all. The Greek letter is the
  custom.
- `[Preorder α]` reads "the things of type α have an order". That is, ≤ and < mean something
  for them and behave as they should. Square brackets hold neither a thing nor a condition
  with a name. They hold a fact about the type, and Lean looks it up by itself. The library
  has it on record that ℕ has an order, and ℝ, and many more.
- `{a b c : α}` reads "a, b and c are of type α".

So the theorem says: in any type with an order, if a < b and b ≤ c then a < c.
-/

theorem lt_chain_real (x y z : ℝ) (h₁ : x < y) (h₂ : y ≤ z) : x < z :=
  lt_chain h₁ h₂

theorem lt_chain_nat (k m n : ℕ) (h₁ : k < m) (h₂ : m ≤ n) : k < n :=
  lt_chain h₁ h₂

/-!
Here the same theorem is used once for real numbers and once for natural numbers. Neither
use says what α is, and neither says anything about an order. Lean reads α off h₁ and looks
the order up.

This is why many names in the library have no `Nat.` in front. `lt_of_lt_of_le` is the fact
for every type with an order, and `Nat.lt_of_lt_of_le` is the same fact for natural numbers
only. Words such as `Preorder`, `Group`, `Ring` and `Field` in square brackets each name
what a type must have for the theorem to hold. You can read on without knowing exactly what
each one asks for. It is always "a type in which the following makes sense".

## Said once for many theorems

Library files often prove a long row of theorems about the same things. Then the brackets
are written once, on a line that begins with `variable`, and they hold for every theorem
after it.
-/

section

variable {α : Type*} [Preorder α] {a b c : α}

theorem lt_chain' (h₁ : a < b) (h₂ : b < c) : a < c :=
  lt_trans h₁ h₂

end

/-!
The theorem speaks of a, b and c and never says what they are. The `variable` line says it.
When a statement in the library uses a letter that it did not introduce, look upward for
such a line.

`section` and `end` mark where the `variable` line holds. After `end` it is forgotten.

## The part before the dot

Every chapter of this tutorial begins with `namespace Learn` and ends with `end Learn`.
Between the two, every name gets `Learn.` put in front: the full name of the theorem above
is `Learn.lt_chain'`. A namespace is a family name. It keeps the facts about one subject
together, and it lets two subjects use the same short name: `Nat.add_comm` is about the
natural numbers and `Int.add_comm` is about the whole numbers, the negative ones too.

Inside a namespace the family name may be left off. A file can also say `open Nat`, and
from then on write the short names of that family. So when you meet a short name in a
library file, a `namespace` or an `open` line further up may be the reason.

The dot of chapter 8 uses the same family names.
-/

theorem two_le_of_prime (p : ℕ) (hp : Nat.Prime p) : 2 ≤ p :=
  hp.two_le

/-!
`Nat.Prime p` says that p is a prime number. The fact hp is such a statement, so `hp.two_le`
looks in the family `Nat.Prime` and finds `Nat.Prime.two_le`: a prime number is at least 2.
Given hp, that is the theorem.

## Other words around a theorem

In library files a few more words stand next to `theorem`. None of them changes what a
theorem says.
-/

@[simp]
lemma sub_self_use (a : ℕ) : a - a = 0 :=
  Nat.sub_self a

/-!
- `lemma` is another word for `theorem`. Authors use it for the smaller facts.
- `@[simp]` on the line before marks a fact that `simp` may use when it simplifies.
- `protected` before `theorem` says that the fact must be called by its full name.
- `private` says that the fact is for its own file only.

## How authors find a fact

Authors do not know the names by heart either. They guess a name from the rules above,
they search the library by the shape of a statement, or they ask Lean itself: the
instruction `exact?` looks through the library for a fact that proves what is left. A
reader does none of this. The name is already in the proof, and the reading writes out
what it states.

## To read alone

Each of the three proofs below uses one fact from the library. Before you look at the
reading, take each name apart and say what you expect the fact to state.
-/

theorem guess_one (a b : ℕ) (h : a ≤ b) : a < b + 1 :=
  Nat.lt_add_one_of_le h

theorem guess_two (a b : ℕ) (h₁ : a ≤ b) (h₂ : b ≤ a) : a = b :=
  Nat.le_antisymm h₁ h₂

theorem guess_three (a b : ℕ) (h₁ : 0 < a) (h₂ : 0 < b) : 0 < a * b :=
  Nat.mul_pos h₁ h₂

/-!
Four questions to answer before you go on.

1. In `Nat.lt_add_one_of_le`, which words are the conclusion and which are the condition?
2. `Nat.le_antisymm` has a word that is not in the list above. From the theorem it proves,
   what does the fact state?
3. `Nat.mul_pos` names no condition. What are its conditions?
4. Why does none of the three proofs write the numbers a and b after the name?

The answers. First: `lt_add_one` is the conclusion, n < m + 1, and `le` after `of` is the
condition, n ≤ m. Second: if n ≤ m and m ≤ n, then n = m. The word is short for
"antisymmetric": ≤ cannot hold in both directions between two different numbers. Third:
0 < n and 0 < m. The name gives only the conclusion, that a product is above 0. Fourth: the
library has those numbers in curly brackets, and Lean reads them off the conditions.

The next chapter reads a real proof from the library, line by line: Euclid's theorem that
there are infinitely many prime numbers.
-/

end Learn
