/**
 * Where Lean's text quoted in a sentence may end a line, beyond its spaces.
 * The pieces returned are drawn with a `<wbr>` between each two; past those, a
 * piece too wide for its line breaks anywhere (`overflow-wrap: anywhere`).
 *
 * - A name alone (`Nat.Prime.two_le`) breaks after a `.` or a `_`.
 * - A term breaks after an opening bracket (not one it starts with), and before
 *   a `.` that follows a closing bracket (`(h1.trans h2)` / `.trans_le`); its
 *   spaces are breaks already.
 */
const OPEN = '([{⟨';
const CLOSE = ')]}⟩';

export function codeBreaks(s: string): string[] {
	const name = !/[\s()[\]{}⟨⟩]/u.test(s);
	const out: string[] = [];
	let cur = '';
	const cps = Array.from(s);
	cps.forEach((c, i) => {
		const prev = cps[i - 1] ?? '';
		// before a `.` that follows a closing bracket
		if (!name && c === '.' && CLOSE.includes(prev) && cur) {
			out.push(cur);
			cur = '';
		}
		cur += c;
		const next = cps[i + 1];
		if (next === undefined || /\s/u.test(next)) return;
		// (not after the brackets that open the term: a line never ends in a lone `(`)
		const lead = !name && /^[([{⟨]+$/u.test(cps.slice(0, i + 1).join(''));
		if (name ? c === '.' || c === '_' : OPEN.includes(c) && !lead) {
			out.push(cur);
			cur = '';
		}
	});
	if (cur) out.push(cur);
	return out;
}

/** A long number breaks between any two digits. */
export function digitBreaks(s: string): string[] {
	return /^\d{13,}$/u.test(s) ? Array.from(s) : [s];
}
