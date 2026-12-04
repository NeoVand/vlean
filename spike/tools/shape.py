"""Shape of each proof in an extractor output: python3 tools/shape.py OUT.json [-v DEPTH]
Prints, per declaration: lines, tactic nodes, sequence items, nesting, kinds, and (with -v) the outline."""
import json,sys,collections
AUTO={'simp','simpa','omega','linarith','nlinarith','normNum','ring','ringNF','aesop','grind','decide','positivity','fieldSimp','simpAll','dsimp','normCast','pushCast','gcongr','tauto','abel','exactModCast','norm_num','bound','fun_prop','funProp','continuity','measurability','apply_rules','nativeDecide','polyrith','linear_combination','linearCombination','simp_arith','exact_mod_cast','assumption_mod_cast','rfl','trivial','constructor'}
def short(k): 
    k=k.split('.')[-1]
    return k.strip('«»')
d=json.load(open(sys.argv[1])); src=d['source'].encode()
ts=d['tacticSteps']; byid={t['id']:t for t in ts}
def seqdepth(t):
    n=0; p=t.get('parentTacticId')
    while p is not None and p in byid:
        if byid[p].get('isSeqItem'): n+=1
        p=byid[p].get('parentTacticId')
    return n
def seqparent(t):
    p=t.get('parentTacticId')
    while p is not None and p in byid:
        if byid[p].get('isSeqItem'): return p
        p=byid[p].get('parentTacticId')
    return None

for dc in d['declarations']:
    r=dc['range']; a,b=r[2],r[5]
    inside=[t for t in ts if t.get('range') and t['range'][2]>=a and t['range'][2]<b]
    seq=[t for t in inside if t.get('isSeqItem')]
    if not inside: print(dc['kind'],dc['name'],'(no tactics)', 'valueConstants',len(dc['valueConstants'])); continue
    kinds=collections.Counter(short(t['kind']) for t in seq)
    auto=sum(v for k,v in kinds.items() if k in AUTO)
    depths=[seqdepth(t) for t in seq]
    top=[t for t in seq if seqparent(t) is None]
    lines=src[a:b].count(b'\n')+1
    print(f"\n{dc['kind']} {dc['name']}: lines {lines}, nodes {len(inside)}, seqItems {len(seq)}, top-level {len(top)}, maxNest {max(depths)}, auto {auto}, lemmas {len(dc['valueConstants'])}")
    print('   kinds',kinds.most_common(14))
    if '-v' in sys.argv:
        def show(t,ind):
            kids=[u for u in seq if seqparent(u)==t['id']]
            txt=src[t['range'][2]:t['range'][2]+90].decode(errors='replace').split('\n')[0]
            def cnt(x): 
                c=[u for u in seq if seqparent(u)==x['id']]; return 1+sum(cnt(u) for u in c)
            print('   '+'  '*ind+f"[{short(t['kind'])}|{cnt(t)}] {txt[:80]}")
            if ind<int(sys.argv[sys.argv.index('-v')+1]):
                for u in kids: show(u,ind+1)
        for t in top: show(t,0)
