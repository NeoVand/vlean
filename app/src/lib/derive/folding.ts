/**
 * Folding: which blocks are open, and which rows that makes visible.
 * Folded blocks never visit their children, so the cost is the visible size.
 *
 * Three things fold: blocks (a row's `children`), side proofs (`side` rows,
 * opened by their own id) and decks (sibling blocks with identical bodies,
 * shown as one card until the deck's lead id is in `decks`).
 */
import type { ProofModel, Row } from './types';

export const DEFAULT_VISIBLE = 24;

const NONE: ReadonlySet<string> = new Set();

/** Blocks the default folding and "one more level" open: not one-row proofs, not side proofs. */
function opensByLevel(r: Row): boolean {
	return r.children.length > 0 && !r.inline;
}

/**
 * Lines a row takes on the page, roughly: its own line, a line of new facts,
 * one per goal it prints. The budget counts these, so that a page of tall
 * rows opens fewer of them.
 */
export function rowLines(r: Row): number {
	return r.restates ? 0 : 1 + (r.lines.length ? 1 : 0) + r.after.length + r.cases.length;
}

/**
 * Open blocks outermost first while the page stays at about `target` lines,
 * and always below the number of source lines (the compress rule). A block
 * whose claim restates the enclosing claim is a wrapper: it opens first and
 * its own row does not count against the budget.
 */
export function initialOpen(model: ProofModel, max = DEFAULT_VISIBLE): Set<string> {
	const target = Math.min(max, model.sourceLines - 1);
	const open = new Set<string>();
	let used = model.rows.reduce((n, r) => n + rowLines(r), 0);
	const queue: Row[] = model.rows.filter(opensByLevel);
	const cost = (r: Row) => r.children.reduce((n, c) => n + rowLines(c), 0);
	// a `calc` that is the whole proof is the proof: it opens whatever the budget
	const whole = model.rows.length === 1 && model.rows[0].calc ? model.rows[0] : null;
	while (queue.length) {
		const wrapper = queue.findIndex((r) => r.restates);
		const r = queue.splice(wrapper >= 0 ? wrapper : 0, 1)[0];
		// the justification of a link opens on demand: the chain reads first
		if (r.link) continue;
		if (r !== whole && !r.restates && used + cost(r) > target) continue;
		open.add(r.id);
		used += cost(r);
		for (const c of r.children) if (opensByLevel(c)) queue.push(c);
	}
	return open;
}

export function visibleRows(
	model: ProofModel,
	open: ReadonlySet<string>,
	decks: ReadonlySet<string> = NONE
): Row[] {
	const out: Row[] = [];
	const walk = (list: Row[]) => {
		for (const r of list) {
			const deck = r.same && !decks.has(r.same.lead);
			if (deck && r.same?.index !== 0) continue;
			out.push(r);
			if (deck) continue;
			for (const sd of r.side ?? []) {
				if (!open.has(sd.id)) continue;
				out.push(sd);
				walk(sd.children);
			}
			if (r.children.length && open.has(r.id)) walk(r.children);
		}
	};
	walk(model.rows);
	return out;
}

/** Every row in page order, everything unfolded: what the strip draws. */
export function allRows(model: ProofModel): Row[] {
	const out: Row[] = [];
	const walk = (list: Row[]) => {
		for (const r of list) {
			out.push(r);
			for (const sd of r.side ?? []) {
				out.push(sd);
				walk(sd.children);
			}
			walk(r.children);
		}
	};
	walk(model.rows);
	return out;
}

/** Enclosing rows, outermost first. */
export function ancestors(model: ProofModel, row: Row): Row[] {
	const out: Row[] = [];
	let p = row.parentId ? model.byId.get(row.parentId) : undefined;
	while (p) {
		out.unshift(p);
		p = p.parentId ? model.byId.get(p.parentId) : undefined;
	}
	return out;
}

/** What a crumb of "Still to show" prints for a row: its case tag (on a case's head) and its claim. */
function crumbText(r: Row): string {
	return `${r.role === 'header' && r.caseTag ? `${r.caseTag} ` : ''}${r.label?.text ?? r.tag}`;
}

/**
 * The enclosing rows "Still to show" names, below the statement: a row whose
 * crumb would print the same as the one before it (the statement restated by a
 * block, a `calc` or a `show`) is that crumb, and the outer one is kept.
 */
export function crumbRows(statement: string, chain: Row[]): Row[] {
	let prev = statement;
	return chain.filter((r) => {
		const t = crumbText(r);
		const keep = t !== prev;
		prev = t;
		return keep;
	});
}

/** Blocks that are visible but folded: what "unfold one more level" opens. */
export function nextLevel(
	model: ProofModel,
	open: ReadonlySet<string>,
	decks: ReadonlySet<string> = NONE
): string[] {
	return visibleRows(model, open, decks)
		.filter((r) => opensByLevel(r) && !open.has(r.id))
		.map((r) => r.id);
}

/** Every block and side proof. */
export function allBlocks(model: ProofModel): string[] {
	return [...model.byId.values()]
		.filter((r) => r.children.length || r.role === 'side')
		.map((r) => r.id);
}

/** Every deck lead. */
export function allDecks(model: ProofModel): string[] {
	return [...model.byId.values()].filter((r) => r.same?.index === 0).map((r) => r.id);
}

/** A row's address: the start of its range, `L<line>.<column>` (Lean's line, 1-based; column, 0-based). */
export function addressOf(row: Row): string | null {
	return row.range ? `L${row.range[0]}.${row.range[1]}` : null;
}

/** The row an address names: a step starting there, the outermost first; else any row starting there. */
export function rowAtAddress(model: ProofModel, address: string): Row | null {
	const m = /^#?L(\d+)(?:\.(\d+))?$/.exec(address.trim());
	if (!m) return null;
	const line = Number(m[1]);
	const col = m[2] === undefined ? null : Number(m[2]);
	const rows = allRows(model).filter(
		(r) => r.range && r.range[0] === line && (col === null || r.range[1] === col)
	);
	return rows.find((r) => r.role === 'step') ?? rows[0] ?? null;
}
