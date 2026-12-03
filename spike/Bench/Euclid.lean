/-
Benchmark 1 (elegant Mathlib proof): Euclid's theorem.

Copied verbatim from Mathlib, file `Mathlib/Data/Nat/Prime/Infinite.lean`,
Mathlib tag v4.36.0, commit fc4f59e577feb1a4956671bc04ac18aaaf8cd842.
Only the theorem names are changed (prefixed `vlean_`), so they re-elaborate here.
Mathlib's proof of `exists_infinite_primes` is a pure term-mode proof (no tactics).
The companion `not_bddAbove_setOfPred_prime` from the same file is included
because it is the tactic-mode corollary; its body is verbatim and therefore still
refers to Mathlib's original `exists_infinite_primes`.
-/
import Mathlib.Data.Nat.Prime.Infinite

open Bool Subtype

open Nat

namespace Nat

section Infinite

/-- Euclid's theorem on the **infinitude of primes**.
Here given in the form: for every `n`, there exists a prime number `p ≥ n`. -/
theorem vlean_exists_infinite_primes (n : ℕ) : ∃ p, n ≤ p ∧ Prime p :=
  let p := minFac (n ! + 1)
  have f1 : n ! + 1 ≠ 1 := ne_of_gt <| succ_lt_succ <| factorial_pos _
  have pp : Prime p := minFac_prime f1
  have np : n ≤ p :=
    le_of_not_ge fun h =>
      have h₁ : p ∣ n ! := dvd_factorial (minFac_pos _) h
      have h₂ : p ∣ 1 := (Nat.dvd_add_iff_right h₁).2 (minFac_dvd _)
      pp.not_dvd_one h₂
  ⟨p, np, pp⟩

/-- A version of `Nat.exists_infinite_primes` using the `BddAbove` predicate. -/
theorem vlean_not_bddAbove_setOfPred_prime : ¬BddAbove { p | Prime p } := by
  rw [not_bddAbove_iff]
  intro n
  obtain ⟨p, hi, hp⟩ := exists_infinite_primes n.succ
  exact ⟨p, hp, hi⟩

end Infinite

end Nat
