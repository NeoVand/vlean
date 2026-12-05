/**
 * Rows of a tactic proof. A row is a sequence item (`isSeqItem`); its parent
 * is its nearest sequence-item ancestor through `parentTacticId`.
 */
import { calcPhrase, linkOf, linkRow, linkSteps, relationFormula, under } from './calc';
import { nestedChain, rewriteChains, ruleNodes, withEquations } from './chain';
import { tacticEffect, ownText, type Effect } from './effect';
import { fedTo } from './fed';
import {
	bracketArgs,
	drawnAsChip,
	fieldUse,
	firstToken,
	inWrittenOrder,
	recordedFacts,
	shorten,
	statesType,
	stepNames,
	writtenFields,
	writtenName,
	type FieldUse
} from './facts';
import type { FileIndex } from './file';
import { goalTerms, isSort, start } from './file';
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
import { WORDS, phrase } from './phrasebook';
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
		if (!s.isSeqItem || isSeparator(f, s) || TRANSPARENT.has(s.kind)) continue;
		let p = s.parentTacticId;
		while (p !== null) {
			const ps = f.tactics.get(p);
			if (!ps) {
				p = null;
				break;
			}
			if (ps.isSeqItem && !isSeparator(f, ps) && !TRANSPARENT.has(ps.kind)) break;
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

/** `open … in` and `set_option … in` before a tactic: not steps, they belong to the line they stand on. */
const TRANSPARENT = new Set(['Lean.Parser.Tactic.open', 'Lean.Parser.Tactic.set_option']);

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
	/** The declaration's type as Lean prints it, for "restates the claim". */
	declType: string;
	/**
	 * The rows of a term inside a tactic step (a `calc` link justified by a
	 * term), with the tactic steps of the `by` blocks written in it.
	 */
	termRowsOf?: (t: TermStep, kids: TacticStep[]) => Row[];
}

/**
 * The `by` that a child sequence item sits in, when that `by` is written inside
 * a term argument of the parent step rather than being the step's whole value
 * (`lt_of_lt_of_le (by norm_num1) x_large`, `rw [(by norm_num1 : a = b)]`).
 * Such a block is a side proof of the parent row.
 */
