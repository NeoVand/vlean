/**
 * Rows of a term-mode proof, read from `termSteps`: `fun` binders, `have`,
 * `let`, `show`, `suffices`, anonymous constructors and the application at
 * the head. A `by` inside a term continues with tactic rows.
 */
import { calcPhrase, linkOf, linkRow, linkSteps, relationFormula, under } from './calc';
import { nestedChain } from './chain';
import { fedTo, type Fed } from './fed';
import { ownText } from './effect';
import {
	fieldUse,
	inWrittenOrder,
	recordedFacts,
	statesType,
	stepNames,
	type FieldUse
} from './facts';
import type { FileIndex, Local } from './file';
import { isSort, start } from './file';
import { TERM_STRUCTURAL, kindKey } from './kinds';
import { WORDS, phrase } from './phrasebook';
import type { Anatomy, Range, TacticStep, TermStep } from './schema';
import { inlineProof, seqTree, tacticRows, witnessTexts, type BuildContext } from './tactic';
import type { FactChip, FactLine, Row, Seg } from './types';

function isTerm(s: TacticStep | TermStep): s is TermStep {
	return 'expectedType' in s;
}

/** Term children, looking through children that merely repeat their parent's range. */
function termKids(f: FileIndex, t: TermStep): TermStep[] {
	const out: TermStep[] = [];
	for (const c of f.childrenOf.get(t.id) ?? []) {
		if (!isTerm(c)) continue;
		if (sameRange(c.range, t.range)) out.push(...termKids(f, c));
		else out.push(c);
	}
	return out.sort((a, b) => start(a.range) - start(b.range));
}

function sameRange(a: Range | null, b: Range | null): boolean {
	return !!a && !!b && a[2] === b[2] && a[5] === b[5];
}

/** A term holds steps of its own: a `by`, a `have`, a `let`, a `show`, a `suffices`, a `calc`. */
function stepsInside(f: FileIndex, t: TermStep, tacticRoots: Set<number>): boolean {
	if (tacticRoots.has(t.id)) return true;
	if (/^(?:have|let|haveI|letI|show|suffices|calc)$/u.test(kindKey(t.kind))) return true;
	return termKids(f, t).some((k) => stepsInside(f, k, tacticRoots));
}

function hasStructure(f: FileIndex, t: TermStep, tacticRoots: Set<number>): boolean {
	if (tacticRoots.has(t.id)) return true;
	// an object inside an expression (`{a | a ∉ f a}`, `(a ∈ ·)`) is no move: only a proof inside it is
	if (t.isProof === false) return termKids(f, t).some((k) => hasStructure(f, k, tacticRoots));
	if (TERM_STRUCTURAL.has(kindKey(t.kind))) return true;
	return termKids(f, t).some((k) => hasStructure(f, k, tacticRoots));
}

function local(l: Local): FactLine {
	return { name: l.name, type: { text: l.type }, value: l.value, isProp: l.isProp };
}

function span(from: Range, to: Range): Range {
	return [from[0], from[1], from[2], to[0], to[1], to[2]];
}

export interface TermContext extends BuildContext {
	/** Term ids under which a top-level tactic block (`by`) starts, with its root steps. */
	byRoots: Map<number, TacticStep[]>;
}

/** Find, for each `by` in a term-mode declaration, the tactic steps it starts. */
export function byRootsOf(
	f: FileIndex,
	steps: TacticStep[],
	roots = true
): Map<number, TacticStep[]> {
	const tree = seqTree(f);
	const out = new Map<number, TacticStep[]>();
	for (const s of steps) {
		if (roots && tree.parent.get(s.id) !== null) continue;
		let p: number | null = s.parentId;
		while (p !== null && !f.terms.has(p)) {
			p = f.tactics.get(p)?.parentId ?? null;
		}
		if (p === null) continue;
		const list = out.get(p) ?? [];
		list.push(s);
		out.set(p, list);
	}
	return out;
}

