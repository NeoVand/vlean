/**
 * The pieces of a printed formula, from the extractor's tagged terms
 * (`targetTerms`, `typeTerms`): which part of Lean's text is a variable, a
 * constant, a literal or a compound piece with its head. And the typeset
 * layout of the same text, driven only by those heads.
 *
 * Nothing is reprinted: every character on screen is one of Lean's, except
 * `*`, drawn as `·` in the typeset layout, and the parentheses that only
 * grouped an exponent, a radicand, a numerator or a denominator, which the
 * layout itself shows.
 */
import type { Span, Term } from './schema';
import type { Was } from './types';

/** Division and subtraction that are not the school operations. */
export type OpMark = 'natDiv' | 'natSub' | 'intDiv' | 'intMod';

/** The functions behind `/`, `-`, `%` on ℕ and ℤ that differ from school arithmetic. */
const IMPL_MARKS: Record<string, OpMark> = {
	'Nat.div': 'natDiv',
	'Nat.sub': 'natSub',
	'Int.ediv': 'intDiv',
	'Int.div': 'intDiv',
	'Int.emod': 'intMod'
};

export interface PText {
	kind: 'text';
	s: number;
	e: number;
	text: string;
	/** Lean's diff marked it changed. */
	tint?: boolean;
	/** A change drawn on the formula (the picture's marks, shape/marks.ts): what it is. */
	how?: How;
	mark?: OpMark;
}

/**
 * A change drawn on the formula by the picture of how a proof moves (shape/marks.ts),
 * given as spans tagged `went` or `came`: the part that goes at the next step, the part
 * that came at this one, or both. Drawn as a tint of its own kind.
 */
export type How = 'went' | 'came' | 'both';
const HOW_CODE: Record<string, number> = { went: 2, came: 3 };
const HOW: (How | undefined)[] = [undefined, undefined, 'went', 'came', 'both'];
/** The tint codes of a text: 1 Lean's, 2 went, 3 came, 4 both. */
export function tintCodes(n: number, spans: Span[]): Uint8Array {
	const tint = new Uint8Array(n);
	for (const sp of spans) {
		const c = HOW_CODE[sp.tag] ?? 1;
		for (let i = Math.max(0, sp.s); i < Math.min(n, sp.e); i++)
			tint[i] = (tint[i] === 2 && c === 3) || (tint[i] === 3 && c === 2) ? 4 : Math.max(tint[i], c);
	}
	return tint;
}
export const howOf = (code: number): How | undefined => HOW[code];

export interface PNode {
	kind: 'node';
	s: number;
	e: number;
	/** Index of the term in the formula's term list. */
	index: number;
	term: Term;
	text: string;
	kids: (PNode | PText)[];
}

export interface PRoot {
	kind: 'root';
	text: string;
	kids: (PNode | PText)[];
	nodes: PNode[];
}

const NAT = new Set(['ℕ']);
const INT = new Set(['ℤ']);
/** Division drawn as a fraction only at these types. */
export const FIELD_TYPES = new Set(['ℝ', 'ℚ', 'ℂ', 'ℝ≥0', 'ℚ≥0']);

function opMark(t: Term): OpMark | undefined {
	if (t.k !== 'sub') return undefined;
	// the record says which function runs: that decides
	if (t.impl) return IMPL_MARKS[t.impl];
	if (!t.type) return undefined;
	if (t.head === 'HDiv.hDiv' && NAT.has(t.type)) return 'natDiv';
	if (t.head === 'HDiv.hDiv' && INT.has(t.type)) return 'intDiv';
	if (t.head === 'HSub.hSub' && NAT.has(t.type)) return 'natSub';
	return undefined;
}

/**
 * Nest the terms by their ranges (outer first, as the extractor lists them)
 * and fill the gaps with Lean's text. A term that crosses a neighbour or falls
 * outside the text is dropped. Two terms with the same range nest, the first
 * outside. Text runs are split where Lean's diff spans begin and end.
 */
