/**
 * The board: where things stand after a row. Granted (the context, as Lean
 * displays it in that goal) and To show (the target), read from the goal
 * records the extractor saved, never reconstructed.
 */
import { tacticEffect, visibleSpan } from './effect';
import { wasOf } from './was';
import { goalTerms, type FileIndex, type Local } from './file';
import { indexOf } from './model';
import type { Chain, StepState } from './chain';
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
	/** The selected step changed it (its type has the changed parts marked, and what it was). */
	changed?: boolean;
	/** The step made it, under a new name, from this fact (Lean's `replaces`; defect 93). */
	from?: string;
	/**
	 * An instance argument that is a proposition (`[Fact (Nat.Prime p)]`): a
	 * condition, drawn in Lean's text without the name Lean made for it.
	 */
	inst?: boolean;
}

/**
 * Granted lines as drawn: objects one step added that share a type are one
 * line, written as the step's sentence writes them (`a b c d : ℕ`;
 * design/polish.md, defect 32). `also` holds the others, in order.
 */
export function joinAdded(
	list: BoardFact[],
	alone: (l: BoardFact) => boolean = () => false
): { l: BoardFact; also: BoardFact[] }[] {
	const out: { l: BoardFact; also: BoardFact[] }[] = [];
	const same = (a: BoardFact, b: BoardFact) =>
		a.type.text === b.type.text && a.used === b.used && a.named === b.named;
	for (const l of list) {
		const last = out[out.length - 1];
		if (last && l.added && last.l.added && !alone(l) && !alone(last.l) && same(last.l, l))
			last.also.push(l);
		else out.push({ l, also: [] });
	}
	return out;
}

export interface BoardGoal {
	key: string;
	tag?: string;
	target: Formula;
	objects: BoardFact[];
	facts: BoardFact[];
	instances: number;
	/** What the step took away from the context (not what it changed): design/what-a-step-does.md. */
	gone?: BoardFact[];
}

export interface Board {
	row: Row | null;
	/** The state after the row: one goal per produced goal; the closed goal if it closed one. */
	goals: BoardGoal[];
	/** The row closed the goal it worked on. */
	closed: boolean;
	/** Other goals still open after the row. */
	open: { tag?: string; target: string }[];
	/**
	 * Set when the board is at a state inside the row (a line of its chain):
	 * the recorded step, and its source as written (the rule the state follows).
	 */
	at?: { state: StepState; text: string; place?: RulePlace };
}

/**
 * Which rule of its chain a state follows (or, before the first, precedes):
 * counted in the chain, so a rule written twice is told apart.
 */
export interface RulePlace {
	/** The rule's number in the chain, from 1. */
	k: number;
	/** How many rules the chain has. */
	of: number;
	source: Chain['source'];
	/** The hypothesis the chain rewrites, when it is one. */
	hyp?: string;
}

