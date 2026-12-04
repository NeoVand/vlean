/**
 * The board: where things stand after a row. Granted (the context, as Lean
 * displays it in that goal) and To show (the target), read from the goal
 * records the extractor saved, never reconstructed.
 */
import { tacticEffect } from './effect';
import { goalTerms, type FileIndex, type Local } from './file';
import { indexOf } from './model';
import type { Goal } from './schema';
import type { Formula, ProofModel, Row } from './types';

export interface BoardFact {
	fvarId: string;
	name: string;
	type: Formula;
	value?: string;
	/** The selected step's term holds it. */
	used: boolean;
	/** The selected step's own text names it, per Lean's record (`namedFVars`). */
	named: boolean;
	/** The selected step added it. */
	added: boolean;
}

export interface BoardGoal {
	key: string;
	tag?: string;
	target: Formula;
	objects: BoardFact[];
	facts: BoardFact[];
	instances: number;
}

export interface Board {
	row: Row | null;
	/** The state after the row: one goal per produced goal; the closed goal if it closed one. */
	goals: BoardGoal[];
	/** The row closed the goal it worked on. */
	closed: boolean;
	/** Other goals still open after the row. */
	open: { tag?: string; target: string }[];
}

function goalOf(
	key: string,
	tag: string | undefined,
	target: Formula,
	locals: Local[],
	used: Set<string>,
	added: (l: Local) => boolean,
	names: ReadonlySet<string> = new Set()
): BoardGoal {
	const fact = (l: Local): BoardFact => ({
		fvarId: l.fvarId,
		name: l.name,
		type: { text: l.type, terms: l.terms },
		value: l.value,
		used: used.has(l.fvarId),
		named: names.has(l.fvarId),
		added: added(l)
	});
	return {
		key,
		tag,
		target,
		objects: locals.filter((l) => !l.isProp && !l.isInst).map(fact),
		facts: locals.filter((l) => l.isProp && !l.isInst).map(fact),
		instances: locals.filter((l) => l.isInst).length
	};
}

function plainGoal(f: FileIndex, key: string, g: Goal): BoardGoal {
	return goalOf(
		key,
		g.caseTag,
		{ text: g.type, terms: goalTerms(g) },
		f.goalLocals(g),
		new Set(),
		() => false
	);
}

/** The state at the start of the proof: the givens and the conclusion. */
export function boardAtStart(model: ProofModel): Board {
	const f = indexOf(model.data);
	const board: Board = { row: null, goals: [], closed: false, open: [] };
	const st = model.start;
	if (st?.goal) {
		const g = f.goal(st.goal);
		if (g) board.goals.push(plainGoal(f, st.goal, g));
	} else if (st?.term !== undefined) {
		const t = f.terms.get(st.term);
		if (t)
			board.goals.push(
				goalOf(
					`e${t.id}`,
					undefined,
					{ text: t.expectedType ?? t.type },
					f.termLocals(t),
					new Set(),
					() => false
				)
			);
	}
	return board;
}

export function boardAfter(model: ProofModel, row: Row | null): Board {
	if (!row) return boardAtStart(model);
	const f = indexOf(model.data);
	const board: Board = { row, goals: [], closed: false, open: [] };

	if (row.origin === 'term' || (row.origin === 'branch' && row.stateTerm !== undefined)) {
		const t = f.terms.get(row.stateTerm ?? row.stepId ?? -1);
		if (!t) return board;
		const own = row.stepId !== undefined ? f.terms.get(row.stepId) : undefined;
		const before = new Set(own && own !== t ? own.ctx : t.ctx);
		const used = new Set(row.usedFVars ?? []);
		board.goals.push(
			goalOf(
				`e${t.id}`,
				undefined,
				{ text: t.expectedType ?? t.type },
				f.termLocals(t),
				used,
				(l) => !before.has(l.fvarId),
				// the record has no names for term steps: what the term holds counts as named
				used
			)
		);
		board.closed = row.role === 'step' && row.closes && row.children.length === 0;
		return board;
	}

	// Headers and side proofs: the goal the block works on.
	if (row.role !== 'step' || row.stepId === undefined) {
		const g = row.goal ? f.goal(row.goal) : undefined;
		if (g && row.goal) board.goals.push(plainGoal(f, row.goal, g));
		return board;
	}

	const s = f.tactics.get(row.stepId);
	if (!s) return board;
	const eff = tacticEffect(f, s);
	const used = new Set(eff.used.map((l) => l.fvarId));
	// What the step's text names, inner blocks included, as `used` includes them.
	const names = new Set<string>();
	for (const id of [row.stepId, ...(row.merged ?? [])])
		for (const h of (f.tactics.get(id)?.namedFVars as string[] | undefined) ?? []) names.add(h);
	const beforeIds = new Set(eff.before?.hyps ?? []);
	const producedKeys = new Set(s.produced);
	if (eff.produced.length) {
		for (const p of eff.produced) {
			board.goals.push(
				goalOf(
					p.key,
					p.goal.caseTag,
					p.target.text === p.goal.type ? { ...p.target, terms: goalTerms(p.goal) } : p.target,
					f.goalLocals(p.goal),
					used,
					(l) => !beforeIds.has(l.fvarId),
					names
				)
			);
		}
	} else if (eff.before && eff.beforeKey) {
		board.goals.push(
			goalOf(
				eff.beforeKey,
				eff.before.caseTag,
				{ text: eff.before.type, terms: goalTerms(eff.before) },
				eff.beforeLocals,
				used,
				() => false,
				names
			)
		);
		board.closed = eff.closes;
	}
	const seen = new Set<string>();
	for (const key of s.goalsAfter) {
		if (producedKeys.has(key)) continue;
		const g = f.goal(key);
		if (!g || seen.has(g.mvarId)) continue;
		seen.add(g.mvarId);
		board.open.push({ tag: g.caseTag, target: g.type });
	}
	return board;
}
