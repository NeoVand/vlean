#!/usr/bin/env python3
"""Human-readable dump of an extractor JSON file (schema vlean-spike/2).
Usage: python3 tools/dump.py out/Euclid.json [--terms] [--all] [--anatomy]
  default    only tactic steps marked isSeqItem (about one per source line)
  --all      every tactic node, synthetic ones included
  --terms    also term steps
  --anatomy  also each step's anatomy (head, arguments, used hypotheses) and replaces links"""
import json, sys

d = json.load(open(sys.argv[1]))
G, H, A, C = d["goals"], d["hyps"], d["anatomies"], d["constants"]
SRC = d["source"].encode()
flags = set(sys.argv[2:])

def text(r): return SRC[r[2]:r[5]].decode() if r else ""
def loc(r): return f"{r[0]}:{r[1]}-{r[3]}:{r[4]}" if r else "?"
def hname(f): return H.get(f, {}).get("userName", f)

def hyp_lines(ids, overrides, ind):
    ov = {o["fvarId"]: o for o in overrides or []}
    out = []
    for f in ids:
        h = dict(H[f])
        if f in ov:
            if "hyp" in ov[f]: h = ov[f]["hyp"]
            else: h["userName"] = ov[f]["userName"]
        if h["isImplementationDetail"]: continue
        v = f" := {h['value']}" if h.get("value") else ""
        out.append(f"{ind}{h['userName']} : {h['type']}{v}")
    return out

def goal_str(key, ind="      "):
    g = G[key]
    head = f"{ind}case {g['caseTag']}   [{key}]" if g.get("caseTag") else f"{ind}[{key}]"
    return "\n".join([head] + hyp_lines(g["hyps"], g.get("hypOverrides"), ind + "  ")
                     + [f"{ind}  ⊢ {g['type']}"])

def args_lines(args, ind):
    out = []
    for x in args:
        if x["binder"] != "explicit" and x["kind"] == "term": continue
        s = f"{ind}[{x['idx']}] {x['kind']}"
        if x["kind"] == "hyp": s += f" {hname(x['ref'])}"
        elif "ref" in x: s += f" {x['ref']}"
        if "text" in x: s += f"  `{x['text']}`"
        if "head" in x: s += f"  (head {x['head']})"
        out.append(s)
        out += args_lines(x.get("args", []), ind + "    ")
        if "body" in x:
            out.append(f"{ind}    fun {' '.join(x.get('lambda', []))} => (head {x['body'].get('head')})")
            out += args_lines(x["body"].get("args", []), ind + "      ")
    return out

def anatomy_lines(i, ind="   "):
    a = A[i]
    out = [f"{ind}anatomy: head {a['headKind']} {a.get('head', '')}  size {a['size']}"
           + (f"  `{a['text']}`" if a.get("text") else "")]
    if a.get("head") in C:
        c = C[a["head"]]
        out.append(f"{ind}  {a['head']} : {c['type']}")
    out.append(f"{ind}  uses: {', '.join(hname(f) for f in a['usedFVars']) or '-'}")
    out += args_lines(a["args"], ind + "  ")
    return out

print(f"# {d['file']}  (Lean {d['leanVersion']})  {d['stats']}")
for x in d["declarations"]:
    print(f"decl {x['kind']} {x['name']} : {x['type']}")
for m in d["messages"]:
    print(f"msg {m['severity']} {m['pos'][0]}:{m['pos'][1]} {m['text'][:200]}")
for s in d["tacticSteps"]:
    if "--all" not in flags and not s["isSeqItem"]: continue
    print(f"\n== step {s['id']} (parent {s['parentTacticId']}) {loc(s['range'])} {s['kind']}"
          + ("" if s["original"] else " [synthetic]"))
    print("   " + text(s["range"]).replace("\n", "\n   "))
    print("   before:")
    for k in s["goalsBefore"]: print(goal_str(k))
    print("   after:" + ("  (no goals)" if not s["goalsAfter"] else ""))
    for k in s["goalsAfter"]: print(goal_str(k))
    if "--anatomy" in flags:
        for i in s["anatomy"]: print("\n".join(anatomy_lines(i)))
        for r in s["replaces"]:
            print(f"   replaces: {hname(r['newFVar'])} [{r['newFVar']}] <- [{r['oldFVar']}] "
                  f"({r['basis']}{', heuristic' if r['heuristic'] else ''})")
if "--terms" in flags:
    for t in d["termSteps"]:
        print(f"\n-- term {t['id']} (parent {t['parentId']}) {loc(t['range'])} {t['kind']} head={t['headConst']}")
        print("   " + text(t["range"]).replace("\n", "\n   "))
        print(f"   expected: {t['expectedType']}\n   type:     {t['type']}")
        print("   ctx: " + "; ".join(hyp_lines(t["ctx"], t.get("ctxOverrides"), "")))
        if "--anatomy" in flags: print("\n".join(anatomy_lines(t["anatomy"])))
