"""Plot a whole file the way a proof's threads are plotted: declarations down the page,
a line from each one to the later ones that use it. A design check on real data, not
product code.
usage: file_weave_svg.py FILE.json OUT.svg [pxPerLine]

Rules tried here:
- A declaration whose source range lies inside another's (constructors, generated
  `ext_iff`, `simps` lemmas) is part of that one; its uses count for the outer one.
- Theorems are facts: their lines go in the left gutter.
- Definitions, structures and instances are objects. Their lines were plotted too (pass
  `objects` as a fourth argument) and are a wall: in Sensitivity.lean every definition is
  in nearly every later statement. So they are not threads; by default they are pale
  blocks with the number of later declarations that mention them.
- A use in the statement (the user is ABOUT it) is a filled square; a use only in the
  proof or body is a ring.
- Nothing in the file uses it: it is a result the file hands on. Marked with a diamond.
- Named in a later proof's text but not in the term Lean built (Sensitivity.lean line
  286 names `f_zero` in a `simp only` list; it holds by `rfl` and leaves no trace). The
  extractor does not record this yet, so THIS SCRIPT GUESSES it by looking for the
  short name as a whole word in later source text. A guess, for the design check only;
  the product must take it from Lean. Drawn as a small dotted ring.
"""
import json, sys, html, re
path, out = sys.argv[1:3]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 2.4
OBJ = len(sys.argv) > 4 and sys.argv[4] == 'objects'
d = json.load(open(path))
cn = d.get('constantNames', [])
nm = lambda c: cn[c] if isinstance(c, int) else c
ds = [x for x in d['declarations'] if x.get('range')]
ds.sort(key=lambda x: (x['range'][2], -x['range'][5]))
# fold inner declarations into the outer one
outer = {}
tops = []
for x in ds:
    host = next((t for t in reversed(tops) if t['range'][2] <= x['range'][2] and x['range'][5] <= t['range'][5]), None)
    if host is None: tops.append(x); outer[x['name']] = x['name']
    else: outer[x['name']] = host['name']
members = {t['name']: [x for x in ds if outer[x['name']] == t['name']] for t in tops}
names = set(outer)
steps = lambda t: sum(1 for s in d['tacticSteps'] if s.get('isSeqItem') and s.get('range') and t['range'][2] <= s['range'][2] < t['range'][5])
FACT = {'theorem', 'lemma'}
idx = {t['name']: i for i, t in enumerate(tops)}
use = {}  # (maker, user) -> 'about' | 'in'
for t in tops:
    about, inside = set(), set()
    for m in members[t['name']]:
        about |= {outer[nm(c)] for c in m.get('typeConstants', []) if nm(c) in names}
        inside |= {outer[nm(c)] for c in m.get('valueConstants', []) if nm(c) in names}
    for a in about | inside:
        if a != t['name'] and idx[a] < idx[t['name']]:
            use[(a, t['name'])] = 'about' if a in about else 'in'
src = d['source'].encode()
body = {t['name']: src[t['range'][2]:t['range'][5]].decode(errors='replace') for t in tops}
strip_comments = lambda s: re.sub(r'/-.*?-/', '', re.sub(r'--.*', '', s), flags=re.S)
for a in tops:
    if a['kind'] not in FACT: continue
    last = a['name'].split('.')[-1]
    if len(last) < 4: continue
    # the bare last component only when it has an underscore; otherwise it must be written
    # with its namespace (`card H` is not `Q.card`: the first version of this guess said it was)
    parts = a['name'].split('.')
    forms = [re.escape('.'.join(parts[i:])) for i in range(len(parts) - 1)] + ([re.escape(last)] if '_' in last else [])
    pat = re.compile(r'(?<![\w.])(?:' + '|'.join(forms) + r")(?![\w'])")
    for u in tops:
        if idx[u['name']] > idx[a['name']] and (a['name'], u['name']) not in use and pat.search(strip_comments(body[u['name']])):
            use[(a['name'], u['name'])] = 'named'
users = {t['name']: sorted((u for (a, u) in use if a == t['name']), key=idx.get) for t in tops}

# geometry: the file's own lines, scaled; a floor so one-liners stay visible
MINH, GAP, TOP = 15, 4, 46
y = {}; cur = TOP
for t in tops:
    h = max(MINH, (t['range'][3] - t['range'][0] + 1) * K)
    y[t['name']] = (cur, h); cur += h + GAP
H = cur + 40
mid = lambda n: y[n][0] + y[n][1] / 2

def lanes(kind_pred):
    """first-fit lanes in order of birth, for makers that have users"""
    ls = []; lane = {}
    for t in tops:
        if not kind_pred(t) or not users[t['name']]: continue
        a, b = idx[t['name']], idx[users[t['name']][-1]]
        for i, end in enumerate(ls):
            if end < a: ls[i] = b; lane[t['name']] = i; break
        else:
            ls.append(b); lane[t['name']] = len(ls) - 1
    return lane, len(ls)
