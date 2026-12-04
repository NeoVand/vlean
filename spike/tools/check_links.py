#!/usr/bin/env python3
"""Sanity checks that ids in an extractor JSON (schema vlean-spike/3) link up.
Usage: python3 tools/check_links.py out/X.json
Given a gallery index.json (a list), checks the index instead: each entry's `main` is one of
its `names`, with a `mainSource` from the known list, and a "100" main is on the 100 list."""
import json, sys
from collections import defaultdict

d = json.load(open(sys.argv[1]))
if isinstance(d, list):
    MAIN_SOURCES = {"100", "100-alias", "first", "chosen"}
    bad = [e["slug"] for e in d if "failed" not in e and (e.get("main") not in e["names"]
           or e.get("mainSource") not in MAIN_SOURCES
           or (e["mainSource"].startswith("100") and e.get("titleSource") != "100"))]
    print(f"index entries: {len(d)}; main missing, unknown source or inconsistent: {len(bad)} {bad}")
    sys.exit(1 if bad else 0)
if isinstance(d, dict) and "entries" in d and "goals" not in d:   # a book's index (books/mil)
    bad = [e for e in d["entries"] if not isinstance(e, dict)]
    print(f"book index: {len(d['entries'])} entries; malformed: {len(bad)}")
    sys.exit(1 if bad else 0)
G, H, A = d["goals"], d["hyps"], d["anatomies"]
steps = d["tacticSteps"]; byid = {s["id"]: s for s in steps}
base = lambda k: k.split("#")[0]          # goal key -> mvar id
problems = 0

# 0. Every reference resolves.
missing = [(s["id"], k) for s in steps for k in s["goalsBefore"] + s["goalsAfter"] if k not in G]
missing += [(k, f) for k, g in G.items() for f in g["hyps"] if f not in H]
missing += [(t["id"], f) for t in d["termSteps"] for f in t["ctx"] if f not in H]
missing += [(s["id"], i) for s in steps for i in s["anatomy"] if i >= len(A)]
print(f"dangling references: {len(missing)}"); problems += len(missing)

# 1. Sequential composition inside a tactic sequence.
kids = defaultdict(list)
for s in steps:
    if s["parentTacticId"] is not None: kids[s["parentTacticId"]].append(s)
ok = bad = 0
for p, cs in kids.items():
    if byid[p]["kind"] != "Lean.Parser.Tactic.tacticSeq1Indented": continue
    for a, b in zip(cs, cs[1:]):
        if [base(k) for k in a["goalsAfter"]] == [base(k) for k in b["goalsBefore"]]: ok += 1
        else: bad += 1
print(f"sequence links: {ok} ok, {bad} mismatched"); problems += bad

# 2. Goal variants: same mvar rendered differently (expected only for case-tag changes).
var = defaultdict(list)
for k, g in G.items(): var[base(k)].append(g)
kinds = defaultdict(int)
for m, gs in var.items():
    for g in gs[1:]:
        diff = tuple(sorted(f for f in set(g) | set(gs[0]) if g.get(f) != gs[0].get(f)))
        kinds[diff] += 1
print(f"goals: {len(var)} mvars, {len(G)} renderings; variant differences: {dict(kinds) or 'none'}")

# 3. Hypothesis overrides: which fields differ from the table entry.
ov = defaultdict(int)
for g in list(G.values()) + [{"hypOverrides": t.get("ctxOverrides", [])} for t in d["termSteps"]]:
    for o in g.get("hypOverrides", []):
        ov["userName only" if "userName" in o else "full"] += 1
print(f"hyps: {len(H)}; stored overrides: {dict(ov) or 'none'}")

# 4. An assigned goal is not worked on again outside the assigning step's subtree, unless the
#    assigning step is an attempt Lean backtracked out of (`discarded`: a failed `first` branch).
def ancestors(s):
    out = set()
    while s["parentTacticId"] is not None:
        out.add(s["parentTacticId"]); s = byid[s["parentTacticId"]]
    return out
