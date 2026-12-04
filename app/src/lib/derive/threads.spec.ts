import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type ProofModel } from './index';
import { indexOf } from './model';
import { isFact, lineOf, scopeOf, threadsOf, type Thread } from './threads';

const DATA = resolve(import.meta.dirname, '../../../static/data');

function model(file: string, name: string): ProofModel | null {
	const path = resolve(DATA, `${file}.json`);
	if (!existsSync(path)) return null;
	const data = asLeanFile(JSON.parse(readFileSync(path, 'utf8')));
	return buildFile(data).find((m) => m.decl.name === name) ?? null;
}

function lines(m: ProofModel, t: Thread) {
	return {
		made: t.made ? lineOf(m.byId.get(t.made)) : 'statement',
		used: t.uses.map((u) => lineOf(m.byId.get(u.row)))
	};
}

function named(m: ProofModel, name: string, made: number): Thread {
	const th = threadsOf(m).list.find(
		(t) => t.vars[0].name === name && t.made && lineOf(m.byId.get(t.made)) === made
	);
	if (!th) throw new Error(`no thread ${name} made at ${made}`);
	return th;
}

describe('threads', () => {
	const sb = model('TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel');
	it.skipIf(!sb)('Schröder–Bernstein: 29 facts, 4 not in the proof term, hns the pivot', () => {
		const m = sb as ProofModel;
		const t = threadsOf(m);
		// 28 before phase N: `hst` of line 38 (`fun s t hst => by dsimp at hst ⊢; gcongr`) is
		// first seen in the side proof's context, never in a row's gained goals, and had no thread
		expect(t.list.length).toBe(29);
		expect(t.list.filter((x) => !x.uses.length).length).toBe(4);
		const hns = named(m, 'hns', 41);
		expect(lines(m, hns)).toEqual({ made: 41, used: [44, 50, 51, 55, 63] });
		// written by name four times; `grind` at line 63 takes it from the context
		expect(hns.uses.map((u) => u.named)).toEqual([true, true, true, true, false]);
		// hβ : Nonempty β is never written: every use is silent
		const hb = t.list.filter((x) => x.vars[0].name === 'hβ');
		expect(hb.flatMap((x) => x.uses).every((u) => !u.named)).toBe(true);
		expect(Math.max(...hb.map((x) => x.uses.length))).toBe(7);
	});

	const ai = model('AIGenerated', 'induction_sumkexp3eqsumksq');
	it.skipIf(!ai)('the machine-written proof: 20 facts, 4 unused, at lines 49 to 53', () => {
		const m = ai as ProofModel;
		const t = threadsOf(m);
		// 23 and 6 before the extractor linked the copies `cases n` makes of `h₃` and `ih`
		// to their originals (`replaces` with basis eliminator); those copies were threads
		// of their own, two of them unused.
		expect(t.list.length).toBe(20);
		const unused = t.list.filter((x) => !x.uses.length).map((x) => lines(m, x).made);
		expect(unused.length).toBe(4);
		for (const [n, l] of [
			['h₆', 49],
			['h₇', 50],
			['h₈', 51],
			['h₁₀', 53]
		] as const)
			expect(named(m, n, l).uses).toEqual([]);
	});

	const bert = model('gallery/bertrand', 'Bertrand.real_main_inequality');
	it.skipIf(!bert)('Bertrand real_main_inequality: 16 facts, all used', () => {
		const t = threadsOf(bert as ProofModel);
		// 15 before phase N: the `this` that `suffices … by` at line 100 brings into its block
		// had no thread
		expect(t.list.length).toBe(16);
		expect(t.list.every((x) => x.uses.length > 0)).toBe(true);
	});

	const vit = model('gallery/vitali', 'Vitali.exists_disjoint_covering_ae');
	it.skipIf(!vit)('Vitali exists_disjoint_covering_ae: 72 facts, 2 unused', () => {
		const m = vit as ProofModel;
		const t = threadsOf(m);
		// 75 before case-split copies were linked to their originals, as above. 72 → 73 in
		// phase J: links matched by name only (`heuristic`) are no longer followed, and the
		// `rw … at` of line 321 re-introduced a fact that only such a link tied to its original.
		// 73 → 72 with the round 5 data: the extractor links line 321's `rw … at R0_def`
		// exactly, so that fact is one thread again
		expect(t.list.length).toBe(72);
		expect(t.list.filter((x) => !x.uses.length).length).toBe(2);
		// a fact rewritten in place keeps one thread, with each variable where it took over
		const multi = t.list.filter((x) => x.vars.length > 1);
		for (const x of multi) {
			expect(x.vars[0].from).toBeNull();
			for (const v of x.vars.slice(1)) expect(v.from).not.toBeNull();
			for (const v of x.vars) expect(t.byFVar.get(v.fvarId)).toBe(x);
		}
	});

	it.skipIf(!sb)('a use comes after the fact is made, and once per row', () => {
		for (const m of [sb, ai, bert, vit]) {
			if (!m) continue;
			for (const x of threadsOf(m).list) {
				const at = x.uses.map((u) => u.at);
				expect(at.every((a) => a > x.madeAt)).toBe(true);
				expect(new Set(at).size).toBe(at.length);
			}
		}
	});
});

