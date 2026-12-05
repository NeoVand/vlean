<!--
	Lean's printed text, broken by its term tree (breaks.ts; polish.md, "How a
	formula breaks"): a continued line is indented by the levels it is under, and
	`h :` keeps its statement beside it. Lean's own line breaks are kept only in
	text with no pieces. Names break only after `.` and `_`. The parts Lean's
	diff marked as changed are tinted.

	With the extractor's pieces (schema 3), every piece is a handle: a variable
	lights its board line and thread, a constant (or a compound, through its
	head) shows its name card, a literal or compound shows its type. Division
	and subtraction on ℕ and ℤ carry a dotted mark whose card is the glossary's.
	With the Typeset lens on, a one-line formula is laid out as mathematics
	(MathML) by its heads; copying it still yields Lean's text.
-->
<script module lang="ts">
	let copyInstalled = false;

	/**
	 * Formulas whose display is to be read (`blockish`), read together once the
	 * page has them: read one by one as each mounts, every read made the browser
	 * work out the page's styles again (a tenth of a long page's first drawing).
	 */
	let pending: HTMLElement[] = [];
	const retried = new WeakSet<HTMLElement>();
	function queueBlockish(node: HTMLElement) {
		if (!pending.length) queueMicrotask(readBlockish);
		pending.push(node);
	}
	function readBlockish() {
		const list = pending;
		pending = [];
		const later = list.filter((n) => !n.isConnected && !retried.has(n));
		const now = list.filter((n) => n.isConnected);
		const blocks = now.map((n) => getComputedStyle(n).display !== 'inline');
		now.forEach((n, i) => n.toggleAttribute('data-block', blocks[i]));
		// a formula made before it is in the page (a keyed block entering) is read once it is
		if (later.length)
			requestAnimationFrame(() => {
				for (const n of later) {
					retried.add(n);
					queueBlockish(n);
				}
			});
	}

	/**
	 * The block a formula's looks measure it in (its nearest ancestor that is not inline),
	 * found for every formula together once the page has them: found one by one as each
	 * mounts, each read of a display made the browser work out the page's styles again,
	 * after what the formula before it had changed (a fifth of a long page's first drawing).
	 * `setup` is given the block (null where there is none) and returns what ends it.
	 */
	type ColumnWait = {
		node: HTMLElement;
		setup: (column: HTMLElement | null) => (() => void) | void;
		end?: (() => void) | void;
		gone: boolean;
	};
	let columnWaits: ColumnWait[] = [];
	function findColumns() {
		const list = columnWaits.filter((w) => !w.gone);
		columnWaits = [];
		const columns = list.map((w) => {
			let col = w.node.parentElement;
			while (col && getComputedStyle(col).display.startsWith('inline')) col = col.parentElement;
			return col;
		});
		list.forEach((w, i) => (w.end = w.setup(columns[i])));
	}
	function inColumn(
		node: HTMLElement,
		setup: (column: HTMLElement | null) => (() => void) | void
	): () => void {
		if (!columnWaits.length) queueMicrotask(findColumns);
		const w: ColumnWait = { node, setup, gone: false };
		columnWaits.push(w);
		return () => {
			w.gone = true;
			w.end?.();
		};
	}

	/**
	 * For the browser tests (`trims.e2e.ts`): a room, in px, that every unit on one line is
	 * said to have at its end, so that the hug sets trims in Chromium as Firefox and WebKit
	 * find them. None unless a test sets it.
	 */
	function roomForTests(): number {
		return (window as unknown as { __vleanRoomForTests?: number }).__vleanRoomForTests ?? 0;
	}

	/** Copying a selection that holds typeset formulas yields their Lean text. */
	function onCopy(e: ClipboardEvent) {
		const sel = window.getSelection();
		if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !e.clipboardData) return;
		const range = sel.getRangeAt(0);
		const anc = range.commonAncestorContainer;
		const inside = (anc instanceof Element ? anc : anc.parentElement)?.closest('[data-lean-root]');
		if (inside) {
			e.clipboardData.setData('text/plain', inside.getAttribute('data-lean') ?? '');
			e.preventDefault();
			return;
		}
		const frag = range.cloneContents();
		if (!frag.querySelector('[data-lean-root]')) return;
		for (
			let el = frag.querySelector('[data-lean-root]');
			el;
			el = frag.querySelector('[data-lean-root]')
		)
			el.replaceWith(document.createTextNode(el.getAttribute('data-lean') ?? ''));
		const box = document.createElement('div');
		box.style.cssText = 'position:fixed;left:-99999px;top:0;white-space:pre-wrap';
		box.append(frag);
		document.body.append(box);
		const text = box.innerText;
		box.remove();
		e.clipboardData.setData('text/plain', text);
		e.preventDefault();
	}
</script>