anc = {s["id"]: ancestors(s) for s in steps}
viol = 0; ndisc = sum(1 for x in steps if x.get("discarded"))
for x in steps:
    if x.get("discarded"): continue
    for m in x["assigned"]:
        for s in steps:
            if s["id"] > x["id"] and x["id"] not in anc[s["id"]] and any(base(k) == m for k in s["goalsBefore"]):
                viol += 1
print(f"assigned goals reappearing later outside the assigning step's subtree: {viol} "
      f"(discarded attempts skipped: {ndisc} steps)"); problems += viol

# 5. usedFVars of each tactic anatomy are hypotheses of the assigned goal's context.
exc = defaultdict(int); total = 0
for s in steps:
    for i in s["anatomy"]:
        a = A[i]
        key = next(k for k in s["goalsBefore"] if base(k) == a["goal"])
        ctx = set(G[key]["hyps"])
        for f in a["usedFVars"]:
            total += 1
            if f not in ctx: exc[(s["kind"], f in H)] += 1
print(f"usedFVars outside the assigned goal's context: {sum(exc.values())} of {total} {dict(exc) if exc else ''}")
problems += sum(exc.values())

# 6. newGoal arguments refer to produced goals; hyp arguments to the goal's context.
def walk_args(args):
    for x in args:
        yield x
        yield from walk_args(x.get("args", []))
        if "body" in x: yield from walk_args(x["body"].get("args", []))
badref = 0
for s in steps:
    for i in s["anatomy"]:
        a = A[i]; key = next(k for k in s["goalsBefore"] if base(k) == a["goal"]); ctx = set(G[key]["hyps"])
        for x in walk_args(a["args"]):
            if x["kind"] == "newGoal" and x["ref"] not in s["produced"]: badref += 1
            if x["kind"] == "hyp" and x["ref"] not in ctx: badref += 1
print(f"anatomy arguments with a bad newGoal/hyp reference: {badref}"); problems += badref

# 7. replaces: old fvar in some before-goal context; new fvar in some after-goal context, or
#    (links read off the step's term: a `cases … with` branch) in a goal of the step's subtree;
#    the old fvar is gone from that goal.
sub = defaultdict(set)                     # step id -> goal keys of its strict descendants
for s in sorted(steps, key=lambda s: -s["id"]):
    p = s["parentTacticId"]
    if p is not None: sub[p] |= sub[s["id"]] | set(s["goalsBefore"]) | set(s["goalsAfter"])
rp = defaultdict(int); rbad = 0
for s in steps:
    bctx = {f for k in s["goalsBefore"] for f in G[k]["hyps"]}
    actx = {f for k in s["goalsAfter"] for f in G[k]["hyps"]}
    for r in s["replaces"]:
        rp[(r["basis"], r["heuristic"])] += 1
        if r["oldFVar"] not in bctx: rbad += 1; continue
        if r["newFVar"] in actx: continue
        homes = [k for k in sub[s["id"]] if r["newFVar"] in G[k]["hyps"]]
        if not homes or any(r["oldFVar"] in G[k]["hyps"] for k in homes): rbad += 1
print(f"replaces links by basis: {dict(rp) or 'none'}; inconsistent: {rbad}"); problems += rbad

# 7b. Direct uses: directFVars are hypotheses of the step's goals; namedFVars among them.
dbad = nd = nn = 0
for s in steps:
    ctx = {f for k in s["goalsBefore"] for f in G[k]["hyps"]}
    nd += len(s["directFVars"]); nn += len(s["namedFVars"])
    dbad += sum(1 for f in s["directFVars"] if f not in ctx)
    dbad += sum(1 for f in s["namedFVars"] if f not in s["directFVars"])
print(f"direct uses: {nd}, named {nn}, silent {nd - nn}; bad: {dbad}"); problems += dbad

