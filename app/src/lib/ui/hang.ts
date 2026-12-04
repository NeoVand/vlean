/**
 * Rule 8 of "How a formula breaks" (design/polish.md): a line that continues a
 * formula is indented one step (1 em) for each level of the term tree it is
 * under, at most three.
 *
 * A unit that breaks starts a line of its own, either where its parent's
 * further lines start or, when it opens its parent, where its parent starts.
 * Its own further lines start at its depth (capped), so its hanging indent is
 * that depth less where it starts. Two cases are carried side by side: the
 * formula in a sentence (`[0]`, its further lines start at the sentence's
 * edge) and the formula as a block (`[1]`, the formula's own further lines
 * one step in).
 */
export interface Hang {
	/** The unit's depth in the break structure. */
	depth: number;
	/** Where the formula's own further lines start (0 or 1 step). */
	base: [number, number];
	/** Where the unit starts, in steps from the formula's edge. */
	left: [number, number];
	/** Where its further lines start. */
	cont: [number, number];
}

export const MAX_STEPS = 3;

/**
 * The formula's own lines. A `h :` formula hangs its statement from where the
 * statement starts (rule 9), so its steps count from there.
 */
export function rootHang(headed: boolean): Hang {
	const base: [number, number] = headed ? [0, 0] : [0, 1];
	return { depth: 0, base, left: [0, 0], cont: base };
}

/** A unit inside `parent`: its hanging indent, and where its own lines start. */
export function hangOf(parent: Hang, opens: boolean): { hang: [number, number]; at: Hang } {
	const depth = parent.depth + 1;
	const left: [number, number] = [0, 1].map((r) =>
		opens ? parent.left[r] : parent.cont[r]
	) as [number, number];
	const cont = [0, 1].map((r) =>
		Math.max(left[r], Math.min(depth + parent.base[r], MAX_STEPS))
	) as [number, number];
	return {
		hang: [cont[0] - left[0], cont[1] - left[1]],
		at: { depth, base: parent.base, left, cont }
	};
}
