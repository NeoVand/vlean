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

/**
 * A lemma reached by field notation, as the author wrote it: `sum_add_distrib.symm`
 * names `Eq.symm` through the suffix `.symm` on its receiver. Told from the
 * record: a step written `R.s` (an identifier, or `(e).s`) whose head constant
 * is `….s` and is not itself the name written.
 */
export interface FieldUse {
	full: string;
	receiver: string;
	suffix: string;
}

export function fieldUse(
	kind: string,
	text: string,
	head: string | null | undefined
): FieldUse | null {
	if (!head) return null;
	const k = kind.slice(kind.lastIndexOf('.') + 1);
	if (k !== 'ident' && k !== 'proj') return null;
	const t = text.trim();
	const m = /^([\s\S]+)\.([^.\s()]+)$/u.exec(t);
	if (!m || !head.endsWith(`.${m[2]}`) || head === t || head.endsWith(`.${t}`)) return null;
	return { full: head, receiver: m[1], suffix: `.${m[2]}` };
}

/** A written argument without its direction or `using`: `← foo` and `using foo` are `foo`. */
export function writtenName(arg: string): string {
	return arg
		.replace(/^using\s+/u, '')
		.replace(/^←\s*/u, '')
		.trim();
}

const NAME_ONLY = /^[\p{L}_][\p{L}\p{N}_'!?₀-₉ₐ-ₜ.]*$/u;

/**
 * Field notation in a tactic's written arguments, where no term step records
 * it (`simpa using Nat.prime_two.irrational_sqrt`): an argument written
 * `R.s` that is a name only, a constant the step names whose last part is
 * `s` and which is not the name written, and a receiver `R` the step also
 * names.
 */
export function writtenFields(args: string[], named: string[]): FieldUse[] {
	const out: FieldUse[] = [];
	for (const arg of args) {
		const t = writtenName(arg);
		if (!NAME_ONLY.test(t)) continue;
		const dot = t.lastIndexOf('.');
		if (dot <= 0) continue;
		const receiver = t.slice(0, dot);
		const s = t.slice(dot + 1);
		const head = named.find((n) => n.endsWith(`.${s}`) && n !== t && !n.endsWith(`.${t}`));
		const recv = named.some((n) => n === receiver || n.endsWith(`.${receiver}`));
		if (head && recv) out.push({ full: head, receiver, suffix: `.${s}` });
	}
	return out;
}

/** Whether a written argument is a name a chip draws (as written, field suffix included). */
export function drawnAsChip(arg: string, chips: FactChip[]): boolean {
	const t = writtenName(arg);
	if (!NAME_ONLY.test(t)) return false;
	return chips.some((c) => {
		const written = `${c.name}${c.suffix?.text ?? ''}`;
		return (
			t === written ||
			t === c.full ||
			c.full.endsWith(`.${t}`) ||
			(!!c.suffix &&
				(c.full.endsWith(`.${t.slice(0, t.length - c.suffix.text.length)}`) ||
					t.endsWith(`${c.name}${c.suffix.text}`)))
		);
	});
}

const IDENT_CHAR = /[\p{L}\p{N}_'!?₀-₉ₐ-ₜ]/u;

/** Where a name is first written in a text, as a whole name (a dotted prefix allowed), or -1. */
function writtenAt(text: string, name: string): number {
	for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) {
		const before = text[i - 1] ?? ' ';
		const after = text[i + name.length] ?? ' ';
		if (!IDENT_CHAR.test(before) && !IDENT_CHAR.test(after)) return i;
	}
	return -1;
}

/**
 * The chips of a row as the author wrote them: in source order, a lemma
 * reached by field notation attached to its receiver's chip as a suffix
 * (`sum_add_distrib` + `.symm`), or, when the receiver is no chip (a
 * hypothesis, an expression), drawn as the suffix written. A chip whose
 * name the text does not show keeps its recorded place after the others.
 */
export function inWrittenOrder(chips: FactChip[], text: string, fields: FieldUse[]): FactChip[] {
	let out = chips.map((c) => ({ ...c }));
	const at = new Map<FactChip, number>();
	for (const u of fields) {
		const head = out.find((c) => c.full === u.full && !c.suffix);
		if (!head) continue;
		const recv = out.find(
			(c) =>
				c !== head &&
				(c.name === u.receiver || c.full === u.receiver || c.full.endsWith(`.${u.receiver}`))
		);
		const pos = text.indexOf(`${u.receiver}${u.suffix}`);
		if (recv) {
			recv.suffix = { text: u.suffix, full: u.full };
			out = out.filter((c) => c !== head);
			if (pos >= 0) at.set(recv, pos);
		} else {
			head.name = u.suffix;
			if (pos >= 0) at.set(head, pos + u.receiver.length);
		}
	}
	const where = (c: FactChip): number => {
		const known = at.get(c);
		if (known !== undefined) return known;
		const i = writtenAt(text, c.name);
		if (i >= 0) return i;
		const last = c.full.slice(c.full.lastIndexOf('.') + 1);
		const j = writtenAt(text, last);
		return j >= 0 ? j : Infinity;
	};
	return out
		.map((c, i) => ({ c, i, w: where(c) }))
		.sort((a, b) => a.w - b.w || a.i - b.i)
		.map((x) => x.c);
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