# 8. Reader-level flags.
items = sum(s["isSeqItem"] for s in steps); cont = sum(s["isContainer"] for s in steps)
print(f"isSeqItem: {items} of {len(steps)} nodes; isContainer: {cont}")
# 9. Typed spans (schema 3): inside the text; fvar refs are hypotheses of that context;
#    const refs and heads are in the constants table.
C = d["constants"]
tb = tref = tconst = ntm = 0
def check_terms(terms, text, ctx):
    global tb, tref, tconst, ntm
    n = len(text)
    for t in terms or []:
        ntm += 1
        if not (0 <= t["s"] < t["e"] <= n): tb += 1
        if t["k"] == "fvar" and t["ref"] not in ctx: tref += 1
        if t["k"] == "const" and t["ref"] not in C: tconst += 1
        if t["k"] == "sub" and "head" in t and t["head"] not in C: tconst += 1
        if "impl" in t and t["impl"] not in C: tconst += 1
for g in G.values():
    ctx = set(g["hyps"])
    check_terms(g.get("targetTerms"), g.get("targetTermsText", g["type"]), ctx)
    for f in g["hyps"]:
        h = H[f]
        check_terms(h.get("typeTerms"), h.get("typeTermsText", h["type"]), ctx)
        if "value" in h: check_terms(h.get("valueTerms"), h.get("valueTermsText", h["value"]), ctx)
print(f"typed spans: {ntm}; out of range {tb}, fvar not in context {tref}, constant missing from table {tconst}")
problems += tb + tref + tconst

# 9b. Every constant named in an anatomy (its used constants, its heads at any depth) or a term
#     step's head has an entry in the constants table.
names = set(d["constantNames"])
def heads_of(a):
    if a.get("headKind") == "const": yield a["head"]
    for x in a.get("args", []): yield from heads_of(x)
    if "body" in a: yield from heads_of(a["body"])
for a in A: names |= set(heads_of(a))
names |= {t["headConst"] for t in d["termSteps"] if t.get("headConst")}
named = {n for x in steps + d["termSteps"] + d["declarations"] for n in x.get("namedConstants", [])}
names |= named
cmiss = sorted(names - set(C))
print(f"constants named in anatomies, not in the table: {len(cmiss)} {cmiss[:5]}")
problems += len(cmiss)

# 9c. No auxiliary constant (Lean's `Name.isInternalDetail`: a component starting with `_`,
#     or eq_N / match_N / proof_N / omega_N, or numeric) and no `_private.` prefix where
#     constants are listed.
import re
def internal(n):
    comps = n.split(".")
    if any(c.startswith("_") or c.isdigit() for c in comps): return True
    return re.fullmatch(r"(eq|match|proof|omega)_[0-9_]+", comps[-1]) is not None
listed = set(C) | set(d["constantNames"]) | names
for x in d["declarations"]:
    listed |= set(x["valueConstants"]) | set(x["typeConstants"])
aux = sorted(n for n in listed if internal(n))
print(f"named constants: {len(named)}; auxiliary or private names listed: {len(aux)} {aux[:4]}")
problems += len(aux)

# 10. Constants have a kind; comments slice the source with the right delimiters.
nokind = sum(1 for c in C.values() if not c.get("kind"))
src = d["source"].encode()
delim = {"line": ("--", ""), "block": ("/-", "-/"), "doc": ("/--", "-/"), "moduleDoc": ("/-!", "-/")}
cbad = 0
for c in d.get("comments", []):
    raw = src[c["range"][2]:c["range"][5]].decode()
    o, e = delim[c["kind"]]
    if not (raw.startswith(o) and raw.endswith(e) and raw[len(o):len(raw) - len(e)] == c["text"]): cbad += 1
print(f"constants without kind: {nokind}; comments: {len(d.get('comments', []))}, not matching the source: {cbad}")
problems += nokind + cbad

# 11. Tower profiles (`--tower`): row i counts the constants at layer i, one column per area;
#     the rows sum to `total`, there are `layers` rows, the root alone is in the last one, and
#     each column sums to that area's count.
pbad = npro = 0
for dec in d["declarations"]:
    for t in (dec.get("tower") or {}).values():
        p = t.get("profile")
        if p is None: continue
        npro += 1
        rows = p["rows"]; cols = [sum(r[i] for r in rows) for i in range(len(p["areas"]))]
        if sum(map(sum, rows)) != t["total"] or len(rows) != t["layers"]: pbad += 1
        elif rows and sum(rows[-1]) != 1: pbad += 1
        elif cols != [n for _, n in t["areas"]] or p["areas"] != [a for a, _ in t["areas"]]: pbad += 1