export function pieceTree(text: string, terms: Term[] = [], spans: Span[] = []): PRoot {
	const cps = Array.from(text);
	const n = cps.length;
	const tint = tintCodes(n, spans);
	const order = terms
		.map((t, index) => ({ t, index }))
		.filter(({ t }) => t.s >= 0 && t.e <= n && t.s < t.e)
		.sort((a, b) => a.t.s - b.t.s || b.t.e - a.t.e || a.index - b.index);

	interface Open {
		s: number;
		e: number;
		node: PNode | null;
		inner: Open[];
	}
	const root: Open = { s: 0, e: n, node: null, inner: [] };
	const stack: Open[] = [root];
	const nodes: PNode[] = [];
	for (const { t, index } of order) {
		while (stack.length > 1 && t.s >= stack[stack.length - 1].e) stack.pop();
		const top = stack[stack.length - 1];
		if (t.e > top.e) continue;
		const node: PNode = {
			kind: 'node',
			s: t.s,
			e: t.e,
			index,
			term: t,
			text: cps.slice(t.s, t.e).join(''),
			kids: []
		};
		nodes.push(node);
		const o: Open = { s: t.s, e: t.e, node, inner: [] };
		top.inner.push(o);
		stack.push(o);
	}

	const fill = (o: Open): (PNode | PText)[] => {
		const out: (PNode | PText)[] = [];
		let at = o.s;
		const mark = o.node ? opMark(o.node.term) : undefined;
		const gap = (from: number, to: number) => {
			for (const piece of split(cps, from, to, tint)) {
				if (mark) out.push(...markOp(piece, mark));
				else out.push(piece);
			}
		};
		for (const c of o.inner) {
			if (c.s > at) gap(at, c.s);
			const node = c.node as PNode;
			node.kids = fill(c);
			out.push(node);
			at = c.e;
		}
		if (at < o.e) gap(at, o.e);
		return out;
	};
	return { kind: 'root', text, kids: fill(root), nodes };
}

function split(cps: string[], from: number, to: number, tint: Uint8Array): PText[] {
	const out: PText[] = [];
	let a = from;
	for (let i = from + 1; i <= to; i++) {
		if (i === to || tint[i] !== tint[a]) {
			const how = howOf(tint[a]);
			out.push({
				kind: 'text',
				s: a,
				e: i,
				text: cps.slice(a, i).join(''),
				tint: tint[a] > 0,
				...(how ? { how } : {})
			});
			a = i;
		}
	}
	return out;
}

/** Split the operator out of a gap of a marked node, so it can carry its mark. */
function markOp(t: PText, mark: OpMark): PText[] {
	const op = mark === 'natSub' ? '-' : mark === 'intMod' ? '%' : '/';
	const m = new RegExp(`(^|\\s)\\${op}(\\s|$)`).exec(t.text);
	if (!m) return [t];
	const i = m.index + m[1].length;
	const cps = Array.from(t.text.slice(0, i)).length;
	const parts: PText[] = [];
	const before = t.text.slice(0, i);
	const after = t.text.slice(i + 1);
	if (before) parts.push({ ...t, e: t.s + cps, text: before });
	parts.push({
		kind: 'text',
		s: t.s + cps,
		e: t.s + cps + 1,
		text: op,
		tint: t.tint,
		how: t.how,
		mark
	});
	if (after) parts.push({ ...t, s: t.s + cps + 1, text: after });
	return parts;
}

/** The typeset layout: a tree the renderer turns into MathML. */
export type M =
	| { t: 'text'; text: string; mark?: OpMark; tint?: boolean; how?: How; fence?: boolean }
	/** Lean's mark on a name the proof cannot use (`✝`, `✝¹`): one small raised mark, not an operator. */
	| { t: 'inacc'; text: string }
	/** An operator drawn with another glyph: `*` as `·`. */
	| { t: 'op'; text: string; lean: string; tint?: boolean; how?: How }
	/** A piece of the formula: a handle, wrapping its layout. */
	| { t: 'node'; p: PNode; kids: M[] }
	| { t: 'sup'; base: M[]; exp: M[] }
	| { t: 'frac'; num: M[]; den: M[] }
	| { t: 'sqrt'; arg: M[] }
	| { t: 'under'; sign: string; under: M[]; body: M[] };

type Kid = PNode | PText;

