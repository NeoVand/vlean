"""Plot 'the weave' for one proof from the extractor's JSON, as a static SVG.
A design check on real data, not product code.
usage: weave_svg.py FILE.json DECL_SUBSTRING OUT.svg [rowH]"""
import json,sys,collections,html
path,want,out=sys.argv[1:4]; RH=float(sys.argv[4]) if len(sys.argv)>4 else 16
far = RH<8
d=json.load(open(path)); ts=d['tacticSteps']; byid={t['id']:t for t in ts}
dc=[x for x in d['declarations'] if want in x['name'] and x['range']]
dc=max(dc,key=lambda x:x['range'][5]-x['range'][2]); r=dc['range']
rows=[t for t in ts if t.get('isSeqItem') and t.get('range') and r[2]<=t['range'][2]<r[5]]
rows.sort(key=lambda t:(t['range'][2],-t['range'][5]))
# drop bullet rows that only wrap one child starting at the same place (·), keep it simple: drop kind cdot
rows=[t for t in rows if not t['kind'].endswith('cdot') and not t['kind'].endswith('«tactic_<;>_»') and t['kind']!='null']
idx={t['id']:i for i,t in enumerate(rows)}
def owner(t):
    x=t
    while x is not None and x['id'] not in idx: x=byid.get(x.get('parentTacticId'))
    return x['id'] if x else None
def anat(t):
    a=t.get('anatomy'); return [a] if isinstance(a,int) else (a or [])
uses=collections.defaultdict(set)
for t in ts:
    if t.get('range') and r[2]<=t['range'][2]<r[5]:
        o=owner(t)
        if o is not None:
            for a in anat(t): uses[o]|=set(d['anatomies'][a].get('usedFVars') or [])
for t in d.get('termSteps',[]):
    if t.get('range') and r[2]<=t['range'][2]<r[5]:
        x=byid.get(t.get('parentTacticId')); o=owner(x) if x else None
        if o is not None:
            for a in anat(t): uses[o]|=set(d['anatomies'][a].get('usedFVars') or [])
# A block's recorded term contains its inner steps' terms, so a fact used inside a block would
# also count as used by the block. Count a use only at the innermost step: take away from each
# row whatever its inner rows use. (A fact used both by a block directly and inside it is then
# counted once, inside. The extractor should record direct uses; until then this is the rule.)
def seq_parent(t):
    x=byid.get(t.get('parentTacticId'))
    while x is not None and x['id'] not in idx: x=byid.get(x.get('parentTacticId'))
    return x['id'] if x else None
inner=collections.defaultdict(set)
for t in rows:
    p_=seq_parent(t)
    while p_ is not None:
        inner[p_]|=uses[t['id']]
        p_=seq_parent(byid[p_])
for t in rows: uses[t['id']]=uses[t['id']]-inner[t['id']]
def hyps(gs):
    s=[]
    for g in gs or []: s+=d['goals'].get(g,{}).get('hyps',[])
    return s
def isfact(h):
    hy=d['hyps'][h]; return hy.get('isProp') and not hy.get('isInstImplicit') and not hy.get('isImplementationDetail')
# A hypothesis rewritten in place (rw ... at h, subst, rcases on h) is a new variable in Lean.
# Its line continues the old one: follow the extractor's `replaces` links back to the first.
# Links with basis sameName are the extractor's heuristic; this sketch follows them too.
alias={}
for t in ts:
    if t.get('range') and r[2]<=t['range'][2]<r[5]:
        for rp in t.get('replaces') or []:
            if rp['newFVar']!=rp['oldFVar']: alias.setdefault(rp['newFVar'],rp['oldFVar'])
def root(h):
    seen=set()
    while h in alias and h not in seen: seen.add(h); h=alias[h]
    return h
birth={}; usedat=collections.defaultdict(list)
for h in hyps(rows[0].get('goalsBefore')): birth.setdefault(root(h),-1)
for i,t in enumerate(rows):
    before=set(hyps(t.get('goalsBefore')))
    for h in hyps(t.get('produced') or t.get('goalsAfter')):
        if h not in before and root(h) not in birth and root(h) in d['hyps']: birth[root(h)]=i
for i,t in enumerate(rows):
    for h in sorted({root(h) for h in uses[t['id']]}):
        if h in birth and birth[h]<i: usedat[h].append(i)
