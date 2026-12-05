import { describe, expect, it } from 'vitest';
import { inaccHeld, middleCut, nameRuns } from './format';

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
		expect(text.startsWith(head) && /[ .]/u.test(text[head.length - 1] + text[head.length])).toBe(
			true
		);
		expect(text.endsWith(` ${end}`)).toBe(true);
		// a single long name is cut after one of its dots
		expect(middleCut('Nat.factorization.centralBinom')).toMatch(/^Nat\. … /u);
	});
});

describe('a long name in a formula breaks before a dot and after an underscore, nowhere else (defect 92)', () => {
	it('gives a break before each dot and after each underscore of a long name', () => {
		const [r] = nameRuns('Alpha.betaGammaDelta.epsilon_zeta_eta.theta');
		expect(r.name).toBe(true);
		expect(r.pieces).toEqual(['Alpha', '.betaGammaDelta', '.epsilon_', 'zeta_', 'eta', '.theta']);
		// the pieces are the name: nothing added, nothing lost
		expect(r.pieces.join('')).toBe(r.text);
	});
	it('never breaks inside a piece, nor between two underscores, nor before a dot after one', () => {
		expect(nameRuns('long_snake_case_name')[0].pieces).toEqual([
			'long_',
			'snake_',
			'case_',
			'name'
		]);
		expect(nameRuns('Nat.sub__weird_.x')[0].pieces).toEqual(['Nat', '.sub__', 'weird_', '.x']);
	});
	it('keeps the text around a name apart from it', () => {
		expect(nameRuns('IsClosed[Some.longName.here] (B a)').map((r) => [r.name, r.text])).toEqual([
			[false, 'IsClosed['],
			[true, 'Some.longName.here'],
			[false, '] (B a)']
		]);
	});
});

describe('a made-up name’s mark is held with its name', () => {
	it('takes the end of the name before the mark, and nothing else', () => {
		expect(inaccHeld('(fst✝, snd✝).2)')).toEqual([
			{ s: '(', inacc: false },
			{ s: '✝', inacc: true, name: 'fst' },
			{ s: ', ', inacc: false },
			{ s: '✝', inacc: true, name: 'snd' },
			{ s: ').2)', inacc: false }
		]);
		expect(inaccHeld('n✝¹ + 1')).toEqual([
			{ s: '✝¹', inacc: true, name: 'n' },
			{ s: ' + 1', inacc: false }
		]);
		expect(inaccHeld('a + b')).toEqual([{ s: 'a + b', inacc: false }]);
	});
});
