import { describe, expect, it } from 'vitest';
import { bracketTerms, breakTree, type BItem } from './breaks';
import { pieceTree } from './pieces';
import { hangOf, rootHang, MAX_STEPS, type Hang } from '../ui/hang.svelte';
import type { Term } from './schema';

/** The units as text: `[…]` around each unit. */
function show(items: BItem[]): string {
	return items
		.map((it) =>
			it.k === 'text'
				? it.t.text
				: it.k === 'unit'
					? `[${show(it.items)}]`
					: it.k === 'glue'
						? show(it.items)
						: show(it.kids)
		)
		.join('')
		.replaceAll('\u00a0', ' ');
}
const cp = (s: string) => Array.from(s).length;
/** Terms for the given sub-texts (first occurrence after `from`). */
function at(text: string, parts: [string, number?][]): Term[] {
	return parts.map(([p, from = 0]) => {
		const i = cp(text.slice(0, text.indexOf(p, from)));
		return { s: i, e: i + cp(p), k: 'sub' };
	});
}

describe('how a formula breaks', () => {
	it('a relation: the sign leads its right side', () => {
		const t = 'a + b = c * d';
		expect(
			show(breakTree(pieceTree(t, at(t, [['a + b'], ['c * d'], ['a'], ['b'], ['c'], ['d']]))))
			// a one-word piece is no unit of its own: it cannot break (was '[[a] [+ b]] [= [c] [* d]]')
		).toBe('[a [+ b]] [= c [* d]]');
	});
	it('a binder keeps its head, the body apart', () => {
		const t = '∑ i ∈ range n, f i';
		const s = show(breakTree(pieceTree(t, at(t, [['range n'], ['f i'], ['i', 2], ['n', 9]]))));
		// `n` alone is no unit (was '[∑ i ∈ range [n],] [f i]')
		expect(s).toBe('[∑ i ∈ range n,] [f i]');
	});
	it('closing text stays with what is before it', () => {
		const t = 'fun x => g x';
		expect(show(breakTree(pieceTree(t, at(t, [['g x']]))))).toBe('[fun x =>] [g x]');
	});
	it('brackets give the fallback ranges', () => {
		const t = '(a + b) * (c - d)';
		expect(bracketTerms(t).map((r) => [r.s, r.e])).toEqual([
			[0, 7],
			[10, 17]
		]);
		expect(show(breakTree(pieceTree(t, bracketTerms(t))))).toBe('[(a [+ b)]] [* (c [- d)]]');
	});
});

describe('how a formula breaks, without ranges', () => {
	it('a power keeps its base; a name keeps its colon', () => {
		const t = 'h : a + b ^ 2 = c';
		expect(show(breakTree(pieceTree(t, bracketTerms(t))))).toBe('[h :] [[a [+ b ^ 2]] [= c]]');
	});
	it('the loosest sign cuts first; a binder later in the line keeps its head', () => {
		const t = '∑ x ∈ s, f x = ∑ x ∈ s, g x + h';
		expect(show(breakTree(pieceTree(t, bracketTerms(t))))).toBe(
			'[[∑ x ∈ s,] f x] [[[= ∑ x ∈ s,] g x] [+ h]]'
		);
	});
});

describe('how a formula breaks: rules 9 and 10', () => {
	/** As `show`, with a head unit marked `h[…]`. */
	function marks(items: BItem[]): string {
		return items
			.map((it) =>
				it.k === 'text'
					? it.t.text
					: it.k === 'unit'
						? `${it.head ? 'h' : ''}[${marks(it.items)}]`
						: marks(it.k === 'glue' ? it.items : it.kids)
			)
			.join('')
			.replaceAll(' ', ' ');
	}
	it('a name and its colon are the head its statement hangs from', () => {
		const t = 'hm : 0 < m';
		expect(marks(breakTree(pieceTree(t, at(t, [['hm'], ['0 < m']]))))).toBe('h[hm :] [0 [< m]]');
	});
	it('a closing bracket ends the last line of what it closes: it is drawn in the last unit', () => {
		const t = '¬(a < p ∧ b < q)';
		expect(
			marks(
				breakTree(
					pieceTree(t, at(t, [['(a < p ∧ b < q)'], ['a < p ∧ b < q'], ['a < p'], ['b < q']]))
				)
			)
		).toBe('¬([a [< p]] [∧ b [< q)]]');
	});
	it('a bracket closing after a sign’s right side goes into the side’s innermost last unit', () => {
		const t = '¬(a < p ∧ ∃ b, b < q)';
		// the sign `∧` is drawn in the binder's head unit, held to its first word (was '[¬(a [< p]] [∧ [∃ b,] [b [< q)]]]')
		expect(marks(breakTree(pieceTree(t, at(t, [['a < p'], ['∃ b, b < q'], ['b < q']]))))).toBe(
			'[¬(a [< p]] [[∧ ∃ b,] [b [< q)]]]'
		);
	});
	it('Lean’s own line break is a space: no empty line after a binder’s head', () => {
		const t = '∃ a b,\n  a = b';
		const s = marks(breakTree(pieceTree(t, at(t, [['a = b']]))));
		expect(s).not.toContain('\n');
		expect(s).toBe('[∃ a b,] [a [= b]]');
	});
});

describe('how a formula breaks: rule 8, the indent of its further lines', () => {
	/** Each unit as `n[…]`: n the step (from the formula's edge, as a block) its further lines start at. */
	function steps(items: BItem[], at: Hang, start: boolean): string {
		return items
			.map((it, i) => {
				if (it.k === 'text') return it.t.text;
				if (it.k !== 'unit')
					return steps(it.k === 'glue' ? it.items : it.kids, at, start && i === 0);
				const h = hangOf(at, start && i === 0);
				return `${h.at.cont[1]}[${steps(it.items, h.at, true)}]`;
			})
			.join('')
			.replaceAll('\u00a0', ' ');
	}
	const t = 'a = b + c * (d - e ^ f)';
	const tree = breakTree(
		pieceTree(
			t,
			at(t, [
				['b + c * (d - e ^ f)'],
				['c * (d - e ^ f)'],
				['(d - e ^ f)'],
				['d - e ^ f'],
				['e ^ f']
			])
		)
	);
	it('one step per level of the term tree, from the formula’s own step', () => {
		// `= …` starts a line one step in (the formula's own further lines) and continues at two;
		// `+ …` inside it continues at three, and so does all that is deeper (the cap)
		expect(steps(tree, rootHang(false), true)).toBe('a 2[= b 3[+ c 3[* (d 3[- e ^ f)]]]]');
	});
	it('never more than three steps, however deep', () => {
		const deepest = Math.max(
			...[...steps(tree, rootHang(false), true).matchAll(/(\d)\[/gu)].map((m) => +m[1])
		);
		expect(deepest).toBe(MAX_STEPS);
	});
});

describe('how a formula breaks: a sign is held to its first word', () => {
	it('a sign whose right side opens with a unit is drawn inside that unit', () => {
		const t = 'x ↔ y + z = w';
		const s = show(
			breakTree(pieceTree(t, at(t, [['y + z = w'], ['y + z'], ['x'], ['y'], ['z'], ['w', 10]])))
		);
		// `↔` at the start of `y + z`'s unit: a break after it is impossible in every engine
		expect(s).toBe('x [[↔ y [+ z]] [= w]]');
	});
});
