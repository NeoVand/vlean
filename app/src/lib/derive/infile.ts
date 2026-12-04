/**
 * "In this file": what stands beside a declaration that is not a proof
 * (design/not-a-proof.md, "Beside the declaration"). Five lists, read from
 * the file's weave (which later declarations mention it, in their statement
 * or only in their proof or body) and from Lean's names in `info.instance`.
 * Nothing here is read from Lean's text.
 */
import { infoOf, notationText, signOf, type DeclSign, type Printed } from './defn';
import { fileWeave, foldDecls } from './fileweave';
import type { Declaration, LeanFile, Skeleton } from './schema';
import type { Formula } from './types';

export interface InFileName {
	name: string;
	sign: DeclSign;
	/** An instance is shown by what it gives, its printed type; Lean's name stays on its card. */
	gives: string | null;
}

export interface InFileFact extends InFileName {
	statement: string;
	skeleton: Skeleton | null;
}

export interface InFileStructure {
	/** The instance's own name, for its page. */
	name: string;
	/** For a type: the class it is given; for a class: the type given it. */
	label: Formula;
	/** The class's full name, for a type's list. */
	class: string | null;
	derived: boolean;
}

export interface InThisFile {
	builtFrom: InFileName[];
	definedWith: InFileName[];
	structures: InFileStructure[];
	/** A class's page: its structures are the types it is given to. */
	isClass: boolean;
	facts: InFileFact[];
	alsoUsedIn: InFileName[];
	/** Nothing later in the file mentions it. */
	unused: boolean;
}

const DEFINITIONS = new Set<DeclSign>(['cases', 'expression', 'type', 'record', 'class']);

/** Whether an instance's printed type names `full` in the type it is given to (SubExpr `/1`). */
function givenTo(p: Printed | undefined, full: string): boolean {
	if (!p?.terms) return false;
	const at = p.spans?.find((s) => s.tag === '/1');
	return p.terms.some(
		(t) =>
			(!at || (t.s >= at.s && t.e <= at.e)) &&
			((t.k === 'const' && t.ref === full) ||
				(t.k === 'sub' && (t as { head?: string }).head === full && t.s > 0))
	);
}

/** A label without one pair of parentheses that encloses it whole: `(List α)` is `List α`. */
function unwrap(text: string): string {
	if (!text.startsWith('(') || !text.endsWith(')')) return text;
	let depth = 0;
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '(') depth++;
		else if (text[i] === ')') depth--;
		if (depth === 0 && i < text.length - 1) return text;
	}
	return text.slice(1, -1);
}

/**
 * Whether a declaration's printed statement names `full`: a term of its printed type that is
 * the constant, or applies it. A mention only in what Lean does not print (an implicit type) is not.
 */
function namesIn(x: Declaration, full: string): boolean {
	return (x.typeTerms ?? []).some(
		(t) =>
			(t.k === 'const' && t.ref === full) ||
			(t.k === 'sub' && (t as { head?: string }).head === full)
	);
}

export function inThisFile(data: LeanFile, d: Declaration): InThisFile | null {
	const w = fileWeave(data);
	const { outer } = foldDecls(data.declarations);
	const top = outer.get(d.name) ?? d.name;
	if (top !== d.name) return null;
	const at = w.decls.findIndex((x) => x.name === d.name);
	if (at < 0) return null;
	const byName = new Map(data.declarations.map((x) => [x.name, x]));
	const named = (i: number): InFileName => {
		const x = byName.get(w.decls[i].name)!;
		const sign = signOf(data, x);
		const gives = sign === 'instance' ? (infoOf(x).instance?.for?.text ?? null) : null;
		return { name: x.name, sign, gives };
	};

	// what it mentions: the earlier results and cast members whose uses include it
	const from = new Set<number>();
	for (const c of w.cast) if (c.mentions.some((m) => m.at === at)) from.add(c.at);
	for (const r of w.results) if (r.uses.some((u) => u.at === at && u.inTerm)) from.add(r.at);
	const builtFrom = [...from].sort((a, b) => a - b).map(named);

	const cast = w.cast.find((c) => c.at === at);
	const thread = w.results.find((r) => r.at === at);
	const mentions = cast?.mentions ?? thread?.uses.map((u) => ({ at: u.at, about: false })) ?? [];

	const sign = signOf(data, d);
	const structures: InFileStructure[] = [];
	for (const x of data.declarations) {
		const inst = infoOf(x).instance;
		if (!inst || x === d) continue;
		const derived = infoOf(x).instanceGiven === 'deriving';
		if (sign === 'class' && inst.class === d.name) {
			const at1 = inst.for?.spans?.find((s) => s.tag === '/1');
			const text = inst.for
				? at1
					? Array.from(inst.for.text).slice(at1.s, at1.e).join('')
					: inst.for.text
				: x.name;
			structures.push({ name: x.name, label: { text: unwrap(text) }, class: null, derived });
		} else if (sign !== 'class' && givenTo(inst.for, d.name)) {
			structures.push({
				name: x.name,
				label: { text: inst.class.split('.').pop() ?? inst.class },
				class: inst.class,
				derived
			});
		}
	}

	const definedWith: InFileName[] = [];
	const facts: InFileFact[] = [];
	const alsoUsedIn: InFileName[] = [];
	for (const m of mentions) {
		const n = named(m.at);
		const x = byName.get(n.name)!;
		// an instance is in "Its structures" when it is given to it; otherwise it only uses it
		if (n.sign === 'instance' && structures.some((y) => y.name === n.name)) continue;
		if (m.about && DEFINITIONS.has(n.sign)) definedWith.push(n);
		else if (m.about && x.isProof === true && namesIn(x, d.name))
			facts.push({ ...n, statement: x.type, skeleton: x.skeleton ?? null });
		else alsoUsedIn.push(n);
	}

	// a notation stands for what its right side names: a later mention of it, or of one of its parts.
	// One whose head is this declaration is said under its name ("also written with"), not here.
	const ownNotation = (x: Declaration) => infoOf(x).notation?.constants?.[0] === d.name;
	for (let i = alsoUsedIn.length - 1; i >= 0; i--) {
		const x = data.declarations.find((y) => y.name === alsoUsedIn[i].name);
		if (x && ownNotation(x)) alsoUsedIn.splice(i, 1);
	}
	for (const x of data.declarations) {
		const consts = infoOf(x).notation?.constants ?? [];
		if (x.range[2] <= d.range[2] || ownNotation(x)) continue;
		if (alsoUsedIn.some((y) => y.name === x.name)) continue;
		if (!consts.some((c) => c === d.name || outer.get(c) === d.name)) continue;
		alsoUsedIn.push({ name: x.name, sign: 'notation', gives: notationText(data, x) });
	}

	return {
		builtFrom,
		definedWith,
		structures,
		isClass: sign === 'class',
		facts,
		alsoUsedIn,
		unused: mentions.length === 0 && structures.length === 0 && !alsoUsedIn.length
	};
}
