/**
 * Folding: which blocks are open, and which rows that makes visible.
 * Folded blocks never visit their children, so the cost is the visible size.
 */
import type { ProofModel, Row } from './types';

export const DEFAULT_VISIBLE = 24;

/**
 * Open blocks outermost first while the page stays at about `target` visible
 * rows, and always below the number of source lines (the compress rule).
 */
export function initialOpen(model: ProofModel, max = DEFAULT_VISIBLE): Set<string> {
	const target = Math.min(max, model.sourceLines - 1);
	const open = new Set<string>();
	let visible = model.rows.length;
	const queue: Row[] = model.rows.filter((r) => r.children.length);
	while (queue.length) {
		const r = queue.shift() as Row;
		if (visible + r.children.length > target) continue;
		open.add(r.id);
		visible += r.children.length;
		for (const c of r.children) if (c.children.length) queue.push(c);
	}
	return open;
}

export function visibleRows(model: ProofModel, open: ReadonlySet<string>): Row[] {
	const out: Row[] = [];
	const walk = (list: Row[]) => {
		for (const r of list) {
			out.push(r);
			if (r.children.length && open.has(r.id)) walk(r.children);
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

/** Blocks that are visible but folded: what "unfold one more level" opens. */
export function nextLevel(model: ProofModel, open: ReadonlySet<string>): string[] {
	return visibleRows(model, open)
		.filter((r) => r.children.length && !open.has(r.id))
		.map((r) => r.id);
}

export function allBlocks(model: ProofModel): string[] {
	return [...model.byId.values()].filter((r) => r.children.length).map((r) => r.id);
}
