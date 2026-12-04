/**
 * How a proof moves (briefShape.md): the two lanes read from the model and
 * Lean's data, on the six proofs the trial is judged on.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import type { Say } from '#lib/reading/sentences.js';
import { movesOf } from './moves';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const moves = (file: string, name: string) => {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
	const m = buildFile(data).find((x) => x.decl.name === name);
	if (!m) throw new Error(`no ${name}`);
	return movesOf(m);
};
const text = (s: Say) => s.map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');

describe('how a proof moves', () => {
	it('le_three_steps: all backward, one thread on the right down to nothing left', () => {
		const m = moves('learn/known-and-left-to-prove', 'Learn.le_three_steps');
		expect(m.cols).toBe(1);
		expect(m.rows.map((r) => r.word)).toEqual([null, 'Take', 'By', 'By', 'Conclusion']);
		expect(
			m.rows.map((r) => r.left.map((b) => (b.kind === 'done' ? 'done' : text(b.say))))
		).toEqual([
			['∀ (a b c : ℕ), a ≤ b → b ≤ c → a ≤ c + 1'],
			['a ≤ c + 1'],
			['a ≤ c'],
			['b ≤ c'],
			['done']
		]);
		// each box joined to the one above
		const right = m.rows.flatMap((r) => r.left);
		right.slice(1).forEach((b, i) => expect(b.from).toBe(right[i].id));
		// the facts at the row that makes them, each line to the step that names it
		expect(m.rows[1].known.map((k) => k.name)).toEqual(['hab', 'hbc']);
		expect(m.rows[3].uses).toEqual([m.rows[1].known[0].id]);
		expect(m.rows[4].uses).toEqual([m.rows[1].known[1].id]);
		expect(m.gaps).toEqual([]);
	});

	it('Euclid: forward; the claim np starts on the right and crosses to the left where it closes', () => {
		const m = moves('gallery/infinitely-many-primes', 'Nat.exists_infinite_primes');
		expect(m.rows[1].known[0]).toMatchObject({ kind: 'object' });
		const claim = m.rows[4].left[0];
		expect(claim).toMatchObject({ kind: 'claim', col: 1 });
		expect(text(claim.say)).toBe('n ≤ p');
		// after `fun h`, left to prove inside the claim is False
		expect(text(m.rows[5].left[0].say)).toBe('False');
		const closed = m.rows[8].left[0];
		expect(closed).toMatchObject({ kind: 'done', col: 1 });
		const np = m.rows[8].known.find((k) => k.name === 'np')!;
		expect(np.proved).toBe(closed.id);
		// the main thread is untouched by all of it, and ends at the conclusion
		expect(m.rows[9].left[0]).toMatchObject({ kind: 'done', col: 0, from: m.rows[0].left[0].id });
		expect(m.rows[9].uses).toContain(np.id);
		expect(m.gaps).toEqual([]);
	});

	it('Cantor: suppose, take from, contradiction', () => {
		const m = moves('gallery/cantor', 'Function.cantor_surjective');
		expect(m.rows.map((r) => r.left.map((b) => b.kind))).toEqual([
			['goal'],
			['goal'],
			[],
			['done']
		]);
		expect(text(m.rows[1].left[0].say)).toBe('False');
	});

	it('√2: a split into two directions, side by side, each named', () => {
		const m = moves('gallery/sqrt-two-irrational', 'irrational_sqrt_ratCast_iff_of_nonneg');
		const split = m.rows.find((r) => r.word === 'Cases')!;
		expect(split.left.map((b) => [b.col, text(b.title)])).toEqual([
			[0, 'First direction, left to right.'],
			[1, 'Second direction, right to left.']
		]);
		expect(m.rows.flatMap((r) => r.left).filter((b) => b.kind === 'done')).toHaveLength(2);
		// hq rewritten in place by `rintro ⟨q', rfl⟩`: a new box joined to the first
		const hq = m.rows.flatMap((r) => r.known).filter((k) => k.name === 'hq');
		expect(hq[1].from).toBe(hq[0].id);
	});

	it('Bertrand and the IMO problem: every goal and fact found', () => {
		const b = moves('gallery/bertrand', 'centralBinom_le_of_no_bertrand_prime');
		expect(b.rows).toHaveLength(27);
		expect(b.gaps).toEqual([]);
		const imo = moves('gallery/imo-1988-q6', 'Imo1988Q6.constant_descent_vieta_jumping');
		expect(imo.rows.length).toBeGreaterThan(70);
		expect(imo.gaps).toEqual([]);
	});
});
