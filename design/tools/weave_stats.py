"""Feasibility numbers for two candidate views.
weave: for each proof, how many granted things are 'live' (introduced, and still to be used later) at each step.
stage: at the fattest state of each proof, how many granted things are of a drawable kind.
Analysis only; textual classification here is rough and is not product logic."""
import json,sys,re,collections
def load(p): return json.load(open(p))
def used(d,st):
    u=set()
    for a in st.get('anatomy') or []:
        u|=set(d['anatomies'][a].get('usedFVars') or [])
    return u
def run(path):
    d=load(path); ts=d['tacticSteps']; byid={t['id']:t for t in ts}
    decls=d['declarations']
    for dc in decls:
        r=dc['range']; 
        if not r: continue
        rows=[t for t in ts if t.get('isSeqItem') and t.get('range') and r[2]<=t['range'][2]<r[5]]
        rows.sort(key=lambda t:(t['range'][2],-t['range'][5]))
        if len(rows)<8: continue
        # all non-seq tactic nodes inside a row's range but not inside a child row contribute uses to that row
        def owner(t):
            x=t
            while x is not None and not x.get('isSeqItem'):
                x=byid.get(x.get('parentTacticId'))
            return x['id'] if x else None
        uses=collections.defaultdict(set)
        for t in ts:
            if not t.get('range') or not (r[2]<=t['range'][2]<r[5]): continue
            o=owner(t)
            if o is not None: uses[o]|=used(d,t)
        # term steps too
        for t in d.get('termSteps',[]):
            if not t.get('range') or not (r[2]<=t['range'][2]<r[5]): continue
            pt=byid.get(t.get('parentTacticId')); 
            x=pt
            while x is not None and not x.get('isSeqItem'): x=byid.get(x.get('parentTacticId'))
            if x is not None:
                for a in ([t['anatomy']] if isinstance(t.get('anatomy'),int) else (t.get('anatomy') or [])):
                    uses[x['id']]|=set(d['anatomies'][a].get('usedFVars') or [])
        idx={t['id']:i for i,t in enumerate(rows)}
        birth={}; last={}; 
        def hyps(gs):
            s=[]
            for g in gs or []:
                s+=d['goals'].get(g,{}).get('hyps',[])
            return s
        # signature hyps: those in the first row's goalsBefore
        for h in hyps(rows[0].get('goalsBefore')): birth[h]=-1
        for i,t in enumerate(rows):
            before=set(hyps(t.get('goalsBefore')))
            for h in hyps(t.get('produced') or t.get('goalsAfter')):
                if h not in before and h not in birth: birth[h]=i
            for h in uses[t['id']]:
                if h in birth: last[h]=i
        def vis(h):
            hy=d['hyps'].get(h,{}); return not hy.get('isInstImplicit') and not hy.get('isImplementationDetail') and not hy.get('isAuxDecl')
        H=[h for h in birth if vis(h)]
        dead=[h for h in H if h not in last]
        n=len(rows); load_=[0]*n; inscope=[0]*n
        for h in H:
            if h in last:
                for i in range(max(birth[h],0),last[h]+1): load_[i]+=1
        for i,t in enumerate(rows):
            inscope[i]=len([h for h in set(hyps(t.get('goalsBefore'))) if vis(h)])
        life=sorted([last[h]-max(birth[h],0) for h in H if h in last])
        usecount=collections.Counter()
        for t in rows:
            for h in uses[t['id']]:
                if h in birth: usecount[h]+=1
        top=sorted(usecount.items(),key=lambda kv:-kv[1])[:5]
        print(f"{dc['name'][:44]:44s} rows {n:4d} | granted things {len(H):3d}, never used {len(dead):3d} | in scope max {max(inscope):3d} | live (still needed) max {max(load_):3d} median {sorted(load_)[n//2]:3d} | lifetime median {life[len(life)//2] if life else 0} max {life[-1] if life else 0} | most used: "+", ".join(f"{d['hyps'][h]['userName']}×{c}" for h,c in top))
        # stage coverage at fattest state
        fat=max(rows,key=lambda t:len([h for h in set(hyps(t.get('goalsBefore'))) if vis(h)]))
        hs=[d['hyps'][h] for h in dict.fromkeys(hyps(fat.get('goalsBefore')[:1])) if vis(h)]
        cls=collections.Counter()
        for hy in hs:
            ty=hy['type']
            if not hy.get('isProp'):
                if re.match(r'^(Type|Sort)',ty): cls['type']+=1
                elif re.match(r'^(Set|Finset) ',ty): cls['set']+=1
                elif ty in ('ℕ','ℝ','ℤ','ℚ','ℝ≥0','ℝ≥0∞'): cls['number']+=1
                elif '→' in ty: cls['function']+=1
                else: cls['element/other object']+=1
            else:
                if re.search(r'∀|∃',ty): cls['fact: quantified']+=1
                elif re.search(r' (<|≤|>|≥) ',ty): cls['fact: order']+=1
                elif re.search(r' (∈|∉|⊆|⊂) ',ty): cls['fact: membership/subset']+=1
                elif ' = ' in ty or ' ≠ ' in ty: cls['fact: equation']+=1
                else: cls['fact: named property']+=1
        print("      fattest state:",dict(cls))
for p in sys.argv[1:]:
    print("==",p.split('/')[-1]); run(p)
