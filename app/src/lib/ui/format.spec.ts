import { describe, expect, it } from 'vitest';
import { middleCut } from './format';

describe('a stage label on one line (defect 62)', () => {
	it('keeps a short label whole', () => {
		expect(middleCut('n + 1')).toBe('n + 1');
	});
	it('keeps the head and the end of a long one, cut at spaces', () => {
		const cut = middleCut('(∑ x ∈ Finset.range n, x) ^ 2');
		expect(cut.startsWith('(∑ x ∈')).toBe(true);
		expect(cut.endsWith('^ 2')).toBe(true);
		expect(cut).toContain(' … ');
		expect(Array.from(cut).length).toBeLessThanOrEqual(18);
	});
	it('does not split a name at either cut', () => {
		const text = 'Finset.sum (Finset.range n) fun x => x ^ 3 + 2 * n';
		const [head, end] = middleCut(text).split(' … ');
		// each cut at a space, or after a name's dot
		expect(text.startsWith(head) && /[ .]/u.test(text[head.length - 1] + text[head.length])).toBe(true);
		expect(text.endsWith(` ${end}`)).toBe(true);
		// a single long name is cut after one of its dots
		expect(middleCut('Nat.factorization.centralBinom')).toMatch(/^Nat\. … /u);
	});
});
