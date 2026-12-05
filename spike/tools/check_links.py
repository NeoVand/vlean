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
# Round 8: one printer. Every stored formula is the tagged printer's text, which its terms index:
# no `…TermsText`, and `termsMismatched` is an assertion that must be 0.
mm = d["stats"].get("termsMismatched", 0)
tt = sum(1 for g in G.values() if "targetTermsText" in g) + sum(1 for h in H.values() if "typeTermsText" in h or "valueTermsText" in h)
print(f"one printer: termsMismatched {mm}, texts with separate terms text {tt}")
problems += mm + tt
# Round 8 (D3): a hypothesis that is a `let` (an ldecl, `isLet`) has a value, in tactic goals
# and in term-step contexts alike (the hyps table and every full override).
lets = [h for h in H.values() if h.get("isLet")] + [o["hyp"] for g in list(G.values()) + [{"hypOverrides": t.get("ctxOverrides") or []} for t in d["termSteps"]] for o in g.get("hypOverrides") or [] if "hyp" in o and o["hyp"].get("isLet")]
nolet = sum(1 for h in lets if "value" not in h or "valueTerms" not in h and d["stats"].get("tagged", True) and "typeTerms" in h)
valnolet = sum(1 for h in H.values() if "value" in h and not h.get("isLet"))
print(f"let hypotheses: {len(lets)}, without a value: {nolet}; values on a non-let: {valnolet}")
problems += nolet + valnolet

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
#  c. (round 5: see 16b) how a rewriting tactic closed its goal.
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

# 16. Round 5.
#  a. Rewrite rules: `rule.term` lies inside the rule node, and `reversed` says whether the node's
#     text starts with an arrow. Locations: hypotheses of the step's main goal. Occurrences on
#     `nth_rewrite` / `nth_rw`.
r5 = 0
rules = [s for s in steps if "rule" in s]
for s in rules:
    r, t = s["range"], s["rule"]["term"]
    if not (r[2] <= t[2] <= t[5] <= r[5]): r5 += 1
    if s["rule"]["reversed"] != txt(s).lstrip().startswith(("←", "<-")): r5 += 1
    if src[t[2]:t[5]].decode().lstrip().startswith(("←", "<-")): r5 += 1
locs = [s for s in steps if "location" in s]
for s in locs:
    lo = s["location"]
    main = G[s["goalsBefore"][0]]["hyps"] if s["goalsBefore"] else []
    r5 += sum(1 for h in lo["hyps"] if h not in H or h not in main)
    if lo["wildcard"] and lo["hyps"]: r5 += 1
nth = [s for s in steps if s["kind"].endswith(("Nth_rewrite_____", "Nth_rw_____")) and s["original"]]
r5 += sum(1 for s in nth if not s.get("occurrences"))
print(f"rewrite rules: {len(rules)}, reversed {sum(s['rule']['reversed'] for s in rules)}; locations: {len(locs)} "
      f"(goal {sum(s['location']['goal'] for s in locs)}, wildcard {sum(s['location']['wildcard'] for s in locs)}); "
      f"nth steps: {len(nth)}; bad: {r5}"); problems += r5
#  b. closedBy: on an original rewriting step exactly when the main goal after its last rule (that
#     rule node's first goal) is not among the step's goals after; `hypothesis` names a hypothesis.
REWRITERS = ("Lean.Parser.Tactic.rwSeq", "Lean.Parser.Tactic.rwa", "Lean.Parser.Tactic.rwaAt",
             "Lean.Parser.Tactic.tacticErw___", "Mathlib.Tactic.tacticNth_rw_____",
             "Mathlib.Tactic.tacticNth_rewrite_____", "Lean.Parser.Tactic.rewriteSeq")
kids5 = defaultdict(list)
for s in steps: kids5[s.get("parentTacticId")].append(s)
def desc(s):
    for k in kids5[s["id"]]:
        yield k; yield from desc(k)
cbad5 = []; how = defaultdict(int)
for s in steps:
    if s["kind"] not in REWRITERS or not s["original"] or s.get("discarded"): continue
    own = [k for k in desc(s) if "rule" in k and s["range"][2] <= k["range"][2] and k["range"][5] <= s["range"][5]]
    if not own: continue
    last = max(own, key=lambda k: (k["range"][2], k["id"]))
    m = last["goalsAfter"][0] if last["goalsAfter"] else None
    closed = m is not None and base(m) not in {base(g) for g in s["goalsAfter"]}
    cb = s.get("closedBy")
    if closed != (cb is not None) or (cb and cb["how"] == "hypothesis" and cb.get("fvar") not in H) \
       or (cb and cb["how"] not in ("rfl", "hypothesis")):
        cbad5.append(s["id"])
    if cb: how[cb["how"]] += 1
print(f"closedBy: {dict(how) or 'none'}; inconsistent: {cbad5[:8]}"); problems += len(cbad5)
#  c. A `repeat` ends with a failed iteration and `first` with failed alternatives before the
#     last one tried: those subtrees are discarded.
rb = 0; nrep = 0
for s in steps:
    if s["kind"] in ("Lean.Parser.Tactic.tacticRepeat_", "Lean.Parser.Tactic.first") and not s.get("discarded"):
        ks = sorted(kids5[s["id"]], key=lambda k: k["id"])
        if not ks: continue
        failed = ks[-1:] if s["kind"].endswith("tacticRepeat_") else ks[:-1]
        nrep += len(failed)
        rb += sum(1 for k in failed if not k.get("discarded"))
        rb += sum(1 for k in failed for x in desc(k) if not x.get("discarded"))
print(f"failed iterations and alternatives: {nrep}, not discarded: {rb}"); problems += rb
#  d. Every declaration says whether its value is a proof.
db = [x["name"] for x in d["declarations"] if not isinstance(x.get("isProof"), bool)]
db += [x["name"] for x in d["declarations"] if x["kind"] == "theorem" and not x["isProof"]]
print(f"declarations: {len(d['declarations'])}, proofs: {sum(x.get('isProof', False) for x in d['declarations'])}; bad: {db[:5]}")
problems += len(db)
#  e. Written proof nodes: `propRel` / `expectedRel` index the `props` table, only beside `prop` /
#     `expected`, and an anatomy holds none or at least two.
P = d.get("props", [])
pb = nrel5 = nexp5 = same = 0
for a in A:
    k = 0
    for x in nodes(a):
        if "propRel" in x:
            k += 1; nrel5 += 1
            if not (isinstance(x["propRel"], int) and 0 <= x["propRel"] < len(P)) or "prop" not in x: pb += 1
            elif P[x["propRel"]]["text"] == x["prop"]: same += 1
        if "expectedRel" in x:
            nexp5 += 1
            if not (isinstance(x["expectedRel"], int) and 0 <= x["expectedRel"] < len(P)) or "expected" not in x: pb += 1
    if k == 1: pb += 1
