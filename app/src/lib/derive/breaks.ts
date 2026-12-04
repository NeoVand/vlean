/**
 * How a formula breaks (design/polish.md, "How a formula breaks"): the pieces
 * of Lean's term tree, grouped into units that move to the next line whole.
 *
 * - Every sub-term is a unit: it breaks inside only when it is wider than
 *   its line, so the shallowest break comes first.
 * - Text between two sub-terms goes with the one after it when it is a sign
 *   that joins them (`= …`, `+ …`, `∧ …`): the sign leads the new line. It
 *   stays with the one before when it closes something (`)`, `,`, `=>`).
 * - A binder keeps its head: `∑ i ∈ range n,` is one unit, its body apart.
 * - A name is one piece: it may break after a dot or an underscore only when
 *   it is wider than its whole line (the renderer puts the break inside the
 *   name's own unit).
 *
 * Where a formula carries no ranges, `bracketTerms` gives the fallback: the
 * ranges its brackets enclose, so that a bracketed part still moves whole.
 */
import type { PNode, PRoot, PText } from './pieces';
import type { Term } from './schema';
import type { Formula } from './types';

export type BItem =
	| { k: 'text'; t: PText }
	| { k: 'node'; n: PNode; kids: BItem[] }
	/**
	 * `head`: a name and its colon (`h :`), which what follows hangs from (rule 9).
	 */
	| { k: 'unit'; items: BItem[]; head?: boolean }
	/** A sign and what it leads, up to its first word: no break between them. */
	| { k: 'glue'; items: BItem[] };

/** Signs that join two sides: at a break they lead the next line. */
const JOINING = new Set([
	'=',
	'≠',
	'≤',
	'<',
	'≥',
	'>',
	'+',
	'-',
	'*',
	'/',
	'%',
	'^',
	'•',
	'∘',
	'∧',
	'∨',
	'→',
	'↔',
	'∣',
	'∈',
	'∉',
	'⊆',
	'⊂',
	'⊇',
	'⊃',
	'∪',
	'∩',
	'\\',
	'×',
	'≡',
	'⊔',
	'⊓',
	'∆',
	'⁻¹',
	'≃',
	'≅',
	'↪',
	'⟶',
	'++',
	'::',
	'∣ₘ',
	'≈',
	'⊢',
	'|'
]);

/** Text that closes what comes before it: it stays at the end of its line. */
const CLOSING = /^(?:[)\]}⟩⌋⌉,;:!]+|=>|↦|:=)$/u;

/** Words that introduce what follows them. */
const KEYWORDS = new Set([
	'fun',
	'λ',
	'if',
	'then',
	'else',
	'let',
	'have',
	'show',
	'match',
	'with'
]);

/** Text that leads what comes after it: a sign or bracket (no letter, no digit), or a keyword. */
function leads(word: string): boolean {
	if (CLOSING.test(word)) return false;
	return KEYWORDS.has(word) || !/[\p{L}\p{N}]/u.test(word);
}

/** Symbols that open a binder: a node starting with one keeps its head (up to its comma) whole. */
const BINDERS = /^(?:[∑∏∀∃⋃⋂⨆⨅∫λΣΠ]|∃!|fun\b)/u;

type El = { k: 'node'; n: PNode } | { k: 'tok'; t: PText } | { k: 'space'; t: PText };

function piece(t: PText, from: number, to: number): PText {
	const text = t.text.slice(from, to);
	const s = t.s + Array.from(t.text.slice(0, from)).length;
	return { ...t, s, e: s + Array.from(text).length, text };
}

function elements(kids: (PNode | PText)[]): El[] {
	const out: El[] = [];
	for (const k of kids) {
		if (k.kind === 'node') {
			out.push({ k: 'node', n: k });
			continue;
		}
		const re = /\s+/gu;
		let at = 0;
		for (const m of k.text.matchAll(re)) {
			if (m.index > at) out.push({ k: 'tok', t: piece(k, at, m.index) });
			out.push({ k: 'space', t: piece(k, m.index, m.index + m[0].length) });
			at = m.index + m[0].length;
		}
		if (at < k.text.length) out.push({ k: 'tok', t: piece(k, at, k.text.length) });
	}
	return out;
}

const textOnly = (w: El[]) => w.every((e) => e.k === 'tok');
const wordText = (w: El[]) => w.map((e) => (e.k === 'tok' ? e.t.text : '')).join('');

