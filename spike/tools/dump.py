#!/usr/bin/env python3
"""Human-readable dump of an extractor JSON file.
Usage: python3 tools/dump.py out/Euclid.json [--terms] [--all]
By default shows only tactic steps whose syntax is original (written in the file)."""
import json, sys

def goal_str(g, ind="      "):
    lines = []
    if g.get("caseTag"): lines.append(f"{ind}case {g['caseTag']}   [{g['mvarId'][-12:]}]")
    else: lines.append(f"{ind}[{g['mvarId'][-12:]}]")
    for h in g["hyps"]:
        if h["isImplementationDetail"]: continue
        v = f" := {h['value']}" if h.get("value") else ""
        lines.append(f"{ind}  {h['userName']} : {h['type']}{v}")
    lines.append(f"{ind}  ⊢ {g['type']}")
    return "\n".join(lines)

def main():
    d = json.load(open(sys.argv[1]))
    show_all = "--all" in sys.argv
    print(f"# {d['file']}  (Lean {d['leanVersion']})")
    for x in d["declarations"]:
        print(f"decl {x['kind']} {x['name']} : {x['type']}")
    for m in d["messages"]:
        print(f"msg {m['severity']} {m['pos']['line']}:{m['pos']['col']} {m['text'][:200]}")
    for s in d["tacticSteps"]:
        if not s["original"] and not show_all: continue
        r = s["range"]
        loc = f"{r['start']['line']}:{r['start']['col']}-{r['stop']['line']}:{r['stop']['col']}" if r else "?"
        print(f"\n== step {s['id']} (parent {s['parentTacticId']}, depth {s['depth']}) {loc} {s['kind']}"
              + ("" if s["original"] else " [synthetic]"))
        print("   " + s["text"].replace("\n", "\n   "))
        print("   before:")
        for g in s["goalsBefore"]: print(goal_str(g))
        print("   after:" + ("  (no goals)" if not s["goalsAfter"] else ""))
        for g in s["goalsAfter"]: print(goal_str(g))
    if "--terms" in sys.argv:
        for t in d["termSteps"]:
            r = t["range"]
            print(f"\n-- term {t['id']} (parent {t['parentId']}) {r['start']['line']}:{r['start']['col']} {t['kind']} head={t['headConst']}")
            print("   " + t["text"].replace("\n", "\n   "))
            print(f"   expected: {t['expectedType']}\n   type:     {t['type']}")
            print("   ctx: " + ", ".join(f"{h['userName']} : {h['type']}" for h in t["hyps"] if not h["isImplementationDetail"]))

main()
