#!/usr/bin/env python3
"""Sanity checks that ids in an extractor JSON link up.
Usage: python3 tools/check_links.py out/X.json"""
import json, sys
from collections import defaultdict

d = json.load(open(sys.argv[1]))
steps = d["tacticSteps"]; byid = {s["id"]: s for s in steps}
ids = [g["mvarId"] for s in steps for g in s["goalsBefore"] + s["goalsAfter"]]

# 1. Sequential composition: inside a tactic sequence, the goals after child i are the
#    goals before child i+1.
seq_ok = seq_bad = 0
kids = defaultdict(list)
for s in steps:
    if s["parentTacticId"] is not None: kids[s["parentTacticId"]].append(s)
bad_examples = []
for p, cs in kids.items():
    if byid[p]["kind"] != "Lean.Parser.Tactic.tacticSeq1Indented": continue
    for a, b in zip(cs, cs[1:]):
        ga = [g["mvarId"] for g in a["goalsAfter"]]; gb = [g["mvarId"] for g in b["goalsBefore"]]
        if ga == gb: seq_ok += 1
        else:
            seq_bad += 1; bad_examples.append((a["id"], b["id"], ga, gb))
print(f"sequence links: {seq_ok} ok, {seq_bad} mismatched")
for e in bad_examples[:5]: print("   mismatch", e)

# 2. A goal id always denotes the same goal (same target and hypotheses) wherever it appears
#    in a 'before' list (an mvar's declaration is immutable).
seen = {}; conflicts = 0
for s in steps:
    for g in s["goalsBefore"] + s["goalsAfter"]:
        key = (g["type"], tuple(h["fvarId"] for h in g["hyps"]))
        if g["mvarId"] in seen and seen[g["mvarId"]] != key: conflicts += 1
        seen[g["mvarId"]] = key
print(f"distinct goal mvars: {len(seen)}; mvars whose printed target/context differs between occurrences: {conflicts}")

# 3. An fvar id always has the same user name and type.
fv = defaultdict(set)
for s in steps:
    for g in s["goalsBefore"] + s["goalsAfter"]:
        for h in g["hyps"]: fv[h["fvarId"]].add((h["userName"], h["type"]))
for t in d["termSteps"]:
    for h in t["hyps"]: fv[h["fvarId"]].add((h["userName"], h["type"]))
multi = {k: v for k, v in fv.items() if len(v) > 1}
print(f"distinct fvars: {len(fv)}; fvars with >1 (name,type): {len(multi)}")
for k, v in list(multi.items())[:5]: print("  ", k, v)

# 4. Hypothesis persistence across consecutive original top-level steps.
persist = 0; total = 0
for p, cs in kids.items():
    for a, b in zip(cs, cs[1:]):
        if not a["goalsAfter"] or not b["goalsBefore"]: continue
        fa = {h["fvarId"] for h in a["goalsAfter"][0]["hyps"]}
        fb = {h["fvarId"] for h in b["goalsBefore"][0]["hyps"]}
        total += 1; persist += fa <= fb or fb <= fa
print(f"consecutive sibling pairs where one hyp-set contains the other: {persist}/{total}")

# 5. A goal assigned by step X (in its goalsBefore, assigned in its mctxAfter) is not worked on
#    again by any later step outside X's own subtree.
def ancestors(s):
    out = set()
    while s["parentTacticId"] is not None:
        out.add(s["parentTacticId"]); s = byid[s["parentTacticId"]]
    return out
anc = {s["id"]: ancestors(s) for s in steps}
viol = []
for x in steps:
    for m in x["assigned"]:
        for s in steps:
            if s["id"] > x["id"] and x["id"] not in anc[s["id"]] and \
               any(g["mvarId"] == m for g in s["goalsBefore"]):
                viol.append((x["id"], m, s["id"]))
print(f"assigned goals reappearing later outside the consuming step's subtree: {len(viol)}")
for v in viol[:5]: print("  ", v)
