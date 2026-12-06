/**
 * A step drawn on the formula (the view "Lean and picture", a trial): between a box
 * and the box it came from (`from`), the smallest parts that differ. In the box above
 * they are marked as going (slanted ticks under them), in the box below as come (shaded,
 * with a line under them): told apart by their pattern, not by their colour alone. The
 * marks are spans on the formula's text (tagged `went`, `came`), drawn by Formula as its
 * tints are: on whole characters, never from inside a word, and taking no room.
 *
 * Found on Lean's pieces (`pieceTree`, from the extractor's tagged terms), never on the
 * text: two pieces are walked into together while they are the same kind of piece with
 * the same head, the same number of inner pieces and the same text between them; where
 * that fails, `pair` says what of the two is the change: a wrapper round a piece that
 * stayed (a cast, a `¬`, a function applied to it), a frame round pieces that stayed
 * (`A ↔ B` kept as `A → B`), what opened (`∃ r, P r` to `P y`), or else the two pieces.
 * A change of the formula's own top with nothing of it kept is not marked.
 *
 * Nothing is marked when too much changed: when the marked parts hold more than
 * `TOO_MUCH` of the characters (spaces left out) of both formulas, little is left that
 * stayed, and the reader is better served by the two boxes as they are. (Of both: a
 * short `0 ≤ q` that becomes `0 ≤ q' * q'` keeps its frame, and that is worth seeing.)
 * And nothing is compared where a box is not one formula with Lean's pieces (words
 * around several formulas, a "not" said in words, a formula no pieces were found for).
 */
import { pieceTree, type PNode, type PText } from '#lib/derive/pieces.js';
import type { Formula, Span, Term } from '#lib/derive/index.js';
import type { Say } from '#lib/reading/sentences.js';
import { termsOf } from '#lib/ui/termsof.js';
import type { LeftBox, Moves } from './moves';

/** Past this share of a formula's characters marked, nothing is marked. */
export const TOO_MUCH = 0.6;

export type Change =
	/**
	 * The pieces (indices in the formula's terms, as drawn: `data-p`; `WHOLE` for the whole
	 * formula) that went and came. `keep`: pieces inside a marked one that are not the change
	 * (a wrapper's old piece, the sides around a changed connective): drawn unmarked.
	 */
	| { k: 'marked'; going: Mark[]; came: Mark[] }
	| { k: 'same' }
	/** Nothing marked: the formula's top changed (`the top`), or more than TOO_MUCH of both. */
	| { k: 'too much'; why: 'the top' | 'the share' }
	| { k: 'cannot'; why: string };

/** A marked piece (`data-p`, or `WHOLE`) and the pieces inside it that are not the change. */
export type Mark = { p: number; keep: number[] };

/** The whole formula, as a marked piece (its own text changed around sides that stayed). */
export const WHOLE = -1;

type Kid = PNode | PText;

const key = (n: PNode) => `${n.term.k}|${n.term.head ?? n.term.ref ?? ''}`;
/** The pieces inside, and the text between them, spaces left out. */
const frame = (kids: Kid[]) =>
	kids.map((k) => (k.kind === 'node' ? '\u0000' : k.text.replace(/\s+/gu, ''))).join('');
const size = (s: string) => Array.from(s.replace(/\s+/gu, '')).length;
/** A piece's text without spaces and without one pair of brackets round it all. */
const bare = (s: string) => {
	const t = s.replace(/\s+/gu, '');
	return t.startsWith('(') && t.endsWith(')') ? t.slice(1, -1) : t;
};
const nodes = (kids: Kid[]) => kids.filter((k): k is PNode => k.kind === 'node');

/** A marked piece: the piece, and the pieces inside it that stayed. */
type Marked = { n: PNode | null; keep: PNode[] };

/** A wrapper's own parts: its pieces, and those of a piece of the same range nested in it. */
function parts(w: PNode): PNode[] {
	const out = nodes(w.kids);
	for (const k of out) if (k.s === w.s && k.e === w.e) out.push(...nodes(k.kids));
	return out;
}