for rel in P:
    pb += sum(1 for tm in rel["terms"] if tm["k"] == "fvar" and tm["ref"] not in H)
print(f"props: {len(P)} distinct; nodes with propRel {nrel5} (text as prop: {same}), with expectedRel {nexp5}; bad: {pb}")
problems += pb
#  f. Term syntax documentation: an entry for every term step kind.
SD = d.get("syntaxDocs", {})
sb = [k for k in {t["kind"] for t in d["termSteps"]} if k not in SD]
sb += [k for k, v in SD.items() if ("name" in v) != ("nameSource" in v) or ("doc" in v and v.get("docOf") != k)]
print(f"syntax kinds: {len(SD)}, with doc: {sum('doc' in v for v in SD.values())}, with name: "
      f"{sum('name' in v for v in SD.values())}; bad: {sb}"); problems += len(sb)

#  g. (round 5, item 9) A Relation's sides are its whole printed sides: `lhs` starts the text,
#     `rhs` ends it, and only the sign and white space lie between them.
def relations(o):
    if isinstance(o, dict):
        if "spans" in o and "text" in o and "terms" in o: yield o
        for v in o.values(): yield from relations(v)
    elif isinstance(o, list):
        for v in o: yield from relations(v)
allrel = [r for r in relations({k: v for k, v in d.items() if k not in ("goals", "hyps")})]
sided = [r for r in allrel if "lhs" in r or "rhs" in r]
def side_bad(r):
    if ("lhs" in r) != ("rhs" in r): return True
    t, l, rr = r["text"], r["lhs"], r["rhs"]
    mid = t[l[1]:rr[0]]
    return l[0] != 0 or rr[1] != len(t) or l[1] > rr[0] or not mid.strip() or any(c.isspace() for c in mid.strip())
sdb = [r["text"][:60] for r in sided if side_bad(r)]
print(f"relations: {len(allrel)}, with sides {len(sided)}; sides not the whole printed sides: {len(sdb)} {sdb[:3]}")
problems += len(sdb)

#  h. (item 10) A lambda inside an anatomy: each binder as a hypothesis reads.
lb = nlam = 0
for a in A:
    for x in nodes(a):
        # (round 6) one shape for the key: objects, also on a root that is a function applied
        if "lambdaBinders" in x and not all(isinstance(b, dict) and isinstance(b.get("isProof"), bool)
                                            for b in x["lambdaBinders"]): lb += 1
        if "lambda" not in x: continue
        nlam += 1
        bs = x.get("lambdaBinders")
        if not isinstance(bs, list) or [b.get("name") for b in bs] != x["lambda"] \
           or not all(isinstance(b.get("type"), str) and isinstance(b.get("isProof"), bool) for b in bs):
            lb += 1
print(f"lambda nodes: {nlam}, binders not as hypotheses: {lb}"); problems += lb
#  i. (item 11) Every `match` alternative with a right side points to it as a step (`rhs`): a
#     term step, or the tactic step of a `by` block, with the same range; `rhsTermStep` agrees.
rb11 = nalt = 0; rtab = defaultdict(int)
for t in d["termSteps"]:
    if not t["original"]: continue    # code Lean wrote (`deriving Repr`): all its syntax is at the clause
    for al in (t.get("destructure") or {}).get("alternatives", []):
        if "rhsRange" not in al: continue
        nalt += 1
        r = al.get("rhs")
        if not r: rb11 += 1; continue
        rtab[r["table"]] += 1
        x = (tsid if r["table"] == "termSteps" else byid).get(r["id"])
        if x is None or x["range"][2] != al["rhsRange"][2] or x["range"][5] != al["rhsRange"][5]: rb11 += 1
        if "rhsTermStep" in al and (r["table"] != "termSteps" or al["rhsTermStep"] != r["id"]): rb11 += 1
nd = sum(1 for t in d["termSteps"] for al in (t.get("destructure") or {}).get("alternatives", []) if "rhsRange" not in al)
print(f"match alternatives with a right side: {nalt} ({dict(rtab)}), bad: {rb11}; without a right-side range: {nd}")
problems += rb11

# 17. Round 6: eliminators applied (`elim`). Every slot range is the range of one printed piece
#     (targetTerms of the goal, typeTerms of the hypothesis); every produced goal is a case's
#     goal; ids resolve; fields and hypotheses are in the case goal's context.
def hyp_terms(f, gkey):
    for o in G[gkey].get("hypOverrides", []) if gkey in G else []:
        if o["fvarId"] == f and "hyp" in o: return o["hyp"].get("typeTerms") or []
    return H[f].get("typeTerms") or [] if f in H else []
def ranges_ok(slots, terms):
    rs = {(t["s"], t["e"]) for t in terms}
    return all((r[0], r[1]) in rs for per in slots for r in per)