/** Whether the node's own text is wrapped in one pair of parentheses that match each other. */
function wrapped(n: PNode): boolean {
	const k = n.kids;
	if (k.length < 2) return false;
	const first = k[0];
	const last = k[k.length - 1];
	if (first.kind !== 'text' || last.kind !== 'text') return false;
	if (!first.text.startsWith('(') || !last.text.endsWith(')')) return false;
	let depth = 0;
	const cps = Array.from(n.text);
	for (let i = 0; i < cps.length; i++) {
		if (cps[i] === '(') depth++;
		else if (cps[i] === ')') depth--;
		if (depth === 0 && i < cps.length - 1) return false;
	}
	return true;
}

/** The node's kids without its outer parentheses. */
function unwrap(n: PNode): Kid[] {
	const k = [...n.kids];
	const first = k[0] as PText;
	const last = k[k.length - 1] as PText;
	k[0] = { ...first, text: first.text.slice(1), s: first.s + 1 };
	const lt = (k[k.length - 1] as PText).text;
	k[k.length - 1] = { ...(k[k.length - 1] as PText), text: lt.slice(0, -1), e: last.e - 1 };
	return k.filter((x) => x.kind === 'node' || x.text.length > 0);
}

/** `A op B` with nothing else than spaces around the operator. */
function binary(kids: Kid[], op: string): [PNode, PNode] | null {
	const sig = kids.filter((k) => k.kind === 'node' || k.text.trim() !== '');
	if (sig.length !== 3) return null;
	const [a, o, b] = sig;
	if (a.kind !== 'node' || b.kind !== 'node' || o.kind !== 'text') return null;
	return o.text.trim() === op ? [a, b] : null;
}

const INACC = /✝[⁰¹²³⁴⁵⁶⁷⁸⁹]*/gu;

function textM(t: PText): M[] {
	const out: M[] = [];
	let last = 0;
	const plain = (text: string) =>
		out.push({ t: 'text', text, mark: t.mark, tint: t.tint, ...(t.how ? { how: t.how } : {}) });
	for (const m of t.text.matchAll(INACC)) {
		if (m.index > last) plain(t.text.slice(last, m.index));
		out.push({ t: 'inacc', text: m[0] });
		last = m.index + m[0].length;
	}
	if (last < t.text.length || !out.length) plain(t.text.slice(last));
	return out;
}

/**
 * Lay out a formula. Returns null when the formula spans several lines (it is
 * then shown as Lean prints it) or has no pieces.
 */
export function layout(root: PRoot): M[] | null {
	// a formula Lean printed on several lines is typeset too: it is broken by its
	// term tree (Formula.svelte), and Lean's line ends are spaces
	if (!root.nodes.length) return null;
	return root.kids.flatMap((k) => (k.kind === 'text' ? textM(k) : lay(k, false)));
}

/**
 * For a typeset formula broken by its term tree (Formula.svelte): one piece laid
 * out whole, a text of the piece, and whether a piece is drawn as a shape
 * (a power, a fraction, a root, a big operator) that is never broken. In a
 * product (`*` drawn as `·`) the sign is the only text that changes.
 */
export function layPiece(n: PNode): M[] {
	return lay(n, false);
}
export function layText(t: PText, product = false): M[] {
	if (product && t.text.trim() === '*')
		return [{ t: 'op', text: '·', lean: t.text, tint: t.tint, how: t.how }];
	return textM(t);
}
export function isShape(n: PNode): boolean {
	const m = lay(n, false)[0];
	return (
		m?.t === 'node' &&
		m.kids.some((k) => k.t === 'sup' || k.t === 'frac' || k.t === 'sqrt' || k.t === 'under')
	);
}
export function isProduct(n: PNode): boolean {
	if (n.term.k !== 'sub' || n.term.head !== 'HMul.hMul') return false;
	// `(a * b)`: the brackets Lean printed around it are the piece's own
	return !!binary(wrapped(n) ? unwrap(n) : n.kids, '*');
}

/** Lay out a list of kids as they are. */
function plain(kids: Kid[]): M[] {
	return kids.flatMap((k) => (k.kind === 'text' ? textM(k) : lay(k, false)));
}

