/**
 * The pieces of a formula that did not bring its own: the same text printed
 * elsewhere in the file, or `name : type` / `name := value` whose type or value
 * was (the name then a variable piece known by its name). Formula.svelte draws
 * with these, and the change marks (shape/marks.ts) name pieces by their place
 * in this list, so both take them from here.
 */
import type { Term } from '#lib/derive/index.js';

export function termsOf(
	text: string,
	terms: (text: string) => Term[] | undefined
): Term[] | undefined {
	const whole = terms(text);
	if (whole) return whole;
	const m = /^([^\s:()]+) (:|:=) ([\s\S]+)$/u.exec(text);
	if (!m) return undefined;
	const rest = terms(m[3]);
	if (!rest) return undefined;
	const k = Array.from(m[1]).length + m[2].length + 2;
	return [
		{ s: 0, e: k - m[2].length - 2, k: 'fvar' },
		...rest.map((t) => ({ ...t, s: t.s + k, e: t.e + k }))
	];
}