eb = []; nel = ncase = nslot = nhid = nwith = 0; ntgt = tmatch = twith = 0; nrw = nrww = ngen = 0
CN = d.get("constantNames", [])
for s in steps:
    e = s.get("elim")
    if not e: continue
    nel += 1
    bad = []
    if not (isinstance(e.get("eliminator"), int) and 0 <= e["eliminator"] < len(CN)): bad.append("eliminator")
    bad += [f"target {t['fvar']}" for t in e["targets"] if "fvar" in t and t["fvar"] not in H]
    bad += [f"gen {f}" for f in e["generalizing"] if f not in H]
    gb = s["goalsBefore"][0] if s["goalsBefore"] else None
    if "slots" in e:
        if len(e["slots"]) != len(e["targets"]) or not ranges_ok(e["slots"], G[gb].get("targetTerms") or []): bad.append("slots before")
    produced = {base(k) for k in s["goalsAfter"]} - {base(k) for k in s["goalsBefore"]}
    cgs = {base(c["goal"]) for c in e["cases"] if "goal" in c}
    if not produced <= cgs: bad.append(f"produced goals not cases: {produced - cgs}")
    for c in e["cases"]:
        ncase += 1
        if "goal" not in c: continue
        if c["goal"] not in G: bad.append(f"case goal {c['goal']}"); continue
        ctx = set(G[c["goal"]]["hyps"])
        if "alternative" in c:
            x = byid.get(c["alternative"])
            if x is None or not x["goalsBefore"] or base(x["goalsBefore"][0]) != base(c["goal"]): bad.append("alternative")
        bad += [f"field {f}" for f in c["fields"] if f not in ctx]
        for h in c["hypotheses"]:
            if h["fvar"] not in ctx: bad.append(f"ih {h['fvar']}")
            elif "slots" in h and not ranges_ok(h["slots"], hyp_terms(h["fvar"], c["goal"])): bad.append(f"ih slots {h['fvar']}")
        if "values" in c and len(c["values"]) != len(e["targets"]): bad.append("values")
        if "slots" in c:
            nwith += 1; nslot += sum(len(x) for x in c["slots"]); nhid += c["slotsHidden"]
            if len(c["slots"]) != len(e["targets"]) or not ranges_ok(c["slots"], G[c["goal"]].get("targetTerms") or []):
                bad.append(f"case slots {c['name']}")
    # Round 7: how the slots were found. `target` (`cases x` on a variable): the slots before
    # are the variable's own printed occurrences, and a case has slots only where its goal is
    # the claim with the variable replaced by the case's value (Lean checked syntactically).
    sf = e.get("slotsFrom")
    if sf not in ("motive", "target", "none"): bad.append(f"slotsFrom {sf}")
    # Round 8 (D2): `cases h : e`. The target is `e` with the equation's name, and no slots.
    if sf == "none":
        ngen += 1
        if not any("equation" in t for t in e["targets"]): bad.append("slotsFrom none without an equation")
        if "slots" in e or any("slots" in c for c in e["cases"]): bad.append("slots in a cases h : e")
        if not all("values" in c for c in e["cases"]): bad.append("cases h : e case without values")
    if sf == "target":
        ntgt += 1
        tf = [t.get("fvar") for t in e["targets"]]
        if None in tf: bad.append("target slots without a variable target")
        if "slots" in e and gb in G:
            tt = {(t["s"], t["e"]): t for t in G[gb].get("targetTerms") or []}
            for i, per in enumerate(e["slots"]):
                for r in per:
                    t = tt.get((r[0], r[1]))
                    if not t or t["k"] != "fvar" or t.get("ref") != tf[i]: bad.append("target slot not the variable")
        for c in e["cases"]:
            if "goal" not in c or c["goal"] not in G: continue
            if "slots" in c:
                tmatch += 1
                g = G[c["goal"]]; txt = g.get("targetTermsText") or g["type"]
                for i, per in enumerate(c["slots"]):
                    v = c["values"][i]["text"]
                    for r in per:
                        if txt[r[0]:r[1]] not in (v, f"({v})"): bad.append(f"target case slot text {c['name']}")
            else: twith += 1
            # Round 8 (D1): hypotheses `cases` rewrote, slots by the same rule
            for h in c.get("rewritten", []):
                nrw += 1
                if h["fvar"] not in G[c["goal"]]["hyps"]: bad.append(f"rewritten not in the case {h['fvar']}")
                elif not ranges_ok(h["slots"], hyp_terms(h["fvar"], c["goal"])): bad.append(f"rewritten slots {h['fvar']}")
                else:
                    ht = H[h["fvar"]]["type"]
                    for i, per in enumerate(h["slots"]):
                        v = c["values"][i]["text"]
                        for r in per:
                            if ht[r[0]:r[1]] not in (v, f"({v})"): bad.append(f"rewritten slot text {h['fvar']}")
            nrww += c.get("rewrittenWithheld", 0)
    if bad: eb.append((s["id"], bad[:3]))
print(f"elim: {nel} steps, {ncase} cases ({nwith} with slots: {nslot} ranges, {nhid} hidden); bad: {eb[:4]}")
print(f"elim slotsFrom target: {ntgt} steps; cases whose goal is the claim with the value: {tmatch}, withheld: {twith}; "
      f"rewritten hypotheses: {nrw}, withheld {nrww}; cases h : e: {ngen}")
problems += len(eb)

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
# only the text of the declarations extracted (a gallery file selects some of a Mathlib file)
seltext = "\n".join(src[x["range"][2]:x["range"][5]].decode() for x in d["declarations"] if x.get("range"))
#  Round 5: written proof nodes carry full Relations (`propRel`), fvars resolving to `hyps`.
PR = d.get("props", [])
def relnodes(heads):
    out = {}
    for a in A:
        got = {x["head"]: x for x in nodes(a) if x.get("head") in heads and "propRel" in x}
        if len(got) == len(heads): out = got
    return out
if "Function.cantor_surjective" in names:
    got = relnodes({"iff_not_self", "Iff.of_eq", "congrArg"})
    ok = len(got) == 3 and "expectedRel" in got["congrArg"]
    if ok:
        rels = [PR[x["propRel"]] for x in got.values()] + [PR[got["congrArg"]["expectedRel"]]]
        fv = [tm["ref"] for r in rels for tm in r["terms"] if tm["k"] == "fvar"]
        ok = all(f in H for f in fv) and "a" in {H[f]["userName"] for f in fv}
    named.append(("Cantor: three lemma nodes with propRel, congrArg with expectedRel, a resolving to its hypothesis", ok))
if names & {"Nat.vlean_exists_infinite_primes", "Nat.exists_infinite_primes"}:
    got = relnodes({"ne_of_gt", "Nat.succ_lt_succ", "Nat.factorial_pos"})
    named.append(("Euclid: ne_of_gt <| succ_lt_succ <| factorial_pos _ has three propRel", len(got) == 3))
#  Round 5: rewriting, read from the syntax.
def stepAt(pattern):
    return [x for x in steps if x["original"] and x.get("range") and re.fullmatch(pattern, txt(x).strip(), re.S)]
import re
if "rwa [ZMod.card p] at h" in seltext:
    st = stepAt(r"rwa \[ZMod\.card p\] at h")
    ok = bool(st) and all(x.get("closedBy", {}).get("how") == "hypothesis" and
                          [H[h]["userName"] for h in x.get("location", {}).get("hyps", [])] == ["h"] for x in st)
    named.append(("Fermat: rwa [ZMod.card p] at h closed by hypothesis h, location h", ok))
if re.search(r"\brw \[[^\]]*← ", seltext):
    named.append(("a ← rule is reversed", any(x["rule"]["reversed"] for x in steps if "rule" in x)))
