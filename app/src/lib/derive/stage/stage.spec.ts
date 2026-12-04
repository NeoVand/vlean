import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allRows, asLeanFile, boardAfter, buildFile, type ProofModel } from '../index';
import type { BoardFact, BoardGoal } from '../state';
import { stageOf, type Axis, type Stage } from './index';
import { setsGeometry } from './setsGeometry';

const DATA = resolve(import.meta.dirname, '../../../../static/data');

function model(file: string, name: string): ProofModel {
	const path = resolve(DATA, `${file}.json`);
	if (!existsSync(path)) throw new Error(`no data ${file}`);
	const data = asLeanFile(JSON.parse(readFileSync(path, 'utf8')));
	const m = buildFile(data).find((x) => x.decl.name === name);
	if (!m) throw new Error(`no declaration ${name}`);
	return m;
}

function goalsAt(m: ProofModel, lean: string | null): BoardGoal[] {
	const row = lean === null ? null : allRows(m).find((r) => r.lean?.startsWith(lean));
	if (row === undefined) throw new Error(`no row ${lean}`);
	return boardAfter(m, row).goals;
}

const text = (key: string) => key.split('\u0000')[1];

/** The marks of a rail, left to right, by their first label. */
function rail(a: Axis, n: number): string[] {
	return a.marks
		.filter((m) => m.rail === n)
		.sort((x, y) => x.x - y.x)
		.map((m) => m.labels.map((l) => l.text).join(' = '));
}

function names(g: BoardGoal, s: Stage, k: 'drawn' | 'tagged' | 'listed'): string[] {
	const all = [...g.objects, ...g.facts];
	return s.counts[k].map((id) => all.find((l) => l.fvarId === id)!.name);
}

/** The bars of a line: their marks, and each end's main-rail mark, sign and fact. */
function bars(a: Axis) {
	const end = (e: Axis['bars'][number]['lo']) =>
		e
			? [
					text(e.mark),
					e.sign ? (e.sign.strict ? '<' : '≤') : null,
					e.sign ? (e.sign.byValue ? 'value' : e.sign.sources.map((x) => x.name).join()) : null
				]
			: null;
	return a.bars.map((b) => ({
		marks: b.marks.map(text),
		lo: end(b.lo),
		hi: end(b.hi),
		free: b.free
	}));
}

function markOf(a: Axis, label: string) {
	const m = a.marks.find((x) => x.labels.some((l) => l.text === label));
	if (!m) throw new Error(`no mark ${label}`);
	return m;
}

