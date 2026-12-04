/**
 * How a statement's shape sorts its binders (design/reading-test-results.md,
 * finding 24): objects, instances, and conditions. An instance argument that
 * is a proposition (`[Fact (Nat.Prime p)]`) is a condition, drawn in Lean's
 * text; one that is data (`[PseudoMetricSpace α]`) is counted among the
 * instances. Read from the skeleton's `binder` and `prop` only.
 */
import type { Skeleton, SkeletonBinder } from './schema';

/** One condition of a statement: a binder that is a proposition, or a premise of an implication. */
export type Condition = { k: 'binder'; b: SkeletonBinder } | { k: 'premise'; s: Skeleton };

export interface SortedBinders {
	/** Objects, in Lean's order (implicit ones keep their place). */
	objects: SkeletonBinder[];
	/** Instance arguments that are data: counted, not drawn. */
	instances: number;
	/** Binders that are propositions, instance arguments among them, in Lean's order. */
	facts: SkeletonBinder[];
}

export function sortBinders(bs: SkeletonBinder[]): SortedBinders {
	return {
		objects: bs.filter((b) => !b.prop && b.binder !== 'instImplicit'),
		instances: bs.filter((b) => b.binder === 'instImplicit' && !b.prop).length,
		facts: bs.filter((b) => b.prop)
	};
}

/**
 * Whether a binder's name is drawn: the author wrote it. Round 9b's `inaccessible` is the one
 * test; data without it falls back to the print (shown, no ✝, not an instance argument).
 */
export function nameDrawn(b: SkeletonBinder): boolean {
	if (!b.name) return false;
	if (b.inaccessible !== undefined) return !b.inaccessible;
	return b.nameShown !== false && b.binder !== 'instImplicit' && !b.name.includes('✝');
}

/** A condition binder as drawn: `h : type`, or the type alone when its name is not drawn. */
export function factShown(b: SkeletonBinder): string {
	return nameDrawn(b) ? `${b.name} : ${b.type}` : b.type;
}

/**
 * A `∀`'s conditions and what follows them. The binders that are propositions
 * and the premises of an implication right under the `∀` are one list, in
 * Lean's order: "if `Fact (Nat.Prime p)` and `p % 4 ≠ 3` then …", not an "if"
 * nested in a "then".
 */
export function conditionsOf(s: Extract<Skeleton, { k: 'forall' }>): {
	sorted: SortedBinders;
	conditions: Condition[];
	body: Skeleton;
} {
	const sorted = sortBinders(s.binders);
	const conditions: Condition[] = sorted.facts.map((b) => ({ k: 'binder', b }));
	let body = s.body;
	if (body.k === 'implies') {
		for (const p of body.premises) conditions.push({ k: 'premise', s: p });
		body = body.body;
	}
	return { sorted, conditions, body };
}
