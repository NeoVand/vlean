/**
 * The file as a map (the view "Lean and picture", a trial): the declarations
 * the page reads, in the file's order, and which rests on which. Read from the
 * file's weave (derive/fileweave.ts), which is Lean's record of what each
 * declaration's term uses:
 *
 * - A result (a theorem or lemma) has a track down to each later declaration on
 *   the map whose term uses it, ending at its last use. A result nothing later
 *   on the map uses has none.
 * - A theorem that a line reaches and that nothing later in the whole file uses is an
 *   end of the file: where the lines lead. (A theorem nothing uses and that uses no
 *   earlier result is not one: Sensitivity has four such small lemmas.)
 * - Definitions, structures and instances are in almost every later statement:
 *   they get no tracks. A run of three or more of them, with no result between,
 *   may be drawn as one row that names them.
 * - The bar of a row is the number of steps of its proof (the reading's steps).
 */
import type { ReadKind } from '#lib/reading/sentences.js';
import type { LeanFile } from '#lib/derive/schema.js';
import { fileWeave, RESULT_KINDS } from '#lib/derive/fileweave.js';

export interface MapDecl {
	name: string;
	/** As the page names it (inside the file's namespace). */
	shown: string;
	kind: ReadKind;
	/** Steps of its proof as the page reads them; 0 for a definition or a one-term proof. */
	steps: number;
	/** A result: it can be used by a later declaration. */
	result: boolean;
	/** A theorem that rests on an earlier result of the map and that nothing later in the file uses. */
	end: boolean;
}

export interface MapRow {
	/** One declaration, or a run of definitions drawn as one row. */
	decls: MapDecl[];
	run: boolean;
}

export interface MapTrack {
	/** The row of the result, and the rows that use it (in order). */
	from: number;
	uses: number[];
	lane: number;
}

export interface FileMap {
	rows: MapRow[];
	tracks: MapTrack[];
	lanes: number;
	/** The most steps of any proof on the map (the bars' scale). */
	most: number;
}

/** Shortest run of definitions drawn as one row. */
const RUN = 3;

export function fileMap(
	data: LeanFile,
	listed: { name: string; shown: string; kind: ReadKind }[],
	steps: ReadonlyMap<string, number>,
	runs: boolean
): FileMap {
	const w = fileWeave(data);
	// a name, or one of its parts, to its place in the weave
	const at = new Map<string, number>();
	w.decls.forEach((d, i) => {
		at.set(d.name, i);
		for (const p of d.parts) at.set(p.name, i);
	});
	const threadAt = new Map(w.results.map((r) => [r.at, r]));
	const decls: MapDecl[] = listed.map((d) => {
		const i = at.get(d.name);
		const kind = i === undefined ? '' : w.decls[i].kind;
		const th = i === undefined ? undefined : threadAt.get(i);
		return {
			...d,
			steps: steps.get(d.name) ?? 0,
			result: RESULT_KINDS.has(kind),
			end: kind === 'theorem' && !!th && th.uses.length === 0
		};
	});

	const rows: MapRow[] = [];
	for (let k = 0; k < decls.length;) {
		let j = k;
		if (runs) while (j < decls.length && !decls[j].result && decls[j].kind !== 'example') j++;
		if (j - k >= RUN) {
			rows.push({ decls: decls.slice(k, j), run: true });
			k = j;
		} else {
			rows.push({ decls: [decls[k]], run: false });
			k++;
		}
	}

	// the row of each weave declaration on the map
	const rowOf = new Map<number, number>();
	rows.forEach((r, ri) => {
		for (const d of r.decls) {
			const i = at.get(d.name);
			if (i !== undefined) rowOf.set(i, ri);
		}
	});
	const tracks: MapTrack[] = [];
	for (const r of w.results) {
		const from = rowOf.get(r.at);
		if (from === undefined) continue;
		const uses = [
			...new Set(
				r.uses
					.filter((u) => u.inTerm)
					.map((u) => rowOf.get(u.at))
					.filter((x): x is number => x !== undefined && x > from)
			)
		].sort((a, b) => a - b);
		if (uses.length) tracks.push({ from, uses, lane: -1 });
	}
	// first fit, the shortest tracks nearest the names
	const ends: number[] = [];
	for (const t of tracks) {
		let k = ends.findIndex((e) => e < t.from);
		if (k < 0) {
			k = ends.length;
			ends.push(0);
		}
		ends[k] = t.uses[t.uses.length - 1];
		t.lane = k;
	}
	// an end is reached by a line: it rests on something the map shows
	const reached = new Set(tracks.flatMap((t) => t.uses));
	rows.forEach((r, ri) => {
		for (const d of r.decls) d.end &&= !r.run && reached.has(ri);
	});
	return {
		rows,
		tracks,
		lanes: ends.length,
		most: decls.reduce((m, d) => Math.max(m, d.steps), 0)
	};
}
