/**
 * A proof written as one application, read from Lean's record of it (its
 * anatomy), outermost first, statement by statement: "This is
 * `Nat.le_add_right_of_le`, used for a ≤ c. And a ≤ c is `Nat.le_trans`, used
 * for h₁ and h₂." What Lean put in a blank is said after it.
 */
import type { Anatomy, AnatomyArg } from '#lib/derive/schema.js';
import { code, list, math, text, type Say } from './sentences';

/** A `_` in the term, and what Lean put there (`text` null: a proof of `type`). */
export interface Blank {
	text: string | null;
	type: string;
	isProof: boolean;
}

/** How many applications deep a term may be and still be read this way. */
export const RECORD_LEVELS = 3;

type Node = { head?: string; headKind?: string; prop?: string; args: AnatomyArg[] };

const explicit = (args: AnatomyArg[]) => args.filter((a) => a.binder === 'explicit');

/**
 * The sentences for a term, or null when it is not an application of known
 * facts (a `fun`, a local name applied, more than three levels deep, an
 * argument the record does not name): the caller then keeps its own reading.
 * `nameOf` gives a local's name; `dot`: the term is written with a dot
 * (`h₁.trans h₂`), said once.
 */
export function recordSay(
	top: Anatomy,
	nameOf: (ref: string) => string | undefined,
	blanks: Blank[],
	dot?: { written: string; plain: string; recv: string },
	/** How a fact is named: a theorem of this file as the file writes it. */
	shown: (head: string) => string = (h) => h
): Say | null {
	const left = [...blanks];
	/** The blank an argument stands for, taken off the list. */
	const blank = (a: AnatomyArg, name?: string) => {
		const i = left.findIndex((b) =>
			b.isProof ? !!a.isProof && b.type === a.prop : !a.isProof && b.text === (name ?? a.text)
		);
		return i >= 0 ? left.splice(i, 1)[0] : undefined;
	};
	const out: Say = [];
	const queue: Node[] = [top];
	for (let level = 0; queue.length; level++) {
		if (level >= RECORD_LEVELS) return null;
		const node = queue.shift()!;
		let head = node.head;
		let args = explicit(node.args);
		let way = '';
		// `(h).2`, `.mpr`: an "if and only if" read one way
		if (head === 'Iff.mpr' || head === 'Iff.mp') {
			const [iff, ...rest] = args;
			if (!iff?.head || iff.headKind !== 'const' || !iff.args) return null;
			way = head === 'Iff.mpr' ? ', read from right to left' : ', read from left to right';
			head = iff.head;
			args = [...explicit(iff.args), ...rest];
		} else if (node.headKind !== 'const') return null;
		// a change of how a statement is written, not a fact: nothing to say by name
		if (!head || /^(?:cast|id|Eq\.mpr|Eq\.mp|absurd)$/u.test(head)) return null;
		const used: Say[] = [];
		for (const a of args) {
			if (a.kind === 'hole' || a.kind === 'newGoal') continue;
			// a part Lean elided in printing cannot be said
			if (a.text?.includes('⋯') || a.prop?.includes('⋯')) return null;
			if (a.lambda || a.body || a.headKind === 'lambda') return null;
			if (a.head && a.args) {
				if (blank(a)) continue;
				if (a.isProof && a.prop) {
					// the statement as the fact that takes it reads it (Lean's `expected`), when it differs
					const said = a.expected ?? a.prop;
					used.push([math(said)]);
					queue.push({ ...(a as Node), prop: said });
				} else if (a.text) used.push([math(a.text)]);
				else return null;
				continue;
			}
			if (a.kind === 'hyp' && a.ref) {
				const name = nameOf(a.ref);
				if (blank(a, name)) continue;
				if (!name) return null;
				used.push([code(name)]);
				continue;
			}
			if (a.text) {
				if (blank(a)) continue;
				used.push([a.isProof ? code(a.text) : math(a.text)]);
				continue;
			}
			return null;
		}
		out.push(
			...(level ? [text(' And '), math(node.prop ?? ''), text(' is ')] : [text(' This is ')]),
			code(shown(head)),
			text(way),
			...(used.length ? [text(', used for '), ...list(used)] : []),
			text('.')
		);
		if (!level && dot)
			out.push(
				text(' Written with a dot, '),
				code(dot.recv),
				text(' comes first: '),
				code(dot.written),
				text(' is '),
				code(dot.plain),
				text('.')
			);
	}
	// what Lean put in the blanks, in the order written: "Lean filled in the blank with a."
	if (blanks.length)
		out.push(
			text(
				blanks.length === 1 ? ' Lean filled in the blank with ' : ' Lean filled in the blanks with '
			),
			...list(
				blanks.map((b) =>
					b.isProof || b.text === null ? [text('a proof of '), math(b.type)] : [math(b.text)]
				)
			),
			text(blanks.length > 1 ? ', in the order they are written.' : '.')
		);
	return out;
}