describe('the line: Bertrand.real_main_inequality', () => {
	const m = model('gallery/bertrand', 'Bertrand.real_main_inequality');

	it('after obtain: the main rail, 512 below, the span, the dots and the claim ring', () => {
		const [g] = goalsAt(m, 'obtain ⟨x1, x2, h1, h2, h0, h3, h4⟩');
		const s = stageOf(g);
		expect(s.axes).toHaveLength(1);
		const [a] = s.axes;
		expect(a.type).toBe('ℝ');
		expect(rail(a, 0)).toEqual(['0', '0.5', 'x1', 'x2', 'x']);
		expect(rail(a, 1)).toEqual(['512']);
		// 512 sits on a bar from 0.5 (by value) to x (x_large), in its own column, right of 0.5
		expect(markOf(a, '512').x).toBeGreaterThan(markOf(a, '0.5').x);
		expect(bars(a)).toEqual([
			{ marks: ['512'], lo: ['0.5', '<', 'value'], hi: ['x', '≤', 'x_large'], free: false }
		]);
		// the step neither used nor added x_large, and the claim does not mention 512:
		// out of focus, behind "1 more number"
		expect(markOf(a, '512')).toMatchObject({ touched: false, hidden: true });
		expect(markOf(a, 'x1')).toMatchObject({ touched: true, hidden: false });
		expect(markOf(a, '0')).toMatchObject({ touched: false, hidden: false });
		expect(a.claim).toBe(true);
		// the signs: by value, h1, h2, h0
		expect(
			a.signs.map((x) => [
				text(x.from),
				x.strict ? '<' : '≤',
				text(x.to),
				x.byValue ? 'value' : x.sources.map((y) => y.name).join()
			])
		).toEqual([
			['0', '<', '0.5', 'value'],
			['0.5', '<', 'x1', 'h1'],
			['x1', '<', 'x2', 'h2'],
			['x2', '≤', 'x', 'h0']
		]);
		// h5 : 0 < x is shown by the order: drawn, with no sign of its own
		expect(markOf(a, '0').sources.map((x) => x.name)).toContain('h5');
		// the span of Set.Ioi 0.5, carrying h
		expect(a.spans).toHaveLength(1);
		expect(a.spans[0]).toMatchObject({ tag: true, loOpen: true, hi: undefined });
		expect(text(a.spans[0].lo!)).toBe('0.5');
		expect(a.spans[0].source.name).toBe('h');
		// a dot above x1 (h3), a dot below x2 (h4), the claim a ring below x
		const above = a.bands.find((b) => b.above)!;
		const below = a.bands.find((b) => !b.above)!;
		expect(above.label).toBe('0 ≤ f');
		expect(above.dots.map((d) => [text(d.at), d.source.name])).toEqual([['x1', 'h3']]);
		expect(below.label).toBe('f ≤ 0');
		expect(below.dots.map((d) => [text(d.at), d.source.claim ? 'claim' : d.source.name])).toEqual([
			['x2', 'h4'],
			['x', 'claim']
		]);
		// hf' and hf are listed; h is tagged (its span is on the line)
		expect(names(g, s, 'listed')).toEqual(["hf'", 'hf']);
		expect(names(g, s, 'tagged')).toEqual(['h']);
		expect(names(g, s, 'drawn').sort()).toEqual(
			['x_large', 'h5', 'h1', 'h2', 'h0', 'h3', 'h4'].sort()
		);
	});

	it('after refine: two goals, 0 ≤ f 18 and f 512 ≤ 0, with 18 and 512 the marks', () => {
		const gs = goalsAt(m, 'refine ⟨18, 512');
		expect(gs.map((g) => g.target.text)).toEqual(['0 ≤ f 18', 'f 512 ≤ 0']);
		const [a1] = stageOf(gs[0]).axes;
		const [a2] = stageOf(gs[1]).axes;
		const ring = (a: Axis) =>
			a.bands.flatMap((b) =>
				b.dots.filter((d) => d.source.claim).map((d) => [b.label, text(d.at)])
			);
		expect(ring(a1)).toEqual([['0 ≤ f', '18']]);
		expect(ring(a2)).toEqual([['f ≤ 0', '512']]);
		expect(rail(a1, 0)).toEqual(['0', '0.5', '18', '512', 'x']);
	});
});

describe('the line: the main theorem', () => {
	const m = model('gallery/bertrand', 'Nat.exists_prime_lt_and_le_two_mul');

	it('at its start: n, a dashed gold p, 2 * n; Prime p on p, n ≠ 0 on n', () => {
		const [g] = goalsAt(m, null);
		const s = stageOf(g, undefined, true);
		const [a] = s.axes;
		expect(a.type).toBe('ℕ');
		expect(a.marks.every((x) => x.touched)).toBe(true);
		expect(rail(a, 0)).toEqual(['n', 'p', '2 * n']);
		expect(markOf(a, 'p').witness).toBe(true);
		expect(markOf(a, 'n').witness).toBe(false);
		expect(a.signs.every((x) => x.claim)).toBe(true);
		expect(markOf(a, 'p').tags.map((t) => [t.text, t.claim])).toEqual([['Prime p', true]]);
		expect(markOf(a, 'n').tags.map((t) => t.name)).toEqual(['hn0']);
		// n ≠ 0 is not an order fact: tagged on n
		expect(names(g, s, 'tagged')).toEqual(['hn0']);
		expect(s.counts.drawn).toEqual([]);
	});

	it('after the case split: 511 < n in one case, n ≤ 511 in the other', () => {
		const [inl, inr] = goalsAt(m, 'rcases lt_or_ge 511 n');
		const a = stageOf(inl).axes[0];
		expect(rail(a, 0)).toEqual(['511', 'n', 'p', '2 * n']);
		expect(a.signs[0]).toMatchObject({ strict: true, claim: false });
		expect(a.signs[0].sources.map((x) => x.name)).toEqual(['h']);
		const b = stageOf(inr).axes[0];
		expect(rail(b, 0)).toEqual(['n', 'p', '2 * n']);
		// 511 is not ordered against p or 2 * n: a bar that starts at n (h) and fades to the right
		expect(rail(b, 1)).toEqual(['511']);
		expect(bars(b)).toEqual([{ marks: ['511'], lo: ['n', '≤', 'h'], hi: null, free: false }]);
		expect(markOf(b, '511')).toMatchObject({ touched: true, hidden: false });
	});
});