/** The rows of a term, as a sequence at one level. */
export function termRows(cx: TermContext, t: TermStep): Row[] {
	const { f } = cx;
	const k = kindKey(t.kind);
	const kids = termKids(f, t);
	const roots = new Set(cx.byRoots.keys());

	const d = destructOf(f, t);
	if (d) {
		const rows = destructRows(cx, t, d);
		if (rows) return rows;
	}

	if (k === 'calc' && t.calc) {
		const row = calcRow(cx, t);
		if (row) return [row];
	}
	const isDecl = k === 'let' || k === 'have' || k === 'haveI' || k === 'letI';
	const bodyOf = () =>
		[...kids].reverse().find((c) => c.range && t.range && c.range[5] === t.range[5]);
	// a `by` whose nearest term is a `have` or `let` is that declaration's value, unless it is all
	// there is: the body after it keeps its own rows (`have h : P := by simp; let ⟨f, hf⟩ := …`)
	if (cx.byRoots.has(t.id) && !(isDecl && bodyOf()?.range))
		return tacticRows(cx, cx.byRoots.get(t.id) ?? []);

	if (isDecl) {
		const body = bodyOf();
		if (!body || !body.range || !t.range) return [leafRow(cx, t, kids, roots)];
		// the tactic block that proves the value, when the value is written `by …`
		const valueBy = (cx.byRoots.get(t.id) ?? []).filter(
			(x) => x.range && x.range[2] < body.range![2]
		);
		const own = t.ctx;
		const fresh = f.termLocals(body).filter((l) => !own.includes(l.fvarId));
		const h = fresh[fresh.length - 1];
		const value = [...kids].reverse().find((c) => c !== body && !isSort(c.type));
		const range = span(t.range, body.range);
		const head = f.text(range).trimEnd();
		const row = baseRow(cx, t, range, k.startsWith('let') ? 'let' : 'have');
		row.lean = trimBlock(f.blockText(range));
		if (!h) return [leafRow(cx, t, kids, roots), ...termRows(cx, body)];
		if (k.startsWith('let')) {
			row.move = 'define';
			row.phrase = phrase.define(h.name, h.value, h.type);
			row.flags.push('definition');
			row.label = { text: h.type };
		} else {
			row.label = { text: h.type };
			if (statesType(head)) row.flags.push('claim');
			if (!value && valueBy.length) {
				row.move = 'claim';
				row.phrase = phrase.claim(h.name, h.type);
				row.children = tacticRows(cx, valueBy);
			} else if (value && hasStructure(f, value, roots)) {
				row.move = 'claim';
				row.phrase = phrase.claim(h.name, h.type);
				row.children = valueRows(cx, value);
				row.facts = factsOf(cx, value, roots);
			} else {
				row.move = 'known';
				row.phrase = phrase.known(h.name, h.type);
				if (value) {
					row.facts = factsOf(cx, value, roots);
					row.using = usingOf(cx, value);
					const va = nested(cx, row, value) ? f.anatomy(value.anatomy) : undefined;
					const fold = va ? outermost(cx, va, row.facts) : null;
					if (fold) {
						row.facts = fold.chips;
						row.using = fold.direct;
						row.from = fold.from;
					}
				}
			}
		}
		row.closes = false;
		row.lines = fresh.length > 1 ? fresh.slice(0, -1).map(local) : [];
		row.stateTerm = body.id;
		row.usedFVars = value ? (f.anatomy(value.anatomy)?.usedFVars ?? []) : [];
		row.usedConstants = value
			? (f.anatomy(value.anatomy)?.constants ?? []).map((c) => f.constantName(c))
			: [];
		if (row.move === 'claim' && (h.type === t.expectedType || h.type === cx.declType))
			row.restates = true;
		inlineProof(row);
		return [row, ...termRows(cx, body)];
	}

	if (k === 'fun') {
		// `fun | 0 => a | n + 1 => b` (a definition by cases): the `match` Lean puts at the `fun`'s
		// own range is its body, one arm a part, never its last arm flattened into it
		// (only when every arm reads as a case; otherwise the last arm stays the body, as before)
		const found = armsMatch(f, t);
		const armRows = found ? destructRows(cx, found, found) : null;
		const arms = armRows ? found : null;
		const body = arms ?? kids[kids.length - 1];
		if (!body || !body.range || !t.range) return [leafRow(cx, t, kids, roots)];
		const fresh = f
			.termLocals(body)
			.filter((l) => !t.ctx.includes(l.fvarId))
			.map(local);
		const range = span(t.range, body.range);
		const row = baseRow(cx, t, range, 'fun');
		row.lean = trimBlock(f.blockText(range));
		const objects = fresh.filter((l) => !l.isProp);
		const props = fresh.filter((l) => l.isProp);
		if (objects.length) {
			row.move = 'take';
			row.phrase = phrase.takeAny(objects);
			row.lines = props;
		} else {
			row.move = 'suppose';
			row.phrase = props.length === 1 ? phrase.suppose(props[0]) : phrase.suppose();
			row.lines = props.length === 1 ? [] : props;
		}
		row.label = body.expectedType ? { text: body.expectedType } : null;
		row.stateTerm = body.id;
		const rest = armRows ?? termRows(cx, body);
		// (a `fun` Lean made for the arms, with no text of its own before them, is no row)
		const written = !arms || !arms.range || start(arms.range) > start(t.range);
		return fresh.length && written ? [row, ...rest] : rest;
	}

	return [leafRow(cx, t, kids, roots)];
}

