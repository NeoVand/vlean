import { describe, expect, it } from 'vitest';
import { hangOf, rootHang } from './hang.svelte';

describe('hang (rule 8: one step per level, at most three)', () => {
	it('steps a relation and what is inside its right side', () => {
		// a block formula `lhs = m * (…)`: `= …` one step in, `* …` inside it two
		const root = rootHang(false);
		const lhs = hangOf(root, true);
		const rhs = hangOf(root, false);
		expect(lhs.at.left[1]).toBe(0);
		expect(rhs.at.left[1]).toBe(1);
		const times = hangOf(rhs.at, false);
		expect(times.at.left[1]).toBe(2);
	});
	it('gives a unit that opens its parent the parent’s step and one more', () => {
		// `(a + b + c) = d`, the sum broken: `+ c` two steps in, `= d` one
		const root = rootHang(false);
		const lhs = hangOf(root, true);
		expect(lhs.hang[1]).toBe(2);
		expect(lhs.at.cont[1]).toBe(2);
	});
	it('never goes past three steps', () => {
		let h = rootHang(false);
		for (let i = 0; i < 6; i++) h = hangOf(h, false).at;
		expect(h.cont[1]).toBe(3);
		expect(hangOf(h, false).hang[1]).toBe(0);
	});
	it('hangs a named statement from where it starts', () => {
		// `h : …` beside its name: the statement's own `= …` one step in from its start
		const body = hangOf(rootHang(true), false);
		expect(body.hang).toEqual([1, 1]);
	});
	it('keeps a chain of one sign at one level', () => {
		// ((a + b) + c) + d broken: every `+ …` at the same step
		const root = rootHang(false);
		const outer = hangOf(root, true, Infinity, '+');
		const inner = hangOf(outer.at, true, Infinity, '+');
		expect(inner.at.cont).toEqual(outer.at.cont);
		const other = hangOf(outer.at, true, Infinity, '*');
		expect(other.at.cont[1]).toBe(outer.at.cont[1] + 1);
	});
	it('keeps a chain nested to the right at one level (defect 64)', () => {
		// A ∧ (B ∧ C), printed `A ∧ B ∧ C`: `∧ B ∧ C` is led by the outer sign and continues
		// where the outer chain does, so `∧ C` lines up with `∧ B`
		const root = rootHang(false);
		const outer = hangOf(root, false, Infinity, '∧');
		const inner = hangOf(outer.at, false, Infinity, '∧', Infinity, true);
		expect(inner.hang).toEqual([0, 0]);
		expect(inner.at.cont).toEqual(outer.at.cont);
		// bracketed, or led by another sign, it is a level of its own
		expect(hangOf(outer.at, false, Infinity, '∧').hang[1]).toBe(1);
		expect(hangOf(outer.at, false, Infinity, '∨', Infinity, true).hang[1]).toBe(1);
	});
	it('gives a formula no step when its first part fills it', () => {
		// `0 ≤ log 4 / 3`: the unit after `0 ` is nearly all of it; a step would squeeze it onto two lines
		expect(rootHang(false, 0.75).base).toEqual([0, 0]);
		expect(rootHang(false, 2.4).base).toEqual([0, 1]);
	});
});
