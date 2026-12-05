/**
 * Where a typeset formula may end a line, in a form every engine honours
 * (briefShape7.md; GitHub's three-engine tables, round 7).
 *
 * Firefox honours a break only where no box between it and the block it is
 * laid out in is `nowrap`: not a `<wbr>`, not even a real space, inside a span
 * that wraps when a box around that span does not. Chromium and Safari's engine
 * are lenient in different ways. Once the boxes wrap, on the other hand, every
 * engine may break between any two of the formula's MathML runs, marked or not.
 *
 * So the rule, for every block a formula is laid out in (the formula itself, a
 * unit `.u`, a long name `.nm` that is a box of its own): what must stay
 * together, the stretch between two break marks, is a no-wrap span of its own
 * (`.nw`), and the breaks, `<wbr>`, stand between such spans, directly in the
 * block, which wraps. The inline boxes of the formula (a piece `.pc`, a glue
 * `.gl`, a name that flows on `.nm`) are cut where a break falls inside them,
 * each part a copy of the box with the same class and data (a piece pointed at
 * lights all its parts); a unit, an inline block, is one thing in its block's
 * stretch and is laid out the same way inside, marked `.blk`: it wraps, inside
 * a stretch that does not.
 *
 * Breaks at the very start or end of a block are dropped: a line never ends
 * there. The text that must not part from the formula's end (the sentence's
 * full stop, `stop`) is put in its last stretch, so no line begins with it.
 * Pure: the markup in, the markup out, so the page as first served has it too.
 */

export type Node =
	{ k: 'el'; tag: string; open: string; kids: Node[] } | { k: 'leaf'; html: string } | { k: 'wbr' };