/**
 * A `match` of several arms at the same range as this term (through children that repeat its
 * range): what Lean makes of `fun | 0 => … | n + 1 => …` and of a definition written by cases.
 */
function armsMatch(f: FileIndex, t: TermStep): TermStep | null {
	for (const c of f.childrenOf.get(t.id) ?? []) {
		if (!isTerm(c) || !sameRange(c.range, t.range)) continue;
		if (kindKey(c.kind) === 'match' && (c.destructure?.alternatives.length ?? 0) >= 2) return c;
		const m = armsMatch(f, c);
		if (m) return m;
	}
	return null;
}

/** The `match` that takes a proof apart at this term: itself, or a child with the same range. */
function destructOf(f: FileIndex, t: TermStep): TermStep | null {
	if (t.destructure && t.isProof !== false) return t;
	for (const c of f.childrenOf.get(t.id) ?? []) {
		if (isTerm(c) && sameRange(c.range, t.range) && kindKey(c.kind) === 'match') {
			const d = destructOf(f, c);
			if (d) return d;
		}
	}
	return null;
}

function hypLine(f: FileIndex, id: string): FactLine | null {
	const h = f.hyp(id);
	if (!h || h.isImplementationDetail || h.isAuxDecl) return null;
	return { name: h.userName, type: { text: h.type }, value: h.value, isProp: h.isProp };
}

/**
 * Taking a proof apart in term mode (`let ⟨a, ha⟩ := e`, `have ⟨a, ha⟩ := e`,
 * `match e with …`). One alternative is the move `obtain` makes, and reads the
 * same: "Obtain" the new names, "from" `e` as written, "which proves" its
 * type. Several alternatives are a split: one case per alternative, labelled
 * by its pattern as written, listing what it introduces and showing what its
 * right side was expected to prove (a term `match` has no goal per case).
 */
function destructRows(cx: TermContext, t: TermStep, m: TermStep): Row[] | null {
	const { f } = cx;
	const d = m.destructure;
	if (!d || !t.range) return null;
	const roots = new Set(cx.byRoots.keys());
	const alts = d.alternatives;
	if (alts.length === 1) {
		const alt = alts[0];
		const rhs = alt.rhsTermStep !== undefined ? f.terms.get(alt.rhsTermStep) : undefined;
		const discStep = d.discriminants[0]?.termStep;
		const disc = discStep !== undefined ? f.terms.get(discStep) : undefined;
		if (!rhs || !disc || !disc.range) return null;
		const fresh = alt.introduced.map((id) => hypLine(f, id)).filter((l): l is FactLine => !!l);
		const objects = fresh.filter((l) => !l.isProp);
		const props = fresh.filter((l) => l.isProp);
		const row = baseRow(cx, t, span(t.range, disc.range), 'obtain');
		row.lean = trimBlock(f.blockText(row.range));
		// the hypotheses the term takes apart are named once, in it, each a handle
		const used = usingOf(cx, disc);
		const from: Seg[] = [
			{ k: 'word', s: WORDS.from },
			{ k: 'code', s: f.text(disc.range).replace(/\s+/g, ' ').trim(), handles: used },
			{ k: 'word', s: WORDS.whichProves },
			{ k: 'expr', f: { text: disc.type } }
		];
		if (objects.length) {
			row.move = 'take';
			row.phrase = [...phrase.obtain(objects), ...from];
			row.lines = props;
		} else {
			row.move = 'known';
			row.phrase = [...phrase.obtain(props), ...from];
		}
		row.label = { text: disc.type };
		row.stateTerm = rhs.id;
		row.facts = factsOf(cx, disc, roots);
		row.using = [];
		row.usedFVars = f.anatomy(disc.anatomy)?.usedFVars ?? [];
		row.usedConstants = (f.anatomy(disc.anatomy)?.constants ?? []).map((c) => f.constantName(c));
		if (hasStructure(f, disc, roots)) row.children = valueRows(cx, disc);
		return [row, ...termRows(cx, rhs)];
	}
	const cases: Row[] = [];
	alts.forEach((alt, i) => {
		const rhs = alt.rhsTermStep !== undefined ? f.terms.get(alt.rhsTermStep) : undefined;
		if (!rhs) return;
		const tag = alt.patterns.map((p) => f.text(p).trim()).join(', ');
		const expected = rhs.expectedType ?? rhs.type;
		const h = baseRow(cx, rhs, armRange(f, alt.patterns[0], alt.rhsRange ?? rhs.range), tag);
		h.id = `m${m.id}-${i}`;
		h.origin = 'branch';
		h.role = 'header';
		h.kind = 'branch';
		h.caseTag = tag;
		h.lines = alt.introduced.map((id) => hypLine(f, id)).filter((l): l is FactLine => !!l);
		h.phrase = phrase.header(undefined, { text: expected });
		h.label = { text: expected };
		h.stateTerm = rhs.id;
		h.children = termRows(cx, rhs);
		cases.push(h);
	});
	if (cases.length < 2) return null;
	const row = baseRow(cx, m, m.range, 'match');
	row.move = 'split';
	row.phrase = phrase.cases(cases.length);
	row.label = m.expectedType ? { text: m.expectedType } : null;
	row.children = cases;
	return [row];
}

