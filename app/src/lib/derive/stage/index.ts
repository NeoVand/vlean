/**
 * The stage: a function from a proof state to a drawing. Every granted fact is
 * sorted into exactly one of three places, by fixed rules shared by every part
 * of the stage (the cast, the line, and later sets and maps):
 *
 * - drawn: a rule of a part turns it into marks;
 * - tagged: no rule draws it, it is not quantified, and it mentions exactly
 *   one object (types and instances not counted): it hangs on that object;
 * - listed: everything else (quantified facts, facts about several objects or
 *   none, facts on a line whose granted order has a cycle).
 *
 * A part adds a drawing by giving a reader (fact → its drawing, or null) and a
 * plan (which of the readable facts it really draws).
 */
import type { BoardFact, BoardGoal } from '../state';
import type { Formula } from '../types';
import { layoutLines, planLines, type Axis, type Memory, type StageFact } from './layout';
import { lineFact, type LineFact } from './line';
import { planSets, type SetsPicture } from './sets';
import { groupOf, mentions, quantified, rootOf, treeOf, type Group, type Local } from './read';

export type {
	Axis,
	LineMark,
	LineSign,
	LineBar,
	BarEnd,
	LineSpan,
	LineBand,
	Memory,
	Source
} from './layout';
export type { Group } from './read';
export type { SetsPicture, SetShape, SetRegion, SetDot, SetArrow, SetMap } from './sets';

export type Place = { k: 'drawn' } | { k: 'tagged'; host: string } | { k: 'listed' };

export interface CastObject {
	object: BoardFact;
	/** Facts that mention this object and no other (not quantified). */
	tags: BoardFact[];
}

export interface Cast {
	groups: { group: Group; items: CastObject[] }[];
	/** Facts that mention several objects. */
	between: { fact: BoardFact; objects: string[] }[];
	/** Quantified facts, and facts that mention no object. */
	others: BoardFact[];
}

export interface Stage {
	places: Map<string, Place>;
	counts: { drawn: string[]; tagged: string[]; listed: string[] };
	axes: Axis[];
	/** Part 3: sets and maps (null when nothing of it applies). */
	sets: SetsPicture | null;
	/** Facts not drawn because the order facts of their type contain a cycle. */
	cycle: Set<string>;
	cast: Cast;
	memory: Memory;
}

export const GROUP_ORDER: Group[] = ['types', 'numbers', 'functions', 'sets', 'other'];

function objectIds(goal: BoardGoal): { objects: Set<string>; types: Set<string> } {
	const types = new Set<string>();
	for (const o of goal.objects)
		if (groupOf(asLocal(o, false), new Set()) === 'types') types.add(o.fvarId);
	const objects = new Set(goal.objects.map((o) => o.fvarId).filter((id) => !types.has(id)));
	return { objects, types };
}

function asLocal(l: BoardFact, isProp: boolean): Local {
	return { ...l, isProp };
}

function isQuantified(f: Formula): boolean {
	const t = treeOf(f);
	return quantified(t ? rootOf(t) : null);
}

/** The cast: the granted side arranged by object (works for every proof). */
export function castOf(goal: BoardGoal): Cast {
	const { objects, types } = objectIds(goal);
	const groups = new Map<Group, CastObject[]>();
	const byId = new Map<string, CastObject>();
	for (const o of goal.objects) {
		const g = groupOf(asLocal(o, false), types);
		const item: CastObject = { object: o, tags: [] };
		byId.set(o.fvarId, item);
		groups.set(g, [...(groups.get(g) ?? []), item]);
	}
	const between: Cast['between'] = [];
	const others: BoardFact[] = [];
	for (const f of goal.facts) {
		const ms = mentions(f.type, objects);
		if (isQuantified(f.type) || ms.length === 0) others.push(f);
		else if (ms.length === 1) byId.get(ms[0])!.tags.push(f);
		else between.push({ fact: f, objects: ms });
	}
	return {
		groups: GROUP_ORDER.filter((g) => groups.has(g)).map((g) => ({
			group: g,
			items: groups.get(g)!
		})),
		between,
		others
	};
}

function stageFact(f: BoardFact): StageFact {
	return { fvarId: f.fvarId, name: f.name, formula: f.type, added: f.added, used: f.used };
}

/**
 * The stage of one goal; `memory` is the rails of the step before (for
 * stability); `start`: the state at the start of the proof, whose focus is
 * the whole statement.
 */
