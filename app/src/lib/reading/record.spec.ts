import { describe, expect, it } from 'vitest';
import type { Anatomy } from '#lib/derive/schema.js';
import { recordSay } from './record';
import type { Say } from './sentences';

const flat = (s: Say | null) => (s ?? []).map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');
const names: Record<string, string> = { h1: 'h₁', h2: 'h₂', a: 'a' };
const nameOf = (r: string) => names[r];
const hyp = (ref: string, prop?: string) => ({
	idx: 0,
	binder: 'explicit',
	kind: 'hyp',
	ref,
	...(prop ? { isProof: true, prop } : {})
});
const app = (head: string, args: unknown[], prop: string): Anatomy => ({
	head,
	headKind: 'const',
	args: args as Anatomy['args'],
	usedFVars: [],
	constants: [],
	size: 1,
	isProof: true,
	prop
});

describe('a term read from Lean’s record', () => {
	it('outermost first, statement by statement', () => {
		const inner = {
			...app('Nat.le_trans', [hyp('h1', 'a ≤ b'), hyp('h2', 'b ≤ c')], 'a ≤ c'),
			idx: 3,
			binder: 'explicit',
			kind: 'term'
		};
		expect(flat(recordSay(app('Nat.le_add_right_of_le', [inner], 'a ≤ c + 1'), nameOf, []))).toBe(
			' This is Nat.le_add_right_of_le, used for a ≤ c. And a ≤ c is Nat.le_trans, used for h₁ and h₂.'
		);
	});
	it('a blank: what Lean put there, a term or a proof', () => {
		expect(
			flat(
				recordSay(app('Nat.lt_add_one', [hyp('a')], 'a < a + 1'), nameOf, [
					{ text: 'a', type: 'ℕ', isProof: false }
				])
			)
		).toBe(' This is Nat.lt_add_one. Lean filled in the blank with a.');
		expect(
			flat(
				recordSay(app('f', [hyp('h1', '0 < n')], 'P'), nameOf, [
					{ text: null, type: '0 < n', isProof: true }
				])
			)
		).toBe(' This is f. Lean filled in the blank with a proof of 0 < n.');
	});
	it('gives up past three levels, on a function, on a cast', () => {
		const lvl = (n: number): Anatomy =>
			n
				? app(`F${n}`, [{ ...lvl(n - 1), idx: 0, binder: 'explicit', kind: 'term' }], `P${n}`)
				: app('F0', [], 'P0');
		expect(recordSay(lvl(2), nameOf, [])).not.toBeNull();
		expect(recordSay(lvl(3), nameOf, [])).toBeNull();
		expect(recordSay(app('cast', [], 'P'), nameOf, [])).toBeNull();
		expect(recordSay({ ...app('x', [], 'P'), headKind: 'lambda' }, nameOf, [])).toBeNull();
	});
});