function sideBy(f: FileIndex, parent: TacticStep, kid: TacticStep): TacticStep | null {
	if (kindKey(parent.kind) === 'calcTactic' || !parent.range) return null;
	let p = kid.parentTacticId;
	let found: TacticStep | null = null;
	while (p !== null && p !== parent.id) {
		const n = f.tactics.get(p);
		if (!n) return null;
		if (kindKey(n.kind) === 'byTactic') found = n;
		p = n.parentTacticId;
	}
	if (!found || !found.range) return null;
	// A `by` in tail position (the value, or the body of the value's `fun`) is the proof itself.
	return found.range[5] === parent.range[5] ? null : found;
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

	// Side proofs: `by` blocks inside the step's term arguments.
	const sideBys = new Map<number, { by: TacticStep; kids: TacticStep[] }>();
	const main: TacticStep[] = [];
	for (const k of kids) {
		const by = sideBy(f, s, k);
		if (!by) {
			main.push(k);
			continue;
		}
		const g = sideBys.get(by.id) ?? { by, kids: [] };
		g.kids.push(k);
		sideBys.set(by.id, g);
	}
	if (sideBys.size) {
		row.side = [...sideBys.values()].map((g, i) => sideRow(cx, s, g.by, g.kids, i));
		kids = main;
	}
	row.goalMvar = eff.before?.mvarId;
	row.producedMvars = eff.produced.map((p) => p.goal.mvarId);

	if (
		(key === 'calcTactic' || TERM_GIVING.has(key)) &&
		calcRow(cx, row, s, [...new Set([...kids, ...cut])])
	)
		return row;

	// Children, grouped into lanes; several lanes become branches.
	const ls = lanes(kids);
	const isCalc = key === 'calcTactic';
	if (ls.length <= 1 && !isCalc) {
		row.children = tacticRows(cx, kids);
	} else {
		ls.forEach((lane, i) => {
			const rows = tacticRows(cx, lane);
			// a case alone on its line (`| succ k ih =>`, its one step below it) is its own
			// block: its header stands beside its line, the step beside the step's
			if (rows.length === 1 && !isCalc && !armAbove(f, lane[0], rows[0])) {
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

	classify(
		cx,
		row,
		s,
		key,
		eff,
		own,
		kids.length > 0,
		ownNamedConstants(f, s, cut),
		ownFieldUses(f, s, cut)
	);
	inlineProof(row);
	return row;
}

/**
 * A `calc` written as a tactic, or as the term of `exact`/`refine`: the
 * block's row says what it closes (the goal; for a term, the block's type and
 * what Lean accepted it as); its links are its rows.
 */
function calcRow(cx: BuildContext, row: Row, s: TacticStep, kids: TacticStep[]): boolean {
	const { f } = cx;
	let calc = s.calc;
	let proves: Formula | null = null;
	let expected: Formula | undefined;
	if (calc) {
		const g = calc.goal ? f.goal(calc.goal) : undefined;
		if (g) proves = { text: g.type, terms: goalTerms(g) };
	} else {
		const t = (f.childrenOf.get(s.id) ?? []).find(
			(c): c is TermStep =>
				'expectedType' in c &&
				kindKey(c.kind) === 'calc' &&
				!!(c as TermStep).calc &&
				!!c.range &&
				!!s.range &&
				c.range[5] === s.range[5]
		);
		calc = t?.calc;
		if (calc?.proves) {
			proves = relationFormula(calc.proves);
			if (calc.expected && calc.expected.text !== calc.proves.text)
				expected = relationFormula(calc.expected);
		}
	}
	if (!calc || !proves) return false;
	const steps = linkSteps(calc);
	const links: Row[] = [];
	steps.forEach((st, i) => {
		const p = st.proof;
		if (!p || !st.relation) return;
		const link = linkOf(st.relation, i + 1, steps.length);
		const mine = kids.filter((k) => k.id === p.id || under(f, k, p.id));
		let rows: Row[] = [];
		let state: { goal?: string; goalMvar?: string; stateTerm?: number };
		if (p.table === 'tacticSteps') {
			rows = tacticRows(cx, mine);
			const key = f.tactics.get(p.id)?.goalsBefore[0];
			state = { goal: key, goalMvar: key ? f.goal(key)?.mvarId : undefined };
		} else {
			const te = f.terms.get(p.id);
			if (te && kindKey(te.kind) === 'syntheticHole') rows = [holeRow(cx, te)];
			else if (te && cx.termRowsOf) rows = cx.termRowsOf(te, mine);
			state = { stateTerm: p.id };
		}
		const r = linkRow(f, `${s.id}`, i, st, link, rows, state);
		if (r) links.push(r);
	});
	if (!links.length) return false;
	row.move = 'chain';
	row.role = 'step';
	row.label = proves;
	row.target = proves;
	const first = links.find((r) => r.link?.k === 1)?.link?.lhs ?? undefined;
	row.calc = { proves, expected, links: steps.length, start: first };
	row.phrase = calcPhrase(proves, expected, steps.length);
	row.children = links;
	row.side = undefined;
	row.facts = [];
	row.using = [];
	row.hints = [];
	return true;
}

/** A link left open with `?_`: its goal is proved after the block. */
function holeRow(cx: BuildContext, t: TermStep): Row {
	return {
		id: `e${t.id}`,
		origin: 'term',
		// not a step: the link's proof is the goal the rows after the block prove
		role: 'header',
		stepId: t.id,
		kind: t.kind,
		tag: '?_',
		range: t.range,
		lean: cx.f.blockText(t.range),
		move: null,
		phrase: [{ k: 'word', s: WORDS.enoughBelow(1) }],
		lines: [],
		cases: [],
		after: [],
		closes: false,
		facts: [],
		using: [],
		hints: [],
		flags: [],
		label: t.expectedType ? { text: t.expectedType } : null,
		stateTerm: t.id,
		children: [],
		parentId: null,
		depth: 0,
		weight: 0
	};
}

/**
 * The constants the step's own syntax names, per Lean's record
 * (`namedConstants` of the step and of the tactic and term steps under it),
 * leaving out what the steps that are rows of their own name.
 */
export function ownNamedConstants(f: FileIndex, s: TacticStep, cut: TacticStep[]): string[] {
	const stop = new Set(cut.map((k) => k.id));
	const out: string[] = [];
	const walk = (st: TacticStep | TermStep) => {
		for (const n of stepNames(st)) if (!out.includes(n)) out.push(n);
		for (const c of f.childrenOf.get(st.id) ?? []) if (!stop.has(c.id)) walk(c);
	};
	walk(s);
	return out;
}

/** The lemmas the step's own terms reach by field notation (`h.symm`), as written. */
function ownFieldUses(f: FileIndex, s: TacticStep, cut: TacticStep[]): FieldUse[] {
	const stop = new Set(cut.map((k) => k.id));
	const out: FieldUse[] = [];
	const walk = (st: TacticStep | TermStep) => {
		if ('expectedType' in st && st.range) {
			const u = fieldUse(st.kind, f.text(st.range), (st as TermStep).headConst);
			if (u) out.push(u);
		}
		for (const c of f.childrenOf.get(st.id) ?? []) if (!stop.has(c.id)) walk(c);
	};
	walk(s);
	return out;
}

/** Moves whose single row can stand for a claim's whole proof. */
const INLINE_MOVES = new Set(['machine', 'use', 'rewrite']);

/** A claim proved by one leaf row that closes it reads as one row, expandable. */
export function inlineProof(row: Row) {
	if (row.move !== 'claim' || row.children.length !== 1) return;
	const c = row.children[0];
	if (c.children.length || !c.closes || !INLINE_MOVES.has(c.move ?? '')) return;
	row.inline = true;
}

function sideRow(
	cx: BuildContext,
	parent: TacticStep,
	by: TacticStep,
	kids: TacticStep[],
	i: number
): Row {
	const { f } = cx;
	const e = tacticEffect(f, kids[0]);
	return {
		id: `s${parent.id}-${i}`,
		origin: 'branch',
		role: 'side',
		kind: 'side',
		tag: 'by',
		range: by.range,
		lean: f.blockText(by.range),
		move: null,
		phrase: phrase.header(undefined, { text: e.before?.type ?? '' }),
		lines: [],
		cases: [],
		after: [],
		closes: false,
		facts: [],
		using: [],
		hints: [],
		flags: [],
		label: e.before ? { text: e.before.type } : null,
		goal: e.beforeKey,
		goalMvar: e.before?.mvarId,
		children: tacticRows(cx, kids),
		parentId: null,
		depth: 0,
		weight: 0
	};
}

const SEQ_KINDS = new Set([
	'Lean.Parser.Tactic.tacticSeq',
	'Lean.Parser.Tactic.tacticSeq1Indented',
	'Lean.Parser.Tactic.tacticSeqBracketed'
]);

/**
 * The alternative a case's tactic sequence is written under (`| succ n ih =>`),
 * per the eliminator's record of its cases; null when the sequence is not one.
 */
function altAbove(f: FileIndex, seq: TacticStep | undefined): TacticStep | null {
	let s = seq;
	while (s && SEQ_KINDS.has(s.kind) && s.parentTacticId !== null) {
		const p = f.tactics.get(s.parentTacticId);
		if (!p || !SEQ_KINDS.has(p.kind)) {
			s = p;
			break;
		}
		s = p;
	}
	if (!s || SEQ_KINDS.has(s.kind)) return null;
	// the alternative's own record is the elim step's case list, two levels up
	for (let p = s.parentTacticId, k = 0; p !== null && k < 3; k++) {
		const e = f.tactics.get(p);
		const cases = (e?.elim as { cases?: { alternative?: number }[] } | undefined)?.cases;
		if (cases?.some((c) => c.alternative === s.id)) return s;
		p = e?.parentTacticId ?? null;
	}
	return null;
}

/** Whether a case's one step is written below its alternative's line, not on it. */
function armAbove(f: FileIndex, first: TacticStep, row: Row): boolean {
	const seq = first.parentTacticId !== null ? f.tactics.get(first.parentTacticId) : undefined;
	const alt = altAbove(f, seq);
	return !!alt?.range && !!row.range && alt.range[0] < row.range[0];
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
	let range = seqNode?.range ?? first.range;
	// a case written as an alternative (`| succ n ih =>`) starts at its bar: that
	// line brings the case's variables in
	const alt = altAbove(f, seqNode);
	if (alt?.range && range) range = [...alt.range.slice(0, 3), ...range.slice(3)] as typeof range;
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
		goalMvar: e.before?.mvarId,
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
	hasChildren: boolean,
	namedConsts: string[],
	fields: FieldUse[]
) {
	const { f } = cx;
	const p0 = eff.produced[0];
	const added = p0?.added ?? [];
	const objects = added.filter((l) => !l.isProp);
	const props = added.filter((l) => l.isProp);
	const anatomy = f.anatomy(s.anatomy[0]);
	const targetFalse = eff.before?.type.trim() === 'False';
	// field notation: from the term steps, and from the names written (`Finset.mem_Icc.mpr`)
	const written = [...fields, ...writtenFields(own.match(NAME_TOKENS) ?? [], namedConsts)];
	const chips = () =>
		withEquations(
			f,
			s,
			inWrittenOrder(
				recordedFacts(
					namedConsts,
					new Set(eff.constants),
					eff.head,
					f.data.constants,
					cx.namespaces
				),
				own,
				written
			)
		);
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

	// `sorry` proves nothing: its own move, and no check
	if (key === 'tacticSorry') {
		move('sorry', [
			{ k: 'code', s: 'sorry' },
			{ k: 'word', s: WORDS.notProved }
		]);
		row.closes = false;
		return;
	}

	if (WRAPPERS.has(key)) {
		move('unknown', phrase.unknown(oneLine(own)));
		return;
	}

	if (MACHINE.has(key)) {
		move('machine', phrase.machine(firstToken(own)));
		// The hints are the author's text. A hint that is a name is a fact: a chip (with its
		// field suffix, as written) or a hypothesis; Lean's record adds the named lemmas that
		// left no trace. A compound hint stays as written.
		const hints = bracketArgs(own);
		const all = inWrittenOrder(
			recordedFacts(namedConsts, new Set(eff.constants), eff.head, f.data.constants, cx.namespaces),
			own,
			[...written, ...writtenFields(hints, namedConsts)]
		);
		const hyps = new Set(eff.beforeLocals.map((l) => l.name));
		const hypHints = hints.map(writtenName).filter((h) => hyps.has(h));
		row.facts = all.filter((c) => c.notInTerm || hints.some((h) => drawnAsChip(h, [c])));
		row.hints = hints.filter((h) => !drawnAsChip(h, all) && !hyps.has(writtenName(h)));
		// `simpa using e`: the proof Lean closed the goal with is `e` itself when its head is
		// the lemma written; then what it proves is what `e` gives
		const using = hints.find((h) => h.startsWith('using '));
		if (
			using &&
			anatomy?.prop &&
			anatomy.headKind === 'const' &&
			row.facts.some((c) => c.full === anatomy.head || c.suffix?.full === anatomy.head)
		)
			row.from = [{ text: anatomy.prop }];
		row.after = afterTargets();
		setUsing();
		for (const h of hypHints) if (!row.using.includes(h)) row.using.push(h);
		row.using = row.using.filter((u) => !row.hints.some((h) => h.includes(u)));
		row.lines = added.filter((l) => l.replaces !== undefined || l.madeFrom !== undefined);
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
		const chains = rewriteChains(f, s, cx.namespaces);
		if (chains) {
			row.chains = chains;
			row.rewrites = ruleNodes(f, s).length;
		}
		// each rule written, with the constant Lean's node for it names (and the equations it used)
		const rules = ruleNodes(f, s);
		if (rules.length === row.hints.length && rules.length)
			row.hintRules = rules.map((n) => {
				const full = ((n.namedConstants as string[] | undefined) ?? [])[0];
				if (!full) return null;
				const eqs = (n.rule as { equations?: string[] } | undefined)?.equations;
				return {
					full,
					name: shorten(full, cx.namespaces),
					...(eqs?.length ? { equations: eqs } : {})
				};
			});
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
			if (hasChildren && restates(cx, h.type.text, eff)) row.restates = true;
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
		// a fact taken apart into facts (`obtain ⟨h₁, h₂⟩ := h`) is taken from it, as a witness is
		if (objects.length || props.length > 1) {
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
		// the fact opened (gone after the step, its parts granted) is named first, after "from"
		const opened = new Set(eff.produced.flatMap((p) => p.removed.map((l) => l.name)));
		const k = row.using.findIndex((u) => opened.has(u));
		if (k >= 0) {
			row.using = [row.using[k], ...row.using.filter((_, i) => i !== k)];
			row.opens = true;
		}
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
			let facts = chips();
			// a proof term handed to the tactic reads as one: a lemma applied to a lemma folds
			// to its outermost one, "from" what built proofs prove, "using" what is fed directly
			let direct: string[] | null = null;
			if (TERM_GIVING.has(key) && anatomy && !holes(anatomy)) {
				const got = nestedChain(f, anatomy, new Set(namedConsts), cx.namespaces, written);
				// only when the outermost function is one the author wrote: not `mod_cast`'s
				const fed = fedTo(f, anatomy, facts);
				const authored = anatomy.headKind === 'fvar' || !!fed?.chips.length;
				if (got && authored) {
					row.chains = [got.chain];
					row.lemmas = got.lemmas;
				}
				if (fed && authored && (got || fed.from.length)) {
					if (got && fed.chips.length) facts = fed.chips;
					if (fed.from.length) row.from = fed.from;
					direct = fed.direct;
				}
			}
			let lead: string | null = facts[0]?.name ?? null;
			const leadFull = facts[0]?.full;
			const leadSuffix = facts[0]?.suffix;
			if (lead) facts.shift();
			else if (eff.headKind === 'fvar' && eff.head) {
				lead = eff.beforeLocals.find((l) => l.fvarId === eff.head)?.name ?? null;
			}
			row.facts = facts;
			setUsing();
			if (direct && !hasChildren) row.using = direct;
			row.using = row.using.filter((u) => u !== lead);
			const term = lead ? null : oneLine(own.replace(/^\s*\S+/u, ''));
			if (eff.closes) move('use', phrase.byClosing(lead, term));
			else {
				move('use', phrase.byPremises(lead, term));
				row.after = eff.produced.map((p) => p.target);
			}
			if (leadFull)
				for (const sg of row.phrase)
					if (sg.k === 'name') {
						sg.full = leadFull;
						sg.suffix = leadSuffix;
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

/** Names as written in a tactic's text. */
const NAME_TOKENS = /[\p{L}_][\p{L}\p{N}_'!?₀-₉ₐ-ₜ.]*/gu;

/** Whether a proof term leaves goals open (`?_`, `_`): then it is not read as one built proof. */
function holes(a: Anatomy | AnatomyArg): boolean {
	return (a.args ?? []).some(
		(x) => x.kind === 'newGoal' || x.kind === 'hole' || holes(x) || (!!x.body && holes(x.body))
	);
}

/** Exact string equality with the claim being worked on or with the declaration's type. */
function restates(cx: BuildContext, type: string, eff: Effect): boolean {
	return type === eff.before?.type || type === cx.declType;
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
