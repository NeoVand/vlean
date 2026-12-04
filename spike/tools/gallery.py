#!/usr/bin/env python3
"""Extract the welcome-page gallery: famous proofs from Mathlib, Archive and Counterexamples.

Usage (from spike/, toolchain on PATH):  python3 tools/gallery.py [slug ...]
Writes ../app/static/data/gallery/<slug>.json (with --tower and --decl) and index.json there:
the app reads the gallery from that folder, so it is kept in one place only.
A JSON over 5 MB is moved to $VLEAN_SCRATCH (if set) instead and marked in the index.
"""
import json, os, subprocess, sys, time

M = ".lake/packages/mathlib/"
OUT = "../app/static/data/gallery"
# slug, title, file, declarations (empty: the whole file), note
GALLERY = [
    ("cantor", "Cantor's theorem", "Mathlib/Logic/Function/Basic.lean",
     ["Function.cantor_surjective"], ""),
    ("infinitely-many-primes", "Infinitely many primes", "Mathlib/Data/Nat/Prime/Infinite.lean",
     ["Nat.exists_infinite_primes"], ""),
    ("sqrt-two-irrational", "The square root of 2 is irrational", "Mathlib/NumberTheory/Real/Irrational.lean",
     ["irrational_sqrt_two", "Nat.Prime.irrational_sqrt", "irrational_sqrt_natCast_iff",
      "irrational_sqrt_ratCast_iff_of_nonneg"],
     "irrational_sqrt_two is one line (simpa using Nat.prime_two.irrational_sqrt), which is one line "
     "(irrational_sqrt_natCast_iff.mpr ...), which rewrites to irrational_sqrt_ratCast_iff_of_nonneg: "
     "the chain down to the first real proof is included"),
    ("gauss-sum", "Sum of the first n numbers", "Mathlib/Algebra/BigOperators/Intervals.lean",
     ["Finset.sum_range_id_mul_two"], ""),
    ("schroeder-bernstein", "Schröder–Bernstein", "Mathlib/SetTheory/Cardinal/SchroederBernstein.lean",
     ["Function.Embedding.schroeder_bernstein", "Function.Embedding.schroeder_bernstein_of_rel"],
     "schroeder_bernstein is a two-line appeal to schroeder_bernstein_of_rel, included"),
    ("fermat-little", "Fermat's little theorem", "Mathlib/FieldTheory/Finite/Basic.lean",
     ["ZMod.pow_card_sub_one_eq_one", "FiniteField.pow_card_sub_one_eq_one"],
     "the ZMod version is a two-line appeal to FiniteField.pow_card_sub_one_eq_one, included"),
    ("wilson", "Wilson's theorem", "Mathlib/NumberTheory/Wilson.lean", ["ZMod.wilsons_lemma"], ""),
    ("two-squares", "Sum of two squares", "Mathlib/NumberTheory/SumTwoSquares.lean",
     ["Nat.Prime.sq_add_sq"],
     "a two-line appeal to GaussianInt.sq_add_sq_of_nat_prime_of_not_irreducible, which is in "
     "another file: see two-squares-gaussian"),
    ("two-squares-gaussian", "Sum of two squares (the Gaussian-integer lemma)",
     "Mathlib/NumberTheory/Zsqrtd/GaussianInt.lean",
     ["GaussianInt.sq_add_sq_of_nat_prime_of_not_irreducible"], "the lemma behind two-squares"),
    ("four-squares", "Lagrange's four squares", "Mathlib/NumberTheory/SumFourSquares.lean",
     ["Nat.sum_four_squares", "Nat.Prime.sum_four_squares"],
     "the prime case Nat.Prime.sum_four_squares carries the work, included"),
    ("bertrand", "Bertrand's postulate", "Mathlib/NumberTheory/Bertrand.lean", [],
     "whole file: Nat.exists_prime_lt_and_le_two_mul and the other results of the file"),
    ("konigsberg", "The bridges of Königsberg", "Archive/Wiedijk100Theorems/Konigsberg.lean", [], "whole file"),
    ("birthday", "The birthday problem", "Archive/Wiedijk100Theorems/BirthdayProblem.lean", [], "whole file"),
    ("imo-1988-q6", "IMO 1988 question 6", "Archive/Imo/Imo1988Q6.lean", [], "whole file"),
    ("sensitivity", "The sensitivity conjecture", "Archive/Sensitivity.lean", [], "whole file"),
    ("vitali", "Vitali covering theorem", "Mathlib/MeasureTheory/Covering/Vitali.lean",
     ["Vitali.exists_disjoint_covering_ae"], ""),
]
LIMIT = 5_000_000


def summary(d):
    steps = d["tacticSteps"]
    G, H = d["goals"], d["hyps"]
    decls = d["declarations"]
    lines = [min(x["range"][0] for x in decls), max(x["range"][3] for x in decls)] if decls else None
    return {
        "lines": lines,
        "seqItems": sum(s["isSeqItem"] for s in steps),
        "tacticNodes": len(steps),
        "termSteps": len(d["termSteps"]),
        "maxHyps": max((len(g["hyps"]) for g in G.values()), default=0),
        "longestGoal": max((len(g["type"]) for g in G.values()), default=0),
        "towers": {x["name"]: {k: {f: x["tower"][k][f] for f in
                                   ("total", "theorems", "definitions", "other", "layers", "axioms")}
                               for k in ("all", "statement")}
                   for x in decls if "tower" in x},
        "declarations": [x["name"] for x in decls],
        "errors": sum(m["severity"] == "error" for m in d["messages"]),
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    idx_path = f"{OUT}/index.json"
    index = {e["slug"]: e for e in json.load(open(idx_path))} if os.path.exists(idx_path) else {}
    want = sys.argv[1:]
    for slug, title, path, decls, note in GALLERY:
        if want and slug not in want:
            continue
        out = f"{OUT}/{slug}.json"
        cmd = ["lake", "exe", "extract", M + path, out, "--tower"]
        for n in decls:
            cmd += ["--decl", n]
        t0 = time.time()
        r = subprocess.run(cmd, capture_output=True, text=True)
        secs = round(time.time() - t0, 1)
        print(slug, secs, "s", r.stderr.strip().splitlines()[-1:] if r.stderr else "", flush=True)
        if r.returncode not in (0, 2) or not os.path.exists(out):
            index[slug] = {"slug": slug, "title": title, "file": path, "names": decls,
                           "failed": r.stderr[-2000:]}
            continue
        size = os.path.getsize(out)
        s = summary(json.load(open(out)))
        e = {"slug": slug, "title": title, "names": decls or s["declarations"],
             "file": path, "lineRange": s["lines"], "seqItems": s["seqItems"],
             "tacticNodes": s["tacticNodes"], "termSteps": s["termSteps"],
             "maxHyps": s["maxHyps"], "longestGoalChars": s["longestGoal"],
             "tower": s["towers"], "errors": s["errors"],
             "seconds": secs, "bytes": size, "note": note}
        if size > LIMIT:
            dest = os.environ.get("VLEAN_SCRATCH")
            if dest:
                os.replace(out, os.path.join(dest, f"{slug}.json"))
            e["omitted"] = "over 5 MB, not kept in the gallery folder"
        index[slug] = e
        order = [g[0] for g in GALLERY]
        json.dump(sorted(index.values(), key=lambda e: order.index(e["slug"])),
                  open(idx_path, "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
