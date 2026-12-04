/**
 * "In this file" beside a declaration that is not a proof: its five lists,
 * read from the file's weave and Lean's instance data.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, inThisFile, type LeanFile } from './index';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (file: string): LeanFile =>
	asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
const view = (data: LeanFile, name: string) => {
	const d = data.declarations.find((x) => x.name === name);
	if (!d) throw new Error(`no ${name}`);
	return inThisFile(data, d);
};
const last = (l: { name: string }[]) => l.map((x) => x.name.split('.').pop());

describe('In this file', () => {
	const kinds = load('Kinds');
	it('sumTo: two facts about it, nothing else', () => {
		const v = view(kinds, 'Kinds.sumTo')!;
		expect(last(v.facts)).toEqual(['sumTo_eq', 'sumTo_two']);
		expect([v.builtFrom, v.definedWith, v.structures, v.alsoUsedIn]).toEqual([[], [], [], []]);
		expect(v.unused).toBe(false);
	});

	it('halve: nothing later mentions it', () => {
		expect(view(kinds, 'Kinds.halve')!.unused).toBe(true);
	});

	it('Point and PosPoint: one defined with the other, the other built from it', () => {
		expect(last(view(kinds, 'Kinds.Point')!.definedWith)).toEqual(['PosPoint']);
		expect(last(view(kinds, 'Kinds.PosPoint')!.builtFrom)).toEqual(['Point']);
	});

	it('Size: given to the types of its instances, named by Lean’s `/1` span, unwrapped', () => {
		const v = view(kinds, 'Kinds.Size')!;
		expect(v.isClass).toBe(true);
		expect(v.structures.map((s) => s.label.text)).toEqual(['ℕ', 'List α']);
		// an instance given the structure is not also listed as using it
		expect(v.alsoUsedIn).toEqual([]);
	});

	it('Colour: what Lean derives for it, marked derived', () => {
		const v = view(kinds, 'Kinds.Colour')!;
		expect(v.structures.map((s) => [s.label.text, s.derived])).toEqual([
			['DecidableEq', true],
			['Repr', true]
		]);
	});

	it('isOdd: mentioned only in a proof, so also used in, not a fact about it', () => {
		const v = view(kinds, 'Kinds.isOdd')!;
		expect(v.facts).toEqual([]);
		expect(last(v.alsoUsedIn)).toEqual(['isEven_two_mul']);
	});

	it('Sensitivity.V: a fact names it in its printed statement; one that does not is also used in', () => {
		const s = load('gallery/sensitivity');
		const v = view(s, 'Sensitivity.V')!;
		const facts = last(v.facts);
		for (const n of ['V_zero', 'V_succ', 'ext']) expect(facts).toContain(n);
		for (const n of ['e_zero_apply', 'duality']) {
			expect(facts).not.toContain(n);
			expect(last(v.alsoUsedIn)).toContain(n);
		}
		// an instance in a list is shown by what it gives
		const e = view(s, 'Sensitivity.e')!;
		expect(e.builtFrom.find((x) => x.name === 'Sensitivity.V.instAddCommGroup')?.gives).toBe(
			'AddCommGroup (V n)'
		);
	});

	it('a part of a type has no column of its own', () => {
		expect(view(kinds, 'Kinds.Tree.node')).toBeNull();
	});

	it('Tree: a notation for one of its forms counts as a later mention, by its text', () => {
		const v = view(kinds, 'Kinds.Tree')!;
		const n = v.alsoUsedIn.find((x) => x.sign === 'notation');
		expect(n).toEqual({
			name: 'Kinds.«term‖_‖ₜ»',
			sign: 'notation',
			gives: 'notation "‖" t "‖ₜ" => Tree.node Tree.leaf t Tree.leaf'
		});
		expect(v.unused).toBe(false);
	});

	it('Le3: its own notation `≼` is said under its name, not in the column', () => {
		const v = view(kinds, 'Kinds.Le3')!;
		expect(v.alsoUsedIn.map((x) => x.name)).not.toContain('Kinds.«term_≼_»');
		expect(v.alsoUsedIn).toEqual([]);
		expect(last(v.facts).length).toBeGreaterThan(0);
	});

	it('the book’s reverse: its facts are reverse_append and reverse_reverse', () => {
		const mil = load('books/mil/discrete-inductive-types.solutions');
		const v = view(mil, 'MyListSpace3.reverse')!;
		expect(last(v.facts)).toEqual(['reverse_append', 'reverse_reverse']);
		expect(v.facts[0].statement).toMatch(/reverse \(as \+\+ bs\)/);
	});
});
