/**
 * A small tokenizer for Lean's surface, for syntax colours. It knows only what
 * the text shows: keywords, comments (nested), docstrings, strings, characters,
 * numbers, names (dotted, `«…»`, with subscripts and primes) and symbols. What a
 * name is (the library's, the proof's own, a tactic) is laid on top from the
 * data (`colours.ts`).
 */

export type TokenKind =
	'keyword' | 'comment' | 'doc' | 'string' | 'number' | 'name' | 'symbol' | 'space';

export interface Token {
	kind: TokenKind;
	text: string;
	/** Offset in the text, in UTF-16 code units. */
	start: number;
}

/** Lean's own words: commands, declaration words and the words of terms. */
export const KEYWORDS = new Set([
	'theorem',
	'lemma',
	'def',
	'abbrev',
	'instance',
	'example',
	'structure',
	'class',
	'inductive',
	'where',
	'extends',
	'deriving',
	'with',
	'alias',
	'axiom',
	'opaque',
	'private',
	'protected',
	'noncomputable',
	'partial',
	'unsafe',
	'nonrec',
	'import',
	'public',
	'module',
	'open',
	'namespace',
	'section',
	'end',
	'variable',
	'universe',
	'set_option',
	'attribute',
	'local',
	'scoped',
	'in',
	'by',
	'fun',
	'λ',
	'let',
	'have',
	'show',
	'from',
	'suffices',
	'calc',
	'match',
	'if',
	'then',
	'else',
	'do',
	'return',
	'for',
	'at',
	'using',
	'Type',
	'Sort',
	'Prop',
	'mutual',
	'termination_by',
	'decreasing_by',
	'notation',
	'infix',
	'infixl',
	'infixr',
	'prefix',
	'postfix',
	'macro',
	'syntax',
	'elab'
]);

/** A letter that may begin a name (`λ`, `Π`, `Σ` are Lean's own signs). */
const isLetter = (c: string) => /[\p{L}_]/u.test(c) && !'λΠΣ'.includes(c);
/** Subscript j (U+2C7C) is outside the other subscripts' runs; written as a number so no face must carry it. */
const SUB_J = 0x2c7c;
const isNameRest = (c: string) =>
	isLetter(c) || /[\p{N}'!?₀-₉ₐ-ₜᵢ-ᵪ]/u.test(c) || c.codePointAt(0) === SUB_J;

/** Cut a text into tokens; joined, their texts give the text back. */
export function tokenize(src: string): Token[] {
	const out: Token[] = [];
	const chars = Array.from(src);
	// offsets in code units for each code point
	const at: number[] = [];
	let u = 0;
	for (const c of chars) {
		at.push(u);
		u += c.length;
	}
	at.push(u);
	let i = 0;
	const push = (kind: TokenKind, from: number, to: number) => {
		const text = chars.slice(from, to).join('');
		const last = out[out.length - 1];
		if (last && last.kind === kind && (kind === 'space' || kind === 'symbol')) last.text += text;
		else out.push({ kind, text, start: at[from] });
	};
	const n = chars.length;
	while (i < n) {
		const c = chars[i];
		const next = chars[i + 1];
		// comments: `--` to the line's end; `/- … -/` nested; `/--` and `/-!` are docs
		if (c === '-' && next === '-') {
			let j = i;
			while (j < n && chars[j] !== '\n') j++;
			push('comment', i, j);
			i = j;
			continue;
		}
		if (c === '/' && next === '-') {
			const doc = chars[i + 2] === '-' || chars[i + 2] === '!';
			let depth = 0;
			let j = i;
			while (j < n) {
				if (chars[j] === '/' && chars[j + 1] === '-') {
					depth++;
					j += 2;
				} else if (chars[j] === '-' && chars[j + 1] === '/') {
					depth--;
					j += 2;
					if (depth === 0) break;
				} else j++;
			}
			push(doc ? 'doc' : 'comment', i, j);
			i = j;
			continue;
		}
		if (/\s/u.test(c)) {
			let j = i;
			while (j < n && /\s/u.test(chars[j])) j++;
			push('space', i, j);
			i = j;
			continue;
		}
		if (c === '"') {
			let j = i + 1;
			while (j < n && chars[j] !== '"') j += chars[j] === '\\' ? 2 : 1;
			push('string', i, Math.min(n, j + 1));
			i = Math.min(n, j + 1);
			continue;
		}
		// a character: 'a' or '\n'; a prime after a name is part of the name
		if (c === "'" && (chars[i + 2] === "'" || (next === '\\' && chars[i + 3] === "'"))) {
			const j = next === '\\' ? i + 4 : i + 3;
			push('string', i, j);
			i = j;
			continue;
		}
		if (/[0-9]/u.test(c)) {
			let j = i;
			while (j < n && /[0-9a-fA-FxXbBoO_.]/u.test(chars[j])) {
				// `1.foo` is not a number: stop before a dot that a digit does not follow
				if (chars[j] === '.' && !/[0-9]/u.test(chars[j + 1] ?? '')) break;
				j++;
			}
			push('number', i, j);
			i = j;
			continue;
		}
		if (c === '«' || isLetter(c) || (c === '.' && next && (isLetter(next) || next === '«'))) {
			// a name: parts joined by dots, each plain or in «»
			let j = i;
			if (chars[j] === '.') j++;
			for (;;) {
				if (chars[j] === '«') {
					while (j < n && chars[j] !== '»') j++;
					j++;
				} else {
					while (j < n && isNameRest(chars[j])) j++;
				}
				if (chars[j] === '.' && chars[j + 1] && (isLetter(chars[j + 1]) || chars[j + 1] === '«'))
					j++;
				else break;
			}
			const text = chars.slice(i, j).join('');
			push(KEYWORDS.has(text) ? 'keyword' : 'name', i, j);
			i = j;
			continue;
		}
		push('symbol', i, i + 1);
		i++;
	}
	return out;
}

/** A token's text cut at its line breaks: one entry per line, with the token's kind. */
export function byLines(tokens: Token[]): Token[][] {
	const lines: Token[][] = [[]];
	for (const t of tokens) {
		const parts = t.text.split('\n');
		let start = t.start;
		parts.forEach((p, k) => {
			if (k) lines.push([]);
			if (p) lines[lines.length - 1].push({ kind: t.kind, text: p, start });
			start += p.length + 1;
		});
	}
	return lines;
}