describe('the line: IMO 1988 Q6, after obtain ⟨c_nonneg, c_lt⟩', () => {
	it('x and y share a bar, in order; its order with the main rail is not known', () => {
		const m = model('gallery/imo-1988-q6', 'Imo1988Q6.constant_descent_vieta_jumping');
		const [g] = goalsAt(m, 'obtain ⟨c_nonneg, c_lt⟩');
		const a = stageOf(g).axes.find((x) => x.type === 'ℕ')!;
		const xy = bars(a).find((b) => b.marks.includes('x'));
		expect(xy).toEqual({ marks: ['x', 'y'], lo: null, hi: null, free: true });
		// the claim's p'.2 < m: a bar that fades to the left and ends at m, with the claim's sign
		const p2 = a.bars.find((b) => b.marks.some((k) => text(k) === "p'.2"))!;
		expect(p2.lo).toBeUndefined();
		expect(p2.hi?.sign?.claim).toBe(true);
	});
});

describe('the line: a contradiction among order facts', () => {
	it('Vitali, R0 = 0 and 0 < R0: no line, the facts listed', () => {
		const m = model('gallery/vitali', 'Vitali.exists_disjoint_covering_ae');
		const [g] = goalsAt(m, 'rw [h, image_empty, Real.sSup_empty] at R0_def');
		const s = stageOf(g);
		expect(s.axes.filter((a) => a.type === 'ℝ')).toEqual([]);
		const listed = names(g, s, 'listed');
		expect(listed).toEqual(expect.arrayContaining(['R0_def', 'R0pos', 'H']));
		// the sets part may draw `h : v = ∅`; nothing of the line is drawn
		expect(names(g, s, 'drawn')).not.toEqual(expect.arrayContaining(['R0_def']));
		expect(names(g, s, 'drawn')).not.toEqual(expect.arrayContaining(['R0pos']));
	});

	it('built by hand: a < b, b < a', () => {
		const n: BoardFact = obj('_n', 'a');
		const goal: BoardGoal = {
			key: 'g',
			target: { text: 'False', terms: [{ s: 0, e: 5, k: 'const', ref: 'False' }] },
			objects: [n, obj('_m', 'b')],
			facts: [lt('h1', '_n', 'a', '_m', 'b'), lt('h2', '_m', 'b', '_n', 'a')],
			instances: 0
		};
		const s = stageOf(goal);
		expect(s.axes).toEqual([]);
		expect(s.counts.listed).toHaveLength(2);
	});
});