if re.search(r"\b(rw|rwa|simp|simp only|norm_num)\b[^\n]* at [^\n*]*⊢", seltext):
    named.append(("an `at h ⊢` location", any(x["location"]["goal"] and x["location"]["hyps"] for x in steps if "location" in x)))
if re.search(r" at \*", seltext):
    named.append(("an `at *` location", any(x["location"]["wildcard"] for x in steps if "location" in x)))
if "repeat rw [Bool.cond_true]" in seltext:
    stuck = [x for x in steps if "rule" in x and x["goalsBefore"] == x["goalsAfter"] and "diff" not in x]
    named.append((f"sensitivity: {len(stuck)} rule nodes that changed nothing are discarded",
                  bool(stuck) and all(x.get("discarded") for x in stuck)))
#  Round 5: a declaration's value is a proof or not.
isp = {x["name"]: x.get("isProof") for x in d["declarations"]}
if "C03S01.FnUb" in isp:      # MIL, logic-implication-and-universal-quantifier
    named.append(("MIL: an example that is a proof, the def FnUb that is not",
                  isp["C03S01.FnUb"] is False and any(x.get("isProof") for x in d["declarations"] if x["kind"] == "example")))
if "Sensitivity.f" in isp:
    named.append(("sensitivity: def f and instance Q.instUniqueOfNatNat are not proofs, huang_degree_theorem is",
                  isp["Sensitivity.f"] is False and isp.get("Sensitivity.Q.instUniqueOfNatNat") is False
                  and isp.get("Sensitivity.huang_degree_theorem") is True))
#  Round 5, items 10 and 11.
import re
if "Finset.sum_range_id_mul_two" in names:
    want = [{"name": "x✝", "type": "ℕ", "isProof": False}, {"name": "hi", "type": "x✝ ∈ range n", "isProof": True}]
    c3 = [t["calc"]["steps"][2].get("proof", {}) for t in d["termSteps"] if t.get("calc")]
    a3 = [A[tsid[p["id"]]["anatomy"]] for p in c3 if p.get("table") == "termSteps" and tsid[p["id"]].get("anatomy") is not None]
    named.append(("Gauss: third calc link, fun _ hi => … has two binders, hi a proof of x✝ ∈ range n",
                  any(x.get("lambdaBinders") == want for a in a3 for x in nodes(a))))
    fa = [x for a in a3 for x in nodes(a) if x.get("lambdaBinders") == want]
    named.append(("Gauss: third calc link, the function argument's expected (if any) has no beta redex",
                  bool(fa) and all("(fun " not in x.get("expected", "") for x in fa)))
if "MyListSpace3.append_nil" in names:
    ap = next(x for x in d["declarations"] if x["name"] == "MyListSpace3.append_nil")
    alts = [al for t in d["termSteps"] if t.get("destructure") and ap["range"][2] <= t["range"][2] <= ap["range"][5]
            for al in t["destructure"]["alternatives"]]
    tabs = [al.get("rhs", {}).get("table") for al in alts]
    named.append(("MIL append_nil: fun | [] => rfl | a :: as => by …, right sides a term step and a by block",
                  tabs == ["termSteps", "tacticSteps"] and byid[alts[1]["rhs"]["id"]]["kind"] == "Lean.Parser.Term.byTactic"))
#  Round 6: the eliminator object.
ELS = [(s, s["elim"]) for s in steps if s.get("elim")]
def elims_in(decl):
    x = next((x for x in d["declarations"] if x["name"] == decl), None)
    if not x: return []
    return [(s, e) for s, e in ELS if x["range"][2] <= s["range"][2] <= x["range"][5]]
def vtexts(c): return [v["text"] for v in c.get("values", [])]
if "Nat.sum_four_squares" in names:
    es = elims_in("Nat.sum_four_squares")
    ok = any(CN[e["eliminator"]] == "Nat.recOnMul" and len(e["cases"]) == 4
             and any(c["name"] == "prime" and any(H[f]["isProp"] for f in c["fields"]) for c in e["cases"])
             and any(c["name"] == "mul" and len(c["hypotheses"]) == 2 for c in e["cases"]) for _, e in es)
    named.append(("four squares: induction n using Nat.recOnMul, four cases, prime with a proof field, mul with two hypotheses", ok))
if elims_in("MyListSpace3.reverse_append"):     # the solutions file (the text leaves it `sorry`)
    es = elims_in("MyListSpace3.reverse_append")
    ok = any(vtexts(e["cases"][0]) == ["[]"] and vtexts(e["cases"][1]) == ["a :: as"]
             and len(e["cases"][1].get("slots", [[]])[0]) == 2
             and len(e["cases"][1]["hypotheses"]) == 1 and len(e["cases"][1]["hypotheses"][0].get("slots", [[]])[0]) == 2
             for _, e in es if len(e["cases"]) == 2)
    named.append(("MIL reverse_append: values [] and a :: as, two slots in the cons goal and two in ih", ok))
if "induction_sumkexp3eqsumksq" in names:
    es = elims_in("induction_sumkexp3eqsumksq")
    named.append(("AIGenerated: values 0 and n + 1", any([vtexts(c) for c in e["cases"]] == [["0"], ["n + 1"]] for _, e in es)))
SI = [e for _, e in ELS if CN[e["eliminator"]] == "Nat.strong_induction_on"]
FI = [e for _, e in ELS if CN[e["eliminator"]] == "Finset.induction_on"]
if "induction' n using Nat.strong_induction_on with n ih" in seltext:
    named.append(("strong induction: the hypothesis has binders",
                  any(h.get("binders") for e in SI for c in e["cases"] for h in c["hypotheses"])))
if "induction' s using Finset.induction_on with a s ans ih" in seltext:
    named.append(("Finset.induction_on: a condition a ∉ s",
                  any(H[f]["isProp"] and "∉" in H[f]["type"] for e in FI for c in e["cases"] for f in c["fields"])))
if "instance : DecidableEq (V n) := by" in seltext:
    x = next(x for x in d["declarations"] if x["name"].endswith("V.instDecidableEq"))
    named.append(("sensitivity: DecidableEq (V n) built by induction, not a proof",
                  x["isProof"] is False and bool(elims_in(x["name"]))))
