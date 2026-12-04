/**
 * A step is a difference (design/what-a-step-does.md, part 1): what changed in
 * a statement, and what it was. Read from Lean's own diff of the goals before
 * and after the step (`willChange` before, `wasChanged`/`wasInserted` after),
 * never computed by us.
 *
 * A changed part is paired with the text it replaced when Lean marks as many
 * parts before as after: the k-th after with the k-th before. Otherwise the
 * whole statement before is what pointing shows.
 */
import type { Span } from './schema';
import type { Was } from './types';

const cut = (text: string, s: Span) => Array.from(text).slice(s.s, s.e).join('');

/** Lean's diff marks what the step will change (before) and what it changed or put in (after). */
const isBefore = (s: Span) => s.tag === 'willChange' || s.tag === 'willDelete';
const isAfter = (s: Span) => s.tag === 'wasChanged' || s.tag === 'wasInserted';

/**
 * What a statement was before the step: its whole text, and the parts that
 * changed, each paired with an after part (`parts[k]` for the k-th marked
 * after part), or none when they cannot be paired one to one. Each side is a
 * statement as Lean's diff records it: its text and its marked parts.
 */
export function wasOf(
	before: { type: string; spans: Span[] },
	after: { type: string; spans: Span[] },
	how: Was['how'] = 'diff'
): Was | undefined {
	if (before.type === after.type) return undefined;
	const b = before.spans.filter(isBefore).sort((x, y) => x.s - y.s);
	const a = after.spans.filter(isAfter).sort((x, y) => x.s - y.s);
	const parts = b.length && b.length === a.length ? b.map((s) => cut(before.type, s)) : undefined;
	return { text: before.type, parts, how };
}

/** The after part a position of the text lies in (its index among the marked parts), if any. */
export function partAt(spans: Span[] | undefined, at: number): number {
	const a = (spans ?? []).filter(isAfter).sort((x, y) => x.s - y.s);
	return a.findIndex((s) => at >= s.s && at < s.e);
}