isfact = lambda t: t['kind'] in FACT
lf, nf = lanes(isfact)
lo, no = lanes(lambda t: not isfact(t)) if OBJ else ({}, 0)
LW = 9
X0 = 30 + nf * LW + 14          # left edge of the blocks
BW = 330                         # block width
XR = X0 + BW + 14                # first object lane
W = max(XR + no * LW + 30, X0 + 470)
INK, SEC, TEAL, GOLD, PAPER = '#16302b', '#6b7a76', '#2f7f79', '#c98a1b', '#fbf8f1'
o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}" font-family="Source Sans 3, DejaVu Sans, sans-serif">',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>',
     f'<text x="{X0}" y="20" font-size="13" fill="{INK}" font-weight="600">{html.escape(d["file"].replace(".lake/packages/mathlib/", ""))}</text>',
     f'<text x="{X0-14}" y="36" font-size="10" fill="{TEAL}" text-anchor="end">results</text>',
     ] + ([f'<text x="{XR}" y="36" font-size="10" fill="{SEC}">definitions</text>'] if OBJ else [])
def thread(n, x, col):
    us = users[n]; w = min(1 + 0.45 * len(us), 4)
    s = [f'<line x1="{x}" y1="{mid(n):.1f}" x2="{x}" y2="{mid(us[-1]):.1f}" stroke="{col}" stroke-width="{w:.2f}" opacity="0.75"/>',
         f'<circle cx="{x}" cy="{mid(n):.1f}" r="3.2" fill="{col}"/>']
    for u in us:
        if use[(n, u)] == 'named': s.append(f'<circle cx="{x}" cy="{mid(u):.1f}" r="2.8" fill="{PAPER}" stroke="{col}" stroke-width="1.1" stroke-dasharray="1.2 1.4"/>')
        elif use[(n, u)] == 'about': s.append(f'<rect x="{x-2.6}" y="{mid(u)-2.6:.1f}" width="5.2" height="5.2" fill="{col}"/>')
        else: s.append(f'<circle cx="{x}" cy="{mid(u):.1f}" r="2.8" fill="{PAPER}" stroke="{col}" stroke-width="1.3"/>')
    return s
for t in tops:
    n = t['name']; yy, h = y[n]; fact = isfact(t)
    short = n.split('.', 1)[1] if n.count('.') and n.split('.')[0] in ('Sensitivity', 'Konigsberg', 'Theorems100', 'Bertrand', 'Nat') else n
    ln = t['range'][3] - t['range'][0] + 1
    fill = PAPER if fact else '#ece8dc'
    o.append(f'<rect x="{X0}" y="{yy:.1f}" width="{BW}" height="{h:.1f}" rx="3" fill="{fill}" stroke="{INK if fact else SEC}" stroke-width="{1 if fact else 0.6}"/>')
    o.append(f'<text x="{X0+8}" y="{yy+11.5:.1f}" font-size="11" fill="{INK}">{html.escape(short)}</text>')
    lab = (t['kind'] if not fact else '') + (f' · in {len(users[n])} later' if not fact and users[n] and not OBJ else '') + (f' · {ln} lines' if fact and ln > 1 else '')
    o.append(f'<text x="{X0+BW-8}" y="{yy+11.5:.1f}" font-size="9.5" fill="{SEC}" text-anchor="end">{html.escape(lab.strip(" ·"))}</text>')
    if n in lf:
        x = X0 - 14 - lf[n] * LW
        o.append(f'<line x1="{x}" y1="{mid(n):.1f}" x2="{X0}" y2="{mid(n):.1f}" stroke="{TEAL}" stroke-width="0.8"/>'); o += thread(n, x, TEAL)
    elif n in lo:
        x = XR + lo[n] * LW
        o.append(f'<line x1="{X0+BW}" y1="{mid(n):.1f}" x2="{x}" y2="{mid(n):.1f}" stroke="{SEC}" stroke-width="0.8"/>'); o += thread(n, x, SEC)
    elif fact:
        o.append(f'<path d="M{X0-13} {mid(n):.1f} l5 -5 l5 5 l-5 5z" fill="{GOLD}"/>')
o.append(f'<text x="{X0}" y="{H-24:.0f}" font-size="10" fill="{SEC}">● stated here   ○ in a later proof Lean built   ◆ nothing in this file uses it</text>')
o.append(f'<text x="{X0}" y="{H-10:.0f}" font-size="10" fill="{SEC}">◌ named in a later proof, not in what Lean built (guessed from the text)</text>')
o.append('</svg>')
open(out, 'w').write('\n'.join(o))
nu = sum(1 for t in tops if isfact(t) and not users[t['name']])
print(f"{d['file']}: {len(tops)} declarations ({len(ds)} with parts), {sum(isfact(t) for t in tops)} results, {nu} handed on, {len(use)} uses; lanes {nf} left, {no} right; {W:.0f}x{H:.0f}")
