import { describe, expect, it } from 'vitest';
import { codeBreaks, digitBreaks } from './wrap';

describe('where quoted Lean may end a line', () => {
	it('a name alone: after each dot and underscore', () => {
		expect(codeBreaks('Nat.Prime.two_le')).toEqual(['Nat.', 'Prime.', 'two_', 'le']);
	});
	it('a term: before a dot after a closing bracket, never after an opening one', () => {
		expect(codeBreaks('f (h1.trans h2).trans_le h')).toEqual(['f (h1.trans h2)', '.trans_le h']);
		expect(codeBreaks('g ⟨_, f⟩')).toEqual(['g ⟨_, f⟩']);
		expect(codeBreaks("(mul_le_mul' le_rfl (x : ZMod m).natAbs_valMinAbs_le)")).toEqual([
			"(mul_le_mul' le_rfl (x : ZMod m)",
			'.natAbs_valMinAbs_le)'
		]);
	});
	it('a term that opens with brackets', () => {
		expect(codeBreaks('((h1.trans h2).le)')).toEqual(['((h1.trans h2)', '.le)']);
	});
	it('nothing to cut stays whole', () => {
		expect(codeBreaks('h')).toEqual(['h']);
		expect(codeBreaks('a.')).toEqual(['a.']);
	});
	it('a long number breaks between digits; a short one does not', () => {
		expect(digitBreaks('42200819302092359')).toHaveLength(17);
		expect(digitBreaks('1000')).toEqual(['1000']);
	});
});