/** The break structure of a list of pieces (a node's kids, or the root's). */
export function breakItems(kids: (PNode | PText)[]): BItem[] {
	const els = elements(kids);
	// words: runs with no space in them; the spaces between them are where lines may break
	const lead: El[] = [];
	const words: El[][] = [];
	const gaps: El[] = [];
	let cur: El[] = [];
	for (const e of els) {
		if (e.k === 'space') {
			if (cur.length) {
				words.push(cur);
				cur = [];
				gaps.push(e);
			} else if (words.length) gaps[gaps.length - 1] = merge(gaps[gaps.length - 1], e);
			else lead.push(e);
		} else cur.push(e);
	}
	if (cur.length) words.push(cur);
	const tail = gaps.length >= words.length ? gaps.splice(words.length - 1) : [];

	// groups of words, with the spaces inside them
	type Group = El[];
	let groups: Group[] = words.map((w) => [...w]);
	let between: (El | null)[] = gaps.slice(0, Math.max(0, groups.length - 1));
	// closing text stays with what is before it
	for (let i = 1; i < groups.length; i++) {
		if (textOnly(groups[i]) && CLOSING.test(wordText(groups[i]))) {
			groups[i - 1] = [...groups[i - 1], between[i - 1]!, ...groups[i]];
			groups.splice(i, 1);
			between.splice(i - 1, 1);
			i--;
		}
	}
	// a sign, a binder's symbol or a keyword goes with what comes after it
	for (let i = groups.length - 2; i >= 0; i--) {
		if (textOnly(groups[i]) && leads(wordText(groups[i]))) {
			groups[i + 1] = [...groups[i], between[i]!, ...groups[i + 1]];
			groups.splice(i, 1);
			between.splice(i, 1);
		}
	}
	// a power holds its base: `b ^ 2` never breaks before `^`
	for (let i = 1; i < groups.length; i++) {
		const g = groups[i][0];
		if (g.k === 'tok' && g.t.text === '^') {
			groups[i - 1] = [...groups[i - 1], between[i - 1]!, ...groups[i]];
			groups.splice(i, 1);
			between.splice(i - 1, 1);
			i--;
		}
	}
	// a binder keeps its head: everything up to its comma is one unit
	const first = groups[0]?.[0];
	if (first && first.k === 'tok' && BINDERS.test(first.t.text)) {
		const at = groups.findIndex((g) => {
			const last = g[g.length - 1];
			return last.k === 'tok' && last.t.text.endsWith(',');
		});
		if (at > 0 && at < groups.length - 1) {
			const head: El[] = [];
			for (let i = 0; i <= at; i++) {
				head.push(...groups[i]);
				if (i < at) head.push(between[i]!);
			}
			groups = [head, ...groups.slice(at + 1)];
			between = between.slice(at);
		}
	}

	// a binder later in the line keeps its head too: `= ∑ x ∈ s,` is one group
	for (let i = 1; i < groups.length; i++) {
		const toks = groups[i].filter((e) => e.k === 'tok');
		const sym = toks.find((e) => !JOINING.has(e.t.text));
		if (!sym || sym.k !== 'tok' || !BINDERS.test(sym.t.text)) continue;
		const ends = (g: El[]) => {
			const last = g[g.length - 1];
			return last.k === 'tok' && last.t.text.endsWith(',');
		};
		if (ends(groups[i])) continue;
		let at = -1;
		for (let j = i + 1; j < groups.length - 1; j++)
			if (ends(groups[j])) {
				at = j;
				break;
			}
		if (at < 0) continue;
		const head: El[] = [...groups[i]];
		for (let j = i + 1; j <= at; j++) head.push(between[j - 1]!, ...groups[j]);
		groups.splice(i, at - i + 1, head);
		between.splice(i, at - i);
	}

	const item = (e: El): BItem =>
		e.k === 'node'
			? { k: 'node', n: e.n, kids: breakItems(e.n.kids) }
			: { k: 'text', t: e.k === 'space' ? flat(e.t) : e.t };
	const out: BItem[] = lead.map(item);
	// one group alone is its parent's whole content: no unit of its own
	if (groups.length === 1) out.push(...glued(groups[0], item));
	else out.push(...nest(groups, between, item));
	out.push(...tail.map(item));
	return out;
}

/**
 * How loosely a sign binds (lower is looser). Where the pieces at one level
 * hold several signs, the parts between the loosest ones are units, so a line
 * breaks at `=` before it breaks at `+` (the shallowest break first), even in
 * a formula whose ranges do not reach so far down.
 */
function looseness(sign: string): number | null {
	if (sign === '↔') return 1;
	if (sign === '→') return 2;
	if (sign === '∨') return 3;
	if (sign === '∧') return 4;
	if (
		['=', '≠', '≤', '<', '≥', '>', '∈', '∉', '∣', '⊆', '⊂', '⊇', '⊃', '≡', '≈', '≃', '≅'].includes(
			sign
		)
	)
		return 5;
	if (['+', '-', '∪', '∆', '⊔', '++', '::'].includes(sign)) return 6;
	if (['*', '/', '%', '•', '∘', '∩', '⊓', '×', '\\'].includes(sign)) return 7;
	return null;
}

