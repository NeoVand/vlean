import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { allRows, asLeanFile, boardAfter, buildFile } from '../lib/derive/index';
import { stageOf } from '../lib/derive/stage/index';
const DATA = resolve(import.meta.dirname, '../../static/data');
it('cantor', () => {
	const m = buildFile(asLeanFile(JSON.parse(readFileSync(resolve(DATA, 'gallery/cantor.json'), 'utf8')))).find((x) => x.decl.name === 'Function.cantor_surjective')!;
	for (const r of [null, ...allRows(m)]) {
		const g = boardAfter(m, r).goals[0];
		if (!g) { console.log('no goal', r?.id); continue; }
		console.log('ROW', r?.id, r?.move, 'objects', g.objects.map((o) => `${o.name}:${o.type.text}`), 'facts', g.facts.map((f) => `${f.name}:${JSON.stringify(f.type)}`).join('\n'), 'target', JSON.stringify(g.target));
		const s = stageOf(g, undefined, r === null);
		console.log('counts', JSON.stringify(s.counts), 'sets', JSON.stringify(s.sets ?? null).slice(0, 400));
	}
});