CS = [(s, e) for s, e in ELS if s["kind"] == "Lean.Parser.Tactic.cases"]
CV = [e for _, e in CS if not e["targets"][0]["isProof"]]
CP = [e for _, e in CS if e["targets"][0]["isProof"]]
if CV:    # konigsberg `cases v`, MIL `cases m`, `cases A`
    named.append(("cases on a value: every case has a value that is not a proof",
                  all(all("values" in c and not c["values"][0]["isProof"] for c in e["cases"]) for e in CV)))
if CP:    # MIL irrational roots `cases h` with h : a ∨ b
    named.append(("cases on a proof: its values are proofs",
                  all(all("values" in c and c["values"][0]["isProof"] for c in e["cases"]) for e in CP)))
#  Round 7: `cases x` on a variable, slots from the target.
def tslots(c):
    g = G[c["goal"]]; t = g.get("targetTermsText") or g["type"]
    return [t[a:b] for per in c.get("slots", []) for a, b in per]
TG = [(s, e) for s, e in CS if e.get("slotsFrom") == "target"]
if "degree_eq_degree (v : Verts) : graph.degree v = degree v" in seltext:   # Konigsberg
    ok = any(len(e["cases"]) >= 7 and all(c.get("slots") and set(tslots(c)) == {c["values"][0]["text"]}
             for c in e["cases"]) and len(e.get("slots", [[]])[0]) == 2 for _, e in TG)
    named.append(("Konigsberg cases v: slots from the target, the vertex in every case", ok))
if "cases m; contradiction" in seltext:          # MIL infinitely many primes, `cases m` on ℕ
    ok = any([vtexts(c) for c in e["cases"]] == [["0"], ["n✝ + 1"]]
             and [tslots(c) for c in e["cases"]] == [["0"], ["n✝ + 1"]] for _, e in TG)
    named.append(("MIL cases m on ℕ: slots from the target, 0 and n✝ + 1 in the cases", ok))
# Round 8 (A5): a skeleton is a view of the statement's one printed text. Leaves in order are
# substrings of the text at the ranges given; printed binder names occur in the text; a binder
# type (bound) is a string, the text at `typeRange` (`boundRange`) where it has one, else with
# `typeTerms` (`boundTerms`).
sk_nodes = sk_bad = sk_hidden = sk_bnames = sk_shared = 0
sk_why = []
def sk_fail(why):
    global sk_bad
    sk_bad += 1
    if len(sk_why) < 5: sk_why.append(why)
def check_skel(n, text, last, aside=False):
    # `aside`: inside a node the print does not show (`printed: false`), read as in round 7:
    # binder types are plain strings there
    global sk_nodes, sk_hidden, sk_bnames, sk_shared
    sk_nodes += 1
    if n.get("printed") is False: sk_hidden += 1; aside = True
    r = n.get("range")
    if r is not None:
        if not (0 <= r[0] <= r[1] <= len(text)): sk_fail(("range", r))
        elif n["k"] == "leaf":
            if "text" in n and text[r[0]:r[1]] != n["text"]: sk_fail(("leaf text", r, n["text"]))
            if r[0] < last: sk_fail(("leaf order", r))
            last = r[1]
    bs = n.get("binders", [])
    for b in bs:
        if n.get("printed") is not False and b.get("nameShown", True):
            sk_bnames += 1
            if not re.search(r"(?<![\w.'])" + re.escape(b["name"]) + r"(?![\w'])", text): sk_fail(("name", b["name"]))
        # `type` / `bound` are strings (as before round 8); `typeRange` / `boundRange` where the
        # print shows them (the text there), `typeTerms` / `boundTerms` when printed on its own
        for key in ("type", "bound"):
            if key not in b: continue
            if not isinstance(b[key], str): sk_fail((key, "not a string")); continue
            rr = b.get(key + "Range")
            if rr is not None:
                if (key + "Terms") in b or not (0 <= rr[0] <= rr[1] <= len(text)) or text[rr[0]:rr[1]] != b[key]:
                    sk_fail((key, "range", rr, b[key]))
            elif not aside and not isinstance(b.get(key + "Terms"), list): sk_fail((key, "no range, no terms", b["name"]))
        # a printed type sits where a type is printed: after the `:` of a binder group (or in
        # `[…]`, or as an arrow's domain) and closing it; never on a binder's name or a bound
        rr = b.get("typeRange")
        if rr is not None:
            before = text[:rr[0]].rstrip(); after = text[rr[1]:].lstrip()
            if not (before == "" or before[-1] in ":[(→") or not (after == "" or after[0] in ")}],→⦄"):
                sk_fail(("type not in a binder group", b["name"], rr, b["type"]))
            for c in bs:
                br = c.get("boundRange")
                if br is not None and rr[0] < br[1] and br[0] < rr[1]: sk_fail(("type overlaps a bound", b["name"]))
    # binders sharing a printed type are neighbours, of one binder kind, with one type
    for i, b in enumerate(bs):
        if "typeRange" not in b: continue
        same = [j for j, c in enumerate(bs) if c.get("typeRange") == b["typeRange"]]
        if same != list(range(same[0], same[-1] + 1)) or any(bs[j].get("binder") != b.get("binder") or bs[j]["type"] != b["type"] for j in same):
            sk_fail(("shared type not one group", b["name"]))
        elif len(same) > 1 and i == same[0]: sk_shared += len(same) - 1
    for c in n.get("args", []): last = check_skel(c, text, last, aside)
    if "arg" in n: last = check_skel(n["arg"], text, last, aside)
    for c in n.get("premises", []): last = check_skel(c, text, last, aside)
    if "body" in n: last = check_skel(n["body"], text, last, aside)
    return last
import re
for g in G.values():
    if "targetSkeleton" in g: check_skel(g["targetSkeleton"], g["type"], 0)
for x in d["declarations"]:
    if "skeleton" in x: check_skel(x["skeleton"], x["type"], 0)
# Round 9a: a declaration's statement is printed in its own scope (the notation in force at it),
# so when the whole body is a `by`, the opening goal is the statement with its parameters
# introduced: equal as text (whitespace folded), or up to the printer's renames. Cut from the
# statement's print along the skeleton: whole `∀` groups and `→` premises; a cut inside a
# group, or through a node without a range, cannot be compared.
def fold(t): return " ".join(t.split())
def renamefree(t):
    t = re.sub(r"\s+", "", t)
    t = re.sub(r"✝[⁰¹²³⁴⁵⁶⁷⁸⁹]*", "", t)
    return re.sub(r"(?<=[\w'])_\d+(?![\w'])", "", t)
