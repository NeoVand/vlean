// builds contact sheets from boxes.json: node sheet.mjs <dir>
import { chromium } from '/home/user/vlean/app/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const D = process.argv[2];
const rows = JSON.parse(readFileSync(`${D}/boxes.json`, 'utf8')).filter((r) => r.crop);
rows.forEach((r, i) => (r.i = i));
const groups = [
	['small', rows.filter((r) => r.crop.w <= 190 && r.crop.h <= 70), 3],
	['medium', rows.filter((r) => !(r.crop.w <= 190 && r.crop.h <= 70) && r.crop.w <= 470 && r.crop.h <= 200), 2.2],
	['large', rows.filter((r) => r.crop.w > 470 || r.crop.h > 200), 1.25]
];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
for (const [name, list, zoom] of groups) {
	const per = name === 'small' ? 24 : name === 'medium' ? 10 : 4;
	for (let k = 0; k * per < list.length; k++) {
		const part = list.slice(k * per, (k + 1) * per);
		const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#888;font:11px/1.3 monospace;color:#fff;padding:10px;width:1380px;display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start}
		figure{margin:0;background:#555;padding:6px}img{display:block;image-rendering:auto}figcaption{max-width:${name === 'small' ? 330 : 660}px;margin-top:4px;word-break:break-all}</style>` +
			part.map((r) => `<figure><img src="file://${D}/${r.crop.file}" width="${Math.round(r.crop.w * zoom)}"><figcaption>${r.sig.split('  <  ')[0]} &lt; ${r.sig.split('  <  ')[1].slice(0, 30)}<br>pad ${JSON.stringify(r.pad[0])} r${r.radius[0]} fs${r.fs[0]} cap${JSON.stringify(r.capOff)}</figcaption></figure>`).join('');
		writeFileSync(`${D}/sheet-${name}-${k}.html`, html);
		const p = await (await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })).newPage();
		await p.goto(`file://${D}/sheet-${name}-${k}.html`); await p.waitForTimeout(300);
		await p.screenshot({ path: `${D}/sheet-${name}-${k}.png`, fullPage: true });
		const h = await p.evaluate(() => document.documentElement.scrollHeight);
		console.log(`sheet-${name}-${k}.png`, part.length, 'h', h);
	}
}
await b.close();