/**
 * Two pieces that differ and cannot be walked into together: what of them is the change.
 * - The same pieces inside, pairwise, in another frame (`A ↔ B` kept as `A → B`): the frame,
 *   the pieces kept.
 * - The piece below holds the piece above whole (a cast `↑(…)`, a `¬`, a function applied
 *   to it), as one of its own parts: the wrapper came; nothing went.
 * - The piece above holds the piece below whole: the wrapper went; nothing came.
 * - The piece above opens to a part in the frame of the piece below (`∃ r, q = r * r` to
 *   `↑q = ↑(y * y)`, `∀ x, P x` to `P x`): what opened went, and the part and the piece
 *   below are walked together.
 * - Else the two pieces.
 * (What a wrapper holds is one of its own parts, not a piece deep inside it: `0 ≤ 2` does
 * not keep the `2` of `(2 ^ 2) ^ k`.)
 */
function pair(
	x: PNode | null,
	xs: Kid[],
	y: PNode | null,
	ys: Kid[],
	going: Marked[],
	came: Marked[]
): void {
	const xn = nodes(xs);
	const yn = nodes(ys);
	if (xn.length && xn.length === yn.length && xn.every((k, i) => k.text === yn[i].text)) {
		going.push({ n: x, keep: xn });
		came.push({ n: y, keep: yn });
		return;
	}
	if (x && y) {
		for (const z of parts(y))
			if (bare(z.text) === bare(x.text)) return void came.push({ n: y, keep: [z] });
		for (const z of parts(x))
			if (bare(z.text) === bare(y.text)) return void going.push({ n: x, keep: [z] });
	}
	if (x) {
		const opened = parts(x).findLast((z) => z.kids.length && frame(z.kids) === frame(ys));
		if (opened) {
			going.push({ n: x, keep: [opened] });
			walk(opened.kids, ys, going, came);
			return;
		}
	}
	going.push({ n: x, keep: [] });
	came.push({ n: y, keep: [] });
}

/** Walk two lists of pieces that stand in the same frame; the pieces that differ, pairwise. */
function walk(a: Kid[], b: Kid[], going: Marked[], came: Marked[]) {
	const an = nodes(a);
	const bn = nodes(b);
	an.forEach((x, i) => {
		const y = bn[i];
		if (x.text === y.text) return;
		if (key(x) === key(y) && x.kids.length && frame(x.kids) === frame(y.kids)) {
			walk(x.kids, y.kids, going, came);
			return;
		}
		// two pieces of one range nest (the outer first): the change is the outer one
		pair(x, x.kids, y, y.kids, going, came);
	});
}

/** The change from one formula (above) to the next (below), on their pieces. */
export function changeOf(
	above: { text: string; terms: Term[] },
	below: { text: string; terms: Term[] }
): Change {
	if (above.text === below.text) return { k: 'same' };
	const a = pieceTree(above.text, above.terms);
	const b = pieceTree(below.text, below.terms);
	const going: Marked[] = [];
	const came: Marked[] = [];
	if (frame(a.kids) !== frame(b.kids)) {
		// the formula's own frame changed: marked only where a part of it stayed. (A formula
		// that is one piece is that piece.)
		const one = (r: typeof a) => {
			const ns = nodes(r.kids);
			return ns.length === 1 && size(ns[0].text) === size(r.text) ? ns[0] : null;
		};
		const x = one(a);
		const y = one(b);
		pair(x, x ? x.kids : a.kids, y, y ? y.kids : b.kids, going, came);
		if (![...going, ...came].some((m) => m.keep.length)) return { k: 'too much', why: 'the top' };
	} else walk(a.kids, b.kids, going, came);
	if (!going.length && !came.length)
		return { k: 'cannot', why: 'the pieces do not tell the change' };
	// the formula's own top piece changed whole (its head, or the text between its parts)
	const whole = (ms: Marked[], all: string) =>
		ms.some((m) => !m.keep.length && (!m.n || size(m.n.text) === size(all)));
	if (whole(going, above.text) || whole(came, below.text)) return { k: 'too much', why: 'the top' };
	// a marked piece counts its own characters, not those of the pieces kept in it
	const own = (m: Marked, all: string) =>
		size(m.n ? m.n.text : all) - m.keep.reduce((s, k) => s + size(k.text), 0);
	const share = (ms: Marked[], all: string) =>
		ms.reduce((s, m) => s + own(m, all), 0) / Math.max(1, size(all));
	if (share(going, above.text) > TOO_MUCH && share(came, below.text) > TOO_MUCH)
		return { k: 'too much', why: 'the share' };
	const ix = (ms: Marked[]): Mark[] =>
		ms.map((m) => ({ p: m.n ? m.n.index : WHOLE, keep: m.keep.map((k) => k.index) }));
	return { k: 'marked', going: ix(going), came: ix(came) };
}