def stmt_cut(ty, sk, k):
    if k == 0: return ty
    node = sk
    while k > 0:
        if node is None or "range" not in node: return None
        n = len(node.get("binders", [])) if node["k"] == "forall" else len(node.get("premises", [])) if node["k"] == "implies" else 0
        if n == 0 or n > k: return None
        k -= n; node = node.get("body")
    if node is None or "range" not in node: return None
    return ty[node["range"][0]:node["range"][1]]
sg = {"bare": 0, "bare_ok": 0, "exact": 0, "renamed": 0, "differs": 0, "blocked": 0}
for x in d["declarations"]:
    pa = (x.get("info") or {}).get("parameters")
    if not pa or not pa.get("bodyIsBy") or pa.get("goal") not in G: continue
    gt = G[pa["goal"]]["type"]; k = len(pa["parameters"])
    cut = stmt_cut(x["type"], x.get("skeleton"), k)
    if cut is None: sg["blocked"] += 1; continue
    v = "exact" if fold(cut) == fold(gt) else "renamed" if renamefree(cut) == renamefree(gt) else "differs"
    sg[v] += 1
    if k == 0:
        sg["bare"] += 1; sg["bare_ok"] += v == "exact"
    if v == "differs": problems += 1; print("statement differs from its opening goal:", x["name"], repr(cut), repr(gt))
print(f"statements against opening goals: without binders {sg['bare_ok']} of {sg['bare']} equal; all: {sg['exact']} equal, {sg['renamed']} equal up to renames, {sg['differs']} different, {sg['blocked']} not comparable")
print(f"skeletons: {sk_nodes} nodes, {sk_hidden} not printed as such, {sk_bnames} binder names, {sk_shared} binders sharing a printed type; bad: {sk_bad}" + (f" e.g. {sk_why}" if sk_why else ""))
problems += sk_bad

# Round 8 (B): shapes. Holes sorted, in the source, of a known kind; two consecutive sequence
# items with equal keys have the same holes in the same order.
src = d["source"].encode()
holes = d.get("holes", [])
hb = sum(1 for a, b in zip(holes, holes[1:]) if (a["s"], a["e"]) >= (b["s"], b["e"]))
for h in holes:
    t = src[h["s"]:h["e"]].decode(errors="replace")
    if h["k"] not in ("number", "local", "new") or not t or any(c.isspace() for c in t): hb += 1
    elif h["k"] == "number" and not re.fullmatch(r"[0-9][0-9_.eExXa-fA-FoObB+-]*", t): hb += 1
    elif h["k"] != "number" and "fvar" not in h: hb += 1
import bisect
hs_starts = [h["s"] for h in holes]
def holes_in(r):
    i = bisect.bisect_left(hs_starts, r[2])
    out = []
    while i < len(holes) and holes[i]["s"] < r[5]:
        if holes[i]["e"] <= r[5]: out.append(holes[i]["k"])
        i += 1
    return out
seq = defaultdict(list)
for s in steps:
    if s.get("isSeqItem") and s.get("range"): seq[s["parentTacticId"]].append(s)
nshape = sum(1 for s in steps if "shape" in s)
noshape = sum(1 for s in steps if s.get("isSeqItem") and "shape" not in s)
pairs = pbad = 0
for p, cs in seq.items():
    cs.sort(key=lambda s: s["range"][2])
    for a, b in zip(cs, cs[1:]):
        if a.get("shape") and a.get("shape") == b.get("shape"):
            pairs += 1
            if holes_in(a["range"]) != holes_in(b["range"]): pbad += 1
for s in steps:
    alts = s.get("alternatives", [])
    for a, b in zip(alts, alts[1:]):
        if a["shape"] == b["shape"] and a.get("range") and b.get("range"):
            pairs += 1
            if holes_in(a["range"]) != holes_in(b["range"]): pbad += 1
print(f"shapes: {nshape} sequence items keyed ({noshape} without), {len(holes)} holes; "
      f"{pairs} equal-key neighbours; bad holes {hb}, neighbours with different holes {pbad}")
problems += hb + pbad + noshape