/**
 * One piece. `grouped`: its place in the layout already groups it (an
 * exponent, a radicand, a numerator, a denominator), so parentheses Lean
 * printed only to group it are not drawn.
 */
function lay(n: PNode, grouped: boolean): M[] {
	const paren = wrapped(n);
	const kids = paren ? unwrap(n) : n.kids;
	const core = layCore(n, kids);
	const open: M[] = paren && !grouped ? [{ t: 'text', text: '(', fence: true }] : [];
	const close: M[] = paren && !grouped ? [{ t: 'text', text: ')', fence: true }] : [];
	return [{ t: 'node', p: n, kids: [...open, ...core, ...close] }];
}

function layCore(n: PNode, kids: Kid[]): M[] {
	const head = n.term.k === 'sub' ? n.term.head : undefined;
	if (head === 'HPow.hPow') {
		const ab = binary(kids, '^');
		if (ab) return [{ t: 'sup', base: lay(ab[0], false), exp: lay(ab[1], true) }];
	}
	if (head === 'HDiv.hDiv' && n.term.type && FIELD_TYPES.has(n.term.type)) {
		const ab = binary(kids, '/');
		if (ab) return [{ t: 'frac', num: lay(ab[0], true), den: lay(ab[1], true) }];
	}
	if (head === 'HMul.hMul') {
		const ab = binary(kids, '*');
		if (ab) {
			const op = kids.find((k): k is PText => k.kind === 'text' && k.text.trim() === '*');
			return [
				...lay(ab[0], false),
				{ t: 'op', text: '·', lean: op?.text ?? ' * ', tint: op?.tint, how: op?.how },
				...lay(ab[1], false)
			];
		}
	}
	if (head === 'Real.sqrt') {
		const sig = kids.filter((k) => k.kind === 'node' || k.text.trim() !== '');
		if (
			sig.length === 2 &&
			sig[0].kind === 'text' &&
			sig[0].text.trim() === '√' &&
			sig[1].kind === 'node'
		)
			return [{ t: 'sqrt', arg: lay(sig[1], true) }];
	}
	if (head === 'Finset.sum' || head === 'Finset.prod') {
		const big = bigOp(kids);
		if (big) return [big];
	}
	return plain(kids);
}

/** `∑ k ∈ s, f k`: everything between the sign and the first comma at this level goes under the sign. */
function bigOp(kids: Kid[]): M | null {
	const first = kids[0];
	if (!first || first.kind !== 'text') return null;
	const m = /^\s*([∑∏])\s*/u.exec(first.text);
	if (!m) return null;
	const rest: Kid[] = [{ ...first, text: first.text.slice(m[0].length) }, ...kids.slice(1)];
	const under: Kid[] = [];
	const body: Kid[] = [];
	let found = false;
	for (const k of rest) {
		if (found) {
			body.push(k);
			continue;
		}
		if (k.kind === 'text') {
			const i = k.text.indexOf(',');
			if (i >= 0) {
				found = true;
				if (i > 0) under.push({ ...k, text: k.text.slice(0, i) });
				const after = k.text.slice(i + 1).replace(/^\s+/, '');
				if (after) body.push({ ...k, text: after });
				continue;
			}
		}
		under.push(k);
	}
	if (!found) return null;
	return {
		t: 'under',
		sign: m[1],
		under: plain(under.filter((k) => k.kind === 'node' || k.text.length)),
		body: plain(body)
	};
}

/** The Lean text of a laid-out list, for checks: what the layout keeps of Lean's characters. */
export function leanOf(ms: M[]): string {
	return ms
		.map((m) => {
			switch (m.t) {
				case 'text':
				case 'inacc':
					return m.text;
				case 'op':
					return m.lean;
				case 'node':
					return leanOf(m.kids);
				case 'sup':
					return `${leanOf(m.base)} ^ ${leanOf(m.exp)}`;
				case 'frac':
					return `${leanOf(m.num)} / ${leanOf(m.den)}`;
				case 'sqrt':
					return `√${leanOf(m.arg)}`;
				case 'under':
					return `${m.sign} ${leanOf(m.under)}, ${leanOf(m.body)}`;
			}
		})
		.join('');
}

