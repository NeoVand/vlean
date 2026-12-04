/**
 * Lean's own words on every step (`design/lean-words.md`): what Lean records
 * about the tactic a row was written with (its name, its documentation,
 * verbatim, and the tactic it is a variant of), and where this proof uses it.
 * Nothing here is composed: the documentation is Lean's docstring as the
 * extractor read it, and the counts are counts of rows.
 */
import { allRows } from './folding';
import type { LeanFile } from './schema';
import type { Move, ProofModel, Row } from './types';

export interface TacticWords {
	/** The syntax kind, as the rows record it. */
	kind: string;
	/** The name the user types, as Lean's tactic documentation shows it. */
	name: string;
	/** Lean's docstring, verbatim markdown; absent: Lean has none. */
	doc?: string;
	/** The declaration the docstring was read from. */
	docOf?: string;
	/** The tactic this kind is declared a variant of (`tactic_alt`), by its name. */
	variantOf?: string;
}

/** What Lean records about a row's tactic kind; null for a kind outside the `tactic` category. */
export function tacticWords(data: LeanFile, kind: string): TacticWords | null {
	const t = data.tactics?.[kind];
	if (!t || !t.tactic) return null;
	const alt = t.altOf ? data.tactics?.[t.altOf] : undefined;
	return {
		kind,
		name: t.name ?? kind,
		doc: t.doc,
		docOf: t.docOf,
		variantOf: t.altOf ? (alt?.name ?? t.altOf) : undefined
	};
}

/** The rows of the proof written with a kind, bullets included (rows that fold several steps count once). */
export function rowsOfKind(model: ProofModel, kind: string): Row[] {
	return allRows(model).filter(
		(r) => r.origin === 'tactic' && r.stepId !== undefined && r.kind === kind
	);
}

/** Per move, the tactics of this proof read as that move, with how many rows each. */
export function tacticsByMove(model: ProofModel): Map<Move, { name: string; count: number }[]> {
	const out = new Map<Move, { name: string; count: number }[]>();
	for (const r of allRows(model)) {
		if (r.role !== 'step' || r.origin !== 'tactic' || !r.move) continue;
		const w = tacticWords(model.data, r.kind);
		if (!w) continue;
		const list = out.get(r.move) ?? [];
		const hit = list.find((x) => x.name === w.name);
		if (hit) hit.count++;
		else list.push({ name: w.name, count: 1 });
		out.set(r.move, list);
	}
	return out;
}

/** A markdown text split after its first paragraph (a blank line outside a code fence). */
export function firstParagraph(md: string): [string, string] {
	const lines = md.split('\n');
	let fence: string | null = null;
	let seen = false;
	for (let i = 0; i < lines.length; i++) {
		const l = lines[i];
		const m = /^\s*(```+|~~~+)/.exec(l);
		if (m) {
			if (fence === null) fence = m[1];
			else if (l.trim().startsWith(fence)) fence = null;
			seen = true;
			continue;
		}
		if (fence === null && !l.trim()) {
			if (!seen) continue;
			const rest = lines
				.slice(i + 1)
				.join('\n')
				.trim();
			return [lines.slice(0, i).join('\n').trim(), rest];
		}
		seen = true;
	}
	return [md.trim(), ''];
}
