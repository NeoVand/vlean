/**
 * The box audit: visits the audit's pages, measures every box, writes the
 * measurement, the violations of the rules, and one enlarged cut-out of each
 * kind of box.
 *
 *   npm run audit:boxes -- [--theme light|dark] [--typeset] [--width 1440] [--out DIR] [--port N]
 *
 * Builds nothing: it serves the last build (`npm run build` first). The output
 * goes outside the repository unless `--out` says otherwise.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { check, tally, type Violation } from './check.ts';
import { measurePage, type Measured } from './measure.ts';
import { PAGES, prepare, visit, type Face } from './pages.ts';

function arg(name: string, fallback: string): string {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const face: Face = {
	theme: arg('theme', 'light') === 'dark' ? 'dark' : 'light',
	typeset: process.argv.includes('--typeset'),
	width: Number(arg('width', '1440'))
};
const port = Number(arg('port', process.env.VLEAN_E2E_PORT ?? '4173'));
const name = `${face.theme}-${face.typeset ? 'typeset' : 'plain'}-${face.width}`;
const OUT = resolve(arg('out', join(tmpdir(), 'vlean-audit', name)));
const CHROMIUM = '/opt/pw-browsers/chromium';
const base = `http://localhost:${port}`;

async function up(): Promise<boolean> {
	try {
		return (await fetch(base)).ok;
	} catch {
		return false;
	}
}

let server: ChildProcess | null = null;
if (!(await up())) {
	server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
		cwd: resolve(import.meta.dirname, '..'),
		stdio: 'ignore'
	});
	for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
}

mkdirSync(join(OUT, 'crops'), { recursive: true });
const browser = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
interface Kind {
	sig: string;
	count: number;
	pages: Set<string>;
	samples: Measured[];
	crop: { file: string; w: number; h: number } | null;
}
const kinds = new Map<string, Kind>();
const violations: (Violation & { page: string })[] = [];
const noRanges: Record<string, number> = {};
let narrow = 0;
try {
	for (const p of PAGES) {
		const ctx = await browser.newContext({
			viewport: { width: face.width, height: 900 },
			deviceScaleFactor: 3,
			colorScheme: face.theme
		});
		const page = await ctx.newPage();
		page.on('pageerror', (e) => console.log('page error', p.name, e.message));
		await prepare(page, face);
		if (!(await visit(page, base, p))) {
			console.log(p.name, 'not found, skipped');
			await ctx.close();
			continue;
		}
		const m = await page.evaluate(measurePage);
		for (const v of check(m)) violations.push({ ...v, page: p.name });
		narrow += m.breaks.narrow.length;
		for (const [place, n] of Object.entries(m.breaks.noRanges))
			noRanges[`${p.name}:${place}`] = (noRanges[`${p.name}:${place}`] ?? 0) + n;
		for (const b of m.boxes) {
			let k = kinds.get(b.sig);
			if (!k) {
				k = { sig: b.sig, count: 0, pages: new Set(), samples: [], crop: null };
				kinds.set(b.sig, k);
			}
			k.count++;
			k.pages.add(p.name);
			if (k.samples.length < 60) k.samples.push(b);
			if (!k.crop && b.w <= 900 && b.h <= 520) {
				const margin = 12;
				const r = await page.evaluate((i) => {
					const el = document.querySelector(`[data-audit="${i}"]`);
					if (!el) return null;
					el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
					const q = el.getBoundingClientRect();
					return { x: q.left, y: q.top, w: q.width, h: q.height };
				}, b.i);
				if (r && r.w > 0) {
					await page.waitForTimeout(40);
					const x = Math.max(0, r.x - margin);
					const y = Math.max(0, r.y - margin);
					const clip = {
						x,
						y,
						width: Math.min(face.width - x, r.w + 2 * margin),
						height: Math.min(900 - y, r.h + 2 * margin)
					};
					const file = `crops/${String(kinds.size).padStart(3, '0')}-${p.name}.png`;
					await page.screenshot({ path: join(OUT, file), clip }).catch(() => {});
					k.crop = { file, w: clip.width, h: clip.height };
				}
			}
		}
		console.log(p.name, 'boxes', m.boxes.length);
		await ctx.close();
	}
} finally {
	await browser.close();
	server?.kill();
}

const uniq = <T>(a: T[]) =>
	[...new Set(a.map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x) as T);
const rows = [...kinds.values()].map((k) => {
	const s = k.samples;
	const t = s.filter((x) => x.ti && x.ti.lines === 1).map((x) => x.ti!);
	const range = (key: 'capOff' | 'insL' | 'insR' | 'inkT' | 'inkB') =>
		t.length ? [Math.min(...t.map((x) => x[key])), Math.max(...t.map((x) => x[key]))] : null;
	return {
		sig: k.sig,
		box: uniq(s.map((x) => [x.box, x.size].filter(Boolean).join(' ') || null)),
		count: k.count,
		pages: [...k.pages].join(','),
		crop: k.crop,
		eg: s[0].text,
		pad: uniq(s.map((x) => x.pad)),
		radius: uniq(s.map((x) => x.radius)),
		fs: uniq(s.map((x) => x.fs)),
		ff: uniq(s.map((x) => x.ff)),
		h: uniq(s.filter((x) => x.ti && x.ti.lines === 1).map((x) => x.h)).slice(0, 6),
		capOff: range('capOff'),
		insL: range('insL'),
		insR: range('insR'),
		inkT: range('inkT'),
		inkB: range('inkB')
	};
});
writeFileSync(join(OUT, 'boxes.json'), JSON.stringify(rows, null, 1));
writeFileSync(join(OUT, 'violations.json'), JSON.stringify(violations, null, 1));
const byKind = new Map<string, number>();
for (const r of rows)
	for (const b of r.box) byKind.set(String(b), (byKind.get(String(b)) ?? 0) + 1);
console.log('signatures', rows.length, 'by data-box', JSON.stringify(Object.fromEntries(byKind)));
console.log('violations', violations.length, JSON.stringify(tally(violations)));
console.log('breaks in columns under 120 px (not counted)', narrow);
console.log('formulas without ranges', JSON.stringify(noRanges));
console.log('written to', OUT);
