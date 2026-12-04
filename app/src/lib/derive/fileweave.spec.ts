import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildProof, type LeanFile } from './index';
import { fileStrands, fileWeave } from './fileweave';
import { constantUses } from './threads';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (file: string): LeanFile =>
	asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));

/**
 * The counts `design/file-scale.md` gives, checked against
 * `design/tools/file_weave_svg.py` on the same data. The script counts the
 * declarations a `notation` command makes (Sensitivity has five); the reader
 * leaves them out of the weave (`fileWeave`; each still has its page), so 38 (40), as
 * the design says.
 */
describe('a file seen from far away', () => {
	it('Bertrand: 8 declarations, 8 results, 3 lanes', () => {
		const w = fileWeave(load('gallery/bertrand'));
		expect(w.decls.length).toBe(8);
		expect(w.withParts).toBe(8);
		expect(w.results.length).toBe(8);
		expect(w.lanes).toBe(3);
		expect(w.results.filter((r) => !r.uses.length).length).toBe(1);
	});

	it('Königsberg: 11 declarations (26 with parts), 5 results, 3 lanes', () => {
		const w = fileWeave(load('gallery/konigsberg'));
		expect(w.decls.length).toBe(11);
		expect(w.withParts).toBe(26);
		expect(w.results.length).toBe(5);
		expect(w.lanes).toBe(3);
	});

	it('Sensitivity: 38 (40), 25 results, 10 lanes, 6 not used, f_zero named only at f_squared', () => {
		const d = load('gallery/sensitivity');
		const w = fileWeave(d);
		expect(w.decls.length).toBe(38);
		expect(w.withParts).toBe(40);
		expect(w.results.length).toBe(25);
		expect(w.lanes).toBe(10);
		expect(w.results.filter((r) => !r.uses.length).length).toBe(6);
		const nameOnly = w.results.flatMap((r) =>
			r.uses.filter((u) => !u.inTerm).map((u) => [r.name, w.decls[u.at].name])
		);
		expect(nameOnly).toEqual([['Sensitivity.f_zero', 'Sensitivity.f_squared']]);
		// definitions are the cast, counted by the later declarations that mention them
		const V = w.cast.find((c) => c.name === 'Sensitivity.V');
		expect(V?.mentions.length).toBe(26);
		// the named-only use lands on line 286, in the proof's own record
		const sq = d.declarations.find((x) => x.name === 'Sensitivity.f_squared');
		if (!sq) throw new Error('no f_squared');
		const m = buildProof(d, sq);
		const uses = constantUses(m, new Set(['Sensitivity.f_zero']));
		expect(uses.length).toBeGreaterThan(0);
		expect(uses.every((u) => !u.inTerm && u.named)).toBe(true);
		const first = m.byId.get(uses[0].row);
		expect(first?.range?.[0]).toBe(286);
	});

	it('every lane holds no two results at once', () => {
		for (const f of ['gallery/bertrand', 'gallery/konigsberg', 'gallery/sensitivity']) {
			const w = fileWeave(load(f));
			const span = (r: (typeof w.results)[number]) => [r.at, r.uses.at(-1)?.at ?? r.at];
			for (const a of w.results)
				for (const b of w.results) {
					if (a === b || a.lane !== b.lane) continue;
					const [a0, a1] = span(a);
					const [b0, b1] = span(b);
					expect(a1 < b0 || b1 < a0).toBe(true);
				}
		}
	});
});

describe('the file gutter', () => {
	it('draws Sensitivity in 10 lanes with the unused dots in free lanes', () => {
		const w = fileWeave(load('gallery/sensitivity'));
		expect(fileStrands(w).lanes).toBe(10);
		const one = fileStrands(w, new Set(['Sensitivity.f_zero']));
		expect(one.lanes).toBe(1);
		expect(one.strands[0].namedOnly).toBe(true);
	});
});