#  Generalized field notation names the constant it resolves to (data gap 1).
FIELD = {"pp.not_dvd_one": "Nat.Prime.not_dvd_one"}
allnamed = {n for t in steps + d["termSteps"] for n in t["namedConstants"]}
# only the text of the declarations extracted (a gallery file selects some of a Mathlib file)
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
# Round 8 (C): Bench/Kinds.lean, Lean that is not a proof.
DK = {x["name"]: x for x in d["declarations"]}
if "Kinds.sumTo" in DK:
    info = lambda n: DK[n].get("info", {})
    srcb = d["source"].encode()
    at = lambda r: srcb[r[2]:r[5]].decode()
    st = info("Kinds.sumTo")
    named.append(("Kinds: sumTo structural, two equations, a recursive call sumTo n",
        st.get("recursion", {}).get("kind") == "structural" and len(st.get("equations", [])) == 2
        and [(c["callee"], [a["text"] for a in c["args"]]) for c in st.get("recursiveCalls", [])] == [("sumTo", ["n"])]))
    m = [t for t in d["termSteps"] if t.get("destructure") and t["range"] and t["range"][2] == st["equations"][0]["range"][2]]
    named.append(("Kinds: sumTo's match prints its patterns 0 and Nat.succ n (n.succ with VLEAN_DOT_FORM), the second introduces n",
        bool(m) and [[p["text"] for p in a.get("printedPatterns", [])] for a in m[0]["destructure"]["alternatives"]] in ([["0"], ["Nat.succ n"]], [["0"], ["n.succ"]])
        and len(m[0]["destructure"]["alternatives"][1]["introduced"]) == 1))
    h = info("Kinds.halve")
    named.append(("Kinds: halve well-founded, termination_by and decreasing_by ranges",
        h.get("recursion", {}).get("kind") == "wellFounded" and at(h["terminationBy"]).startswith("termination_by")
        and at(h["decreasingBy"]).startswith("decreasing_by")))
    named.append(("Kinds: Pair is an abbrev, double has no recursion",
        info("Kinds.Pair").get("abbrev") is True and "recursion" not in info("Kinds.double")))
    tr = info("Kinds.Tree")["inductive"]["constructors"]
    named.append(("Kinds: Tree.node has left, value, right; left and right recursive",
        [(a.get("name"), a["recursive"]) for a in tr[1]["args"]] == [("left", True), ("value", False), ("right", True)]))
    le = info("Kinds.Le3")["inductive"]["constructors"][1]["args"]
    named.append(("Kinds: Le3.step's hypothesis argument has no name and is recursive",
        "name" not in le[-1] and le[-1]["recursive"] and le[-1]["type"]["text"] == "Le3 n m"))
    # (printed in Le3's own scope: the `≼` notation is declared after it, so not in force there)
    pp = info("Kinds.PosPoint")["structure"]
    named.append(("Kinds: PosPoint fields x, y from Point (y default 0), pos a law; parent Point",
        [(f["name"], f.get("from"), f["law"], f.get("default", {}).get("text")) for f in pp["fields"]]
        == [("x", "Kinds.Point", False, None), ("y", "Kinds.Point", False, "0"), ("pos", None, True, None)]
        and [p["structure"] for p in pp["parents"]] == ["Kinds.Point"]))
    named.append(("Kinds: Size is a class",
        info("Kinds.Size")["inductive"]["isClass"] is True))
    i1, i2, i3 = info("Kinds.instSizeNat"), info("Kinds.listSize"), info("Kinds.instDecidableEqColour")
    named.append(("Kinds: instances by fields, by a term, by deriving",
        i1.get("instanceGiven") == "fields" and i1["instance"]["fields"][0]["name"] == "size"
        and i2.get("instanceGiven") == "term" and i3.get("instanceGiven") == "deriving"
        and DK["Kinds.instDecidableEqColour"].get("generatedBy") == "Kinds.Colour"))
    gen = info("Kinds.Tree").get("generated", {})
    named.append(("Kinds: Tree's generated declarations counted, Tree.rec marked",
        gen.get("count") == len(gen.get("names", [])) > 0 and DK["Kinds.Tree.rec"].get("generatedBy") == "Kinds.Tree"))
    named.append(("Kinds: isEven and isOdd one recursive block",
        info("Kinds.isEven")["recursion"]["block"] == ["Kinds.isEven", "Kinds.isOdd"]))
    named.append(("Kinds: the where helper go calls go k (acc + (k + 1) ^ 2)",
        [[a["text"] for a in c["args"]] for c in info("Kinds.sumSquares.go").get("recursiveCalls", [])] == [["k", "acc + (k + 1) ^ 2"]]))
    eqs = [s["rule"].get("equations") for s in steps if s.get("rule") and at(s["range"]).startswith("sumTo")]
    named.append(("Kinds: rw [sumTo, sumTo, sumTo] uses sumTo.eq_2, eq_2, eq_1 (and sumTo_eq's eq_2)",
        [e for e in eqs][-3:] == [["Kinds.sumTo.eq_2"], ["Kinds.sumTo.eq_2"], ["Kinds.sumTo.eq_1"]]))
    pe = info("Kinds.sumTo_eq")["parameters"]
    named.append(("Kinds: sumTo_eq's opening goal: n a parameter, the theorem itself only in scope",
        [H[f]["userName"] for f in pe["parameters"]] == ["n"] and all(H[f]["isAuxDecl"] for f in pe["inScopeOnly"])))
    named.append(("Kinds: theorem by equations calls itself at n",
        [[a["text"] for a in c["args"]] for c in info("Kinds.isEven_two_mul").get("recursiveCalls", [])] == [["n"]]))
    named.append(("Kinds: notation, infix and macro are syntax declarations",
        {info(n).get("syntaxCommand") for n in DK if n.startswith("Kinds.«term") or n == "Kinds.tacticTriv"}
        == {"Lean.Parser.Command.mixfix", "Lean.Parser.Command.notation", "Lean.Parser.Command.macro"}))
    named.append(("Kinds: two examples", sum(1 for n in DK if n.startswith("example@")) == 2))
    nt = info("Kinds.«term_≼_»").get("notation", {})
    nn = info("Kinds.«term‖_‖ₜ»").get("notation", {})
    named.append(("Kinds: infix ≼ for Le3; notation ‖ t ‖ₜ for Tree.node with Tree.leaf; macro has none",
        nt.get("symbols") == [" ≼ "] and nt.get("constants") == ["Kinds.Le3"]
        and nn.get("symbols") == ["‖", "‖ₜ"] and nn.get("constants") == ["Kinds.Tree.node", "Kinds.Tree.leaf"]
        and "notation" not in info("Kinds.tacticTriv")))
    sp = [a for a in info("Kinds.sumTo")["equations"]]
    named.append(("Kinds: sumTo's patterns elaborated: 0 and Nat.succ n (n bound, ℕ)",
        [a["patternTerms"][0]["text"] for a in sp] == ["0", "Nat.succ n"]
        and any(t.get("head") == "Nat.succ" for t in sp[1]["patternTerms"][0]["terms"])))
    named.append(("Kinds: Tree.rec's motive universe is made up",
        DK["Kinds.Tree.rec"].get("universes") == [{"name": "u", "written": False}]))
    named.append(("Kinds: Le3 lives in Prop, Tree does not",
        info("Kinds.Le3")["inductive"]["inProp"] is True and info("Kinds.Tree")["inductive"]["inProp"] is False))
    tn = info("Kinds.Tree")["inductive"]["constructors"][1]["applied"]
    named.append(("Kinds: Tree.node applied without field notation; plain the same",
        tn["text"] == "Tree.node left value right" and tn["plain"] == "Tree.node left value right"))
    ls = DK["Kinds.listSize"]["skeleton"]["binders"]
    named.append(("Kinds: listSize's instance binder is made up, α is written",
        [(b["name"], b["inaccessible"]) for b in ls] == [("α", False), ("inst", True)]))
    named.append(("Kinds: #eval sumTo 4, #check @Tree.node, #eval halve 9, #print sumTo with one message each",
        [(c["kind"].split(".")[-1], (c.get("term") or {}).get("text"), len(c["messages"])) for c in d.get("commands", [])]
        == [("eval", "sumTo 4", 1), ("check", "@Tree.node", 1), ("eval", "halve 9", 1), ("print", "sumTo", 1)]
        and [d["messages"][c["messages"][0]]["text"] for c in d["commands"]][:1] == ["10"]))
