#!/usr/bin/env python3
"""Extract the welcome-page gallery: famous proofs from Mathlib, Archive and Counterexamples.

Usage (from spike/, toolchain on PATH):  python3 tools/gallery.py [slug ...]
Writes ../app/static/data/gallery/<slug>.json (with --tower and --decl) and index.json there:
the app reads the gallery from that folder, so it is kept in one place only.
A JSON over the limit below (what is sent, compressed) is moved to $VLEAN_SCRATCH (if set)
instead and marked in the index.
"""
import json
import gzip, shutil, os, re, subprocess, sys, time
import yaml

M = ".lake/packages/mathlib/"
OUT = os.environ.get("VLEAN_GALLERY_OUT", "../app/static/data/gallery")
HUNDRED = M + "docs/100.yaml"
# slug, file, declarations (empty: the whole file), note. Titles come from sources, see `title_of`.
GALLERY = [
    ("cantor", "Mathlib/Logic/Function/Basic.lean",
     ["Function.cantor_surjective"], ""),
    ("infinitely-many-primes", "Mathlib/Data/Nat/Prime/Infinite.lean",
     ["Nat.exists_infinite_primes"], ""),
    ("sqrt-two-irrational", "Mathlib/NumberTheory/Real/Irrational.lean",
     ["irrational_sqrt_two", "Nat.Prime.irrational_sqrt", "irrational_sqrt_natCast_iff",
      "irrational_sqrt_ratCast_iff_of_nonneg"],
     "irrational_sqrt_two is one line (simpa using Nat.prime_two.irrational_sqrt), which is one line "
     "(irrational_sqrt_natCast_iff.mpr ...), which rewrites to irrational_sqrt_ratCast_iff_of_nonneg: "
     "the chain down to the first real proof is included"),
    ("gauss-sum", "Mathlib/Algebra/BigOperators/Intervals.lean",
     ["Finset.sum_range_id", "Finset.sum_range_id_mul_two"],
     "Finset.sum_range_id (the 100-theorems entry) is one line from sum_range_id_mul_two, included"),
    ("schroeder-bernstein", "Mathlib/SetTheory/Cardinal/SchroederBernstein.lean",
     ["Function.Embedding.schroeder_bernstein", "Function.Embedding.schroeder_bernstein_of_rel"],
     "schroeder_bernstein is a two-line appeal to schroeder_bernstein_of_rel, included"),
    ("fermat-little", "Mathlib/FieldTheory/Finite/Basic.lean",
     ["ZMod.pow_card_sub_one_eq_one", "FiniteField.pow_card_sub_one_eq_one"],
     "the ZMod version is a two-line appeal to FiniteField.pow_card_sub_one_eq_one, included"),
    ("wilson", "Mathlib/NumberTheory/Wilson.lean", ["ZMod.wilsons_lemma"], ""),
    ("two-squares", "Mathlib/NumberTheory/SumTwoSquares.lean",
     ["Nat.Prime.sq_add_sq"],
     "a two-line appeal to GaussianInt.sq_add_sq_of_nat_prime_of_not_irreducible, which is in "
     "another file (Mathlib/NumberTheory/Zsqrtd/GaussianInt.lean)"),
    ("four-squares", "Mathlib/NumberTheory/SumFourSquares.lean",
     ["Nat.sum_four_squares", "Nat.Prime.sum_four_squares"],
     "the prime case Nat.Prime.sum_four_squares carries the work, included"),
    ("bertrand", "Mathlib/NumberTheory/Bertrand.lean", [],
     "whole file: Nat.exists_prime_lt_and_le_two_mul and the other results of the file"),
    ("konigsberg", "Archive/Wiedijk100Theorems/Konigsberg.lean", [], "whole file"),
    ("birthday", "Archive/Wiedijk100Theorems/BirthdayProblem.lean", [], "whole file"),
    ("imo-1988-q6", "Archive/Imo/Imo1988Q6.lean", [], "whole file"),
    ("sensitivity", "Archive/Sensitivity.lean", [], "whole file"),
    ("vitali", "Mathlib/MeasureTheory/Covering/Vitali.lean",
     ["Vitali.exists_disjoint_covering_ae"], ""),
]
# A file is moved out of the gallery folder (and out of the reader's shelf) when what the site
# sends for it is too much: the site serves its data compressed, so the cost to a reader (on a
# phone, too) is the gzip size, here measured with Python's gzip at level 6. sensitivity.json is
# 5.06 MB raw and goes out as about 465 KB. LIMIT bounds that; LIMIT_RAW only bounds what the
# browser must parse once it has the file. (History: a raw 5 MB limit, raised to 6 MB on
# 2026-12-04, then replaced by these two in round 11, when sensitivity passed 6 MB raw at 567 KB
# sent.)
LIMIT = 1_000_000        # gzip bytes
LIMIT_RAW = 10_000_000   # raw bytes


