/**
 * Which library facts a step used, from Lean's record only.
 *
 * A chip is a constant the step's own syntax names (`namedConstants`, from
 * Lean's info tree) whose kind in the constants table is a theorem (or an
 * axiom). It is solid when the proof term the step built holds it
 * (`anatomy.constants`), dotted otherwise: named here, not in the proof Lean
 * built (a `simp` lemma that left no trace, a definition-level fact).
 */
import type { ConstantInfo, TacticStep, TermStep } from './schema';
import type { FactChip } from './types';

const FACT_KINDS = new Set(['theorem', 'axiom']);

/**
 * The constants one recorded step names (`namedConstants`). Field notation
 * (`pp.not_dvd_one h₂`) is not in it: the extractor records what an
 * identifier resolves to, not what a `.name` after a term resolves to.
 */
export function stepNames(st: TacticStep | TermStep): string[] {
	return (st.namedConstants as string[] | undefined) ?? [];
}

/**
 * Library facts named by a step, in the order recorded, without repeats.
 * `head`, if it is one of them, comes first.
 */
export function recordedFacts(
	named: string[],
	inTerm: ReadonlySet<string>,
	head: string | undefined,
	constants: Record<string, ConstantInfo>,
	namespaces: string[]
): FactChip[] {
	const found: string[] = [];
	for (const n of named) {
		if (found.includes(n)) continue;
		const kind = constants[n]?.kind;
		if (kind && FACT_KINDS.has(kind)) found.push(n);
	}
	if (head && found.includes(head)) {
		found.splice(found.indexOf(head), 1);
		found.unshift(head);
	}
	return found.map((full) => {
		const chip: FactChip = { full, name: shorten(full, namespaces) };
		if (!inTerm.has(full)) chip.notInTerm = true;
		return chip;
	});
}

function stripComments(text: string): string {
	return text.replace(/\/-[\s\S]*?-\//g, ' ').replace(/--[^\n]*/g, ' ');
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
