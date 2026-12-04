/**
 * The line's layout: from the facts the line draws to marks, signs, links,
 * spans and bands, with columns and rails. Pure; replayed step by step so
 * that marks keep their order and their rails (see `Memory`).
 */
import type { Formula } from '../types';
import { claimParts, spansIn, type LineFact, type Side, type SpanShape } from './line';

type LocalType = (fvarId: string) => Formula | undefined;

/** A granted fact, as the stage needs it. */
export interface StageFact {
	fvarId: string;
	name: string;
	formula: Formula;
	added: boolean;
	used: boolean;
}

/** Where a mark came from: a fact, or the claim. */
export interface Source {
	fvarId: string | null;
	name: string;
	text: string;
	added: boolean;
	used?: boolean;
	claim: boolean;
}

export interface LineMark {
	key: string;
	/** One label per printed text (an equation merges two marks into one with both labels). */
	labels: Side[];
	/** Column, counted from 0; marks on a lower rail sit half a column right. */
	x: number;
	col: number;
	rail: number;
	/** The context variable it is, if one of its labels is one. */
	fvar?: string;
	/** Named only by the claim: its `∃`, or only the claim places it (a dashed gold mark). */
	witness: boolean;
	literal: boolean;
	/** Placed in this step: a new context variable, or every fact placing it is new. */
	added: boolean;
	/** In what the selected step used or added, or in the claim (everything at the start). */
	touched: boolean;
	/** Off the main rail and not touched: drawn only when the reader asks for more numbers. */
	hidden: boolean;
	sources: Source[];
	tags: Source[];
}

export interface LineSign {
	from: string;
	to: string;
	strict: boolean;
	rail: number;
	/** Two plain literals ordered by value: no fact, no name. */
	byValue: boolean;
	claim: boolean;
	sources: Source[];
}

/** One end of a bar: the main-rail mark it is bounded by, and the sign between them (if a fact or a value gives it directly). */
export interface BarEnd {
	mark: string;
	sign: LineSign | null;
}

/**
 * A number of unknown order: a bar below the axis from the column of its
 * lower bound on the main rail to that of its upper bound; a missing bound
 * fades out. Marks ordered among themselves share a bar, in order. A free
 * bar holds marks with no known order to the main rail at all.
 */
export interface LineBar {
	rail: number;
	free: boolean;
	hidden: boolean;
	marks: string[];
	lo?: BarEnd;
	hi?: BarEnd;
}

export interface LineSpan {
	text: string;
	lo?: string;
	hi?: string;
	loOpen: boolean;
	hiOpen: boolean;
	/** The membership it draws, or the tagged fact it carries. */
	source: Source;
	elem?: string;
	tag: boolean;
}

export interface LineBand {
	label: string;
	above: boolean;
	dots: { at: string; source: Source }[];
}

export interface Axis {
	type: string;
	marks: LineMark[];
	signs: LineSign[];
	bars: LineBar[];
	spans: LineSpan[];
	bands: LineBand[];
	rails: number;
	/** Width in columns. */
	width: number;
	literal: boolean;
	/** Something on this line comes from the claim. */
	claim: boolean;
}

/** Rails seen on the way to a step, per type, per mark: preferred on the next step. */
export type Memory = Map<string, Map<string, number>>;

interface Edge {
	from: string;
	to: string;
	strict: boolean;
	source: Source | 'value';
}

function src(f: StageFact): Source {
	return {
		fvarId: f.fvarId,
		name: f.name,
		text: f.formula.text,
		added: f.added,
		used: f.used,
		claim: false
	};
}

/** The fact's sides as marks (for anchoring equations). */
function keysOf(l: LineFact): string[] {
	switch (l.k) {
		case 'order':
			return [l.lo.key, l.hi.key];
		case 'eq':
			return [l.a.key, l.b.key];
		case 'mem':
			return [l.elem.key, l.span.lo?.key, l.span.hi?.key].filter((x): x is string => !!x);
		case 'band':
			return [l.t.key];
	}
}

function typeOf(l: LineFact): string {
	switch (l.k) {
		case 'order':
			return l.lo.type;
		case 'eq':
			return l.a.type;
		case 'mem':
			return l.span.type;
		case 'band':
			return l.type;
	}
}

