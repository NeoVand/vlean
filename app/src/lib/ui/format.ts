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

/** The namespace every named declaration of a file shares (polish 105), or null. */
export function sharedPrefix(names: string[]): string | null {
	const named = names.filter((n) => declLabel(n) === n);
	if (!named.length) return null;
	let p = splitName(named[0]).ns;
	for (const n of named) while (p && !n.startsWith(p)) p = splitName(p.slice(0, -1)).ns;
	return p ? p.slice(0, -1) : null;
}

/** A declaration's name as a file's rows show it: without the file's shared namespace. */
export function rowName(full: string, prefix: string | null): { ns: string; last: string } {
	return prefix && full.startsWith(`${prefix}.`)
		? splitName(full.slice(prefix.length + 1))
		: splitName(full);
}

/** The last segment of a dotted Lean name, and the namespace before it. */
export function splitName(name: string): { ns: string; last: string } {
	if (declLabel(name) !== name) return { ns: '', last: declLabel(name) };
	const i = name.lastIndexOf('.');
	return i < 0 ? { ns: '', last: name } : { ns: name.slice(0, i + 1), last: name.slice(i + 1) };
}

/**
 * A granted fact as written: `h : type`, or the type alone for a condition
 * Lean takes as an instance argument (`Fact (Nat.Prime p)`), whose name Lean made up.
 */
export function factText(l: { name: string; type: { text: string }; inst?: boolean }): string {
	return l.inst ? l.type.text : `${l.name} : ${l.type.text}`;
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

/**
 * A label kept to one line (defect 62): too long, its head and its end with an
 * ellipsis between, each cut at a space where one is near, so that a name is
 * not split. `max` counts code points.
 */
export function middleCut(text: string, max = 16): string {
	const cps = (t: string) => Array.from(t);
	const len = (t: string) => cps(t).length;
	if (len(text) <= max) return text;
	const room = max - 1;
	const words = text.split(' ');
	/** Words from the list's start while they fit the budget (at least one). */
	const take = (list: string[], budget: number) => {
		const out: string[] = [];
		for (const w of list) {
			if (out.length && len([...out, w].join(' ')) > budget) break;
			out.push(w);
		}
		return out;
	};
	/** A word longer than its room: cut after a dot where one fits (a name's parts), else where it must be. */
	const fit = (w: string, budget: number, fromEnd: boolean) => {
		if (len(w) <= budget) return w;
		const c = cps(w);
		if (!fromEnd) {
			const dot = c.slice(0, budget).lastIndexOf('.');
			return c.slice(0, dot > 1 ? dot + 1 : budget).join('');
		}
		const from = c.length - budget;
		const dot = c.indexOf('.', from - 1);
		return c.slice(dot >= 0 && dot < c.length - 1 ? dot + 1 : from).join('');
	};
	const headWords = take(words, Math.ceil(room * 0.6));
	const head =
		headWords.length > 1 ? headWords.join(' ') : fit(headWords[0], Math.ceil(room * 0.6), false);
	const budget = Math.max(4, room - len(head));
	const rest = words.slice(headWords.length);
	const endWords = take([...rest].reverse(), budget).reverse();
	const end = endWords.length > 1 ? endWords.join(' ') : fit(endWords[0] ?? '', budget, true);
	return `${head} … ${end}`;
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

/**
 * The same parts, each mark held with the end of the name it stands on (`fst✝` in
 * `(fst✝, snd✝)`): `name` is that end. A mark never leaves its name: the two are set
 * in one box that does not wrap (Firefox and WebKit end a line before an inline box
 * whatever stands before it).
 */
export function inaccHeld(text: string): { s: string; inacc: boolean; name?: string }[] {
	const out: { s: string; inacc: boolean; name?: string }[] = [];
	for (const q of inaccParts(text)) {
		const prev = out[out.length - 1];
		if (!q.inacc || !prev || prev.inacc) {
			out.push(q);
			continue;
		}
		const end = /[\p{L}\p{N}_'.!?₀-₉]+$/u.exec(prev.s)?.[0] ?? '';
		if (end.length === prev.s.length) out.pop();
		else prev.s = prev.s.slice(0, prev.s.length - end.length);
		out.push({ ...q, name: end });
	}
	return out;
}

/** How the mark is drawn: a real dagger, then the index. */
export function inaccShown(mark: string): string {
	return `†${mark.slice(1)}`;
}

/**
 * Long names (a dot or an underscore in them, 12 characters or more) as one
 * piece, with their break points: before each dot and after each underscore, as
 * the Lean column breaks a name (there after its dot: in a formula a projection
 * may start a line). A name breaks only when it is wider than its line, then as
 * often as it must (`PseudoMetricSpace` / `.toUniformSpace`, defect 92;
 * `Nat.prod_pow_` / `factorization_centralBinom`). A number of 13
 * digits or more is such a piece too, breaking between any two digits.
 */
export function nameRuns(s: string): { name: boolean; text: string; pieces: string[] }[] {
	const out: { name: boolean; text: string; pieces: string[] }[] = [];
	for (const part of s.split(/([^\s()[\]{},]{12,})/u)) {
		if (!part) continue;
		// a long number is one piece too, that breaks between any two digits
		if (/^\d{13,}$/u.test(part)) {
			out.push({ name: true, text: part, pieces: Array.from(part) });
			continue;
		}
		const name = part.length >= 12 && /[._]/u.test(part) && !/\s/u.test(part);
		out.push({
			name,
			text: part,
			pieces: name ? part.split(/(?=\.)|(?<=_)(?=[\p{L}\p{N}])/u) : [part]
		});
	}
	return out;
}
