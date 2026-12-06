import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	asLeanFile,
	buildFile,
	layout,
	parseMarkdown,
	pieceTree,
	type M,
	type Term
} from '#lib/derive/index.js';
import { subtermIndex } from '#lib/side/pieces.js';
import { guideOf, readFile, wordsIn, type ReadBlock, type WhyFact } from './read';
import { usedSay, type Say } from './sentences';
import { Painter } from './colours';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (p: string) => asLeanFile(JSON.parse(readFileSync(`${DATA}/${p}.json`, 'utf8')));
const flat = (s: Say) => s.map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');
/** A Why block as the page sets it: each line indented by its depth. */
const derivation = (why: WhyFact[]) =>
	why.map(
		(f) =>
			`${'  '.repeat(f.depth ?? 0)}${flat(f.lead ?? [])}${f.name}${f.name && f.say.length ? ': ' : ''}${flat(f.say)}${flat(f.more)}`
	);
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
		// the sentence names the facts that prove it; the Why says what each states
		expect(flat(pp.say)).toBe(' p is prime, by minFac_prime from f1.');
		expect(flat(pp.why[0].say) + flat(pp.why[0].more)).toBe('if n ≠ 1, then minFac n is prime.');
	});

	it('names every library fact a step writes, in the order written', () => {
		const bs = blocks('gallery/infinitely-many-primes', 'infinitely-many-primes');
		const step = (h: string) => bs.find((b) => b.block.text.includes(`have ${h}`))!.steps[0];
		const names = (h: string) => step(h).why.map((f) => f.full);
		expect(names('f1')).toEqual(['ne_of_gt', 'Nat.succ_lt_succ', 'Nat.factorial_pos']);
		expect(names('h₁')).toEqual(['Nat.dvd_factorial', 'Nat.minFac_pos']);
		expect(names('h₂')).toEqual(['Nat.dvd_add_iff_right', 'Nat.minFac_dvd']);
		expect(flat(step('f1').why[1].lead ?? [])).toBe('1 < n ! + 1, by ');
		expect(flat(step('h₁').say)).toBe(' p ∣ n !, by dvd_factorial from h, and minFac_pos.');
		expect(flat(step('h₂').say)).toBe(' p ∣ 1, by Nat.dvd_add_iff_right from h₁, and minFac_dvd.');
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
			(b) => b.block.from <= 105 && b.block.to >= 105 && b.statement
		)!.statement!.proof!;
		expect(l3.why.map((f) => f.full)).toEqual(['Nat.le_add_right_of_le', 'Nat.le_trans']);
		expect(flat(l3.why[1].more)).toBe(' Given hab and hbc.');
		// a fact that is itself an argument is given nothing: what follows it goes to the fact before
		const two = blocks('learn/a-first-theorem', 'learn-a-first-theorem').find(
			(b) => b.block.decl === 'Learn.pos_of_two_le'
		)!.statement!.proof!;
		expect(derivation(two.why)).toEqual([
			'Nat.lt_of_lt_of_le: if n < m and m ≤ k, then n < k. Given h.',
			'  0 < 2, by Nat.zero_lt_two.'
		]);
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
			'At the start we know a, b and h: a ≤ b. Left to prove: a ≤ b + 1.'
		]);
		// nothing given, and what is left is the statement just said: no start line
		const two = blocks('Kinds', 'Kinds').find((b) => b.block.decl === 'Kinds.sumTo_two')!;
		expect(two.statement!.start).toEqual([]);
	});

	it('closes a “there is” in words and says what a turned-around claim leaves', () => {
		const bs = blocks('gallery/infinitely-many-primes', 'infinitely-many-primes');
		const end = bs.find((b) => b.block.text.includes('⟨p, np, pp⟩'))!.steps[0];
		expect(flat(end.lead) + flat(end.say)).toBe(
			'Conclusion. Take p. Then n ≤ p, which is np, and p is prime, which is pp. This is what was to be proved.'
		);
		const np = bs.find((b) => b.block.text.includes('have np'))!.steps[0];
		// the claim's proof begins by a move: said in the claim's own row, so that it shows at "Steps"
		expect(flat(np.lead) + flat(np.say)).toBe(
			'Claim np. n ≤ p. By le_of_not_ge, it is enough to show that p ≤ n cannot be.'
		);
		expect(np.changed.map(flat)).not.toContain('So it is enough to show that p ≤ n cannot be.');
	});

	it('says “Left to prove” only when it changed, and gives the logic’s words no description', () => {
		const bs = blocks('gallery/bertrand', 'bertrand');
		const f = bs.find((b) => b.block.text.trimStart().startsWith('let f'))!.steps[0];
		expect(flat(f.say)).toContain('the function that sends x to');
		expect(f.changed).toEqual([]);
		const docs = bs.flatMap((b) => b.docs.map((d) => d.full));
		for (const w of ['Exists', 'And', 'Or', 'Iff', 'Not', 'Eq']) expect(docs).not.toContain(w);
	});

	it('explains the up-arrow once, the first time the page meets it, by the meaning its piece has', () => {
		const bs = blocks('gallery/sqrt-two-irrational', 'sqrt-two-irrational');
		const notes = bs.flatMap((b) => b.words.filter((w) => w.symbol?.startsWith('↑')));
		// met first in a statement whose printed piece says what is cast: the precise note wins over the general one
		expect(notes.map((n) => n.symbol)).toEqual(['↑ (number)']);
	});

	it('does not read the syntax `congr(…)` as the theorem `congr`', () => {
		const bs = blocks('gallery/sensitivity', 'sensitivity');
		const s = bs.flatMap((b) => b.steps).find((x) => x.row.range?.[0] === 95)!;
		expect(flat(s.lead) + flat(s.say)).toBe('Conclusion. This follows from h and hx.');
		expect(s.why.map((w) => w.name)).not.toContain('congr');
	});

	it('finds a Lean word only where it is one', () => {
		// a part's name after `where`, a section's name, a name in a list of rules
		const inst = wordsIn(
			'instance : Std.Symm (swap r) where\n  symm _ _ := symm_of r\n  trans _ _ _ h := h',
			(_, w) => w === 'swap'
		);
		expect(inst).toEqual(['instance', 'where', '_', ':=']);
		expect(wordsIn('section swap')).toEqual(['section']);
		// a step after `by` in a list is a step
		expect(wordsIn('rw [show a = b by grind, h]')).toEqual(['rw', 'show', 'by', 'grind']);
		// `in` where its note says what it does, not in `∀ᶠ x in f` nor `for x in l`
		expect(wordsIn('variable {p} in\ntheorem t : p := sorry')).toContain('in');
		expect(wordsIn('example : ∀ᶠ x in f, p x := sorry')).not.toContain('in');
		// a calculation's `_`, and a blank Lean fills in
		const calc = wordsIn('calc a = b := h\n  _ = c := foo _');
		expect(calc).toContain('calc _');
		expect(calc).toContain('_');
		expect(wordsIn('calc a = b := h\n  _ = c := h')).not.toContain('_');
		// a name the painter reads as the library's (`swap r` after `open Function`) is no word
		expect(wordsIn('swap r', (at, w) => w === 'swap')).toEqual([]);
	});

	it('gives a sign one note per row: the precise one, or the general one when two precise ones meet', () => {
		for (const [path, name] of [
			['gallery/imo-1988-q6', 'imo-1988-q6'],
			['Runs', 'Runs']
		]) {
			const bs = blocks(path, name);
			for (const [i, b] of bs.entries())
				for (const sign of ['→', '↑']) {
					const ks = b.words.filter((w) => w.symbol?.split(' ')[0] === sign);
					expect(ks.length, `${name} block ${i} ${sign}`).toBeLessThanOrEqual(1);
				}
		}
	});

	it('says the facts a term is given, the expansion of `have` included; a check `conv` says once', () => {
		const bs = blocks('gallery/bertrand', 'bertrand');
		const at = (line: number) =>
			bs.flatMap((b) => b.steps).filter((s) => s.row.range?.[0] === line);
		// `have h5 : 0 < x := lt_of_lt_of_le (by norm_num1) x_large`: Lean records the term under the macro's `refine`
		expect(flat(at(68)[0].say)).toBe(' 0 < x, by lt_of_lt_of_le from x_large.');
		// `conv … equals 2 ^ 9 => norm_num1`: the check is said in the conv's sentence, not again
		expect(at(111).map((s) => s.kind)).toEqual(['rewrite']);
		// the facts a term is built from, not the objects it uses
		const sb = blocks('gallery/schroeder-bernstein', 'schroeder-bernstein').flatMap((b) => b.steps);
		expect(flat(sb.find((s) => s.row.range?.[0] === 100 && s.kind === 'conclusion')!.say)).toBe(
			' This follows from hf.'
		);
		const v = blocks('gallery/vitali', 'vitali').flatMap((b) => b.steps);
		expect(flat(v.find((s) => s.row.range?.[0] === 280 && s.kind === 'conclusion')!.say)).toBe(
			' This follows from ha and hR1.'
		);
	});

	it('paints a name a declaration binds as the proof’s own, though the file defines one so named', () => {
		const d = load('gallery/sensitivity');
		const painter = new Painter(d);
		const ext = d.declarations.find((x) => x.name === 'Sensitivity.Q.ext')!;
		// `@[ext]` on its first line, then `theorem ext {n} {f g : Q n} (h : ∀ x, f x = g x) : f = g := funext h`
		const line = d.source.split('\n')[ext.range[0]];
		const f = painter
			.paint(line, ext.range[0] + 1, ext)
			.flat()
			.filter((p) => p.text === 'f');
		expect(f.map((p) => p.paint)).toEqual(['local', 'local', 'local']);
		// where the file's own `f` is meant, it stays the file's
		const fm = d.declarations.find((x) => x.name === 'Sensitivity.f_matrix')!;
		const fl = d.source.split('\n')[fm.range[0] - 1];
		expect(
			painter
				.paint(fl, fm.range[0], fm)
				.flat()
				.find((p) => p.text === 'f')?.paint
		).toBe('own');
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

	// ---- round 6, part A: chapters 5 and 6
	const ch = (slug: string) => blocks(`learn/${slug}`, `learn-${slug}`);
	const at = (bs: ReadBlock[], line: number) =>
		bs.find((b) => b.block.from <= line && b.block.to >= line)!;
	const said = (r: { lead: Say; say: Say }) => flat(r.lead) + flat(r.say);
	const stepsAt = (bs: ReadBlock[], line: number) =>
		bs.flatMap((b) => b.steps).filter((s) => s.row.range![0] === line);

	it('keeps a bounded condition: `∀ a < 3, ¬5 < a` says “if a < 3”', () => {
		const st = at(ch('facts-along-the-way'), 74).statement!;
		expect(flat(st.say)).toBe('For every natural number a, if a < 3 (h₁), then ¬5 < a.');
		// the "not" is said in words when typeset
		const not = st.say.find((p) => p.t === 'math' && p.not);
		expect(not && not.t === 'math' && not.not?.text).toBe('5 < a');
	});

	it('keeps a condition Lean records as a bound of the binder (`∀ a ≠ 0,` in the shape)', () => {
		const st = ch('the-library').find(
			(b) => b.block.decl === 'Learn.pos_of_ne_zero_use'
		)!.statement!;
		expect(flat(st.say)).toBe('For every natural number a, if a ≠ 0 (h), then 0 < a.');
		const pos = ch('facts-along-the-way').find(
			(b) => b.block.decl === 'Learn.pos_of_ne_zero'
		)!.statement!;
		expect(flat(pos.say)).toBe('For every natural number a, if a ≠ 0 (h), then 0 < a.');
	});

	it('takes a known “and” apart with “From”, as a witness is taken', () => {
		const bs = ch('the-words-of-logic');
		const s = at(bs, 33).steps[0];
		expect(said(s)).toBe('From h we get h₁: 2 < a and h₂: a < 4.');
		expect(s.changed).toEqual([]);
		// the nested pattern with an object keeps its "From"
		const e = blocks('Euclid', 'Euclid');
		expect(said(at(e, 39).steps[0])).toMatch(
			/^From exists_infinite_primes, used for .*, we get a natural number p, with hi: .* and hp: p is prime\.$/u
		);
	});

	it('says the cases of a known “or” by their place, each with what it knows', () => {
		const bs = ch('the-words-of-logic');
		expect(said(at(bs, 67).steps[0])).toBe(
			'Cases. h says one of two things, so there are two cases. In each, a ≤ b is left to prove. Either h₁: a < b, or h₂: a = b.'
		);
		expect(said(at(bs, 68).steps[0])).toBe('First case. h₁: a < b.');
		expect(said(at(bs, 69).steps[0])).toBe('Second case. h₂: a = b.');
		expect(at(bs, 68).steps[0].changed).toEqual([]);
	});

	it('gives `left` and `right` on an “or” their own sentence', () => {
		const bs = ch('the-words-of-logic');
		const r = at(bs, 82).steps[0];
		expect(r.kind).toBe('side');
		expect(said(r)).toBe('Right side. It is enough to prove the right side of the “or”: 0 < a.');
		expect(said(at(bs, 218).steps.find((s) => /^left/u.test(s.row.lean))!)).toBe(
			'Left side. It is enough to prove the left side of the “or”: b = 0.'
		);
	});

	it('sets the parts of a split as a sentence', () => {
		expect(said(at(ch('the-words-of-logic'), 46).steps[0])).toBe(
			'Split what is left to prove into two parts, each proved below: first 0 < a, then 0 < b.'
		);
	});

	it('says what `by_contra` supposes, and a contradiction for `False`', () => {
		const bs = ch('facts-along-the-way');
		expect(said(at(bs, 108).steps[0])).toBe(
			"Suppose the opposite, h': ¬a ≤ b. Left to prove: a contradiction."
		);
		expect(at(bs, 75).steps[0].changed.map(flat)).toEqual(['Left to prove: a contradiction.']);
	});

	it('reads `contradiction` as a contradiction', () => {
		const s = at(ch('facts-along-the-way'), 129).steps[0];
		expect(s.kind).toBe('contradiction');
		expect(said(s)).toBe(
			'Contradiction. Two of the known facts cannot both be true, so nothing is left to prove.'
		);
		expect(s.changed).toEqual([]);
	});

	// ---- round 6, part B: chapters 7 to 10 and the gallery
	it('says the states between a rewrite’s rules, and when both sides are the same', () => {
		const bs = ch('rewriting-and-calculating');
		expect(said(at(bs, 26).steps[0])).toBe(
			'Rewrite with h. Left to prove: b + b = b + b. Both sides are the same, so nothing is left to prove.'
		);
		expect(said(at(bs, 43).steps[0])).toBe(
			'Rewrite with h₁. Left to prove: b + 1 = c + 1. Then with h₂: c + 1 = c + 1. Both sides are the same, so nothing is left to prove.'
		);
		expect(said(at(bs, 66).steps[0])).toMatch(
			/^Rewrite with Nat\.two_mul, read from right to left\./u
		);
		expect(said(at(bs, 89).steps[0])).toBe('Rewrite h₂ with h₁. Now h₂ says b ≤ c.');
	});

	it('reads a calculation’s steps whole, each with its reason', () => {
		const bs = ch('rewriting-and-calculating');
		const steps = [...at(bs, 107).steps, ...at(bs, 108).steps].map(said);
		expect(steps[1]).toBe('Step 1 of 2. a = b + 1. This is h₁.');
		expect(steps[2]).toMatch(
			/^Step 2 of 2\. b \+ 1 = 2 \* c \+ 1\. Its reason: rewrite with h₂\./u
		);
		const lt = bs.flatMap((b) => b.steps).map(said);
		expect(lt).toContain('Step 3 of 3. c < c + 1. This is Nat.lt_add_one, used for c.');
	});

	it('says an induction on a number by its two cases and the induction hypothesis', () => {
		const bs = ch('induction');
		expect(said(at(bs, 23).steps[0])).toBe(
			'Induction on n. Two cases: 0, and the step from a number to the next.'
		);
		expect(said(at(bs, 24).steps[0])).toMatch(/^Case 0\. Left to prove: 0 < 2 \^ 0\. /u);
		expect(said(at(bs, 25).steps[0])).toBe(
			'Step from k to k + 1. We know k and ih: k < 2 ^ k (the induction hypothesis). Left to prove: k + 1 < 2 ^ (k + 1).'
		);
		// a case whose one step is written below its bar: the bar's line is its own block
		expect(at(bs, 93).block.from).toBe(93);
		expect(at(bs, 93).block.to).toBe(93);
		expect(said(at(bs, 94).steps[0])).toMatch(/^Calculation\. /u);
		// a step whose proof is written after it, on its own line, says so: not "under it"
		expect(said(at(bs, 94).steps[1])).toMatch(
			/^Step 1 of 3\. .*Its reason is the proof written after it, on this line\.$/u
		);
		expect(said(at(bs, 93).steps[0])).toMatch(
			/^Step from k to k \+ 1\. We know k and ih: 2 \* sumTo k = k \* \(k \+ 1\) \(the induction hypothesis\)\. Left to prove: /u
		);
	});

	it('reads a definition by cases arm by arm, from Lean’s equations', () => {
		const bs = ch('induction');
		expect(said(at(bs, 58).statement!)).toBe(
			'Definition.sumTo takes a natural number and gives a natural number.'
		);
		expect(said(at(bs, 59).steps[0])).toBe('For 0, the value is 0.');
		expect(said(at(bs, 60).steps[0])).toBe('For n + 1, the value is sumTo n + (n + 1).');
	});

	it('reads a one-term proof: a blank, a chain of facts, a dotted fact by its full name', () => {
		const bs = ch('one-expression');
		const proof = (line: number) => said(at(bs, line).statement!.proof!);
		// round 8, 2: the sentence names the outermost fact; the Why block derives it, part by part
		expect(proof(23)).toBe('Conclusion. This is Nat.le_trans, used for h₁ and h₂.');
		expect(proof(36)).toBe('Conclusion. This is Nat.le_add_right_of_le, used for a ≤ c.');
		expect(derivation(at(bs, 36).statement!.proof!.why)).toEqual([
			'Nat.le_add_right_of_le: if n ≤ m, then n ≤ m + k.',
			'  a ≤ c, by Nat.le_trans: if n ≤ m and m ≤ k, then n ≤ k. Given h₁ and h₂.'
		]);
		expect(proof(57)).toBe(proof(36));
		// the dot, said once in a file, on a line of its own under the block
		expect(proof(69)).toBe('Conclusion. This is LE.le.trans, used for h₁ and h₂.');
		expect(derivation(at(bs, 69).statement!.proof!.why)).toEqual([
			'LE.le.trans: if a ≤ b and b ≤ c, then a ≤ c. Given h₁ and h₂.',
			'Written with a dot, h₁ comes first: h₁.trans h₂ is LE.le.trans h₁ h₂.'
		]);
		expect(proof(86)).toBe('Conclusion. This is Nat.lt_add_one.');
		expect(derivation(at(bs, 86).statement!.proof!.why)).toEqual([
			'Nat.lt_add_one: n < n + 1. Lean filled in the blank with a.'
		]);
		expect(proof(160)).toBe('Conclusion. This is Nat.lt_add_one_of_le, used for a ≤ c.');
		expect(derivation(at(bs, 160).statement!.proof!.why)).toEqual([
			'Nat.lt_add_one_of_le: if n ≤ m, then n < m + 1.',
			'  a ≤ c, by Nat.le_of_lt: if n < m, then n ≤ m.',
			'    a < c, by Nat.lt_of_lt_of_le: if n < m and m ≤ k, then n < k. Given h₁ and h₂.'
		]);
	});

	it('reads a term after have as a derivation, one name for each fact, and what Lean put in a blank', () => {
		const bs = ch('euclid-line-by-line');
		expect(said(at(bs, 93).steps[0])).toBe(
			'Fact f1. n ! + 1 ≠ 1, by ne_of_gt, succ_lt_succ and factorial_pos.'
		);
		expect(derivation(at(bs, 93).steps[0].why)).toEqual([
			'ne_of_gt: if b < a, then a ≠ b.',
			'  1 < n ! + 1, by succ_lt_succ: if n < m, then n.succ < m.succ.',
			'    0 < n !, by factorial_pos. Lean filled in the blank with n.'
		]);
		expect(said(at(bs, 97).steps[0])).toBe(
			'Fact h₁. p ∣ n !, by dvd_factorial from h, and minFac_pos.'
		);
		expect(derivation(at(bs, 97).steps[0].why)).toEqual([
			'dvd_factorial: if 0 < m and m ≤ n, then m ∣ n !.',
			'  0 < p, by minFac_pos. Lean filled in the blank with n ! + 1.'
		]);
		expect(said(at(bs, 98).steps[0])).toBe(
			'Fact h₂. p ∣ 1, by Nat.dvd_add_iff_right from h₁, and minFac_dvd.'
		);
		expect(derivation(at(bs, 98).steps[0].why)).toEqual([
			'Nat.dvd_add_iff_right: if k ∣ m, then k ∣ n exactly when k ∣ m + n. Read from right to left: from p ∣ n ! + 1 to p ∣ 1.',
			'  p ∣ n ! + 1, by minFac_dvd. Lean filled in the blank with n ! + 1.'
		]);
	});

	it('names a fact the file reaches by a dot as the file writes it', () => {
		const root = blocks('gallery/sqrt-two-irrational', 'sqrt-two-irrational').find(
			(b) => b.block.from <= 135 && b.block.to >= 135 && b.statement
		)!.statement!.proof!;
		expect(derivation(root.why)[1]).toBe(
			'  ¬IsSquare p, by hp.not_isSquare: if Irreducible x, then x is not a perfect square. Given hp.'
		);
	});

	it('reads pointed brackets part by part', () => {
		const bs = ch('one-expression');
		expect(said(at(bs, 129).steps[0])).toBe(
			'Conclusion. Both parts: 0 < b, which is the second part of h, and 0 < a, which is the first part of h.'
		);
		expect(said(at(bs, 132).steps[0])).toBe(
			'Conclusion. Take a + 1. Then a < a + 1, by Nat.lt_add_one, and a + 1 < b, which Lean checks by calculation (omega). This is what was to be proved.'
		);
	});

	it('says an instance with its type, the variable line, and where a section ends', () => {
		const bs = ch('the-library');
		expect(flat(at(bs, 130).statement!.say)).toBe(
			'For every type α with Preorder α, and all a, b and c of type α, if a < b (h₁) and b ≤ c (h₂), then a < c.'
		);
		expect(flat(at(bs, 174).command!)).toBe(
			'Said once for the theorems below: α is a type with Preorder α, and a, b and c are of type α. A theorem below that mentions them takes them as its own.'
		);
		expect(flat(at(bs, 179).command!)).toBe('The section that began on line 172 ends here.');
		expect(flat(at(bs, 269).command!)).toBe('The namespace Learn ends here.');
		const wilson = blocks('gallery/wilson', 'wilson').find(
			(b) => b.block.decl === 'ZMod.wilsons_lemma'
		)!;
		expect(flat(wilson.statement!.say)).toContain('given Fact (Nat.Prime p),');
	});

	it('names a dotted fact by its full name, and says natural subtraction once in words', () => {
		const bs = ch('the-library');
		const two = at(bs, 204).statement!.proof!;
		expect(said(two)).toBe('Conclusion. This is Nat.Prime.two_le, used for hp.');
		expect(two.why.map((w) => w.name)).toEqual(['Nat.Prime.two_le', '']);
		expect(flat(two.why[1].say)).toBe(
			'Written with a dot, hp comes first: hp.two_le is Nat.Prime.two_le hp.'
		);
		const sub = at(bs, 218);
		expect(bs.flatMap((b) => b.words).filter((w) => w.symbol === '- (ℕ)')).toHaveLength(1);
		expect(bs.findIndex((b) => b.words.some((w) => w.symbol === '- (ℕ)'))).toBeLessThanOrEqual(
			bs.indexOf(sub)
		);
		const root = blocks('gallery/sqrt-two-irrational', 'sqrt-two-irrational');
		expect(at(root, 140).steps[0].why.map((w) => w.full)).toContain('Nat.Prime.irrational_sqrt');
	});

	it('reads chapter 10: From a fact used for a number, a theorem of the file in words, an iff’s direction', () => {
		const bs = ch('euclid-line-by-line');
		expect(said(at(bs, 169).steps[0])).toBe(
			'From exists_infinite_primes, used for n + 1, we get a natural number p, with hnp: n + 1 ≤ p and hp: p is prime.'
		);
		expect(flat(at(bs, 169).steps[0].why[0].say)).toBe(
			'for every natural number n, there is a natural number p such that n ≤ p and p is prime.'
		);
		const h2 = at(bs, 98).steps[0].why[0];
		expect(flat(h2.more)).toContain('Read from right to left: from p ∣ n ! + 1 to p ∣ 1.');
		// `rfl` is said in the sentence; its library description is not shown
		expect(at(bs, 53).docs.map((d) => d.full)).not.toContain('rfl');
	});

	it('reads Bertrand’s cases from a library fact, its fun, revert and run_tac', () => {
		const bs = blocks('gallery/bertrand', 'bertrand');
		expect(said(at(bs, 228).steps[0])).toBe(
			'Cases. By lt_or_ge, either 511 < n or n ≤ 511, so there are two cases. In each, the same statement is left to prove: there is a natural number p such that p is prime, n < p and p ≤ 2 * n.'
		);
		expect(said(at(bs, 231).steps[0])).toBe('First case. h: 511 < n.');
		expect(said(at(bs, 232).steps[0])).toMatch(/^Second case\. h: n ≤ 511\. /u);
		expect(said(at(bs, 233).steps[0])).toMatch(
			/^Put h back into what is left to prove: if n < 521, then /u
		);
		expect(at(bs, 235).steps.map(said)).toEqual([
			expect.stringMatching(
				/^A small program writes the next steps\. After them, left to prove: if n < 2, then /u
			)
		]);
		expect(said(at(bs, 241).steps[0])).toBe(
			'Conclusion. Suppose h2: n < 2. Take 2. Then 2 is prime, which is prime_two; n < 2, which is h2; and 2 ≤ 2 * n, by Nat.mul_le_mul_left. This is what was to be proved.'
		);
	});

	it('says a long term by the facts it is built from, and points at its line', () => {
		const bs = blocks('gallery/bertrand', 'bertrand');
		expect(said(stepsAt(bs, 86).at(-1)!)).toBe(
			'Conclusion. This follows from strictConcaveOn_log_Ioi, Set.Ioi_subset_Ioi and convex_Ioi, put together as the Lean on this line does.'
		);
		const sens = blocks('gallery/sensitivity', 'sensitivity');
		expect(said(stepsAt(sens, 234).at(-1)!)).toBe(
			'Conclusion. This is sub_eq_zero, read from left to right, used for the term on this line, which is built from epsilon_total and map_sub.'
		);
		const vit = blocks('gallery/vitali', 'vitali');
		expect(said(stepsAt(vit, 346)[0])).toMatch(
			/^Rewrite with measure_biUnion, given the arguments on this line\. Left to prove: /u
		);
	});

	it('reads `show P by …` as the value of a pattern as a claim proved below, with no row of its own', () => {
		const bs = blocks('gallery/schroeder-bernstein', 'schroeder-bernstein');
		expect(stepsAt(bs, 116).map(said)).toEqual([
			'Claim. ∃ s, Maximal (fun x => x ∈ sets β) s. It is proved on the lines below. From it we get s of type Set ((i : ι) → β i), with hs: Maximal (fun x => x ∈ sets β) s.'
		]);
		expect(said(stepsAt(bs, 121)[0])).toMatch(
			/^Claim\. ∃ i, Surjective fun x => ↑x i\. It is proved on the lines below\. From it we get i of type ι/u
		);
		expect(bs.flatMap((b) => b.steps).filter((s) => /^show\b/u.test(s.row.lean))).toEqual([]);
	});

	it('reads a proof written as a term step by step: each have, let and fun a row of its own', () => {
		const bs = blocks('gallery/schroeder-bernstein', 'schroeder-bernstein');
		const rows = (l: number) => stepsAt(bs, l).map(said);
		for (const l of [116, 117, 119, 121, 123, 124, 126, 127, 128, 135, 136, 137, 138])
			expect(rows(l), `line ${l}`).toHaveLength(1);
		expect(rows(123)[0]).toMatch(/^Suppose h: ¬∃ i, /u);
		expect(rows(124)[0]).toMatch(/^Claim h\. /u);
		expect(rows(126)[0]).toMatch(
			/^From Classical\.axiom_of_choice h, which says .*, we get f of type /u
		);
		expect(rows(136)[0]).toBe('From I, which says Nonempty ι, we get i of type ι.');
		// the body is one conclusion; the constructor inside it is not a second row
		expect(rows(138)[0]).toMatch(/^Conclusion\. Take i\. /u);
		// a row's Why holds only what its own text names
		const own = bs.flatMap((b) => b.steps).find((s) => s.row.range![0] === 126)!;
		expect(derivation(own.why).join(' ')).not.toMatch(/insert|Maximal/u);
	});

	it('reads a rewrite of three rules or more as a numbered list, each rule with its statement and conditions', () => {
		const bs = blocks('gallery/wilson', 'wilson');
		const s = stepsAt(bs, 54)[0];
		expect(said(s)).toBe('Rewrite six times, one rule after another.');
		expect(s.changed.map(flat)).toEqual([
			'1. pow_two: a ^ 2 = a * a. The right side becomes (-1) ^ ((p - 1) / 2) * (↑((p - 1) / 2)! * ↑((p - 1) / 2)!), and stays so to the end.',
			'2. Nat.factorial_mul_descFactorial: if k ≤ n, then (n - k)! * n.descFactorial k = n !. Read from right to left. Its condition (p - 1) / 2 ≤ p - 1 Lean checks (lia). Left side: ↑((p - 1 - (p - 1) / 2)! * (p - 1).descFactorial ((p - 1) / 2)).',
			'3. The equation p - 1 - (p - 1) / 2 = (p - 1) / 2, which Lean checks (grind). Left side: ↑(((p - 1) / 2)! * (p - 1).descFactorial ((p - 1) / 2)).',
			'4. Nat.cast_mul: ↑(m * n) = ↑m * ↑n. Left side: ↑((p - 1) / 2)! * ↑((p - 1).descFactorial ((p - 1) / 2)).',
			'5. cast_descFactorial: if n ≤ p, then ↑((p - 1).descFactorial n) = (-1) ^ n * ↑n !. Its condition (p - 1) / 2 ≤ p Lean checks (lia). Left side: ↑((p - 1) / 2)! * ((-1) ^ ((p - 1) / 2) * ↑((p - 1) / 2)!).',
			"6. mul_rotate': a * (b * c) = b * (c * a). Both sides are the same, so nothing is left to prove."
		]);
		// the rules' statements are on their lines: no Why block above them, and no rows for the `by`s inside
		expect(s.why).toEqual([]);
		expect([55, 56].flatMap((l) => stepsAt(bs, l))).toEqual([]);
		const sq = stepsAt(blocks('gallery/sqrt-two-irrational', 'sqrt-two-irrational'), 106)[0];
		expect(said(sq)).toBe(
			'Rewrite three times, one rule after another. The left side stays ↑q throughout.'
		);
		expect(flat(sq.changed[2])).toBe(
			'3. mul_self_sqrt: if 0 ≤ x, then √x * √x = x. Its condition 0 ≤ ↑q follows from Rat.cast_nonneg.2 hq. Both sides are the same, so nothing is left to prove.'
		);
		expect(sq.why).toEqual([]);
	});

	it('reads a calculation step’s rewrite and a `simp only` of three rules the same way', () => {
		const g = stepsAt(blocks('gallery/gauss-sum', 'gauss-sum'), 182)[0];
		expect(g.changed.map(flat)[0]).toBe(
			'1. sum_const: ∑ _x ∈ s, b = #s • b. Left side: #(range n) • (n - 1).'
		);
		expect(g.why).toEqual([]);
		const b = stepsAt(blocks('gallery/birthday', 'birthday'), 32)[0];
		expect(b.changed.map(flat).slice(0, 3)).toEqual([
			'1. Fintype.card_fin: ‖Fin n‖ = n.',
			'2. Fintype.card_embedding_eq: ‖α ↪ β‖ = ‖β‖.descFactorial ‖α‖.',
			'3. Fintype.card_fun: ‖α → β‖ = ‖β‖ ^ ‖α‖.'
		]);
		expect(b.why).toEqual([]);
	});
});

