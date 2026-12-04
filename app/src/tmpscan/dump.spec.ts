import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { allRows } from '../lib/derive/folding';
import { asLeanFile, buildFile, type Row } from '../lib/derive/index';
const DATA = resolve(import.meta.dirname, '../../static/data');
const show = (r: Row) =>
	`${r.id} [${r.move}] ${r.phrase.map((s) => (s.k === 'expr' ? `«${s.f.text}»` : s.k === 'name' ? s.s + (s.suffix?.text ?? '') : s.s)).join(' ')} | hints ${r.hints.join(' ; ')} | facts ${r.facts.map((f) => f.name + (f.suffix ? f.suffix.text : '') + (f.notInTerm ? '°' : '')).join(',')} | using ${r.using.join(',')} | lemmas ${r.lemmas ?? ''} | from ${(r.from ?? []).map((x) => x.text).join(' & ')} | lean ${r.lean.replace(/\s+/g, ' ').slice(0, 80)}`;
it('dump', () => {
	for (const [file, pat] of (process.env.DUMP ?? 'gallery/gauss-sum:.').split(';').map((x) => x.split(':'))) {
		const ms = buildFile(asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8'))));
		for (const m of ms) for (const r of allRows(m)) if (new RegExp(pat).test(r.lean)) console.log(file, m.decl.name, show(r));
	}
});
