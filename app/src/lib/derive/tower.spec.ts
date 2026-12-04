import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LeanFile, Tower } from './schema';
import {
	OTHER,
	OTHER_COLOUR,
	THIS_FILE,
	areaTotals,
	fitTower,
	legendOf,
	namedAreas,
	readLayer,
	rectsOf,
	shapeOf,
	skylineLayout,
	towerPair,
	type TowerPair
} from './tower';

const DATA = resolve(import.meta.dirname, '../../../static/data');

/** A hand-made tower with the statement's part counted in the full tower. */
const FIXTURE: { all: Tower; statement: Tower } = {
	all: {
		total: 12,
		theorems: 4,
		definitions: 4,
		other: 4,
		layers: 4,
		axioms: ['propext'],
		areas: [
			['Lean core', 7],
			['Mathlib.Algebra', 3],
			['Mathlib.Dynamics', 1],
			['this file', 1]
		],
		profile: {
			areas: ['Lean core', 'Mathlib.Algebra', 'Mathlib.Dynamics', 'this file'],
			rows: [
				[4, 1, 0, 0],
				[2, 2, 1, 0],
				[1, 0, 0, 0],
				[0, 0, 0, 1]
			]
		}
	},
	statement: {
		total: 4,
		theorems: 0,
		definitions: 2,
		other: 2,
		layers: 3,
		axioms: [],
		inAll: {
			rows: [
				[2, 0, 0, 0],
				[0, 1, 0, 0],
				[0, 0, 0, 0],
				[0, 0, 0, 1]
			]
		}
	}
};

function gallery(slug: string, decl: string): TowerPair {
	const d = JSON.parse(readFileSync(resolve(DATA, `gallery/${slug}.json`), 'utf8')) as LeanFile;
	return towerPair(d.declarations.find((y) => y.name === decl)?.tower)!;
}

describe('tower', () => {
	it('keeps the statement part only when it nests in the full tower', () => {
		const p = towerPair(FIXTURE)!;
		expect(p.statement.inAll?.rows[1]).toEqual([0, 1, 0, 0]);
		const bad = structuredClone(FIXTURE);
		bad.statement.inAll!.rows[0][0] = 9;
		expect(towerPair(bad)!.statement.inAll).toBeUndefined();
		expect(towerPair(undefined)).toBeNull();
	});

	it('names the largest coloured areas and the file, the rest as other', () => {
		const p = towerPair(FIXTURE)!;
		const named = namedAreas(areaTotals(p.all), 1);
		expect(named).toEqual(['Lean core', THIS_FILE]);
		const legend = legendOf(areaTotals(p.all), named);
		expect(legend.map((l) => l.label)).toEqual(['Lean core', 'this file', OTHER]);
		const shape = shapeOf(p, named);
		expect(shape.widest).toBe(5);
		expect(shape.hasGold).toBe(true);
		expect(shape.layers[1].pieces).toEqual([
			// Phase Ib: colours are tokens now, for the dark theme (was '#8a8f8c')
			{ area: 'Lean core', n: 2, colour: 'var(--area-core)' },
			{ area: OTHER, n: 3, colour: OTHER_COLOUR }
		]);
		expect(shape.layers.map((l) => l.gold)).toEqual([2, 1, 0, 1]);
	});

	it('draws bands as wide as their things, centred, never under 1 px, gold inside', () => {
		const p = towerPair(FIXTURE)!;
		const shape = shapeOf(p, namedAreas(areaTotals(p.all)));
		const rects = rectsOf(shape, { thing: 10, layer: 4 }, 100, 50);
		const foot = rects.filter((r) => r.layer === 0 && !r.gold);
		expect(foot.reduce((s, r) => s + r.w, 0)).toBe(50);
		expect(foot[0].x).toBe(75);
		expect(foot[0].y).toBe(46);
		const gold = rects.find((r) => r.layer === 0 && r.gold)!;
		expect(gold).toMatchObject({ x: 90, w: 20 });
		const thin = rectsOf(shape, { thing: 0.01, layer: 2 }, 0, 0);
		expect(thin.filter((r) => !r.gold).every((r) => r.w === 1)).toBe(true);
		expect(thin.filter((r) => r.gold).every((r) => r.w <= 1)).toBe(true);
	});

	it('reads a layer: counts by area, largest first, and the statement part', () => {
		const p = towerPair(FIXTURE)!;
		expect(readLayer(p, 1, 2)).toEqual({
			index: 2,
			of: 4,
			total: 5,
			areas: [
				['Lean core', 2],
				['Mathlib.Algebra', 2]
			],
			rest: 1,
			gold: 1
		});
	});

	it('fits one tower: widest layer to the width, layer height between 2 and 12', () => {
		expect(fitTower({ widest: 10, layers: { length: 6 } }, 600, 400)).toEqual({
			thing: 60,
			layer: 12
		});
		expect(fitTower({ widest: 1000, layers: { length: 186 } }, 500, 300).layer).toBe(2);
		expect(
			fitTower({ widest: 1000, layers: { length: 186 } }, 500, 400, { whole: true }).layer
		).toBe(2);
		expect(fitTower({ widest: 10, layers: { length: 6 } }, 600, 400, { maxThing: 20 }).thing).toBe(
			20
		);
	});

	it('lays the skyline at one scale inside the width', () => {
		const l = skylineLayout(
			[
				{ widest: 10, layers: 6 },
				{ widest: 1000, layers: 186 },
				{ widest: 400, layers: 50 }
			],
			600,
			300,
			{ minCol: 40, gap: 10 }
		);
		expect(l.width).toBeLessThanOrEqual(600);
		expect(l.width).toBeGreaterThan(590);
		expect(l.columns[0].w).toBe(40);
		expect(l.columns[1].w).toBeCloseTo(1000 * l.scale.thing);
		expect(l.height).toBeCloseTo(300);
	});

	it('real data: Cantor stands on 29 things in 6 layers, on no axioms', () => {
		const p = gallery('cantor', 'Function.cantor_surjective');
		expect(p.all.total).toBe(29);
		expect(p.all.profile!.rows).toHaveLength(6);
		expect(p.all.axioms).toEqual([]);
		expect(p.statement.total).toBe(7);
		const shape = shapeOf(p, namedAreas(areaTotals(p.all)));
		expect(shape.layers.reduce((s, l) => s + l.total, 0)).toBe(29);
		// the declaration is alone at the top
		expect(shape.layers.at(-1)!.total).toBe(1);
	});

	it('real data: Bertrand has 186 layers whose bands add up to its total', () => {
		const p = gallery('bertrand', 'Nat.exists_prime_lt_and_le_two_mul');
		const shape = shapeOf(p, namedAreas(areaTotals(p.all)));
		expect(shape.layers).toHaveLength(p.all.layers);
		expect(shape.layers.reduce((s, l) => s + l.total, 0)).toBe(p.all.total);
		for (const l of shape.layers) expect(l.pieces.reduce((s, x) => s + x.n, 0)).toBe(l.total);
	});
});
