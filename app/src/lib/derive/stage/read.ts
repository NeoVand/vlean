/**
 * Reading a granted thing for the stage: what objects it mentions and what
 * kind of fact it is, from the typed term tree alone (heads, kinds, types).
 * Nothing here looks at the printed text except to cut out a piece of it.
 */
import { pieceTree, type PNode, type PRoot } from '../pieces';
import type { Term } from '../schema';
import type { Formula } from '../types';

/** One thing in the context, as the stage sees it. */
export interface Local {
	fvarId: string;
	name: string;
	type: Formula;
	isProp: boolean;
	used: boolean;
	added: boolean;
}

/** The ordered number types that get a line, by the constant at the root of the type. */
export const ORDERED: Record<string, string> = {
	Nat: 'ℕ',
	Int: 'ℤ',
	Rat: 'ℚ',
	Real: 'ℝ',
	NNReal: 'ℝ≥0'
};
const ORDERED_TEXT = new Set(Object.values(ORDERED));
/** Number types for grouping the cast (ordered or not). */
const NUMBERS = new Set([
	...Object.keys(ORDERED),
	'Complex',
	'ENNReal',
	'NNRat',
	'EReal',
	'PNat',
	'ZMod',
	'Fin'
]);

export type Group = 'types' | 'numbers' | 'functions' | 'sets' | 'other';

export const RELATIONS = new Set(['LT.lt', 'LE.le', 'GT.gt', 'GE.ge', 'Eq']);

export const INTERVALS: Record<string, { lo?: 'open' | 'closed'; hi?: 'open' | 'closed' }> = {
	'Set.Icc': { lo: 'closed', hi: 'closed' },
	'Set.Ico': { lo: 'closed', hi: 'open' },
	'Set.Ioc': { lo: 'open', hi: 'closed' },
	'Set.Ioo': { lo: 'open', hi: 'open' },
	'Set.Ici': { lo: 'closed' },
	'Set.Ioi': { lo: 'open' },
	'Set.Iic': { hi: 'closed' },
	'Set.Iio': { hi: 'open' }
};

/** The tree of a formula, or null when it has no typed pieces. */
export function treeOf(f: Formula): PRoot | null {
	if (!f.terms?.length) return null;
	return pieceTree(f.text, f.terms);
}

/** The node that spans the whole text, if any (the innermost-first is not wanted: the outermost). */
export function rootOf(t: PRoot): PNode | null {
	const n = Array.from(t.text).length;
	const top = t.kids.filter((k): k is PNode => k.kind === 'node');
	if (top.length === 1 && top[0].s === 0 && top[0].e === n) return top[0];
	return null;
}

export function nodeKids(n: PNode): PNode[] {
	return n.kids.filter((k): k is PNode => k.kind === 'node');
}

/** The operator text between a node's pieces (to tell `→` from an application). */
function ops(n: PNode): string {
	return n.kids
		.filter((k) => k.kind === 'text')
		.map((k) => k.text)
		.join('');
}

/** A node as a stand-alone formula: its text and its own pieces, offsets shifted. */
export function formulaOf(f: Formula, n: PNode): Formula {
	const terms: Term[] = (f.terms ?? [])
		.filter((t) => t.s >= n.s && t.e <= n.e)
		.map((t) => ({ ...t, s: t.s - n.s, e: t.e - n.s }));
	return { text: n.text, terms };
}

/** `∀`, `→` or `∃` at the root: the stage never draws or tags these. */
export function quantified(root: PNode | null): boolean {
	if (!root) return false;
	const t = root.term;
	if (t.head === 'Exists') return true;
	if (t.k !== 'sub' || t.head) return false;
	// a binder is printed as a bound piece first: `∀ (x : ℝ), …`
	if (nodeKids(root)[0]?.term.k === 'bound') return true;
	return ops(root).includes('→');
}

/** The group of an object, from the root of its type. */
export function groupOf(l: Local, types: Set<string>): Group {
	const tree = treeOf(l.type);
	if (!tree) return 'other';
	const root = rootOf(tree);
	if (!root) return 'other';
	const t = root.term;
	if (t.k === 'sort') return root.text === 'Prop' ? 'other' : 'types';
	if (t.k === 'const' && t.ref && NUMBERS.has(t.ref)) return 'numbers';
	if (t.k === 'fvar' && t.ref && types.has(t.ref)) return 'numbers';
	if (t.head && NUMBERS.has(t.head)) return 'numbers';
	if (t.head === 'Set' || t.head === 'Finset') return 'sets';
	if (t.k === 'sub' && !t.head && ops(root).includes('→')) return 'functions';
	return 'other';
}

/** The objects (not types, not instances) a formula mentions, in order of first mention. */
export function mentions(f: Formula, objects: Set<string>): string[] {
	const out: string[] = [];
	for (const t of f.terms ?? [])
		if (t.k === 'fvar' && t.ref && objects.has(t.ref) && !out.includes(t.ref)) out.push(t.ref);
	return out;
}

/** The ordered number type a node belongs to, or null: its own type, or a context variable's. */
export function numberType(
	n: PNode,
	localType: (fvarId: string) => Formula | undefined
): string | null {
	const ty = n.term.type;
	if (ty) return ORDERED_TEXT.has(ty) ? ty : null;
	if (n.term.k === 'fvar' && n.term.ref) {
		const lt = localType(n.term.ref);
		const root = lt && treeOf(lt) ? rootOf(treeOf(lt)!) : null;
		if (root?.term.k === 'const' && root.term.ref && ORDERED[root.term.ref])
			return ORDERED[root.term.ref];
	}
	return null;
}

/** A plain decimal literal's value (`512`, `0.5`); null for anything else. */
export function literalValue(n: PNode): number | null {
	if (n.term.k !== 'lit') return null;
	if (!/^\d+(\.\d+)?$/.test(n.text)) return null;
	return Number(n.text);
}
