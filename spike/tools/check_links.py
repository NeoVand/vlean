#!/usr/bin/env python3
"""Sanity checks that ids in an extractor JSON (schema vlean-spike/2) link up.
Usage: python3 tools/check_links.py out/X.json"""
import json, sys
from collections import defaultdict

d = json.load(open(sys.argv[1]))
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

# 4. An assigned goal is not worked on again outside the assigning step's subtree.
def ancestors(s):
    out = set()
    while s["parentTacticId"] is not None:
        out.add(s["parentTacticId"]); s = byid[s["parentTacticId"]]
    return out
anc = {s["id"]: ancestors(s) for s in steps}
viol = 0
for x in steps:
    for m in x["assigned"]:
        for s in steps:
            if s["id"] > x["id"] and x["id"] not in anc[s["id"]] and any(base(k) == m for k in s["goalsBefore"]):
                viol += 1
print(f"assigned goals reappearing later outside the assigning step's subtree: {viol}"); problems += viol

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

# 7. replaces: old fvar in some before-goal context, new fvar in some after-goal context.
rp = defaultdict(int); rbad = 0
for s in steps:
    bctx = {f for k in s["goalsBefore"] for f in G[k]["hyps"]}
    actx = {f for k in s["goalsAfter"] for f in G[k]["hyps"]}
    for r in s["replaces"]:
        rp[(r["basis"], r["heuristic"])] += 1
        if r["oldFVar"] not in bctx or r["newFVar"] not in actx: rbad += 1
print(f"replaces links by basis: {dict(rp) or 'none'}; inconsistent: {rbad}"); problems += rbad

# 8. Reader-level flags.
items = sum(s["isSeqItem"] for s in steps); cont = sum(s["isContainer"] for s in steps)
print(f"isSeqItem: {items} of {len(steps)} nodes; isContainer: {cont}")
sys.exit(1 if problems else 0)
