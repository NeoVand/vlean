/**
 * The authors' comments inside a proof, placed on the rows they speak about.
 *
 * - A comment on a line of its own is attached to the row that follows it.
 *   If that row starts a run of two or more rows at the same depth (up to the
 *   next commented row, or the end of the level), the comment reads as the
 *   run's heading.
 * - A comment after code on the same line is attached to the row that line
 *   belongs to (the last row starting before it).
 * - Comments on lines of their own before the first step are the author's
 *   plan for the proof (`planOf`), shown at the head of the rows.
 * Comments after the last step are left where the Lean drawer shows them.
 */
import type { Comment } from './schema';
import type { ProofModel, Row } from './types';

export interface RowWords {
	text: string;
	/** Whether the words head a run of rows rather than one row. */
	heading: boolean;
}

/** Rows in document order with the list (level) each belongs to. */
function walk(rows: Row[], out: { row: Row; level: Row[] }[]) {
	for (const r of rows) {
		out.push({ row: r, level: rows });
		for (const sd of r.side ?? []) {
			out.push({ row: sd, level: r.side ?? [] });
			walk(sd.children, out);
		}
		walk(r.children, out);
	}
}

export function commentsOf(model: ProofModel): Map<string, RowWords[]> {
	const out = new Map<string, RowWords[]>();
	const data = model.data;
	const [, , declStart, , , declEnd] = model.decl.range;
	const all: { row: Row; level: Row[] }[] = [];
	walk(model.rows, all);
	const placed = all.filter((x) => x.row.range).sort((a, b) => a.row.range![2] - b.row.range![2]);
	if (!placed.length) return out;
	const lines = data.source.split('\n');

	const inside = (data.comments ?? []).filter(
		(c) =>
			(c.kind === 'line' || c.kind === 'block') &&
			c.range[2] >= declStart &&
			c.range[5] <= declEnd &&
			c.range[2] > placed[0].row.range![2]
	);

	const ownLine = (c: Comment) => {
		const line = lines[c.range[0] - 1] ?? '';
		return [...line].slice(0, c.range[1]).join('').trim() === '';
	};

	// rows that an own-line comment stands in front of: they end a run
	const fronted = new Set<Row>();
	const pending: { c: Comment; row: Row; level: Row[] }[] = [];
	for (const c of inside) {
		if (ownLine(c)) {
			const next = placed.find((x) => x.row.range![2] >= c.range[5]);
			if (!next) continue;
			fronted.add(next.row);
			pending.push({ c, row: next.row, level: next.level });
		} else {
			const prev = placed.filter((x) => x.row.range![2] < c.range[2]).pop();
			if (prev) add(prev.row, { text: c.text.trim(), heading: false });
		}
	}

	// consecutive own-line comments in front of one row are one passage
	// (`--` lines on adjacent lines are one paragraph, as the author wrote them)
	const byRow = new Map<Row, { text: string; last: Comment | null; level: Row[] }>();
	for (const p of pending) {
		const e = byRow.get(p.row) ?? { text: '', last: null, level: p.level };
		const joined =
			e.last &&
			e.last.kind === 'line' &&
			p.c.kind === 'line' &&
			p.c.range[0] === e.last.range[3] + 1;
		e.text = e.text ? `${e.text}${joined ? '\n' : '\n\n'}${p.c.text.trim()}` : p.c.text.trim();
		e.last = p.c;
		byRow.set(p.row, e);
	}
	for (const [row, { text, level }] of byRow) {
		const i = level.indexOf(row);
		let n = 1;
		while (i >= 0 && i + n < level.length && !fronted.has(level[i + n])) n++;
		add(row, { text, heading: i >= 0 && n >= 2 });
	}
	return out;

	function add(row: Row, w: RowWords) {
		if (!w.text) return;
		const list = out.get(row.id) ?? [];
		list.push(w);
		out.set(row.id, list);
	}
}

/**
 * The author's plan: comments on lines of their own between the statement and
 * the proof's first step, as written (`--` lines on adjacent lines are one
 * paragraph). Nothing is rewritten.
 */
export function planOf(model: ProofModel): string | null {
	const data = model.data;
	const [, , declStart, , , declEnd] = model.decl.range;
	const all: { row: Row; level: Row[] }[] = [];
	walk(model.rows, all);
	const first = all
		.map((x) => x.row.range)
		.filter((r): r is NonNullable<typeof r> => !!r)
		.sort((a, b) => a[2] - b[2])[0];
	if (!first) return null;
	const lines = data.source.split('\n');
	const before = (data.comments ?? []).filter(
		(c) =>
			(c.kind === 'line' || c.kind === 'block') &&
			c.range[2] >= declStart &&
			c.range[5] <= Math.min(declEnd, first[2]) &&
			[...(lines[c.range[0] - 1] ?? '')].slice(0, c.range[1]).join('').trim() === ''
	);
	let text = '';
	let last: Comment | null = null;
	for (const c of before) {
		const joined = last?.kind === 'line' && c.kind === 'line' && c.range[0] === last.range[3] + 1;
		text = text ? `${text}${joined ? '\n' : '\n\n'}${c.text.trim()}` : c.text.trim();
		last = c;
	}
	// a plan is said in words: a lone commented-out tactic (`-- apply?`) is not one
	return text.split(/\s+/u).length >= 3 ? text : null;
}
