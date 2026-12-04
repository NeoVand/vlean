/**
 * Contact sheets from a box audit: every cut-out, enlarged, with its kind and
 * measurements under it, on pages of small, medium and large boxes.
 *
 *   npm run audit:sheet -- DIR      (DIR: an audit's output folder)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

interface Row {
	sig: string;
	box: (string | null)[];
	crop: { file: string; w: number; h: number } | null;
	pad: number[][];
	radius: number[];
	fs: number[];
	capOff: number[] | null;
}

const D = resolve(process.argv[2] ?? '.');
const CHROMIUM = '/opt/pw-browsers/chromium';
const rows = (JSON.parse(readFileSync(`${D}/boxes.json`, 'utf8')) as Row[]).filter((r) => r.crop);
const small = (r: Row) => r.crop!.w <= 190 && r.crop!.h <= 70;
const large = (r: Row) => r.crop!.w > 470 || r.crop!.h > 200;
const groups: [string, Row[], number, number][] = [
	['small', rows.filter(small), 3, 24],
	['medium', rows.filter((r) => !small(r) && !large(r)), 2.2, 10],
	['large', rows.filter(large), 1.25, 4]
];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const b = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
for (const [name, list, zoom, per] of groups) {
	for (let k = 0; k * per < list.length; k++) {
		const part = list.slice(k * per, (k + 1) * per);
		const html =
			`<!doctype html><meta charset=utf-8><style>body{margin:0;background:#888;font:11px/1.3 monospace;color:#fff;padding:10px;width:1380px;display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start}
		figure{margin:0;background:#555;padding:6px}img{display:block}figcaption{max-width:${name === 'small' ? 330 : 660}px;margin-top:4px;word-break:break-all}b{color:#ffd}</style>` +
			part
				.map((r) => {
					const [el, parent] = r.sig.split('  <  ');
					return `<figure><img src="file://${D}/${r.crop!.file}" width="${Math.round(r.crop!.w * zoom)}"><figcaption><b>${esc(r.box.map(String).join(','))}</b> ${esc(el)} &lt; ${esc(parent.slice(0, 30))}<br>pad ${JSON.stringify(r.pad[0])} r${r.radius[0]} fs${r.fs[0]} cap${JSON.stringify(r.capOff)}</figcaption></figure>`;
				})
				.join('');
		writeFileSync(`${D}/sheet-${name}-${k}.html`, html);
		const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
		await p.goto(`file://${D}/sheet-${name}-${k}.html`);
		await p.waitForTimeout(300);
		await p.screenshot({ path: `${D}/sheet-${name}-${k}.png`, fullPage: true });
		console.log(`sheet-${name}-${k}.png`, part.length);
	}
}
await b.close();