describe('the cast', () => {
	it('Schröder–Bernstein after have hns: by object', () => {
		const m = model('TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel');
		const [g] = goalsAt(m, 'have hns');
		const { cast } = stageOf(g);
		const by: Record<string, [string, string[]][]> = Object.fromEntries(
			cast.groups.map((x) => [
				x.group,
				x.items.map((i): [string, string[]] => [i.object.name, i.tags.map((t) => t.name)])
			])
		);
		expect(by.types).toEqual([
			['α', []],
			['β', []]
		]);
		expect(by.functions.map((x) => x[0])).toEqual(['f', 'g', 'R']);
		expect(by.functions.find((x) => x[0] === 'f')?.[1]).toEqual(['hf']);
		expect(by.sets).toEqual([['s', []]]);
		expect(cast.between.map((b) => b.fact.name)).toEqual(expect.arrayContaining(['hs', 'hns']));
	});

	it('an equation-heavy state: no line, every fact in one place', () => {
		const m = model('gallery/schroeder-bernstein', 'Function.Embedding.schroeder_bernstein_of_rel');
		const [g] = goalsAt(m, 'have hns');
		const s = stageOf(g);
		expect(s.axes).toEqual([]);
		expect(s.counts.drawn.length + s.counts.tagged.length + s.counts.listed.length).toBe(
			g.facts.length
		);
	});

	it('a goal with 199 facts sorts quickly and keeps every fact in one place', () => {
		const objects = Array.from({ length: 40 }, (_, i) => obj(`_x${i}`, `x${i}`));
		const facts = Array.from({ length: 199 }, (_, i) =>
			lt(`h${i}`, `_x${i % 40}`, `x${i % 40}`, `_x${(i * 7 + 1) % 40}`, `x${(i * 7 + 1) % 40}`)
		);
		const goal: BoardGoal = {
			key: 'g',
			target: { text: 'False', terms: [{ s: 0, e: 5, k: 'const', ref: 'False' }] },
			objects,
			facts,
			instances: 0
		};
		const t0 = performance.now();
		const s = stageOf(goal);
		expect(performance.now() - t0).toBeLessThan(500);
		const placed = s.counts.drawn.length + s.counts.tagged.length + s.counts.listed.length;
		expect(placed).toBe(199);
	});
});

describe('stability', () => {
	it('a mark keeps its rail from the step before when the order allows', () => {
		const m = model('gallery/bertrand', 'Nat.exists_prime_lt_and_le_two_mul');
		const [start] = goalsAt(m, null);
		const before = stageOf(start);
		const [, inr] = goalsAt(m, 'rcases lt_or_ge 511 n');
		const after = stageOf(inr, before.memory).axes[0];
		expect(rail(after, 0)).toEqual(['n', 'p', '2 * n']);
	});
});

function obj(id: string, name: string): BoardFact {
	return {
		fvarId: id,
		name,
		type: { text: 'ℕ', terms: [{ s: 0, e: 1, k: 'const', ref: 'Nat' }] },
		used: false,
		named: false,
		added: false
	};
}

function lt(name: string, a: string, an: string, b: string, bn: string): BoardFact {
	const text = `${an} < ${bn}`;
	const n = Array.from(text).length;
	return {
		fvarId: `_${name}`,
		name,
		type: {
			text,
			terms: [
				{ s: 0, e: n, k: 'sub', head: 'LT.lt', type: 'Prop' },
				{ s: 0, e: an.length, k: 'fvar', ref: a },
				{ s: n - bn.length, e: n, k: 'fvar', ref: b }
			]
		},
		used: false,
		named: false,
		added: false
	};
}