/** Where a state stands in the row's chains: the rule it follows, counted. */
export function placeOf(row: Row, at: StepState): RulePlace | undefined {
	for (const c of row.chains ?? []) {
		const i = c.lines.findIndex((l) => l.state?.step === at.step && l.state.side === at.side);
		if (i < 0) continue;
		return {
			k: at.side === 'before' ? 1 : i,
			of: c.reasons.length,
			source: c.source,
			hyp: c.what.k === 'hyp' ? c.what.name : undefined
		};
	}
	return undefined;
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
		added: added(l),
		...(l.isInst ? { inst: true } : {})
	});
	// an instance argument that is a proposition is a condition (a fact), not counted among instances
	return {
		key,
		tag,
		target,
		objects: locals.filter((l) => !l.isProp && !l.isInst).map(fact),
		facts: locals.filter((l) => l.isProp).map(fact),
		instances: locals.filter((l) => l.isInst && !l.isProp).length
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
		const text = t.expectedType ?? t.type;
		board.goals.push(
			goalOf(
				`e${t.id}`,
				undefined,
				// typed when the row carries the same statement with its pieces (a `calc` link)
				row.target?.text === text ? row.target : { text },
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
		const diff = f.diff(s.diff);
		const beforeGoal = diff?.before.find((d) => d.mvarId === eff.before?.mvarId);
		for (const p of eff.produced) {
			const afterGoal = diff?.after.find((d) => d.mvarId === p.goal.mvarId);
			const target: Formula =
				p.target.text === p.goal.type ? { ...p.target, terms: goalTerms(p.goal) } : p.target;
			if (beforeGoal && afterGoal && p.targetChanged) target.was = wasOf(beforeGoal, afterGoal);
			const g = goalOf(
				p.key,
				p.goal.caseTag,
				target,
				f.goalLocals(p.goal),
				used,
				(l) => !beforeIds.has(l.fvarId),
				names
			);
			// what changed: a fact Lean's diff marks, paired with what it was by its own record
			// (the same hypothesis, or `replaces`); one matched by name only says so
			const replaced = new Set<string>();
			for (const fact of [...g.objects, ...g.facts]) {
				const now = afterGoal?.hyps.find((h) => h.fvarIds.includes(fact.fvarId));
				const found = s.replaces.find((r) => r.newFVar === fact.fvarId);
				// "changed" is for a fact that keeps its name: one made from another under a new name
				// is added, and the other, if the step took it away, is gone (defect 93)
				const rep =
					found && eff.beforeLocals.find((l) => l.fvarId === found.oldFVar)?.name === fact.name
						? found
						: undefined;
				if (found && !rep) {
					fact.from = eff.beforeLocals.find((l) => l.fvarId === found.oldFVar)?.name;
					continue;
				}
				const old = rep
					? beforeGoal?.hyps.find((h) => h.fvarIds.includes(rep.oldFVar))
					: beforeGoal?.hyps.find((h) => h.fvarIds.includes(fact.fvarId));
				if (rep) replaced.add(rep.oldFVar);
				if (!now || !old) continue;
				const was = wasOf(
					old,
					now,
					!rep ? 'diff' : rep.heuristic || rep.basis === 'sameName' ? 'sameName' : 'term'
				);
				if (!was) continue;
				fact.type = { ...fact.type, spans: now.spans.filter(visibleSpan), was };
				// a fact the step changed is not a new one
				fact.added = false;
				fact.changed = true;
			}
			g.gone = p.removed
				.filter((l) => !l.isInst && !replaced.has(l.fvarId))
				.map((l) => ({
					fvarId: l.fvarId,
					name: l.name,
					type: { text: l.type, terms: l.terms },
					used: used.has(l.fvarId),
					named: names.has(l.fvarId),
					added: false
				}));
			board.goals.push(g);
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

/**
 * The board at a state inside a row: before or after one recorded step under
 * it (a rule of a rewrite, for now). Read from that step's own goals; the
 * row stays the row the state belongs to.
 */
export function boardAtStep(model: ProofModel, row: Row, at: StepState): Board {
	const f = indexOf(model.data);
	const text = f
		.text(f.tactics.get(at.step)?.range ?? f.terms.get(at.step)?.range ?? null)
		.trim()
		.replace(/,$/, '')
		.trim();
	const board: Board = {
		row,
		goals: [],
		closed: false,
		open: [],
		at: { state: at, text, place: placeOf(row, at) }
	};
	const s = f.tactics.get(at.step);
	if (!s) {
		const t = f.terms.get(at.step);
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
		return board;
	}
	const before = s.goalsBefore.map((k) => [k, f.goal(k)] as const);
	const keys = at.side === 'before' ? s.goalsBefore : s.goalsAfter;
	const beforeIds = new Set(before.flatMap(([, g]) => g?.hyps ?? []));
	const names = new Set((s.namedFVars as string[] | undefined) ?? []);
	const [first, ...rest] = keys.flatMap((k) => {
		const g = f.goal(k);
		return g ? [[k, g] as const] : [];
	});
	if (first) {
		const [k, g] = first;
		board.goals.push(
			goalOf(
				k,
				g.caseTag,
				{ text: g.type, terms: goalTerms(g) },
				f.goalLocals(g),
				new Set(),
				(l) => at.side === 'after' && !beforeIds.has(l.fvarId),
				at.side === 'after' ? names : new Set()
			)
		);
	} else if (at.side === 'after' && before[0]?.[1]) {
		// the step closed the goal it worked on
		const [k, g] = before[0];
		board.goals.push(plainGoal(f, k, g));
		board.closed = true;
	}
	for (const [, g] of rest) board.open.push({ tag: g.caseTag, target: g.type });
	return board;
}
