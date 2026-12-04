/**
 * Which library facts a step used.
 *
 * The proof term's constants (`anatomy.constants`) are complete but noisy:
 * they include instances, notation heads and logical plumbing. A constant is
 * shown as a fact the step used only when (1) it occurs in the step's proof
 * term, (2) the author wrote its name (or a dot-suffix of it) in the step's own
 * text, and (3) its last name segment contains an underscore, which is how
 * Mathlib names theorems (definitions are lowerCamel, types UpperCamel).
 * Condition (3) is a naming convention, not elaboration data; see the report.
 */
import type { FactChip } from './types';

const IDENT = /@?[\p{L}_][\p{L}\p{N}_'!?₀-ₜ]*(?:\.[\p{L}_][\p{L}\p{N}_'!?₀-ₜ]*)*/gu;

/** Lean identifiers written in a piece of source text. */
export function identifiers(text: string): string[] {
	const out: string[] = [];
	for (const m of stripComments(text).matchAll(IDENT)) {
		let t = m[0];
		if (t.startsWith('@')) t = t.slice(1);
		if (t.startsWith('_root_.')) t = t.slice(7);
		out.push(t);
	}
	return out;
}

function stripComments(text: string): string {
	return text.replace(/\/-[\s\S]*?-\//g, ' ').replace(/--[^\n]*/g, ' ');
}

function looksLikeTheorem(name: string): boolean {
	const last = name.slice(name.lastIndexOf('.') + 1);
	return last.includes('_') && !/^_|_proof_\d+$|^eq_\d+$/.test(last) && !name.includes('._');
}

/**
 * Library facts named in `text`, among `constants`, in the order the author
 * wrote them. `head`, if it is one of them, comes first.
 */
export function namedFacts(
	text: string,
	constants: string[],
	head: string | undefined,
	namespaces: string[]
): FactChip[] {
	const candidates = constants.filter(looksLikeTheorem);
	if (candidates.length === 0) return [];
	const found: string[] = [];
	for (const token of identifiers(text)) {
		const parts = token.split('.');
		for (let i = 0; i < parts.length; i++) {
			const suffix = parts.slice(i).join('.');
			const exact = candidates.filter((c) => c === suffix);
			const matches = exact.length ? exact : candidates.filter((c) => c.endsWith('.' + suffix));
			if (matches.length) {
				for (const m of matches) if (!found.includes(m)) found.push(m);
				break;
			}
		}
	}
	if (head && found.includes(head)) {
		found.splice(found.indexOf(head), 1);
		found.unshift(head);
	}
	return found.map((full) => ({ full, name: shorten(full, namespaces) }));
}

/** Drop the namespaces the declaration lives in, as Lean's printer would. */
export function shorten(name: string, namespaces: string[]): string {
	for (const ns of namespaces) {
		if (name.startsWith(ns + '.') && name.length > ns.length + 1) return name.slice(ns.length + 1);
	}
	return name;
}

/** `Nat.Prime.foo` declared in `A.B.c` lives in namespaces `A.B`, then `A`. */
export function namespacesOf(declName: string): string[] {
	const parts = declName.split('.');
	const out: string[] = [];
	for (let i = parts.length - 1; i > 0; i--) out.push(parts.slice(0, i).join('.'));
	return out;
}

/**
 * The bracketed argument list of a tactic, as written: `simp [a, b]`,
 * `rw [← h, foo]`, `nlinarith [sq_nonneg x]`. Split at top-level commas.
 * Also `using e` for `simpa … using e`.
 */
export function bracketArgs(text: string): string[] {
	const t = stripComments(text);
	const out: string[] = [];
	let depth = 0;
	let open = -1;
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (c === '[' && depth === 0 && open < 0) {
			open = i + 1;
			continue;
		}
		if (open >= 0) {
			if (c === '(' || c === '[' || c === '⟨' || c === '{') depth++;
			else if (c === ')' || c === '⟩' || c === '}') depth--;
			else if (c === ']') {
				if (depth === 0) {
					out.push(...splitTop(t.slice(open, i)));
					break;
				}
				depth--;
			}
		} else if (c === '(' || c === '⟨' || c === '{') {
			depth++;
		} else if (c === ')' || c === '⟩' || c === '}') {
			depth--;
		}
	}
	const using = /\busing\s+([\s\S]+)$/.exec(t);
	if (using) out.push('using ' + squash(using[1]));
	return out.filter((s) => s.length > 0);
}

function splitTop(s: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if ('([⟨{'.includes(c)) depth++;
		else if (')]⟩}'.includes(c)) depth--;
		else if (c === ',' && depth === 0) {
			out.push(squash(s.slice(from, i)));
			from = i + 1;
		}
	}
	out.push(squash(s.slice(from)));
	return out;
}

function squash(s: string): string {
	return s.replace(/\s+/g, ' ').trim();
}

/**
 * Whether a `have`/`obtain`/`replace` written in `text` states its type:
 * a top-level `:` before the top-level `:=` (or `by`/`from` for `suffices`).
 */
export function statesType(text: string): boolean {
	const t = stripComments(text);
	let depth = 0;
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if ('([⟨{'.includes(c)) depth++;
		else if (')]⟩}'.includes(c)) depth--;
		else if (depth === 0 && c === ':') {
			if (t[i + 1] === '=') return false;
			return true;
		}
	}
	return false;
}

/** First word of the tactic as written, for the tag. */
export function firstToken(text: string): string {
	const t = text.trimStart();
	const m = /^(·|\.|<;>|[^\s([⟨{]+)/u.exec(t);
	return m ? m[1] : t.slice(0, 8);
}
