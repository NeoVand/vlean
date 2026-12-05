/**
 * The pieces of a statement Lean printed with none (a library fact's type,
 * recorded as text only), read off its signs as Lean's notation gives them:
 * so that a fact in a "Why" line is typeset as the same statement is in a
 * sentence (a power raised, a product as `·`, a root drawn). Only the shape
 * of the text is read: no piece says more than its sign and its range.
 */
import type { Term } from '#lib/derive/index.js';

/** Binary signs: their binding power (Lean's precedence), side, and the function Lean names. */
const BINARY: Record<string, { p: number; right?: boolean; head?: string }> = {
	'↔': { p: 20, head: 'Iff' },
	'→': { p: 25, right: true },
	'∨': { p: 30, right: true, head: 'Or' },
	'∧': { p: 35, right: true, head: 'And' },
	'=': { p: 50, head: 'Eq' },
	'≠': { p: 50, head: 'Ne' },
	'<': { p: 50, head: 'LT.lt' },
	'>': { p: 50, head: 'GT.gt' },
	'≤': { p: 50, head: 'LE.le' },
	'≥': { p: 50, head: 'GE.ge' },
	'∈': { p: 50, head: 'Membership.mem' },
	'∉': { p: 50 },
	'⊆': { p: 50, head: 'HasSubset.Subset' },
	'∣': { p: 50, head: 'Dvd.dvd' },
	'+': { p: 65, head: 'HAdd.hAdd' },
	'-': { p: 65, head: 'HSub.hSub' },
	'*': { p: 70, head: 'HMul.hMul' },
	'/': { p: 70, head: 'HDiv.hDiv' },
	'%': { p: 70, head: 'HMod.hMod' },
	'•': { p: 73, right: true, head: 'HSMul.hSMul' },
	'^': { p: 75, right: true, head: 'HPow.hPow' }
};
const CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}', '⟨': '⟩' };
/** Text that this reader does not take apart: a binder, a lambda, a set-builder, a `match`. */
const UNREAD = /[∀∃∑∏λ↦|]|\bfun\b|=>|\bif\b|\bmatch\b|:/u;

type Tok = { s: number; e: number; v: string };

function lex(cps: string[]): Tok[] | null {
	const out: Tok[] = [];
	let i = 0;
	while (i < cps.length) {
		const c = cps[i];
		if (/\s/u.test(c)) {
			i++;
			continue;
		}
		if (/[\p{L}_\p{N}'.₀-₉ℝℕℤℚℂ!?↑⇑]/u.test(c) && c !== '.') {
			let j = i;
			while (j < cps.length && /[\p{L}_\p{N}'.₀-₉!?ℝℕℤℚℂ]/u.test(cps[j])) j++;
			if (j === i) j = i + 1;
			out.push({ s: i, e: j, v: cps.slice(i, j).join('') });
			i = j;
			continue;
		}
		if (
			BINARY[c] ||
			CLOSE[c] ||
			Object.values(CLOSE).includes(c) ||
			c === '¬' ||
			c === '√' ||
			c === '#' ||
			c === ','
		) {
			out.push({ s: i, e: i + 1, v: c });
			i++;
			continue;
		}
		return null;
	}
	return out;
}

/** The pieces of a text, or none when its shape is not one this reader takes apart. */
export function infixTerms(text: string): Term[] {
	if (UNREAD.test(text)) return [];
	const cps = Array.from(text);
	const toks = lex(cps);
	if (!toks?.length) return [];
	const out: Term[] = [];
	let k = 0;
	type N = { s: number; e: number; term?: Term };
	const fail = () => {
		throw new Error('unread');
	};
	const atom = (): N => {
		const t = toks[k];
		if (!t) fail();
		if (CLOSE[t.v]) {
			k++;
			const inner = expr(0);
			if (toks[k]?.v !== CLOSE[t.v]) fail();
			const close = toks[k++];
			// a bracketed term's piece spans its brackets, as Lean's do
			if (t.v === '(' && inner.term) {
				inner.term.s = t.s;
				inner.term.e = close.e;
				return { s: t.s, e: close.e, term: inner.term };
			}
			return { s: t.s, e: close.e };
		}
		if (t.v === '¬' || t.v === '√' || t.v === '-' || t.v === '↑' || t.v === '#') {
			k++;
			const a = expr(t.v === '¬' ? 40 : 100);
			const term: Term = {
				s: t.s,
				e: a.e,
				k: 'sub',
				...(t.v === '√' ? { head: 'Real.sqrt' } : t.v === '¬' ? { head: 'Not' } : {})
			};
			out.push(term);
			return { s: t.s, e: a.e, term };
		}
		if (BINARY[t.v] || t.v === ',' || Object.values(CLOSE).includes(t.v)) fail();
		k++;
		const term: Term = { s: t.s, e: t.e, k: /^\d/u.test(t.v) ? 'lit' : 'bound' };
		out.push(term);
		return { s: t.s, e: t.e, term };
	};
	const startsAtom = (t: Tok | undefined) =>
		!!t && !BINARY[t.v] && t.v !== ',' && !Object.values(CLOSE).includes(t.v);
	// an application: a head and its arguments, side by side
	const app = (): N => {
		const f = atom();
		let last = f;
		const args: N[] = [];
		while (startsAtom(toks[k]) && toks[k].v !== '¬') {
			last = atom();
			args.push(last);
		}
		if (!args.length) return f;
		const term: Term = { s: f.s, e: last.e, k: 'sub' };
		out.push(term);
		return { s: f.s, e: last.e, term };
	};
	const expr = (min: number): N => {
		let left = app();
		for (;;) {
			const t = toks[k];
			const op = t ? BINARY[t.v] : undefined;
			if (!op || op.p < min) return left;
			k++;
			const right = expr(op.right ? op.p : op.p + 1);
			const term: Term = { s: left.s, e: right.e, k: 'sub', ...(op.head ? { head: op.head } : {}) };
			out.push(term);
			left = { s: left.s, e: right.e, term };
		}
	};
	try {
		const top = expr(0);
		if (k !== toks.length || top.s !== 0) return [];
	} catch {
		return [];
	}
	return out.sort((a, b) => a.s - b.s || b.e - a.e);
}
