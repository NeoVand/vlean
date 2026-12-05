/**
 * A step's reason (round 15): the part of its sentence the picture's boxes do not show, built where
 * the sentence is built. Euclid's theorem, √2's first theorem and Bertrand's first theorem.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { readFile, type ReadBlock, type StepReading } from './read';
import type { Say } from './sentences';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const flat = (s: Say) =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? `\`${p.s}\`` : p.s)).join('');
/** The steps of a file's lines `from` to `to`, in order. */
const steps = (p: string, from: number, to: number): StepReading[] => {
	const d = asLeanFile(JSON.parse(readFileSync(`${DATA}/${p}.json`, 'utf8')));
	return readFile(d, buildFile(d), { file: p })
		.filter((x): x is ReadBlock => !('fold' in x))
		.flatMap((b) => b.steps)
		.filter((x) => {
			const l = x.row.range?.[0] ?? 0;
			return l >= from && l <= to;
		});
};
/** Each step as "kind: reason" ("—" for none). */
const reasons = (xs: StepReading[]) =>
	xs.map((x) => `${x.kind}: ${x.reason ? flat(x.reason) : '—'}`);

describe('a step’s reason, apart from its boxes', () => {
	it('Euclid’s theorem: the facts that prove each step, the witness and its facts', () => {
		expect(reasons(steps('gallery/infinitely-many-primes', 35, 44))).toEqual([
			'define: —',
			'fact: By `ne_of_gt`, `succ_lt_succ` and `factorial_pos`.',
			'fact: By `minFac_prime` from `f1`.',
			'claim: By `le_of_not_ge`, it is enough to show that p ≤ n cannot be.',
			'suppose: —',
			'fact: By `dvd_factorial` from `h`, and `minFac_pos`.',
			'fact: By `Nat.dvd_add_iff_right` from `h₁`, and `minFac_dvd`.',
			'contradiction: `pp` and `h₂` cannot both be true, by `Nat.Prime.not_dvd_one`. So what was supposed is false.',
			'conclusion: p, with `np` and `pp`.'
		]);
	});

	it('√2’s first theorem: a rewrite by its rules in order and the side that stays', () => {
		expect(reasons(steps('gallery/sqrt-two-irrational', 100, 108))).toEqual([
			'by: By `Iff.not`.',
			'cases: —',
			'part: —',
			'take: —',
			'choose: y.',
			'rewrite: With `Rat.cast_mul`, `hy` and `mul_self_sqrt` (its condition from `Rat.cast_nonneg.2 hq`), in this order. The left side stays ↑q throughout.',
			'part: —',
			'take: —',
			"conclusion: |q'|, and then by `mod_cast`. Also by `sqrt_mul_self_eq_abs`."
		]);
	});

	it('Bertrand’s first theorem: a check by what it uses, a choice with the facts given', () => {
		const xs = steps('gallery/bertrand', 54, 126);
		const at = (line: number, kind: string) =>
			xs.find((x) => x.row.range?.[0] === line && x.kind === kind);
		const said = (line: number, kind: string) => {
			const r = at(line, kind)?.reason;
			return r ? flat(r) : r;
		};
		expect(said(60, 'fact')).toBe('By `div_pos`, `mul_pos` and three more.');
		expect(said(63, 'take')).toBe(null);
		expect(said(64, 'fact')).toBe("By `mul_pos` from `h5`, and `zero_lt_two'`.");
		expect(said(68, 'checks')).toBe(null);
		expect(said(69, 'rewrite')).toBe(
			'With `div_le_one`, `div_div_eq_mul_div`, `rpow_sub`, `mul_div`, `mul_div_left_comm`, `mul_one_sub`, a step Lean checks (`norm_num1`), `mul_one_div`, `log_nonpos_iff` and `hf`, in this order.'
		);
		expect(said(84, 'by')).toBe('By `ConcaveOn.sub`.');
		expect(said(91, 'step')).toBe('Two sets are equal when they agree on every element.');
		expect(said(101, 'from')).toBe('From `this`.');
		expect(said(103, 'choose')).toBe('18 and 512, with `x_large`.');
		expect(said(111, 'rewrite')).toBe(
			'Only that part changes (`conv`); Lean checks that the two are equal (`norm_num1`).'
		);
		expect(xs.every((x) => x.reason !== undefined)).toBe(true);
	});

	it('never states the fact a step adds or what it leaves to prove: those are the boxes', () => {
		const xs = [
			...steps('gallery/infinitely-many-primes', 35, 44),
			...steps('gallery/sqrt-two-irrational', 100, 108),
			...steps('gallery/bertrand', 54, 126)
		];
		const boxed = (x: StepReading) =>
			new Set([
				...x.row.lines.map((l) => l.type.text),
				...x.row.after.map((a) => a.text),
				...(x.row.label ? [x.row.label.text] : [])
			]);
		const bad = xs.flatMap((x) =>
			(x.reason ?? [])
				.filter((p) => p.t === 'math' && boxed(x).has(p.f.text))
				.map((p) => `${x.row.range?.[0]} ${x.kind}: ${(p as { f: { text: string } }).f.text}`)
		);
		expect(bad).toEqual([]);
	});
});