/**
 * Where an arm stands: from its bar `|` when its pattern is written on a line above its right
 * side (`| Nat.succ _, p =>` and the value below it), so that the arm is read at its pattern's
 * line; its right side's range otherwise.
 */
function armRange(f: FileIndex, pattern: Range | undefined, rhs: Range | null): Range | null {
	if (!pattern || !rhs || pattern[0] >= rhs[0]) return rhs;
	// (spaces and the bar are one byte and one column each)
	let back = 1;
	while (
		pattern[2] - back >= 0 &&
		(f.bytes[pattern[2] - back] === 0x20 || f.bytes[pattern[2] - back] === 0x09)
	)
		back++;
	if (f.bytes[pattern[2] - back] !== 0x7c) return rhs;
	return [pattern[0], pattern[1] - back, pattern[2] - back, rhs[3], rhs[4], rhs[5]];
}

/** A term-mode `calc`: the block's row, its links as its rows. */
function calcRow(cx: TermContext, t: TermStep): Row | null {
	const { f } = cx;
	const calc = t.calc;
	if (!calc?.proves) return null;
	const steps = linkSteps(calc);
	const roots = cx.byRoots.get(t.id) ?? [];
	const proves = relationFormula(calc.proves);
	const expected =
		calc.expected && calc.expected.text !== calc.proves.text
			? relationFormula(calc.expected)
			: undefined;
	const row = baseRow(cx, t, t.range, 'calc');
	row.move = 'chain';
	row.label = proves;
	row.target = proves;
	row.stateTerm = t.id;
	row.closes = true;
	row.calc = { proves, expected, links: steps.length };
	row.phrase = calcPhrase(proves, expected, steps.length);
	steps.forEach((st, i) => {
		const p = st.proof;
		if (!p || !st.relation) return;
		const link = linkOf(st.relation, i + 1, steps.length);
		let rows: Row[] = [];
		let state: { goal?: string; goalMvar?: string; stateTerm?: number };
		if (p.table === 'tacticSteps') {
			const by = f.tactics.get(p.id);
			rows = tacticRows(
				cx,
				roots.filter((s) => s.id === p.id || under(f, s, p.id))
			);
			const key = by?.goalsBefore[0];
			state = { goal: key, goalMvar: key ? f.goal(key)?.mvarId : undefined };
		} else {
			const te = f.terms.get(p.id);
			if (te) rows = termRows(cx, te);
			state = { stateTerm: p.id };
		}
		const r = linkRow(f, `${t.id}`, i, st, link, rows, state);
		if (r) row.children.push(r);
	});
	row.calc.start = row.children.find((r) => r.link?.k === 1)?.link?.lhs ?? undefined;
	row.lean = trimBlock(f.blockText(t.range));
	return row.children.length ? row : null;
}

/** The parts of an object (a term that is not a proof) that carry proof structure. */
function proofParts(f: FileIndex, t: TermStep, roots: Set<number>): TermStep[] {
	return termKids(f, t)
		.filter((k) => hasStructure(f, k, roots))
		.flatMap((k) => (k.isProof === false ? proofParts(f, k, roots) : [k]));
}

/**
 * The proof of a `show P by …` or `show P from …` that stands as a value (of a `have`, a `let`,
 * a pattern): its own rows, with no row for the `show`, whose statement the claim says.
 */
