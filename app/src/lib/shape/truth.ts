/**
 * The picture tells the truth (a guard): every box of "What is known" is a hypothesis of
 * Lean's context at its row, with that name and that statement, and one marked "Proved
 * here" is new in the context after its step; every box of "What is left to prove" is a
 * goal Lean has there, and a claim's name is a hypothesis Lean makes with that statement.
 * Checked against Lean's record of the steps' goals and contexts, never against words.
 */
import { indexOf } from '#lib/derive/model.js';
import type { ProofModel } from '#lib/derive/index.js';
import type { Moves } from './moves';

export interface Untrue {
	row: string;
	box: string;
	kind: 'known' | 'proved' | 'goal' | 'claim' | 'claim name';
	what: string;
}

const flat = (s: string) => s.replace(/\s+/gu, '');

export function untrueBoxes(model: ProofModel, moves: Moves): Untrue[] {
	const f = indexOf(model.data);
	type Ctx = Set<string>; // "name|type" and "|type"
	const ctxOf = (keys: string[]): Ctx => {
		const out: Ctx = new Set();
		for (const k of keys) {
			const g = f.goal(k);
			if (!g) continue;
			for (const l of f.goalLocals(g)) {
				out.add(`#${l.fvarId}`);
				out.add(`${l.name}|${flat(l.type)}#${l.fvarId}`);
				out.add(`${l.name}|${flat(l.type)}`);
				out.add(`|${flat(l.type)}`);
			}
		}
		return out;
	};
	const stepOf = (i: number) => {
		const r = moves.rows[i]?.row;
		return r?.origin === 'tactic' && r.stepId !== undefined ? f.tactics.get(r.stepId) : undefined;
	};
	const out: Untrue[] = [];
	// the hypotheses Lean has at a row and after it (at any later step of the proof)
	const later: Ctx[] = [];
	let acc: Ctx = new Set();
	const goalKeysLater: Set<string>[] = [];
	let keys = new Set<string>();
	for (let i = moves.rows.length - 1; i >= 0; i--) {
		const s = i === 0 ? undefined : stepOf(i);
		const here =
			i === 0 && model.start?.goal
				? [model.start.goal]
				: s
					? [...s.goalsBefore, ...s.goalsAfter]
					: [];
		acc = new Set([...acc, ...ctxOf(here)]);
		keys = new Set([...keys, ...(s ? s.goalsBefore : here)]);
		later[i] = acc;
		goalKeysLater[i] = keys;
	}
	moves.rows.forEach((mr, i) => {
		const s = i === 0 ? undefined : stepOf(i);
		const rowId = mr.row?.id ?? 'start';
		// a term row, or the start of a proof written as a term: Lean's record there is the
		// term's, not checked here
		if (i > 0 ? !s : !model.start?.goal) return;
		const before = s ? ctxOf(s.goalsBefore) : new Set<string>();
		// just after the step: its goals after, and the next step's goals before (a step that closes)
		// just after the step: its goals after; the goals after each step it is part of (a
		// claim's own row, an `obtain … := by`); and the goals before the next step that begins
		// where it ends (a `cases … with`, a `calc` spans its arms and links)
		let next: ReturnType<typeof stepOf>;
		const end = s?.range?.[5] ?? 0;
		for (let j = i + 1; j < moves.rows.length && !next; j++) {
			const t = stepOf(j);
			if (t && (t.range?.[2] ?? 0) >= end) next = t;
		}
		const outer: string[] = [];
		for (let p = s?.parentTacticId ?? s?.parentId ?? null; p !== null;) {
			const t = f.tactics.get(p);
			if (!t) break;
			outer.push(...t.goalsAfter);
			p = t.parentTacticId ?? t.parentId ?? null;
		}
		const after = s
			? new Set([...ctxOf(s.goalsAfter), ...ctxOf(outer), ...(next ? ctxOf(next.goalsBefore) : [])])
			: before;
		for (const k of mr.known) {
			if (!k.lean) continue; // a sentence of the reading, not one of Lean's locals
			const key = `${k.lean.name}|${flat(k.lean.type)}`;
			if (!later[i].has(key)) out.push({ row: rowId, box: k.id, kind: 'known', what: key });
			// proved here: after the step Lean has a local of that name and statement that it did
			// not have before (by its id: a name can be taken again)
			else if (
				k.proved &&
				![...after].some((x) => x.startsWith(`${key}#`) && !before.has(x.slice(x.lastIndexOf('#'))))
			)
				out.push({
					row: rowId,
					box: k.id,
					kind: 'proved',
					what: `${key}: no new local of Lean's after the step`
				});
		}
		const mine = s
			? new Set([...s.goalsBefore, ...s.goalsAfter])
			: new Set(model.start?.goal ? [model.start.goal] : []);
		for (const b of mr.left) {
			if (b.kind === 'done') continue;
			const g = b.goal ? f.goal(b.goal) : undefined;
			if (b.kind === 'goal') {
				if (!g) {
					if (i > 0 || model.start?.goal)
						out.push({ row: rowId, box: b.id, kind: 'goal', what: 'no goal of Lean' });
				} else if (!mine.has(b.goal!) && !goalKeysLater[i].has(b.goal!))
					out.push({
						row: rowId,
						box: b.id,
						kind: 'goal',
						what: `${b.goal}: not a goal here or later`
					});
				continue;
			}
			// a claim: its goal is Lean's; its name, if it has one, a hypothesis Lean makes with that statement
			if (!g) {
				// a claim inside a term: its statement is the one Lean records for the row it states,
				// the term's expected type or type, or the relation of a `calc` link
				const at = b.stated ? model.byId.get(b.stated.row) : undefined;
				const t =
					at?.stepId !== undefined && at.origin !== 'tactic' ? f.terms.get(at.stepId) : undefined;
				const lean = [at?.link?.relation.text, at?.label?.text, t?.expectedType, t?.type];
				if (!b.stated || !lean.some((x) => x && flat(x) === flat(b.stated!.text)))
					out.push({
						row: rowId,
						box: b.id,
						kind: 'claim',
						what: b.stated ? `${b.stated.text}: not what Lean records there` : 'no goal of Lean'
					});
				continue;
			}
			const name = b.say.find((p) => p.t === 'code');
			if (name && name.t === 'code' && !later[i].has(`${name.s}|${flat(g.type)}`))
				out.push({ row: rowId, box: b.id, kind: 'claim name', what: `${name.s}|${flat(g.type)}` });
		}
	});
	return out;
}