class UF {
	up = new Map<string, string>();
	find(k: string): string {
		let r = k;
		while (this.up.has(r) && this.up.get(r) !== r) r = this.up.get(r)!;
		this.up.set(k, r);
		return r;
	}
	join(a: string, b: string) {
		const ra = this.find(a);
		const rb = this.find(b);
		if (ra !== rb) this.up.set(rb, ra);
	}
}

/** Whether the edges (over merged marks) have a cycle. */
function cyclic(nodes: string[], edges: { from: string; to: string; strict: boolean }[]): boolean {
	const out = new Map<string, string[]>(nodes.map((n) => [n, []]));
	for (const e of edges) {
		if (e.from === e.to) {
			// `a ≤ a` (or `a ≤ b` with `a = b`) says nothing; `a < a` is a contradiction
			if (e.strict) return true;
			continue;
		}
		out.get(e.from)?.push(e.to);
	}
	const state = new Map<string, number>();
	const visit = (n: string): boolean => {
		state.set(n, 1);
		for (const m of out.get(n) ?? []) {
			const s = state.get(m);
			if (s === 1) return true;
			if (!s && visit(m)) return true;
		}
		state.set(n, 2);
		return false;
	};
	return nodes.some((n) => !state.get(n) && visit(n));
}

function orderEdges(l: LineFact, s: Source | 'value'): Edge[] {
	if (l.k === 'order') return [{ from: l.lo.key, to: l.hi.key, strict: l.strict, source: s }];
	if (l.k === 'mem') {
		const out: Edge[] = [];
		if (l.span.lo)
			out.push({ from: l.span.lo.key, to: l.elem.key, strict: l.span.loOpen, source: s });
		if (l.span.hi)
			out.push({ from: l.elem.key, to: l.span.hi.key, strict: l.span.hiOpen, source: s });
		return out;
	}
	return [];
}

/**
 * Which candidate facts the line draws. An equation is drawn only when it
 * merges a mark that another drawn fact (or the claim) puts on the line; a
 * type whose granted order facts contain a cycle gets no line, and its facts
 * are not drawn (they are listed).
 */
export function planLines(
	candidates: { fact: StageFact; line: LineFact }[],
	claim: Formula | null,
	lt: LocalType
): { drawn: Set<string>; cycle: Set<string> } {
	const anchored = new Set<string>();
	for (const c of candidates)
		if (c.line.k !== 'eq') for (const k of keysOf(c.line)) anchored.add(k);
	if (claim)
		for (const p of claimParts(claim, lt).parts)
			if (p.fact && p.fact.k !== 'eq') for (const k of keysOf(p.fact)) anchored.add(k);
	const eqs = candidates.filter((c) => c.line.k === 'eq');
	const take = new Set<string>();
	for (let changed = true; changed;) {
		changed = false;
		for (const c of eqs) {
			if (take.has(c.fact.fvarId)) continue;
			const ks = keysOf(c.line);
			if (ks.some((k) => anchored.has(k))) {
				take.add(c.fact.fvarId);
				for (const k of ks) anchored.add(k);
				changed = true;
			}
		}
	}
	const drawn = candidates.filter((c) => c.line.k !== 'eq' || take.has(c.fact.fvarId));
	const cycle = new Set<string>();
	const types = new Set(drawn.map((c) => typeOf(c.line)));
	for (const type of types) {
		const mine = drawn.filter((c) => typeOf(c.line) === type);
		const uf = new UF();
		for (const c of mine) if (c.line.k === 'eq') uf.join(c.line.a.key, c.line.b.key);
		const edges = mine
			.flatMap((c) => orderEdges(c.line, 'value'))
			.map((e) => ({ from: uf.find(e.from), to: uf.find(e.to), strict: e.strict }));
		const nodes = [...new Set(mine.flatMap((c) => keysOf(c.line)).map((k) => uf.find(k)))];
		if (
			cyclic(nodes, [
				...edges,
				...valueEdges(
					mine.flatMap((c) => sides(c.line)),
					uf
				)
			])
		)
			for (const c of mine) cycle.add(c.fact.fvarId);
	}
	return {
		drawn: new Set(drawn.filter((c) => !cycle.has(c.fact.fvarId)).map((c) => c.fact.fvarId)),
		cycle
	};
}