def gzip_size(path):
    """The bytes sent for a file: its gzip size at level 6."""
    with open(path, "rb") as f:
        return len(gzip.compress(f.read(), compresslevel=6))


# An entry listing declarations whose file has at most this many lines is extracted whole
# (round 10: infinitely-many-primes 57, wilson 132, schroeder-bernstein 158)
WHOLE_LINES = 160
# Main declaration of a whole-file entry that the 100-theorems page does not name (see `main_of`)
MAIN = {"imo-1988-q6": "imo1988_q6", "sensitivity": "Sensitivity.huang_degree_theorem"}


def main_of(slug, d, hundred, decls):
    """(main declaration, mainSource): the declaration the title names.
    "100":       the 100-theorems page names it (if it names several, the first it lists);
    "100-alias": the page names an `alias` of a declaration of the entry: that declaration;
    "first":     the first of the entry's selected declarations (`--decl`), its headline;
    "chosen":    a whole-file entry, chosen by hand in MAIN."""
    names = [x["name"] for x in d["declarations"]]
    listed = sorted((hundred[n][2], n) for n in names if n in hundred)
    if listed:
        n = listed[0][1]
        x = next(x for x in d["declarations"] if x["name"] == n)
        src = d["source"].encode()[x["range"][2]:x["range"][5]].decode()
        m = re.match(r"\s*alias\s+\S+\s*:=\s*(\S+)", src)
        if m:
            tgt = [y for y in names if y == m.group(1) or y.endswith("." + m.group(1))]
            if tgt:
                return tgt[0], "100-alias"
        return n, "100"
    if decls:
        return decls[0], "first"
    if slug in MAIN:
        return MAIN[slug], "chosen"
    return None, None


def hundred_list():
    """Freek Wiedijk's 100 theorems as tracked by Mathlib: {declaration name: (number, title)}."""
    out = {}
    for num, e in yaml.safe_load(open(HUNDRED)).items():
        names = ([e["decl"]] if "decl" in e else []) + list(e.get("decls") or [])
        for i, n in enumerate(names):
            out[n] = (num, e["title"], i)
    return out


