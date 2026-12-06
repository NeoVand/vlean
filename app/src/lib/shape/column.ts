/**
 * The picture of how a proof moves, as the column beside the Lean (the view "Lean and
 * picture", a trial): its rows by the Lean's rows, and the right lane one part wide.
 *
 * Width, not length, is what a long picture cannot have: beside the Lean it scrolls
 * with the Lean. So only the part being worked on has boxes. Where a step splits what
 * is left to prove, the step keeps its word and its parts wait, a rail down the right lane
 * with the count at its top; each part takes its place at the first row that works on its
 * goal (Lean's metavariable): its bullet's first step, its `case`, or with no header the
 * first step on its goal, so that each part's statement stands beside the Lean that proves
 * it, the first part as the others. A part no row works on stays where it was made.
 */
import type { LeftBox, MoveRow, Moves } from './moves';

export interface Column {
	/** The picture's row of each Lean row (by the row's id). */
	byRow: Map<string, MoveRow>;
	/** The right lane's boxes drawn at each picture row (by `at`). */
	place: Map<number, LeftBox[]>;
	/** How many parts made at a row wait (by `at`). */
	waiting: Map<number, number>;
	/** A waiting part's rail: from its split's row to its box. */
	rails: { from: number; to: string }[];
}

export function columnOf(m: Moves): Column {
	const byRow = new Map<string, MoveRow>();
	for (const r of m.rows) if (r.row) byRow.set(r.row.id, r);
	const place = new Map<number, LeftBox[]>(m.rows.map((r) => [r.at, [...r.left]]));
	const waiting = new Map<number, number>();
	const rails: Column['rails'] = [];
	m.rows.forEach((r, i) => {
		// a split's parts: the goals of this row that come from the same box
		const groups = new Map<string, LeftBox[]>();
		for (const b of r.left)
			if (b.kind === 'goal' && b.from) groups.set(b.from, [...(groups.get(b.from) ?? []), b]);
		for (const parts of groups.values()) {
			if (parts.length < 2) continue;
			for (const b of parts) {
				// (the box may show a later record of the same metavariable: `key#1`)
				const mvar = b.goal?.split('#')[0];
				const t = m.rows.slice(i + 1).find((x) => mvar && x.row?.goalMvar === mvar);
				if (!t) continue;
				place.set(
					r.at,
					place.get(r.at)!.filter((x) => x.id !== b.id)
				);
				place.set(t.at, [b, ...place.get(t.at)!]);
				waiting.set(r.at, (waiting.get(r.at) ?? 0) + 1);
				rails.push({ from: r.at, to: b.id });
			}
		}
	});
	return { byRow, place, waiting, rails };
}
