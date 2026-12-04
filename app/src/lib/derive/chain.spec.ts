import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, indexOf, type LeanFile } from './index';
import { rewriteChains, shownLines, sliceFormula, type Chain } from './chain';

const DATA = resolve(import.meta.dirname, '../../../static/data');

function load(file: string): LeanFile | null {
	const path = resolve(DATA, `${file}.json`);
	return existsSync(path) ? asLeanFile(JSON.parse(readFileSync(path, 'utf8'))) : null;
}

/** The chains of the row step that starts at a line (1-based) and column. */
function chainsAt(d: LeanFile, line: number, col: number): Chain[] | null {
	const f = indexOf(d);
	const s = d.tacticSteps.find(
		(t) =>
			t.range?.[0] === line &&
			t.range?.[1] === col &&
			t.parentTacticId !== null &&
			/rwSeq|rwa|rwaAt/.test(t.kind)
	);
	return s ? rewriteChains(f, s, []) : null;
}

const texts = (c: Chain) => c.lines.map((l) => l.f.text);

describe('the chain of a rewrite', () => {
	const ai = load('AIGenerated');
	it.skipIf(!ai)('machine-written proof, line 36: four expressions, three reasons', () => {
		const [c, ...rest] = chainsAt(ai as LeanFile, 35, 10) ?? [];
		expect(rest).toEqual([]);
		expect(c.what).toEqual({ k: 'goal' });
		expect(texts(c)).toEqual([
			'∑ k ∈ Finset.range (n + 1), k ^ 3 = (∑ k ∈ Finset.range (n + 1), k) ^ 2',
			'∑ x ∈ Finset.range n, x ^ 3 + n ^ 3 = (∑ k ∈ Finset.range (n + 1), k) ^ 2',
			'∑ x ∈ Finset.range n, x ^ 3 + n ^ 3 = (∑ x ∈ Finset.range n, x + n) ^ 2',
			'(∑ k ∈ Finset.range n, k) ^ 2 + n ^ 3 = (∑ x ∈ Finset.range n, x + n) ^ 2'
		]);
		expect(c.reasons.map((r) => r.lemma?.full ?? r.fact?.name)).toEqual([
			'Finset.sum_range_succ',
			'Finset.sum_range_succ',
			'ih'
		]);
		// every line is an equation: aligned on `=`
		expect(c.lines.every((l) => l.rel)).toBe(true);
		// the first rule replaces the left side; the second leaves it alone (paler below)
		expect(c.lines[0].replaced).toEqual([{ s: 0, e: 33, tag: 'willChange' }]);
		expect(c.lines[2].pale).toBe('lhs');
		expect(c.lines[3].pale).toBe('rhs');
		// rfl did not close it: no end
		expect(c.end).toBeNull();
	});
	it.skipIf(!ai)('machine-written proof, line 38: one rule, then both sides are the same', () => {
		const [c] = chainsAt(ai as LeanFile, 37, 12) ?? [];
		expect(texts(c)).toEqual([
			'∑ k ∈ Finset.range n, k = n * (n - 1) / 2',
			'n * (n - 1) / 2 = n * (n - 1) / 2'
		]);
		expect(c.end).toEqual({ k: 'same' });
	});

	const ts = load('gallery/two-squares');
	it.skipIf(!ts)('two squares, line 39: rwa ends on the hypothesis the term used', () => {
		const [c] = chainsAt(ts as LeanFile, 39, 2) ?? [];
		expect(texts(c)).toEqual(['¬Irreducible ↑p', '¬_root_.Prime ↑p', '¬p % 4 = 3']);
		expect(c.end).toMatchObject({ k: 'which', name: 'hp' });
	});

	const fl = load('gallery/fermat-little');
	it.skipIf(!fl)('Fermat, line 582: rwa … at h is a chain in h', () => {
		const [c, ...rest] = chainsAt(fl as LeanFile, 582, 2) ?? [];
		expect(rest).toEqual([]);
		expect(c.what).toMatchObject({ k: 'hyp', name: 'h' });
		expect(texts(c)).toEqual(['a ^ (Fintype.card (ZMod p) - 1) = 1', 'a ^ (p - 1) = 1']);
		expect(c.reasons[0].text).toBe('ZMod.card p');
		// the closing assumption runs under all_goals with no goals recorded: the data cannot say by what
		expect(c.end).toEqual({ k: 'closed' });
	});

	const sens = load('gallery/sensitivity');
	it.skipIf(!sens)('at h ⊢: one chain per thing changed', () => {
		const c = chainsAt(sens as LeanFile, 401, 2) ?? [];
		expect(c.map((x) => (x.what.k === 'hyp' ? x.what.name : '⊢'))).toEqual([
			'⊢',
			'dim_le',
			'dim_add',
			'dimW'
		]);
	});

	it('a long chain shows its first three lines and its last two', () => {
		expect(shownLines(8, false)).toEqual({ at: [0, 1, 2, 3, 4, 5, 6, 7], hidden: 0 });
		expect(shownLines(11, false)).toEqual({ at: [0, 1, 2, 9, 10], hidden: 6 });
	});
	it('a side keeps its own pieces and marks', () => {
		const f = {
			text: 'a + b = c',
			terms: [
				{ s: 0, e: 5, k: 'sub', head: 'HAdd.hAdd' },
				{ s: 8, e: 9, k: 'fvar', ref: 'c' }
			]
		};
		expect(sliceFormula(f, [8, 9], [{ s: 4, e: 9, tag: 'x' }])).toEqual({
			text: 'c',
			terms: [{ s: 0, e: 1, k: 'fvar', ref: 'c' }],
			spans: [{ s: 0, e: 1, tag: 'x' }]
		});
	});
});
