import { describe, expect, it } from 'vitest';
import { opensWithUnit, stretches } from './stretches';

const m = (s: string) => `<math><mi>${s}</mi></math>`;

describe('a typeset formula in stretches', () => {
	it('puts each stretch between two marks in a no-wrap span, the marks between them', () => {
		expect(stretches(`${m('a')}<wbr>${m('+b')}`)).toBe(
			`<span class="nw">${m('a')}</span><wbr><span class="nw">${m('+b')}</span>`
		);
	});

	it('keeps pieces with no mark between them in one stretch, across the boxes they stand in', () => {
		// `+` glued to `(m`, which opens a piece that breaks inside
		const html = `<span class="gl">${m('+')}<span class="pc" data-p="3"><span class="gl">${m('(m')}</span><wbr>${m('+m)')}</span></span>`;
		expect(stretches(html)).toBe(
			`<span class="nw"><span class="gl">${m('+')}<span class="pc" data-p="3"><span class="gl">${m('(m')}</span></span></span></span>` +
				`<wbr>` +
				`<span class="nw"><span class="gl"><span class="pc" data-p="3">${m('+m)')}</span></span></span>`
		);
	});

	it('lays a unit out as one thing in its stretch, and in stretches inside', () => {
		const html = `${m('k')}<wbr><span class="u" style="--h0:0"><span class="gl">${m('+k')}</span><wbr>${m(')')}</span>`;
		expect(stretches(html)).toBe(
			`<span class="nw">${m('k')}</span><wbr><span class="nw"><span class="blk u" style="--h0:0"><span class="nw"><span class="gl">${m('+k')}</span></span><wbr><span class="nw">${m(')')}</span></span></span>`
		);
	});

	it('drops a mark at the start or the end of a block, and two marks together are one', () => {
		const html = `<wbr>${m('a')}<wbr><wbr>${m('b')}<span class="u">${m('c')}<wbr></span><wbr>`;
		expect(stretches(html)).toBe(
			`<span class="nw">${m('a')}</span><wbr><span class="nw"><span class="blk u"><span class="nw">${m('b')}${m('c')}</span></span></span>`
		);
	});

	it('cuts a name that flows on in a glue at its marks, and keeps a name that is a box of its own whole', () => {
		const inGlue = `<span class="gl">${m('f')}<span class="nm">${m('Nat')}<wbr>${m('.succ')}</span></span>`;
		expect(stretches(inGlue)).toBe(
			`<span class="nw"><span class="gl">${m('f')}<span class="nm">${m('Nat')}</span></span></span><wbr><span class="nw"><span class="gl"><span class="nm">${m('.succ')}</span></span></span>`
		);
		const own = `<span class="nm">${m('Nat')}<wbr>${m('.succ')}</span>`;
		expect(stretches(own)).toBe(
			`<span class="nw"><span class="blk nm"><span class="nw">${m('Nat')}</span><wbr><span class="nw">${m('.succ')}</span></span></span>`
		);
	});

	it('leaves the markup of a run alone, and a formula with no mark is one stretch', () => {
		const run = '<math><mrow data-p="2" class="pc"><mi>x</mi><mo>&lt;</mo></mrow></math>';
		expect(stretches(run)).toBe(`<span class="nw">${run}</span>`);
	});

	it('in a row of boxes (`h :` and its statement), lays out each box inside and the row not', () => {
		const html = `<span class="u hd">${m('h :')}</span><span class="u">${m('a')}<wbr>${m('+b')}</span>`;
		expect(stretches(html, true)).toBe(
			`<span class="blk u hd"><span class="nw">${m('h :')}</span></span><span class="blk u"><span class="nw">${m('a')}</span><wbr><span class="nw">${m('+b')}</span></span>`
		);
	});

	it('ends the last stretch with the stop, so that no line begins with it', () => {
		expect(stretches(`${m('a')}<wbr>${m('b')}<wbr>`, false, ').')).toBe(
			`<span class="nw">${m('a')}</span><wbr><span class="nw">${m('b')}<span class="stop">).</span></span>`
		);
		expect(stretches(`<span class="u">${m('a')}<wbr>${m('b')}</span>`, true, '<.')).toBe(
			`<span class="blk u"><span class="nw">${m('a')}</span><wbr><span class="nw">${m('b')}<span class="stop">&lt;.</span></span></span>`
		);
	});

	it('puts the stop inside a unit that ends the formula, at the end of its last stretch', () => {
		expect(
			stretches(`${m('a')}<wbr><span class="u">${m('b')}<wbr>${m('c')}</span>`, false, '.')
		).toBe(
			`<span class="nw">${m('a')}</span><wbr><span class="nw"><span class="blk u"><span class="nw">${m('b')}</span><wbr><span class="nw">${m('c')}<span class="stop">.</span></span></span></span>`
		);
	});

	it('puts a sign glued before a unit, and a bracket after it, inside it, so that they wrap with it', () => {
		const html = `<span class="gl">${m('⇑')}<span class="u">${m('(f')}<wbr>${m('+g')}</span>${m(')')}</span>`;
		expect(stretches(html)).toBe(
			`<span class="nw"><span class="gl"><span class="blk u"><span class="nw"><span class="gl">${m('⇑')}</span>${m('(f')}</span><wbr><span class="nw">${m('+g')}<span class="gl">${m(')')}</span></span></span></span></span>`
		);
	});

	it('makes a unit that what went inside it puts first in its parent one that opens the parent', () => {
		// `↑(` glued before the unit `#s` inside a unit whose further lines hang by 2 steps:
		// it now starts the parent's first line, and takes that line's room, as an opener does
		const inner = `<span class="u" style="--h0:0;--h1:0">${m('#s')}<wbr>${m('∩t')}</span>`;
		const html = `<span class="u" style="--h0:2;--h1:1"><span class="gl">${m('↑(')}${inner}</span><wbr>${m('+c')}</span>`;
		expect(stretches(html)).toBe(
			`<span class="nw"><span class="ld blk u" style="--h0:2;--h1:1"><span class="nw"><span class="gl">` +
				`<span class="op blk u" style="--h0:0;--h1:0;--p0:2;--p1:1"><span class="nw"><span class="gl">${m('↑(')}</span>${m('#s')}</span><wbr><span class="nw">${m('∩t')}</span></span>` +
				`</span></span><wbr><span class="nw">${m('+c')}</span></span></span>`
		);
		// with no hang to give back, nothing changes
		expect(stretches(html.replace('--h0:2;--h1:1', '--h0:0;--h1:0'))).not.toContain('op ');
	});

	it('indents a unit’s first line back when what was to open it is drawn whole, not a box', () => {
		// `− log 4 / 3`: led by the fraction's unit in the plain formula; typeset, the fraction is
		// one run, and nothing takes back the unit's indent, which would stand as a gap
		const html = `<span class="u ld" style="--h0:1;--h1:1">${m('−')}${m('log4/3')}<wbr>${m('·x')}</span>`;
		expect(stretches(html)).not.toContain('ld');
		// led by a unit that opens it, it stays as it was
		const led = `<span class="u ld" style="--h0:1;--h1:1"><span class="u op" style="--h0:0;--h1:0;--p0:1;--p1:1">${m('a')}</span><wbr>${m('+b')}</span>`;
		expect(stretches(led)).toContain('class="blk u ld"');
		expect(opensWithUnit(stretches(led))).toBe(false);
		expect(opensWithUnit(stretches(`<span class="u op">${m('a')}</span><wbr>${m('+b')}`))).toBe(
			true
		);
	});
});
