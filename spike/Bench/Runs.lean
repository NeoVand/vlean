/-
Benchmark for runs: many steps of one shape, one after another. The reader draws such a
stretch as one thing, with what varies as a table. Written for vlean (MIT).
-/
import Mathlib

namespace Runs

/-- A function that is fixed from 20 on and, below 20, takes the value it has five higher.
Walking down in steps of five reaches `0` and `1`.

The proof has two claims of one shape that are not a run (two is too few), a run of four whose
numbers go down by five, one odd step, and a second run of four. -/
theorem walk (f : ℕ → ℕ) (h₀ : ∀ n, 20 ≤ n → f n = n) (h₁ : ∀ n, n < 20 → f n = f (n + 5)) :
    f 0 = 20 ∧ f 1 = 21 := by
  have a20 : f 20 = 20 := h₀ 20 (by norm_num)
  have a21 : f 21 = 21 := h₀ 21 (by norm_num)
  have a15 : f 15 = 20 := by
    have s : f 15 = f (15 + 5) := h₁ 15 (by norm_num)
    rw [s]
    exact a20
  have a10 : f 10 = 20 := by
    have s : f 10 = f (10 + 5) := h₁ 10 (by norm_num)
    rw [s]
    exact a15
  have a5 : f 5 = 20 := by
    have s : f 5 = f (5 + 5) := h₁ 5 (by norm_num)
    rw [s]
    exact a10
  have a0 : f 0 = 20 := by
    have s : f 0 = f (0 + 5) := h₁ 0 (by norm_num)
    rw [s]
    exact a5
  -- the other residue: the same walk, one to the right
  have twenty : (20 : ℕ) < 21 := by norm_num
  have a16 : f 16 = 21 := by
    have s : f 16 = f (16 + 5) := h₁ 16 (by norm_num)
    rw [s]
    exact a21
  have a11 : f 11 = 21 := by
    have s : f 11 = f (11 + 5) := h₁ 11 (by norm_num)
    rw [s]
    exact a16
  have a6 : f 6 = 21 := by
    have s : f 6 = f (6 + 5) := h₁ 6 (by norm_num)
    rw [s]
    exact a11
  have a1 : f 1 = 21 := by
    have s : f 1 = f (1 + 5) := h₁ 1 (by norm_num)
    rw [s]
    exact a6
  exact ⟨a0, a1⟩

/-- Eight claims of one shape in a row whose numbers follow no single rule: the first four go
down by five, then the walk starts again. A column's rule is stated only when it holds for
every rung. -/
theorem walk_both (f : ℕ → ℕ) (h₀ : ∀ n, 20 ≤ n → f n = n)
    (h₁ : ∀ n, n < 20 → f n = f (n + 5)) : f 0 + f 1 = 41 := by
  have a20 : f 20 = 20 := h₀ 20 (by norm_num)
  have a21 : f 21 = 21 := h₀ 21 (by norm_num)
  have a15 : f 15 = 20 := by
    rw [h₁ 15 (by norm_num)]
    exact a20
  have a10 : f 10 = 20 := by
    rw [h₁ 10 (by norm_num)]
    exact a15
  have a5 : f 5 = 20 := by
    rw [h₁ 5 (by norm_num)]
    exact a10
  have a0 : f 0 = 20 := by
    rw [h₁ 0 (by norm_num)]
    exact a5
  have a16 : f 16 = 21 := by
    rw [h₁ 16 (by norm_num)]
    exact a21
  have a11 : f 11 = 21 := by
    rw [h₁ 11 (by norm_num)]
    exact a16
  have a6 : f 6 = 21 := by
    rw [h₁ 6 (by norm_num)]
    exact a11
  have a1 : f 1 = 21 := by
    rw [h₁ 1 (by norm_num)]
    exact a6
  rw [a0, a1]

/-- Five cases closed by the same step: a run with nothing that varies. -/
theorem small_square (n : ℕ) (h : n < 5) : n * n < 17 := by
  interval_cases n
  · norm_num
  · norm_num
  · norm_num
  · norm_num
  · norm_num

/-- Five cases, the middle one closed another way: no run, since no four in a row agree. -/
theorem small_square' (n : ℕ) (h : n < 5) : n * n < 17 := by
  interval_cases n
  · norm_num
  · norm_num
  · decide
  · norm_num
  · norm_num

/-- A run inside a run: each of four claims is proved by four steps of one shape. -/
theorem sums (g : ℕ → ℕ) (hg : ∀ n, g n = 2 * n) :
    (g 1 + g 2 + g 3 + g 4 = 20 ∧ g 5 + g 6 + g 7 + g 8 = 52) ∧
      (g 9 + g 10 + g 11 + g 12 = 84 ∧ g 13 + g 14 + g 15 + g 16 = 116) := by
  have b1 : g 1 + g 2 + g 3 + g 4 = 20 := by
    rw [hg 1]
    rw [hg 2]
    rw [hg 3]
    rw [hg 4]
  have b2 : g 5 + g 6 + g 7 + g 8 = 52 := by
    rw [hg 5]
    rw [hg 6]
    rw [hg 7]
    rw [hg 8]
  have b3 : g 9 + g 10 + g 11 + g 12 = 84 := by
    rw [hg 9]
    rw [hg 10]
    rw [hg 11]
    rw [hg 12]
  have b4 : g 13 + g 14 + g 15 + g 16 = 116 := by
    rw [hg 13]
    rw [hg 14]
    rw [hg 15]
    rw [hg 16]
  exact ⟨⟨b1, b2⟩, ⟨b3, b4⟩⟩

end Runs