/**
 * A group's items, each leading sign glued to what follows it (rule 3: it
 * never ends a line). The space after the sign is drawn as a no-break space:
 * a plain space is a break opportunity even inside `white-space: nowrap`
 * when what follows may wrap. (Copying takes the formula's own text.)
 */
function glued(g: El[], itemOf: (e: El) => BItem): BItem[] {
	const item = (e: El): BItem =>
		e.k === 'space'
			? { k: 'text', t: { ...e.t, text: '\u00a0'.repeat(flat(e.t).text.length) } }
			: itemOf(e);
	const out: BItem[] = [];
	for (let j = 0; j < g.length; j++) {
		const e = g[j];
		// a power holds its base: no break before `^`
		if (e.k === 'space' && g[j + 1]?.k === 'tok' && (g[j + 1] as { t: PText }).t.text === '^') {
			out.push(item(e));
			continue;
		}
		// not before a long name: `∈ Finset.range` wider than a narrow line would stick out of it
		const next = g[j + 2];
		const first = next ? (next.k === 'node' ? next.n.text : next.t.text).split(/\s/u)[0] : '';
		if (
			e.k === 'tok' &&
			leads(e.t.text) &&
			g[j + 1]?.k === 'space' &&
			next &&
			Array.from(first).length < 12
		) {
			const items: BItem[] = [item(e), item(g[j + 1])];
			j += 2;
			// a chain of signs (`= -`, `∑ k`) stays together up to the first word
			while (
				g[j].k === 'tok' &&
				leads((g[j] as { t: PText }).t.text) &&
				g[j + 1]?.k === 'space' &&
				g[j + 2]
			) {
				items.push(item(g[j]), item(g[j + 1]));
				j += 2;
			}
			items.push(itemOf(g[j]));
			openInside(items);
			out.push({ k: 'glue', items });
		} else if (
			e.k !== 'space' &&
			g[j + 1] &&
			g[j + 1].k !== 'space' &&
			[e, g[j + 1]].some((x) => x.k === 'node')
		) {
			// a piece and the text written against it (`(f '' s)ᶜ`, `¬a`, `n !`): no break between
			// them, though a unit inside the piece gives one
			const items: BItem[] = [itemOf(e)];
			while (g[j + 1] && g[j + 1].k !== 'space') items.push(itemOf(g[++j]));
			closeInside(items);
			out.push({ k: 'glue', items });
		} else out.push(itemOf(e));
	}
	closeInside(out);
	return out;
}

/**
 * Closing text written against what is before it (`…)`) is drawn at the end
 * of that piece's innermost last unit, so it ends the last line of what it
 * closes and never stands alone on a line (rule 10). The text keeps its
 * order: it comes right after that unit in the formula's text.
 */
function closeInside(items: BItem[]) {
	for (let i = items.length - 1; i > 0; i--) {
		const it = items[i];
		if (it.k !== 'text' || !CLOSING.test(it.t.text)) continue;
		let k = i - 1;
		while (k > 0 && items[k].k === 'text' && CLOSING.test((items[k] as { t: PText }).t.text)) k--;
		const before = items[k];
		if (before.k === 'text') continue;
		let last =
			before.k === 'unit' ? before : lastUnit(before.k === 'node' ? before.kids : before.items);
		for (let inner = last && lastUnit(last.items); inner; inner = lastUnit(inner.items))
			last = inner;
		if (last) last.items.push(...items.splice(k + 1, i - k));
		i = k + 1;
	}
}

function nest(groups: El[][], between: (El | null)[], item: (e: El) => BItem): BItem[] {
	const unit = (g: El[]): BItem[] => {
		const items = glued(g, item);
		// one word cannot break (a name breaks inside its own piece): no unit
		const oneWord = g.every((e) => e.k !== 'space' && !(e.k === 'node' && /\s/u.test(e.n.text)));
		return oneWord ? items : [{ k: 'unit', items }];
	};
	// a name and its colon (`h :`) head what follows; the rest is cut by its signs
	const last = groups[0][groups[0].length - 1];
	if (groups.length >= 2 && last.k === 'tok' && last.t.text === ':') {
		const rest = nest(groups.slice(1), between.slice(1), item);
		return [
			{ k: 'unit', items: glued(groups[0], item), head: true },
			item(between[0]!),
			rest.length === 1 && rest[0].k === 'unit' ? rest[0] : { k: 'unit', items: rest }
		];
	}
	const signOf = (g: El[]) => (g[0].k === 'tok' ? looseness(g[0].t.text) : null);
	let loosest: number | null = null;
	for (let i = 1; i < groups.length; i++) {
		const l = signOf(groups[i]);
		if (l !== null && (loosest === null || l < loosest)) loosest = l;
	}
	// the parts between the loosest signs
	const cuts = [0];
	if (loosest !== null)
		for (let i = 1; i < groups.length; i++) if (signOf(groups[i]) === loosest) cuts.push(i);
	cuts.push(groups.length);
	const out: BItem[] = [];
	for (let c = 0; c + 1 < cuts.length; c++) {
		const [a, b] = [cuts[c], cuts[c + 1]];
		if (a) out.push(item(between[a - 1]!));
		if (b - a === 1) {
			out.push(...unit(groups[a]));
			continue;
		}
		if (cuts.length === 2) {
			// no sign to cut at: the groups in a row
			for (let i = a; i < b; i++) {
				if (i > a) out.push(item(between[i - 1]!));
				out.push(...unit(groups[i]));
			}
			continue;
		}
		out.push({ k: 'unit', items: nest(groups.slice(a, b), between.slice(a, b - 1), item) });
	}
	return out;
}

