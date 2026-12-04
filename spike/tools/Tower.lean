-- What a theorem stands on: every constant reachable from it, with and without proofs.
-- Run from spike/: lake env lean tools/Tower.lean
import Mathlib.NumberTheory.Bertrand
open Lean

def depsOf (ci : ConstantInfo) (proofs : Bool) : Array Name :=
  let t := ci.type.getUsedConstants
  let v := match ci with
    | .thmInfo _ => if proofs then ((ci.value? (allowOpaque := true)).map (·.getUsedConstants) |>.getD #[]) else #[]
    | _ => ((ci.value? (allowOpaque := true)).map (·.getUsedConstants) |>.getD #[])
  t ++ v

def tower (env : Environment) (root : Name) (proofs : Bool) : IO Unit := do
  -- iterative DFS post-order
  let mut state : Std.HashMap Name Nat := {}      -- 1 = open, 2 = done
  let mut depth : Std.HashMap Name Nat := {}
  let mut stack : Array (Name × Bool) := #[(root, false)]
  let mut nThm := 0; let mut nDef := 0; let mut nOther := 0
  let mut axioms : Array Name := #[]
  let mut areas : Std.HashMap String Nat := {}
  while !stack.isEmpty do
    let (n, expanded) := stack.back!
    stack := stack.pop
    match env.find? n with
    | none => pure ()
    | some ci =>
      if expanded then
        let mut d := 0
        for x in depsOf ci proofs do
          d := max d (depth.getD x 0)
        depth := depth.insert n (d + 1)
        state := state.insert n 2
      else if state.contains n then pure ()
      else
        state := state.insert n 1
        match ci with
        | .thmInfo _ => nThm := nThm + 1
        | .defnInfo _ => nDef := nDef + 1
        | .axiomInfo _ => axioms := axioms.push n
        | _ => nOther := nOther + 1
        let modName := match env.getModuleIdxFor? n with
          | some i => env.header.moduleNames[i.toNat]!
          | none => `thisFile
        let comps := modName.components.map toString
        let area := match comps with
          | "Mathlib" :: a :: _ => "Mathlib." ++ a
          | a :: _ => a
          | [] => "?"
        areas := areas.insert area (areas.getD area 0 + 1)
        stack := stack.push (n, true)
        for x in depsOf ci proofs do
          if !state.contains x then stack := stack.push (x, false)
  let total := state.size
  let sorted := areas.toArray.qsort (fun a b => a.2 > b.2)
  IO.println s!"{root} proofs={proofs}: total {total}, theorems {nThm}, definitions {nDef}, other {nOther}, axioms {axioms}, layers {depth.getD root 0}"
  IO.println s!"  areas: {sorted.toList.take 16}"

#eval show CoreM Unit from do
  let env ← getEnv
  for r in [`Nat.exists_prime_lt_and_le_two_mul, `Nat.exists_infinite_primes] do
    tower env r true
    tower env r false
