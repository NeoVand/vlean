/**
 * A proof written as one application, read from Lean's record of it (its
 * anatomy) as a short derivation, outermost first: the outermost fact, then
 * under it, one line per fact it is given, the statement that part proves and
 * the fact that proves it. Local facts end their parent's line ("Given h₁ and
 * h₂."), and what Lean put in a blank ends the line of the fact that has it.
 *
 * The sentence beside the proof names only the outermost fact ("This is
 * `Nat.le_add_right_of_le`, used for a ≤ c."); the Why block carries the rest.
 */
import type { Anatomy, AnatomyArg, Term } from '#lib/derive/schema.js';
import type { Formula } from '#lib/derive/types.js';
import { code, list, math, text, type Say } from './sentences';

/** A `_` in the term, and what Lean put there (`text` null: a proof of `type`). */
export interface Blank {
	text: string | null;
	type: string;
	/** Lean's pieces of `type`, when it has them. */
	typeTerms?: Term[];
	isProof: boolean;
}

/** How many applications a term may hold and still be read this way. */
export const RECORD_LEVELS = 3;

/** One fact of the derivation. */
export interface Step {
	/** 0 for the outermost fact; its parts one deeper each. */
	depth: number;
	/** The statement this part proves (Lean's `expected`, else its `prop`); none for the outermost. */
	statement?: Formula;
	/** The fact, as Lean's record names it (its full name), or as written (`asWritten`). */
	head: string;
	asWritten?: boolean;
	/** ", read from right to left" for an "if and only if" used one way, else empty. */
	way: string;
	/** That way's two statements: from the one it is given to the one it gives. */
	dir?: { from: Formula; to: Formula };
	/** What it is given that is not a line of its own: local facts by name, a term as written. */
	given: Say[];
	/** What it is used for, as the sentence says it (the outermost fact's "used for"). */
	used: Say[];
	/** The blanks written among its arguments, and what Lean put there. */
	blanks: Blank[];
}

type Node = {
	head?: string;
	headKind?: string;
	prop?: string;
	propAt?: number;
	args: AnatomyArg[];
};

const explicit = (args: AnatomyArg[]) => args.filter((a) => a.binder === 'explicit');

/**
 * The derivation of a term, or null when it is not an application of known
 * facts (a `fun`, a local name applied, more than three applications, an
 * argument the record does not name): the caller then keeps its own reading.
 * `nameOf` gives a local's name.
 */