function shownRows(cx: TermContext, t: TermStep): Row[] | null {
	const { f } = cx;
	if (kindKey(t.kind) !== 'show') return null;
	const same = [t];
	for (let i = 0; i < same.length; i++)
		for (const c of f.childrenOf.get(same[i].id) ?? [])
			if (isTerm(c) && sameRange(c.range, t.range)) same.push(c);
	const by = same.find((x) => cx.byRoots.has(x.id));
	if (by) return tacticRows(cx, cx.byRoots.get(by.id) ?? []);
	return valueRows(cx, t, true);
}

/** The rows that prove a value: its own structure, or that of its structural arguments. */
function valueRows(cx: TermContext, v: TermStep, partsOnly = false): Row[] {
	const { f } = cx;
	const roots = new Set(cx.byRoots.keys());
	if (!partsOnly) {
		const shown = shownRows(cx, v);
		if (shown) return shown;
	}
	if (!partsOnly && (TERM_STRUCTURAL.has(kindKey(v.kind)) || cx.byRoots.has(v.id)))
		return termRows(cx, v);
	const parts = termKids(f, v)
		.filter((k) => hasStructure(f, k, roots))
		// an object makes no row of its own: the proofs inside it do
		.flatMap((k) => (k.isProof === false ? proofParts(f, k, roots) : [k]));
	if (parts.length === 1) return valueRows(cx, parts[0]);
	return parts.map((p, i) => {
		const rows = valueRows(cx, p);
		if (rows.length === 1) return rows[0];
		const row = baseRow(cx, p, p.range, '|');
		row.id = `eb${v.id}-${i}`;
		row.origin = 'branch';
		row.role = 'header';
		row.kind = 'branch';
		row.phrase = phrase.header(undefined, { text: p.expectedType ?? p.type });
		row.label = { text: p.expectedType ?? p.type };
		row.stateTerm = p.id;
		row.children = rows;
		return row;
	});
}

function leafRow(cx: TermContext, t: TermStep, kids: TermStep[], roots: Set<number>): Row {
	const { f } = cx;
	const k = kindKey(t.kind);
	const row = baseRow(
		cx,
		t,
		t.range,
		k === 'anonymousCtor' ? '⟨⟩' : k === 'show' ? 'show' : 'term'
	);
	const a = f.anatomy(t.anatomy);
	const structural = kids.filter((c) => hasStructure(f, c, roots));
	const text = ownText(
		f,
		t.range,
		structural.map((s) => s.range)
	);
	const witnesses = witnessTexts(f, a, text);
	row.label = t.expectedType ? { text: t.expectedType } : { text: t.type };
	// a structural term that fell through to a leaf (a `fun` with no body of its own, as `(a ∈ ·)`
	// elaborates) is read through its parts, or it would come back here
	row.children = structural.length ? valueRows(cx, t, true) : [];
	row.stateTerm = t.id;
	row.usedFVars = a?.usedFVars ?? [];
	row.usedConstants = (a?.constants ?? []).map((c) => f.constantName(c));
	if (witnesses.length) {
		// pointed brackets and functions inside the witness's term are part of its one reading;
		// only a proof with steps of its own (a `by`, a `have`) makes rows under it
		row.children = structural.some((c) => stepsInside(f, c, roots)) ? valueRows(cx, t, true) : [];
		row.move = 'choose';
		row.phrase = phrase.choose(witnesses);
		row.flags.push('witness');
		row.using = structural.length ? [] : usingOf(cx, t);
		row.closes = true;
		return row;
	}
	let facts = factsOf(cx, t, roots);
	const fold = nested(cx, row, t) ? outermost(cx, a!, facts) : null;
	if (fold) facts = fold.chips;
	if (fold && structural.every((c) => absorbed(f, c, roots))) {
		// the functions inside are proofs the chain reads: they make no rows of their own
		structural.length = 0;
		row.children = [];
	}
	if ((t.expectedType ?? '').trim() === 'False' && !structural.length) {
		row.move = 'contradiction';
		row.phrase = phrase.contradiction();
		row.facts = facts;
		row.using = fold ? fold.direct : usingOf(cx, t);
		if (fold) row.from = fold.from;
		row.closes = true;
		return row;
	}
	if (!a) {
		row.move = 'unknown';
		row.phrase = phrase.unknown(text.replace(/\s+/g, ' ').trim());
		return row;
	}
	let lead: string | null = facts[0]?.name ?? null;
	const leadFull = facts[0]?.full;
	const leadSuffix = facts[0]?.suffix;
	if (lead) facts.shift();
	else if (a.headKind === 'fvar' && a.head) lead = f.hyp(a.head)?.userName ?? null;
	row.move = 'use';
	row.phrase = phrase.byClosing(lead);
	if (leadFull)
		for (const sg of row.phrase)
			if (sg.k === 'name') {
				sg.full = leadFull;
				sg.suffix = leadSuffix;
			}
	row.facts = facts;
	row.using = structural.length ? [] : (fold?.direct ?? usingOf(cx, t)).filter((u) => u !== lead);
	if (fold) row.from = fold.from;
	row.closes = true;
	return row;
}

