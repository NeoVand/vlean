/**
 * Measured effects: what a step did to the goals, read from the data.
 */
import type { FileIndex, Local } from './file';
import type { Goal, Range, TacticStep } from './schema';
import type { FactLine, Formula } from './types';

export interface ProducedGoal {
	key: string;
	goal: Goal;
	added: FactLine[];
	removed: Local[];
	instancesAdded: number;
	targetChanged: boolean;
	target: Formula;
}

export interface Effect {
	beforeKey?: string;
	before?: Goal;
	beforeLocals: Local[];
	produced: ProducedGoal[];
	closes: boolean;
	/** Locals the proof term read (all of them, objects included). */
	used: Local[];
	constants: string[];
	headKind?: string;
	head?: string;
}

export function tacticEffect(f: FileIndex, s: TacticStep): Effect {
	const beforeKey = s.assigned.length ? f.keyFor(s.goalsBefore, s.assigned[0]) : s.goalsBefore[0];
	const before = beforeKey ? f.goal(beforeKey) : undefined;
	const beforeLocals = before ? f.goalLocals(before) : [];
	const beforeIds = new Set(before?.hyps ?? []);
	const diff = f.diff(s.diff);
	const produced: ProducedGoal[] = [];
	for (const key of s.produced) {
		const goal = f.goal(key);
		if (!goal) continue;
		const locals = f.goalLocals(goal);
		const ids = new Set(goal.hyps);
		const after = diff?.after.find((d) => d.mvarId === goal.mvarId);
		const addedLocals = locals.filter((l) => !beforeIds.has(l.fvarId));
		const added: FactLine[] = [];
		let instancesAdded = 0;
		for (const l of addedLocals) {
			if (l.isInst) {
				instancesAdded++;
				continue;
			}
			// a link matched by name only (the infoview's heuristic) is not drawn: Lean's term does not say it
			const rep = s.replaces.find((r) => r.newFVar === l.fvarId && !r.heuristic);
			const dh = after?.hyps.find((h) => h.fvarIds.includes(l.fvarId));
			// "changed" is for a fact that keeps its name; one with a new name was made from the other
			const old = rep ? f.hyp(rep.oldFVar)?.userName : undefined;
			added.push({
				name: l.name,
				type: { text: l.type, spans: dh?.spans.filter(visibleSpan) },
				value: l.value,
				isProp: l.isProp,
				replaces: old === l.name ? old : undefined,
				madeFrom: old !== undefined && old !== l.name ? old : undefined,
				heuristic: rep && old === l.name ? rep.heuristic : undefined
			});
		}
		const removed = beforeLocals.filter((l) => !ids.has(l.fvarId));
		produced.push({
			key,
			goal,
			added,
			removed,
			instancesAdded,
			targetChanged: !before || before.type !== goal.type,
			target: { text: goal.type, spans: after?.spans.filter(visibleSpan) }
		});
	}
	const used = new Map<string, Local>();
	const constants = new Set<string>();
	let headKind: string | undefined;
	let head: string | undefined;
	for (const ai of s.anatomy) {
		const a = f.anatomy(ai);
		if (!a) continue;
		if (headKind === undefined) {
			headKind = a.headKind;
			head = a.head;
		}
		for (const c of a.constants) constants.add(f.constantName(c));
		for (const id of a.usedFVars) {
			const l = beforeLocals.find((x) => x.fvarId === id);
			if (l) used.set(id, l);
		}
	}
	return {
		beforeKey,
		before,
		beforeLocals,
		produced,
		closes: s.assigned.length > 0 && s.produced.length === 0,
		used: [...used.values()],
		constants: [...constants],
		headKind,
		head
	};
}

/** Lean's diff marks changed, inserted and deleted parts; the after-state shows the first two. */
export function visibleSpan(s: { tag: string }): boolean {
	return s.tag === 'wasChanged' || s.tag === 'wasInserted';
}

/** The source of `r` with the ranges in `holes` cut out (replaced by `…`). */
export function ownText(f: FileIndex, r: Range | null, holes: (Range | null)[]): string {
	if (!r) return '';
	const cuts = holes
		.filter(
			(h): h is Range => !!h && h[2] >= r[2] && h[5] <= r[5] && !(h[2] === r[2] && h[5] === r[5])
		)
		.sort((a, b) => a[2] - b[2]);
	let out = '';
	let at = r[2];
	for (const h of cuts) {
		if (h[2] < at) continue;
		out += f.text([0, 0, at, 0, 0, h[2]]) + '…';
		at = h[5];
	}
	out += f.text([0, 0, at, 0, 0, r[5]]);
	// Adjacent holes separated only by whitespace or `;` read as one.
	return out.replace(/…(?:[\s;]*…)+/g, '…');
}
