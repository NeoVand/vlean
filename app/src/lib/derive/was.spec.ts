import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type ProofModel, type Row } from './index';
import { boardAfter } from './state';
import { lineOf } from './threads';
import { partAt, wasOf } from './was';

const DATA = resolve(import.meta.dirname, '../../../static/data');

describe('what a changed part was (pairing)', () => {
	it('pairs the k-th changed part after with the k-th before', () => {
		const was = wasOf(
			{
				type: 'm < p ∧ 0 < m',
				spans: [
					{ s: 0, e: 1, tag: 'willChange' },
					{ s: 12, e: 13, tag: 'willChange' }
				]
			},
			{
				type: '2 * m < p ∧ 0 < 2 * m',
				spans: [
					{ s: 0, e: 5, tag: 'wasChanged' },
					{ s: 16, e: 21, tag: 'wasChanged' }
				]
			},
			'term'
		);
		expect(was).toEqual({ text: 'm < p ∧ 0 < m', parts: ['m', 'm'], how: 'term' });
	});
	it('gives the whole statement before when the parts cannot be paired one to one', () => {
		const was = wasOf(
			{ type: 'a + b = c', spans: [{ s: 0, e: 5, tag: 'willChange' }] },
			{
				type: 'b + a = c + 0',
				spans: [
					{ s: 0, e: 5, tag: 'wasChanged' },
					{ s: 10, e: 13, tag: 'wasInserted' }
				]
			}
		);
		expect(was).toEqual({ text: 'a + b = c', parts: undefined, how: 'diff' });
	});
	it('says nothing of a statement that did not change', () => {
		expect(wasOf({ type: 'p', spans: [] }, { type: 'p', spans: [] })).toBeUndefined();
	});
	it('finds the changed part a position lies in', () => {
		const spans = [
			{ s: 16, e: 21, tag: 'wasChanged' },
			{ s: 0, e: 5, tag: 'wasChanged' },
			{ s: 6, e: 7, tag: 'willChange' }
		];
		expect(partAt(spans, 3)).toBe(0);
		expect(partAt(spans, 18)).toBe(1);
		expect(partAt(spans, 6)).toBe(-1);
	});
});

function model(name: string): ProofModel | null {
	const path = resolve(DATA, 'gallery/four-squares.json');
	if (!existsSync(path)) return null;
	const data = asLeanFile(JSON.parse(readFileSync(path, 'utf8')));
	return buildFile(data).find((m) => m.decl.name === name) ?? null;
}
const stepAt = (m: ProofModel, line: number): Row =>
	[...m.byId.values()].find((r) => r.role === 'step' && lineOf(r) === line)!;

describe('a step is a difference (four squares)', () => {
	const whole = model('Nat.sum_four_squares');
	it.skipIf(!whole)('`rcases hm with ⟨a, b, c, d, rfl⟩`: new a b c d; gone m and hm', () => {
		const [g] = boardAfter(whole!, stepAt(whole!, 210)).goals;
		expect(g.objects.filter((o) => o.added).map((o) => o.name)).toEqual(['a', 'b', 'c', 'd']);
		expect(g.gone?.map((o) => o.name)).toEqual(['m', 'hm']);
		// the goal's changed part was `m`
		expect(g.target.was?.parts).toEqual(['m']);
	});
	const prime = model('Nat.Prime.sum_four_squares');
	it.skipIf(!prime)('`rcases hm with ⟨m, rfl⟩`: six facts changed, each with what it was', () => {
		const [g] = boardAfter(prime!, stepAt(prime!, 139)).goals;
		const changed = g.facts.filter((f) => f.changed);
		expect(changed.map((f) => f.name)).toEqual(['hmin', 'hmp', 'hm₀', 'habcd', 'hm₁', 'this']);
		for (const f of changed) {
			expect(f.type.spans?.length, f.name).toBeGreaterThan(0);
			expect(f.type.was?.text, f.name).toBeTruthy();
			expect(f.added, f.name).toBe(false);
		}
		expect(changed.find((f) => f.name === 'hmp')!.type.was).toEqual({
			text: 'm < p',
			parts: ['m'],
			how: 'term'
		});
		expect(g.gone?.map((o) => o.name)).toEqual(['hm']);
	});
});

describe('a fact made from another under a new name is added (defect 93)', () => {
	const path = resolve(DATA, 'gallery/vitali.json');
	const m = existsSync(path)
		? buildFile(asLeanFile(JSON.parse(readFileSync(path, 'utf8')))).find(
				(d) => d.decl.name === 'Vitali.exists_disjoint_covering_ae'
			)
		: undefined;
	it.skipIf(!m)('`choose R hR0 hR1 hRμ using this`: R and three facts added, `this` gone', () => {
		const row = [...m!.byId.values()].find(
			(r) => r.role === 'step' && /^choose R\b/u.test(r.lean)
		)!;
		const [g] = boardAfter(m!, row).goals;
		const added = [...g.objects, ...g.facts].filter((f) => f.added).map((f) => f.name);
		expect(added).toEqual(['R', 'hR0', 'hR1', 'hRμ']);
		expect([...g.objects, ...g.facts].filter((f) => f.changed)).toEqual([]);
		expect(g.facts.filter((f) => f.added).map((f) => f.from)).toEqual(['this', 'this', 'this']);
		expect(g.gone?.map((f) => f.name)).toEqual(['this']);
	});
});
