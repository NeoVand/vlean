import { describe, expect, it } from 'vitest';
import { inline, parseMarkdown } from './markdown';

describe('the authors’ Markdown', () => {
	it('bold or emphasis may hold code: **`zero`** is bold code', () => {
		expect(inline('The case **`zero`** comes first.')).toEqual([
			{ t: 'text', s: 'The case ' },
			{ t: 'strong', kids: [{ t: 'code', s: 'zero' }] },
			{ t: 'text', s: ' comes first.' }
		]);
		expect(inline('*a `b` c* and `**d**`')).toEqual([
			{
				t: 'em',
				kids: [
					{ t: 'text', s: 'a ' },
					{ t: 'code', s: 'b' },
					{ t: 'text', s: ' c' }
				]
			},
			{ t: 'text', s: ' and ' },
			{ t: 'code', s: '**d**' }
		]);
	});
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

describe('a backslash escape (defect 76)', () => {
	const said = (s: string) => inline(s);
	it('draws the escaped mark without its backslash', () => {
		expect(said('\\(a\\)')).toEqual([{ t: 'text', s: '(a)' }]);
		expect(said('see \\(think of balls\\) here')).toEqual([
			{ t: 'text', s: 'see (think of balls) here' }
		]);
	});
	it('keeps a backslash inside a code span', () => {
		expect(said('`\\(`')).toEqual([{ t: 'code', s: '\\(' }]);
	});
	it('gives one backslash for two', () => {
		expect(said('a \\\\ b')).toEqual([{ t: 'text', s: 'a \\ b' }]);
	});
	it('leaves mathematics untouched', () => {
		expect(said('$\\alpha$ and $\\{x\\}$')).toEqual([{ t: 'text', s: '$\\alpha$ and $\\{x\\}$' }]);
		expect(said('$$\\{x\\}$$')).toEqual([{ t: 'text', s: '$$\\{x\\}$$' }]);
	});
	it('an escaped mark opens no syntax', () => {
		expect(said('\\*not em\\*')).toEqual([{ t: 'text', s: '*not em*' }]);
		expect(said('\\`not code`')).toEqual([{ t: 'text', s: '`not code`' }]);
	});
	it('a backslash before a letter is the author’s', () => {
		expect(said('a \\b c')).toEqual([{ t: 'text', s: 'a \\b c' }]);
	});
});

describe('the author’s line ends (defect 86)', () => {
	const paras = (s: string) =>
		parseMarkdown(s).map((b) =>
			b.t === 'p' ? b.kids.map((k) => (k.t === 'text' || k.t === 'code' ? k.s : '')).join('') : b.t
		);
	it('inside a paragraph a line end is a space', () => {
		expect(paras('on the central binomial\ncoefficient.')).toEqual([
			'on the central binomial coefficient.'
		]);
	});
	it('a blank line starts a paragraph', () => {
		expect(paras('one\n\ntwo')).toEqual(['one', 'two']);
	});
	it('a line begun with an indent keeps its line', () => {
		expect(paras('take\n  x + 1\nthen')).toEqual(['take\n  x + 1\nthen']);
	});
	it('a line begun with a list sign keeps its line', () => {
		expect(parseMarkdown('so\n- a\n- b').map((b) => b.t)).toEqual(['p', 'ul']);
	});
});

describe('the author’s line ends, comments joined (defect 86)', () => {
	it('counts an indent from the paragraph’s own', () => {
		const [p] = parseMarkdown('The idea is\n  the following one, and\n  so on.');
		expect(p.t === 'p' && p.kids.map((k) => (k.t === 'text' ? k.s : '')).join('')).toBe(
			'The idea is the following one, and so on.'
		);
	});
});