/**
 * A row whose term applies a lemma to a lemma gets their chain, read from the
 * inside out, when it nests more than one lemma (`design/chain.md`).
 */
function nested(cx: TermContext, row: Row, t: TermStep): boolean {
	const { f } = cx;
	const a = f.anatomy(t.anatomy);
	if (!a) return false;
	const named = new Set<string>();
	const fields: FieldUse[] = [];
	const walk = (st: TermStep) => {
		for (const n of (st.namedConstants as string[] | undefined) ?? []) named.add(n);
		const u = st.range ? fieldUse(st.kind, f.text(st.range), st.headConst) : null;
		if (u) fields.push(u);
		for (const c of f.childrenOf.get(st.id) ?? []) if (isTerm(c) && !cx.byRoots.has(c.id)) walk(c);
	};
	walk(t);
	const got = nestedChain(f, a, named, cx.namespaces, fields);
	if (!got) return false;
	row.chains = [got.chain];
	row.lemmas = got.lemmas;
	return true;
}

/** A nested application, folded: see `fedTo`. */
function outermost(cx: TermContext, a: Anatomy, chips: FactChip[]): Fed | null {
	return fedTo(cx.f, a, chips);
}

/** A structural part a nested chain reads in full: a function whose body is a term, with no blocks inside. */
function absorbed(f: FileIndex, t: TermStep, roots: Set<number>): boolean {
	if (roots.has(t.id)) return false;
	const k = kindKey(t.kind);
	if (TERM_STRUCTURAL.has(k) && k !== 'fun') return false;
	return termKids(f, t).every((c) => absorbed(f, c, roots));
}

function factsOf(cx: TermContext, t: TermStep, roots: Set<number>) {
	const { f } = cx;
	const a = f.anatomy(t.anatomy);
	if (!a) return [];
	// What the term's own syntax names, per Lean's record: not what its
	// structural parts (rows of their own) or its `by` blocks name.
	const stop = new Set(
		termKids(f, t)
			.filter((c) => hasStructure(f, c, roots))
			.map((c) => c.id)
	);
	const named: string[] = [];
	const fields: FieldUse[] = [];
	const walk = (st: TacticStep | TermStep) => {
		for (const n of stepNames(st)) if (!named.includes(n)) named.push(n);
		if (isTerm(st) && st.range) {
			const u = fieldUse(st.kind, f.text(st.range), st.headConst);
			if (u) fields.push(u);
		}
		for (const c of f.childrenOf.get(st.id) ?? []) if (isTerm(c) && !stop.has(c.id)) walk(c);
	};
	walk(t);
	const chips = recordedFacts(
		named,
		new Set(a.constants.map((c) => f.constantName(c))),
		t.headConst ?? undefined,
		f.data.constants,
		cx.namespaces
	);
	return t.range ? inWrittenOrder(chips, f.text(t.range), fields) : chips;
}

function usingOf(cx: TermContext, t: TermStep): string[] {
	const { f } = cx;
	const a = f.anatomy(t.anatomy);
	if (!a) return [];
	const locals = f.termLocals(t);
	return a.usedFVars
		.map((id) => locals.find((l) => l.fvarId === id))
		.filter((l): l is Local => !!l && l.isProp && !l.isInst)
		.map((l) => l.name);
}

function baseRow(cx: TermContext, t: TermStep, range: Range | null, tag: string): Row {
	return {
		id: `e${t.id}`,
		origin: 'term',
		role: 'step',
		stepId: t.id,
		kind: t.kind,
		tag,
		range,
		lean: cx.f.blockText(range),
		move: null,
		phrase: [],
		lines: [],
		cases: [],
		after: [],
		closes: false,
		facts: [],
		using: [],
		hints: [],
		flags: [],
		label: null,
		children: [],
		parentId: null,
		depth: 0,
		weight: 0
	};
}

function trimBlock(s: string): string {
	return s.replace(/\s+$/, '');
}