export function stageOf(goal: BoardGoal, memory?: Memory, start = false): Stage {
	const { objects } = objectIds(goal);
	const locals = new Map(goal.objects.map((o) => [o.fvarId, o.type]));
	const lt = (id: string) => locals.get(id);
	const claim = goal.target.terms?.length ? goal.target : null;

	const candidates: { fact: StageFact; line: LineFact }[] = [];
	for (const f of goal.facts) {
		const line = lineFact(f.type, lt);
		if (line) candidates.push({ fact: stageFact(f), line });
	}
	const plan = planLines(candidates, claim, lt);
	const sets = planSets({
		objects: goal.objects.map((o) => ({
			fvarId: o.fvarId,
			name: o.name,
			type: o.type,
			added: o.added,
			used: o.used
		})),
		facts: goal.facts.filter((f) => !plan.drawn.has(f.fvarId)).map(stageFact),
		claim,
		lt,
		start
	});

	const places = new Map<string, Place>();
	const counts: Stage['counts'] = { drawn: [], tagged: [], listed: [] };
	for (const f of goal.facts) {
		let p: Place;
		if (plan.drawn.has(f.fvarId) || sets.drawn.has(f.fvarId)) p = { k: 'drawn' };
		else if (plan.cycle.has(f.fvarId) || isQuantified(f.type)) p = { k: 'listed' };
		else {
			const ms = mentions(f.type, objects);
			p = ms.length === 1 ? { k: 'tagged', host: ms[0] } : { k: 'listed' };
		}
		places.set(f.fvarId, p);
		counts[p.k].push(f.fvarId);
	}

	const { axes, memory: next } = layoutLines({
		drawn: candidates.filter((c) => plan.drawn.has(c.fact.fvarId)),
		tagged: goal.facts
			.filter((f) => places.get(f.fvarId)?.k === 'tagged')
			.map((f) => ({
				fact: stageFact(f),
				host: (places.get(f.fvarId) as { host: string }).host
			})),
		claim,
		lt,
		addedObjects: new Set(goal.objects.filter((o) => o.added).map((o) => o.fvarId)),
		usedObjects: new Set(goal.objects.filter((o) => o.used).map((o) => o.fvarId)),
		start,
		memory
	});
	return {
		places,
		counts,
		axes,
		sets: sets.picture,
		cycle: plan.cycle,
		cast: castOf(goal),
		memory: next
	};
}

/** Rails seen on a board's goals, merged (the first goal's wins). */
/**
 * How much of a stage shows (design/polish.md, defect 30): a panel when
 * something is drawn or tagged, one plain line when facts are only listed,
 * nothing when all three counts are zero.
 */
export function stageLook(stage: Stage): 'panel' | 'line' | 'none' {
	const { drawn, tagged, listed } = stage.counts;
	if (stage.axes.length || stage.sets || drawn.length || tagged.length) return 'panel';
	return listed.length ? 'line' : 'none';
}

export function memoryOf(stages: Stage[]): Memory {
	const out: Memory = new Map();
	for (const s of stages)
		for (const [type, m] of s.memory) {
			const into = out.get(type) ?? new Map<string, number>();
			for (const [k, r] of m) if (!into.has(k)) into.set(k, r);
			out.set(type, into);
		}
	return out;
}

/**
 * Which lines of the cast to show within a budget of lines, so that the cast
 * never takes more room than the list in Lean's order it replaces (which shows
 * `budget` lines). The used and added first, then the latest; a fact under an
 * object brings its object, and a group its name (which sits at the right of its first line, and costs a little).
 */
export function castShown(cast: Cast, order: BoardFact[], budget: number): Set<string> {
	const host = new Map<string, string>();
	const groupOf = new Map<string, string>();
	const tagged = new Set<string>();
	for (const g of cast.groups)
		for (const i of g.items) {
			groupOf.set(i.object.fvarId, g.group);
			if (i.tags.length) tagged.add(i.object.fvarId);
			for (const t of i.tags) {
				host.set(t.fvarId, i.object.fvarId);
				groupOf.set(t.fvarId, g.group);
			}
		}
	for (const b of cast.between) groupOf.set(b.fact.fvarId, 'between');
	for (const f of cast.others) groupOf.set(f.fvarId, 'others');
	const objects = new Set(cast.groups.flatMap((g) => g.items.map((i) => i.object.fvarId)));
	const LINE = 1;
	const TAG = 0.85;
	/** An object without facts of its own shares its line with others. */
	const CHIP = 0.5;
	const HEADING = 0.4;
	const shown = new Set<string>();
	const heads = new Set<string>();
	let used = 0;
	const cost = (id: string): number => {
		if (shown.has(id)) return 0;
		let c = host.has(id) ? TAG : objects.has(id) && !tagged.has(id) ? CHIP : LINE;
		const g = groupOf.get(id);
		if (g && !heads.has(g)) c += HEADING;
		const h = host.get(id);
		if (h && !shown.has(h)) c += LINE;
		return c;
	};
	const take = (id: string) => {
		shown.add(id);
		const g = groupOf.get(id);
		if (g) heads.add(g);
		const h = host.get(id);
		if (h) shown.add(h);
	};
	const first = order.filter((l) => l.used || l.added);
	const rest = [...order].reverse().filter((l) => !l.used && !l.added);
	for (const l of [...first, ...rest]) {
		const c = cost(l.fvarId);
		if (used + c > budget) continue;
		used += c;
		take(l.fvarId);
	}
	return shown;
}
