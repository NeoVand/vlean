/**
 * A small Markdown reader for the authors' own words: docstrings, module docs
 * and comments. It knows headings, paragraphs, lists, emphasis, code and the
 * thematic break, links (`[text](url)` and bare `http(s)://` addresses), and
 * nothing else: any other syntax (HTML, `$…$`) is kept as the literal text the
 * author wrote. The result is a tree that the
 * page renders as text nodes; no HTML is ever produced from it.
 */

export type Inline =
	| { t: 'text'; s: string }
	| { t: 'code'; s: string }
	| { t: 'em' | 'strong'; kids: Inline[] }
	/** `[text][key]`: a citation; the text alone is shown, the key kept for its title. */
	| { t: 'cite'; key: string; kids: Inline[] }
	/** `[text](url)` with an http or https address, or a bare address (its text is the address). */
	| { t: 'link'; href: string; kids: Inline[] };

export type Block =
	| { t: 'h'; level: number; kids: Inline[] }
	| { t: 'p'; kids: Inline[] }
	| { t: 'ul'; items: Inline[][] }
	| { t: 'ol'; start: number; items: Inline[][] }
	| { t: 'pre'; s: string }
	| { t: 'hr' };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^(\s*)[-*+]\s+(.*)$/;
const NUMBER = /^(\s*)(\d{1,9})[.)]\s+(.*)$/;
const FENCE = /^\s*(```+|~~~+)/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;

/** Remove the indentation every non-blank line after the first shares (docstrings are indented with their code). */
function dedent(text: string): string[] {
	const lines = text.replace(/\r\n?/g, '\n').split('\n');
	const rest = lines.slice(1).filter((l) => l.trim());
	const cut = rest.length ? Math.min(...rest.map((l) => /^\s*/.exec(l)![0].length)) : 0;
	return [
		lines[0].trimStart(),
		...lines.slice(1).map((l) => l.slice(Math.min(cut, /^\s*/.exec(l)![0].length)))
	];
}

/**
 * A paragraph's lines as one text: inside a paragraph the author's line end is
 * a space (their editor's wrapping, not a break); a line the author began with
 * an indent keeps its own line, and so the line after it (defect 86). An indent
 * is counted from the paragraph's own: comments joined into one text may each
 * have kept a space of their own after `--`.
 */
const joined = (lines: string[]) => {
	const ind = (l: string) => /^\s*/.exec(l)![0].length;
	const rest = lines.slice(1);
	const base = rest.length ? Math.min(...rest.map(ind)) : 0;
	const own = [lines[0], ...rest.map((l) => l.slice(base))];
	return own.reduce(
		(a, l, i) => (i === 0 ? l : a + (/^\s/.test(l) || /^\s/.test(own[i - 1]) ? '\n' : ' ') + l),
		''
	);
};

export function parseMarkdown(text: string): Block[] {
	const lines = dedent(text.trim());
	const out: Block[] = [];
	let para: string[] = [];
	let list: { t: 'ul' | 'ol'; start: number; items: string[][] } | null = null;

	const flush = () => {
		if (para.length) out.push({ t: 'p', kids: inline(joined(para)) });
		para = [];
		if (list) {
			const items = list.items.map((it) => inline(it.join(' ')));
			out.push(list.t === 'ul' ? { t: 'ul', items } : { t: 'ol', start: list.start, items });
		}
		list = null;
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const fence = FENCE.exec(line);
		if (fence) {
			flush();
			const body: string[] = [];
			for (i++; i < lines.length && !lines[i].trim().startsWith(fence[1]); i++) body.push(lines[i]);
			out.push({ t: 'pre', s: body.join('\n') });
			continue;
		}
		if (!line.trim()) {
			// a blank line ends a paragraph; a list survives it only if an item follows
			if (para.length) {
				out.push({ t: 'p', kids: inline(joined(para)) });
				para = [];
			}
			const next = lines.slice(i + 1).find((l) => l.trim());
			if (list && !(next && (BULLET.test(next) || NUMBER.test(next) || /^\s{2,}/.test(next))))
				flush();
			continue;
		}
		if (RULE.test(line)) {
			flush();
			out.push({ t: 'hr' });
			continue;
		}
		const h = HEADING.exec(line);
		if (h) {
			flush();
			out.push({ t: 'h', level: h[1].length, kids: inline(h[2]) });
			continue;
		}
		const b = BULLET.exec(line);
		const n = b ? null : NUMBER.exec(line);
		if (b || n) {
			const kind = b ? 'ul' : 'ol';
			if (para.length) flush();
			if (!list || list.t !== kind) {
				flush();
				list = { t: kind, start: n ? Number(n[2]) : 1, items: [] };
			}
			list.items.push([b ? b[2] : n![3]]);
			continue;
		}
		if (list && (/^\s+/.test(line) || !para.length)) {
			// a continuation line of the last item
			if (/^\s+/.test(line)) {
				list.items[list.items.length - 1].push(line.trim());
				continue;
			}
			flush();
		}
		para.push(line.trimEnd());
	}
	flush();
	return out;
}

/**
 * A backslash before an ASCII punctuation mark is an escape (CommonMark): the
 * mark is the author's, the backslash is not drawn, and the mark opens no
 * syntax. Not inside a code span, and not inside mathematics (`$…$`, `$$…$$`),
 * where a backslash is the author's own (defect 76). Read left to right, as
 * CommonMark does: an escaped backtick opens no code span. Each escaped mark
 * stands for the time of reading as a private-use character (U+E100 + its
 * code), so no rule after this one sees it; `unescape` gives it back.
 */
const ESC = 0xe100;
const PUNCT = /[!-/:-@[-`{-~]/;
const ESCAPED = new RegExp(
	`[${String.fromCodePoint(ESC + 0x21)}-${String.fromCodePoint(ESC + 0x7e)}]`,
	'gu'
);
function escapes(text: string): string {
	let out = '';
	for (let i = 0; i < text.length;) {
		const c = text[i];
		if (c === '`') {
			const run = /^`+/.exec(text.slice(i))![0];
			const close = new RegExp(`(?<!\`)${run}(?!\`)`, 'g');
			close.lastIndex = i + run.length;
			const m = close.exec(text);
			if (m) {
				out += text.slice(i, m.index + run.length);
				i = m.index + run.length;
			} else {
				out += run;
				i += run.length;
			}
		} else if (c === '$') {
			const run = text.startsWith('$$', i) ? '$$' : '$';
			const end = text.indexOf(run, i + run.length);
			if (end > i + run.length) {
				out += text.slice(i, end + run.length);
				i = end + run.length;
			} else {
				out += run;
				i += run.length;
			}
		} else if (c === '\\' && PUNCT.test(text[i + 1] ?? '')) {
			out += String.fromCodePoint(ESC + text.charCodeAt(i + 1));
			i += 2;
		} else {
			out += c;
			i += 1;
		}
	}
	return out;
}
const unescape = (s: string) =>
	s.replace(ESCAPED, (c) => String.fromCharCode(c.codePointAt(0)! - ESC));
function restore(xs: Inline[]): Inline[] {
	return xs.map((x) =>
		x.t === 'text' || x.t === 'code'
			? { ...x, s: unescape(x.s) }
			: x.t === 'link'
				? { ...x, href: unescape(x.href), kids: restore(x.kids) }
				: x.t === 'cite'
					? { ...x, key: unescape(x.key), kids: restore(x.kids) }
					: { ...x, kids: restore(x.kids) }
	);
}

/** The marks a code span stands as while the rest of a line is read (private-use characters, never shown). */
const OPEN_MARK = String.fromCharCode(0xe100);
const CLOSE_MARK = String.fromCharCode(0xe101);

/**
 * Inline syntax: escapes, code spans (nothing inside them is read), then links,
 * strong and emphasis. A code span stands in the text as a mark while the rest is
 * read, so emphasis may hold code (`**`zero`**` is bold code).
 */
export function inline(written: string): Inline[] {
	const text = escapes(written);
	const codes: string[] = [];
	const marked = text.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, _run: string, body: string) => {
		codes.push(body.replace(/^ (.*) $/s, '$1'));
		return `${OPEN_MARK}${codes.length - 1}${CLOSE_MARK}`;
	});
	const back = (xs: Inline[]): Inline[] =>
		xs.flatMap((x): Inline[] => {
			if (x.t === 'text') {
				const parts = x.s.split(new RegExp(`${OPEN_MARK}(\\d+)${CLOSE_MARK}`, 'u'));
				return parts.flatMap((p, i): Inline[] =>
					i % 2 ? [{ t: 'code', s: codes[Number(p)] }] : p ? [{ t: 'text', s: p }] : []
				);
			}
			if (x.t === 'link') return [{ ...x, kids: back(x.kids) }];
			if (x.t === 'cite') return [{ ...x, kids: back(x.kids) }];
			if (x.t === 'em' || x.t === 'strong') return [{ ...x, kids: back(x.kids) }];
			return [x];
		});
	return restore(back(links(marked)));
}

