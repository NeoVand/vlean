import { describe, expect, it } from 'vitest';
import { inline } from './markdown';

describe('the authors’ Markdown', () => {
	it('a citation shows its text alone, the key kept', () => {
		expect(inline('As in the [Metamath implementation][carneiro2015arithmetic], we')).toEqual([
			{ t: 'text', s: 'As in the ' },
			{
				t: 'cite',
				key: 'carneiro2015arithmetic',
				kids: [{ t: 'text', s: 'Metamath implementation' }]
			},
			{ t: 'text', s: ', we' }
		]);
		const [cite] = inline('[M. Aigner and G. M. Ziegler *Proofs from THE BOOK*][aigner1999proofs]');
		expect(cite).toMatchObject({ t: 'cite', key: 'aigner1999proofs' });
		expect(cite.t === 'cite' && cite.kids.map((k) => k.t)).toEqual(['text', 'em']);
	});

	it('a link only for http and https; otherwise its text', () => {
		expect(inline('[the docs](https://example.org/a)')).toEqual([
			{ t: 'link', href: 'https://example.org/a', kids: [{ t: 'text', s: 'the docs' }] }
		]);
		expect(inline('[bad](javascript:alert(1))').some((x) => x.t === 'link')).toBe(false);
		expect(inline('[here](Mathlib.Foo)')).toEqual([{ t: 'text', s: 'here' }]);
	});

	it('a bare address is a link whose text is the address; nothing else changes', () => {
		expect(inline('See https://en.wikipedia.org/wiki/Sensitivity_conjecture.')).toEqual([
			{ t: 'text', s: 'See ' },
			{
				t: 'link',
				href: 'https://en.wikipedia.org/wiki/Sensitivity_conjecture',
				kids: [{ t: 'text', s: 'https://en.wikipedia.org/wiki/Sensitivity_conjecture' }]
			},
			{ t: 'text', s: '.' }
		]);
		// a parenthesis around the address is the sentence's; one inside it is the address's
		expect(inline('(at http://a.org/x_(y))').map((x) => (x.t === 'link' ? x.href : x.t))).toEqual([
			'text',
			'http://a.org/x_(y)',
			'text'
		]);
		expect(inline('(http://a.org/b) and *c*').map((x) => x.t)).toEqual([
			'text',
			'link',
			'text',
			'em'
		]);
		// in a code span it stays code; a bracketed link is read as before
		expect(inline('`https://a.org`')).toEqual([{ t: 'code', s: 'https://a.org' }]);
		expect(inline('[x](https://a.org) https://b.org').filter((x) => x.t === 'link').length).toBe(2);
		expect(inline('ftp://a.org and https://').every((x) => x.t === 'text')).toBe(true);
	});
});