export function recordSteps(
	top: Anatomy,
	nameOf: (ref: string) => string | undefined,
	blanks: Blank[],
	/** Lean's pieces of a statement, by its index in the file's `props`. */
	pieces: (at?: number) => Term[] | undefined = () => undefined
): Step[] | null {
	/** A statement with Lean's pieces: what the fact that takes it reads it as, else what it is. */
	const said = (a: { prop?: string; expected?: string; propAt?: number; expectedAt?: number }) =>
		a.expected
			? { text: a.expected, terms: pieces(a.expectedAt) }
			: { text: a.prop ?? '', terms: pieces(a.propAt) };
	const left = [...blanks];
	/** The blank an argument stands for, taken off the list. */
	const blank = (a: AnatomyArg, name?: string) => {
		const i = left.findIndex((b) =>
			b.isProof ? !!a.isProof && b.type === a.prop : !a.isProof && b.text === (name ?? a.text)
		);
		return i >= 0 ? left.splice(i, 1)[0] : undefined;
	};
	const out: Step[] = [];
	let count = 0;
	const walk = (node: Node, depth: number, statement?: Formula): boolean => {
		if (++count > RECORD_LEVELS) return false;
		let head = node.head;
		let args = explicit(node.args);
		let way = '';
		let dir: Step['dir'];
		// `(h).2`, `.mpr`: an "if and only if" read one way
		if (head === 'Iff.mpr' || head === 'Iff.mp') {
			const [iff, ...rest] = args;
			if (!iff?.head || iff.headKind !== 'const' || !iff.args) return false;
			way = head === 'Iff.mpr' ? ', read from right to left' : ', read from left to right';
			const given = rest.find((a) => a.isProof && a.prop);
			const to = statement ?? (node.prop ? said(node) : undefined);
			if (given?.prop && to) dir = { from: said(given), to };
			head = iff.head;
			args = [...explicit(iff.args), ...rest];
		} else if (node.headKind !== 'const') return false;
		// a change of how a statement is written, not a fact: nothing to say by name
		if (!head || /^(?:cast|id|Eq\.mpr|Eq\.mp|absurd)$/u.test(head)) return false;
		const step: Step = { depth, statement, head, way, dir, given: [], used: [], blanks: [] };
		out.push(step);
		const parts: [Node | null, Formula, string?][] = [];
		for (const a of args) {
			if (a.kind === 'hole' || a.kind === 'newGoal') continue;
			// a part Lean elided in printing cannot be said
			if (a.text?.includes('⋯') || a.prop?.includes('⋯')) return false;
			if (a.lambda || a.body || a.headKind === 'lambda') return false;
			if (a.head && a.args) {
				const b = blank(a);
				if (b) {
					step.blanks.push(b);
					continue;
				}
				if (a.isProof && a.prop) {
					// the statement as the fact that takes it reads it (Lean's `expected`), when it differs
					const it = said(a);
					step.used.push([math(it)]);
					parts.push([a as Node, it]);
				} else if (a.text) step.used.push([math(a.text)]);
				else return false;
				continue;
			}
			if (a.kind === 'hyp' && a.ref) {
				const name = nameOf(a.ref);
				const b = blank(a, name);
				if (b) {
					step.blanks.push(b);
					continue;
				}
				if (!name) return false;
				step.used.push([code(name)]);
				if (a.isProof) step.given.push([code(name)]);
				continue;
			}
			if (a.text) {
				const b = blank(a);
				if (b) {
					step.blanks.push(b);
					continue;
				}
				step.used.push([a.isProof ? code(a.text) : math(a.text)]);
				// a fact named alone (`Nat.zero_lt_two`): a line of its own, as the file writes it
				if (a.isProof && a.prop && /^[\p{L}_][\p{L}\p{N}_'!?.₀-₉]*$/u.test(a.text))
					parts.push([null, said(a), a.text]);
				else if (a.isProof) step.given.push([code(a.text)]);
				continue;
			}
			return false;
		}
		for (const [p, said, name] of parts) {
			if (p) {
				if (!walk(p, depth + 1, said)) return false;
			} else
				out.push({
					depth: depth + 1,
					statement: said,
					head: name!,
					asWritten: true,
					way: '',
					given: [],
					used: [],
					blanks: []
				});
		}
		return true;
	};
	if (!walk(top, 0)) return null;
	// a blank the record does not place: on the outermost fact's line
	out[0].blanks.push(...left);
	return out;
}

/** "Lean filled in the blank with a." / "… the blanks with d and R (c a), in the order they are written." */
export function blanksSay(blanks: Blank[]): Say {
	if (!blanks.length) return [];
	return [
		text(
			blanks.length === 1 ? ' Lean filled in the blank with ' : ' Lean filled in the blanks with '
		),
		...list(
			blanks.map((b) =>
				b.isProof || b.text === null
					? [text('a proof of '), math({ text: b.type, terms: b.typeTerms })]
					: [math(b.text)]
			)
		),
		text(blanks.length > 1 ? ', in the order they are written.' : '.')
	];
}

/** The sentence of a derivation: its outermost fact alone. "This is `F`, used for a ≤ c." */
export function recordSentence(top: Step, name: string): Say {
	return [
		text(' This is '),
		code(name),
		text(top.way),
		...(top.used.length ? [text(', used for '), ...list(top.used)] : []),
		text('.')
	];
}
