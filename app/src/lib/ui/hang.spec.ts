import { describe, expect, it } from 'vitest';
import { hangOf, rootHang } from './hang';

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
});
