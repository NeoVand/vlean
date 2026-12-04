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
});
