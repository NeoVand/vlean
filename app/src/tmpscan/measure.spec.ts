import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { allRows, asLeanFile, boardAfter, buildFile } from '../lib/derive/index';
import { stageOf } from '../lib/derive/stage/index';
const DATA = resolve(import.meta.dirname, '../../static/data');
const regions = (s: any) => (s.sets?.shapes ?? []).reduce((n: number, sh: any) => n + sh.parts.length + (sh.second ? 1 : 0) + sh.chips.length, 0);
const files = [...readdirSync(resolve(DATA, 'gallery')).filter((f) => f !== 'index.json').map((f) => `gallery/${f}`), 'Euclid.json', 'AIGenerated.json', 'TacticHeavy.json'];
it('measure', () => {
	const out: string[] = [];
	for (const file of files) {
		const ms = buildFile(asLeanFile(JSON.parse(readFileSync(resolve(DATA, file), 'utf8'))));
		let states = 0, gained = 0, capped = 0, changed = 0, shapeOnly = 0; const ex: string[] = [];
		for (const m of ms) for (const r of [null, ...allRows(m)]) {
			const goals = boardAfter(m, r).goals;
			for (const g of goals) {
				states++;
				(globalThis as any).__OLD = true; const a = stageOf(g, undefined, r === null);
				(globalThis as any).__OLD = false; const b = stageOf(g, undefined, r === null);
				const ra = regions(a), rb = regions(b);
				if (rb > ra) { gained++; if (ex.length < 3) ex.push(`${m.decl.name}@${r?.range?.[0] ?? 'start'}`); }
				if ((b.sets?.shapes ?? []).some((sh: any) => sh.chips.length) && !(a.sets?.shapes ?? []).some((sh: any) => sh.chips.length)) capped++;
				if (JSON.stringify(a.sets) !== JSON.stringify(b.sets)) changed++;
				if (!a.sets && b.sets && rb === 0) shapeOnly++;
			}
		}
		out.push(`${file}\tstates ${states}\tgain-region ${gained}\tnew->2-unrelated ${capped}\tpicture-changed ${changed}\tshape-only-new ${shapeOnly}\t${ex.join(' ')}`);
	}
	console.log(out.join('\n'));
});