def title_of(d, hundred, main=None):
    """(title, source, number), about the theorem rather than the file: the 100-theorems title
    of a declaration of the entry; else the bold lead of the main declaration's docstring
    (`**Fermat's Little Theorem**: ...`, the text between the first pair of `**`); else the
    first heading of the file's module documentation; else the main declaration's name."""
    for x in d["declarations"]:
        if x["name"] in hundred:
            num, t, _ = hundred[x["name"]]
            return t, "100", num
    mains = [x for x in d["declarations"] if x["name"] == main] or d["declarations"][:1]
    for x in mains:
        m = re.search(r"\*\*(.+?)\*\*", x.get("doc") or "", re.S)
        if m:
            return " ".join(m.group(1).split()), "docstring", None
    for c in d["comments"]:
        if c["kind"] == "moduleDoc":
            for line in c["text"].splitlines():
                m = re.match(r"\s*#+\s+(.*\S)", line)
                if m:
                    return m.group(1), "moduleDoc", None
    return (mains[0]["name"] if mains else "?"), "name", None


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
    hundred = hundred_list()
    # entries no longer in the list leave the index and the folder
    for slug in [k for k in index if k not in {g[0] for g in GALLERY}]:
        del index[slug]
        if os.path.exists(f"{OUT}/{slug}.json"):
            os.remove(f"{OUT}/{slug}.json")
    for slug, path, decls, note in GALLERY:
        if want and slug not in want:
            continue
        out = f"{OUT}/{slug}.json"
        # VLEAN_EXTRACT_BIN: a fixed copy of the extractor (so that editing Extract.lean while a
        # run goes on does not rebuild it in the middle); run through `lake env` for LEAN_PATH
        BIN = os.environ.get("VLEAN_EXTRACT_BIN")
        cmd = (["lake", "env", BIN] if BIN else ["lake", "exe", "extract"]) + [M + path, out, "--tower"]
        # a small file is read whole (the page shows the whole file, open); the index keeps
        # `main` and `names` from the declarations listed, so the page knows what it is about
        whole = bool(decls) and sum(1 for _ in open(M + path, encoding="utf-8")) <= WHOLE_LINES
        for n in ([] if whole else decls):
            cmd += ["--decl", n]
        t0 = time.time()
        r = subprocess.run(cmd, capture_output=True, text=True)
        secs = round(time.time() - t0, 1)
        print(slug, secs, "s", r.stderr.strip().splitlines()[-1:] if r.stderr else "", flush=True)
        if r.returncode not in (0, 2) or not os.path.exists(out):
            index[slug] = {"slug": slug, "file": path, "names": decls,
                           "failed": r.stderr[-2000:]}
            continue
        size = os.path.getsize(out)
        sent = gzip_size(out)
        d = json.load(open(out))
        s = summary(d)
        # main and title from the listed declarations, as when the entry was extracted with --decl
        dsel = {**d, "declarations": [x for x in d["declarations"] if x["name"] in decls]} if whole else d
        main, main_src = main_of(slug, dsel, hundred, decls)
        title, source, num = title_of(dsel, hundred, main)
        e = {"slug": slug, "title": title, "titleSource": source, **({"hundred": num} if num else {}),
             "main": main, "mainSource": main_src,
             "names": decls or s["declarations"],
             "file": path, "lineRange": s["lines"], "seqItems": s["seqItems"],
             "tacticNodes": s["tacticNodes"], "termSteps": s["termSteps"],
             "maxHyps": s["maxHyps"], "longestGoalChars": s["longestGoal"],
             "tower": s["towers"], "errors": s["errors"],
             "seconds": secs, "bytes": size, "sent": sent, "note": note,
             **({"extractedWhole": True} if whole else {})}
        if sent > LIMIT or size > LIMIT_RAW:
            dest = os.environ.get("VLEAN_SCRATCH")
            if dest:
                os.replace(out, os.path.join(dest, f"{slug}.json"))
            e["omitted"] = (f"over {LIMIT // 1_000_000} MB compressed or {LIMIT_RAW // 1_000_000} MB raw,"
                            " not kept in the gallery folder")
        index[slug] = e
        order = [g[0] for g in GALLERY]
        json.dump(sorted(index.values(), key=lambda e: order.index(e["slug"])),
                  open(idx_path, "w"), ensure_ascii=False, indent=1)