function sides(l: LineFact): Side[] {
	switch (l.k) {
		case 'order':
			return [l.lo, l.hi];
		case 'eq':
			return [l.a, l.b];
		case 'mem':
			return [l.elem, l.span.lo, l.span.hi].filter((x): x is Side => !!x);
		case 'band':
			return [l.t];
	}
}

/** Plain decimal literals in order of value: one edge between neighbours. */
function valueEdges(all: Side[], uf: UF): { from: string; to: string; strict: boolean }[] {
	const lits = new Map<string, number>();
	for (const s of all) if (s.value !== null) lits.set(s.key, s.value);
	const sorted = [...lits].sort((a, b) => a[1] - b[1]);
	const out: { from: string; to: string; strict: boolean }[] = [];
	for (let i = 1; i < sorted.length; i++)
		if (sorted[i][1] > sorted[i - 1][1])
			out.push({ from: uf.find(sorted[i - 1][0]), to: uf.find(sorted[i][0]), strict: true });
	return out;
}

export interface LayoutInput {
	drawn: { fact: StageFact; line: LineFact }[];
	/** Facts tagged on one object: hung on its mark, and their interval sets drawn as spans. */
	tagged: { fact: StageFact; host: string }[];
	claim: Formula | null;
	lt: LocalType;
	/** Context variables the selected step added, and those it used. */
	addedObjects: Set<string>;
	usedObjects?: Set<string>;
	/** The start of the proof: the statement is the focus, everything counts as touched. */
	start?: boolean;
	memory?: Memory;
}

interface Building {
	type: string;
	uf: UF;
	sides: Map<string, Side>;
	order: string[];
	sources: Map<string, Source[]>;
	tags: Map<string, Source[]>;
	edges: Edge[];
	claimEdges: Edge[];
	spans: { shape: SpanShape; source: Source; elem?: string; tag: boolean }[];
	bands: Map<string, LineBand>;
	witness: Set<string>;
}

/** Lay out one line per ordered type that has drawn facts or a drawable claim. */
export function layoutLines(input: LayoutInput): { axes: Axis[]; memory: Memory } {
	const by = new Map<string, Building>();
	const at = (type: string): Building => {
		let b = by.get(type);
		if (!b) {
			b = {
				type,
				uf: new UF(),
				sides: new Map(),
				order: [],
				sources: new Map(),
				tags: new Map(),
				edges: [],
				claimEdges: [],
				spans: [],
				bands: new Map(),
				witness: new Set()
			};
			by.set(type, b);
		}
		return b;
	};
	const mark = (b: Building, s: Side, source: Source | null) => {
		if (!b.sides.has(s.key)) {
			b.sides.set(s.key, s);
			b.order.push(s.key);
		}
		if (s.bound) b.witness.add(s.key);
		if (source) {
			const l = b.sources.get(s.key) ?? [];
			if (!l.some((x) => x.fvarId === source.fvarId && x.claim === source.claim)) l.push(source);
			b.sources.set(s.key, l);
		}
	};
	const add = (l: LineFact, s: Source, claim: boolean) => {
		const b = at(typeOf(l));
		for (const side of sides(l)) mark(b, side, s);
		if (l.k === 'eq') b.uf.join(l.a.key, l.b.key);
		for (const e of orderEdges(l, s)) (claim ? b.claimEdges : b.edges).push(e);
		if (l.k === 'mem') b.spans.push({ shape: l.span, source: s, elem: l.elem.key, tag: false });
		if (l.k === 'band') {
			const key = `${l.above ? '+' : '-'}${l.label}`;
			const band = b.bands.get(key) ?? { label: l.label, above: l.above, dots: [] };
			band.dots.push({ at: l.t.key, source: s });
			b.bands.set(key, band);
		}
	};

	for (const { fact, line } of input.drawn) add(line, src(fact), false);

	if (input.claim) {
		const { parts } = claimParts(input.claim, input.lt);
		const claimSrc = (text: string): Source => ({
			fvarId: null,
			name: '',
			text,
			added: false,
			claim: true
		});
		for (const p of parts) if (p.fact) add(p.fact, claimSrc(p.node.text), true);
		// what the claim says of its witness alone hangs on it as a tag: `Prime p`
		for (const p of parts) {
			if (p.fact) continue;
			const refs = new Set(
				(input.claim.terms ?? [])
					.filter((t) => t.s >= p.node.s && t.e <= p.node.e)
					.filter((t) => t.k === 'fvar' || t.k === 'bound')
					.map((t) => `${t.k}:${t.ref}`)
			);
			if (refs.size !== 1) continue;
			for (const b of by.values())
				for (const w of b.witness) {
					const side = b.sides.get(w)!;
					if (side.bound && refs.has(`bound:${side.text}`)) {
						const l = b.tags.get(w) ?? [];
						l.push(claimSrc(p.node.text));
						b.tags.set(w, l);
					}
				}
		}
	}

	for (const { fact, host } of input.tagged) {
		for (const b of by.values())
			for (const [key, side] of b.sides)
				if (side.fvar === host) {
					const l = b.tags.get(key) ?? [];
					l.push(src(fact));
					b.tags.set(key, l);
				}
		for (const shape of spansIn(fact.formula, input.lt)) {
			const b = by.get(shape.type);
			if (!b) continue;
			if (shape.lo) mark(b, shape.lo, src(fact));
			if (shape.hi) mark(b, shape.hi, src(fact));
			b.spans.push({ shape, source: src(fact), tag: true });
		}
	}

	const memory: Memory = new Map();
	const axes: Axis[] = [];
	for (const b of by.values()) {
		const axis = place(b, input, input.memory?.get(b.type));
		if (!axis) continue;
		axes.push(axis);
		memory.set(b.type, new Map(axis.marks.map((m) => [m.key, m.rail])));
	}
	return { axes, memory };
}

