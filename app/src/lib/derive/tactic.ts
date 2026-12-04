/**
 * Rows of a tactic proof. A row is a sequence item (`isSeqItem`); its parent
 * is its nearest sequence-item ancestor through `parentTacticId`.
 */
import { tacticEffect, ownText, type Effect } from './effect';
import { bracketArgs, firstToken, namedFacts, statesType } from './facts';
import type { FileIndex } from './file';
import { isSort, start } from './file';
import {
	BULLETS,
	BY_CASES,
	BY_CONTRA,
	COMBINATORS,
	DEFINE,
	DESTRUCT,
	HAVE,
	INDUCTION,
	INTRO,
	MACHINE,
	PAIR_HEADS,
	RESTATE,
	REWRITE,
	SEPARATORS,
	SPLIT,
	SUFFICES,
	TERM_GIVING,
	WITNESS_HEADS,
	WITNESS_TACTICS,
	WRAPPERS,
	kindKey
} from './kinds';
import { phrase } from './phrasebook';
import type { Anatomy, AnatomyArg, TacticStep, TermStep } from './schema';
import type { CaseLine, Choice, FactChip, FactLine, Formula, Move, Row, Seg } from './types';

/** Sequence-item structure of a whole file, computed once. */
export interface SeqTree {
	parent: Map<number, number | null>;
	children: Map<number | null, TacticStep[]>;
}

const trees = new WeakMap<FileIndex, SeqTree>();

export function seqTree(f: FileIndex): SeqTree {
	let t = trees.get(f);
	if (t) return t;
	const parent = new Map<number, number | null>();
	const children = new Map<number | null, TacticStep[]>();
	for (const s of f.data.tacticSteps) {
		if (!s.isSeqItem || isSeparator(f, s)) continue;
		let p = s.parentTacticId;
		while (p !== null) {
			const ps = f.tactics.get(p);
			if (!ps) {
				p = null;
				break;
			}
			if (ps.isSeqItem && !isSeparator(f, ps)) break;
			p = ps.parentTacticId;
		}
		parent.set(s.id, p);
		const list = children.get(p) ?? [];
		list.push(s);
		children.set(p, list);
	}
	for (const list of children.values()) list.sort(bySource);
	t = { parent, children };
	trees.set(f, t);
	return t;
}

function bySource(a: TacticStep, b: TacticStep): number {
	return start(a.range) - start(b.range) || a.id - b.id;
}

export function isSeparator(f: FileIndex, s: TacticStep): boolean {
	return SEPARATORS.has(f.text(s.range).trim()) || (s.kind === '«;»' && s.assigned.length === 0);
}

export interface BuildContext {
	f: FileIndex;
	namespaces: string[];
	tree: SeqTree;
}

/** Rows for a list of sibling sequence items. Wrappers (`classical`) are flattened. */
export function tacticRows(cx: BuildContext, steps: TacticStep[]): Row[] {
	const out: Row[] = [];
	for (const s of steps) {
		const kids = cx.tree.children.get(s.id) ?? [];
		if (WRAPPERS.has(kindKey(s.kind)) && lanes(kids).length <= 1) {
			const row = tacticRow(cx, s, [], kids);
			row.closes = false;
			out.push(row);
			out.push(...tacticRows(cx, kids));
		} else {
			out.push(tacticRow(cx, s, kids));
		}
	}
	return out;
}

/** Children grouped by the tactic sequence they sit in (one lane per arm, per goal, per calc step). */
function lanes(kids: TacticStep[]): TacticStep[][] {
	const by = new Map<number | null, TacticStep[]>();
	for (const k of kids) {
		const list = by.get(k.parentTacticId) ?? [];
		list.push(k);
		by.set(k.parentTacticId, list);
	}
	return [...by.values()];
}