/**
 * Reference-style citations and links. A link whose address is not http or
 * https keeps only its text (the address is never followed or shown as a link).
 */
function links(text: string): Inline[] {
	const out: Inline[] = [];
	const re = /\[([^[\]]+)\]\[([^[\]]*)\]|\[([^[\]]+)\]\(([^()\s]+)\)/g;
	let last = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		if (m.index > last) out.push(...bare(text.slice(last, m.index)));
		if (m[1] !== undefined) out.push({ t: 'cite', key: m[2] || m[1], kids: emphasis(m[1]) });
		else if (/^https?:\/\//i.test(m[4])) out.push({ t: 'link', href: m[4], kids: emphasis(m[3]) });
		else out.push(...emphasis(m[3]));
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push(...bare(text.slice(last)));
	return out;
}

/**
 * Bare `http(s)://` addresses become links whose text is the address, as
 * written. Read before emphasis, so an underscore in an address stays. A
 * closing punctuation mark after an address (`.`, `,`, `)` with no `(` in the
 * address) is the sentence's, not the address's.
 */
function bare(text: string): Inline[] {
	const out: Inline[] = [];
	const re = /\bhttps?:\/\/[^\s<>"'`]+/gi;
	let last = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		let url = m[0];
		for (;;) {
			const end = url[url.length - 1];
			if (/[.,;:!?*_]/.test(end)) url = url.slice(0, -1);
			else if (end === ')' && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0))
				url = url.slice(0, -1);
			else break;
		}
		if (url.length <= url.indexOf('//') + 2) continue;
		if (m.index > last) out.push(...emphasis(text.slice(last, m.index)));
		out.push({ t: 'link', href: url, kids: [{ t: 'text', s: url }] });
		last = m.index + url.length;
		re.lastIndex = last;
	}
	if (last < text.length) out.push(...emphasis(text.slice(last)));
	return out;
}

