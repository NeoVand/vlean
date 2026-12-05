/**
 * The pieces of every formula the reading prints, so that one typesetter sets
 * them all. A sentence says a part of a statement ("x * (2 * x) ^ √(2 * x) ≤
 * 4 ^ x"); that part is a sub-term of a text the extractor tagged (a goal, a
 * hypothesis, a declaration's statement), and its pieces are the tagged
 * pieces inside it. Offsets count code points, as the extractor's do.
 */
import { termIndex, type LeanFile, type Term } from '#lib/derive/index.js';

/** A binder in a statement: `∀`, `∃`, `fun`. */
const BINDER = /[∀∃λ]|\bfun\b/u;

/** Each tagged text and each of its sub-terms (with and without its brackets) to its pieces. */
export function subtermIndex(data: LeanFile): Map<string, Term[]> {
	const out = new Map<string, Term[]>(termIndex(data));
	const add = (text: string, terms: Term[]) => {
		if (text && terms.length && !out.has(text)) out.set(text, terms);
	};
	const within = (terms: Term[], s: number, e: number) =>
		terms
			.filter((t) => t.s >= s && t.e <= e)
			.map((t) => ({ ...t, s: Math.max(t.s, s) - s, e: Math.min(t.e, e) - s }));
	const sources: [string, Term[], boolean?][] = [...termIndex(data)];
	for (const d of data.declarations) if (d.typeTerms?.length) sources.push([d.type, d.typeTerms]);
	// Lean's pieces of the library's statements, of the statements a term's parts prove, and of
	// what a blank stands for (data round 11)
	for (const c of Object.values(data.constants ?? {}))
		if (c.typeTerms?.length) sources.push([c.type, c.typeTerms, true]);
	for (const p of data.props ?? [])
		if (typeof p.text === 'string' && p.terms?.length) sources.push([p.text, p.terms, true]);
	for (const x of data.placeholders ?? [])
		if (x.typeTerms?.length) sources.push([x.type, x.typeTerms, true]);
	for (const [text, terms, library] of sources) {
		// (a statement with a binder from these is drawn from its text, as before: the typesetter
		// breaks a `∀ i ∈ s,` set from pieces where the line does not need it)
		const take = (x: string) => !library || !BINDER.test(x);
		if (take(text)) add(text, terms);
		const cps = Array.from(text);
		for (const t of terms) {
			if (t.e - t.s < 2) continue;
			const sub = cps.slice(t.s, t.e).join('');
			if (!take(sub)) continue;
			add(sub, within(terms, t.s, t.e));
			// a part said without its brackets: the pieces that spanned the brackets now span the rest
			if (sub.startsWith('(') && sub.endsWith(')'))
				add(
					cps.slice(t.s + 1, t.e - 1).join(''),
					terms
						.filter((x) => x.s >= t.s && x.e <= t.e && x.e - x.s > 0)
						.map((x) => ({
							...x,
							s: Math.max(x.s, t.s + 1) - t.s - 1,
							e: Math.min(x.e, t.e - 1) - t.s - 1
						}))
						.filter((x) => x.e > x.s)
				);
		}
	}
	return out;
}
