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
			'For every natural number n, there is a natural number p such that n ≤ p and p is prime.'
		);
		const pp = bs.find((b) => b.block.text.includes('have pp'))!.steps[0];
		expect(flat(pp.lead)).toBe('Fact pp.');
		expect(pp.why.map((f) => f.full)).toEqual(['Nat.minFac_prime']);
		expect(flat(pp.why[0].say) + flat(pp.why[0].more)).toBe(
			'if n ≠ 1, then n.minFac is prime. Given f1.'
		);
	});

	it('names every library fact a step writes, in the order written', () => {
		const bs = blocks('gallery/infinitely-many-primes', 'infinitely-many-primes');
		const step = (h: string) => bs.find((b) => b.block.text.includes(`have ${h}`))!.steps[0];
		const names = (h: string) => step(h).why.map((f) => f.full);
		expect(names('f1')).toEqual(['ne_of_gt', 'Nat.succ_lt_succ', 'Nat.factorial_pos']);
		expect(names('h₁')).toEqual(['Nat.dvd_factorial', 'Nat.minFac_pos']);
		expect(names('h₂')).toEqual(['Nat.dvd_add_iff_right', 'Nat.minFac_dvd']);
		expect(flat(step('f1').why[1].more)).toContain('Here: 1 < n ! + 1.');
		expect(flat(step('h₁').why[0].more)).toContain('Given h.');
	});

	it('says common predicates in words', () => {
		const bs = blocks('gallery/cantor', 'cantor');
		expect(flat(bs.find((b) => b.statement)!.statement!.say)).toContain('f is not surjective');
	});

	it('reads one-term proofs that go through .mpr and nested applications', () => {
		const root = blocks('gallery/sqrt-two-irrational', 'sqrt-two-irrational').find(
			(b) => b.block.from <= 135 && b.block.to >= 135 && b.statement
		)!.statement!.proof!;
		expect(flat(root.say)).toContain('read from right to left');
		const l3 = blocks('learn/known-and-left-to-prove', 'learn-known-and-left-to-prove').find(
			(b) => b.block.from <= 103 && b.block.to >= 103 && b.statement
		)!.statement!.proof!;
		expect(l3.why.map((f) => f.full)).toEqual(['Nat.le_add_right_of_le', 'Nat.le_trans']);
		expect(flat(l3.why[1].more)).toBe(' Given hab and hbc.');
		// a fact that is itself an argument is given nothing: what follows it goes to the fact before
		const two = blocks('learn/a-first-theorem', 'learn-a-first-theorem').find(
			(b) => b.block.decl === 'Learn.pos_of_two_le'
		)!.statement!.proof!;
		expect(two.why.map((f) => flat(f.more))).toEqual([' Given h.', '']);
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

	it('closes a “there is” in words and says what a turned-around claim leaves', () => {
		const bs = blocks('gallery/infinitely-many-primes', 'infinitely-many-primes');
		const end = bs.find((b) => b.block.text.includes('⟨p, np, pp⟩'))!.steps[0];
		expect(flat(end.lead) + flat(end.say)).toBe(
			'Conclusion. Take p. Then n ≤ p, which is np, and p is prime, which is pp. This is what was to be proved.'
		);
		const np = bs.find((b) => b.block.text.includes('have np'))!.steps[0];
		expect(np.changed.map(flat)).toContain('So it is enough to show that p ≤ n cannot be.');
	});

	it('says “Left to prove” only when it changed, and gives the logic’s words no description', () => {
		const bs = blocks('gallery/bertrand', 'bertrand');
		const f = bs.find((b) => b.block.text.trimStart().startsWith('let f'))!.steps[0];
		expect(flat(f.say)).toContain('the function that sends x to');
		expect(f.changed).toEqual([]);
		const docs = bs.flatMap((b) => b.docs.map((d) => d.full));
		for (const w of ['Exists', 'And', 'Or', 'Iff', 'Not', 'Eq']) expect(docs).not.toContain(w);
	});

	it('explains the up-arrow the first time the reading prints it', () => {
		const bs = blocks('gallery/sqrt-two-irrational', 'sqrt-two-irrational');
		const notes = bs.flatMap((b) => b.words.filter((w) => w.word === '↑'));
		expect(notes).toHaveLength(1);
		expect(notes[0].plain).toMatch(
			/^`↑q` is `q` seen as a number of another kind, here a real number\. /u
		);
	});

	it('finds the guide’s notes by the file', () => {
		expect(guideOf('infinitely-many-primes')).toHaveLength(5);
		expect(guideOf('cantor').length).toBeGreaterThan(0);
		expect(guideOf('no-such-file')).toHaveLength(0);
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