/** Every extracted file: the shelf (gallery and books) and the three benchmark files. */
function everyFile(dir = DATA): string[] {
	if (!existsSync(dir)) return [];
	const out: string[] = [];
	for (const n of readdirSync(dir)) {
		const p = join(dir, n);
		if (statSync(p).isDirectory()) out.push(...everyFile(p));
		else if (n.endsWith('.json') && n !== 'index.json') out.push(p);
	}
	return out;
}

describe('threads over every file', () => {
	const files = everyFile();
	const models = files.flatMap((p) =>
		buildFile(asLeanFile(JSON.parse(readFileSync(p, 'utf8')))).map((m) => ({ p, m }))
	);
	const where = (p: string, m: ProofModel, r: { range?: number[] | null } | undefined) =>
		`${p.split('/data/')[1]} ${m.decl.name} line ${r?.range?.[0]}`;

	it.skipIf(!files.length)(
		'a fact a row names or has in its term is a thread, and the row is among its uses',
		() => {
			const bad: string[] = [];
			let inner = 0;
			for (const { p, m } of models) {
				const t = threadsOf(m);
				for (const r of t.rows)
					for (const set of [t.usedAt.get(r.id), t.namedAt.get(r.id)])
						for (const h of set ?? []) {
							if (!isFact(m.data.hyps[h])) continue;
							// bound inside the row's own term (`rcases` patterns, `intro` under automation,
							// the copies `rw … at` makes): never in a context the page shows
							if (!scopeOf(m, t, r).includes(h)) {
								inner++;
								continue;
							}
							const th = t.byFVar.get(h);
							// the row that makes a fact has it in its term as a binder, not as a use
							if (!th || (th.made !== r.id && !th.uses.some((u) => u.row === r.id)))
								bad.push(`${where(p, m, r)}: ${m.data.hyps[h]?.userName}`);
						}
			}
			expect(bad).toEqual([]);
			// phase N: 287 such variables on the shelf and the benchmarks; none of them is in a context
			expect(inner).toBeGreaterThan(0);
		}
	);

	it.skipIf(!files.length)(
		'a fact is made no later than the first row whose context holds it',
		() => {
			const bad: string[] = [];
			for (const { p, m } of models) {
				const t = threadsOf(m);
				const first = new Map<Thread, number>();
				t.rows.forEach((r, i) => {
					for (const h of scopeOf(m, t, r)) {
						const th = t.byFVar.get(h);
						if (th && !first.has(th)) first.set(th, i);
					}
				});
				for (const [th, i] of first)
					if (th.madeAt > i) bad.push(`${where(p, m, t.rows[i])}: ${th.vars[0].name}`);
			}
			expect(bad).toEqual([]);
		}
	);

	it.skipIf(!files.length)(
		'a fact first found in a row’s goal was made by the row that opened that context',
		() => {
			const bad: string[] = [];
			for (const { p, m } of models) {
				const f = indexOf(m.data);
				const t = threadsOf(m);
				const parent = new Map<string, string>();
				for (const r of t.rows)
					for (const c of [...(r.side ?? []), ...r.children]) parent.set(c.id, r.id);
				const seen = new Set<string>();
				t.rows.forEach((r, i) => {
					const s =
						r.origin === 'tactic' && r.stepId !== undefined ? f.tactics.get(r.stepId) : null;
					const before = (s?.goalsBefore ?? []).flatMap((k) => f.goal(k)?.hyps ?? []);
					for (const h of before) {
						const th = t.byFVar.get(h);
						if (!th || seen.has(h)) continue;
						const o = parent.get(r.id);
						const at = o === undefined ? -1 : (t.index.get(o) ?? -1);
						if (th.madeAt > at) bad.push(`${where(p, m, r)}: ${th.vars[0].name}`);
					}
					for (const h of scopeOf(m, t, r)) seen.add(h);
					void i;
				});
			}
			expect(bad).toEqual([]);
		}
	);
});