function tacticRow(
	cx: BuildContext,
	s: TacticStep,
	kids: TacticStep[],
	cut: TacticStep[] = kids
): Row {
	const { f } = cx;
	const key = kindKey(s.kind);
	const eff = tacticEffect(f, s);
	const own = ownText(
		f,
		s.range,
		cut.map((k) => k.range)
	);
	const row: Row = {
		id: `t${s.id}`,
		origin: 'tactic',
		role: 'step',
		stepId: s.id,
		kind: s.kind,
		tag: tagFor(key, own),
		range: s.range,
		lean: f.blockText(s.range),
		move: null,
		phrase: [],
		lines: [],
		cases: [],
		after: [],
		closes: eff.closes,
		facts: [],
		using: [],
		hints: [],
		flags: [],
		caseTag: eff.before?.caseTag,
		label: eff.before ? { text: eff.before.type } : null,
		goal: eff.beforeKey,
		children: [],
		parentId: null,
		depth: 0,
		weight: 0
	};

	// Children, grouped into lanes; several lanes become branches.
	const ls = lanes(kids);
	const isCalc = key === 'calcTactic';
	if (ls.length <= 1 && !isCalc) {
		row.children = tacticRows(cx, kids);
	} else {
		ls.forEach((lane, i) => {
			const rows = tacticRows(cx, lane);
			if (rows.length === 1 && !isCalc) {
				rows[0].arm = tacticEffect(f, lane[0]).before?.caseTag;
				row.children.push(rows[0]);
			} else {
				row.children.push(branchRow(cx, s, lane, rows, i));
			}
		});
	}

	if (BULLETS.has(key)) {
		row.role = 'header';
		row.phrase = phrase.header(eff.before?.caseTag, { text: eff.before?.type ?? '' });
		return row;
	}
	if (COMBINATORS.has(key)) {
		row.role = 'header';
		row.phrase = isCalc
			? phrase.header(undefined, { text: eff.before?.type ?? '' })
			: phrase.combinator(firstLine(f.text(s.range)));
		if (key === 'tactic_<;>_') {
			// `a <;> b <;> c` nests as `(a <;> b) <;> c`: show one block, not one per operator.
			const flat: Row[] = [];
			for (const c of row.children) {
				if (c.kind === s.kind && c.range && s.range && c.range[2] === s.range[2]) {
					flat.push(...c.children);
					row.merged = [...(row.merged ?? []), c.stepId as number, ...(c.merged ?? [])];
				} else flat.push(c);
			}
			row.children = flat;
		}
		return row;
	}

	classify(cx, row, s, key, eff, own, kids.length > 0);
	return row;
}

function branchRow(
	cx: BuildContext,
	parent: TacticStep,
	lane: TacticStep[],
	rows: Row[],
	i: number
): Row {
	const { f } = cx;
	const first = lane[0];
	const e = tacticEffect(f, first);
	const seqNode = first.parentTacticId !== null ? f.tactics.get(first.parentTacticId) : undefined;
	const range = seqNode?.range ?? first.range;
	return {
		id: `b${parent.id}-${i}`,
		origin: 'branch',
		role: 'header',
		kind: 'branch',
		tag: e.before?.caseTag ?? '|',
		range,
		lean: f.blockText(range),
		move: null,
		phrase: phrase.header(e.before?.caseTag, { text: e.before?.type ?? '' }),
		lines: [],
		cases: [],
		after: [],
		closes: false,
		facts: [],
		using: [],
		hints: [],
		flags: [],
		caseTag: e.before?.caseTag,
		label: e.before ? { text: e.before.type } : null,
		goal: e.beforeKey,
		children: rows,
		parentId: null,
		depth: 0,
		weight: 0
	};
}

function tagFor(key: string, own: string): string {
	if (key === 'cdot') return '·';
	if (key === 'tactic_<;>_') return '<;>';
	if (key === 'calcTactic') return 'calc';
	return firstToken(own);
}

function firstLine(s: string): string {
	const line = s.split('\n')[0].trim();
	return line.length < s.trim().length ? line + ' …' : line;
}