function emphasis(text: string): Inline[] {
	const out: Inline[] = [];
	// `**x**` / `__x__`, then `*x*` / `_x_`; underscores only at word edges (snake_case stays)
	const re =
		/\*\*(?=\S)([\s\S]*?\S)\*\*|(?<![\w])__(?=\S)([\s\S]*?\S)__(?![\w])|\*(?=[^\s*])([\s\S]*?[^\s*])\*|(?<![\w])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\w])/g;
	let last = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		if (m.index > last) out.push({ t: 'text', s: text.slice(last, m.index) });
		const strong = m[1] ?? m[2];
		out.push(
			strong !== undefined
				? { t: 'strong', kids: emphasis(strong) }
				: { t: 'em', kids: emphasis(m[3] ?? m[4]) }
		);
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push({ t: 'text', s: text.slice(last) });
	return out;
}

/** Every code span of a text: where a known constant's name may be. */
export function codeSpans(text: string): string[] {
	const out: string[] = [];
	const walk = (xs: Inline[]) => {
		for (const x of xs) {
			if (x.t === 'code') out.push(x.s);
			else if (x.t !== 'text') walk(x.kids);
		}
	};
	for (const b of parseMarkdown(text)) {
		if (b.t === 'h' || b.t === 'p') walk(b.kids);
		else if (b.t === 'ul' || b.t === 'ol') b.items.forEach(walk);
	}
	return out;
}

/**
 * The constant a code span names, as Lean would resolve it from inside the
 * given namespaces (innermost first, then the root), among the known names.
 * Only a span that is exactly one name counts.
 */
export function resolveName(
	code: string,
	known: (name: string) => boolean,
	namespaces: string[] = []
): string | null {
	const s = code.trim();
	if (!/^[^\s()[\]{}⟨⟩,:]+$/.test(s)) return null;
	for (const ns of [...namespaces, '']) {
		const full = ns ? `${ns}.${s}` : s;
		if (known(full)) return full;
	}
	return null;
}