/** A box's one formula, with Lean's pieces; or why it has none. */
function formulaOf(
	say: Say,
	terms: (text: string) => Term[] | undefined
): { f: Formula; terms: Term[] } | string {
	const ms = say.filter((p) => p.t === 'math');
	if (ms.length !== 1) return ms.length ? 'several formulas' : 'no formula';
	const p = ms[0];
	if (p.t !== 'math') return 'no formula';
	if (p.not) return 'a "not" said in words';
	const t = p.f.terms ?? termsOf(p.f.text, terms);
	if (!t?.length) return 'no pieces';
	return { f: p.f, terms: t };
}

export interface BoxChange {
	/** The box above (`from`) and the box below, by id. */
	above: string;
	below: string;
	change: Change;
}

/** Every box with a `from` in a proof's picture, and its change from that box. */
export function changesOf(moves: Moves, terms: (text: string) => Term[] | undefined): BoxChange[] {
	const says = new Map<string, Say>();
	for (const r of moves.rows) {
		for (const b of r.known) says.set(b.id, b.say);
		for (const b of r.left) if (b.kind !== 'done') says.set(b.id, b.say);
	}
	const out: BoxChange[] = [];
	for (const r of moves.rows)
		for (const b of [...r.known, ...r.left]) {
			if (!b.from || b.kind === 'done') continue;
			const up = says.get(b.from);
			if (!up) continue;
			const x = formulaOf(up, terms);
			const y = formulaOf(b.say, terms);
			const change: Change =
				typeof x === 'string'
					? { k: 'cannot', why: `above: ${x}` }
					: typeof y === 'string'
						? { k: 'cannot', why: `below: ${y}` }
						: changeOf({ text: x.f.text, terms: x.terms }, { text: y.f.text, terms: y.terms });
			out.push({ above: b.from, below: b.id, change });
		}
	return out;
}

/** A marked piece's characters, the pieces it keeps left out. */
function cut(text: string, m: Mark, terms: Term[]): [number, number][] {
	const cps = Array.from(text);
	const at = (p: number): [number, number] =>
		p === WHOLE ? [0, cps.length] : [terms[p].s, terms[p].e];
	let out: [number, number][] = [at(m.p)];
	for (const k of m.keep) {
		const [ks, ke] = at(k);
		out = out.flatMap(([s, e]): [number, number][] =>
			ke <= s || ks >= e
				? [[s, e]]
				: ([...(ks > s ? [[s, ks]] : []), ...(ke < e ? [[ke, e]] : [])] as [number, number][])
		);
	}
	// (spaces at its ends stay in it: a text of Lean's cut at a space is spaced anew, and the
	// mark would change the formula's width)
	return out.filter(([s, e]) => e > s);
}

/**
 * The marks of a proof's picture, box by box (by id): spans on the box's formula, tagged
 * `went` (it goes at the next step) or `came` (it came at this one). Formula draws them.
 */