facts=[h for h in birth if isfact(h)]
facts.sort(key=lambda h:(birth[h], -(usedat[h][-1] if usedat[h] else birth[h])))
# lanes: first fit, lane 0 nearest the text
lanes=[]; lane={}
for h in facts:
    b=birth[h]; e=usedat[h][-1] if usedat[h] else b
    for k,end in enumerate(lanes):
        if end < b: lanes[k]=e; lane[h]=k; break
    else: lanes.append(e); lane[h]=len(lanes)-1
NL=len(lanes); LW=(9 if not far else 3)
src=d['source'].encode()
mind=min(t['depth'] for t in rows)
# nesting by seq ancestors
def nest(t):
    n=0; x=byid.get(t.get('parentTacticId'))
    while x is not None:
        if x['id'] in idx: n+=1
        x=byid.get(x.get('parentTacticId'))
    return n
top=30 if not far else 6; gx=24+NL*LW; W=gx+(640 if not far else 60); H=top+len(rows)*RH+16
ink='#14312F'; sec='#5E6B68'; teal='#1F6F6B'; coral='#D9634C'; gold='#D99A1E'; hair='#E6DFD0'
o=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="DejaVu Sans Mono, monospace" font-size="11">',
   f'<rect width="{W}" height="{H}" fill="#FBF8F1"/>']
def y(i): return top+(i+0.5)*RH
for i,t in enumerate(rows):
    n=nest(t)
    if not far:
        txt=src[t['range'][2]:t['range'][5]].decode().split('\n')[0]
        if len(txt)>74: txt=txt[:73]+'…'
        o.append(f'<text x="{gx+16+n*14}" y="{y(i)+3.5}" fill="{ink}">{html.escape(txt)}</text>')
        o.append(f'<text x="{W-8}" y="{y(i)+3.5}" fill="{sec}" text-anchor="end" font-size="9">{t["range"][0]}</text>')
    else:
        o.append(f'<rect x="{gx+6+n*4}" y="{y(i)-RH*0.35}" width="{max(6,40-n*4)}" height="{RH*0.7}" fill="{hair}"/>')
dead=0
for h in facts:
    x=gx-6-lane[h]*LW; b=birth[h]; us=usedat[h]
    yb=y(b) if b>=0 else top-4
    if not us:
        dead+=1
        o.append(f'<circle cx="{x}" cy="{yb}" r="{2.6 if not far else 1.2}" fill="none" stroke="{coral}" stroke-width="1.2"/>')
        continue
    n=len(us); col=teal; sw=(1.2+min(n,6)*0.45) if not far else (0.8+min(n,6)*0.25)
    o.append(f'<line x1="{x}" y1="{yb}" x2="{x}" y2="{y(us[-1])}" stroke="{col}" stroke-width="{sw}" stroke-linecap="round" opacity="0.85"/>')
    if b>=0 and not far: o.append(f'<path d="M{x} {yb} H{gx+2}" stroke="{col}" stroke-width="1" fill="none" opacity="0.55"/>')
    o.append(f'<circle cx="{x}" cy="{yb}" r="{3 if not far else 1.3}" fill="{col}"/>')
    for u in us:
        o.append(f'<circle cx="{x}" cy="{y(u)}" r="{2.2 if not far else 1.1}" fill="#FBF8F1" stroke="{col}" stroke-width="{1.3 if not far else 0.8}"/>')
        if not far: o.append(f'<path d="M{x+2.5} {y(u)} H{gx+2}" stroke="{col}" stroke-width="0.7" fill="none" opacity="0.35" stroke-dasharray="1.5 2"/>')
    if not far and n>=3:
        nm=d['hyps'][h]['userName']
        o.append(f'<text x="{x}" y="{yb-6 if b>=0 else top-10}" fill="{teal}" text-anchor="middle" font-size="9">{html.escape(nm)}</text>')
o.append('</svg>')
open(out,'w').write('\n'.join(o))
maxlive=max(sum(1 for h in facts if usedat[h] and max(birth[h],0)<=i<=usedat[h][-1]) for i in range(len(rows)))
print(f"{dc['name']}: rows {len(rows)}, facts {len(facts)}, never used {dead}, lanes {NL}, most facts needed at once {maxlive}; top:",
      ", ".join(f"{d['hyps'][h]['userName']}×{len(usedat[h])}" for h in sorted(facts,key=lambda h:-len(usedat[h]))[:6]))
