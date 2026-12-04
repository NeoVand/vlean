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

export function parseMarkdown(text: string): Block[] {
	const lines = dedent(text.trim());
	const out: Block[] = [];
	let para: string[] = [];
	let list: { t: 'ul' | 'ol'; start: number; items: string[][] } | null = null;

	const flush = () => {
		if (para.length) out.push({ t: 'p', kids: inline(para.join('\n')) });
		para = [];
		if (list) {
			const items = list.items.map((it) => inline(it.join('\n')));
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
				out.push({ t: 'p', kids: inline(para.join('\n')) });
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

/** Inline syntax: code spans first (nothing inside them is read), then strong and emphasis. */
export function inline(text: string): Inline[] {
	const out: Inline[] = [];
	const re = /(`+)([\s\S]*?[^`])\1(?!`)/g;
	let last = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		if (m.index > last) out.push(...links(text.slice(last, m.index)));
		out.push({ t: 'code', s: m[2].replace(/^ (.*) $/s, '$1') });
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push(...links(text.slice(last)));
	return out;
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
