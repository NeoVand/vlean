/**
 * Part 2 of the stage: the line. Numbers of one ordered type on an axis,
 * placed only by granted order facts (and plain decimal literals by value).
 *
 * Column of a mark = length of the longest known chain below it. The longest
 * chain is the main rail; a mark not ordered against every mark of a rail goes
 * on a lower rail, half a column right, joined by a link to each mark a fact
 * orders it against. A cycle among the granted facts: no line for that type.
 */
import type { PNode } from '../pieces';
import type { Formula } from '../types';
import {
	INTERVALS,
	ORDERED,
	RELATIONS,
	formulaOf,
	literalValue,
	nodeKids,
	numberType,
	quantified,
	rootOf,
	treeOf
} from './read';

/** One side of a fact: a term of an ordered number type. */
export interface Side {
	/** Two terms with the same printed text and type are one mark. */
	key: string;
	text: string;
	formula: Formula;
	type: string;
	value: number | null;
	/** The context variable it is, if it is one. */
	fvar?: string;
	/** A bound variable of the claim's `∃`. */
	bound?: boolean;
}

export interface SpanShape {
	type: string;
	text: string;
	lo?: Side;
	hi?: Side;
	loOpen: boolean;
	hiOpen: boolean;
}

/** What a rule of the line makes of a fact. */
export type LineFact =
	| { k: 'order'; lo: Side; hi: Side; strict: boolean }
	| { k: 'eq'; a: Side; b: Side }
	| { k: 'mem'; elem: Side; span: SpanShape }
	| {
			k: 'band';
			type: string;
			t: Side;
			/** Lean's text with the point left out: `0 ≤ f`, `f ≤ 0`. */
			label: string;
			above: boolean;
	  };

type LocalType = (fvarId: string) => Formula | undefined;

function sideOf(f: Formula, n: PNode, type: string, bound: Set<string>): Side {
	const t = n.term;
	return {
		key: `${type}\u0000${n.text}`,
		text: n.text,
		formula: formulaOf(f, n),
		type,
		value: literalValue(n),
		fvar: t.k === 'fvar' ? t.ref : undefined,
		bound: t.k === 'bound' && !!t.ref && bound.has(t.ref)
	};
}

/** A side's type: its own, or (relations are homogeneous) the other side's. */
function pairType(a: PNode, b: PNode, lt: LocalType): string | null {
	return numberType(a, lt) ?? numberType(b, lt);
}

/** The printed operator between the two sides of a relation. */
function opText(n: PNode): string {
	return n.kids
		.filter((k) => k.kind === 'text')
		.map((k) => k.text)
		.join('')
		.trim();
}

/** `g t` with `g` a context variable and `t` one term of an ordered type. */
function applied(n: PNode, lt: LocalType): { g: PNode; t: PNode; type: string } | null {
	if (n.term.k !== 'sub' || n.term.head) return null;
	const kids = nodeKids(n);
	if (kids.length !== 2 || kids[0].term.k !== 'fvar' || kids[0].s !== n.s) return null;
	const type = numberType(kids[1], lt);
	return type ? { g: kids[0], t: kids[1], type } : null;
}

function spanOf(f: Formula, n: PNode, lt: LocalType, bound: Set<string>): SpanShape | null {
	const shape = n.term.head ? INTERVALS[n.term.head] : undefined;
	if (!shape) return null;
	const ends = nodeKids(n);
	const want = (shape.lo ? 1 : 0) + (shape.hi ? 1 : 0);
	if (ends.length !== want) return null;
	const setType = n.term.type?.startsWith('Set ') ? n.term.type.slice(4) : null;
	const type = ends.map((e) => numberType(e, lt)).find((x) => x) ?? setType;
	if (!type || !Object.values(ORDERED).includes(type)) return null;
	const lo = shape.lo ? sideOf(f, ends[0], type, bound) : undefined;
	const hi = shape.hi ? sideOf(f, ends[shape.lo ? 1 : 0], type, bound) : undefined;
	return { type, text: n.text, lo, hi, loOpen: shape.lo === 'open', hiOpen: shape.hi === 'open' };
}

