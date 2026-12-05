/**
 * A stopgap (design/side-by-side.md, "a long term does not belong in a sentence").
 *
 * Lean quoted in a sentence, when it is longer than QUOTE_MAX, is cut to its beginning and ends
 * in "…". The whole of it stands in the Lean beside the sentence, so nothing is lost, and a
 * sentence no longer repeats fifteen lines of a proof as prose. This file and its calls in
 * read.ts go when the sentences say what a long term is built from instead of quoting it.
 */
import type { Say } from './sentences.js';

/** Lean quoted in a sentence is cut when it is longer than this. */
export const QUOTE_MAX = 60;
/** What is kept of it, at most, before the "…". */
const KEEP = 44;

/** The beginning of a long quotation, cut at a space, with "…". A short one as it is. */
export function cutQuote(s: string): string {
	if (s.length <= QUOTE_MAX) return s;
	const head = s.slice(0, KEEP);
	const at = head.lastIndexOf(' ');
	return `${(at > 16 ? head.slice(0, at) : head).trimEnd()} …`;
}

/** A sentence with every long quotation of Lean cut. */
export function cutQuotes(say: Say): Say {
	return say.map((p) =>
		p.t === 'code' && p.s.length > QUOTE_MAX ? { t: 'code', s: cutQuote(p.s) } : p
	);
}