/** A one-line rendering of the step's own text, for steps the phrasebook does not cover. */
export function oneLine(s: string): string {
	return s.replace(/\s+/g, ' ').trim();
}

function classify(
	cx: BuildContext,
	row: Row,
	s: TacticStep,
	key: string,
	eff: Effect,
	own: string,
	hasChildren: boolean
) {
	const { f } = cx;
	const p0 = eff.produced[0];
	const added = p0?.added ?? [];
	const objects = added.filter((l) => !l.isProp);
	const props = added.filter((l) => l.isProp);
	const anatomy = f.anatomy(s.anatomy[0]);
	const targetFalse = eff.before?.type.trim() === 'False';
	const chips = () => namedFacts(own, eff.constants, eff.head, cx.namespaces);
	const setUsing = () => {
		if (hasChildren) return;
		row.using = eff.used.filter((l) => l.isProp && !l.isInst).map((l) => l.name);
	};
	const afterTargets = () => eff.produced.filter((p) => p.targetChanged).map((p) => p.target);
	const setCases = () => {
		row.cases = eff.produced.map(caseLine);
	};
	const move = (m: Move, ph: Seg[]) => {
		row.move = m;
		row.phrase = ph;
	};

	if (WRAPPERS.has(key)) {
		move('unknown', phrase.unknown(oneLine(own)));
		return;
	}

	if (MACHINE.has(key)) {
		move('machine', phrase.machine(firstToken(own)));
		row.hints = bracketArgs(own);
		row.after = afterTargets();
		setUsing();
		row.using = row.using.filter((u) => !row.hints.some((h) => h.includes(u)));
		row.lines = added.filter((l) => l.replaces !== undefined);
		return;
	}

	if (REWRITE.has(key)) {
		if (key.startsWith('contrapose')) move('rewrite', phrase.contrapose());
		else if (key === 'pushNeg') move('rewrite', phrase.pushNeg());
		else {
			row.hints = bracketArgs(own);
			move(
				'rewrite',
				row.hints.length
					? phrase.rewriteWith()
					: [...phrase.rewrite(), { k: 'code', s: oneLine(own) }]
			);
		}
		row.lines = added;
		row.after = afterTargets();
		return;
	}

	if (DEFINE.has(key)) {
		const def = added.find((l) => l.value !== undefined) ?? added[0];
		if (def) {
			move('define', phrase.define(def.name, def.value, def.type.text));
			row.lines = added.filter((l) => l !== def);
			row.label = { text: def.type.text };
		} else move('define', phrase.unknown(oneLine(own)));
		row.flags.push('definition');
		return;
	}

	if (SUFFICES.has(key)) {
		const t = p0?.target ?? { text: '' };
		move('claim', phrase.enough(t.text));
		row.flags.push('reduction');
		row.label = eff.before ? { text: eff.before.type } : null;
		return;
	}

	if (HAVE.has(key)) {
		row.facts = chips();
		const h = added[added.length - 1];
		if (h && added.length === 1) {
			move(
				hasChildren ? 'claim' : 'known',
				hasChildren ? phrase.claim(h.name, h.type.text) : phrase.known(h.name, h.type.text)
			);
			row.label = { text: h.type.text };
			if (h.replaces) row.lines = [h];
		} else {
			move(hasChildren ? 'claim' : 'known', phrase.obtain([]));
			row.lines = added;
		}
		if (statesType(own)) row.flags.push('claim');
		setUsing();
		return;
	}

	if (INTRO.has(key) || BY_CONTRA.has(key)) {
		introLike(row, objects, props, BY_CONTRA.has(key));
		return;
	}

	if (BY_CASES.has(key) || INDUCTION.has(key) || (SPLIT.has(key) && !DESTRUCT.has(key))) {
		const n = Math.max(eff.produced.length, lanes(cx.tree.children.get(s.id) ?? []).length);
		if (PAIR_HEADS.has(eff.head ?? '') || key === 'constructor') move('split', phrase.things(n));
		else move('split', phrase.cases(n));
		setCases();
		if (INDUCTION.has(key)) row.flags.push('induction');
		else if (BY_CASES.has(key) || (key === 'cases' && splitsOnPicked(f, anatomy, eff)))
			row.flags.push('splitOn');
		return;
	}

	if (DESTRUCT.has(key)) {
		const kidsLanes = lanes(cx.tree.children.get(s.id) ?? []).length;
		if (eff.produced.length >= 2 || (key === 'cases' && kidsLanes >= 2)) {
			move('split', phrase.cases(Math.max(eff.produced.length, kidsLanes)));
			setCases();
			if (splitsOnPicked(f, anatomy, eff)) row.flags.push('splitOn');
			if (statesType(own)) row.flags.push('claim');
			return;
		}
		if (eff.produced.length === 0 && eff.closes) {
			move(
				targetFalse ? 'contradiction' : 'use',
				targetFalse ? phrase.contradiction() : phrase.byClosing(null)
			);
			row.facts = chips();
			setUsing();
			return;
		}
		const stated = hasChildren && statesType(own);
		if (stated) {
			// The stated type is what the value after `:=` was elaborated against.
			const value = [...(f.childrenOf.get(s.id) ?? [])]
				.reverse()
				.filter((c): c is TermStep => f.terms.has(c.id) && f.terms.get(c.id) === c)
				.find(
					(c) =>
						!!c.expectedType &&
						!isSort(c.expectedType) &&
						!!c.range &&
						!!s.range &&
						c.range[5] === s.range[5]
				);
			const firstKid = cx.tree.children.get(s.id)?.[0];
			const claimed =
				value?.expectedType ?? (firstKid ? tacticEffect(f, firstKid).before?.type : undefined);
			move('claim', phrase.claim(null, claimed ?? ''));
			row.label = claimed ? { text: claimed } : row.label;
			row.lines = added;
			row.flags.push('claim');
			return;
		}
		if (objects.length) {
			move('take', phrase.obtain(objects));
			row.lines = props;
		} else {
			move(
				'known',
				props.length === 1 ? phrase.known(props[0].name, props[0].type.text) : phrase.obtain([])
			);
			row.lines = props.length === 1 ? [] : props;
		}
		if (statesType(own)) row.flags.push('claim');
		row.facts = chips();
		setUsing();
		row.using = row.using.filter((u) => !added.some((a) => a.name === u));
		return;
	}

	if (RESTATE.has(key)) {
		move('restate', phrase.restate(p0?.target.text ?? ''));
		return;
	}

	// Steps that give a term: exact, refine, apply, use, … Read the term.
	if (TERM_GIVING.has(key) || WITNESS_TACTICS.has(key) || anatomy) {
		// The tactic's own anatomy truncates large arguments; the term steps under it may not.
		let witnesses = witnessTexts(f, anatomy, own);
		for (const t of f.termsOfTactic.get(s.id) ?? []) {
			if (t.parentId !== s.id) continue;
			const more = witnessTexts(f, f.anatomy(t.anatomy), own);
			if (more.length > witnesses.length && more[0] === witnesses[0]) witnesses = more;
		}
		if (witnesses.length) {
			move('choose', phrase.choose(witnesses));
			row.flags.push('witness');
			row.using = eff.used.filter((l) => l.isProp && !l.isInst).map((l) => l.name);
			if (hasChildren) row.using = [];
			if (!eff.closes) row.after = afterTargets();
			return;
		}
		if (eff.closes && targetFalse && !hasChildren) {
			move('contradiction', phrase.contradiction());
			row.facts = chips();
			setUsing();
			return;
		}
		if (PAIR_HEADS.has(eff.head ?? '') && eff.produced.length >= 2) {
			move('split', phrase.things(eff.produced.length));
			setCases();
			return;
		}
		if (eff.headKind === 'lambda' && eff.produced.length === 1 && added.length > 0) {
			introLike(row, objects, props, false);
			return;
		}
		if (TERM_GIVING.has(key) || WITNESS_TACTICS.has(key)) {
			const facts = chips();
			let lead: string | null = facts[0]?.name ?? null;
			if (lead) facts.shift();
			else if (eff.headKind === 'fvar' && eff.head) {
				lead = eff.beforeLocals.find((l) => l.fvarId === eff.head)?.name ?? null;
			}
			row.facts = facts;
			setUsing();
			row.using = row.using.filter((u) => u !== lead);
			const term = lead ? null : oneLine(own.replace(/^\s*\S+/u, ''));
			if (eff.closes) move('use', phrase.byClosing(lead, term));
			else {
				move('use', phrase.byPremises(lead, term));
				row.after = eff.produced.map((p) => p.target);
			}
			return;
		}
	}

	// Not covered: show the Lean text and the measured effect.
	if (
		eff.headKind === 'lambda' &&
		eff.produced.length === 1 &&
		added.length > 0 &&
		p0?.removed.length === 0
	) {
		introLike(row, objects, props, false);
		return;
	}
	move('unknown', phrase.unknown(oneLine(own)));
	row.lines = added;
	row.after = afterTargets();
	if (eff.produced.length >= 2) setCases();
}