function place(b: Building, input: LayoutInput, mem: Map<string, number> | undefined): Axis | null {
	const uf = b.uf;
	const reps = [...new Set(b.order.map((k) => uf.find(k)))];
	if (!reps.length) return null;
	const first = new Map(reps.map((r, i) => [r, i]));
	const value = valueEdges([...b.sides.values()], uf).map((e): Edge => ({ ...e, source: 'value' }));
	const norm = (e: Edge): Edge => ({ ...e, from: uf.find(e.from), to: uf.find(e.to) });
	const loop = (e: Edge) => e.from === e.to && !e.strict;
	const granted = [...b.edges.map(norm), ...value].filter((e) => !loop(e));
	let claimEdges = b.claimEdges.map(norm).filter((e) => !loop(e));
	if (cyclic(reps, [...granted, ...claimEdges])) claimEdges = [];
	const all = [...granted, ...claimEdges];

	// columns: longest chain below
	const ins = new Map<string, Edge[]>(reps.map((r) => [r, []]));
	const outs = new Map<string, Edge[]>(reps.map((r) => [r, []]));
	for (const e of all) {
		ins.get(e.to)!.push(e);
		outs.get(e.from)!.push(e);
	}
	const col = new Map<string, number>();
	const colOf = (r: string): number => {
		const c = col.get(r);
		if (c !== undefined) return c;
		let best = 0;
		for (const e of ins.get(r)!) best = Math.max(best, colOf(e.from) + 1);
		col.set(r, best);
		return best;
	};
	reps.forEach(colOf);

	// reachability, for "ordered against"
	const reach = new Map<string, Set<string>>();
	const reachOf = (r: string): Set<string> => {
		let s = reach.get(r);
		if (s) return s;
		s = new Set();
		reach.set(r, s);
		for (const e of outs.get(r)!) {
			s.add(e.to);
			for (const x of reachOf(e.to)) s.add(x);
		}
		return s;
	};
	reps.forEach(reachOf);
	const ordered = (a: string, b2: string) => reachOf(a).has(b2) || reachOf(b2).has(a);

	// the main rail: a longest chain; among equals, the one keeping most marks the last step had on it
	const wasMain = (r: string) =>
		b.order.some((k) => uf.find(k) === r && mem?.get(k) === 0) ? 1 : 0;
	const best = new Map<string, { len: number; score: number; prev: string | null }>();
	const sortedReps = [...reps].sort((a, c) => colOf(a) - colOf(c) || first.get(a)! - first.get(c)!);
	for (const r of sortedReps) {
		let cur = { len: 0, score: wasMain(r), prev: null as string | null };
		for (const e of ins.get(r)!) {
			if (colOf(e.from) + 1 !== colOf(r)) continue;
			const p = best.get(e.from)!;
			const cand = { len: p.len + 1, score: p.score + wasMain(r), prev: e.from };
			if (cand.len > cur.len || (cand.len === cur.len && cand.score > cur.score)) cur = cand;
		}
		best.set(r, cur);
	}
	let end = sortedReps[0];
	for (const r of sortedReps) {
		const a = best.get(r)!;
		const e = best.get(end)!;
		if (a.len > e.len || (a.len === e.len && a.score > e.score)) end = r;
	}
	const rail = new Map<string, number>();
	for (let r: string | null = end; r; r = best.get(r)!.prev) rail.set(r, 0);

	// off the main rail: the main-rail marks just below and just above (either may be missing)
	const main0 = reps.filter((r) => rail.get(r) === 0);
	const boundsOf = (r: string) => {
		let lo: string | undefined;
		let hi: string | undefined;
		for (const m of main0) {
			if (reachOf(m).has(r) && (!lo || colOf(m) > colOf(lo))) lo = m;
			if (reachOf(r).has(m) && (!hi || colOf(m) < colOf(hi))) hi = m;
		}
		return { lo, hi };
	};

	// the focus: what the selected step used or added, and the claim (everything at the start)
	const sourcesOf = (r: string) =>
		b.order.filter((k) => uf.find(k) === r).flatMap((k) => b.sources.get(k) ?? []);
	const fvarOf = (r: string) =>
		b.order.map((k) => b.sides.get(k)!).find((s) => uf.find(s.key) === r && s.fvar)?.fvar;
	const touched = (r: string) => {
		if (input.start) return true;
		const f = fvarOf(r);
		if (f && (input.addedObjects.has(f) || input.usedObjects?.has(f))) return true;
		return sourcesOf(r).some((s) => s.claim || s.added || s.used);
	};

	// bars: marks with a bound on the main rail, one bar per row, the marks on a bar ordered
	// among themselves; then rails for marks with no known order to the main rail at all.
	// Marks the step touches come first, so that hiding the others leaves no gap.
	const rest = sortedReps.filter((r) => !rail.has(r));
	const bounded = (r: string) => {
		const { lo, hi } = boundsOf(r);
		return !!(lo || hi);
	};
	const order = [
		...rest.filter((r) => touched(r) && bounded(r)),
		...rest.filter((r) => !touched(r) && bounded(r)),
		...rest.filter((r) => touched(r) && !bounded(r)),
		...rest.filter((r) => !touched(r) && !bounded(r))
	];
	const rows: { free: boolean; marks: string[] }[] = [];
	for (const r of order) {
		const free = !bounded(r);
		const prefer = b.order
			.filter((k) => uf.find(k) === r)
			.map((k) => mem?.get(k))
			.find((x) => x !== undefined && x > 0);
		const fits = (i: number) =>
			rows[i].free === free &&
			touched(rows[i].marks[0]) === touched(r) &&
			rows[i].marks.every((o) => ordered(o, r));
		let at = prefer !== undefined && prefer - 1 < rows.length && fits(prefer - 1) ? prefer - 1 : -1;
		if (at < 0) at = rows.findIndex((_, i) => fits(i));
		if (at < 0) {
			rows.push({ free, marks: [] });
			at = rows.length - 1;
		}
		rows[at].marks.push(r);
		rail.set(r, at + 1);
	}
	const rails = rows.length + 1;

	const labels = new Map<string, Side[]>();
	for (const k of b.order) {
		const r = uf.find(k);
		labels.set(r, [...(labels.get(r) ?? []), b.sides.get(k)!]);
	}
	const marks: LineMark[] = reps.map((r) => {
		const ls = labels.get(r)!;
		const sources = sourcesOf(r);
		const fvar = ls.find((s) => s.fvar)?.fvar;
		const granted = sources.filter((s) => !s.claim);
		const on = rail.get(r)!;
		return {
			key: r,
			labels: ls,
			x: colOf(r),
			col: colOf(r),
			rail: on,
			fvar,
			// one rule: what only the claim names is dashed gold (`p'.2` of an `∃ p'`, too)
			witness:
				ls.every((s) => b.witness.has(s.key)) ||
				(!fvar &&
					ls.every((s) => s.value === null) &&
					sources.length > 0 &&
					sources.every((s) => s.claim)),
			literal: ls.some((s) => s.value !== null),
			added:
				(!!fvar && input.addedObjects.has(fvar)) ||
				(granted.length > 0 && granted.every((s) => s.added)),
			touched: touched(r),
			hidden: on > 0 && !touched(r),
			sources,
			tags: b.order.filter((k) => uf.find(k) === r).flatMap((k) => b.tags.get(k) ?? [])
		};
	});
	marks.sort((a, c) => a.rail - c.rail || a.x - c.x);

	const pair = (e: Edge) => `${e.from}\u0001${e.to}`;
	const direct = new Map<string, Edge[]>();
	for (const e of all) direct.set(pair(e), [...(direct.get(pair(e)) ?? []), e]);
	const signOf = (from: string, to: string): LineSign | null => {
		const es = direct.get(`${from}\u0001${to}`);
		if (!es?.length) return null;
		const facts = es.filter((e) => e.source !== 'value');
		const sources = facts.map((e) => e.source as Source);
		const shown = sources.some((s) => !s.claim)
			? facts.filter((e) => !(e.source as Source).claim)
			: facts;
		return {
			from,
			to,
			strict: (shown.length ? shown : es).some((e) => e.strict),
			rail: rail.get(from)!,
			byValue: facts.length === 0,
			claim: sources.length > 0 && sources.every((s) => s.claim),
			sources: dedupe(sources)
		};
	};
	const signs: LineSign[] = [];
	for (let n = 0; n < rails; n++) {
		const on = marks.filter((m) => m.rail === n);
		for (let i = 1; i < on.length; i++) {
			const s = signOf(on[i - 1].key, on[i].key);
			if (s) signs.push(s);
		}
	}

	const bars: LineBar[] = rows.map((row, i) => {
		const ms = [...row.marks].sort((a, c) => colOf(a) - colOf(c));
		const first = ms[0];
		const last = ms[ms.length - 1];
		const lo = row.free ? undefined : boundsOf(first).lo;
		const hi = row.free ? undefined : boundsOf(last).hi;
		const end = (from: string | undefined, to: string | undefined): BarEnd | undefined => {
			if (!from || !to) return undefined;
			const s = signOf(from, to);
			return { mark: from === first ? to : from, sign: s };
		};
		return {
			rail: i + 1,
			free: row.free,
			hidden: !touched(first),
			marks: ms,
			lo: end(lo, first),
			hi: end(last, hi)
		};
	});

	const spans: LineSpan[] = b.spans.map((s) => ({
		text: s.shape.text,
		lo: s.shape.lo ? uf.find(s.shape.lo.key) : undefined,
		hi: s.shape.hi ? uf.find(s.shape.hi.key) : undefined,
		loOpen: s.shape.loOpen,
		hiOpen: s.shape.hiOpen,
		source: s.source,
		elem: s.elem ? uf.find(s.elem) : undefined,
		tag: s.tag
	}));
	const bands = [...b.bands.values()]
		.map((band) => ({ ...band, dots: band.dots.map((d) => ({ ...d, at: uf.find(d.at) })) }))
		.sort((a, c) => Number(c.above) - Number(a.above));

	const width = Math.max(...marks.map((m) => m.x)) + 1;
	return {
		type: b.type,
		marks,
		signs,
		bars,
		spans,
		bands,
		rails,
		width,
		literal: marks.some((m) => m.literal),
		claim: marks.some((m) => m.sources.some((s) => s.claim))
	};
}

function dedupe(s: Source[]): Source[] {
	const out: Source[] = [];
	for (const x of s)
		if (!out.some((y) => y.fvarId === x.fvarId && y.claim === x.claim && y.text === x.text))
			out.push(x);
	return out;
}