describe('threads of a case’s hypotheses', () => {
	const ai = model('AIGenerated', 'induction_sumkexp3eqsumksq');
	it.skipIf(!ai)('the machine-written proof: `ih` is made by `| succ n ih =>`, line 34', () => {
		const m = ai as ProofModel;
		const t = threadsOf(m);
		// before phase N: "made at line 45 · silent use at 69"; the case row brings it in
		const ih = named(m, 'ih', 34);
		const l = lines(m, ih);
		expect(l.made).toBe(34);
		expect(ih.uses[0]).toMatchObject({ named: true });
		expect(l.used[0]).toBe(35);
		expect(l.used).toEqual([35, 41, 41, 45, 69]);
		// the copies `cases n` makes for its cases (lines 41 and 69), as the extractor links them
		const from = ih.vars.slice(1).map((v) => lineOf(m.byId.get(v.from ?? '')));
		expect(from).toContain(41);
		expect(from).toContain(69);
		for (const v of ih.vars) expect(t.byFVar.get(v.fvarId)).toBe(ih);
	});

	const fs = model('gallery/four-squares', 'Nat.sum_four_squares');
	it.skipIf(!fs)('four squares: the `mul` case’s two hypotheses, made by its case', () => {
		const m = fs as ProofModel;
		// before phase N neither had a thread
		expect(lines(m, named(m, 'hm', 209))).toEqual({ made: 209, used: [210] });
		expect(lines(m, named(m, 'hn', 209))).toEqual({ made: 209, used: [211] });
		expect(named(m, 'hm', 209).uses[0].named).toBe(true);
	});

	const sb = model('TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel');
	it.skipIf(!sb)('a split into two cases (`rcases … with hβ | hβ`): one thread per case', () => {
		// no `cases h with | inl h1 | inr h2` in the extracted files; this is the nearest
		const m = sb as ProofModel;
		const hb = threadsOf(m).list.filter((x) => x.vars[0].name === 'hβ');
		expect(hb.map((x) => lines(m, x))).toEqual([
			{ made: 33, used: [42, 43, 59, 60, 64, 65, 66] },
			{ made: 33, used: [34, 35] }
		]);
	});
	const ir = model('books/mil/number-theory-irrational-roots', 'even_of_even_sqr');
	it.skipIf(!ir)(
		'`cases h <;> assumption`: each case’s hypothesis made by `cases`, used by `assumption`',
		() => {
			const m = ir as ProofModel;
			const anon = threadsOf(m).list.filter((x) => x.vars[0].name === 'h✝');
			expect(anon.map((x) => lines(m, x))).toEqual([
				{ made: 44, used: [44] },
				{ made: 44, used: [44] }
			]);
		}
	);
});

