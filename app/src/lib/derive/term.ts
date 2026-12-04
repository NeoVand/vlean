/**
 * Rows of a term-mode proof, read from `termSteps`: `fun` binders, `have`,
 * `let`, `show`, `suffices`, anonymous constructors and the application at
 * the head. A `by` inside a term continues with tactic rows.
 */
import { ownText } from './effect';
import { recordedFacts, statesType, stepNames } from './facts';
import type { FileIndex, Local } from './file';
import { isSort, start } from './file';
import { TERM_STRUCTURAL, kindKey } from './kinds';
import { phrase } from './phrasebook';
import type { Range, TacticStep, TermStep } from './schema';
import { inlineProof, seqTree, tacticRows, witnessTexts, type BuildContext } from './tactic';
import type { FactLine, Row } from './types';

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

function hasStructure(f: FileIndex, t: TermStep, tacticRoots: Set<number>): boolean {
	if (TERM_STRUCTURAL.has(kindKey(t.kind))) return true;
	if (tacticRoots.has(t.id)) return true;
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
export function byRootsOf(f: FileIndex, steps: TacticStep[]): Map<number, TacticStep[]> {
	const tree = seqTree(f);
	const out = new Map<number, TacticStep[]>();
	for (const s of steps) {
		if (tree.parent.get(s.id) !== null) continue;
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

	if (cx.byRoots.has(t.id)) return tacticRows(cx, cx.byRoots.get(t.id) ?? []);

	if (k === 'let' || k === 'have' || k === 'haveI' || k === 'letI') {
		const body = [...kids].reverse().find((c) => c.range && t.range && c.range[5] === t.range[5]);
		if (!body || !body.range || !t.range) return [leafRow(cx, t, kids, roots)];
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
			if (value && hasStructure(f, value, roots)) {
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
		const body = kids[kids.length - 1];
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
		return fresh.length ? [row, ...termRows(cx, body)] : termRows(cx, body);
	}

	return [leafRow(cx, t, kids, roots)];
}

/** The rows that prove a value: its own structure, or that of its structural arguments. */
function valueRows(cx: TermContext, v: TermStep, partsOnly = false): Row[] {
	const { f } = cx;
	const roots = new Set(cx.byRoots.keys());
	if (!partsOnly && (TERM_STRUCTURAL.has(kindKey(v.kind)) || cx.byRoots.has(v.id)))
		return termRows(cx, v);
	const parts = termKids(f, v).filter((k) => hasStructure(f, k, roots));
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
		row.move = 'choose';
		row.phrase = phrase.choose(witnesses);
		row.flags.push('witness');
		row.using = structural.length ? [] : usingOf(cx, t);
		row.closes = true;
		return row;
	}
	const facts = factsOf(cx, t, roots);
	if ((t.expectedType ?? '').trim() === 'False' && !structural.length) {
		row.move = 'contradiction';
		row.phrase = phrase.contradiction();
		row.facts = facts;
		row.using = usingOf(cx, t);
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
	if (lead) facts.shift();
	else if (a.headKind === 'fvar' && a.head) lead = f.hyp(a.head)?.userName ?? null;
	row.move = 'use';
	row.phrase = phrase.byClosing(lead);
	if (leadFull) for (const sg of row.phrase) if (sg.k === 'name') sg.full = leadFull;
	row.facts = facts;
	row.using = structural.length ? [] : usingOf(cx, t).filter((u) => u !== lead);
	row.closes = true;
	return row;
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
	const walk = (st: TacticStep | TermStep) => {
		for (const n of stepNames(st)) if (!named.includes(n)) named.push(n);
		for (const c of f.childrenOf.get(st.id) ?? []) if (isTerm(c) && !stop.has(c.id)) walk(c);
	};
	walk(t);
	return recordedFacts(
		named,
		new Set(a.constants.map((c) => f.constantName(c))),
		t.headConst ?? undefined,
		f.data.constants,
		cx.namespaces
	);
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
