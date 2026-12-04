import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { asLeanFile, buildFile } from '../lib/derive/index';
it('g', () => {
	const m = buildFile(asLeanFile(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../static/data/gallery/gauss-sum.json'), 'utf8')))).find((x) => x.decl.name === 'Finset.sum_range_id_mul_two')!;
	const l3 = m.rows[0].children[2];
	const c = l3.chains![0];
	const last = c.lines[c.lines.length - 1];
	const fun = last.sub![1];
	console.log('LINES', JSON.stringify(fun.lines.map((l) => l.f.text)), JSON.stringify(fun.reasons.map((r) => [r.accepted, r.text])));
	console.log('FROM', JSON.stringify(l3.from?.map((x) => x.text)), 'FACTS', JSON.stringify(l3.facts.map((f) => f.full)), 'USING', JSON.stringify(l3.using));
});
