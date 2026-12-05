import { describe, expect, it } from 'vitest';
import { GROUP, MEDIUM, THIN, digitGroups, mathHtml, ownsEdge, spacedEdge, tokens } from './mathml';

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

describe('signs and numerals (round 9)', () => {
	it('never stretches an arrow that moves a value to another type', () => {
		for (const a of ['↑', '⇑', '↥'])
			expect(mathHtml([{ t: 'text', text: `${a}(m * n)`, fence: true }])).toContain(
				`stretchy="false">${a}</mo>`
			);
	});

	it('lets a piece’s brackets grow only around something taller than a line', () => {
		const p = { index: 1 } as never;
		const neg = mathHtml([
			{
				t: 'node',
				p,
				kids: [
					{ t: 'text', text: '(', fence: true },
					{ t: 'text', text: '-1' },
					{ t: 'text', text: ')', fence: true }
				]
			}
		]);
		expect(neg).not.toContain('stretchy="true"');
		const frac = mathHtml([
			{
				t: 'node',
				p,
				kids: [
					{ t: 'text', text: '(', fence: true },
					{ t: 'frac', num: [{ t: 'text', text: 'a' }], den: [{ t: 'text', text: 'b' }] },
					{ t: 'text', text: ')', fence: true }
				]
			}
		]);
		expect(frac).toContain('stretchy="true"');
		// a power is covered by a bracket of the text: (x ^ y)
		const pow = mathHtml([
			{
				t: 'node',
				p,
				kids: [
					{ t: 'text', text: '(', fence: true },
					{ t: 'sup', base: [{ t: 'text', text: 'x' }], exp: [{ t: 'text', text: 'y' }] },
					{ t: 'text', text: ')', fence: true }
				]
			}
		]);
		expect(pow).not.toContain('stretchy="true"');
	});

	it('sets a numeral of more than four digits in groups of three, with a thin space', () => {
		expect(digitGroups('1234')).toEqual(['1234']);
		expect(digitGroups('12345')).toEqual(['12', '345']);
		expect(digitGroups('1234567')).toEqual(['1', '234', '567']);
		expect(mathHtml([{ t: 'text', text: '1234567' }])).toBe(
			`<mn>1</mn><mspace width="${THIN}"></mspace><mn>234</mn><mspace width="${THIN}"></mspace><mn>567</mn>`
		);
		// a group cut off as a run of its own carries the thin space after it
		expect(mathHtml([{ t: 'text', text: `234${GROUP}` }])).toBe(
			`<mn>234</mn><mspace width="${THIN}"></mspace>`
		);
	});
});