/**
 * Every printed text of the file the extractor tagged (goal targets,
 * hypothesis types and values), with its pieces. A text printed in several
 * places is kept only if every place gave it the same pieces (heads, kinds
 * and types); the variable ids are kept only if those agree too, otherwise a
 * variable piece is known by its name alone.
 */
export function termIndex(data: {
	goals: Record<string, { type: string; targetTerms?: Term[]; targetTermsText?: string }>;
	hyps: Record<
		string,
		{
			type: string;
			value?: string;
			typeTerms?: Term[];
			valueTerms?: Term[];
			typeTermsText?: string;
			valueTermsText?: string;
		}
	>;
}): Map<string, Term[]> {
	const seen = new Map<string, { terms: Term[]; shape: string; refs: string; ok: boolean }>();
	const shapeOf = (ts: Term[]) =>
		JSON.stringify(ts.map((t) => [t.s, t.e, t.k, t.k === 'fvar' ? '' : t.ref, t.head, t.type]));
	const refsOf = (ts: Term[]) => JSON.stringify(ts.map((t) => (t.k === 'fvar' ? t.ref : '')));
	const add = (text: string | undefined, terms: Term[] | undefined, other: string | undefined) => {
		if (!text || !terms?.length || other !== undefined) return;
		const shape = shapeOf(terms);
		const refs = refsOf(terms);
		const e = seen.get(text);
		if (!e) seen.set(text, { terms, shape, refs, ok: true });
		else if (e.shape !== shape) e.ok = false;
		else if (e.refs !== refs)
			e.terms = e.terms.map((t) => (t.k === 'fvar' ? { ...t, ref: undefined } : t));
	};
	for (const g of Object.values(data.goals)) add(g.type, g.targetTerms, g.targetTermsText);
	for (const h of Object.values(data.hyps)) {
		add(h.type, h.typeTerms, h.typeTermsText);
		add(h.value, h.valueTerms, h.valueTermsText);
	}
	const out = new Map<string, Term[]>();
	for (const [text, e] of seen) if (e.ok) out.set(text, e.terms);
	return out;
}

/**
 * `name : type` as one formula, the type's pieces and diff spans moved along,
 * and the name itself a variable piece (the local's id when known).
 */
export function named(
	name: string,
	f: { text: string; spans?: Span[]; terms?: Term[]; was?: Was },
	fvarId?: string
): { text: string; spans?: Span[]; terms?: Term[]; was?: Was } {
	const k = Array.from(name).length + 3;
	return {
		text: `${name} : ${f.text}`,
		was: f.was,
		spans: f.spans?.map((sp) => ({ ...sp, s: sp.s + k, e: sp.e + k })),
		terms: f.terms
			? [
					{ s: 0, e: k - 3, k: 'fvar', ref: fvarId },
					...f.terms.map((t) => ({ ...t, s: t.s + k, e: t.e + k }))
				]
			: undefined
	};
}

/**
 * Several names of one type as one formula (`a b c d : ℕ`): each name a
 * variable piece with its own local's id, the type's pieces moved along.
 */
export function namedMany(
	names: { name: string; fvarId?: string }[],
	f: { text: string; spans?: Span[]; terms?: Term[]; was?: Was }
): { text: string; spans?: Span[]; terms?: Term[]; was?: Was } {
	const head = names.map((n) => n.name).join(' ');
	const k = Array.from(head).length + 3;
	let at = 0;
	const own: Term[] = names.map((n) => {
		const s = at;
		at += Array.from(n.name).length + 1;
		return { s, e: s + Array.from(n.name).length, k: 'fvar', ref: n.fvarId };
	});
	return {
		text: `${head} : ${f.text}`,
		was: f.was,
		spans: f.spans?.map((sp) => ({ ...sp, s: sp.s + k, e: sp.e + k })),
		terms: f.terms ? [...own, ...f.terms.map((t) => ({ ...t, s: t.s + k, e: t.e + k }))] : undefined
	};
}

