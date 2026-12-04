import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, type LeanFile, type Term } from './index';
import { layout, leanOf, named, pieceTree, type M } from './pieces';

const DATA = resolve(import.meta.dirname, '../../../static/data');

function load(name: string): LeanFile | null {
	const path = resolve(DATA, `${name}.json`);
	return existsSync(path) ? asLeanFile(JSON.parse(readFileSync(path, 'utf8'))) : null;
}

/** A formula exactly as printed somewhere in the file, with its tagged pieces. */
function find(d: LeanFile, text: string): Term[] {
	for (const g of Object.values(d.goals))
		if (g.type === text && g.targetTerms) return g.targetTerms;
	for (const h of Object.values(d.hyps)) if (h.type === text && h.typeTerms) return h.typeTerms;
	throw new Error(`not in the data: ${text}`);
}

function all(ms: M[]): M[] {
	return ms.flatMap((m) => {
		switch (m.t) {
			case 'node':
				return [m, ...all(m.kids)];
			case 'sup':
				return [m, ...all(m.base), ...all(m.exp)];
			case 'frac':
				return [m, ...all(m.num), ...all(m.den)];
			case 'sqrt':
				return [m, ...all(m.arg)];
			case 'under':
				return [m, ...all(m.under), ...all(m.body)];
			default:
				return [m];
		}
	});
}

/** The text directly at a level, nodes looked through: what sits beside each other in one row. */
function flat(ms: M[]): string {
	return ms
		.map((m) => (m.t === 'text' ? m.text : m.t === 'node' ? flat(m.kids) : `<${m.t}>`))
		.join('');
}

const bertrand = load('gallery/bertrand');
const ai = load('AIGenerated');

describe('typeset layout', () => {
	it.skipIf(!bertrand)(
		'ℝ: a root in an exponent, a fraction in an exponent, their parentheses gone',
		() => {
			const text = 'x * (2 * x) ^ √(2 * x) * 4 ^ (2 * x / 3) ≤ 4 ^ x';
			const ms = layout(pieceTree(text, find(bertrand as LeanFile, text)))!;
			const sups = all(ms).filter((m) => m.t === 'sup');
			expect(sups.length).toBe(3);
			const [first, second] = sups;
			expect(flat(first.base)).toBe('(2<op>x)');
			expect(all(first.exp).some((m) => m.t === 'sqrt')).toBe(true);
			const root = all(first.exp).find((m) => m.t === 'sqrt') as Extract<M, { t: 'sqrt' }>;
			expect(flat(root.arg)).not.toContain('(');
			expect(all(second.exp).some((m) => m.t === 'frac')).toBe(true);
			expect(flat(second.exp)).not.toContain('(');
			// `*` is drawn as `·`; nothing else changes
			expect(
				all(ms)
					.filter((m) => m.t === 'op')
					.every((m) => m.t === 'op' && m.text === '·')
			).toBe(true);
		}
	);

	it.skipIf(!ai)('two sums, the parentheses under the power kept', () => {
		const text = '∑ k ∈ Finset.range n, k ^ 3 = (∑ k ∈ Finset.range n, k) ^ 2';
		const ms = layout(pieceTree(text, find(ai as LeanFile, text)))!;
		const sums = all(ms).filter((m) => m.t === 'under');
		expect(sums.length).toBe(2);
		expect(flat(sums[0].under).trim()).toBe('k ∈ Finset.range n');
		expect(flat(sums[0].body)).toBe('<sup>');
		const pow = all(ms).filter((m) => m.t === 'sup')[1];
		expect(flat(pow.base)).toMatch(/^\(<under>\)$/);
	});

	it.skipIf(!ai)('ℕ: no fraction, two marks', () => {
		const text = '∑ k ∈ Finset.range n, k = n * (n - 1) / 2';
		const ms = layout(pieceTree(text, find(ai as LeanFile, text)))!;
		expect(all(ms).some((m) => m.t === 'frac')).toBe(false);
		const marks = all(ms).filter((m) => m.t === 'text' && m.mark);
		expect(marks.map((m) => m.t === 'text' && [m.text, m.mark])).toEqual([
			['-', 'natSub'],
			['/', 'natDiv']
		]);
		// the marks are on the pieces in both modes
		const tree = pieceTree(text, find(ai as LeanFile, text));
		const plain = JSON.stringify(tree.kids);
		expect(plain).toContain('"mark":"natDiv"');
		expect(plain).toContain('"mark":"natSub"');
	});

	it('the function Lean runs decides the mark, when the record names it', () => {
		const mod = pieceTree('a % b', [
			{ s: 0, e: 5, k: 'sub', head: 'HMod.hMod', type: 'ℤ', impl: 'Int.emod' }
		]);
		expect(JSON.stringify(mod.kids)).toContain('"mark":"intMod"');
		const sub = pieceTree('a - b', [
			{ s: 0, e: 5, k: 'sub', head: 'HSub.hSub', type: 'ℤ', impl: 'Int.sub' }
		]);
		expect(JSON.stringify(sub.kids)).not.toContain('"mark"');
	});

	it.skipIf(!bertrand)('a fraction that keeps the parentheses of the function’s argument', () => {
		const text = '0 ≤ log (18 * (2 * 18) ^ √(2 * 18) / 4 ^ (18 / 3))';
		const ms = layout(pieceTree(text, find(bertrand as LeanFile, text)))!;
		const log = all(ms).find((m) => m.t === 'node' && m.p.term.head === 'Real.log') as Extract<
			M,
			{ t: 'node' }
		>;
		expect(flat(log.kids)).toBe('log (<frac>)');
		expect(all(ms).filter((m) => m.t === 'frac').length).toBe(2);
		// what is drawn, read left to right: the base keeps its parentheses, radicand and exponent lose theirs
		expect(leanOf(ms)).toBe('0 ≤ log (18 * (2 * 18) ^ √2 * 18 / 4 ^ 18 / 3)');
	});

	it('an inaccessible name: the mark is one piece, not an operator', () => {
		for (const [name, mark] of [
			['n✝¹', '✝¹'],
			['this✝', '✝']
		]) {
			const f = named(name, { text: 'ℕ', terms: [{ s: 0, e: 1, k: 'const', ref: 'Nat' }] }, 'id');
			const ms = layout(pieceTree(f.text, f.terms))!;
			const marks = all(ms).filter((m) => m.t === 'inacc');
			expect(marks).toEqual([{ t: 'inacc', text: mark }]);
			const nameNode = all(ms).find((m) => m.t === 'node' && m.p.term.k === 'fvar');
			expect(nameNode && nameNode.t === 'node' && nameNode.kids.map((k) => k.t)).toEqual([
				'text',
				'inacc'
			]);
			// nothing of the mark is read as an operator or a number
			expect(flat(ms)).not.toMatch(/[+✝¹]/);
			expect(leanOf(ms)).toBe(f.text);
		}
	});
});
