/**
 * A typeset layout (`derive/pieces.ts`) as MathML markup. Lean's text is split
 * into identifiers, numbers and operators; every character is Lean's, except
 * `·` for `*`. Pieces are `mrow`s carrying their index (`data-p`), the handles
 * the formula listens on; the one pointed at is marked by the formula, not
 * here.
 *
 * Spacing (polish.md, Typeset spacing), set on each operator rather than left
 * to the browser's operator table:
 * - a binary operator and a relation written between spaces, and the colon of
 *   a typing, have the same medium space on both sides;
 * - brackets hug what they hold;
 * - a quantifier (`∀`, `∃`, `∃!`) is followed by a thin space;
 * - `++` and `::` have no space around them;
 * - a name is one identifier, as Lean prints it (`m_1`).
 *
 * Built as a string: a page draws hundreds of formulas, and a component per
 * token made a move slow.
 */
import type { M } from '#lib/derive/index.js';
import { inaccShown } from './format';

export type Tok = { k: 'mi' | 'mn' | 'mo' | 'sp'; s: string; lspace?: string; rspace?: string };

const TOKEN =
	/(\s+)|(\d+(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_'.!?₀-₉ₐ-ₜᵢ-ᵪ]*)|([:=<>|&~!+\-*/%^.]{2,}|∃!|'+|.)/gsu;
const PAREN = /^[()[\]{}⟨⟩]$/u;
/**
 * Lean's arrows for a value moved to another type (a cast `↑`, a function's coercion
 * `⇑`, a set as a type `↥`): signs, never stretched. The operator dictionary makes a
 * vertical arrow stretchy, and beside a bracket that stretches it would grow with it.
 */
const COERCE = /^[↑⇑↥]$/u;
const OPEN = /^[([{⟨]$/u;

/** The medium space (MathML's mediummathspace), and the thin one. */
export const MEDIUM = '0.2222em';
export const THIN = '0.1667em';
const NONE = '0em';

/** Signs spaced as a relation or a binary operator when Lean prints them between spaces. */
const SPACED = new Set([
	'=',
	'≠',
	'≤',
	'<',
	'≥',
	'>',
	'∣',
	'∈',
	'∉',
	'⊆',
	'⊂',
	'⊇',
	'⊃',
	'≡',
	'≃',
	'≅',
	'∼',
	'≈',
	'↔',
	'→',
	'←',
	'∧',
	'∨',
	'⇒',
	'⟹',
	'⊢',
	':',
	':=',
	'+',
	'-',
	'−',
	'*',
	'·',
	'/',
	'%',
	'∘',
	'∪',
	'∩',
	'×',
	'•',
	'⊔',
	'⊓',
	'\\',
	'∆',
	'⊕',
	'⊗',
	'^',
	'∖',
	'≥',
	'≪',
	'≫',
	'⁻¹'
]);
const TIGHT = new Set(['++', '::']);

/**
 * Whether a run's edge carries its own space: it ends (or, `start`, begins) with
 * an operator drawn with a space of its own on that side (a bracket has none, a
 * quantifier none before it). Between two runs, a space Lean printed
 * is drawn only where neither run has one there.
 */
export function spacedEdge(text: string, start: boolean): boolean {
	const w = edgeSpace(text, start);
	return !!w && w !== NONE;
}
/**
 * Whether a run's edge decides the space there itself: an operator spaced on that
 * side, or one that takes no space (`::`, a bracket's inside). A space Lean printed
 * there is then not drawn.
 */
export function ownsEdge(text: string, start: boolean): boolean {
	return edgeSpace(text, start) !== undefined;
}
function edgeSpace(text: string, start: boolean): string | undefined {
	const t = start ? text.trimStart() : text.trimEnd();
	const toks = tokens(start ? `${t} ` : ` ${t}`);
	const edge = start ? toks[0] : toks[toks.length - 1];
	return edge?.k === 'mo' ? (start ? edge.lspace : edge.rspace) : undefined;
}
const QUANTIFIERS = new Set(['∀', '∃', '∃!']);

/** The tokens of a text, with the spacing of each operator decided (see the header). */
export function tokens(text: string): Tok[] {
	const raw: Tok[] = [];
	for (const m of text.matchAll(TOKEN)) {
		if (m[1]) raw.push({ k: 'sp', s: m[1] });
		else if (m[2]) raw.push({ k: 'mn', s: m[2] });
		else if (m[3]) raw.push({ k: 'mi', s: m[3] });
		else raw.push({ k: 'mo', s: m[4] });
	}
	// a text's edge counts as a space only when the text holds one (`+ ` cut from ` + `),
	// not for a sign Lean prints against its operand (`-x`)
	const edge = /\s/u.test(text);
	raw.forEach((t, i) => {
		if (t.k !== 'mo') return;
		const before = i === 0 ? edge : raw[i - 1].k === 'sp';
		const after = i === raw.length - 1 ? edge : raw[i + 1].k === 'sp';
		// a bracket hugs what it holds; outside, a space Lean printed is kept
		if (OPEN.test(t.s)) t.rspace = NONE;
		else if (PAREN.test(t.s)) t.lspace = NONE;
		else if (TIGHT.has(t.s)) t.lspace = t.rspace = NONE;
		else if (QUANTIFIERS.has(t.s)) t.rspace = THIN;
		else if (SPACED.has(t.s) && before && after) {
			t.lspace = t.rspace = MEDIUM;
			// a product Lean printed between spaces is drawn as `·`, as where Lean's pieces mark it:
			// one typesetter for every formula, whether or not it brought pieces
			if (t.s === '*') t.s = '·';
			// and a difference with the minus sign, not the hyphen
			else if (t.s === '-') t.s = '−';
		}
	});
	// a space Lean printed next to an operator with its own spacing is that spacing; any
	// other (between two operands, `log x`, or after a comma) is kept as a space
	return raw.filter(
		(t, i) => t.k !== 'sp' || (raw[i - 1]?.rspace === undefined && raw[i + 1]?.lspace === undefined)
	);
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s: string) => s.replace(/[&<>"]/gu, (c) => ESC[c]);

/**
 * An operator with its spacing drawn as spaces of their own: the operator's
 * `lspace` and `rspace` are zero, so no engine's operator table adds to them,
 * and a formula cut into runs for breaking keeps its spaces at the cuts.
 */
function op(t: Tok, attrs = ''): string {
	const sp = (w: string | undefined) => (w && w !== NONE ? `<mspace width="${w}"></mspace>` : '');
	return `${sp(t.lspace)}<mo lspace="0em" rspace="0em"${attrs}>${esc(t.s)}</mo>${sp(t.rspace)}`;
}

/**
 * Between two groups of a long numeral's digits: a thin space (the text of a group
 * that ends there carries it, when a numeral is cut into runs at its groups).
 */
export const GROUP = '\u2009';

/**
 * A numeral of more than four digits in groups of three from the right
 * (`1 234 567`), as mathematics sets it; a shorter one, or a decimal, whole.
 */
export function digitGroups(n: string): string[] {
	if (!/^\d{5,}$/u.test(n)) return [n];
	const out: string[] = [];
	for (let e = n.length; e > 0; e -= 3) out.unshift(n.slice(Math.max(0, e - 3), e));
	return out;
}

function textHtml(s: string, fence = false): string {
	let out = '';
	for (const t of tokens(s)) {
		if (t.k === 'sp') out += `<mspace width="${t.s === GROUP ? THIN : '0.28em'}"></mspace>`;
		else if (t.k === 'mi') out += `<mi>${esc(t.s)}</mi>`;
		else if (t.k === 'mn')
			out += digitGroups(t.s)
				.map((g) => `<mn>${esc(g)}</mn>`)
				.join(`<mspace width="${THIN}"></mspace>`);
		else if (PAREN.test(t.s)) out += op(t, ` stretchy="${fence ? 'true' : 'false'}"`);
		else if (COERCE.test(t.s)) out += op(t, ' stretchy="false"');
		else out += op(t);
	}
	return out;
}

/**
 * Whether a layout is taller than a bracket of the text: a fraction or a big operator
 * with its range under it, or what holds one. A power or a root is not: a bracket of
 * the text covers it as print does, `(x^y)`. (A stretched bracket is given the room of
 * its widest form, in every engine, MathML Core's preferred inline size: room it does
 * not fill, seen as a gap beside it. It is taken only where the growth is needed.)
 */
function tall(m: M): boolean {
	switch (m.t) {
		case 'frac':
		case 'under':
			return true;
		case 'sup':
			return m.base.some(tall) || m.exp.some(tall);
		case 'sqrt':
			return m.arg.some(tall);
		case 'node':
			return m.kids.some(tall);
		default:
			return false;
	}
}

/** Whether every letter of a layout is in a changed part (a tinted text), all of one kind (`how`). */
function allTinted(ms: M[]): boolean {
	let any = false;
	let kind: string | null = null;
	const same = (how: string | undefined) => {
		const k = how ?? '';
		if (kind === null) kind = k;
		return kind === k;
	};
	const walk = (list: M[]): boolean =>
		list.every((m) => {
			switch (m.t) {
				case 'text':
					if (!m.text.trim()) return true;
					any = true;
					return !!m.tint && same(m.how);
				case 'inacc':
					return true;
				// the sign of a product drawn as `·`: changed with what it joins (defect 67)
				case 'op':
					any ||= !!m.tint;
					return !!m.tint && same(m.how);
				case 'node':
					return walk(m.kids);
				case 'sup':
					return walk(m.base) && walk(m.exp);
				case 'frac':
					return walk(m.num) && walk(m.den);
				case 'sqrt':
					return walk(m.arg);
				case 'under':
					return walk(m.under) && walk(m.body);
			}
		});
	return walk(ms) && any;
}

/** The kind of change of a wholly changed layout (its first tinted text's): `data-how`, or nothing. */
function howAttr(ms: M[]): string {
	let how: string | undefined;
	const walk = (list: M[]): boolean =>
		list.some((m) => {
			if ((m.t === 'text' && m.text.trim()) || m.t === 'op') return ((how = m.how), true);
			if (m.t === 'node') return walk(m.kids);
			if (m.t === 'sup') return walk(m.base) || walk(m.exp);
			if (m.t === 'frac') return walk(m.num) || walk(m.den);
			if (m.t === 'sqrt') return walk(m.arg);
			if (m.t === 'under') return walk(m.under) || walk(m.body);
			return false;
		});
	walk(ms);
	return how ? ` data-how="${how}"` : '';
}

/** Whether a layout item is an operator drawn with medium spaces of its own. */
const spacedM = (m: M | undefined) => !!m && (m.t === 'op' || (m.t === 'text' && !!m.mark));

/**
 * The spaces Lean printed beside an operator drawn with spaces of its own (`*`
 * drawn as `·`, a mark) are that operator's spaces: a text beside one loses its
 * whitespace on that side, and a text of spaces alone beside one is dropped.
 */
function besideOps(ms: M[]): M[] {
	if (!ms.some(spacedM)) return ms;
	const out: M[] = [];
	ms.forEach((m, i) => {
		if (m.t !== 'text' || m.mark) return out.push(m);
		let text = m.text;
		if (spacedM(ms[i - 1])) text = text.trimStart();
		if (spacedM(ms[i + 1])) text = text.trimEnd();
		if (text) out.push(text === m.text ? m : { ...m, text });
	});
	return out;
}

/** The text of a layout, for the operators at its edges. */
export function msText(ms: M[]): string {
	return ms
		.map((m) => {
			switch (m.t) {
				case 'text':
				case 'op':
				case 'inacc':
					return m.text;
				case 'node':
					return msText(m.kids);
				case 'sup':
					return msText(m.base) + '^' + msText(m.exp);
				case 'frac':
					return msText(m.num) + '/' + msText(m.den);
				case 'sqrt':
					return '√' + msText(m.arg);
				case 'under':
					return m.sign + msText(m.under) + ' ' + msText(m.body);
			}
		})
		.join('');
}

/**
 * A layout as MathML. `tinted`: an enclosing row is already the changed part's
 * one region (defect 67): a part Lean marked changed is one highlight, not one
 * per letter run. `beside`: a big operator's range beside it, as Lean prints it.
 */
export function mathHtml(ms: M[], tinted = false, beside = false): string {
	ms = besideOps(ms);
	let out = '';
	let run: M[] = [];
	// consecutive siblings that are wholly changed are drawn as one region
	const flushRun = () => {
		if (!run.length) return;
		out +=
			run.length === 1 && run[0].t === 'node'
				? one(run[0], false)
				: `<mrow class="tint"${howAttr(run)}>${run.map((m) => one(m, true)).join('')}</mrow>`;
		run = [];
	};
	for (const m of ms) {
		if (!tinted && m.t !== 'inacc' && !(m.t === 'text' && !m.text.trim()) && allTinted([m])) {
			// (a run is of one kind of change)
			if (run.length && !allTinted([...run, m])) flushRun();
			run.push(m);
			continue;
		}
		if (!tinted && (run.length || (m.t === 'text' && m.tint)) && m.t === 'text' && !m.text.trim()) {
			run.push(m);
			continue;
		}
		flushRun();
		out += one(m, tinted);
	}
	flushRun();
	return out;

	function one(m: M, t: boolean): string {
		switch (m.t) {
			case 'text':
				if (m.mark)
					return op(
						// the minus sign, not the hyphen, as for every difference
						{
							k: 'mo',
							s: m.text.trim() === '-' ? '−' : m.text.trim(),
							lspace: MEDIUM,
							rspace: MEDIUM
						},
						` class="mk" data-mark="${m.mark}"`
					);
				if (m.tint && !t) return `<mrow class="tint"${howAttr([m])}>${textHtml(m.text)}</mrow>`;
				return textHtml(m.text, m.fence);
			case 'inacc':
				return `<msup class="inacc-sup"><mrow></mrow><mtext class="inacc" data-inacc>${esc(inaccShown(m.text))}</mtext></msup>`;
			case 'op': {
				const sign = op(
					{ k: 'mo', s: m.text, lspace: MEDIUM, rspace: MEDIUM },
					` data-lean="${esc(m.lean)}"`
				);
				return m.tint && !t ? `<mrow class="tint"${howAttr([m])}>${sign}</mrow>` : sign;
			}
			case 'node': {
				const whole = !t && allTinted(m.kids);
				// a piece's brackets grow with what they hold only when it is taller than they
				// are (a fraction, a big operator with its range, `tall`): around `-1` or `x ^ y`
				// a stretched bracket is a larger glyph, wider, and stands apart from what it holds
				const grow = m.kids.some(tall);
				const kids = grow
					? m.kids
					: m.kids.map((k) => (k.t === 'text' && k.fence ? { ...k, fence: false } : k));
				const inner = mathHtml(kids, t || whole, beside);
				return `<mrow data-p="${m.p.index}" class="pc${whole ? ' tint' : ''}"${whole ? howAttr(m.kids) : ''}>${inner}</mrow>`;
			}
			case 'sup':
				return `<msup><mrow>${mathHtml(m.base, t, beside)}</mrow><mrow>${mathHtml(m.exp, t, beside)}</mrow></msup>`;
			case 'frac':
				// in an mpadded, which every engine lays out as what it holds: Gecko sets a row by
				// TeX's rules, and a fraction (or a row that is only a fraction) is TeX's Inner, so
				// after a space or a letter it adds a thin space of its own that no other engine draws
				// (a relation with a fraction on its right: 3.8 px before it, 6.6 px after)
				return `<mpadded><mfrac><mrow>${mathHtml(m.num, t, beside)}</mrow><mrow>${mathHtml(m.den, t, beside)}</mrow></mfrac></mpadded>`;
			case 'sqrt':
				// in an mpadded the formula makes as wide as the root's sign and what it holds
				// (Formula's hug): the engine gives the sign the room of its widest form. The
				// root's own box still reaches past it, by that room, which is empty: clipped on
				// the line's axis, so that it is not counted as the formula's width either (a box
				// whose formula ends in a root measured 3 px wider than itself in Firefox)
				return `<mpadded class="rt" style="overflow-x: clip"><msqrt>${mathHtml(m.arg, t, beside)}</msqrt></mpadded>`;
			case 'under':
				// beside the sign, as Lean prints it (`∏ p ∈ S, f p`), when the range under it would
				// be too wide for its column (Formula.svelte)
				if (beside)
					return `<mo largeop="false" lspace="0em" rspace="0em">${esc(m.sign)}</mo><mspace width="${THIN}"></mspace><mrow>${mathHtml(m.under, t, beside)}</mrow><mo lspace="0em" rspace="0em">,</mo><mspace width="0.28em"></mspace><mrow>${mathHtml(m.body, t, beside)}</mrow>`;
				return `<munder><mo movablelimits="false" largeop="true" lspace="0em" rspace="0em">${esc(m.sign)}</mo><mrow>${mathHtml(m.under, t, beside)}</mrow></munder><mspace width="${THIN}"></mspace><mrow>${mathHtml(m.body, t, beside)}</mrow>`;
		}
	}
}
