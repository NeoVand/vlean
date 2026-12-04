import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	asLeanFile,
	boardAtStart,
	buildProof,
	conditionsOf,
	factShown,
	type Skeleton
} from './index';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (name: string) =>
	asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${name}.json`), 'utf8')));

function decl(file: string, name: string) {
	const data = load(file);
	const d = data.declarations.find((x) => x.name === name)!;
	return { data, d };
}

/** The conditions of a statement's `∀` as drawn, and the instances counted. */
function drawn(sk: Skeleton) {
	if (sk.k !== 'forall') throw new Error('not a ∀');
	const c = conditionsOf(sk);
	return {
		objects: c.sorted.objects.map((b) => b.name),
		instances: c.sorted.instances,
		conditions: c.conditions.map((x) =>
			x.k === 'binder' ? factShown(x.b) : x.s.k === 'leaf' ? x.s.text : `<${x.s.k}>`
		),
		body: c.body.k
	};
}

describe('an instance argument that is a proposition is a condition', () => {
	it('Wilson: `Fact (Nat.Prime p)` is a condition, in Lean’s text, and no instance is counted', () => {
		const { d } = decl('gallery/wilson', 'ZMod.wilsons_lemma');
		expect(drawn(d.skeleton!)).toEqual({
			objects: ['p'],
			instances: 0,
			conditions: ['Fact (Nat.Prime p)'],
			body: 'leaf'
		});
	});

	it('two squares: the instance and the premise are one list, in Lean’s order', () => {
		const { d } = decl('gallery/two-squares', 'Nat.Prime.sq_add_sq');
		expect(drawn(d.skeleton!)).toEqual({
			objects: ['p'],
			instances: 0,
			conditions: ['Fact (Nat.Prime p)', 'p % 4 ≠ 3'],
			body: 'exists'
		});
	});

	it('Fermat: the condition and the premise `a ≠ 0`', () => {
		const { d } = decl('gallery/fermat-little', 'ZMod.pow_card_sub_one_eq_one');
		expect(drawn(d.skeleton!)).toMatchObject({
			objects: ['p', 'a'],
			instances: 0,
			conditions: ['Fact (Nat.Prime p)', 'a ≠ 0']
		});
	});

	it('Vitali: three conditions among its instances, then the five premises; two instances counted', () => {
		const { d } = decl('gallery/vitali', 'Vitali.exists_disjoint_covering_ae');
		const s = drawn(d.skeleton!);
		expect(s.instances).toBe(2);
		expect(s.conditions.slice(0, 3)).toEqual([
			'OpensMeasurableSpace α',
			'SecondCountableTopology α',
			'IsLocallyFiniteMeasure μ'
		]);
		expect(s.conditions).toHaveLength(8);
		// a name Lean does not print (`inst_2`) is never shown
		expect(s.conditions.join(' ')).not.toMatch(/inst/);
	});

	it('on the board: the condition is a granted fact without its made-up name; instances that are data stay counted', () => {
		const w = decl('gallery/wilson', 'ZMod.wilsons_lemma');
		const g = boardAtStart(buildProof(w.data, w.d)).goals[0];
		expect(g.instances).toBe(0);
		expect(g.facts.map((f) => [f.type.text, f.inst ?? false])).toEqual([
			['Fact (Nat.Prime p)', true]
		]);
		const v = decl('gallery/vitali', 'Vitali.exists_disjoint_covering_ae');
		const m = buildProof(v.data, v.d);
		expect(boardAtStart(m).goals[0].instances).toBe(2);
		expect(m.given?.instances).toBe(2);
		expect(m.given?.facts.filter((f) => f.inst).map((f) => f.type.text)).toEqual([
			'OpensMeasurableSpace α',
			'SecondCountableTopology α',
			'IsLocallyFiniteMeasure μ'
		]);
	});
});