describe('a calculating step names the facts it used', () => {
	const bs = blocks('learn/rewriting-and-calculating', 'learn-rewriting-and-calculating');
	const at = (line: number) => bs.flatMap((b) => b.steps).find((s) => s.row.range![0] === line)!;
	it('omega and linarith, in the order of what is known', () => {
		expect(flat(at(157).lead) + flat(at(157).say)).toBe(
			'Lean checks this by calculation (omega), using h.'
		);
		expect(flat(at(160).lead) + flat(at(160).say)).toBe(
			'Lean checks this by calculation (linarith), using h₁ and h₂.'
		);
	});
	it('up to four by name; beyond, the first three and how many more', () => {
		const n = (k: number) => Array.from({ length: k }, (_, i) => `h${i}`);
		expect(flat(usedSay({ names: n(4), unnamed: 0 }))).toBe(', using h0, h1, h2 and h3');
		expect(flat(usedSay({ names: n(6), unnamed: 0 }))).toBe(
			', using h0, h1, h2 and three more known facts'
		);
		expect(flat(usedSay({ names: [], unnamed: 2 }))).toBe(', using two known facts');
	});
});

describe('a fact in a Why line is said and typeset as a sentence says it', () => {
	const files = [
		...[
			'why-lean',
			'a-first-theorem',
			'known-and-left-to-prove',
			'rewriting-and-calculating',
			'the-words-of-logic',
			'facts-along-the-way',
			'induction',
			'one-expression',
			'the-library',
			'euclid-line-by-line'
		].map((c) => `learn/${c}`),
		'Euclid',
		'gallery/bertrand',
		'gallery/sqrt-two-irrational'
	];
	const shape = (text: string, terms: Term[]) => {
		const walk = (ms: M[]): string[] =>
			ms.flatMap((m) =>
				m.t === 'node'
					? walk(m.kids)
					: m.t === 'sup'
						? ['sup(', ...walk(m.base), '|', ...walk(m.exp), ')']
						: m.t === 'frac'
							? ['frac(', ...walk(m.num), '|', ...walk(m.den), ')']
							: m.t === 'sqrt'
								? ['sqrt(', ...walk(m.arg), ')']
								: m.t === 'under'
									? ['under']
									: m.t === 'op'
										? [m.text]
										: m.t === 'text'
											? [m.text.replace(/\s+/gu, '')].filter(Boolean)
											: [m.t]
			);
		return walk(layout(pieceTree(text, terms)) ?? []).join(' ');
	};
	for (const p of files)
		it(p, () => {
			const d = load(p);
			const index = subtermIndex(d);
			let compared = 0;
			for (const b of readFile(d, buildFile(d), { file: p }).filter(
				(x): x is ReadBlock => !('fold' in x)
			))
				for (const f of [...b.steps.flatMap((s) => s.why), ...(b.statement?.proof?.why ?? [])])
					for (const part of [...f.say]) {
						if (part.t !== 'math') continue;
						// "or", "if and only if" are words, as in a sentence
						expect(part.f.text, f.full).not.toMatch(/ [∨↔] /u);
						// as the typesetter takes them: its own pieces, else the file's for the same text
						const lean = index.get(part.f.text);
						const drawn = part.f.terms ?? lean;
						// a statement with a sign Lean gives pieces for (a power, a root, a division, a
						// factorial) is typeset from Lean's pieces, not left as plain text; one with a
						// binder is drawn from its text (side/pieces.ts)
						if (/[\^√/!]/u.test(part.f.text) && !/[∀∃λ]|\bfun\b/u.test(part.f.text))
							expect(drawn?.length ?? 0, `${f.full}: ${part.f.text}`).toBeGreaterThan(0);
						if (!lean) continue;
						compared++;
						expect(shape(part.f.text, drawn ?? []), `${f.full}: ${part.f.text}`).toBe(
							shape(part.f.text, lean)
						);
					}
			console.log(p, 'Why statements compared with the sentence path:', compared);
			expect(compared).toBeGreaterThanOrEqual(0);
		});
});
