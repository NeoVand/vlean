// Box audit: finds every boxed element on a set of pages, measures it, crops one of each kind.
// usage: node boxes.mjs <outDir> [typeset 0|1] [theme light|dark]
import { chromium } from '/home/user/vlean/app/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = process.argv[2];
const TYPESET = process.argv[3] === '1';
const THEME = process.argv[4] || 'light';
mkdirSync(OUT + '/crops', { recursive: true });
const base = 'http://localhost:4181';
const PAGES = [
	['welcome', '/', null],
	['file', '/read/bertrand', null],
	['euclid', '/read/infinitely-many-primes/Nat.exists_infinite_primes', 3],
	['gauss', '/read/gauss-sum/Finset.sum_range_id_mul_two', 2],
	['cantor', '/read/cantor/Function.cantor_surjective', 1],
	['ai', '/read/AIGenerated/induction_sumkexp3eqsumksq#L35.10', null],
	['sb', '/read/schroeder-bernstein/Function.Embedding.schroeder_bernstein_of_rel', 6],
	['bertrand', '/read/bertrand/Bertrand.real_main_inequality', 5],
	['foursq', '/read/four-squares/Nat.sum_four_squares', 5],
	['fermat', '/read/fermat-little/ZMod.pow_card_sub_one_eq_one', 2],
	['mil', '/read/mil-discrete-inductive-types-solutions/MyListSpace3.reverse_append', 2]
];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const all = new Map(); // signature -> {count, pages:Set, samples:[metrics], crop}
for (const [name, url, pick] of PAGES) {
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
	await ctx.addInitScript(
		([theme, typeset]) => {
			localStorage.setItem('vlean.theme', theme);
			localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset, threads: true, stageFolded: false }));
		},
		[THEME, TYPESET]
	);
	const p = await ctx.newPage();
	p.on('pageerror', (e) => console.log('PAGEERROR', name, e.message));
	await p.goto(base + url, { waitUntil: 'networkidle' });
	await p.waitForTimeout(600);
	const u = p.getByRole('button', { name: 'Unfold all' });
	if ((await u.count()) && (await u.first().isEnabled())) { await u.first().click(); await p.waitForTimeout(400); }
	if (pick != null) {
		const rows = p.locator('[role=treeitem]');
		const n = await rows.count();
		if (n) { try { await rows.nth(Math.min(pick, n - 1)).click({ position: { x: 300, y: 8 }, timeout: 2000 }); } catch {} }
		await p.waitForTimeout(300);
	}
	const toggles = p.locator('.chain-toggle');
	const nt = await toggles.count();
	for (let i = 0; i < Math.min(nt, 4); i++) { try { await toggles.nth(i).click({ timeout: 1200 }); } catch {} }
	await p.waitForTimeout(700);
	await p.evaluate(() => document.fonts.ready);
	const found = await p.evaluate(() => {
		const cv = document.createElement('canvas').getContext('2d');
		const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return c.startsWith('color(') || c.startsWith('oklch') ? 1 : 0; const a = m[1].split(/[,/ ]+/).filter(Boolean); return a.length > 3 ? parseFloat(a[3]) : 1; };
		const r1 = (x) => Math.round(x * 10) / 10;
		const out = [];
		const seenSig = {};
		for (const el of document.querySelectorAll('body *')) {
			if (el.closest('svg')) continue;
			const cs = getComputedStyle(el);
			if (cs.display === 'none' || cs.visibility === 'hidden' || cs.display === 'contents') continue;
			const rect = el.getBoundingClientRect();
			if (rect.width < 6 || rect.height < 6) continue;
			const bw = ['Top', 'Right', 'Bottom', 'Left'].map((s) => (cs['border' + s + 'Style'] !== 'none' && alpha(cs['border' + s + 'Color']) > 0.05 ? parseFloat(cs['border' + s + 'Width']) : 0));
			const hasBorder = bw.filter((x) => x > 0).length >= 3;
			const sideBorder = !hasBorder && bw.some((x) => x > 0);
			const radius = parseFloat(cs.borderTopLeftRadius) || 0;
			const hasBg = alpha(cs.backgroundColor) > 0.03 && el !== document.body && el.tagName !== 'HTML';
			const shadow = cs.boxShadow !== 'none';
			if (!(hasBorder || (hasBg && (radius > 0 || rect.width < 500)) || shadow)) continue;
			if (rect.width > 1300 && rect.height > 700) continue;
			const cls = [...el.classList].filter((c) => !/^svelte-/.test(c) && !/^s-/.test(c)).sort().join('.');
			const parent = el.parentElement;
			const pcls = parent ? [...parent.classList].filter((c) => !/^svelte-/.test(c) && !/^s-/.test(c)).sort().join('.') : '';
			const sig = `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}  <  ${parent ? parent.tagName.toLowerCase() + (pcls ? '.' + pcls : '') : ''}`;
			// text metrics
			const range = document.createRange();
			range.selectNodeContents(el);
			const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
			let ti = null;
			const ownText = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
			const text = (el.innerText || '').trim().replace(/\s+/g, ' ');
			if (rects.length && text && rect.height < 60 && !el.querySelector('div, p, li, table, svg')) {
				const top = Math.min(...rects.map((r) => r.top)), bottom = Math.max(...rects.map((r) => r.bottom));
				const left = Math.min(...rects.map((r) => r.left)), right = Math.max(...rects.map((r) => r.right));
				// font metrics of the element's own font
				cv.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
				const mH = cv.measureText('H'), mx = cv.measureText('x'), mt = cv.measureText(text.slice(0, 40));
				const fa = mH.fontBoundingBoxAscent, fd = mH.fontBoundingBoxDescent;
				// baseline: the content area of an inline box is [baseline - fa, baseline + fd] when the text is in el's own font
				const firstRect = rects[0];
				const baseline = firstRect.top + (firstRect.height - (fa + fd)) / 2 + fa;
				const capC = baseline - mH.actualBoundingBoxAscent / 2;
				const xC = baseline - mx.actualBoundingBoxAscent / 2;
				const inkTop = baseline - mt.actualBoundingBoxAscent, inkBot = baseline + mt.actualBoundingBoxDescent;
				const boxC = (rect.top + rect.bottom) / 2;
				ti = {
					lines: new Set(rects.map((r) => Math.round(r.top))).size,
					insL: r1(left - rect.left - bw[3]), insR: r1(rect.right - right - bw[1]),
					insT: r1(top - rect.top - bw[0]), insB: r1(rect.bottom - bottom - bw[2]),
					capOff: r1(capC - boxC), xOff: r1(xC - boxC),
					inkT: r1(inkTop - rect.top - bw[0]), inkB: r1(rect.bottom - bw[2] - inkBot)
				};
			}
			// gap to neighbours on the same line
			const gaps = {};
			for (const [k, sib] of [['prev', el.previousElementSibling], ['next', el.nextElementSibling]]) {
				if (!sib) continue;
				const sr = sib.getBoundingClientRect();
				if (sr.width < 1 || Math.abs((sr.top + sr.bottom) / 2 - (rect.top + rect.bottom) / 2) > rect.height) continue;
				gaps[k] = r1(k === 'prev' ? rect.left - sr.right : sr.left - rect.right);
			}
			seenSig[sig] = (seenSig[sig] || 0) + 1;
			if (seenSig[sig] === 1) el.setAttribute('data-audit', String(out.length));
			out.push({
				sig, first: seenSig[sig] === 1, text: text.slice(0, 48), ownText: ownText.slice(0, 30),
				x: rect.left + scrollX, y: rect.top + scrollY, w: r1(rect.width), h: r1(rect.height),
				pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map((v) => r1(parseFloat(v))),
				bw, radius: r1(radius), fs: r1(parseFloat(cs.fontSize)), lh: cs.lineHeight === 'normal' ? 'normal' : r1(parseFloat(cs.lineHeight)),
				ff: cs.fontFamily.split(',')[0].replace(/['"]/g, ''), fw: cs.fontWeight, display: cs.display,
				hasBorder, sideBorder, hasBg, shadow, ti, gaps
			});
		}
		return out;
	});
	for (const f of found) {
		let e = all.get(f.sig);
		if (!e) { e = { sig: f.sig, count: 0, pages: new Set(), samples: [], crop: null }; all.set(f.sig, e); }
		e.count++; e.pages.add(name);
		if (e.samples.length < 60) e.samples.push(f);
		if (!e.crop && f.first && f.w <= 900 && f.h <= 520) {
			const m = 12;
			const file = `crops/${String(all.size).padStart(3, '0')}-${name}.png`;
			try {
				const idx = found.indexOf(f);
				const r = await p.evaluate((i) => {
					const el = document.querySelector(`[data-audit="${i}"]`);
					if (!el) return null;
					el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
					const b = el.getBoundingClientRect();
					return { x: b.left, y: b.top, w: b.width, h: b.height };
				}, idx);
				if (r && r.w > 0) {
					await p.waitForTimeout(60);
					const clip = { x: Math.max(0, r.x - m), y: Math.max(0, r.y - m), width: Math.min(1440 - Math.max(0, r.x - m), r.w + 2 * m), height: Math.min(900 - Math.max(0, r.y - m), r.h + 2 * m) };
					await p.screenshot({ path: `${OUT}/${file}`, clip });
					e.crop = { file, w: clip.width, h: clip.height };
				}
			} catch (err) { console.log('crop failed', f.sig, err.message.slice(0, 80)); }
		}
	}
	console.log(name, 'boxes', found.length);
	await ctx.close();
}
await browser.close();
const uniq = (a) => [...new Set(a.map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x));
const rows = [...all.values()].map((e) => {
	const s = e.samples;
	const t = s.filter((x) => x.ti && x.ti.lines === 1).map((x) => x.ti);
	const rng = (k) => (t.length ? [Math.min(...t.map((x) => x[k])), Math.max(...t.map((x) => x[k]))] : null);
	return {
		sig: e.sig, count: e.count, pages: [...e.pages].join(','), crop: e.crop, eg: s[0].text,
		pad: uniq(s.map((x) => x.pad)), bw: uniq(s.map((x) => x.bw)), radius: uniq(s.map((x) => x.radius)),
		fs: uniq(s.map((x) => x.fs)), lh: uniq(s.map((x) => x.lh)), ff: uniq(s.map((x) => x.ff)), h: uniq(s.filter((x) => x.ti && x.ti.lines === 1).map((x) => x.h)).slice(0, 6),
		capOff: rng('capOff'), xOff: rng('xOff'), insL: rng('insL'), insR: rng('insR'), inkT: rng('inkT'), inkB: rng('inkB'),
		gapPrev: uniq(s.map((x) => x.gaps.prev).filter((x) => x != null)).sort((a, b) => a - b).slice(0, 8),
		gapNext: uniq(s.map((x) => x.gaps.next).filter((x) => x != null)).sort((a, b) => a - b).slice(0, 8),
		kind: s[0].hasBorder ? 'border' : s[0].hasBg ? 'fill' : 'shadow', display: s[0].display
	};
});
writeFileSync(`${OUT}/boxes.json`, JSON.stringify(rows, null, 1));
console.log('kinds', rows.length);
