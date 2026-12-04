import { describe, expect, it } from 'vitest';
import { byLines, tokenize } from './lean-tokens';

const PAGE = `/-- The **docstring**, with \`code\`. -/
theorem «my theorem» (n : ℕ) (h₁ : n ≠ 0) : Nat.succ n ≠ 0 := by
  /- a comment /- nested -/ still the comment -/
  have h' : "a \\"string\\"" = "a \\"string\\"" := rfl -- a line comment
  exact Nat.succ_ne_zero n
example : 'a' ≠ 'b' ∧ 0x1F = 31 ∧ (2.5 : Float) = 2.5 := by decide
`;

describe('tokenize', () => {
	const toks = tokenize(PAGE);
	const of = (kind: string) => toks.filter((t) => t.kind === kind).map((t) => t.text);

	it('gives the text back, token by token, and line by line', () => {
		expect(toks.map((t) => t.text).join('')).toBe(PAGE);
		expect(
			byLines(toks)
				.map((l) => l.map((t) => t.text).join(''))
				.join('\n')
		).toBe(PAGE);
		for (const t of toks) expect(PAGE.slice(t.start, t.start + t.text.length)).toBe(t.text);
	});
	it('reads a docstring, a nested comment and a line comment', () => {
		expect(of('doc')).toEqual(['/-- The **docstring**, with `code`. -/']);
		expect(of('comment')).toEqual([
			'/- a comment /- nested -/ still the comment -/',
			'-- a line comment'
		]);
	});
	it('reads strings with escapes, and characters', () => {
		expect(of('string')).toEqual(['"a \\"string\\""', '"a \\"string\\""', "'a'", "'b'"]);
	});
	it('reads names: «…», dotted, subscripts and primes', () => {
		expect(of('name')).toEqual(
			expect.arrayContaining([
				'«my theorem»',
				'n',
				'ℕ',
				'h₁',
				"h'",
				'Nat.succ',
				'Nat.succ_ne_zero',
				'rfl'
			])
		);
	});
	it('reads keywords and numbers', () => {
		expect(of('keyword')).toEqual(expect.arrayContaining(['theorem', 'by', 'have', 'example']));
		expect(of('number')).toEqual(['0', '0', '0x1F', '31', '2.5', '2.5']);
	});
});
