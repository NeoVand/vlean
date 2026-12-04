/**
 * Find, over one declaration: its facts (name and printed type), its steps
 * (their Lean text) and the library names its steps used. Built once per
 * declaration; a search is one pass over lower-cased strings.
 */
import { ownText } from './effect';
import { allRows } from './folding';
import { indexOf } from './model';
import type { Threads } from './threads';
import type { ProofModel, Row } from './types';

export type FindKind = 'fact' | 'step' | 'name';

export interface FindEntry {
	kind: FindKind;
	/** What is matched and shown: a fact's `name : type`, a step's Lean, a constant's full name. */
	text: string;
	/** The part a match at the start of counts first: a fact's or constant's name, a step's first word. */
	key: string;
	line: number | null;
	/** The row to go to. */
	row: string | null;
	/** The fact, for fact entries. */
	thread?: string;
	/** Fact: uses; name: steps using it. */
	count: number;
	lower: string;
	lowerKey: string;
}

const indexes = new WeakMap<ProofModel, FindEntry[]>();

function oneLine(s: string): string {
	return s.replace(/\s+/g, ' ').trim();
}

export function findIndex(model: ProofModel, threads: Threads): FindEntry[] {
	const hit = indexes.get(model);
	if (hit) return hit;
	const out: FindEntry[] = [];
	const push = (e: Omit<FindEntry, 'lower' | 'lowerKey'>) =>
		out.push({ ...e, lower: e.text.toLowerCase(), lowerKey: e.key.toLowerCase() });

	for (const t of threads.list) {
		const made = t.made ? model.byId.get(t.made) : undefined;
		const seen = new Set<string>();
		for (const v of t.vars) {
			const text = `${v.name} : ${v.type}`;
			if (seen.has(text)) continue;
			seen.add(text);
			push({
				kind: 'fact',
				text,
				key: v.name,
				line: made?.range?.[0] ?? null,
				row: t.made,
				thread: t.id,
				count: t.uses.length
			});
		}
	}

	const f = indexOf(model.data);
	const names = new Map<string, { rows: Row[] }>();
	for (const r of allRows(model)) {
		if (r.role === 'step' && r.range) {
			// The step's own text: a block's inner steps are entries of their own.
			const inner = [...r.children, ...(r.side ?? [])].map((c) => c.range);
			const own = ownText(f, r.range, inner).trim();
			const first = own.split('\n')[0].trim();
			const text = oneLine(first.length < own.length ? `${first} …` : first);
			push({
				kind: 'step',
				text,
				key: text.split(' ')[0] ?? '',
				line: r.range[0],
				row: r.id,
				count: 0
			});
		}
		const full = [
			...r.facts.map((c) => c.full),
			...r.phrase.flatMap((s) => (s.k === 'name' && s.full ? [s.full] : []))
		];
		for (const n of full) {
			const e = names.get(n) ?? { rows: [] };
			if (!e.rows.includes(r)) e.rows.push(r);
			names.set(n, e);
		}
	}
	for (const [n, e] of names) {
		push({
			kind: 'name',
			text: n,
			key: n.slice(n.lastIndexOf('.') + 1),
			line: e.rows[0].range?.[0] ?? null,
			row: e.rows[0].id,
			count: e.rows.length
		});
	}
	indexes.set(model, out);
	return out;
}

const ORDER: Record<FindKind, number> = { fact: 0, name: 1, step: 2 };

/**
 * Case-insensitive substring match; entries whose name (or first word) starts
 * with the query first, then the rest; within each, facts, names, steps, in
 * page order.
 */
export function search(index: FindEntry[], query: string, limit = 50): FindEntry[] {
	const q = query.trim().toLowerCase();
	if (!q) return [];
	const first: FindEntry[] = [];
	const rest: FindEntry[] = [];
	for (const e of index) {
		if (e.lowerKey.startsWith(q) || e.lower.startsWith(q)) first.push(e);
		else if (e.lower.includes(q)) rest.push(e);
	}
	const by = (a: FindEntry, b: FindEntry) =>
		ORDER[a.kind] - ORDER[b.kind] || (a.line ?? 0) - (b.line ?? 0);
	return [...first.sort(by), ...rest.sort(by)].slice(0, limit);
}
