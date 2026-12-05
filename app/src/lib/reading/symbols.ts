/**
 * Notes on Lean's symbols (`∀`, `∣`, `n !`, `↑` …), from the table in
 * `lean-symbols.json`, which says for each entry how it is found: in a printed
 * formula by the piece that holds it (`heads`), in a line of source by an
 * expression (`source`). A symbol with several meanings is told apart only where
 * the data says which; where it cannot, the entry that is true for every meaning
 * (`fallback`) is used, or nothing. Nothing is guessed.
 */
import TABLE from './lean-symbols.json';
import type { Formula } from '#lib/derive/types.js';

interface Pick {
	head?: string | null;
	type?: string;
	typeNot?: string[];
	typeStartsWith?: string[];
	otherHead?: boolean;
	at?: string;
}

interface Raw {
	note: string;
	pattern: string;
	token: string;
	printed: string | null;
	source: string | null;
	heads: Pick[];
	fallback?: boolean;
	sourceOnly?: boolean;
	alsoWord?: string;
	sourceIf?: string;
	sourceUnless?: string;
}

export interface SymbolEntry extends Raw {
	key: string;
	printedRe: RegExp | null;
	sourceRe: RegExp | null;
}

/** Names Lean made up end in `✝`: the page does not print it, so it has no note. */
const NOT_NOTED = new Set(['✝']);

export const SYMBOLS: SymbolEntry[] = Object.entries(TABLE as Record<string, Raw>)
	.filter(([key]) => !NOT_NOTED.has(key))
	.map(([key, v]) => ({
		...v,
		key,
		printedRe: v.printed ? new RegExp(v.printed, 'gu') : null,
		sourceRe: v.source ? new RegExp(v.source, 'gu') : null
	}));

export const SYMBOL_BY_KEY = new Map(SYMBOLS.map((e) => [e.key, e]));

/** The entries that share a printed symbol (`→`, `/`, `↑`, `|` …), and the one true for all of them. */
const GROUPS = new Map<string, SymbolEntry[]>();
for (const e of SYMBOLS) {
	if (!e.printedRe) continue;
	const g = GROUPS.get(e.printed!) ?? [];
	g.push(e);
	GROUPS.set(e.printed!, g);
}

/** A symbol met where the data cannot say which of its meanings it has. */
export interface Unshown {
	token: string;
	where: 'printed' | 'source';
}

export interface Met {
	keys: string[];
	unshown: Unshown[];
}

type Piece = NonNullable<Formula['terms']>[number];

/** The smallest piece of kind `sub` that covers [s, e) (code points). */
function innermost(terms: Piece[], s: number, e: number): Piece | null {
	let best: Piece | null = null;
	for (const t of terms)
		if (t.k === 'sub' && t.s <= s && e <= t.e && (!best || t.e - t.s < best.e - best.s)) best = t;
	return best;
}

function picks(p: Piece, s: number, x: Pick, others: Set<string>): boolean {
	const head = p.head ?? null;
	if (x.otherHead) {
		if (!head || others.has(head)) return false;
	} else if ('head' in x && x.head !== head) return false;
	if (x.type !== undefined && p.type !== x.type) return false;
	if (x.typeNot && p.type !== undefined && x.typeNot.includes(p.type)) return false;
	if (x.typeNot && p.type === undefined) return false;
	if (x.typeStartsWith && !x.typeStartsWith.some((t) => (p.type ?? '').startsWith(t))) return false;
	if (x.at === 'start' && p.s !== s) return false;
	return true;
}

/** UTF-16 offset → code point offset, for a text. */
function cpIndex(text: string): (i: number) => number {
	const map: number[] = [];
	let cp = 0;
	for (let i = 0; i < text.length; i++) {
		map[i] = cp;
		const c = text.charCodeAt(i);
		if (c >= 0xd800 && c <= 0xdbff) {
			map[++i] = cp;
		}
		cp++;
	}
	map[text.length] = cp;
	return (i) => map[i];
}