/**
 * Where a typeset formula may break, as nested groups of one-line chunks.
 * Each chunk after the first of a group starts with its operator. The
 * outermost connective (`↔ → ∧ ∨`) breaks first, then the outermost relation,
 * then `+` and `-`, then `·`. A piece with no operator at its top (in
 * parentheses, a fraction, a root, a big operator) is never broken.
 */
export type WrapItem = { k: 'math'; ms: M[] } | { k: 'group'; items: WrapItem[] };

const CONNECTIVES = new Set(['↔', '→', '∧', '∨']);
const RELATIONS = new Set(['=', '≠', '≤', '<', '≥', '>', '∣', '∈', '∉', '⊆', '⊂', '⊇', '⊃', '≡']);
const LEVELS: ((m: M) => boolean)[] = [
	(m) => m.t === 'text' && !m.fence && CONNECTIVES.has(m.text.trim()),
	(m) => m.t === 'text' && !m.fence && RELATIONS.has(m.text.trim()),
	(m) => m.t === 'text' && !m.fence && (m.text.trim() === '+' || m.text.trim() === '-'),
	(m) => m.t === 'op' && m.text === '·'
];

/** Through the pieces that wrap the whole list without parentheses of their own. */
function topOf(ms: M[]): M[] {
	let cur = ms;
	while (
		cur.length === 1 &&
		cur[0].t === 'node' &&
		!(cur[0].kids[0]?.t === 'text' && cur[0].kids[0].fence)
	)
		cur = cur[0].kids;
	return cur;
}

function prepend(op: M, item: WrapItem): WrapItem {
	return item.k === 'math'
		? { k: 'math', ms: [op, ...item.ms] }
		: { k: 'group', items: [prepend(op, item.items[0]), ...item.items.slice(1)] };
}

function planWrap(ms: M[], from: number): { level: number; items: WrapItem[] } {
	for (let l = from; l < LEVELS.length; l++) {
		const kids = topOf(ms);
		const at = kids.flatMap((m, i) => (i > 0 && LEVELS[l](m) ? [i] : []));
		if (!at.length) continue;
		const parts = [kids.slice(0, at[0]), ...at.map((a, j) => kids.slice(a, at[j + 1]))];
		const items: WrapItem[] = [];
		parts.forEach((p, i) => {
			if (i === 0) {
				// a left-nested chain at the same level (`a + b + c`) joins this group; a deeper split nests
				const sub = planWrap(p, l);
				if (sub.level === l) items.push(...sub.items);
				else items.push(sub.items.length === 1 ? sub.items[0] : { k: 'group', items: sub.items });
				return;
			}
			const [op, ...rest] = p;
			const sub = planWrap(rest, l + 1);
			const inner: WrapItem =
				sub.items.length === 1 ? sub.items[0] : { k: 'group', items: sub.items };
			items.push(prepend(op, inner));
		});
		return { level: l, items };
	}
	return { level: -1, items: [{ k: 'math', ms }] };
}

/** The wrap plan of a layout: a single chunk when nothing can break. */
export function wrapPlan(ms: M[]): WrapItem[] {
	return planWrap(ms, 0).items;
}

/**
 * A formula shortened to at most its first and last `keep` characters around
 * an ellipsis, cut only at a boundary: where one of Lean's tagged pieces
 * starts or ends, or next to a space. Never inside a symbol written with
 * several characters (`''`, `⁻¹`, `∘`). Unchanged when short enough.
 */
export function shorten(f: { text: string; terms?: Term[] }, keep = 8): string {
	const c = Array.from(f.text);
	const n = c.length;
	if (n <= 2 * keep + 2) return f.text;
	const ok = new Set<number>([0, n]);
	for (const t of f.terms ?? []) {
		ok.add(t.s);
		ok.add(t.e);
	}
	for (let i = 1; i < n; i++) if (/\s/u.test(c[i - 1]) || /\s/u.test(c[i])) ok.add(i);
	let a = 0;
	for (const b of ok) if (b <= keep && b > a) a = b;
	let z = n;
	for (const b of ok) if (b >= n - keep && b < z) z = b;
	if (z <= a) return f.text;
	return `${c.slice(0, a).join('').trimEnd()}…${c.slice(z).join('').trimStart()}`;
}
