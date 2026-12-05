/**
 * A step drawn on the formula (the view "Lean and picture", a trial): between a box
 * and the box it came from (`from`), the smallest pieces that differ. In the box above
 * they are marked as going (slanted ticks under them), in the box below as come (shaded, with a line
 * under them): told apart by their pattern, not by their colour alone.
 *
 * Found on Lean's pieces (`pieceTree`, from the extractor's tagged terms), never on the
 * text: two pieces are walked into together while they are the same kind of piece with
 * the same head, the same number of inner pieces and the same text between them; where
 * that fails, the two pieces are the change. A change of the formula's own top (its
 * relation, say) is the whole formula, and is not marked.
 *
 * Nothing is marked when too much changed: when the marked pieces hold more than
 * `TOO_MUCH` of the characters (spaces left out) of both formulas, little is left that
 * stayed, and the reader is better served by the two boxes as they are. (Of both: a
 * short `0 ≤ q` that becomes `0 ≤ q' * q'` keeps its frame, and that is worth seeing.) And nothing is compared where a box is not one
 * formula with Lean's pieces (words around several formulas, a "not" said in words, a
 * formula no pieces were found for).
 */
import { pieceTree, type PNode, type PText } from '#lib/derive/pieces.js';
import type { Formula, Term } from '#lib/derive/index.js';
import type { Say } from '#lib/reading/sentences.js';
import { termsOf } from '#lib/ui/termsof.js';
import type { Moves } from './moves';

/** Past this share of a formula's characters marked, nothing is marked. */
export const TOO_MUCH = 0.6;

export type Change =
	/** The pieces (indices in the formula's terms, as drawn: `data-p`) that went and came. */
	| { k: 'marked'; going: number[]; came: number[] }
	| { k: 'same' }
	/** Nothing marked: the formula's top changed (`the top`), or more than TOO_MUCH of both. */
	| { k: 'too much'; why: 'the top' | 'the share' }
	| { k: 'cannot'; why: string };

type Kid = PNode | PText;

const key = (n: PNode) => `${n.term.k}|${n.term.head ?? n.term.ref ?? ''}`;
/** The pieces inside, and the text between them, spaces left out. */
const frame = (kids: Kid[]) =>
	kids.map((k) => (k.kind === 'node' ? '\u0000' : k.text.replace(/\s+/gu, ''))).join('');
const size = (s: string) => Array.from(s.replace(/\s+/gu, '')).length;

/** Walk two lists of pieces that stand in the same frame; the pieces that differ, pairwise. */
function walk(a: Kid[], b: Kid[], going: PNode[], came: PNode[]) {
	const an = a.filter((k): k is PNode => k.kind === 'node');
	const bn = b.filter((k): k is PNode => k.kind === 'node');
	an.forEach((x, i) => {
		const y = bn[i];
		if (x.text === y.text) return;
		if (key(x) === key(y) && x.kids.length && frame(x.kids) === frame(y.kids)) {
			walk(x.kids, y.kids, going, came);
			return;
		}
		// two pieces of one range nest (the outer first): the change is the outer one
		going.push(x);
		came.push(y);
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
	if (frame(a.kids) !== frame(b.kids)) return { k: 'too much', why: 'the top' };
	const going: PNode[] = [];
	const came: PNode[] = [];
	walk(a.kids, b.kids, going, came);
	if (!going.length) return { k: 'cannot', why: 'the pieces do not tell the change' };
	// the formula's own top piece changed (its head, or the text between its parts)
	if (going.some((n) => size(n.text) === size(above.text)))
		return { k: 'too much', why: 'the top' };
	const share = (ns: PNode[], all: string) =>
		ns.reduce((s, n) => s + size(n.text), 0) / Math.max(1, size(all));
	if (share(going, above.text) > TOO_MUCH && share(came, below.text) > TOO_MUCH)
		return { k: 'too much', why: 'the share' };
	return { k: 'marked', going: going.map((n) => n.index), came: came.map((n) => n.index) };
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

/**
 * The marks as a style for the page: each marked piece by its box (`data-pid`) and its
 * index (`data-p`). A piece marked in two pairs (going in one, come in the next) carries both.
 */
export function marksStyle(decl: string, changes: BoxChange[]): string {
	const sel = (id: string, p: number) =>
		`[data-pid="${CSS.escape(`${decl}|${id}`)}"] .text [data-p="${p}"]`;
	const going = new Set<string>();
	const came = new Set<string>();
	for (const c of changes) {
		if (c.change.k !== 'marked') continue;
		for (const p of c.change.going) going.add(sel(c.above, p));
		for (const p of c.change.came) came.add(sel(c.below, p));
	}
	// a piece that came at one step and goes at the next carries both marks
	const both = [...came].filter((x) => going.has(x));
	let out = '';
	if (going.size) out += `${[...going].join(',\n')} { ${GOING} }\n`;
	if (came.size) out += `${[...came].join(',\n')} { ${CAME} }\n`;
	if (both.length) out += `${both.join(',\n')} { ${BOTH} }\n`;
	return out;
}

/**
 * Going: a band of short slanted ticks under the piece, where the come mark has its
 * solid line (a dotted rule under one letter would be one dot, lost in its descender;
 * ticks across the letters would cross them out, and they must stay readable). Neither
 * mark takes room: both are backgrounds.
 */
const GOING =
	'background-image: repeating-linear-gradient(120deg, var(--ink-2) 0 1px, transparent 1px 3px); ' +
	'background-size: 100% 3px; background-repeat: no-repeat; background-position: 0 100%;';
/** Come: a tint and a solid rule under the piece. */
const CAME =
	'background-image: linear-gradient(var(--ink-2), var(--ink-2)), ' +
	'linear-gradient(var(--violet-bg), var(--violet-bg)); ' +
	'background-size: 100% 1.25px, 100% 100%; background-repeat: no-repeat; ' +
	'background-position: 0 100%, 0 0;';
/** Came at one step and goes at the next: the shade, with the ticks under it. */
const BOTH =
	'background-image: repeating-linear-gradient(120deg, var(--ink-2) 0 1px, transparent 1px 3px), ' +
	'linear-gradient(var(--violet-bg), var(--violet-bg)); ' +
	'background-size: 100% 3px, 100% 100%; background-repeat: no-repeat; ' +
	'background-position: 0 100%, 0 0;';