# ---------------------------------------------------------------------------------------------
# Second shelf: Mathematics in Lean (Avigad, Massot), code under Apache 2.0, text CC BY 4.0.
# Usage:  VLEAN_MIL_REPO=/path/to/mathematics_in_lean python3 tools/gallery.py --mil
# The repository is a plain clone (no script of it is run); MIL/Common.lean, which every
# section imports, is compiled with our toolchain into $VLEAN_MIL_BUILD.
MIL_OUT = os.environ.get("VLEAN_MIL_OUT", "../app/static/data/books/mil")
MIL_URL = "https://github.com/leanprover-community/mathematics_in_lean"
# slug, chapter directory, section file stem (MIL/<chapter>/<stem>.lean and
# MIL/<chapter>/solutions/Solutions_<stem>.lean), small to large
MIL = [
    ("sets-and-functions-schroeder-bernstein", "C04_Sets_and_Functions", "S03_The_Schroeder_Bernstein_Theorem"),
    ("logic-sequences-and-convergence", "C03_Logic", "S06_Sequences_and_Convergence"),
    ("number-theory-irrational-roots", "C05_Elementary_Number_Theory", "S01_Irrational_Roots"),
    ("basics-using-theorems-and-lemmas", "C02_Basics", "S03_Using_Theorems_and_Lemmas"),
    ("discrete-inductive-types", "C06_Discrete_Mathematics", "S03_Inductive_Structures"),
    ("logic-implication-and-universal-quantifier", "C03_Logic", "S01_Implication_and_the_Universal_Quantifier"),
    ("sets-and-functions-functions", "C04_Sets_and_Functions", "S02_Functions"),
    ("number-theory-infinitely-many-primes", "C05_Elementary_Number_Theory", "S03_Infinitely_Many_Primes"),
    ("sets-and-functions-sets", "C04_Sets_and_Functions", "S01_Sets"),
]


def mil_titles(repo):
    """{"3.6": (chapter title, section title)} from the book's HTML headings."""
    import html as H
    out = {}
    for f in sorted(os.listdir(f"{repo}/html")):
        if not re.match(r"C\d\d_.*\.html$", f):
            continue
        s = open(f"{repo}/html/{f}", encoding="utf-8").read()
        chap = None
        for m in re.finditer(r'<h([12])><span class="section-number">([0-9.]+) </span>(.*?)<a', s):
            t = " ".join(H.unescape(re.sub("<[^>]+>", "", m.group(3))).split())
            num = m.group(2).rstrip(".")
            if m.group(1) == "1":
                chap = t
            else:
                out[num] = (chap, t)
    return out


def match_solutions(main, sol):
    """Exercise (a declaration of the main file that uses sorry) -> its solution: the declaration
    of the solutions file with the same name, else the next unused one with the same statement."""
    used, out = set(), {}
    sd = sol["declarations"]
    for x in main["declarations"]:
        if not x.get("sorry"):
            continue
        cand = [y for y in sd if y["name"] == x["name"] and x["kind"] != "example"]
        cand = cand or [y for y in sd if y["type"] == x["type"] and y["name"] not in used]
        if cand:
            used.add(cand[0]["name"]); out[x["name"]] = cand[0]["name"]
    return out


