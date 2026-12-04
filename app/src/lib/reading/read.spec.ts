import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, parseMarkdown } from '#lib/derive/index.js';
import { guideOf, readFile, type ReadBlock } from './read';
import type { Say } from './sentences';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (p: string) => asLeanFile(JSON.parse(readFileSync(`${DATA}/${p}.json`, 'utf8')));
const flat = (s: Say) => s.map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');
const blocks = (p: string, file: string) => {
	const d = load(p);
	return readFile(d, buildFile(d), { file }).filter((x): x is ReadBlock => !('fold' in x));
};

describe('the reading', () => {
	it("reads Euclid's theorem in sentences", () => {
		const bs = blocks('gallery/infinitely-many-primes', 'infinitely-many-primes');
		const st = bs.find((b) => b.statement)!;
		expect(flat(st.statement!.say)).toBe(
			'For every natural number n, there is a natural number p such that n ≤ p and Prime p.'
		);
		const pp = bs.find((b) => b.block.text.includes('have pp'))!.steps[0];
		expect(flat(pp.lead)).toBe('Fact pp.');
		expect(pp.why.map((f) => f.full)).toEqual(['Nat.minFac_prime']);
		expect(flat(pp.why[0].say)).toBe('If n ≠ 1, then Prime n.minFac.');
	});

	it('reads a proof that is one term with no steps recorded', () => {
		const bs = blocks('learn/a-first-theorem', 'learn-a-first-theorem');
		const p = (name: string) => bs.find((b) => b.block.decl === `Learn.${name}`)!.statement!.proof!;
		expect(flat(p('two_add_two').say)).toContain('working out both sides');
		expect(flat(p('zero_add_every').say)).toBe(' This is Nat.zero_add, used for n.');
		expect(flat(p('zero_add_every').why[0].say)).toBe('0 + n = n.');
	});

	it('says what is known and left at the start of a tactic proof', () => {
		const bs = blocks('learn/known-and-left-to-prove', 'learn-known-and-left-to-prove');
		const st = bs.find((b) => b.block.decl === 'Learn.le_add_one')!.statement!;
		expect(st.start!.map(flat)).toEqual([
			'At the start we know a, b and h: a ≤ b.',
			'Left to prove: a ≤ b + 1.'
		]);
	});

	it('finds the guide’s notes by the file', () => {
		expect(guideOf('infinitely-many-primes')).toHaveLength(5);
		expect(guideOf('cantor')).toHaveLength(0);
	});

	it('never makes markup of the source', () => {
		const md = parseMarkdown(
			'A doc with <img src=x onerror="alert(1)"> and <script>x</script> in it.'
		);
		expect(md).toEqual([
			{
				t: 'p',
				kids: [
					{
						t: 'text',
						s: 'A doc with <img src=x onerror="alert(1)"> and <script>x</script> in it.'
					}
				]
			}
		]);
	});
});
