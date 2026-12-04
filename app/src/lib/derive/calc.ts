/**
 * `calc`: a block of rows drawn in the chain's alignment (`design/chain.md`,
 * "calc"). The block's row says what it proves; each link is a row of its own,
 * the justification the author wrote for it, carrying the link's relation
 * split at its sign. The sign is the text Lean printed between the relation's
 * two sides (`lhs`, `rhs` in the record), never mapped from its head.
 */
import { relationOf, sliceFormula, type Cut } from './chain';
import type { FileIndex } from './file';
import { WORDS } from './phrasebook';
import type { Calc, CalcStep, Range, Relation, TacticStep } from './schema';
import type { CalcLink, Formula, Row, Seg } from './types';

/** A relation as a formula: its text and typed pieces (its spans are positions, not diff marks). */
export function relationFormula(r: Relation): Formula {
	return { text: r.text, terms: r.terms };
}

/** The cut [s, e) without the white space at either end. */
function trimCut(text: string, [s, e]: Cut): Cut {
	const cps = Array.from(text);
	while (s < e && /\s/u.test(cps[s])) s++;
	while (e > s && /\s/u.test(cps[e - 1])) e--;
	return [s, e];
}

/** A link: the relation, its two sides and the sign between them, when the record gives the sides. */
export function linkOf(r: Relation, k: number, of: number): CalcLink {
	const relation = relationFormula(r);
	const n = Array.from(r.text).length;
	let sides: { lhs: Cut; rhs: Cut } | null =
		r.lhs && r.rhs ? { lhs: [r.lhs[0], r.lhs[1]], rhs: [r.rhs[0], r.rhs[1]] } : null;
	// The two sides of an infix relation cover the text from its start to its end. A
	// record that does not (a side printed with binder notation, `∑ p ∈ s, f p`, is
	// recorded from its bound variable) is set aside for the root's two pieces.
	if (!sides || sides.lhs[0] !== 0 || sides.rhs[1] !== n || sides.lhs[1] > sides.rhs[0]) {
		const rel = relationOf(r.text, r.terms);
		sides = rel ? { lhs: rel.lhs, rhs: rel.rhs } : null;
	}
	if (!sides) return { k, of, relation, lhs: null, sign: null, rhs: relation };
	const sign = trimCut(r.text, [sides.lhs[1], sides.rhs[0]]);
	if (sign[0] === sign[1]) return { k, of, relation, lhs: null, sign: null, rhs: relation };
	return {
		k,
		of,
		relation,
		lhs: sliceFormula(relation, sides.lhs),
		sign: sliceFormula(relation, sign),
		rhs: sliceFormula(relation, sides.rhs)
	};
}

/** The steps of a block that are links: they have a relation and a justification. */
export function linkSteps(calc: Calc): CalcStep[] {
	return calc.steps.filter((s) => s.relation && s.proof);
}

/** The block row's phrase: "Chain", what it proves, what Lean accepted it as, the number of links. */
export function calcPhrase(proves: Formula, expected: Formula | undefined, links: number): Seg[] {
	const out: Seg[] = [
		{ k: 'word', s: WORDS.chainOf },
		{ k: 'expr', f: proves }
	];
	if (expected) out.push({ k: 'word', s: WORDS.acceptedAs }, { k: 'expr', f: expected });
	out.push({ k: 'word', s: WORDS.links(links) });
	return out;
}

/** Whether a tactic step sits inside the node `id` (through `parentId`). */
export function under(f: FileIndex, s: TacticStep, id: number): boolean {
	let p: number | null = s.parentId;
	while (p !== null) {
		if (p === id) return true;
		p = f.tactics.get(p)?.parentId ?? f.terms.get(p)?.parentId ?? null;
	}
	return false;
}

function span(a: Range, b: Range): Range {
	return [a[0], a[1], a[2], b[3], b[4], b[5]];
}

/**
 * The row of one link: the justification's row when it is one row, else a
 * block of its rows. Either way it carries the link and covers the whole step
 * as written (`_ = c := proof`), which is what its Lean button shows.
 */
export function linkRow(
	f: FileIndex,
	block: string,
	i: number,
	step: CalcStep,
	link: CalcLink,
	rows: Row[],
	state: { goal?: string; goalMvar?: string; stateTerm?: number }
): Row | null {
	if (!rows.length) return null;
	const range = step.proofRange ? span(step.range, step.proofRange) : step.range;
	let row: Row;
	if (rows.length === 1) {
		row = rows[0];
	} else {
		row = {
			id: `k${block}-${i}`,
			origin: 'branch',
			role: 'header',
			kind: 'link',
			tag: step.proofKind === 'by' ? 'by' : 'term',
			range,
			lean: '',
			move: null,
			phrase: [],
			lines: [],
			cases: [],
			after: [],
			closes: false,
			facts: [],
			using: [],
			hints: [],
			flags: [],
			label: link.relation,
			...state,
			children: rows,
			parentId: null,
			depth: 0,
			weight: 0
		};
	}
	row.range = range;
	row.lean = f.blockText(range).replace(/\s+$/u, '');
	row.link = link;
	row.target = link.relation;
	return row;
}