def main_mil():
    repo = os.environ["VLEAN_MIL_REPO"]
    build = os.environ.get("VLEAN_MIL_BUILD", repo.rstrip("/") + "-build")
    global MIL_OUT
    MIL_OUT = os.path.abspath(MIL_OUT)
    os.makedirs(MIL_OUT, exist_ok=True)
    commit = subprocess.run(["git", "-C", repo, "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    toolchain = open(f"{repo}/lean-toolchain").read().strip()
    lp = subprocess.run(["lake", "env", "printenv", "LEAN_PATH"], capture_output=True, text=True).stdout.strip()
    env = dict(os.environ, LEAN_PATH=build + ":" + lp)
    lean = subprocess.run(["elan", "which", "lean"], capture_output=True, text=True).stdout.strip()
    common = f"{build}/MIL/Common.olean"
    if not os.path.exists(common):
        os.makedirs(os.path.dirname(common), exist_ok=True)
        subprocess.run([lean, "-R", repo, "-o", common, f"{repo}/MIL/Common.lean"], env=env, check=True)
    titles = mil_titles(repo)
    entries = []
    for slug, chap, stem in MIL:
        num = f"{int(chap[1:3])}.{int(stem[1:3])}"
        chapter, section = titles.get(num, (None, None))
        files = {"text": f"MIL/{chap}/{stem}.lean", "solutions": f"MIL/{chap}/solutions/Solutions_{stem}.lean"}
        parts, e = {}, {"slug": slug, "chapter": num.split(".")[0], "chapterTitle": chapter,
                        "section": num, "title": section, "titleSource": "bookHtml"}
        for role, rel in files.items():
            out = f"{MIL_OUT}/{slug}{'' if role == 'text' else '.solutions'}.json"
            t0 = time.time()
            # run from the clone, so that `file` in the JSON is the path inside the book
            r = subprocess.run([os.environ.get("VLEAN_EXTRACT_BIN") or os.path.abspath(".lake/build/bin/extract"), rel, os.path.abspath(out),
                                "--tower"], cwd=repo, env=env, capture_output=True, text=True)
            secs = round(time.time() - t0, 1)
            print(slug, role, secs, "s", r.stderr.strip().splitlines()[-1:] if r.stderr else "", flush=True)
            if r.returncode not in (0, 2) or not os.path.exists(out):
                e.setdefault("failed", {})[role] = r.stderr[-2000:]
                continue
            d = json.load(open(out))
            parts[role] = d
            s = summary(d)
            ds = d["declarations"]
            e.setdefault("files", {})[role] = {
                "file": rel, "json": os.path.basename(out),
                "declarations": len(ds), "examples": sum(x["kind"] == "example" for x in ds),
                "withSorry": sum(bool(x.get("sorry")) for x in ds),
                "lines": len(d["source"].splitlines()), "seqItems": s["seqItems"],
                "tacticNodes": s["tacticNodes"], "termSteps": s["termSteps"],
                "maxHyps": s["maxHyps"], "errors": s["errors"], "seconds": secs,
                "bytes": os.path.getsize(out), "sent": gzip_size(out)}
        if "text" in parts and "solutions" in parts:
            e["exerciseSolutions"] = match_solutions(parts["text"], parts["solutions"])
        entries.append(e)
    index = {"book": "Mathematics in Lean", "authors": ["Jeremy Avigad", "Patrick Massot"],
             "codeLicense": "Apache-2.0", "textLicense": "CC-BY-4.0",
             "repository": MIL_URL, "commit": commit, "leanToolchain": toolchain,
             "extractedWith": "Lean v4.36.0, Mathlib v4.36.0 (vlean spike/)",
             "entries": entries}
    json.dump(index, open(f"{MIL_OUT}/index.json", "w"), ensure_ascii=False, indent=1)
    # Apache 2.0, section 4: a copy of the licence, attribution, and a statement of what was
    # changed. The upstream repository has no NOTICE file of its own.
    shutil.copyfile(f"{repo}/LICENSE", f"{MIL_OUT}/LICENSE")
    open(f"{MIL_OUT}/NOTICE", "w").write(MIL_NOTICE.format(url=MIL_URL, commit=commit, toolchain=toolchain))


MIL_NOTICE = """Mathematics in Lean
Jeremy Avigad, Patrick Massot
Copyright 2020-2025 Jeremy Avigad, Patrick Massot

This folder contains data derived from the Lean source files of "Mathematics in Lean",
{url}
at commit {commit} ({toolchain}).

The Lean code of Mathematics in Lean is licensed under the Apache License, Version 2.0.
A copy of the licence is in the file LICENSE in this folder, copied unchanged from the
repository above; it is also at http://www.apache.org/licenses/LICENSE-2.0.
The book's text is licensed separately, under CC BY 4.0; it is not included here.

What is here, and what was changed. Each <slug>.json and <slug>.solutions.json holds the
complete, unmodified text of one Lean source file of the book (MIL/<chapter>/<section>.lean,
or its file in MIL/<chapter>/solutions/), in the field "source", together with data that
vlean computed from it: the goals, hypotheses, steps and terms that Lean reports when it
elaborates the file. The files were elaborated with Lean v4.36.0 and Mathlib v4.36.0, not
the versions the book states; no source file was edited. index.json lists the files, with
section titles taken from the book's HTML pages. The derived data and index.json were made by
vlean (https://github.com/NeoVand/vlean, spike/tools/gallery.py); they are not part of
Mathematics in Lean and are not endorsed by its authors.

The copyright line above is the one the book's HTML pages carry ("© Copyright 2020-2025,
Jeremy Avigad, Patrick Massot"). The repository has no NOTICE file of its own.
"""


if __name__ == "__main__":
    if sys.argv[1:2] == ["--mil"]:
        main_mil()
    else:
        main()
