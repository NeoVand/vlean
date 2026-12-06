/**
 * The picture tells the truth: over every proof of every data file, in both readings
 * (small checks drawn; folded into their steps, and thinned, as at "Steps"), no box says what Lean's record of the
 * steps does not (truth.ts).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { subtermIndex } from '#lib/side/pieces.js';
import { indexOf } from '#lib/derive/model.js';
import { MADE } from '#lib/reading/sentences.js';
import { thinned } from './marks';
import { movesOf } from './moves';
import { untrueBoxes } from './truth';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const files = (dir: string): string[] =>
	readdirSync(resolve(DATA, dir), { withFileTypes: true }).flatMap((e) =>
		e.isDirectory()
			? files(`${dir}${e.name}/`)
			: e.name.endsWith('.json') && e.name !== 'index.json'
				? [`${dir}${e.name.slice(0, -5)}`]
				: []
	);

describe('every box of the picture is one Lean has', () => {
	for (const file of files(''))
		it(file, () => {
			const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
			const index = subtermIndex(data);
			const untrue: string[] = [];
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				for (const checks of [true, false]) {
					const all = movesOf(m, { checks });
					// at "Steps" the page draws it thinned (marks.ts)
					for (const mv of checks ? [all] : [all, thinned(all, (t) => index.get(t))])
						for (const u of untrueBoxes(m, mv))
							untrue.push(`${m.decl.name} ${u.row} ${u.kind} ${u.box}: ${u.what}`);
				}
			}
			expect(untrue).toEqual([]);
		});
});

describe('the guard sees an untrue box', () => {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, 'gallery/bertrand.json'), 'utf8')));
	const m = buildFile(data).find((x) => x.decl.name === 'Bertrand.real_main_inequality')!;
	const at = (mv: ReturnType<typeof movesOf>, line: number) =>
		mv.rows.find((r) => r.row?.range?.[0] === line && r.row.lean.startsWith('suffices'))!;
	it('a supposed fact drawn as proved where the claim closes', () => {
		const mv = movesOf(m);
		const k = at(mv, 100).known.find((b) => b.supposed)!;
		k.supposed = false;
		k.proved = 'c';
		expect(untrueBoxes(m, mv).map((u) => [u.kind, u.box])).toEqual([['proved', k.id]]);
	});
	it('a claim under the name of a fact of another statement', () => {
		const mv = movesOf(m);
		const c = at(mv, 100).left.find((b) => b.kind === 'claim')!;
		c.say = [{ t: 'code', s: 'this' }, { t: 'text', s: ': ' }, ...c.say];
		expect(untrueBoxes(m, mv).map((u) => [u.kind, u.box])).toEqual([['claim name', c.id]]);
	});
	it('a fact Lean does not have', () => {
		const mv = movesOf(m);
		const k = at(mv, 100).known.find((b) => b.supposed)!;
		k.lean = { name: 'this', type: 'f x ≤ 0' };
		expect(untrueBoxes(m, mv).map((u) => u.kind)).toEqual(['known']);
	});
	it('a fact drawn before Lean has it', () => {
		const mv = movesOf(m);
		const from = mv.rows.find((r) => r.row?.range?.[0] === 101)!;
		const h1 = from.known.find((b) => b.lean?.name === 'h1')!;
		from.known = from.known.filter((b) => b !== h1);
		mv.rows.find((r) => r.row?.range?.[0] === 99)!.known.push(h1);
		expect(untrueBoxes(m, mv).map((u) => [u.kind, u.box])).toEqual([['known', h1.id]]);
	});
	it('a goal Lean does not have there', () => {
		const mv = movesOf(m);
		const g = at(mv, 100).left.find((b) => b.kind === 'goal')!;
		g.goal = mv.rows[1].left.concat(mv.rows[0].left).find((b) => b.goal)!.goal;
		expect(untrueBoxes(m, mv).map((u) => u.kind)).toEqual(['goal']);
	});
});

describe('"What is known" has every object a step takes', () => {
	// the other way round from the guard: no named object Lean's context gains at a step the
	// picture draws is missing from its row (at "Steps", thinned, where a row may have no
	// other box); a definition's sentence stands for its object
	it('on every proof of every data file', () => {
		const missing: string[] = [];
		let objects = 0;
		for (const file of files('')) {
			const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
			const f = indexOf(data);
			const index = subtermIndex(data);
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				const mv = thinned(movesOf(m, { checks: false }), (t) => index.get(t));
				for (const r of mv.rows) {
					const s =
						r.row?.origin === 'tactic' && r.row.stepId !== undefined
							? f.tactics.get(r.row.stepId)
							: undefined;
					if (!s) continue;
					const ctx = (keys: string[]) =>
						keys.flatMap((k) => {
							const g = f.goal(k);
							return g ? f.goalLocals(g) : [];
						});
					const before = new Set(ctx(s.goalsBefore).map((l) => l.fvarId));
					const defined = r.known.some((k) => k.kind === 'object' && !k.lean);
					for (const l of ctx(s.goalsAfter)) {
						if (l.isProp || l.isInst || before.has(l.fvarId) || MADE.test(l.name)) continue;
						objects++;
						if (!defined && !r.known.some((k) => k.lean?.name === l.name))
							missing.push(`${file} ${m.decl.name} ${r.row!.lean.split('\n')[0]}: ${l.name}`);
					}
				}
			}
		}
		expect(missing).toEqual([]);
		expect(objects).toBeGreaterThan(200);
	}, 120_000);
});