/** The line's reading of one proposition (a node of a formula), or null if no rule draws it. */
export function lineFactAt(
	f: Formula,
	root: PNode,
	lt: LocalType,
	bound: Set<string> = new Set()
): LineFact | null {
	const head = root.term.head;
	const kids = nodeKids(root);
	if (head && RELATIONS.has(head) && kids.length === 2) {
		const [l, r] = kids;
		const type = pairType(l, r, lt);
		if (!type) return null;
		if (head === 'Eq')
			return { k: 'eq', a: sideOf(f, l, type, bound), b: sideOf(f, r, type, bound) };
		const strict = head === 'LT.lt' || head === 'GT.gt';
		const flip = head === 'GT.gt' || head === 'GE.ge';
		// a band: a literal against `g t`
		for (const [c, gt] of [
			[l, r],
			[r, l]
		] as const) {
			if (c.term.k !== 'lit') continue;
			const app = applied(gt, lt);
			if (!app) continue;
			const cLow = (c === l) !== flip;
			const label =
				c === l
					? `${c.text} ${opText(root)} ${app.g.text}`
					: `${app.g.text} ${opText(root)} ${c.text}`;
			return {
				k: 'band',
				type: app.type,
				t: sideOf(f, app.t, app.type, bound),
				label,
				above: cLow
			};
		}
		const a = sideOf(f, l, type, bound);
		const b = sideOf(f, r, type, bound);
		return flip ? { k: 'order', lo: b, hi: a, strict } : { k: 'order', lo: a, hi: b, strict };
	}
	if (head === 'Membership.mem' && kids.length === 2) {
		const span = spanOf(f, kids[1], lt, bound);
		if (!span) return null;
		const type = numberType(kids[0], lt) ?? span.type;
		if (type !== span.type) return null;
		return { k: 'mem', elem: sideOf(f, kids[0], type, bound), span };
	}
	return null;
}

/** The line's reading of a granted fact (its root only). */
export function lineFact(f: Formula, lt: LocalType): LineFact | null {
	const tree = treeOf(f);
	const root = tree ? rootOf(tree) : null;
	if (!root || quantified(root)) return null;
	return lineFactAt(f, root, lt);
}

/** Interval sets anywhere in a formula (for a tagged fact: the span carries the tag). */
export function spansIn(f: Formula, lt: LocalType): SpanShape[] {
	const tree = treeOf(f);
	if (!tree) return [];
	const out: SpanShape[] = [];
	for (const n of tree.nodes) {
		const s = spanOf(f, n, lt, new Set());
		if (s) out.push(s);
	}
	return out;
}

/** The claim, read for the line: conjuncts (under one `∃` at most), with the bound name. */
export function claimParts(
	f: Formula,
	lt: LocalType
): { bound: string | null; parts: { fact: LineFact | null; node: PNode }[] } {
	const tree = treeOf(f);
	const root = tree ? rootOf(tree) : null;
	if (!root) return { bound: null, parts: [] };
	let body = root;
	let bound: string | null = null;
	if (root.term.head === 'Exists') {
		const kids = nodeKids(root);
		if (kids.length !== 2 || kids[0].term.k !== 'bound' || !kids[0].term.ref)
			return { bound: null, parts: [] };
		bound = kids[0].term.ref;
		body = kids[1];
	} else if (quantified(root)) return { bound: null, parts: [] };
	const names = new Set(bound ? [bound] : []);
	const parts: { fact: LineFact | null; node: PNode }[] = [];
	const walk = (n: PNode) => {
		const kids = nodeKids(n);
		if (n.term.head === 'And' && kids.length === 2) {
			walk(kids[0]);
			walk(kids[1]);
		} else parts.push({ fact: quantified(n) ? null : lineFactAt(f, n, lt, names), node: n });
	};
	walk(body);
	return { bound, parts };
}