/** The symbols a printed formula holds, each by the entry its piece selects. */
export function symbolsPrinted(f: Formula): Met {
	const found: { at: number; key: string }[] = [];
	const unshown: Unshown[] = [];
	const terms = f.terms?.length ? f.terms : null;
	const cp = cpIndex(f.text);
	for (const group of GROUPS.values()) {
		const re = group[0].printedRe!;
		const checked = group.filter((e) => e.heads.length);
		const plain = group.filter((e) => !e.heads.length && !e.fallback);
		const fallback = group.find((e) => e.fallback);
		re.lastIndex = 0;
		for (const m of f.text.matchAll(re)) {
			const s = cp(m.index),
				e = cp(m.index + m[0].length);
			const keys = { push: (key: string) => found.push({ at: m.index, key }) };
			if (!checked.length) {
				for (const x of plain) keys.push(x.key);
				continue;
			}
			// one entry whose head confirms the symbol (`!`, `#`): without pieces, as the source finds it
			if (checked.length === 1 && !fallback && !plain.length && /^[!#]$/u.test(checked[0].token)) {
				const x = checked[0];
				if (terms) {
					const p = innermost(terms, s, e);
					if (p && x.heads.some((h) => picks(p, s, h, new Set()))) keys.push(x.key);
				} else if (x.sourceRe) {
					x.sourceRe.lastIndex = 0;
					if ([...f.text.matchAll(x.sourceRe)].some((n) => n.index === m.index)) keys.push(x.key);
				}
				continue;
			}
			const p = terms ? innermost(terms, s, e) : null;
			if (!p) {
				if (fallback) keys.push(fallback.key);
				else unshown.push({ token: group[0].token, where: 'printed' });
				continue;
			}
			const pick = checked.find((x) => {
				const others = new Set(
					checked
						.filter((y) => y !== x)
						.flatMap((y) => y.heads.flatMap((h) => (h.head ? [h.head] : [])))
				);
				return x.heads.some((h) => picks(p, s, h, others));
			});
			if (pick) keys.push(pick.key);
			// the closing bar of `|x|`: the same piece, not a second symbol
			else if (checked.some((x) => x.heads.some((h) => h.at === 'start' && h.head === p.head)))
				continue;
			else if (fallback) keys.push(fallback.key);
			// a piece the table has no entry for (minus on the reals): it means what mathematics means
		}
	}
	return { keys: found.sort((a, b) => a.at - b.at).map((k) => k.key), unshown };
}

/** Symbols the source alone cannot tell apart, and no entry can be found for: counted, not noted. */
const SOURCE_UNSHOWN: [string, RegExp][] = [
	['/', /(?<![/\\])\/(?![/\\])/gu],
	['-', /(?<=\s)-(?=\s)/gu]
];

/**
 * The symbols a block of Lean holds, by the entries the source can tell. `code`: the block
 * with its comments and strings blanked; `fileSource`: the whole file, for `sourceIf`.
 */
export function symbolsInSource(code: string, fileSource: string): Met {
	const keys: { at: number; key: string }[] = [];
	for (const e of SYMBOLS) {
		if (!e.sourceRe) continue;
		if (e.sourceIf && !fileSource.includes(e.sourceIf)) continue;
		if (e.sourceUnless && fileSource.includes(e.sourceUnless)) continue;
		e.sourceRe.lastIndex = 0;
		const m = e.sourceRe.exec(code);
		if (m) keys.push({ at: m.index, key: e.key });
	}
	const unshown: Unshown[] = [];
	for (const [token, re] of SOURCE_UNSHOWN)
		for (let n = [...code.matchAll(re)].length; n > 0; n--)
			unshown.push({ token, where: 'source' });
	return { keys: keys.sort((a, b) => a.at - b.at).map((k) => k.key), unshown };
}
