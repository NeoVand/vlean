import type { Formula, Range } from '#lib/derive/index.js';

export interface Run {
	text: string;
	tint: boolean;
}

/** Split Lean's printed text into runs, tinting the spans Lean's diff marked (codepoint offsets). */
export function runs(f: Formula): Run[] {
	const cps = Array.from(f.text);
	if (!f.spans?.length) return [{ text: f.text, tint: false }];
	const marks = new Uint8Array(cps.length);
	for (const s of f.spans)
		for (let i = Math.max(0, s.s); i < Math.min(cps.length, s.e); i++) marks[i] = 1;
	const out: Run[] = [];
	let from = 0;
	for (let i = 1; i <= cps.length; i++) {
		if (i === cps.length || marks[i] !== marks[from]) {
			out.push({ text: cps.slice(from, i).join(''), tint: marks[from] === 1 });
			from = i;
		}
	}
	return out;
}

/** Highlight bounds of a range inside one source line (codepoint columns → UTF-16 indices). */
export function lineCut(line: string, lineNo: number, r: Range): [number, number] | null {
	if (lineNo < r[0] || lineNo > r[3]) return null;
	const cps = Array.from(line);
	const from = lineNo === r[0] ? r[1] : 0;
	const to = lineNo === r[3] ? r[4] : cps.length;
	const a = cps.slice(0, from).join('').length;
	const b = cps.slice(0, Math.max(from, to)).join('').length;
	return [a, b];
}

/** One formatter for every count (`toLocaleString` builds one per call, which a page of rows feels). */
const COUNT = new Intl.NumberFormat('en');
export function plural(n: number, one: string, many = one + 's'): string {
	return `${COUNT.format(n)} ${n === 1 ? one : many}`;
}

/** An `example` has no name: the extractor calls it `example@LINE`; shown as "example, line LINE". */
export function declLabel(name: string): string {
	const m = /^example@(\d+)$/.exec(name);
	return m ? `example, line ${m[1]}` : name;
}

/** The last segment of a dotted Lean name, and the namespace before it. */
export function splitName(name: string): { ns: string; last: string } {
	if (declLabel(name) !== name) return { ns: '', last: declLabel(name) };
	const i = name.lastIndexOf('.');
	return i < 0 ? { ns: '', last: name } : { ns: name.slice(0, i + 1), last: name.slice(i + 1) };
}

/** `x y : α, f : α → β` — consecutive locals of the same type grouped, in Lean's binder notation. */
export function binderText(locals: { name: string; type: { text: string } }[]): string {
	const out: string[] = [];
	let i = 0;
	while (i < locals.length) {
		let j = i;
		while (j + 1 < locals.length && locals[j + 1].type.text === locals[i].type.text) j++;
		out.push(
			`${locals
				.slice(i, j + 1)
				.map((l) => l.name)
				.join(' ')} : ${locals[i].type.text}`
		);
		i = j + 1;
	}
	return out.join(', ');
}

/**
 * Pieces of a text with a break opportunity after each `.` and `_` that sits
 * inside a name, so that long Lean names wrap only there (a heading's name,
 * Lean quoted in prose; in a formula, `nameRuns` in Formula.svelte).
 */
export function breakable(text: string): string[] {
	return text.split(/(?<=[\p{L}\p{N}'][._])(?=\p{L})/u);
}

/** Where a row sits horizontally: full steps for the first six levels, smaller ones after. */
export function indentOf(depth: number): string {
	const full = Math.min(depth, 6);
	const deep = Math.max(depth - 6, 0);
	return `calc(${full} * var(--indent) + ${deep} * var(--indent-deep))`;
}

/** An inaccessible-name mark as Lean prints it: `✝` and its index in superscript digits. */
const INACC = /✝[⁰¹²³⁴⁵⁶⁷⁸⁹]*/gu;

/** Split text at inaccessible-name marks (`n✝¹` → `n`, `✝¹`). */
export function inaccParts(text: string): { s: string; inacc: boolean }[] {
	const out: { s: string; inacc: boolean }[] = [];
	let last = 0;
	for (const m of text.matchAll(INACC)) {
		if (m.index > last) out.push({ s: text.slice(last, m.index), inacc: false });
		out.push({ s: m[0], inacc: true });
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push({ s: text.slice(last), inacc: false });
	return out;
}

/** How the mark is drawn: a real dagger, then the index. */
export function inaccShown(mark: string): string {
	return `†${mark.slice(1)}`;
}