/**
 * A space as drawn: Lean's own line break (a newline and its indent) is one
 * space, for the breaking here decides the lines (rule 10: no empty line).
 */
function flat(t: PText): PText {
	return /\n/u.test(t.text) ? { ...t, text: ' ' } : t;
}

/**
 * A sign whose right side opens with a unit is drawn at the start of that
 * unit's innermost first unit: held to the first word it leads, it never
 * stands alone at a line's end (a break between a sign and a box is allowed
 * by some engines whatever the space between them).
 */
function openInside(items: BItem[]) {
	const last = items[items.length - 1];
	const outer = firstUnit([last]);
	if (!outer) return;
	let u = outer;
	for (let inner = firstUnit(u.items); inner; inner = firstUnit(inner.items)) u = inner;
	const lead = items.splice(0, items.length - 1);
	// into the list that holds the unit's first word, through the pieces that wrap it
	let list = u.items;
	while (list[0] && list[0].k === 'node') list = list[0].kids;
	list.unshift(...lead);
}

/** The unit a list opens with, through the pieces that wrap it (none when a word comes first). */
function firstUnit(items: BItem[]): (BItem & { k: 'unit' }) | null {
	const it = items[0];
	if (!it || it.k === 'text') return null;
	if (it.k === 'unit') return it;
	return firstUnit(it.k === 'node' ? it.kids : it.items);
}

/** The last unit at the end of a list of items, down through pieces and glue. */
function lastUnit(items: BItem[]): (BItem & { k: 'unit' }) | null {
	const it = items[items.length - 1];
	if (!it || it.k === 'text') return null;
	if (it.k === 'unit') return it;
	return lastUnit(it.k === 'node' ? it.kids : it.items);
}

function merge(a: El, b: El): El {
	if (a.k !== 'space' || b.k !== 'space') return a;
	return { k: 'space', t: { ...a.t, e: b.t.e, text: a.t.text + b.t.text } };
}

/** The break structure of a whole formula. */
export function breakTree(root: PRoot): BItem[] {
	return breakItems(root.kids);
}

/** Whether a sign joins two sides (for the audit and the tests). */
export function isJoining(token: string): boolean {
	return JOINING.has(token);
}

/**
 * Fallback ranges for a formula the data gives none: what each pair of
 * matching brackets encloses, brackets included. Read from the text, so only
 * used where Lean's own ranges are missing, and never drawn as a piece (kind
 * `bracket`: no handle, no card).
 */
export function bracketTerms(text: string): Term[] {
	const cps = Array.from(text);
	const open: Record<string, string> = { '(': ')', '[': ']', '{': '}', '⟨': '⟩' };
	const stack: { c: string; at: number }[] = [];
	const out: Term[] = [];
	cps.forEach((c, i) => {
		if (open[c]) stack.push({ c, at: i });
		else if (stack.length && open[stack[stack.length - 1].c] === c) {
			const o = stack.pop()!;
			out.push({ s: o.at, e: i + 1, k: 'bracket' });
		}
	});
	return out.sort((a, b) => a.s - b.s || b.e - a.e);
}

/**
 * A piece of a formula printed on its own (a leaf of the statement's shape,
 * a binder's type): the whole formula's ranges, carried to the piece's offset,
 * when the piece's text is found in the whole exactly once.
 */
export function pieceOf(whole: Formula | undefined, text: string): Formula {
	if (!whole?.terms?.length) return { text };
	const i = whole.text.indexOf(text);
	if (i < 0 || whole.text.indexOf(text, i + 1) >= 0) return { text };
	const s = Array.from(whole.text.slice(0, i)).length;
	const e = s + Array.from(text).length;
	const terms = whole.terms
		.filter((t) => t.s >= s && t.e <= e)
		.map((t) => ({ ...t, s: t.s - s, e: t.e - s }));
	return terms.length ? { text, terms } : { text };
}