<script lang="ts">
	import { emWidth, hangOf, rootHang, slackOf, type Hang } from './hang.svelte';
	import {
		GLOSSARY,
		WORDS,
		layout,
		pieceTree,
		breakTree,
		bracketTerms,
		type BItem,
		type M,
		layPiece,
		layText,
		isShape,
		isProduct,
		partAt,
		type Formula as FormulaT,
		type PNode,
		type PText,
		type OpMark
	} from '#lib/derive/index.js';
	import { onMount, type Snippet } from 'svelte';
	import AuthorWords from './AuthorWords.svelte';
	import { digitGroups, GROUP, mathHtml, msText, ownsEdge, spacedEdge } from './mathml';
	import { lookLater, RANK, together, touched, trimFor, watch } from './settle';
	import { opensWithUnit, stretches } from './stretches';
	import Self from './Formula.svelte';
	import Name from './Name.svelte';
	import { getNames, getPieces, getRowFocus } from './context';
	import { inaccHeld, inaccParts, inaccShown, nameRuns, runs } from './format';
	import { unroot } from './rootname';
	import { termsOf } from './termsof';
	import Inacc from './Inacc.svelte';
	import { lens } from './lens.svelte.js';

	interface Props {
		f: FormulaT;
		/** Tint colour family for changed parts. */
		tint?: 'rewrite' | 'none';
		/** Single line, cut with an ellipsis (the full text is in the title). */
		clip?: boolean;
		/**
		 * The text that follows the formula in its sentence and must not part from it
		 * (its full stop): set inside the formula's last stretch, or, as Lean prints
		 * it, its last unit.
		 */
		stop?: string;
		/**
		 * A control that ends the sentence ("Explain", "Known here"): with the stop, the
		 * formula's tail, set beside the stop in the last stretch. Its width counts where
		 * the formula breaks, so the last stretch goes down with it, never it alone.
		 */
		tail?: Snippet;
		/** Laid out as mathematics or not, whatever the lens says (a sentence's formula too wide for its column). */
		typeset?: boolean;
	}

	let { f, tint = 'rewrite', clip = false, stop = '', tail, typeset: given }: Props = $props();
	const typeset = $derived(given ?? lens.typeset);
	/** The formula, named in what a look reports (settle.ts). */
	const named = () => f.text.replace(/\s+/gu, ' ').slice(0, 60);
	/** The stop in the markup: a word joiner where there is none but a control follows, to hold it. */
	const stopText = $derived(stop || (tail ? '\u2060' : ''));
	/**
	 * Typeset, the stop is in the markup: the control, drawn after it, is carried into
	 * it, again whenever the markup is drawn anew (the old one went with its stop).
	 */
	function carry(node: HTMLElement) {
		const root = node.parentElement?.closest<HTMLElement>('.formula');
		if (!root) return;
		const place = () => {
			const stops = [...root.querySelectorAll<HTMLElement>('.stop')].filter(
				(x) => x.closest('.formula') === root
			);
			const last = stops.at(-1);
			if (last && node.parentElement !== last) last.append(node);
		};
		place();
		// (the markup is drawn anew whatever the order of Svelte's updates: watched, not assumed)
		const seen = new MutationObserver(place);
		seen.observe(root, { childList: true, subtree: true });
		return () => seen.disconnect();
	}
	/**
	 * As Lean prints it, the stop goes at the end of the formula's last piece that
	 * does not break (its last unit), so that no line can begin with it; again
	 * whenever the formula's markup is drawn anew. (Typeset, it is in the markup.)
	 */
	const tailRoot = new WeakMap<HTMLElement, HTMLElement>();
	function tailInside(node: HTMLElement) {
		void treeHtml;
		void fallbackHtml;
		if (!tailRoot.has(node) && node.parentElement) tailRoot.set(node, node.parentElement);
		const root = tailRoot.get(node);
		if (!root) return;
		// the last unit, only if nothing of the formula follows it (`(n ! + 1).minFac` ends in words
		// outside any unit): else the tail stays at the formula's end, where it was drawn
		const units = [...root.querySelectorAll<HTMLElement>(':scope .u')].filter(
			(u) => u !== node && !node.contains(u)
		);
		const last = units[units.length - 1];
		const range = document.createRange();
		if (last) {
			range.setStartAfter(last);
			range.setEnd(root, root.childNodes.length);
		}
		const after = last
			? range
					.toString()
					.replace(node.textContent ?? '', '')
					.trim()
			: '';
		if (last && !after) last.append(node);
		else if (node.parentElement !== root) root.append(node);
	}

	const host = getPieces();
	const names = getNames();
	const rowFocus = getRowFocus();

	/** The formula as drawn: `_root_.` cut before a known name (see `rootname.ts`). */
	const drawn = $derived(
		unroot(
			{
				text: f.text,
				spans: f.spans,
				terms: clip ? undefined : (f.terms ?? lookup(f.text))
			},
			(n) => !!names?.current[n]
		)
	);
	const terms = $derived(drawn.f.terms);

	/**
	 * Pieces for a text that did not bring its own: the same text printed
	 * elsewhere in the file, or `name : type` / `name := value` whose type or
	 * value was (the name then a variable piece known by its name).
	 */
	function lookup(text: string) {
		return host ? termsOf(text, (t) => host.terms(t)) : undefined;
	}
	const tree = $derived(terms?.length ? pieceTree(drawn.f.text, terms, drawn.f.spans) : null);
	const math = $derived(tree && typeset ? layout(tree) : null);
	/**
	 * A cut formula (`clip`) is one line with no pieces, but typeset as fully as the
	 * others when the lens is on: its powers raised, its signs spaced (defect 113).
	 */
	const clipMath = $derived.by(() => {
		if (!clip || !typeset) return null;
		const d = unroot(
			{ text: f.text, spans: f.spans, terms: f.terms ?? lookup(f.text) },
			(n) => !!names?.current[n]
		);
		return d.f.terms?.length ? layout(pieceTree(d.f.text, d.f.terms, d.f.spans)) : null;
	});
	/** How the plain formula breaks: by Lean's term tree (breaks.ts). */
	const btree = $derived(tree ? breakTree(tree) : null);
	/** The text of a list of break items, as drawn. */
	function itemsText(items: BItem[]): string {
		return items
			.map((it) => (it.k === 'text' ? it.t.text : itemsText(it.k === 'node' ? it.kids : it.items)))
			.join('');
	}
	/** The parts of a list that go whole onto a line: its words (a no-break space joins), and its units. */
	function partsOf(items: BItem[], glued: boolean): string[] {
		const units: string[] = [];
		/** A list's text up to the end of its first unit (null: it holds none). */
		const toUnit = (list: BItem[]): string | null => {
			let out = '';
			for (const it of list) {
				if (it.k === 'text') out += it.t.text;
				else if (it.k === 'unit') return out + itemsText(it.items);
				else {
					const inner = toUnit(it.k === 'node' ? it.kids : it.items);
					if (inner !== null) return out + inner;
					out += itemsText(it.k === 'node' ? it.kids : it.items);
				}
			}
			return null;
		};
		const walk = (list: BItem[]) => {
			for (const it of list) {
				if (it.k === 'unit') units.push(itemsText(it.items));
				else if (glued && it.k === 'node' && isShape(it.n))
					// typeset, a shape (a power, a fraction, a root, a big operator) is one run,
					// never broken: one part, however many words Lean prints it in
					units.push(itemsText([it]));
				else if (it.k !== 'text') {
					// typeset, a sign glued to the unit it leads is set inside it (stretches.ts),
					// and goes onto a line with it, whole (`• LinearMap.id)`)
					const led = glued && it.k === 'glue' ? toUnit(it.items) : null;
					if (led !== null) units.push(led);
					walk(it.k === 'node' ? it.kids : it.items);
				}
			}
		};
		walk(items);
		return [...itemsText(items).split(/[ \n]+/u), ...units];
	}
	/** The sign that leads a unit's further pieces (`+` in `a + b + c`), through the pieces that wrap them. */
	function leadSign(items: BItem[]): string | null {
		let list = items;
		for (;;) {
			const solid = list.filter((it) => it.k !== 'text' || it.t.text.trim());
			if (solid.length === 1 && (solid[0].k === 'node' || solid[0].k === 'glue'))
				list = solid[0].k === 'node' ? solid[0].kids : solid[0].items;
			else break;
		}
		const firstText = (it: BItem): string | null =>
			it.k === 'text'
				? it.t.text.trim() || null
				: (() => {
						const kids = it.k === 'node' ? it.kids : it.items;
						return kids.length ? firstText(kids[0]) : null;
					})();
		const solid = list.filter((it) => it.k !== 'text' || it.t.text.trim());
		return solid.length > 1 ? firstText(solid[1]) : null;
	}
	/**
	 * Whether a unit is printed as its parent's sign and then a chain of the same sign
	 * with no bracket between (`∧ B ∧ C` in `A ∧ B ∧ C`): it then continues its
	 * parent's chain (hang.ts, defect 64).
	 */
	function ledBy(items: BItem[], sign: string | null): boolean {
		if (!sign) return false;
		const text = itemsText(items).trimStart();
		return text.startsWith(sign) && !/^[([{⟨]/u.test(text.slice(sign.length).trimStart());
	}
	/** Whether a list's first piece (through the pieces that wrap it) is a unit, which then opens it. */
	function leadsWithUnit(items: BItem[]): boolean {
		const first = items[0];
		if (!first || first.k === 'text') return false;
		return first.k === 'unit' || leadsWithUnit(first.k === 'node' ? first.kids : first.items);
	}
	/**
	 * The width (in em) of the unit a list opens with, if it opens with one (hang.ts,
	 * `opener`). Typeset, a power's exponent is small and its sign is not drawn.
	 */
	function openerWidth(items: BItem[], typeset: boolean): number {
		let first = items[0];
		while (first && first.k !== 'unit' && first.k !== 'text')
			first = first.k === 'node' ? first.kids[0] : first.items[0];
		if (!first || first.k !== 'unit') return Infinity;
		const text = itemsText(first.items);
		return typeset
			? emWidth(text.replace(/\s*\^\s*/gu, '').replace(/\s+/gu, ' ')) * 0.95
			: emWidth(text);
	}
	/** `h : …`: the statement hangs from where it starts, beside its name (rule 9). */
	const headed = (items: BItem[] | null | undefined) => items?.[0]?.k === 'unit' && !!items[0].head;

	/**
	 * A formula that stands as a block (a flex item, a board's line) indents
	 * the lines that continue it, one step (rule 8); in a sentence it flows
	 * with the words.
	 */
	function blockish(node: HTMLElement) {
		queueBlockish(node);
	}
	/**
	 * A big operator's range (`p ∈ Finset.range (2 * n + 1)`) stands under the sign,
	 * unless it is wider than a third of the column: then beside it, as Lean prints it
	 * (`∏ p ∈ S, f p`), not with the body far off to the right past an empty gap. The
	 * range's width is read while it stands under the sign, and kept. Beside the sign the
	 * shape is wider: where that would take the formula onto more lines than it had, the
	 * range stays under the sign, in a column of that width or narrower.
	 */
	let limitsBeside = $state(false);
	let rangeWidth = 0;
	/** The formula's lines with the ranges under their signs, and the column then. */
	let linesUnder = 0;
	let tooManyAt = 0;
	/** How often the range has moved since the window last changed. */
	let limitMoves = 0;
	const move = (beside: boolean) => {
		if (beside === limitsBeside) return;
		limitMoves++;
		limitsBeside = beside;
		touched(`a range ${beside ? 'beside' : 'under'} its sign in "${named()}"`);
	};
	/** Lines a formula takes: a run wholly below the band of those before starts a new one. */
	function linesOf(node: HTMLElement): number {
		const rs = [...node.querySelectorAll('math')]
			.map((m) => m.getBoundingClientRect())
			.filter((r) => r.width > 0.5)
			.sort((a, b) => a.top - b.top);
		let lines = 0;
		let bottom = -Infinity;
		for (const r of rs) {
			if (r.top >= bottom - 1) lines++;
			bottom = r.top >= bottom - 1 ? r.bottom : Math.max(bottom, r.bottom);
		}
		return lines;
	}
	function limits(node: HTMLElement) {
		void treeHtml;
		if (!limitsBeside && !node.querySelector('munder')) return;
		return inColumn(node, (col) => (col ? limitsIn(node, col) : undefined));
	}
	function limitsIn(node: HTMLElement, column: HTMLElement) {
		// (read, then written: settle.ts runs the looks of a pass together, turn by turn)
		const check = function* () {
			const width = column.clientWidth;
			let beside = limitsBeside;
			if (!limitsBeside) {
				rangeWidth = Math.max(
					0,
					...[...node.querySelectorAll('munder > :nth-child(2)')].map(
						(r) => r.getBoundingClientRect().width
					)
				);
				linesUnder = linesOf(node);
				if (tooManyAt && width > tooManyAt) tooManyAt = 0;
				// a column as wide as what it holds would widen with the range beside the sign and
				// send it back under, and so on: twice moved, it stays under until the window changes
				if (rangeWidth > width / 3 && !tooManyAt && limitMoves < 2) beside = true;
			} else if (rangeWidth <= width / 3) beside = false;
			else if (linesOf(node) > linesUnder) {
				tooManyAt = width;
				beside = false;
			}
			yield;
			move(beside);
		};
		const look = lookLater(check, RANK.fit);
		const later = look.ask;
		// (looked at before the column is drawn at its new width)
		const unwatch = watch(column, look.now, RANK.fit);
		void document.fonts.ready.then(later);
		const resized = () => {
			limitMoves = 0;
			later();
		};
		addEventListener('resize', resized);
		return () => {
			unwatch();
			look.stop();
			removeEventListener('resize', resized);
		};
	}
	/**
	 * On a narrow column the hang gives way before a unit is broken: where a unit that
	 * fits one line of the column is on two only because the levels above indent it,
	 * the formula's step is halved (down to a quarter), so that its lines still step
	 * in, less far. The step comes back whole in a column wider than it was then.
	 */
	const NARROW_COLUMN = 480;
	const GIVE_MIN = 0.25;
	let give = 1;
	let gaveAt = 0;
	let resizedSince = false;
	/** Leaf boxes of a unit (its runs, its plain text) and the lines they take. */
	function leaves(u: Element): DOMRect[] {
		const rs: DOMRect[] = [];
		for (const m of u.querySelectorAll('math')) rs.push(m.getBoundingClientRect());
		const range = document.createRange();
		const walk = document.createTreeWalker(u, NodeFilter.SHOW_TEXT);
		for (let t = walk.nextNode(); t; t = walk.nextNode()) {
			if (t.parentElement?.closest('math') || !t.textContent?.trim()) continue;
			range.selectNodeContents(t);
			rs.push(...range.getClientRects());
		}
		return rs.filter((r) => r.width > 0.5);
	}
	function bands(rs: DOMRect[]): number {
		let lines = 0;
		let bottom = -Infinity;
		for (const r of [...rs].sort((a, b) => a.top - b.top)) {
			if (r.top >= bottom - 1) lines++;
			bottom = r.top >= bottom - 1 ? r.bottom : Math.max(bottom, r.bottom);
		}
		return lines;
	}
	function giveWay(node: HTMLElement) {
		if (clip) return;
		void treeHtml;
		void fallbackHtml;
		return inColumn(node, (col) => (col ? giveWayIn(node, col) : undefined));
	}
	function giveWayIn(node: HTMLElement, column: HTMLElement) {
		const set = (f: number) => {
			if (f === give) return;
			touched(`the step of "${named()}": ${give} → ${f}`);
			give = f;
			if (f === 1) node.style.removeProperty('--give');
			else node.style.setProperty('--give', String(f));
		};
		// (read, then written, then read again: settle.ts runs the looks of a pass together,
		// turn by turn, so that the page is laid out once for all their reads)
		const check = function* () {
			const width = column.clientWidth;
			// (a column as wide as what it holds narrows as the step does: the step comes back
			// only when the window changes)
			const back = give < 1 && width > gaveAt && resizedSince;
			resizedSince = false;
			yield;
			if (back) set(1);
			yield;
			if (width >= NARROW_COLUMN || give <= GIVE_MIN) return;
			const style = getComputedStyle(column);
			const room = width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
			const split = [...node.querySelectorAll('.u')].some((u) => {
				const rs = leaves(u);
				if (bands(rs) < 2) return false;
				return rs.reduce((w, r) => w + r.width, 0) <= room - 1;
			});
			yield;
			if (!split) return;
			gaveAt = width;
			set(give / 2);
			later();
		};
		const look = lookLater(check, RANK.fit);
		const later = look.ask;
		if (give < 1) node.style.setProperty('--give', String(give));
		// (looked at before the column is drawn at its new width)
		const unwatch = watch(column, look.now, RANK.fit);
		void document.fonts.ready.then(later);
		const resized = () => {
			resizedSince = true;
			later();
		};
		addEventListener('resize', resized);
		return () => {
			unwatch();
			look.stop();
			removeEventListener('resize', resized);
		};
	}
	/**
	 * A stretched glyph is given the room of its widest form (MathML Core's preferred
	 * inline size), room it does not fill, seen as a gap beside it: a root's sign, drawn
	 * in a smaller form, leaves it after the root's bar (Chromium); an engine that sizes
	 * a unit's box from those widths leaves it after the unit (Firefox, WebKit). Both are
	 * measured and taken back, so that a sign after a root has the space it has on its
	 * other side: the root's box is made as wide as its sign and what it holds (the
	 * mpadded around it, mathml.ts), and a unit on one line as wide as what it holds (a
	 * negative margin). Measured again when the column or the faces change.
	 */
	function hug(node: HTMLElement) {
		void treeHtml;
		void fallbackHtml;
		if (!node.querySelector('mpadded.rt, .u')) return;
		return inColumn(node, (col) => hugIn(node, col));
	}
	function hugIn(node: HTMLElement, col: HTMLElement | null) {
		// read, then written, in turns: settle.ts runs the looks of a pass together, turn by
		// turn, so that the page is laid out once for each turn of all of their reads
		const check = function* () {
			// (each compared with what is set, to within half a pixel: changed only when it differs)
			const roots: { pad: HTMLElement; text: string; r: DOMRect; room: number; em: number }[] = [];
			for (const pad of node.querySelectorAll<HTMLElement>('mpadded.rt')) {
				const root = pad.firstElementChild;
				if (!root?.children.length) continue;
				const r = root.getBoundingClientRect();
				const held = Math.max(...[...root.children].map((c) => c.getBoundingClientRect().right));
				const em = parseFloat(getComputedStyle(pad).fontSize);
				roots.push({ pad, text: root.textContent ?? '', r, room: r.right - held, em });
			}
			yield;
			for (const { pad, text, r, room, em } of roots) {
				const was = pad.getAttribute('width');
				const before = was ? parseFloat(was) * em : r.width;
				const after = room > 0.5 ? r.width - room : r.width;
				if (Math.abs(after - before) < 0.5) continue;
				const w = room > 0.5 ? `${(after / em).toFixed(3)}em` : null;
				if (w) pad.setAttribute('width', w);
				else pad.removeAttribute('width');
				touched(
					`a root's width in "${text.trim().slice(0, 40)}" of "${named()}": ` +
						`${before.toFixed(2)} px → ${after.toFixed(2)} px (its box ${r.width.toFixed(2)} px)`
				);
			}
			// measured from the drawing with no unit trimmed, each time: measured with the trims
			// in place, a unit inside another and the other moved room between them, pass after
			// pass (Firefox, WebKit). Then inner units first: an outer one is measured with
			// theirs taken back. The units are taken by depth, the deepest first: those of one
			// depth hold none of each other, so all of them are measured, then all trimmed
			const units = [...node.querySelectorAll<HTMLElement>('.u')];
			const was = new Map(units.map((u) => [u, -(parseFloat(u.style.marginInlineEnd) || 0)]));
			for (const u of units) u.style.marginInlineEnd = '';
			yield;
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a look's own scratch, never drawn from
			const depth = new Map<HTMLElement, number>();
			for (const u of units) {
				const up = u.parentElement?.closest<HTMLElement>('.u');
				depth.set(u, up && node.contains(up) ? (depth.get(up) ?? 0) + 1 : 0);
			}
			const deepest = Math.max(-1, ...depth.values());
			for (let d = deepest; d >= 0; d--) {
				const level = units.filter((u) => depth.get(u) === d).reverse();
				const measured = level.map((u) => {
					const rs = leaves(u);
					let room = 0;
					const lines = rs.length ? bands(rs) : 0;
					if (lines === 1) {
						const box = u.getBoundingClientRect();
						const pad = parseFloat(getComputedStyle(u).paddingRight);
						room = Math.max(0, box.right - pad - Math.max(...rs.map((r) => r.right)));
						// (a browser test may say every such unit has some room: trims set in every engine)
						room = Math.max(room, roomForTests());
					}
					return { u, room, lines };
				});
				yield;
				for (const { u, room, lines } of measured) {
					const before = was.get(u) ?? 0;
					// (the rule, and why it gives way in one direction only: trimFor in settle.ts)
					const after = trimFor(before, room);
					if (after === before) {
						u.style.marginInlineEnd = before ? `${(-before).toFixed(2)}px` : '';
						continue;
					}
					u.style.marginInlineEnd = after ? `${(-after).toFixed(2)}px` : '';
					touched(
						`the room after "${(u.textContent ?? '').trim().slice(0, 40)}" of "${named()}" ` +
							`(${lines} line${lines === 1 ? '' : 's'}): ${before.toFixed(2)} px → ${after.toFixed(2)} px`
					);
				}
				yield;
			}
		};
		const look = lookLater(check, RANK.drawing);
		// (with a column, its observer's first call looks at it before it is first drawn)
		if (!col) together([check()]);
		const unwatch = col ? watch(col, look.now, RANK.drawing) : () => {};
		document.fonts.addEventListener('loadingdone', look.ask);
		return () => {
			unwatch();
			look.stop();
			document.fonts.removeEventListener('loadingdone', look.ask);
		};
	}
	/** No ranges in the data: the brackets' ranges, for breaking only. */
	const fallback = $derived(
		!tree && !clip
			? breakTree(pieceTree(drawn.f.text, bracketTerms(drawn.f.text), drawn.f.spans))
			: null
	);
	/** The formula's own hang (rule 8), capped by its slack as a unit's is (hang.ts). */
	const rootOf = (items: BItem[]) =>
		rootHang(headed(items), slackOf(itemsText(items), partsOf(items, typeset)));
	const rootAt = $derived(btree ? rootOf(btree) : fallback ? rootOf(fallback) : null);
	const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
	const esc = (s: string) => s.replace(/[&<>"]/gu, (c) => ESC[c]);
	/** Text pieces, a break allowed between them; a generated name's mark as the dagger (Inacc, without its card). */
	function textHtml(pieces: string[]): string {
		let out = '';
		pieces.forEach((p, i) => {
			if (i) out += '<wbr>';
			for (const q of inaccHeld(p))
				out += q.inacc
					? `<span class="inacc-hold">${esc(q.name ?? '')}<span class="inacc" data-inacc data-lean-root data-lean="${esc(q.s)}">${esc(inaccShown(q.s))}</span></span>`
					: esc(q.s);
		});
		return out;
	}
	/** Words; a long name is one piece that may break before a dot only when wider than its line. */
	function wordsHtml(s: string): string {
		return (
			nameRuns(s)
				// a projection (`.toTopologicalSpace`) may start a line: a break before its dot (defect 92)
				.map((r) =>
					r.name
						? `${r.text.startsWith('.') ? '<wbr>' : ''}<span class="nm${/^\d+$/u.test(r.text) ? ' num' : ''}">${textHtml(r.pieces)}</span>`
						: textHtml([r.text])
				)
				.join('')
		);
	}
	/** A piece of text: Lean's operation mark, a tint, or plain. */
	function ptextHtml(k: PText): string {
		if (k.mark) return `<span class="mk" data-mark="${k.mark}">${esc(k.text)}</span>`;
		if (k.tint && tint !== 'none') {
			// with no pieces to point at, what it was before rides on the mark itself
			const was = tree ? null : wasFor(k.s);
			const title = was === null ? '' : ` title="${esc(`${WORDS.wasBefore}: ${was}`)}"`;
			const how = k.how ? ` data-how="${k.how}"` : '';
			return `<mark data-s="${k.s}"${title}${how}>${wordsHtml(k.text)}</mark>`;
		}
		return wordsHtml(k.text);
	}
	/**
	 * The break structure (breaks.ts) as markup: units move to the next line whole;
	 * pieces are handles (`data-p`; pointing and lighting are set on them apart, so
	 * a move redraws nothing here). `at`: where the enclosing unit's lines start
	 * (hang.ts); `start`: whether the list opens that unit's first line. Built as
	 * one string: a formula is drawn many times over on a page, and a component
	 * tree per piece cost a move twice its time.
	 */
	/** A unit's box: its classes and its hang (hang.ts). */
	function unitOpen(
		it: BItem & { k: 'unit' },
		h: { hang: [number, number] },
		at: Hang,
		first: boolean
	): string {
		const cls = ['u', it.head && 'hd', first && 'op', leadsWithUnit(it.items) && 'ld']
			.filter(Boolean)
			.join(' ');
		let style = `--h0:${h.hang[0]};--h1:${h.hang[1]}`;
		if (first) style += `;--p0:${at.cont[0] - at.left[0]};--p1:${at.cont[1] - at.left[1]}`;
		return `<span class="${cls}" style="${style}">`;
	}
	/** Highlighted texts side by side (a sign and the space after it, cut apart for breaking) are one highlight. */
	const oneMark = (html: string) => html.replace(/<\/mark><mark data-s="\d+">/gu, '');
	function bhtml(list: BItem[], live: boolean, at: Hang, start: boolean): string {
		let out = '';
		list.forEach((it, i) => {
			const first = start && i === 0;
			if (it.k === 'text') out += ptextHtml(it.t);
			else if (it.k === 'unit') {
				const sign = leadSign(it.items);
				const h = hangOf(
					at,
					first,
					slackOf(itemsText(it.items), partsOf(it.items, false)),
					sign,
					openerWidth(it.items, false),
					ledBy(it.items, sign)
				);
				out += `${unitOpen(it, h, at, first)}${bhtml(it.items, live, h.at, true)}</span>`;
			} else if (it.k === 'glue')
				out += `<span class="gl">${bhtml(it.items, live, at, first)}</span>`;
			else if (live && it.n.term.k !== 'bracket')
				out += `<span class="pc" data-p="${it.n.index}">${bhtml(it.kids, live, at, first)}</span>`;
			else out += bhtml(it.kids, live, at, first);
		});
		return out;
	}
	/**
	 * A text that brought no pieces is typeset too, by its brackets and Lean's
	 * spaces (3b): the lens reaches every formula; a cut one (`clip`) is one run.
	 */
	const plainMath = $derived(!tree && typeset);
	const fallbackHtml = $derived(
		fallback
			? plainMath
				? stretches(tsHtml(fallback, rootAt ?? rootHang(false), true), headed(fallback), stopText)
				: oneMark(bhtml(fallback, false, rootAt ?? rootHang(false), true))
			: plainMath
				? clipMath
					? // one line's height: a big operator's range beside it, as in running text
						`<math>${mathHtml(clipMath).replaceAll('movablelimits="false" largeop="true"', 'movablelimits="true"')}</math>`
					: `<math>${mathHtml([{ t: 'text', text: drawn.f.text }])}</math>`
				: ''
	);

	/**
	 * The typeset formula, broken by the same tree as the plain one (rule 8 and its
	 * hang; defects 37 and 46): the runs between break points are each one MathML
	 * formula, the units the same boxes as in plain text. A piece drawn as a shape
	 * (a power, a fraction, a root, a big operator) is never broken.
	 */
	/** Placeholders in a typeset formula's markup while it is built: a run, and a unit's end (a maybe-break). */
	const RUN = String.fromCodePoint(0xe000);
	const BRK = String.fromCodePoint(0xe001);
	const MARKS = new RegExp(`[${RUN}${BRK}]`, 'gu');
	const RUNS = new RegExp(RUN, 'gu');
	const CLOSES = new RegExp(`^(?:</span>|${BRK})*${RUN}`, 'u');
	function tsHtml(list: BItem[], at: Hang, start: boolean): string {
		let out = '';
		let buf: M[] = [];
		/**
		 * The runs, each one MathML formula, drawn once all are known: a run's edge
		 * depends on its neighbours. Its texts are joined first, so an operator sees
		 * the spaces Lean printed around it. A space Lean printed at a run's edge is
		 * drawn unless the operator beside it, in the neighbouring run, has spaces
		 * of its own (mathml.ts); a run of spaces alone likewise.
		 */
		const runs: M[][] = [];
		const flush = () => {
			if (!buf.length) return;
			const ms = joinTexts(buf);
			buf = [];
			// a long dotted name may break before a dot, as in the plain view: a run ends there
			// and the next begins with the dot (defect 92); the dot's run is never empty
			let cur: M[] = [];
			for (const m of ms) {
				const names = m.t === 'text' && !m.mark ? nameRuns(m.text) : [];
				if (m.t !== 'text' || !names.some((r) => r.name && r.pieces.length > 1)) {
					cur.push(m);
					continue;
				}
				// the name is one piece (a box, as in the plain view) that breaks before its dots
				// only when wider than its line
				let acc = '';
				for (const [i, r] of names.entries()) {
					if (!r.name || r.pieces.length < 2) {
						acc += r.text;
						continue;
					}
					if (acc) cur.push({ ...m, text: acc });
					const last = cur.at(-1);
					if (cur.length) {
						runs.push(cur);
						out += RUN;
					}
					// after a space Lean printed (`WellFounded WellFoundedRelation.rel`), a line
					// may end before the name, as it may in the plain view, not only inside it
					if (last?.t === 'text' && /\s$/u.test(last.text)) out += '<wbr>';
					out += `<span class="nm${/^\d+$/u.test(r.text) ? ' num' : ''}">`;
					// a long numeral breaks where it must between its groups of three, each but
					// the last ending in the thin space that parts it from the next (mathml.ts)
					const pieces = /^\d+$/u.test(r.text)
						? digitGroups(r.text).map((g, k, all) => (k < all.length - 1 ? g + GROUP : g))
						: r.pieces;
					pieces.forEach((p, k) => {
						runs.push([{ ...m, text: p }]);
						out += (k ? '<wbr>' : '') + RUN;
					});
					out += '</span>';
					// and after it, before a space Lean printed
					if (/^\s/u.test(names[i + 1]?.text ?? '')) out += '<wbr>';
					cur = [];
					acc = '';
				}
				if (acc) cur.push({ ...m, text: acc });
			}
			if (cur.length) {
				runs.push(cur);
				out += RUN;
			}
		};
		const edges = (ms: M[], prev: string, next: string): M[] => {
			const trim = (m: M | undefined, f: (t: string) => string): M | undefined =>
				m?.t === 'text' && !m.mark ? { ...m, text: f(m.text) } : m;
			const out = [...ms];
			const own = msText(ms);
			// a space that is the run's own operator's is kept
			if (prev && ownsEdge(prev, false) && !spacedEdge(own, true))
				out[0] = trim(out[0], (t) => t.trimStart())!;
			const l = out.length - 1;
			if (next && ownsEdge(next, true) && !spacedEdge(own, false))
				out[l] = trim(out[l], (t) => t.trimEnd())!;
			return out.filter((m) => m.t !== 'text' || m.text || m.mark);
		};
		const walk = (items: BItem[], at: Hang, start: boolean, product: boolean) =>
			items.forEach((it, i) => {
				const first = start && i === 0;
				if (it.k === 'text') {
					buf.push(...layText(it.t, product));
				} else if (it.k === 'node') {
					// a piece with a long dotted name is walked into, so the name may break (defect 92)
					const dotted = nameRuns(itemsText([it])).some((r) => r.name && r.pieces.length > 1);
					if ((!hasUnit(it.kids) && !dotted) || isShape(it.n)) {
						buf.push(...whole(it, product));
						return;
					}
					const handle = it.n.term.k !== 'bracket';
					if (handle) {
						flush();
						out += `<span class="pc" data-p="${it.n.index}">`;
					}
					walk(it.kids, at, first, isProduct(it.n));
					if (handle) {
						flush();
						out += '</span>';
					}
				} else {
					const inner = it.items;
					flush();
					// no break point first in a box: a box that starts with one is as wide as
					// its hanging indent more than its line (an engine's quirk, in Chromium)
					if (out && !/<span[^>]*>$/u.test(out)) out += '<wbr>';
					if (it.k === 'glue') {
						out += '<span class="gl">';
						walk(inner, at, first, product);
					} else {
						const sign = leadSign(inner);
						const h = hangOf(
							at,
							first,
							slackOf(itemsText(inner), partsOf(inner, true)),
							sign,
							openerWidth(inner, true),
							ledBy(inner, sign)
						);
						out += unitOpen(it, h, at, first);
						walk(inner, h.at, true, product);
					}
					flush();
					// a break after it, unless what follows closes it (rule 10; decided below)
					out += `</span>${BRK}`;
				}
			});
		walk(list, at, start, false);
		flush();
		const texts = runs.map((ms) => msText(ms));
		// a break after a unit, unless the run right after it starts with closing text
		let k = 0;
		out = out.replace(MARKS, (c, at: number) => {
			if (c === RUN) {
				k++;
				return c;
			}
			const rest = out.slice(at + 1);
			const closes = CLOSES.test(rest) && /^\s*[)\]}⟩,;]/u.test(texts[k] ?? '');
			return closes ? '' : '<wbr>';
		});
		let i = 0;
		return out.replace(RUNS, () => {
			const ms = runs[i];
			const prev = texts[i - 1]?.trimEnd() ?? '';
			const next = texts[i + 1]?.trimStart() ?? '';
			i++;
			if (ms.every((m) => m.t === 'text' && !m.text.trim()))
				return prev && next && !ownsEdge(prev, false) && !ownsEdge(next, true) ? ' ' : '';
			return `<math>${mathHtml(edges(ms, prev, next), false, limitsBeside)}</math>`;
		});
	}
	/** Adjacent plain texts as one (a sign and the spaces around it were cut apart for breaking). */
	function joinTexts(ms: M[]): M[] {
		const out: M[] = [];
		for (const m of ms) {
			const prev = out[out.length - 1];
			if (
				m.t === 'text' &&
				prev?.t === 'text' &&
				!m.mark &&
				!prev.mark &&
				!m.fence &&
				!prev.fence &&
				!!m.tint === !!prev.tint &&
				m.how === prev.how
			)
				out[out.length - 1] = { ...prev, text: prev.text + m.text };
			else out.push(m);
		}
		return out;
	}
	/**
	 * A piece laid out whole, with the texts the break structure moved into it
	 * from before it (a sign held to the first word it leads) and after it
	 * (closing text, breaks.ts): in a product, its `*` drawn as `·`.
	 */
	function whole(it: BItem, product = false): M[] {
		if (it.k === 'text') return layText(it.t, product);
		if (it.k === 'node' && it.n.term.k !== 'bracket')
			return [
				...leadsOf(it.kids, it.n.s).flatMap((t) => layText(t, product)),
				...layPiece(it.n),
				...trailsOf(it.kids, it.n.e).flatMap((t) => layText(t, product))
			];
		return (it.k === 'node' ? it.kids : it.items).flatMap((k) => whole(k, product));
	}
	/** Texts at the end of a piece's break items that stand after the piece (closing text moved inside, breaks.ts). */
	function trailsOf(items: BItem[], e: number): PText[] {
		const out: PText[] = [];
		for (let i = items.length - 1; i >= 0; i--) {
			const it = items[i];
			if (it.k === 'text' && it.t.s >= e) out.unshift(it.t);
			else if (it.k === 'node' || it.k === 'unit' || it.k === 'glue') {
				out.unshift(...trailsOf(it.k === 'node' ? it.kids : it.items, e));
				break;
			} else break;
		}
		return out;
	}
	/** Texts at the start of a piece's break items that stand before the piece itself. */
	function leadsOf(items: BItem[], s: number): PText[] {
		const out: PText[] = [];
		for (const it of items) {
			if (it.k === 'text' && it.t.e <= s) out.push(it.t);
			else if (it.k === 'node' || it.k === 'unit' || it.k === 'glue') {
				out.push(...leadsOf(it.k === 'node' ? it.kids : it.items, s));
				break;
			} else break;
		}
		return out;
	}
	function hasUnit(items: BItem[]): boolean {
		return items.some(
			(it) => it.k === 'unit' || it.k === 'glue' || (it.k === 'node' && hasUnit(it.kids))
		);
	}
	const typesetHtml = $derived(
		math && btree
			? stretches(tsHtml(btree, rootAt ?? rootHang(false), true), headed(btree), stopText)
			: ''
	);
	const treeHtml = $derived(
		btree && !math ? oneMark(bhtml(btree, true, rootAt ?? rootHang(false), true)) : typesetHtml
	);

	/**
	 * Adjacent highlights are one shape: a highlight with nothing between it and the
	 * next is joined to it (`data-join`), and the joined sides lose their reach and
	 * their rounding (polish.md, highlights). The pieces stay apart in the tree, so
	 * that each keeps its handle.
	 */
	/**
	 * A cut formula ends in an ellipsis at a term's end, in both prints (defect 113):
	 * cut just before the last sign that still fits (an operator, a relation or a
	 * comma), never inside a name or a number, and never after a sign left hanging.
	 * The plain print is text and the typeset one MathML, so the place is found here,
	 * the same way for both: before the sign's own text (plain) or its `<mo>` (typeset).
	 * Measured again when the width it has changes.
	 */
	function cutMark(node: HTMLElement) {
		// again whenever the formula drawn in it changes (a step chosen anew)
		void fallbackHtml;
		void parts;
		const box = node.parentElement!;
		const SIGNS = /^[=≠≤<≥>+\-*/%^•∘∧∨→↔∣∈∉⊆⊂⊇⊃∪∩×≡⊔⊓∆≃≅≈⊢,·]$/u;
		const check = () => {
			node.style.maxWidth = '';
			box.removeAttribute('data-cut');
			if (node.scrollWidth <= node.clientWidth + 0.5) return;
			// the room left beside the ellipsis
			box.setAttribute('data-cut', '');
			const left = node.getBoundingClientRect().left;
			const room = node.clientWidth;
			let at = 0;
			const fits = (x: number) => {
				if (x - left <= room && x - left > at) at = x - left;
			};
			for (const mo of node.querySelectorAll('mo'))
				if (SIGNS.test((mo.textContent ?? '').trim())) {
					// before the space drawn ahead of the sign, as the plain print cuts before its space
					const sp =
						mo.previousElementSibling?.tagName === 'mspace' ? mo.previousElementSibling : mo;
					fits(sp.getBoundingClientRect().left);
				}
			const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
			for (let t = walk.nextNode(); t; t = walk.nextNode()) {
				if (t.parentElement?.closest('math')) continue;
				const text = t.textContent ?? '';
				for (const m of text.matchAll(/ (?=(\S+))/gu)) {
					if (!SIGNS.test(m[1])) continue;
					const r = document.createRange();
					r.setStart(t, m.index);
					r.setEnd(t, m.index + 1);
					fits(r.getBoundingClientRect().left);
				}
			}
			if (at > 0) node.style.maxWidth = `${at}px`;
		};
		// on a change of the width it has only: the cut itself changes the box's
		let width = -1;
		const ro = new ResizeObserver(() => {
			const w = Math.round(box.parentElement?.clientWidth ?? 0);
			if (w === width) return;
			width = w;
			check();
		});
		if (box.parentElement) ro.observe(box.parentElement);
		check();
		const frame = requestAnimationFrame(check);
		// and when a face comes in: its letters' widths move every place a cut may fall
		const again = () => check();
		document.fonts.addEventListener('loadingdone', again);
		return () => {
			ro.disconnect();
			cancelAnimationFrame(frame);
			document.fonts.removeEventListener('loadingdone', again);
		};
	}
	function joinMarks(node: HTMLElement) {
		// again whenever the markup is drawn anew (a face coming in redraws it)
		void treeHtml;
		void fallbackHtml;
		void f;
		void tint;
		void math;
		let live = true;
		queueMicrotask(() => {
			if (!live) return;
			const marks = [...node.querySelectorAll('mark, .tint')].filter(
				(m) => !m.parentElement?.closest('mark, .tint')
			);
			for (const m of marks) m.removeAttribute('data-join');
			for (let i = 0; i + 1 < marks.length; i++) {
				const between = document.createRange();
				between.setStartAfter(marks[i]);
				between.setEndBefore(marks[i + 1]);
				if (between.collapsed || between.toString().trim() !== '') continue;
				if (between.cloneContents().querySelector('mi, mo, mn, mtext')) continue;
				const add = (m: Element, side: string) =>
					m.setAttribute('data-join', `${m.getAttribute('data-join') ?? ''} ${side}`.trim());
				add(marks[i], 'next');
				add(marks[i + 1], 'prev');
			}
		});
		return () => {
			live = false;
		};
	}

	const parts = $derived(tree ? [] : runs(drawn.f).map((r) => ({ ...r, pieces: [r.text] })));

	/** The piece pointed at or reached by keys, and the mark under the pointer. */
	let on = $state<number | null>(null);
	let onMark = $state<OpMark | 'inaccessible' | null>(null);
	let shown = $state(false);
	let at = $state<{ x: number; y: number; above: number } | null>(null);
	let root = $state<HTMLElement | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const piece = $derived(tree && on !== null ? tree.nodes.find((n) => n.index === on) : undefined);
	const ownMark = $derived.by(() => {
		if (!piece) return null;
		const m = piece.kids.find((k): k is PText => k.kind === 'text' && !!k.mark);
		return m?.mark ?? null;
	});
	const cardId = $props.id();

	onMount(() => {
		if (copyInstalled) return;
		copyInstalled = true;
		document.addEventListener('copy', onCopy);
	});

	/** The formula's own element, for finding the piece a key moves to. */
	function own(node: HTMLElement) {
		root = node;
		return () => {
			if (root === node) root = null;
		};
	}

	function place(el: Element) {
		const r = el.getBoundingClientRect();
		at = { x: Math.max(8, r.left), y: r.bottom + 6, above: r.top - 6 };
	}
	/**
	 * A card stays inside the window and off the line pointed at (polish.md,
	 * round 3): below the piece, or above it where the window ends first; moved
	 * left as far as it must.
	 */
	function inside(node: HTMLElement) {
		const a = at;
		if (!a) return;
		const r = node.getBoundingClientRect();
		const w = document.documentElement.clientWidth;
		const x = Math.max(8, Math.min(a.x, w - r.width - 8));
		const y =
			a.y + r.height > window.innerHeight - 8 && a.above - r.height >= 8 ? a.above - r.height : a.y;
		node.style.left = `${x}px`;
		node.style.top = `${y}px`;
	}

	function point(index: number | null, el: Element | null, mark: OpMark | 'inaccessible' | null) {
		if (index === on && mark === onMark) return;
		on = index;
		onMark = mark;
		const p = index === null ? undefined : tree?.nodes.find((n) => n.index === index);
		host?.pointVar(p && p.term.k === 'fvar' ? { ref: p.term.ref, name: p.text } : null);
		clearTimeout(timer);
		if (index === null) {
			shown = false;
			return;
		}
		if (el) place(el);
		timer = setTimeout(() => (shown = true), shown ? 0 : 160);
	}

	function over(e: PointerEvent) {
		if (!root) return;
		const t = e.target as Element;
		const el = t.closest('[data-p]');
		wasHere = wasAt(t);
		if (!el || !root.contains(el)) return point(null, null, null);
		const mk = t.closest('[data-mark]');
		const mark = t.closest('[data-inacc]')
			? 'inaccessible'
			: ((mk?.getAttribute('data-mark') as OpMark) ?? null);
		point(Number(el.getAttribute('data-p')), el, mark);
	}

	/**
	 * Pointing at a changed part shows what it was before the step (what-a-step-does.md):
	 * the part it replaced, when Lean's diff pairs them one to one, else the whole statement.
	 */
	let wasHere = $state<string | null>(null);
	function wasAt(t: Element): string | null {
		const m = t.closest('mark, .tint');
		if (!m || !root?.contains(m)) return null;
		const s = m.getAttribute('data-s');
		return wasFor(s === null ? null : Number(s));
	}
	/** What the changed part at text position `s` was (null: a typeset tint, which keeps no position). */
	function wasFor(s: number | null): string | null {
		const was = f.was;
		if (!was) return null;
		const k = s !== null ? partAt(drawn.f.spans, s) : was.parts?.length === 1 ? 0 : -1;
		return (k >= 0 ? was.parts?.[k] : undefined) ?? was.text;
	}

	function key(e: KeyboardEvent) {
		if (!tree || !root) return;
		const order = tree.nodes;
		const i = order.findIndex((n) => n.index === on);
		let next: number | null | undefined;
		if (e.key === 'ArrowRight') next = order[(i + 1) % order.length].index;
		else if (e.key === 'ArrowLeft') next = order[(i - 1 + order.length) % order.length].index;
		else if (e.key === 'Escape' && on !== null) next = null;
		if (next === undefined) return;
		e.preventDefault();
		e.stopPropagation();
		const el = next === null ? null : root.querySelector(`[data-p="${next}"]`);
		point(next, el, null);
		if (next !== null) shown = true;
	}

	const lit = $derived.by(() => {
		const v = host?.pointed;
		if (!v || !tree) return new Set<number>();
		return new Set(
			tree.nodes
				.filter(
					(n) =>
						n.term.k === 'fvar' && (v.ref && n.term.ref ? n.term.ref === v.ref : n.text === v.name)
				)
				.map((n) => n.index)
		);
	});

	/** The piece pointed at and the pieces lit with it, marked on the drawn markup (not redrawn). */
	$effect(() => {
		const el = root;
		const html = treeHtml;
		const o = on;
		const l = lit;
		if (!el || !html) return;
		const mine = (q: Element) => q.closest('.formula') === el;
		for (const q of el.querySelectorAll('.pc.on, .pc.same'))
			if (mine(q)) q.classList.remove('on', 'same');
		if (o === null && !l.size) return;
		for (const q of el.querySelectorAll('.pc[data-p]')) {
			if (!mine(q)) continue;
			const i = Number(q.getAttribute('data-p'));
			if (i === o) q.classList.add('on');
			if (l.has(i)) q.classList.add('same');
		}
	});

	const tabbable = $derived(!!tree && (rowFocus ? rowFocus.selected : true));

	/** A card only when it says more than the piece's own text. */
	function hasCard(p: PNode): boolean {
		if (wasHere || onMark || ownMark || headOf(p)) return true;
		// a numeral of Lean's default type says nothing its text does not
		if (p.term.k === 'lit' && p.term.type === 'ℕ') return false;
		if (p.term.type) return true;
		return p.term.k === 'fvar' && !!p.term.ref && !!host?.hyp(p.term.ref);
	}

	function headOf(p: PNode): string | undefined {
		if (p.term.k === 'const') return p.term.ref;
		if (p.term.k === 'sub') return p.term.head;
		return undefined;
	}
</script>

{#snippet text(pieces: string[])}{#each pieces as p, i (i)}{#if i}<wbr
			/>{/if}{#each inaccHeld(p) as q, j (j)}{#if q.inacc}<span class="inacc-hold">
					{q.name}<Inacc mark={q.s} card={!tree} />
				</span>{:else}{q.s}{/if}{/each}{/each}{/snippet}

<!-- Lean's text in the card: a generated name's mark drawn as the dagger here too (the mono cross reads as a plus) -->
{#snippet plainText(s: string)}{#each inaccParts(s) as q, j (j)}{#if q.inacc}<Inacc
				mark={q.s}
				card={false}
			/>{:else}{q.s}{/if}{/each}{/snippet}

{#snippet card(p: PNode)}
	{@const head = headOf(p)}
	{@const info = head ? names?.current[head] : undefined}
	{@const hyp = p.term.k === 'fvar' && p.term.ref ? host?.hyp(p.term.ref) : undefined}
	{@const mark = onMark ?? ownMark}
	{@const impl = mark && mark !== 'inaccessible' ? p.term.impl : undefined}
	{@const implInfo = impl ? names?.current[impl] : undefined}
	<span class="card" id={cardId} {@attach inside} role="tooltip">
		{#if wasHere !== null}
			<span class="was">
				<span class="was-head">{WORDS.wasBefore}</span><span class="was-text">
					<Self f={{ text: wasHere }} tint="none" />
				</span>
				{#if f.was?.how === 'sameName'}<span class="how">{WORDS.pairedByName}</span>{/if}
			</span>
		{/if}
		<span class="lean-text">
			<code>{@render plainText(p.text)}</code>{#if hyp}<code class="ty">
					{@render plainText(` : ${hyp.type}`)}
				</code>{:else if p.term.type}<code class="ty">
					{@render plainText(` : ${p.term.type}`)}
				</code>{/if}
		</span>
		{#if mark}<span class="gloss">{GLOSSARY[mark]}</span>{/if}
		{#if impl}
			<span class="head">
				<span class="kind">{WORDS.runs}</span><code class="full"><Name name={impl} /></code>
			</span>
			{#if implInfo?.type}<span class="type"><Self f={{ text: implInfo.type }} /></span>{/if}
			{#if implInfo?.doc}<span class="doc"><AuthorWords text={implInfo.doc} compact /></span>{/if}
		{:else if head && info}
			<span class="head">
				{#if info.kind}<span class="kind">{info.kind}</span>{/if}<code class="full">
					<Name name={head} />
				</code>
			</span>
			<span class="type"><Self f={{ text: info.type }} /></span>
			{#if drawn.rooted.has(head)}
				<span class="rooted">
					{WORDS.writtenRoot}<code>
						<span class="root">_root_.</span>{head}
					</code>{WORDS.rootHere}<code>{head}</code>{WORDS.rootNearer}
				</span>
			{/if}
			{#if info.doc}<span class="doc"><AuthorWords text={info.doc} compact /></span>{/if}
			{@const here = names?.here?.(head)}
			<!-- this card is a tooltip the pointer does not enter: where, as words; the chip's card carries the link -->
			{#if here}<span class="module">
					{here.kind === 'theorem' || here.kind === 'lemma'
						? WORDS.provedHere(here.line)
						: WORDS.definedHere(here.line)}
				</span>
			{:else if info.module}<span class="module"><Name name={info.module} /></span>{/if}
		{:else if head}
			<span class="head"><code class="full"><Name name={head} /></code></span>
		{/if}
	</span>
{/snippet}

{#if tree}
	<!-- One tab stop per formula: arrow keys move among its pieces, each a handle. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<span
		{@attach own}
		{@attach joinMarks}
		{@attach blockish}
		{@attach limits}
		{@attach giveWay}
		{@attach hug}
		class={[
			'formula',
			'pieces',
			math && 'typeset',
			headed(btree) && 'headed',
			btree && leadsWithUnit(btree) && (!math || opensWithUnit(typesetHtml)) && 'ld'
		]}
		style:--hr={rootAt?.base[1]}
		role="group"
		aria-label={math ? f.text : undefined}
		data-lean-root={math ? '' : undefined}
		data-lean={math ? f.text : undefined}
		aria-describedby={shown && piece && hasCard(piece) ? cardId : undefined}
		tabindex={tabbable ? 0 : -1}
		onpointerover={over}
		onpointerleave={() => point(null, null, null)}
		onkeydown={key}
		onblur={() => point(null, null, null)}
	>
		<!-- every text in it is escaped (esc); the rest is our own markup -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html treeHtml}{#if shown && piece && hasCard(piece)}{@render card(
				piece
			)}{/if}{#if (stop || tail) && !math}{@render stopSpan()}{:else if tail}<span
				class="tailbox"
				{@attach carry}
			>
				{@render tail()}
			</span>{/if}
	</span>
{:else}
	<!-- data-ranges="none": the data brought no sub-term ranges for a text of three words or more (the audit counts them) -->
	<span
		class={[
			'formula',
			clip && 'clip',
			plainMath && 'typeset',
			fallback && headed(fallback) && 'headed',
			fallback && leadsWithUnit(fallback) && (!plainMath || opensWithUnit(fallbackHtml)) && 'ld'
		]}
		style:--hr={rootAt?.base[1]}
		title={clip ? f.text : undefined}
		aria-label={plainMath ? f.text : undefined}
		data-lean-root={plainMath ? '' : undefined}
		data-lean={plainMath ? f.text : undefined}
		data-ranges={fallback && /\S\s+\S+\s+\S/u.test(f.text) ? 'none' : undefined}
		{@attach joinMarks}
		{@attach blockish}
		{@attach giveWay}
		{@attach hug}
	>
		<!-- every text in it is escaped (esc); the rest is our own markup -->
		<!-- eslint-disable svelte/no-at-html-tags -->
		{#if clip}<span class="cut" {@attach cutMark}>
				{#if plainMath}{@html fallbackHtml}{:else}{#each parts as part, i (i)}{#if part.tint && tint !== 'none'}<mark>
								{@render text(part.pieces)}
							</mark>{:else}{@render text(part.pieces)}{/if}{/each}{/if}
			</span>{:else if fallback || plainMath}{@html fallbackHtml}{:else}{#each parts as part, i (i)}{#if part.tint && tint !== 'none'}<mark>
						{@render text(part.pieces)}
					</mark>{:else}{@render text(
						part.pieces
					)}{/if}{/each}{/if}{#if (stop || tail) && !plainMath}{@render stopSpan()}{:else if tail}<span
				class="tailbox"
				{@attach carry}
			>
				{@render tail()}
			</span>{/if}
		<!-- eslint-enable svelte/no-at-html-tags -->
	</span>
{/if}

{#snippet stopSpan()}<span class="stop" {@attach tailInside}>
		{stop}{@render tail?.()}
	</span>{/snippet}

<style>
	/* the sentence's stop, set in the sentence's face; typeset, it is in the last stretch */
	.formula :global(.stop) {
		font-family: var(--sans);
		white-space: nowrap;
	}
	.formula {
		font-family: var(--math);
		font-style: normal;
		font-variant-numeric: lining-nums;
		white-space: pre-wrap;
		overflow-wrap: normal;
	}
	/* a sign and the first word it leads: no break between them; inside what follows, the formula's own */
	.formula :global(.gl) {
		white-space: nowrap;
	}
	/* what follows the sign may wrap inside; the sign itself (an operation mark, a tint) may not break after */
	.formula :global(.gl > :not(.mk, mark)) {
		white-space: pre-wrap;
	}
	/* a long name glued to the text before it (`IsClosed[Pseudo…]`), however deep in the glue,
	   flows on from it and breaks at its dots there (defect 92) (as a box of its own it could not leave the glue's line); a
	   piece of it wider than a narrow column breaks where it must, not past the page's edge */
	.formula :global(.gl .nm) {
		display: inline;
		overflow-wrap: anywhere;
	}
	/* (in a unit of its own inside the glue, a name is again one piece) */
	.formula :global(.gl .u .nm) {
		display: inline-block;
		overflow-wrap: normal;
	}
	/* a unit of the break structure, and a long name: each moves to the next line whole,
	   and breaks inside only when it is wider than its line */
	.formula :global(:is(.u, .nm)) {
		display: inline-block;
	}
	/* a sign before a broken unit sits on the unit's first line; a word before a formula, on its first */
	.formula,
	.formula :global(.u) {
		baseline-source: first;
	}
	.formula :global(.nm) {
		max-width: 100%;
	}
	/* a long number flows on from what precedes it and breaks between its digits where its line ends */
	.formula :global(.nm.num),
	.formula :global(.gl .u .nm.num) {
		display: inline;
	}
	/*
	 * Rule 8: a line that continues a unit is indented by the levels it is
	 * under (hang.ts): a hanging indent, the padding taken back on the first
	 * line, so a unit on a further line has the line's width to fill.
	 */
	/* a step: 1 em, or on a narrow column (a deep row on a phone) 6% of the column's width (a row's body is a container) */
	.formula {
		--step: calc(min(1em, 6cqi) * var(--give, 1));
	}
	/* an engine without container units keeps the plain 1 em step (a custom property is not
	   checked when declared: a fallback declaration before it would never be used) */
	@supports not (width: 1cqi) {
		.formula {
			--step: calc(1em * var(--give, 1));
		}
	}
	.formula :global(.u) {
		padding-left: calc(var(--h0) * var(--step));
		text-indent: calc(-1 * var(--h0) * var(--step));
		max-width: 100%;
	}
	.formula:global([data-block]):not(.headed, .clip) {
		padding-left: calc(var(--hr, 1) * var(--step));
		text-indent: calc(-1 * var(--hr, 1) * var(--step));
	}
	.formula:global([data-block]) :global(.u) {
		padding-left: calc(var(--h1) * var(--step));
		text-indent: calc(-1 * var(--h1) * var(--step));
	}
	/*
	 * A unit that opens its parent starts the parent's first line, where the
	 * parent's hang is given back. It takes that room by a negative margin
	 * (the parent's first line then not indented back): sized to the parent's
	 * narrower box instead, it would break needlessly.
	 */
	.formula :global(.u.op) {
		margin-left: calc(-1 * var(--p0) * var(--step));
		max-width: calc(100% + var(--p0) * var(--step));
	}
	.formula:global([data-block]) :global(.u.op) {
		margin-left: calc(-1 * var(--p1) * var(--step));
		max-width: calc(100% + var(--p1) * var(--step));
	}
	.formula :global(.u.ld),
	.formula:global([data-block]) :global(.u.ld),
	.formula.ld:global([data-block]):not(.headed, .clip) {
		text-indent: 0;
	}
	.formula :global(.nm),
	.card {
		padding-left: 0;
		text-indent: 0;
	}
	/* Rule 9: `h :` and the statement beside it, whose further lines hang from where it starts */
	.headed {
		display: inline-flex;
		align-items: baseline;
		column-gap: 0.25em;
		max-width: 100%;
	}
	/* typeset, the lines break only where the break structure says (stretches.ts): each stretch
	   between two breaks is a no-wrap span, and the `<wbr>` between them stands directly in a
	   block that wraps (the formula, a unit, a long name: `.blk`), with no box around it that does not:
	   the one form all three engines honour. Each run is one MathML formula, an atomic box an
	   engine would otherwise break beside, so nothing but the stretches holds them together */
	.formula.typeset,
	.formula.typeset :global(.blk) {
		white-space: normal;
	}
	.formula.typeset :global(.nw),
	.formula.typeset :global(.nw :not(.blk)) {
		white-space: nowrap;
	}
	/* typeset, the colon's own medium space is the gap */
	.headed.typeset {
		column-gap: 0;
	}
	.headed > :global(.hd) {
		flex: none;
		text-indent: 0;
	}
	.headed > :global(.u:not(.hd)) {
		min-width: 0;
	}
	.clip {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		display: inline-block;
		max-width: 100%;
		vertical-align: bottom;
	}
	.clip {
		display: inline-flex;
		align-items: baseline;
	}
	/*
	 * A clipped formula keeps to one line of its text: a tall piece (a root, a power)
	 * does not make the line taller, so a row of them stands level with its words.
	 * The box that cuts it at the side reaches half a line above and below, taken back
	 * by its margins, so that the ink of a tall piece is not cut.
	 */
	.formula.clip :global(math) {
		math-style: compact;
		margin-block: -0.5em;
	}
	/* (not cut itself, the ink would be cut above: as narrow as its place lets it be) */
	.clip {
		overflow: visible;
		min-width: 0;
	}
	.clip > .cut {
		min-width: 0;
		overflow: hidden;
		padding-block: 0.5em;
		margin-block: -0.5em;
	}
	.clip:global([data-cut])::after {
		content: '…';
		flex: none;
	}
	/*
	 * A highlight reaches 1 px past the glyphs and moves nothing: 1 px of padding,
	 * taken back by the margin at the sides (polish.md, highlights). Joined sides
	 * (`joinMarks`) meet edge to edge, square.
	 */
	.formula :global(mark),
	.formula :global(.tint) {
		background: var(--violet-bg);
		color: inherit;
		border-radius: var(--r-mark);
		padding: 1px;
		margin: 0 -1px;
	}
	/* A change drawn by the picture of how a proof moves (shape/marks.ts): what goes at the
	   next step has short slanted ticks under it; what came at this step is shaded, with a
	   line under it; a part that came and goes has both. Told apart by their pattern, not by
	   colour alone; no mark takes room. */
	.formula :global(:is(mark, .tint)[data-how]) {
		/* (no padding taken back by a margin: in a typeset formula a row's margin is not
		   honoured everywhere, and the mark would widen it) */
		padding: 0;
		margin: 0;
		border-radius: 0;
	}
	.formula :global(:is(mark, .tint)[data-how='went']) {
		background: repeating-linear-gradient(120deg, var(--ink-2) 0 1px, transparent 1px 3px) 0 100% /
			100% 3px no-repeat;
	}
	.formula :global(:is(mark, .tint)[data-how='came']) {
		box-shadow: inset 0 -1.25px var(--ink-2);
	}
	.formula :global(:is(mark, .tint)[data-how='both']) {
		background:
			repeating-linear-gradient(120deg, var(--ink-2) 0 1px, transparent 1px 3px) 0 100% / 100% 3px
				no-repeat,
			var(--violet-bg);
		box-shadow: inset 0 -1.25px var(--ink-2);
	}
	.formula :global(mark[data-join~='next']),
	.formula :global(.tint[data-join~='next']) {
		padding-right: 0;
		margin-right: 0;
		border-top-right-radius: 0;
		border-bottom-right-radius: 0;
	}
	.formula :global(mark[data-join~='prev']),
	.formula :global(.tint[data-join~='prev']) {
		padding-left: 0;
		margin-left: 0;
		border-top-left-radius: 0;
		border-bottom-left-radius: 0;
	}
	.pieces {
		border-radius: 3px;
	}
	.rooted {
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.rooted code {
		font-style: normal;
		font-family: var(--mono);
		font-size: 0.78rem;
		margin: 0 0.25rem;
	}
	.root {
		color: var(--ink-3);
	}
	.pieces:focus-visible {
		outline: 2px solid var(--teal);
		outline-offset: 2px;
	}
	.formula :global(.pc.on) {
		background: color-mix(in srgb, var(--teal) 10%, transparent);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--teal) 25%, transparent);
		border-radius: 2px;
	}
	.formula :global(.pc.same) {
		background: var(--gold-bg);
		border-radius: 2px;
	}
	/* ℕ and ℤ division and subtraction: Lean's operation, not school arithmetic */
	.formula :global(.mk) {
		text-decoration: underline dotted var(--amber-line);
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
	/* A name's end and its mark, in one box that does not wrap: the mark never leaves its name.
	   Its own indent: inside a hanging unit it would take the unit's. */
	.formula :global(.inacc-hold) {
		display: inline-block;
		white-space: nowrap;
		text-indent: 0;
	}
	/* An inaccessible name's mark: the text font's dagger, small, in secondary ink, never an operator. */
	.formula :global(mtext.inacc) {
		font-family: 'STIX Two Text', var(--serif);
		font-style: normal;
		color: var(--ink-2);
	}
	.formula :global(math) {
		font-family: 'vlean STIX Two Math', var(--math);
		font-size: 1.06em;
		math-style: normal;
	}
	/* Scripts shrink one level only: a script inside a script (or a fraction in an exponent)
	   keeps the first script level's size, so nothing falls far below 10.5 px. */
	.formula
		:global(
			:is(:is(msup, msub, msubsup, munder, mover) > :not(:first-child), mfrac > *)
				:is(:is(msup, msub, msubsup, munder, mover) > :not(:first-child), mfrac > *)
		) {
		math-depth: 1;
	}
	.card {
		position: fixed;
		z-index: 40;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		width: max-content;
		max-width: min(26rem, calc(100vw - 16px));
		padding: 0.5rem 0.7rem 0.6rem;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		border-radius: 8px;
		box-shadow: 0 8px 24px color-mix(in srgb, var(--shadow) 12%, transparent);
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.4rem;
		white-space: normal;
		color: var(--ink);
		pointer-events: none;
	}
	.lean-text code {
		font-family: var(--mono);
		font-size: 0.8rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.ty {
		color: var(--ink-2);
	}
	/* what a changed part was before the step, above the part as it is now */
	.was {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.5rem;
		padding-bottom: 0.3rem;
		margin-bottom: 0.3rem;
		border-bottom: 1px solid var(--hairline);
	}
	.was-head {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.was-text {
		color: var(--ink-2);
	}
	.how {
		flex-basis: 100%;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.gloss {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink);
		padding-left: 0.5rem;
		border-left: 2px dotted var(--amber-line);
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		flex-wrap: wrap;
		padding-top: 0.3rem;
		border-top: 1px solid var(--hairline);
	}
	.kind {
		font-family: var(--mono);
		font-size: 0.75rem;
		color: var(--ink-2);
	}
	.full {
		font-family: var(--mono);
		font-size: 0.8rem;
	}
	.doc {
		display: block;
		max-height: 10rem;
		overflow: hidden;
	}
	.module {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	@media (max-width: 600px) {
		.formula:not(.clip) {
			white-space: normal;
		}
	}
</style>