export function marksOf(
	moves: Moves,
	terms: (text: string) => Term[] | undefined
): Map<string, Span[]> {
	const says = new Map<string, Say>();
	for (const r of moves.rows) {
		for (const b of r.known) says.set(b.id, b.say);
		for (const b of r.left) if (b.kind !== 'done') says.set(b.id, b.say);
	}
	const out = new Map<string, Span[]>();
	const add = (id: string, tag: 'went' | 'came', ms: Mark[]) => {
		const f = formulaOf(says.get(id) ?? [], terms);
		if (typeof f === 'string') return;
		const spans = ms.flatMap((m) => cut(f.f.text, m, f.terms).map(([s, e]) => ({ s, e, tag })));
		if (spans.length) out.set(id, [...(out.get(id) ?? []), ...spans]);
	};
	for (const c of changesOf(moves, terms)) {
		if (c.change.k !== 'marked') continue;
		add(c.above, 'went', c.change.going);
		add(c.below, 'came', c.change.came);
	}
	return out;
}

/** A box's sentence with its marks on its formula (in place of Lean's own changed parts). */
export function withMarks(say: Say, spans: Span[] | undefined): Say {
	if (!spans?.length) return say;
	return say.map((p) => (p.t === 'math' && !p.not ? { ...p, f: { ...p.f, spans } } : p));
}

/**
 * The words a statement is drawn with around its formula ("is even"), as one text; not the
 * ": " after a claim's name.
 */
const words = (say: Say) =>
	say.flatMap((p) => (p.t === 'text' && /\p{L}/u.test(p.s) ? [p.s.trim()] : [])).join('|');

/**
 * The picture at "Steps": no goal box where a step changed only a piece of the statement
 * (`marked`) or left it as it was (`same`). The row keeps its step's word, and the lane's
 * line passes through to the next box drawn, which then marks the change from the last box
 * drawn; where that change, added up, is too much (`TOO_MUCH`), it has no marks (marksOf).
 * Kept: a goal's first box, the head of a part or of a claim, a box after a change that is
 * too much (or that cannot be told), a box drawn in other words than the one above it (a
 * word for a definition, "is even", that the step opens), the boxes of a split, "Nothing left", and the box just
 * above "Nothing left": the statement the closing step proves is drawn right above it.
 */
export function thinned(moves: Moves, terms: (text: string) => Term[] | undefined): Moves {
	const under = new Map<string, number>();
	const boxes = new Map<string, LeftBox>();
	for (const r of moves.rows)
		for (const b of r.left) {
			boxes.set(b.id, b);
			if (b.from) under.set(b.from, (under.get(b.from) ?? 0) + 1);
		}
	// the boxes a step closes: what "Nothing left" stands under
	const closes = new Set(
		moves.rows.flatMap((r) => r.left.flatMap((x) => (x.kind === 'done' && x.from ? [x.from] : [])))
	);
	const drop = new Set<string>();
	for (const c of changesOf(moves, terms)) {
		const a = boxes.get(c.above);
		const b = boxes.get(c.below);
		if (!a || !b || b.kind !== 'goal' || (c.change.k !== 'marked' && c.change.k !== 'same'))
			continue;
		if (under.get(a.id) !== 1 || b.label || b.title.length || closes.has(b.id)) continue;
		// the test is on what is drawn: a statement drawn with a word for a definition ("a + b
		// is even") that the step opens (`a + b = r + r`) changes more than a piece on the page
		if (words(a.say) !== words(b.say)) continue;
		drop.add(b.id);
	}
	const fromOf = new Map<string, string | null>();
	const up = (id: string | null): string | null => {
		while (id && drop.has(id)) id = fromOf.get(id) ?? null;
		return id;
	};
	for (const r of moves.rows) for (const b of r.left) fromOf.set(b.id, b.from);
	return {
		...moves,
		rows: moves.rows.map((r) => ({
			...r,
			left: r.left.filter((b) => !drop.has(b.id)).map((b) => ({ ...b, from: up(b.from) }))
		}))
	};
}