if npro: print(f"tower profiles: {npro}, inconsistent: {pbad}")
problems += pbad

# 11b. The statement placed in the full tower (`statement.inAll.rows`): as many rows as the full
#      profile, its columns; the cells sum to statement.total; the root (alone in the full
#      tower's top row) is there; and every cell is at most the full profile's cell, so the
#      statement nests inside the whole.
nin = ibad = 0
for dec in d["declarations"]:
    tw = dec.get("tower") or {}
    if "all" not in tw or "statement" not in tw: continue
    nin += 1
    ia = tw["statement"].get("inAll")
    ar = tw["all"]["profile"]["rows"]
    if ia is None: ibad += 1; continue
    r = ia["rows"]
    if len(r) != len(ar) or any(len(x) != len(y) for x, y in zip(r, ar)): ibad += 1
    elif sum(map(sum, r)) != tw["statement"]["total"]: ibad += 1
    elif r and r[-1] != ar[-1]: ibad += 1
    elif any(a > b for x, y in zip(r, ar) for a, b in zip(x, y)): ibad += 1
if nin: print(f"statement inside the full tower: {nin}, not nesting: {ibad}")
problems += ibad

# 12. Tactic documentation table: every kind of a tactic step has an entry; `altOf` names an
#     entry of the table; `docOf` is the kind itself or its `altOf`; a name has a known source.
tt = d.get("tactics")
if tt is not None:
    kinds = {s["kind"] for s in steps}
    tbad = len(kinds - set(tt))
    for k, e in tt.items():
        if "altOf" in e and e["altOf"] not in tt: tbad += 1
        if "doc" in e and e.get("docOf") not in (k, e.get("altOf")): tbad += 1
        if "name" in e and e.get("nameSource") not in ("custom", "firstToken"): tbad += 1
        if not e.get("tactic") and set(e) != {"tactic"}: tbad += 1
    print(f"tactic kinds: {len(kinds)}, table entries: {len(tt)}, with doc: "
          f"{sum('doc' in e for e in tt.values())}, with name: {sum('name' in e for e in tt.values())}; bad: {tbad}")
    problems += tbad

# 13. Proofs, taking a proof apart, calc.
#     Anatomy nodes: `isProof` exactly when `prop`. `match` steps (`destructure`): the term steps
#     named exist, every introduced fvar is in `hyps`. `calc`: the justification named is a step
#     of the right table whose range is the justification's, and a relation's sides lie in its text.
def nodes(a):
    yield a
    for x in a.get("args", []): yield from nodes(x)
    if "body" in a: yield from nodes(a["body"])
nprop = pbad2 = 0
for a in A:
    for x in nodes(a):
        if ("prop" in x) != bool(x.get("isProof")): pbad2 += 1
        nprop += "prop" in x
tsid = {t["id"]: t for t in d["termSteps"]}
dbad = ndes = 0
for t in d["termSteps"]:
    if "isProof" not in t: dbad += 1
    de = t.get("destructure")
    if not de: continue
    ndes += 1
    for x in de["discriminants"]:
        if "termStep" in x and x["termStep"] not in tsid: dbad += 1
    for al in de["alternatives"]:
        if "rhsTermStep" in al and al["rhsTermStep"] not in tsid: dbad += 1
        dbad += sum(f not in H for f in al["introduced"])