function introLike(row: Row, objects: FactLine[], props: FactLine[], contra: boolean) {
	if (objects.length) {
		row.move = 'take';
		row.phrase = phrase.takeAny(objects);
		row.lines = props;
	} else {
		row.move = 'suppose';
		row.phrase = props.length === 1 ? phrase.suppose(props[0]) : phrase.suppose();
		row.lines = props.length === 1 ? [] : props;
	}
	if (contra) row.move = 'suppose';
}

function caseLine(p: Effect['produced'][number]): CaseLine {
	return { tag: p.goal.caseTag, added: p.added, target: p.target };
}

/**
 * Witnesses the author supplied in a constructor term (`⟨18, 512, …⟩`):
 * the explicit argument of `Exists.intro` and friends, when it is a term or a
 * local, not a hole. A witness written as `_` was found by Lean, not chosen.
 */
export function witnessTexts(f: FileIndex, a: Anatomy | undefined, own: string): string[] {
	if (!a || a.headKind !== 'const' || !a.head) return [];
	if (/⟨\s*_\s*,/.test(own)) return [];
	const out: string[] = [];
	let head: string | undefined = a.head;
	let args: AnatomyArg[] | undefined = a.args;
	while (head && WITNESS_HEADS[head] !== undefined && args) {
		const idx: number = WITNESS_HEADS[head];
		const w = args.find((x) => x.idx === idx);
		if (!w || (w.kind !== 'term' && w.kind !== 'hyp')) break;
		const text = w.kind === 'hyp' && w.ref ? f.hyp(w.ref)?.userName : w.text;
		if (!text) break;
		out.push(text);
		const next: AnatomyArg | undefined = args.find((x) => x.idx === idx + 1);
		head = next?.head;
		args = next?.args;
	}
	return out;
}

/**
 * Whether a case split is on something the author picked: a term or an object,
 * rather than a hypothesis (a proposition) already in the context.
 */
function splitsOnPicked(f: FileIndex, a: Anatomy | undefined, eff: Effect): boolean {
	if (!a || !a.head) return false;
	const info = f.data.constants[a.head];
	if (!info) return false;
	const explicit = info.binders
		.map((b, i) => [i, b[1][0]] as const)
		.filter(([, k]) => k === 'explicit');
	if (!explicit.length) return false;
	const idx = a.head.endsWith('.rec') ? explicit[explicit.length - 1][0] : explicit[0][0];
	const major = a.args.find((x) => x.idx === idx);
	if (!major) return false;
	if (major.kind === 'hyp' && major.ref) {
		const l = eff.beforeLocals.find((x) => x.fvarId === major.ref);
		return !(l?.isProp ?? false);
	}
	return major.kind === 'term';
}

export type { Choice, FactChip, Formula };
