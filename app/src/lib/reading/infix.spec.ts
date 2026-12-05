import { describe, expect, it } from 'vitest';
import { layout, pieceTree, type M } from '#lib/derive/index.js';
import { infixTerms } from './infix';

/** The kinds of a layout, in order: what the typesetter draws. */
const shape = (text: string) => {
	const walk = (ms: M[]): string[] =>
		ms.flatMap((m) =>
			m.t === 'node'
				? walk(m.kids)
				: m.t === 'sup'
					? ['sup(', ...walk(m.base), '|', ...walk(m.exp), ')']
					: m.t === 'sqrt'
						? ['sqrt(', ...walk(m.arg), ')']
						: m.t === 'op'
							? [m.text]
							: m.t === 'text'
								? [m.text.trim()].filter(Boolean)
								: [m.t]
		);
	return walk(layout(pieceTree(text, infixTerms(text))) ?? []).join(' ');
};

describe('the pieces of a statement printed with none', () => {
	it('a power is raised and a product is a dot, as in a sentence', () => {
		expect(shape('n ^ (m + 1) = n ^ m * n')).toBe('sup( n | m + 1 ) = sup( n | m ) · n');
	});
	it('a root is drawn', () => {
		expect(shape('0 ≤ √x')).toBe('0 ≤ sqrt( x )');
	});
	it('a binder or a lambda is left as printed', () => {
		expect(infixTerms('∀ n, n ^ 2 ≥ 0')).toEqual([]);
		expect(infixTerms('fun x => x ^ 2')).toEqual([]);
	});
});