const TOKENS =
	/<math\b(?:[^>"]|"[^"]*")*>[\s\S]*?<\/math>|<wbr\s*\/?>|<\/[a-z]+\s*>|<[a-z]+\b(?:[^>"]|"[^"]*")*>|[^<]+/giu;

/** The markup as a tree: elements, the `<wbr>` marks, and leaves (a MathML run, a text). */
export function parse(html: string): Node[] {
	const root: Node[] = [];
	const stack: { kids: Node[]; tag: string }[] = [{ kids: root, tag: '' }];
	for (const [t] of html.matchAll(TOKENS)) {
		const top = stack[stack.length - 1];
		if (t.startsWith('<math')) top.kids.push({ k: 'leaf', html: t });
		else if (/^<wbr/iu.test(t)) top.kids.push({ k: 'wbr' });
		else if (t.startsWith('</')) {
			if (stack.length > 1) stack.pop();
		} else if (t.startsWith('<')) {
			const tag = /^<([a-z]+)/iu.exec(t)![1].toLowerCase();
			const el: Node = { k: 'el', tag, open: t, kids: [] };
			top.kids.push(el);
			stack.push({ kids: el.kids, tag });
		} else top.kids.push({ k: 'leaf', html: t });
	}
	return root;
}

const classes = (n: Node) =>
	n.k === 'el' ? (/\bclass="([^"]*)"/u.exec(n.open)?.[1] ?? '').split(/\s+/u) : [];

/**
 * Whether an element is a block of its own (an inline block): a unit, and a long
 * name, except where the formula's style sets the name inline (inside a glue with
 * no unit between, or a long number).
 */
function isBlock(n: Node, inGlue: boolean): boolean {
	const c = classes(n);
	if (c.includes('u')) return true;
	if (c.includes('nm')) return !inGlue && !c.includes('num');
	return false;
}

type Item = { k: 'mark' } | { k: 'thing'; node: Node; path: Node[]; inGlue: boolean };

/** A block's contents in order: its things (leaves, inner blocks) each with the inline boxes around it, and its marks. */
function itemsOf(kids: Node[], path: Node[], inGlue: boolean, out: Item[]): Item[] {
	for (const n of kids) {
		if (n.k === 'wbr') out.push({ k: 'mark' });
		else if (n.k === 'leaf') out.push({ k: 'thing', node: n, path, inGlue });
		else if (isBlock(n, inGlue)) out.push({ k: 'thing', node: n, path, inGlue });
		else itemsOf(n.kids, [...path, n], inGlue || classes(n).includes('gl'), out);
	}
	return out;
}

/** A block's opening tag, marked as one (`.blk`): it wraps, inside a stretch that does not. */
const asBlock = (open: string) => open.replace(/\bclass="/u, 'class="blk ');

const closeTag = (n: Node) => (n.k === 'el' ? `</${n.tag}>` : '');

/**
 * A block's contents laid out as stretches: each a no-wrap span, a `<wbr>` between
 * two; `stop` ends the last. `before` and `after`: things of the stretch around
 * the block, which join its first and its last stretch.
 */
function block(
	kids: Node[],
	inGlue: boolean,
	stop = '',
	before: Item[] = [],
	after: Item[] = [],
	hang: Hang | null = null
): { html: string; led: boolean } {
	const items = [...before, ...itemsOf(kids, [], inGlue, []), ...after];
	const stretches: Item[][] = [[]];
	for (const it of items) {
		if (it.k === 'mark') {
			if (stretches[stretches.length - 1].length) stretches.push([]);
		} else stretches[stretches.length - 1].push(it);
	}
	const kept = stretches.filter((s) => s.length);
	if (!kept.length) return { html: stopHtml(stop), led: false };
	let led = false;
	const html = kept
		.map((s, i) => {
			const r = stretch(s, i === kept.length - 1 ? stop : '', i === 0 ? hang : null);
			if (i === 0) {
				const first = s[0];
				led =
					r.opens ||
					(first.k === 'thing' &&
						classes(first.node).includes('u') &&
						classes(first.node).includes('op'));
			}
			return r.html;
		})
		.join('<wbr>');
	return { html, led };
}

/**
 * A unit's hanging indent (Formula.svelte, `--h0`, `--h1`): its further lines'
 * indent, in steps, as the formula is laid out inline and as a block.
 */
type Hang = [string, string];
const hangOf = (n: Node): Hang | null => {
	if (n.k !== 'el' || !classes(n).includes('u')) return null;
	const m = /--h0:([\d.]+);--h1:([\d.]+)/u.exec(n.open);
	return m && (Number(m[1]) || Number(m[2])) ? [m[1], m[2]] : null;
};

const esc = (s: string) => s.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
/** The stop, in a span of its own: set in the sentence's face, not the formula's. */
const stopHtml = (s: string) => (s ? `<span class="stop">${esc(s)}</span>` : '');

type Thing = Extract<Item, { k: 'thing' }>;
const isBlockThing = (it: Item): it is Thing => it.k === 'thing' && it.node.k === 'el';

/**
 * One stretch: its things, with copies of the inline boxes around them opened and
 * closed as needed. `hang`: the enclosing unit's, when the stretch is its first.
 */
function stretch(items: Item[], stop: string, hang: Hang | null): { html: string; opens: boolean } {
	// A unit is as wide as its line at most, so a sign glued before it, or a bracket after it,
	// would pass the line's end once the unit fills it: they go inside it, with the boxes around
	// them, in its first and its last stretch, where they wrap with it. (Not into a long name: it
	// breaks only when wider than its line, and what joined it would make it so.)
	const blocks = items.filter(isBlockThing);
	if (blocks.length === 1 && items.length > 1 && classes(blocks[0].node).includes('u')) {
		const b = blocks[0];
		const at = items.indexOf(b);
		// What went inside it from before it makes it the first thing of the enclosing unit's
		// first line, where that unit's hang is given back; as a box it is only as wide as
		// the unit's narrower further lines, and would break where its one line fits. So it
		// takes that room as a unit that opens its parent does (Formula.svelte, `.op`): by a
		// negative margin of the parent's hang, the parent's first line then not indented back
		// (`.ld`); its box is as wide as the first line.
		const opens = !!hang && at > 0 && !classes(b.node).includes('op');
		return {
			html: stretchOf([b], stop, items.slice(0, at), items.slice(at + 1), opens ? hang : null),
			opens
		};
	}
	return { html: stretchOf(items, stop, [], [], null), opens: false };
}

/** A unit's opening tag, made one that opens its parent, whose hang is `hang` (`.op`, `--p0`, `--p1`). */
const asOpener = (open: string, hang: Hang) =>
	open
		.replace(/\bclass="/u, 'class="op ')
		.replace(
			/\bstyle="([^"]*)"/u,
			(_, st: string) => `style="${st};--p0:${hang[0]};--p1:${hang[1]}"`
		);

/** A unit's opening tag, its first line not indented back (`.ld`): its first thing takes that room. */
const asLed = (open: string) =>
	classes({ k: 'el', tag: '', open, kids: [] }).includes('ld')
		? open
		: open.replace(/\bclass="/u, 'class="ld ');

/**
 * A unit's opening tag, its first line indented back after all: what was to open it
 * is not a box here (a fraction, a power: one run, drawn whole), and no margin takes
 * that room, which would stand as a gap at the line's start.
 */
const notLed = (open: string) =>
	open.replace(
		/\bclass="([^"]*)"/u,
		(_, c: string) =>
			`class="${c
				.split(/\s+/u)
				.filter((x) => x !== 'ld')
				.join(' ')}"`
	);

function stretchOf(
	items: Item[],
	stop: string,
	before: Item[],
	after: Item[],
	opener: Hang | null
): string {
	let out = '<span class="nw">';
	let open: Node[] = [];
	// a stop after a block that ends the stretch goes inside it, at the end of its own last
	// stretch: after it, the stop would stand on a line of its own when the block fills its line
	const last = items[items.length - 1];
	const inner = last?.k === 'thing' && last.node.k === 'el' ? stop : '';
	if (inner) stop = '';
	for (const it of items) {
		if (it.k !== 'thing') continue;
		let same = 0;
		while (same < open.length && same < it.path.length && open[same] === it.path[same]) same++;
		for (let i = open.length - 1; i >= same; i--) out += closeTag(open[i]);
		for (let i = same; i < it.path.length; i++) {
			const p = it.path[i];
			if (p.k === 'el') out += p.open;
		}
		open = it.path;
		const n = it.node;
		if (n.k === 'leaf') out += n.html;
		else if (n.k === 'el') {
			const inside = block(n.kids, false, it === last ? inner : '', before, after, hangOf(n));
			let open = asBlock(n.open);
			if (opener) open = asOpener(open, opener);
			open = inside.led ? asLed(open) : notLed(open);
			out += open + inside.html + closeTag(n);
		}
	}
	for (let i = open.length - 1; i >= 0; i--) out += closeTag(open[i]);
	return `${out}${stopHtml(stop)}</span>`;
}

/**
 * The typeset formula's markup in stretches. `flex`: the formula is laid out as
 * a row of boxes (`h :` and its statement, rule 9): each of its children is a
 * box of its own, laid out inside, and the formula itself has no stretches.
 * `stop`: text (not markup) that ends the formula's last stretch.
 */
export function stretches(html: string, flex = false, stop = ''): string {
	const nodes = parse(html);
	if (!flex) return block(nodes, false, stop).html;
	const last = nodes.findLastIndex((n) => n.k !== 'wbr');
	return nodes
		.map((n, i) => {
			const end = i === last ? stop : '';
			if (n.k === 'el')
				return asBlock(n.open) + block(n.kids, classes(n).includes('gl'), end).html + closeTag(n);
			return n.k === 'leaf' ? n.html + stopHtml(end) : '';
		})
		.join('');
}

/**
 * Whether a typeset formula's markup begins with a unit that opens it (`.op`), the
 * one thing that takes back the room of the formula's first-line indent (`.ld`): a
 * shape drawn whole where the plain formula has a unit does not.
 */
export function opensWithUnit(html: string): boolean {
	const first = itemsOf(parse(html), [], false, []).find((it) => it.k === 'thing');
	return !!first && first.k === 'thing' && classes(first.node).includes('op');
}
