"""Plot what each gallery theorem stands on, all at one scale: a skyline.
A design check on real data, not product code.
usage: skyline_svg.py GALLERY_DIR OUT.svg [pxPerLayer] [pxPerConstant]

One tower per entry: its main declaration's `tower.all.profile`. A layer is a band;
its width is the number of constants on that layer, split by library area. Layer 0 (at
the bottom) holds constants that refer to nothing; a constant sits one layer above the
highest thing it refers to; the theorem is alone at the top. Same scale for every tower.
"""
import json, sys, html, os
gdir, out = sys.argv[1:3]
PL = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0
PC = float(sys.argv[4]) if len(sys.argv) > 4 else 0.11
ix = json.load(open(os.path.join(gdir, 'index.json'))); es = ix['entries'] if isinstance(ix, dict) else ix
INK, SEC, PAPER = '#16302b', '#6b7a76', '#fbf8f1'
PAL = {'Lean core': '#8a8f8c', 'Mathlib.Algebra': '#7a5a3a', 'Mathlib.Order': '#3f5f7a', 'Mathlib.Data': '#9a8455',
       'Mathlib.Topology': '#5b7a6a', 'Mathlib.Analysis': '#a0624f', 'Mathlib.NumberTheory': '#34506b',
       'Mathlib.MeasureTheory': '#5a3f52', 'Mathlib.Logic': '#57507a', 'Mathlib.SetTheory': '#6e6257'}
OTHER = '#b9b3a4'
ts = []
for e in es:
    d = json.load(open(os.path.join(gdir, e['slug'] + '.json')))
    best = max(d['declarations'], key=lambda x: (x.get('tower') or {}).get('all', {}).get('total', 0))
    t = best['tower']['all']; ts.append((e, best['name'], t))
ts.sort(key=lambda x: x[2]['total'])
GAP, BASE, TOP = 26, 0, 40
maxh = max(t['layers'] for _, _, t in ts) * PL
widths = [max(max(sum(r) for r in t['profile']['rows']) * PC, 3) for _, _, t in ts]
W = sum(max(w, 46) for w in widths) + GAP * (len(ts) + 1); H = TOP + maxh + 150
o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}" font-family="Source Sans 3, DejaVu Sans, sans-serif">',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>',
     f'<text x="{GAP}" y="22" font-size="13" fill="{INK}" font-weight="600">What each theorem stands on, at one scale</text>']
ground = TOP + maxh
o.append(f'<line x1="{GAP/2}" y1="{ground+0.5}" x2="{W-GAP/2}" y2="{ground+0.5}" stroke="{INK}" stroke-width="1"/>')
x = GAP
for (e, name, t), w in zip(ts, widths):
    col = max(w, 46); cx = x + col / 2
    p = t['profile']; areas = p['areas']
    for li, r in enumerate(p['rows']):
        tot = sum(r)
        if not tot: continue
        y = ground - (li + 1) * PL; xx = cx - tot * PC / 2 if tot * PC >= 1 else cx - 0.5
        if tot * PC < 1:
            o.append(f'<rect x="{xx:.2f}" y="{y:.2f}" width="1" height="{PL}" fill="{INK}"/>'); continue
        for a, n in zip(areas, r):
            if not n: continue
            o.append(f'<rect x="{xx:.2f}" y="{y:.2f}" width="{n*PC:.2f}" height="{PL+0.05}" fill="{PAL.get(a, OTHER)}"/>'); xx += n * PC
    title = e['title']
    o.append(f'<text transform="translate({cx-8:.1f},{ground+10}) rotate(55)" font-size="10.5" fill="{INK}">{html.escape(title[:34] + ("…" if len(title) > 34 else ""))}</text>')
    o.append(f'<text x="{cx:.1f}" y="{ground - t["layers"]*PL - 6:.1f}" font-size="9.5" fill="{SEC}" text-anchor="middle">{t["total"]:,}</text>')
    x += col + GAP
lx = GAP; ly = H - 12
for a, c in list(PAL.items()) + [('other', OTHER)]:
    o.append(f'<rect x="{lx}" y="{ly-8}" width="9" height="9" fill="{c}"/><text x="{lx+13}" y="{ly}" font-size="9.5" fill="{SEC}">{a.replace("Mathlib.", "")}</text>'); lx += 22 + 5.6 * len(a.replace('Mathlib.', ''))
o.append('</svg>'); open(out, 'w').write('\n'.join(o))
print(f'{len(ts)} towers, {W:.0f}x{H:.0f}; smallest {ts[0][2]["total"]} ({ts[0][0]["slug"]}), largest {ts[-1][2]["total"]} ({ts[-1][0]["slug"]})')
