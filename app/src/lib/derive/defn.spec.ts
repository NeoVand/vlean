/**
 * Lean that is not a proof (design/not-a-proof.md): what each kind's page
 * draws, read from the data of `spike/Bench/Kinds.lean` and the shelf.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	asLeanFile,
	casesOf,
	derivedOf,
	equationIndex,
	formsOf,
	givenLineOf,
	givenOf,
	instanceOf,
	nameDrawn,
	notationsFor,
	placeShown,
	recordOf,
	recursionOf,
	signOf,
	toBuildOf,
	typeIndicesOf,
	typeParamsOf,
	writtenOf,
	type LeanFile
} from './index';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (file: string): LeanFile =>
	asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));

const kinds = load('Kinds');
const decl = (data: LeanFile, name: string) => {
	const d = data.declarations.find((x) => x.name === name);
	if (!d) throw new Error(`no ${name}`);
	return d;
};
const k = (name: string) => decl(kinds, `Kinds.${name}`);
const rows = (data: LeanFile, name: string) =>
	casesOf(data, decl(data, name))?.rows.map((r) => [
		r.cells.map((c) => c.text).join(' | '),
		r.result.text
	]);

describe('the sign of each kind, by the data', () => {
	it('Kinds: one of each', () => {
		const sign = (n: string) => signOf(kinds, k(n));
		expect(sign('sumTo')).toBe('cases');
		expect(sign('halve')).toBe('expression');
		expect(sign('double')).toBe('expression');
		expect(sign('Pair')).toBe('expression');
		expect(sign('Tree')).toBe('type');
		expect(sign('Le3')).toBe('type');
		expect(sign('Point')).toBe('record');
		expect(sign('Size')).toBe('class');
		expect(sign('instSizeNat')).toBe('instance');
		expect(sign('Tree.node')).toBe('part');
		expect(sign('«term_≼_»')).toBe('notation');
		expect(sign('sumTo_eq')).toBe('theorem');
		expect(signOf(kinds, decl(kinds, 'example@88'))).toBe('example');
	});
});

describe('a definition by cases', () => {
	it('sumTo: two rows as written, the call on `n`, part of `n + 1`, structural', () => {
		expect(rows(kinds, 'Kinds.sumTo')).toEqual([
			['0', '0'],
			['n + 1', 'sumTo n + (n + 1)']
		]);
		const t = casesOf(kinds, k('sumTo'))!;
		const call = t.rows[1].calls[0];
		expect(t.rows[1].result.text.slice(call.s, call.e)).toBe('sumTo n');
		expect(call.partOf).toBe('n + 1');
		expect(call.self).toBe(true);
		expect(t.rows[1].fresh.map((v) => v.name)).toEqual(['n']);
		expect(recursionOf(kinds, k('sumTo'))?.kind).toBe('structural');
		expect(toBuildOf(k('sumTo'), givenOf(kinds, k('sumTo')).length)?.f.text).toBe('ℕ → ℕ');
	});

	it('isEven and isOdd: defined together, each calling the other', () => {
		const r = recursionOf(kinds, k('isEven'))!;
		expect(r.together).toEqual(['Kinds.isOdd']);
		const call = casesOf(kinds, k('isEven'))!.rows[1].calls[0];
		expect(call.self).toBe(false);
	});

	it('sumSquares.go: found through its match, two columns', () => {
		expect(rows(kinds, 'Kinds.sumSquares.go')).toEqual([
			['0 | acc', 'acc'],
			['k + 1 | acc', 'go k (acc + (k + 1) ^ 2)']
		]);
	});

	it('MyListSpace3.reverse: the two-line table, one given thing (α)', () => {
		const mil = load('books/mil/discrete-inductive-types.solutions');
		const d = decl(mil, 'MyListSpace3.reverse');
		expect(rows(mil, 'MyListSpace3.reverse')).toEqual([
			['[]', '[]'],
			['a :: as', 'reverse as ++ [a]']
		]);
		const given = givenOf(mil, d);
		expect(given.map((g) => g.name)).toEqual(['α']);
		expect(toBuildOf(d, given.length)?.f.text).toBe('List α → List α');
		expect(equationIndex('MyListSpace3.reverse', 'MyListSpace3.reverse.eq_2')).toBe(1);
		// the form of each pattern, by the constructor Lean's printed pattern names
		const t = casesOf(mil, d)!;
		expect(t.rows[0].ctors[0]).toEqual({ ctor: 'List.nil', places: [], type: null });
		expect(t.rows[1].ctors[0]).toEqual({
			ctor: 'List.cons',
			places: [
				{ name: 'head', value: 'a' },
				{ name: 'tail', value: 'as' }
			],
			type: null
		});
	});

	it('BinTree.flip: `empty` and `node l r` are forms of this file’s BinTree', () => {
		const mil = load('books/mil/discrete-inductive-types.solutions');
		const t = casesOf(mil, decl(mil, 'BinTree.flip'))!;
		expect(t.rows[0].ctors[0]).toMatchObject({ ctor: 'BinTree.empty', type: 'BinTree' });
		// round 9b: the pattern's head is in its terms; the places' names are Lean's, so not named
		expect(t.rows[1].ctors[0]).toEqual({
			ctor: 'BinTree.node',
			places: [
				{ name: null, value: 'l' },
				{ name: null, value: 'r' }
			],
			type: 'BinTree'
		});
	});

	it('PropForm.eval: each pattern the form of PropForm it is, its places by the author’s names', () => {
		const mil = load('books/mil/discrete-inductive-types.solutions');
		const t = casesOf(mil, decl(mil, 'PropForm.eval'))!;
		expect(t.rows.map((r) => r.ctors[0]?.ctor)).toEqual([
			'PropForm.var',
			'PropForm.fls',
			'PropForm.conj',
			'PropForm.disj',
			'PropForm.impl'
		]);
		expect(t.rows[2].ctors[0]).toEqual({
			ctor: 'PropForm.conj',
			places: [
				{ name: 'A', value: 'A' },
				{ name: 'B', value: 'B' }
			],
			type: 'PropForm'
		});
		// the second column, the valuation `v`, is a name, not a form
		expect(t.rows.every((r) => r.ctors[1] === null)).toBe(true);
		// each pattern brings what is bound in its own tree: `A`, `B` in the first, `v` in the second
		expect(t.rows[2].cellFresh.map((c) => c.map((v) => v.name))).toEqual([['A', 'B'], ['v']]);
		expect(t.rows[0].cellFresh.map((c) => c.map((v) => v.name))).toEqual([['n'], ['v']]);
		// a place whose name is its value is said once
		expect(t.rows[2].ctors[0]!.places.map(placeShown)).toEqual([
			{ name: null, value: 'A' },
			{ name: null, value: 'B' }
		]);
	});

	it('sumTo: `n + 1` is the form Nat.succ with its place n; the literal `0` has no card', () => {
		const t = casesOf(kinds, k('sumTo'))!;
		expect(t.rows[0].ctors[0]).toBeNull();
		expect(t.rows[1].ctors[0]).toEqual({
			ctor: 'Nat.succ',
			places: [{ name: 'n', value: 'n' }],
			type: null
		});
		expect(placeShown(t.rows[1].ctors[0]!.places[0])).toEqual({ name: null, value: 'n' });
		expect(t.rows[1].cellFresh.map((c) => c.map((v) => v.name))).toEqual([['n']]);
	});

	it('a place says its name and its value when they differ, its value alone when the name is Lean’s', () => {
		const mil = load('books/mil/discrete-inductive-types.solutions');
		const cons = casesOf(mil, decl(mil, 'MyListSpace3.reverse'))!.rows[1].ctors[0]!;
		expect(cons.places.map(placeShown)).toEqual([
			{ name: 'head', value: 'a' },
			{ name: 'tail', value: 'as' }
		]);
		const node = casesOf(mil, decl(mil, 'BinTree.flip'))!.rows[1].ctors[0]!;
		expect(node.places.map(placeShown)).toEqual([
			{ name: null, value: 'l' },
			{ name: null, value: 'r' }
		]);
	});
});

describe('a definition by one expression', () => {
	it('halve: as written, its call marked; well-founded on `termination_by n`', () => {
		const w = writtenOf(kinds, k('halve'));
		expect(w.pieces.filter((p) => p.call).map((p) => p.text)).toEqual(['halve (n - 2)']);
		expect(w.pieces.map((p) => p.text).join('')).toMatch(/^def halve/);
		const r = recursionOf(kinds, k('halve'))!;
		expect(r.kind).toBe('wellFounded');
		expect(r.measure).toBe('termination_by n');
		expect(r.decreasing).not.toBeNull();
		expect(toBuildOf(k('halve'), givenOf(kinds, k('halve')).length)?.f.text).toBe('ℕ');
	});
});

describe('a type and its forms', () => {
	it('Tree: given α, two forms, the dot on each Tree inside a Tree', () => {
		expect(typeParamsOf(kinds, k('Tree')).map((g) => g.name)).toEqual(['α']);
		expect(typeIndicesOf(kinds, k('Tree'))).toEqual([]);
		const f = formsOf(kinds, k('Tree'))!;
		expect(f.forms.map((x) => x.short)).toEqual(['leaf', 'node']);
		expect(f.forms[1].slots.map((s) => [s.name, s.recursive])).toEqual([
			['left', true],
			['value', false],
			['right', true]
		]);
	});

	it('Le3: a proposition, each form shown as what it states; its parameter has no name', () => {
		const f = formsOf(kinds, k('Le3'))!;
		expect(f.prop).toBe(true);
		expect(f.forms.every((x) => x.statement)).toBe(true);
		// the notation is declared after the type: not in force at its forms (round 9a)
		expect(f.forms.map((x) => x.statement?.text)).toEqual([
			'∀ (n : ℕ), Le3 n n',
			'∀ {n m : ℕ}, Le3 n m → Le3 n (m + 1)'
		]);
		// Lean promotes the first index to a parameter (its name is Lean's): given none, takes two
		expect(typeParamsOf(kinds, k('Le3'))).toEqual([]);
		expect(typeIndicesOf(kinds, k('Le3')).map((t) => t.text)).toEqual(['ℕ', 'ℕ']);
	});

	it('whether a type is of propositions is Lean’s word, not the last word of its type', () => {
		expect(formsOf(kinds, k('Le3'))!.prop).toBe(true);
		expect(formsOf(kinds, k('Tree'))!.prop).toBe(false);
		const mil = load('books/mil/discrete-inductive-types.solutions');
		expect(formsOf(mil, decl(mil, 'BinTree'))!.prop).toBe(false);
		expect(formsOf(mil, decl(mil, 'PropForm'))!.prop).toBe(false);
	});

	it('written: only where Lean prints a form otherwise than its plain application', () => {
		expect(formsOf(kinds, k('Tree'))!.forms.map((f) => f.written)).toEqual([null, null]);
		expect(formsOf(kinds, k('Le3'))!.forms.map((f) => f.written)).toEqual([null, null]);
		const mil = load('books/mil/discrete-inductive-types.solutions');
		expect(formsOf(mil, decl(mil, 'PropForm'))!.forms.every((f) => !f.written)).toBe(true);
	});

	it('Le3: also written with ≼, from line 35 on, by the notation’s constants', () => {
		expect(notationsFor(kinds, k('Le3'))).toEqual([
			{
				name: 'Kinds.«term_≼_»',
				symbols: ['≼'],
				line: 35,
				text: 'infix:50 " ≼ " => Le3'
			}
		]);
		// a notation whose head is a form, not the type: the type's page does not claim it
		expect(notationsFor(kinds, k('Tree'))).toEqual([]);
		expect(notationsFor(kinds, k('Point'))).toEqual([]);
	});

	it('Colour: forms without arguments, and what Lean derives', () => {
		expect(formsOf(kinds, k('Colour'))!.forms.every((x) => !x.slots.length)).toBe(true);
		expect(derivedOf(kinds, k('Colour')).map((x) => x.for.text)).toEqual([
			'DecidableEq Colour',
			'Repr Colour'
		]);
	});

	it('BinTree and Verts', () => {
		const mil = load('books/mil/discrete-inductive-types.solutions');
		const b = formsOf(mil, decl(mil, 'BinTree'))!;
		expect(b.forms.map((x) => x.short)).toEqual(['empty', 'node']);
		// the node's arguments have no names Lean gives: the slots are types alone
		expect(b.forms[1].slots.map((s) => [s.name, s.recursive])).toEqual([
			[null, true],
			[null, true]
		]);
		const kb = load('gallery/konigsberg');
		expect(formsOf(kb, decl(kb, 'Konigsberg.Verts'))!.forms).toHaveLength(11);
	});
});

describe('a record', () => {
	it('PosPoint: inherited data paler after its own, a law, a default, a parent', () => {
		const r = recordOf(k('PosPoint'))!;
		expect(r.data.map((f) => [f.name, f.from, f.default?.text ?? null])).toEqual([
			['x', 'Kinds.Point', null],
			['y', 'Kinds.Point', '0']
		]);
		expect(r.laws.map((f) => f.name)).toEqual(['pos']);
		expect(r.parents).toEqual(['Kinds.Point']);
	});

	it('Point: how one is written, `{ x := x, y := y }`, since Lean’s print is not `Point.mk x y`', () => {
		expect(recordOf(k('Point'))!.written?.text).toBe('{ x := x, y := y }');
	});
});

describe('giving a type a structure', () => {
	it('instSizeNat and listSize: the type, the structure, the field filled', () => {
		const a = instanceOf(kinds, k('instSizeNat'))!;
		expect([a.target?.text, a.structure?.text, a.given]).toEqual(['ℕ', 'Size', 'fields']);
		expect(a.fields.map((f) => f.value.text)).toEqual(['fun n => n']);
		const b = instanceOf(kinds, k('listSize'))!;
		expect([b.target?.text, b.given]).toEqual(['(List α)', 'term']);
	});

	it('Sensitivity: a law filled by a proof, its statement as the structure asks it', () => {
		const s = load('gallery/sensitivity');
		const u = instanceOf(s, decl(s, 'Sensitivity.Q.instUniqueOfNatNat'))!;
		const law = u.fields.find((f) => f.name === 'uniq')!;
		expect(law.proof).toBe(true);
		expect(law.statement).toBe('∀ (a : α), a = default');
	});
});

describe('the given line', () => {
	it('listSize: α, then its instance argument as Lean prints it', () => {
		expect(
			givenLineOf(kinds, k('listSize')).map((g) => (g.inst ? `[${g.type.text}]` : g.name))
		).toEqual(['α', '[Size α]']);
		// whose name: Lean's (`inst`, inaccessible), so not shown
		expect(givenLineOf(kinds, k('listSize'))[1].name).toBe('');
	});

	it('an instance argument the author named shows its name; one Lean named does not', () => {
		const b = { binder: 'instImplicit', name: 'h', type: 'Size α', prop: false } as const;
		expect(nameDrawn({ ...b, inaccessible: false })).toBe(true);
		expect(nameDrawn({ ...b, name: 'inst', inaccessible: true })).toBe(false);
		// a name of an explicit binder that is Lean's is not shown either
		expect(nameDrawn({ ...b, binder: 'default', inaccessible: true })).toBe(false);
	});
});

describe('a declaration without info', () => {
	it('Sensitivity.Q.ext: a theorem, drawn as one', () => {
		const s = load('gallery/sensitivity');
		const d = decl(s, 'Sensitivity.Q.ext');
		expect(d.info).toBeUndefined();
		expect(signOf(s, d)).toBe('theorem');
	});
});