describe('find', async () => {
	const { findIndex, search } = await import('./find');
	const sb = model('TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel');
	it.skipIf(!sb)(
		'finds hns as a fact made at line 41, used 5 times, before steps that mention it',
		() => {
			const m = sb as ProofModel;
			const idx = findIndex(m, threadsOf(m));
			const got = search(idx, 'HNS');
			expect(got[0]).toMatchObject({ kind: 'fact', key: 'hns', line: 41, count: 5 });
			expect(got.some((e) => e.kind === 'step' && e.text === 'rwa [hns]')).toBe(true);
			expect(search(idx, '   ')).toEqual([]);
		}
	);

	it('stays fast at 5,000 rows', () => {
		const idx = Array.from({ length: 15000 }, (_, i) => {
			const text = `h${i} : x${i} ≤ y${i} + ${i}`;
			return {
				kind: 'step' as const,
				text,
				key: `h${i}`,
				line: i,
				row: null,
				count: 0,
				lower: text.toLowerCase(),
				lowerKey: `h${i}`
			};
		});
		const t0 = performance.now();
		for (const q of ['h', 'h1', 'y99', '≤', 'zz']) search(idx, q);
		expect((performance.now() - t0) / 5).toBeLessThan(20);
	});
});

describe('weave', async () => {
	const { weave, initialOpen, visibleRows, allRows } = await import('./index');
	const sb = model('TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel');
	it.skipIf(!sb)('folds uses into the block row and keeps lanes apart', () => {
		const m = sb as ProofModel;
		const th = threadsOf(m);
		const all = allRows(m);
		const full = weave(m, th, all);
		// 28 before phase N (`hst`, as above)
		expect(full.strands.length).toBe(29);
		const hns = full.strands.find((s) => s.thread.vars[0].name === 'hns');
		expect(hns?.rings.length).toBe(5);
		// lanes never overlap
		for (const a of full.strands)
			for (const b of full.strands)
				if (a !== b && a.lane === b.lane) expect(a.to < b.from || b.to < a.from).toBe(true);
		// folded: fewer or equal rings, counts kept
		const vis = visibleRows(m, initialOpen(m));
		const folded = weave(m, th, vis);
		const h2 = folded.strands.find((s) => s.thread.id === hns?.thread.id);
		expect(h2?.rings.reduce((n, g) => n + g.count, 0)).toBe(5);
		expect(folded.lanes).toBeLessThanOrEqual(full.lanes);
		// nothing drawn that is made and finished inside one folded block
		for (const s of folded.strands) expect(s.from <= s.to).toBe(true);
	});
});

describe('marks from Lean’s record', () => {
	const sens = model('gallery/sensitivity', 'Sensitivity.f_squared');
	it.skipIf(!sens)('a simp lemma that left no trace is a dotted chip', () => {
		const m = sens as ProofModel;
		const row = threadsOf(m).rows.find((r) => r.range?.[0] === 286 && r.move === 'machine');
		// a hint that is a name is drawn as its chip, not repeated as text (Phase K)
		expect(row?.hints).not.toContain('f_zero');
		// `simp only [Nat.cast_zero, zero_smul, f_zero, LinearMap.zero_apply]`: every name written,
		// in source order; the two that left no trace dotted
		expect(row?.facts.map((c) => [c.full, c.notInTerm])).toEqual([
			['Nat.cast_zero', undefined],
			['zero_smul', undefined],
			['Sensitivity.f_zero', true],
			['LinearMap.zero_apply', true]
		]);
	});
	const bd = model('gallery/birthday', 'Theorems100.birthday_measure');
	it.skipIf(!bd)('a fact named by a row and not in its term is a use of the third kind', () => {
		const m = bd as ProofModel;
		const t = threadsOf(m).list.find((x) => x.vars[0].name === 'hfin');
		const at53 = t?.uses.filter((u) => lineOf(m.byId.get(u.row)) === 53);
		expect(at53?.map((u) => [u.named, u.inTerm])).toEqual([[true, false]]);
		// still used elsewhere in the term: not "named, never in the proof Lean built"
		expect(t?.uses.some((u) => u.inTerm)).toBe(true);
	});
});