cbad = ncalc = nrel = 0
for t in d["termSteps"] + steps:
    c = t.get("calc")
    if not c: continue
    ncalc += 1
    for st in c["steps"]:
        pr = st.get("proof")
        if pr:
            tab = tsid if pr["table"] == "termSteps" else byid
            tgt = tab.get(pr["id"])
            if tgt is None or tgt["range"] != st["proofRange"]: cbad += 1
        rel = st.get("relation")
        if rel:
            nrel += 1
            cbad += sum(1 for tm in rel.get("terms", []) if tm["k"] == "fvar" and tm["ref"] not in H)
            for side in ("lhs", "rhs"):
                if side in rel and not (0 <= rel[side][0] <= rel[side][1] <= len(rel["text"])): cbad += 1
        elif "proofRange" in st: cbad += 1
print(f"anatomy nodes with prop: {nprop}, isProof/prop disagree: {pbad2}; term steps that are proofs: "
      f"{sum(t.get('isProof', False) for t in d['termSteps'])} of {len(d['termSteps'])}; destructuring steps: {ndes}, "
      f"bad: {dbad}; calc blocks: {ncalc}, relations: {nrel}, bad: {cbad}")
problems += pbad2 + dbad + cbad

# 15. Data gaps (round 4).
#  a. Term steps: directFVars are in the step's context; namedFVars among them.
tsb = 0
for t in d["termSteps"]:
    tsb += sum(1 for f in t.get("directFVars", []) if f not in t["ctx"])
    tsb += sum(1 for f in t.get("namedFVars", []) if f not in t.get("directFVars", []))
print(f"term steps: direct uses {sum(len(t.get('directFVars', [])) for t in d['termSteps'])}, "
      f"named {sum(len(t.get('namedFVars', [])) for t in d['termSteps'])}; bad: {tsb}"); problems += tsb
#  b. Every rule of a `simp_rw` names its constant or hypothesis.
src = d["source"].encode()
txt = lambda s: src[s["range"][2]:s["range"][5]].decode() if s.get("range") else ""
def under(s, kind):
    p = s.get("parentTacticId")
    while p is not None:
        if byid[p]["kind"] == kind: return True
        p = byid[p].get("parentTacticId")
    return False
SIMPRW = "Mathlib.Tactic.tacticSimp_rw___"
rules = [s for s in steps if s["kind"] == "null" and s["original"] and under(s, SIMPRW)
         and txt(s).strip() not in ("", "[", "]")]
srb = [s["id"] for s in rules if not s["namedConstants"] and not s["namedFVars"]]
print(f"simp_rw rules: {len(rules)}, naming nothing: {len(srb)} {srb[:5]}"); problems += len(srb)
#  c. `rwa … at h` that closes its goal says which hypothesis did it, a hypothesis of the table.
RWAAT = "Lean.Parser.Tactic.rwaAt"
ra = [s for s in steps if s["kind"] == RWAAT and not s.get("discarded")]
rab = [s["id"] for s in ra if (not s["goalsAfter"]) != ("closedBy" in s)
       or ("closedBy" in s and s["closedBy"] not in H)]
print(f"rwa … at h: {len(ra)}, closed by a named hypothesis: {sum('closedBy' in s for s in ra)}; bad: {rab}")
problems += len(rab)
#  d. Every axiom a tower reaches has a constants entry (with its docstring when Lean has one).
C = d["constants"]
axs = {a for x in d["declarations"] if "tower" in x for a in x["tower"]["all"]["axioms"]}
axb = sorted(a for a in axs if a not in C)
print(f"axioms reached: {len(axs)}, with an entry: {len(axs) - len(axb)}, with a doc: "
      f"{sum(1 for a in axs if C.get(a, {}).get('doc'))}; missing: {axb}"); problems += len(axb)
#  e. `sorryAx` is reached only by a declaration that has `sorry` itself or uses (transitively,
#     within this file) one that has.
decl = {x["name"]: x for x in d["declarations"]}
def sorry_dep(n, seen):
    if n in seen or n not in decl: return False
    seen.add(n); x = decl[n]
    return bool(x.get("sorry")) or any(sorry_dep(c, seen) for c in x["valueConstants"] + x["typeConstants"])
sab = [x["name"] for x in d["declarations"] if "tower" in x and "sorryAx" in x["tower"]["all"]["axioms"]
       and not sorry_dep(x["name"], set())]