describe('sets and maps: Schröder–Bernstein', () => {
	const SB = () => model('TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel');
	const parts = (s: Stage, shape: string) =>
		s.sets!.shapes.find((x) => x.key === shape)!.parts.map((p) => p.labels.map((l) => l.text));
	const arrow = (s: Stage, name: string) =>
		s.sets!.arrows.filter((a) => a.name === name).map((a) => [a.from, a.to]);
	const regionText = (s: Stage, shape: string, region?: string) => {
		const sh = s.sets!.shapes.find((x) => x.key === shape)!;
		if (!region) return null;
		return sh.parts[Number(region.slice(4))].labels.map((l) => l.text);
	};

	it('after set s: α holds s, f and g run between α and β, injective', () => {
		const [g] = goalsAt(SB(), 'set s');
		const s = stageOf(g);
		expect(s.sets!.shapes.map((x) => x.key)).toEqual(['α', 'β']);
		expect(parts(s, 'α')).toEqual([['s']]);
		expect(s.sets!.shapes[0].split).toBe(false);
		expect(arrow(s, 'f')).toEqual([[{ shape: 'α' }, { shape: 'β' }]]);
		expect(arrow(s, 'g')).toEqual([[{ shape: 'β' }, { shape: 'α' }]]);
		expect(s.sets!.arrows.find((a) => a.name === 'f')!.injective?.name).toBe('hf');
		expect(names(g, s, 'drawn')).toEqual(['hf', 'hg']);
	});

	it('after have hns: the textbook picture', () => {
		const [g] = goalsAt(SB(), 'have hns');
		const s = stageOf(g);
		const [α, β] = s.sets!.shapes;
		expect(α.split && β.split).toBe(true);
		expect(parts(s, 'α')).toEqual([
			['s', "(g '' (f '' s)ᶜ)ᶜ"],
			['sᶜ', "g '' (f '' s)ᶜ"]
		]);
		expect(parts(s, 'β')).toEqual([["f '' s"], ["(f '' s)ᶜ"]]);
		// hns merges two regions into one, with both labels
		expect(α.parts[1].sources.map((x) => x.name)).toEqual(['hns']);
		const [f] = s.sets!.arrows.filter((a) => a.name === 'f');
		expect(regionText(s, 'α', f.from.region)).toEqual(['s', "(g '' (f '' s)ᶜ)ᶜ"]);
		expect(regionText(s, 'β', f.to.region)).toEqual(["f '' s"]);
		const [gg] = s.sets!.arrows.filter((a) => a.name === 'g');
		expect(regionText(s, 'β', gg.from.region)).toEqual(["(f '' s)ᶜ"]);
		expect(regionText(s, 'α', gg.to.region)).toEqual(['sᶜ', "g '' (f '' s)ᶜ"]);
		expect(names(g, s, 'drawn')).toEqual(expect.arrayContaining(['hs', 'hns']));
		// the claim `∃ h, Bijective h ∧ …` is listed, not drawn
		expect(s.sets!.claim).toBe(false);
	});

	it("after set h: g' runs from sᶜ to its image, h from α to β", () => {
		const [g] = goalsAt(SB(), 'set h');
		const s = stageOf(g);
		expect(parts(s, 'β')).toEqual([["f '' s"], ["g' '' sᶜ", "(f '' s)ᶜ"]]);
		const [gp] = s.sets!.arrows.filter((a) => a.name === "g'");
		expect(regionText(s, 'α', gp.from.region)).toEqual(['sᶜ', "g '' (f '' s)ᶜ"]);
		expect(regionText(s, 'β', gp.to.region)).toEqual(["g' '' sᶜ", "(f '' s)ᶜ"]);
		expect(arrow(s, 'h')).toEqual([[{ shape: 'α' }, { shape: 'β' }]]);
		expect(s.sets!.arrows.find((a) => a.name === 'h')!.touched).toBe(true);
	});

	it('at intro x hx y hy hxy: two dots x, y in sᶜ', () => {
		const [g] = goalsAt(SB(), 'intro x hx y hy hxy');
		const s = stageOf(g);
		const α = s.sets!.shapes[0];
		const dots = α.dots.map((d) => [d.labels.map((l) => l.text).join(), d.where, d.hollow]);
		expect(dots).toEqual([
			['x', { k: 'half', half: 1 }, false],
			['y', { k: 'half', half: 1 }, false]
		]);
		// g' x = g' y: one dot of β with both labels, joined to x and y by g'
		const β = s.sets!.shapes[1];
		expect(β.dots.map((d) => d.labels.map((l) => l.text))).toEqual([["g' x", "g' y"]]);
		expect(s.sets!.maps.map((m) => [m.fn, text(m.from), text(m.to)])).toEqual([
			["g'", 'x', "g' x"],
			["g'", 'y', "g' x"]
		]);
		// the claim x = y joins the two dots in dashed gold
		expect(s.sets!.claimJoins.map((j) => j.text)).toEqual(['x = y']);
		expect(s.sets!.arrows.find((a) => a.name === 'h')!.surjective?.name).toBe('this');
		expect(names(g, s, 'drawn')).toEqual(expect.arrayContaining(['hx', 'hy', 'hxy']));
	});
});

