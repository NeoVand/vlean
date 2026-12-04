import { describe, expect, it } from 'vitest';
import { MEDIUM, THIN, mathHtml, ownsEdge, spacedEdge, tokens } from './mathml';

/** The tokens as a compact string: operators with their spacing, spaces as `␣`. */
const said = (text: string) =>
	tokens(text)
		.map((t) =>
			t.k === 'sp'
				? '␣'
				: t.k === 'mo'
					? `${t.lspace ?? '·'}[${t.s}]${t.rspace ?? '·'}`
					: `${t.k}:${t.s}`
		)
		.join(' ');

describe('Typeset spacing (polish.md, 3c)', () => {
	it('gives a binary operator and a relation the same medium space on both sides', () => {
		for (const sign of ['+', '=', '≤', '∈', '∧', '→']) {
			const op = tokens(`a ${sign} b`).find((t) => t.k === 'mo')!;
			expect([op.lspace, op.rspace], sign).toEqual([MEDIUM, MEDIUM]);
		}
		// the spaces Lean printed are the operator's: none drawn besides
		expect(tokens('a + b').some((t) => t.k === 'sp')).toBe(false);
		expect(mathHtml([{ t: 'text', text: 'a + b' }])).toBe(
			`<mi>a</mi><mspace width="${MEDIUM}"></mspace><mo lspace="0em" rspace="0em">+</mo><mspace width="${MEDIUM}"></mspace><mi>b</mi>`
		);
	});
	it('lets brackets hug what they hold, keeping the space outside them', () => {
		expect(said('f (x)')).toBe('mi:f ␣ ·[(]0em mi:x 0em[)]·');
		expect(mathHtml([{ t: 'text', text: '(x)' }])).not.toContain('mspace');
	});
	it('spaces the colon of a typing like a relation', () => {
		const colon = tokens('x : ℝ').find((t) => t.s === ':')!;
		expect([colon.lspace, colon.rspace]).toEqual([MEDIUM, MEDIUM]);
	});
	it('follows a quantifier with a thin space', () => {
		const q = tokens('∀ x').find((t) => t.s === '∀')!;
		expect(q.rspace).toBe(THIN);
		expect(tokens('∃! x').find((t) => t.k === 'mo')!.s).toBe('∃!');
		// the space before it is Lean's (after a comma, it stays)
		expect(said(', ∀ x')).toBe('·[,]· ␣ ·[∀]0.1667em mi:x');
	});
	it('typesets a name as Lean prints it, one identifier', () => {
		expect(said('m_1 < m')).toBe(`mi:m_1 ${MEDIUM}[<]${MEDIUM} mi:m`);
		expect(said('Finset.range')).toBe('mi:Finset.range');
	});
	it('draws `++` and `::` with no space around them', () => {
		expect(said('a :: as ++ bs')).toBe('mi:a 0em[::]0em mi:as 0em[++]0em mi:bs');
	});
	it('tells a run’s edge that keeps its own space', () => {
		expect(spacedEdge('0 < ', false)).toBe(true);
		expect(spacedEdge('(x', true)).toBe(false);
		expect(ownsEdge('a ::', false)).toBe(true);
		expect(ownsEdge('x)', false)).toBe(false);
	});
});
