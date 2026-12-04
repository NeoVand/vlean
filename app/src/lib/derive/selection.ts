/**
 * Selection by step: a row, or a state inside it (a line of one of its
 * chains). The stops of a row are its chains' lines that carry a recorded
 * state, in reading order; whatever feeds a chain (a rewrite's rules, a
 * `calc`, nested lemmas) gets the same stops, the same board and the same
 * addresses, with no code of its own.
 *
 * Addresses: a row is `L<line>.<col>` of its first character. A line after a
 * step is the step's own position (`L12.9`, inside the brackets); the line
 * before the first step is that position with `b` (`L12.9b`).
 */
import type { ChainLine, StepState } from './chain';
import { indexOf } from './model';
import { allRows } from './folding';
import type { ProofModel, Row } from './types';

/** A line of a chain: which chain under the row, which line. */
export interface LineRef {
	chain: number;
	line: number;
}

export interface Stop extends LineRef {
	state: StepState;
}

/** The lines of a row's chains that are states, in reading order (chain by chain, top to bottom). */
export function stopsOf(row: Row | null | undefined): Stop[] {
	const out: Stop[] = [];
	(row?.chains ?? []).forEach((c, ci) =>
		c.lines.forEach((l: ChainLine, li) => {
			if (l.state) out.push({ chain: ci, line: li, state: l.state });
		})
	);
	return out;
}

/** The state a line reference names, if the line has one. */
export function stateOf(row: Row | null | undefined, ref: LineRef | null): StepState | null {
	if (!row || !ref) return null;
	return row.chains?.[ref.chain]?.lines[ref.line]?.state ?? null;
}

/** The address of a state inside a row. */
export function stateAddress(model: ProofModel, st: StepState): string | null {
	const f = indexOf(model.data);
	const r = f.tactics.get(st.step)?.range ?? f.terms.get(st.step)?.range;
	return r ? `L${r[0]}.${r[1]}${st.side === 'before' ? 'b' : ''}` : null;
}

/** The row and line an address inside a row's brackets names. */
export function lineAtAddress(
	model: ProofModel,
	address: string
): { row: Row; ref: LineRef } | null {
	const m = /^#?L(\d+)\.(\d+)(b?)$/.exec(address.trim());
	if (!m) return null;
	const line = Number(m[1]);
	const col = Number(m[2]);
	const side = m[3] ? 'before' : 'after';
	const f = indexOf(model.data);
	for (const row of allRows(model)) {
		for (const s of stopsOf(row)) {
			if (s.state.side !== side) continue;
			const r = f.tactics.get(s.state.step)?.range ?? f.terms.get(s.state.step)?.range;
			if (r && r[0] === line && r[1] === col) return { row, ref: { chain: s.chain, line: s.line } };
		}
	}
	return null;
}