print(f"declarations reaching sorryAx: {sum('tower' in x and 'sorryAx' in x['tower']['all']['axioms'] for x in d['declarations'])}, "
      f"without a sorry they depend on: {sab}"); problems += len(sab)

# 14. Named cases (the chain view's acceptance tests), checked when the file holds them.
def anat_props():
    out = {}
    for a in A:
        for x in nodes(a):
            if x.get("head") and "prop" in x: out.setdefault(x["head"], set()).add(x["prop"])
    return out
names = {x["name"] for x in d["declarations"]}
named = []
if "Function.cantor_surjective" in names:
    P = anat_props()
    # Mathlib's file prints `¬a ∈ f a` where a standalone file prints `a ∉ f a`
    named.append(("Cantor: congrArg", bool({"(a ∈ f a) = (a ∈ {a | ¬a ∈ f a})", "(a ∈ f a) = (a ∈ {a | a ∉ f a})"}
                                           & P.get("congrArg", set()))))
    named.append(("Cantor: Iff.of_eq", bool({"a ∈ f a ↔ ¬a ∈ f a", "a ∈ f a ↔ a ∉ f a"} & P.get("Iff.of_eq", set()))))
    named.append(("Cantor: iff_not_self", "False" in P.get("iff_not_self", ())))
    des = [t for t in d["termSteps"] if t.get("destructure")]
    named.append(("Cantor: let ⟨a, ha⟩ takes apart hf {a | a ∉ f a}, introduces a, ha",
                  any([H[f]["userName"] for f in al["introduced"]] == ["a", "ha"]
                      and any("termStep" in x and tsid[x["termStep"]]["isProof"] for x in t["destructure"]["discriminants"])
                      for t in des for al in t["destructure"]["alternatives"])))
if names & {"Nat.vlean_exists_infinite_primes", "Nat.exists_infinite_primes"}:   # Bench/Euclid, gallery
    P = anat_props()
    if "Nat.factorial_pos" in P:
        named.append(("Euclid f1: factorial_pos n proves 0 < n !", "0 < n !" in P["Nat.factorial_pos"]))
if "Finset.sum_range_id_mul_two" in names:
    cs = [t["calc"] for t in d["termSteps"] if t.get("calc")]
    ok = len(cs) == 1 and len(cs[0]["steps"]) == 4 and all(
        "lhs" in s.get("relation", {}) and "rhs" in s["relation"] and "proof" in s for s in cs[0]["steps"])
    ok = ok and [s["proofKind"] for s in cs[0]["steps"]] == ["by", "term", "term", "by"] and "proves" in cs[0]
    named.append(("Gauss: four relations with sides and justifications", ok))
#  Generalized field notation names the constant it resolves to (data gap 1).
FIELD = {"pp.not_dvd_one": "Nat.Prime.not_dvd_one"}
allnamed = {n for t in steps + d["termSteps"] for n in t["namedConstants"]}
# only the text of the declarations extracted (a gallery file selects some of a Mathlib file)
seltext = "\n".join(src[x["range"][2]:x["range"][5]].decode() for x in d["declarations"] if x.get("range"))
for k, v in FIELD.items():
    if k in seltext: named.append((f"field notation: {k} names {v}", v in allnamed))
import re
for k in (".trans_le", ".trans_lt"):
    if re.search(r"[A-Za-z0-9_')]" + re.escape(k) + r"\b", seltext):
        named.append((f"field notation: {k} names some …{k}", any(n.endswith(k) for n in allnamed)))
#  A projection by number (`h.1`, `(e).2`) names nothing: the text does not write the constant.
PROJ = {"And.left": "left", "And.right": "right", "Iff.mp": "mp", "Iff.mpr": "mpr"}
pn = [n for n in PROJ if n in allnamed and not re.search(r"\b" + PROJ[n] + r"\b", seltext)]
if pn: named.append((f"numeric projections named: {pn}", False))
for n, ok in named: print(f"named case {'ok' if ok else 'FAILED'}: {n}")
problems += sum(not ok for _, ok in named)

sys.exit(1 if problems else 0)
