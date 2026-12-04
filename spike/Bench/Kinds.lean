/-
Benchmark for Lean that is not a proof: one of each kind of declaration the reader has to
show. Written for vlean (MIT).
-/
import Mathlib

namespace Kinds

/-- Structural recursion, by cases. -/
def sumTo : ℕ → ℕ
  | 0 => 0
  | n + 1 => sumTo n + (n + 1)

/-- Well-founded recursion with `termination_by` and `decreasing_by`. -/
def halve (n : ℕ) : ℕ :=
  if h : n < 2 then 0 else halve (n - 2) + 1
termination_by n
decreasing_by omega

/-- One expression. -/
def double (n : ℕ) : ℕ := 2 * n

abbrev Pair := ℕ × ℕ

/-- An inductive with arguments, one of them recursive. -/
inductive Tree (α : Type) where
  | leaf : Tree α
  | node (left : Tree α) (value : α) (right : Tree α) : Tree α

/-- An inductive with its own notation. -/
inductive Le3 : ℕ → ℕ → Prop where
  | refl (n : ℕ) : Le3 n n
  | step {n m : ℕ} : Le3 n m → Le3 n (m + 1)

infix:50 " ≼ " => Le3

structure Point where
  x : ℤ
  y : ℤ := 0

/-- A structure with data, a law, a default and a parent. -/
structure PosPoint extends Point where
  pos : 0 < x

class Size (α : Type) where
  size : α → ℕ

instance : Size ℕ where
  size n := n

instance listSize {α : Type} [Size α] : Size (List α) :=
  ⟨fun l => (l.map Size.size).sum⟩

inductive Colour where
  | red | green
  deriving DecidableEq, Repr

mutual
  def isEven : ℕ → Bool
    | 0 => true
    | n + 1 => isOdd n
  def isOdd : ℕ → Bool
    | 0 => false
    | n + 1 => isEven n
end

def sumSquares (n : ℕ) : ℕ := go n 0
where
  go : ℕ → ℕ → ℕ
    | 0, acc => acc
    | k + 1, acc => go k (acc + (k + 1) ^ 2)

theorem sumTo_eq (n : ℕ) : 2 * sumTo n = n * (n + 1) := by
  induction n with
  | zero => rfl
  | succ k ih => rw [sumTo, Nat.mul_add, ih]; ring

theorem sumTo_two : sumTo 2 = 3 := by
  rw [sumTo, sumTo, sumTo]

/-- A theorem by equations. -/
theorem isEven_two_mul : ∀ n, isEven (2 * n) = true
  | 0 => rfl
  | n + 1 => by
    rw [show 2 * (n + 1) = 2 * n + 1 + 1 by ring, isEven, isOdd]
    exact isEven_two_mul n

example : Le3 1 3 := .step (.step (.refl 1))

notation "‖" t "‖ₜ" => Tree.node Tree.leaf t Tree.leaf

macro "triv" : tactic => `(tactic| first | rfl | simp)

example : double 2 = 4 := by triv

#eval sumTo 4
#check @Tree.node
#eval halve 9
#print sumTo

end Kinds