# Round 9b. (1) a notation says what it is for: its literal symbols occur in its command, and
# its constants resolve to declarations named in the right-hand side. (2) every skeleton binder
# and constructor argument says whether Lean made its name up; an argument without a name is
# made up. (3) every constructor has `applied.plain`; the ones where it differs from
# `applied.text` are listed. (4) `inProp` on every inductive; a family in Prop has a type
# ending in `Prop`. (5) `#` commands: in source order, inside `source`, their messages inside
# their range; every message's end is not before its start.
src = d["source"]; srcb = src.encode()
def at_bytes(r): return srcb[r[2]:r[5]].decode("utf-8", "replace")
r9 = {"notations": 0, "binders": 0, "args": 0, "plainDiffers": [], "inductives": 0, "commands": 0, "msgsOut": 0}
def binders_of(n):
    for b in n.get("binders", []): yield b
    for c in n.get("args", []): yield from binders_of(c)
    for c in n.get("premises", []): yield from binders_of(c)
    for k in ("arg", "body"):
        if k in n: yield from binders_of(n[k])
skels = [x["skeleton"] for x in d["declarations"] if "skeleton" in x] + [g["targetSkeleton"] for g in G.values() if "targetSkeleton" in g]
for sk in skels:
    for b in binders_of(sk):
        r9["binders"] += 1
        if not isinstance(b.get("inaccessible"), bool): problems += 1; print("binder without inaccessible:", b.get("name"))
for x in d["declarations"]:
    inf = x.get("info") or {}
    if inf.get("syntaxCommand") in ("Lean.Parser.Command.notation", "Lean.Parser.Command.mixfix"):
        r9["notations"] += 1
        nt = inf.get("notation")
        text = at_bytes(x["range"]) if x.get("range") else src
        if not nt or not nt["symbols"] or any(sym.strip() not in text for sym in nt["symbols"]):
            problems += 1; print("notation without its symbols:", x["name"], nt)
        for c in (nt or {}).get("constants", []):
            if c.split(".")[-1] not in text: problems += 1; print("notation constant not named in its command:", x["name"], c)
    elif "notation" in inf: problems += 1; print("notation info on a non-notation:", x["name"])
    ind = inf.get("inductive")
    if ind:
        r9["inductives"] += 1
        if not isinstance(ind.get("inProp"), bool): problems += 1; print("inductive without inProp:", x["name"])
        elif ind["inProp"] and not x["type"].rstrip().endswith("Prop"): problems += 1; print("inProp but type", x["name"], x["type"])
        for c in ind["constructors"]:
            for a in c.get("args", []):
                r9["args"] += 1
                if not isinstance(a.get("inaccessible"), bool) or ("name" not in a and not a["inaccessible"]):
                    problems += 1; print("constructor argument without a made-up flag:", c["name"], a)
            ap = c.get("applied")
            if ap is None: continue
            if not isinstance(ap.get("plain"), str): problems += 1; print("applied without plain:", c["name"]); continue
            if " ".join(ap["plain"].split()) != " ".join(ap["text"].split()): r9["plainDiffers"].append((c["name"], ap["text"], ap["plain"]))
# (6) every equation's patterns have their elaborated terms beside them (null where the info
# tree has none); (7) every universe parameter says whether the source writes it; a written one
# occurs in the source before the declaration ends
r9["patterns"] = r9["patternsNone"] = r9["universes"] = r9["written"] = 0
r9["patternNoneKinds"] = []
for x in d["declarations"]:
    for a in ((x.get("info") or {}).get("equations") or []):
        pt = a.get("patternTerms")
        if pt is None or len(pt) != len(a["patterns"]): problems += 1; print("equation without patternTerms:", x["name"]); continue
        for p_, t_ in zip(a["patterns"], pt):
            r9["patterns"] += 1
            if t_ is None:
                r9["patternsNone"] += 1; r9["patternNoneKinds"].append(at_bytes(p_))
            elif not isinstance(t_.get("text"), str): problems += 1
    for u in x.get("universes") or []:
        r9["universes"] += 1
        if not isinstance(u.get("written"), bool): problems += 1; print("universe without written:", x["name"], u)
        elif u["written"]:
            r9["written"] += 1
            if not re.search(r"(?<![\w.])" + re.escape(u["name"]) + r"(?![\w])", srcb[:x["range"][5]].decode("utf-8", "replace")):
                problems += 1; print("universe said written, not in the source:", x["name"], u)
print(f"round 9b: {r9['patterns']} patterns, {r9['patternsNone']} without an elaborated term {sorted(set(r9['patternNoneKinds']))[:8]}; "
      f"{r9['universes']} universe parameters, {r9['written']} written in the source")
last = -1
for c in d.get("commands", []):
    r9["commands"] += 1
    r = c["range"]
    if r[2] < last or not (0 <= r[2] <= r[5] <= len(srcb)) or not at_bytes(r).lstrip().startswith("#"):
        problems += 1; print("command range:", c)
    last = r[2]
    for k in c["messages"]:
        m = d["messages"][k]
        if not ((r[0], r[1]) <= tuple(m["pos"]) <= (r[3], r[4])): r9["msgsOut"] += 1; problems += 1; print("message outside its command:", c["kind"], m)
for m in d["messages"]:
    if "endPos" in m and tuple(m["endPos"]) < tuple(m["pos"]): problems += 1; print("message ends before it starts:", m)
print(f"round 9b: {r9['notations']} notations, {r9['binders']} skeleton binders and {r9['args']} constructor arguments flagged, "
      f"{r9['inductives']} inductives with inProp, {r9['commands']} # commands ({r9['msgsOut']} messages outside), "
      f"{len(r9['plainDiffers'])} constructors whose plain print differs")
for n_, t_, p_ in r9["plainDiffers"]: print(f"  plain differs: {n_}: {t_!r} / {p_!r}")
# round 10c: every placeholder is a `_` of the source, in order; every declaration body written
# as a term (the term after `:=` of a theorem/def in its range) has a root term step
last = -1; nph = 0
for p_ in d.get("placeholders", []):
    nph += 1
    r = p_["range"]
    if r[2] < last or at_bytes(r) != "_" or not (p_["isProof"] and p_["term"] is None or isinstance((p_["term"] or {}).get("text"), str)):
        problems += 1; print("placeholder:", p_)
    last = r[2]
roots = {(t["range"][2], t["range"][5]) for t in d["termSteps"] if t["parentId"] is None and t["range"]}
print(f"round 10c: {nph} placeholders, {len(roots)} root term steps, "
      f"{sum(1 for v in (d.get('sourceForms') or {}).values() if v['printed'] == 'function')} constants printed in function form")
for n, ok in named: print(f"named case {'ok' if ok else 'FAILED'}: {n}")
problems += sum(not ok for _, ok in named)

sys.exit(1 if problems else 0)
