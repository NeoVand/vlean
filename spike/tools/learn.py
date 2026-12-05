#!/usr/bin/env python3
"""Extract the tutorial "Learn to read Lean": the chapters in Learn/, written for vlean.

Usage (from spike/, toolchain on PATH):  python3 tools/learn.py [slug ...]
Writes ../app/static/data/learn/<slug>.json and index.json there.

A chapter is one Lean file. Its prose is in its module docs (`/-! ... -/`, Markdown), its
examples are real declarations, and Lean checks all of it: a chapter with an error is not
written. The lines before the first module doc (a header comment and the import) are not
part of the chapter's text; `textFrom` in the index is the line the text begins on.
"""
import json, os, subprocess, sys, time

OUT = os.environ.get("VLEAN_LEARN_OUT", "../app/static/data/learn")
# number, slug, file, title, one sentence on what the chapter is about
CHAPTERS = [
    (1, "why-lean", "Learn/C01_WhyLean.lean", "Why Lean",
     "What it means for a computer to check a proof, and why people care."),
    (2, "a-first-theorem", "Learn/C02_AFirstTheorem.lean", "A first theorem",
     "Its name, its statement, its proof."),
    (3, "known-and-left-to-prove", "Learn/C03_KnownAndLeftToProve.lean",
     "What is known and what is left to prove",
     "How a proof moves, with exact, intro and apply."),
    (4, "rewriting-and-calculating", "Learn/C04_RewritingAndCalculating.lean",
     "Rewriting and calculating",
     "Replacing equals by equals with rw, chains with calc, and the words that calculate."),
    (5, "the-words-of-logic", "Learn/C05_TheWordsOfLogic.lean",
     "And, or, there exists, for all",
     "The words of logic: how a proof uses each one, and how it proves each one."),
    (6, "facts-along-the-way", "Learn/C06_FactsAlongTheWay.lean",
     "Facts along the way, and proof by contradiction",
     "have, not, by_contra and contradiction."),
    (7, "induction", "Learn/C07_Induction.lean", "Induction",
     "Proving something for every number, and definitions that go step by step."),
    (8, "one-expression", "Learn/C08_OneExpression.lean",
     "Proofs written as one expression",
     "Facts given what they need, the dot, the blank, fun and the pointed brackets."),
    (9, "the-library", "Learn/C09_TheLibrary.lean",
     "The library, and how to read its names",
     "How facts are named, and the three kinds of brackets in a statement."),
    (10, "euclid-line-by-line", "Learn/C10_EuclidLineByLine.lean",
     "A real proof, line by line: Euclid's theorem",
     "The library's own proof that the prime numbers never run out, read twice."),
]
# Chapters that are written and checked by Lean but held back from the contents: the reading
# beside them is not yet right (design/side-by-side.md, "How the teaching is made"). Their
# data is written, for the reader's tests, and the index lists them as planned.
# None today: chapters 8 to 10 were held until the reading said what each part of a
# one-expression proof proves (2026-12-05).
HELD = []
# What the contents lists as still to come: today, exactly the chapters held back.
PLANNED = [(n, t) for n, _, _, t, _ in HELD]


def text_from(path):
    """The 1-based line of the first module doc."""
    with open(path, encoding="utf-8") as f:
        for i, line in enumerate(f, 1):
            if line.startswith("/-!"):
                return i
    raise SystemExit(f"{path}: no module doc")


def main():
    want = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    binary = os.environ.get("VLEAN_EXTRACT_BIN") or ".lake/build/bin/extract"
    entries = []
    for number, slug, file, title, about in CHAPTERS + HELD:
        out = os.path.join(OUT, slug + ".json")
        if not want or slug in want:
            t = time.time()
            r = subprocess.run(["lake", "env", binary, file, out], capture_output=True, text=True)
            if r.returncode != 0:
                sys.stderr.write(r.stdout[-2000:] + r.stderr[-2000:])
                raise SystemExit(f"{file}: Lean reported an error; nothing written for it")
            print(f"{slug}: {time.time() - t:.1f} s")
        if (number, slug, file, title, about) in HELD:
            continue
        with open(out, encoding="utf-8") as f:
            data = json.load(f)
        entries.append({
            "number": number,
            "slug": slug,
            "title": title,
            "about": about,
            "file": "spike/" + file,
            "json": slug + ".json",
            "textFrom": text_from(file),
            "declarations": len(data.get("declarations", [])),
            "errors": sum(1 for m in data.get("messages", []) if m.get("severity") == "error"),
            "bytes": os.path.getsize(out),
        })
    index = {
        "title": "Learn to read Lean",
        "licence": "MIT",
        "leanVersion": data.get("leanVersion"),
        "chapters": entries,
        "planned": [{"number": n, "title": t} for n, t in PLANNED],
    }
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"wrote {OUT}/index.json: {len(entries)} chapters, {len(PLANNED)} planned")


if __name__ == "__main__":
    main()