describe('sets and maps: Cantor', () => {
	const C = () => model('gallery/cantor', 'Function.cantor_surjective');
	const at = (lean: string | null) => {
		const [g] = goalsAt(C(), lean);
		return { g, s: stageOf(g, undefined, lean === null) };
	};
	const shape = (s: Stage) =>
		s.sets!.shapes.map((x) => ({
			key: x.key,
			parts: x.parts.map((p) => p.labels.map((l) => l.text)),
			dots: x.dots.map((d) => [d.labels.map((l) => l.text).join(), d.where, d.hollow])
		}));

	it('before the obtain row: no set picture (a shape with nothing in it is not one)', () => {
		for (const lean of [null, 'fun']) expect(at(lean).s.sets ?? null).toBeNull();
	});

	it('after the obtain row: one region named f a and {a | ¬a ∈ f a}, from ha; a hollow', () => {
		const { g, s } = at('let ⟨a, ha⟩');
		const [α] = s.sets!.shapes;
		// no fact says whether a is in f a: a hollow dot in the margin
		expect(shape(s)).toEqual([
			{ key: 'α', parts: [['f a', '{a | ¬a ∈ f a}']], dots: [['a', { k: 'margin' }, true]] }
		]);
		expect(α.parts[0].sources.map((x) => x.name)).toEqual(['ha']);
		expect(s.sets!.arrows).toEqual([]);
		expect(names(g, s, 'drawn')).toEqual(['ha']);
		// the contradiction row adds nothing to it
		expect(shape(at('iff_not_self').s)).toEqual(shape(s));
	});
});

describe('sets: every dot where its granted facts put it', () => {
	const files = [
		...readdirSync(resolve(DATA, 'gallery'))
			.filter((f) => f.endsWith('.json') && f !== 'index.json')
			.map((f) => `gallery/${f.slice(0, -5)}`),
		'Euclid',
		'AIGenerated',
		'TacticHeavy'
	];
	it.each(files)('%s', (file) => {
		const path = resolve(DATA, `${file}.json`);
		if (!existsSync(path)) return;
		const wrong: string[] = [];
		let checked = 0;
		for (const m of buildFile(asLeanFile(JSON.parse(readFileSync(path, 'utf8'))))) {
			for (const r of [null, ...allRows(m)]) {
				for (const g of boardAfter(m, r).goals) {
					const sets = stageOf(g, undefined, r === null).sets;
					if (!sets) continue;
					for (const frame of [
						{ W: 250, H: 112, top: 4, gap: 96 },
						{ W: 112, H: 64, top: 36, gap: 48 }
					]) {
						const geo = setsGeometry(sets, frame);
						for (const s of sets.shapes)
							for (const d of s.dots) {
								if (d.hollow) continue;
								const at = geo.dotsAt.get(d.key)!;
								for (const mem of d.memberships) {
									if (mem.source.claim || mem.place === 'chip') continue;
									const b = geo.regionBox(s.key, mem.place);
									const inside =
										at.x > b.x + 1 &&
										at.x < b.x + b.w - 1 &&
										at.y > b.y + 1 &&
										at.y < b.y + b.h - 1;
									const out =
										at.x < b.x - 1 ||
										at.x > b.x + b.w + 1 ||
										at.y < b.y - 1 ||
										at.y > b.y + b.h + 1;
									checked++;
									if (mem.not ? !out : !inside)
										wrong.push(`${m.decl.name}@${r?.range?.[0] ?? 'start'} ${d.key} ${mem.text}`);
								}
							}
					}
				}
			}
		}
		expect(wrong).toEqual([]);
		if (file === 'gallery/vitali') expect(checked).toBeGreaterThan(0);
	});
});

describe('sets: a point granted in two regions is in both (Vitali, line 409)', () => {
	it('e is in B a and in B b, in the part they share', () => {
		const m = model('gallery/vitali', 'Vitali.exists_disjoint_covering_ae');
		const row = allRows(m).find((r) => r.range?.[0] === 409 && r.lean.startsWith('rcases'));
		if (!row) throw new Error('no row at 409');
		const [g] = boardAfter(m, row).goals;
		const s = stageOf(g);
		const α = s.sets!.shapes.find((x) => x.key === 'α')!;
		const e = α.dots.find((d) => d.labels[0].text === 'e')!;
		expect(e.where).toEqual({ k: 'both', half: 0 });
		expect(e.hollow).toBe(false);
		expect(α.second?.relation).toBe('unknown');
	});
});
