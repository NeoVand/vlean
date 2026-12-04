import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { allRows, asLeanFile, boardAfter, buildFile } from '../lib/derive/index';
import { stageOf } from '../lib/derive/stage/index';
const DATA = resolve(import.meta.dirname, '../../static/data');
const sum = (s: any) => !s.sets ? 'none' : s.sets.shapes.map((sh: any) => `[${sh.label}: parts ${sh.parts.map((p: any) => p.labels.map((l: any) => l.text).join(' = ')).join(' | ')}${sh.second ? ` ; second(${sh.second.relation}) ${sh.second.region.labels.map((l: any) => l.text).join(' = ')}` : ''}${sh.chips.length ? ` ; chips ${sh.chips.map((c: any) => c.labels[0].text).join(', ')}` : ''} ; dots ${sh.dots.map((d: any) => d.labels.map((l: any) => l.text).join('=') + (d.hollow ? '(hollow)' : `(${d.where.k})`)).join(', ')}]`).join(' ') + ` arrows ${s.sets.arrows.map((a: any) => a.name).join(',')}`;
it('vit', () => {
	for (const [file, name] of [['gallery/cantor', 'Function.cantor_surjective']]) {
		const m = buildFile(asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')))).find((x) => x.decl.name === name)!;
		for (const r of [null, ...allRows(m)]) for (const g of boardAfter(m, r).goals.slice(0, 1)) {
			(globalThis as any).__OLD = true; const a = stageOf(g, undefined, r === null);
			(globalThis as any).__OLD = false; const b = stageOf(g, undefined, r === null);
			if (JSON.stringify(a.sets) !== JSON.stringify(b.sets)) console.log(`${name}@${r?.range?.[0] ?? 'start'} ${r?.id} ${r?.lean.split('\n')[0].slice(0, 50)}\n  BEFORE ${sum(a)}\n  AFTER  ${sum(b)}`);
		}
	}
});
