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
	import { hangOf, rootHang, slackOf, type Hang } from './hang.svelte';
	import {
		GLOSSARY,
		WORDS,
		layout,
		pieceTree,
		breakTree,
		bracketTerms,
		type BItem,
		wrapPlan,
		type WrapItem,
		type Formula as FormulaT,
		type PNode,
		type PText,
		type OpMark
	} from '#lib/derive/index.js';
	import { onMount } from 'svelte';
	import AuthorWords from './AuthorWords.svelte';
	import MathNodes from './MathNodes.svelte';
	import Self from './Formula.svelte';
	import Name from './Name.svelte';
	import { getNames, getPieces, getRowFocus } from './context';
	import { inaccParts, runs } from './format';
	import { unroot } from './rootname';
	import Inacc from './Inacc.svelte';
	import { lens } from './lens.svelte.js';

	interface Props {
		f: FormulaT;
		/** Tint colour family for changed parts. */
		tint?: 'rewrite' | 'none';
		/** Single line, cut with an ellipsis (the full text is in the title). */
		clip?: boolean;
	}

	let { f, tint = 'rewrite', clip = false }: Props = $props();

	const host = getPieces();
	const names = getNames();
	const rowFocus = getRowFocus();

	/** The formula as drawn: `_root_.` cut before a known name (see `rootname.ts`). */
	const drawn = $derived(
		unroot(
			{ text: f.text, spans: f.spans, terms: clip ? undefined : (f.terms ?? lookup(f.text)) },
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
		if (!host) return undefined;
		const whole = host.terms(text);
		if (whole) return whole;
		const m = /^([^\s:()]+) (:|:=) ([\s\S]+)$/u.exec(text);
		if (!m) return undefined;
		const rest = host.terms(m[3]);
		if (!rest) return undefined;
		const k = Array.from(m[1]).length + m[2].length + 2;
		return [
			{ s: 0, e: k - m[2].length - 2, k: 'fvar' },
			...rest.map((t) => ({ ...t, s: t.s + k, e: t.e + k }))
		];
	}
	const tree = $derived(terms?.length ? pieceTree(drawn.f.text, terms, drawn.f.spans) : null);
	const math = $derived(tree && lens.typeset ? layout(tree) : null);
	/** How the plain formula breaks: by Lean's term tree (breaks.ts). */
	const btree = $derived(tree && !math ? breakTree(tree) : null);
	/** The text of a list of break items, as drawn. */
	function itemsText(items: BItem[]): string {
		return items
			.map((it) => (it.k === 'text' ? it.t.text : itemsText(it.k === 'node' ? it.kids : it.items)))
			.join('');
	}
	/** The parts of a list that go whole onto a line: its words (a no-break space joins), and its units. */
	function partsOf(items: BItem[]): string[] {
		const units: string[] = [];
		const walk = (list: BItem[]) => {
			for (const it of list) {
				if (it.k === 'unit') units.push(itemsText(it.items));
				else if (it.k !== 'text') walk(it.k === 'node' ? it.kids : it.items);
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
	/** Whether a list's first piece (through the pieces that wrap it) is a unit, which then opens it. */
	function leadsWithUnit(items: BItem[]): boolean {
		const first = items[0];
		if (!first || first.k === 'text') return false;
		return first.k === 'unit' || leadsWithUnit(first.k === 'node' ? first.kids : first.items);
	}
	/** `h : …`: the statement hangs from where it starts, beside its name (rule 9). */
	const headed = (items: BItem[] | null | undefined) => items?.[0]?.k === 'unit' && !!items[0].head;

	/**
	 * A formula that stands as a block (a flex item, a board's line) indents
	 * the lines that continue it, one step (rule 8); in a sentence it flows
	 * with the words.
	 */
	function blockish(node: HTMLElement) {
		const mark = () =>
			node.toggleAttribute('data-block', getComputedStyle(node).display !== 'inline');
		// a formula made before it is in the page (a keyed block entering) is read once it is
		if (node.isConnected) mark();
		else requestAnimationFrame(mark);
	}
	/** No ranges in the data: the brackets' ranges, for breaking only. */
	const fallback = $derived(
		!tree && !clip
			? breakTree(pieceTree(drawn.f.text, bracketTerms(drawn.f.text), drawn.f.spans))
			: null
	);
	/** The formula's own hang (rule 8), capped by its slack as a unit's is (hang.ts). */
	const rootOf = (items: BItem[]) =>
		rootHang(headed(items), slackOf(itemsText(items), partsOf(items)));
	const rootAt = $derived(btree ? rootOf(btree) : fallback ? rootOf(fallback) : null);
	/** Long names (a dot or an underscore in them) as one piece, with their break points. */
	function nameRuns(s: string): { name: boolean; text: string; pieces: string[] }[] {
		const out: { name: boolean; text: string; pieces: string[] }[] = [];
		for (const part of s.split(/([^\s()[\]{},]{12,})/u)) {
			if (!part) continue;
			const name = part.length >= 12 && /[._]/u.test(part) && !/\s/u.test(part);
			out.push({ name, text: part, pieces: name ? part.split(/(?<=[._])/u) : [part] });
		}
		return out;
	}
	/** Where the typeset formula may break (nothing to break: one chunk). */
	const wrap = $derived.by(() => {
		if (!math) return null;
		const w = wrapPlan(math);
		return w.length > 1 || w[0].k === 'group' ? w : null;
	});

	/** A formula wider than its room scrolls; a fade marks the edge where it is cut. */
	function cutEdges(node: HTMLElement) {
		const update = () => {
			const over = node.scrollWidth > node.clientWidth + 1;
			const left = node.scrollLeft > 1;
			const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 1;
			if (!over) delete node.dataset.cut;
			else node.dataset.cut = left && right ? 'both' : left ? 'left' : 'right';
		};
		const ro = new ResizeObserver(update);
		ro.observe(node);
		for (const c of node.children) ro.observe(c);
		node.addEventListener('scroll', update, { passive: true });
		update();
		return () => {
			ro.disconnect();
			node.removeEventListener('scroll', update);
		};
	}

	/**
	 * Adjacent highlights are one shape: a highlight with nothing between it and the
	 * next is joined to it (`data-join`), and the joined sides lose their reach and
	 * their rounding (polish.md, highlights). The pieces stay apart in the tree, so
	 * that each keeps its handle.
	 */
	function joinMarks(node: HTMLElement) {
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
	let at = $state<{ x: number; y: number } | null>(null);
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
		at = { x: Math.max(8, Math.min(r.left, window.innerWidth - 360)), y: r.bottom + 6 };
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
		if (!el || !root.contains(el)) return point(null, null, null);
		const mk = t.closest('[data-mark]');
		const mark = t.closest('[data-inacc]')
			? 'inaccessible'
			: ((mk?.getAttribute('data-mark') as OpMark) ?? null);
		point(Number(el.getAttribute('data-p')), el, mark);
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

	const tabbable = $derived(!!tree && (rowFocus ? rowFocus.selected : true));

	/** A card only when it says more than the piece's own text. */
	function hasCard(p: PNode): boolean {
		if (onMark || ownMark || p.term.type || headOf(p)) return true;
		return p.term.k === 'fvar' && !!p.term.ref && !!host?.hyp(p.term.ref);
	}

	function headOf(p: PNode): string | undefined {
		if (p.term.k === 'const') return p.term.ref;
		if (p.term.k === 'sub') return p.term.head;
		return undefined;
	}
</script>

{#snippet text(pieces: string[])}{#each pieces as p, i (i)}{#if i}<wbr
			/>{/if}{#each inaccParts(p) as q, j (j)}{#if q.inacc}<Inacc
					mark={q.s}
					card={!tree}
				/>{:else}{q.s}{/if}{/each}{/each}{/snippet}

<!-- A piece of text: Lean's operation mark, a tint, or plain; a long name is one
     piece that may break after a dot or an underscore only when wider than its line -->
{#snippet ptext(k: PText)}{#if k.mark}<span class="mk" data-mark={k.mark}>
			{k.text}
		</span>{:else if k.tint && tint !== 'none'}<mark>
			{@render words(k.text)}
		</mark>{:else}{@render words(k.text)}{/if}{/snippet}

{#snippet words(s: string)}{#each nameRuns(s) as r, i (i)}{#if r.name}<span class="nm">
				{@render text(r.pieces)}
			</span>{:else}{@render text([r.text])}{/if}{/each}{/snippet}

<!-- The break structure (breaks.ts): units move to the next line whole; pieces are handles -->
<!-- `at`: where the enclosing unit's lines start (hang.ts); `start`: whether the list opens that unit's first line -->
{#snippet bitems(
	list: BItem[],
	live: boolean,
	at: Hang,
	start: boolean
)}{#each list as it, i (i)}{#if it.k === 'text'}{@render ptext(
				it.t
			)}{:else if it.k === 'unit'}{@const h = hangOf(
				at,
				start && i === 0,
				slackOf(itemsText(it.items), partsOf(it.items)),
				leadSign(it.items)
			)}{@const opens = start && i === 0}<span
				class={['u', it.head && 'hd', opens && 'op', leadsWithUnit(it.items) && 'ld']}
				style:--h0={h.hang[0]}
				style:--h1={h.hang[1]}
				style:--p0={opens ? at.cont[0] - at.left[0] : undefined}
				style:--p1={opens ? at.cont[1] - at.left[1] : undefined}
			>
				{@render bitems(it.items, live, h.at, true)}
			</span>{:else if it.k === 'glue'}<span class="gl">
				{@render bitems(it.items, live, at, start && i === 0)}
			</span>{:else if live && it.n.term.k !== 'bracket'}<span
				class={['pc', on === it.n.index && 'on', lit.has(it.n.index) && 'same']}
				data-p={it.n.index}
			>
				{@render bitems(it.kids, live, at, start && i === 0)}
			</span>{:else}{@render bitems(it.kids, live, at, start && i === 0)}{/if}{/each}{/snippet}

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
	<span
		class="card"
		id={cardId}
		role="tooltip"
		style:left="{at?.x ?? 0}px"
		style:top="{at?.y ?? 0}px"
	>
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

{#snippet chunk(it: WrapItem)}
	{#if it.k === 'math'}<math><MathNodes ms={it.ms} {on} /></math>{:else}<span class="wrap">
			{#each it.items as sub, i (i)}{@render chunk(sub)}{/each}
		</span>{/if}
{/snippet}

{#if tree}
	<!-- One tab stop per formula: arrow keys move among its pieces, each a handle. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<span
		{@attach own}
		{@attach math ? cutEdges : undefined}
		{@attach joinMarks}
		{@attach blockish}
		class={[
			'formula',
			'pieces',
			math && 'typeset',
			!math && headed(btree) && 'headed',
			btree && leadsWithUnit(btree) && 'ld'
		]}
		style:--hr={rootAt?.base[1]}
		role="group"
		aria-label={math ? f.text : undefined}
		aria-describedby={shown && piece && hasCard(piece) ? cardId : undefined}
		tabindex={tabbable ? 0 : -1}
		onpointerover={over}
		onpointerleave={() => point(null, null, null)}
		onkeydown={key}
		onblur={() => point(null, null, null)}
	>
		{#if math && wrap}
			<span class="wrap" data-lean-root data-lean={f.text}>
				{#each wrap as it, i (i)}{@render chunk(it)}{/each}
			</span>
		{:else if math}
			<math data-lean-root data-lean={f.text}><MathNodes ms={math} {on} /></math>
		{:else}
			{@render bitems(btree ?? [], true, rootAt ?? rootHang(false), true)}
		{/if}{#if shown && piece && hasCard(piece)}{@render card(piece)}{/if}
	</span>
{:else}
	<!-- data-ranges="none": the data brought no sub-term ranges for a text of three words or more (the audit counts them) -->
	<span
		class={[
			'formula',
			clip && 'clip',
			fallback && headed(fallback) && 'headed',
			fallback && leadsWithUnit(fallback) && 'ld'
		]}
		style:--hr={rootAt?.base[1]}
		title={clip ? f.text : undefined}
		data-ranges={fallback && /\S\s+\S+\s+\S/u.test(f.text) ? 'none' : undefined}
		{@attach joinMarks}
		{@attach blockish}
	>
		{#if fallback}{@render bitems(
				fallback,
				false,
				rootAt ?? rootHang(false),
				true
			)}{:else}{#each parts as part, i (i)}{#if part.tint && tint !== 'none'}<mark>
						{@render text(part.pieces)}
					</mark>{:else}{@render text(part.pieces)}{/if}{/each}{/if}
	</span>
{/if}

<style>
	.formula {
		font-family: var(--math);
		font-style: normal;
		font-variant-numeric: lining-nums;
		white-space: pre-wrap;
		overflow-wrap: normal;
	}
	/* a sign and the first word it leads: no break between them; inside what follows, the formula's own */
	.gl {
		white-space: nowrap;
	}
	/* what follows the sign may wrap inside; the sign itself (an operation mark, a tint) may not break after */
	.gl > :global(:not(.mk, mark)) {
		white-space: pre-wrap;
	}
	/* a long name glued to the text before it (`IsClosed[Pseudo…]`) flows on from it and breaks
	   after its dots there (as a box of its own it could not leave the glue's line); a
	   piece of it wider than a narrow column breaks where it must, not past the page's edge */
	.gl > .nm {
		display: inline;
		overflow-wrap: anywhere;
	}
	/* a unit of the break structure, and a long name: each moves to the next line whole,
	   and breaks inside only when it is wider than its line */
	.u,
	.nm {
		display: inline-block;
	}
	/* a sign before a broken unit sits on the unit's first line; a word before a formula, on its first */
	.u,
	.formula {
		baseline-source: first;
	}
	.nm {
		max-width: 100%;
	}
	/*
	 * Rule 8: a line that continues a unit is indented by the levels it is
	 * under (hang.ts): a hanging indent, the padding taken back on the first
	 * line, so a unit on a further line has the line's width to fill.
	 */
	/* a step: 1 em, or on a narrow column (a deep row on a phone) 6% of the column's width (a row's body is a container) */
	.formula {
		--step: min(1em, 6cqi);
	}
	.u {
		padding-left: calc(var(--h0) * var(--step));
		text-indent: calc(-1 * var(--h0) * var(--step));
		max-width: 100%;
	}
	.formula:global([data-block]):not(.headed, .clip, .typeset) {
		padding-left: calc(var(--hr, 1) * var(--step));
		text-indent: calc(-1 * var(--hr, 1) * var(--step));
	}
	:global([data-block]) .u {
		padding-left: calc(var(--h1) * var(--step));
		text-indent: calc(-1 * var(--h1) * var(--step));
	}
	/*
	 * A unit that opens its parent starts the parent's first line, where the
	 * parent's hang is given back. It takes that room by a negative margin
	 * (the parent's first line then not indented back): sized to the parent's
	 * narrower box instead, it would break needlessly.
	 */
	.u.op {
		margin-left: calc(-1 * var(--p0) * var(--step));
		max-width: calc(100% + var(--p0) * var(--step));
	}
	:global([data-block]) .u.op {
		margin-left: calc(-1 * var(--p1) * var(--step));
		max-width: calc(100% + var(--p1) * var(--step));
	}
	.u.ld,
	:global([data-block]) .u.ld,
	.formula.ld:global([data-block]):not(.headed, .clip, .typeset) {
		text-indent: 0;
	}
	.nm,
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
	.headed > .hd {
		flex: none;
		text-indent: 0;
	}
	.headed > .u:not(.hd) {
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
	/*
	 * A highlight reaches 1 px past the glyphs and moves nothing: 1 px of padding,
	 * taken back by the margin at the sides (polish.md, highlights). Joined sides
	 * (`joinMarks`) meet edge to edge, square.
	 */
	mark,
	.typeset :global(.tint) {
		background: var(--violet-bg);
		color: inherit;
		border-radius: var(--r-mark);
		padding: 1px;
		margin: 0 -1px;
	}
	.formula :global(mark[data-join~='next']),
	.typeset :global(.tint[data-join~='next']) {
		padding-right: 0;
		margin-right: 0;
		border-top-right-radius: 0;
		border-bottom-right-radius: 0;
	}
	.formula :global(mark[data-join~='prev']),
	.typeset :global(.tint[data-join~='prev']) {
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
	.pc.on,
	.typeset :global(.pc.on) {
		background: color-mix(in srgb, var(--teal) 10%, transparent);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--teal) 25%, transparent);
		border-radius: 2px;
	}
	.pc.same {
		background: var(--gold-bg);
		border-radius: 2px;
	}
	/* ℕ and ℤ division and subtraction: Lean's operation, not school arithmetic */
	.mk,
	.typeset :global(.mk) {
		text-decoration: underline dotted var(--amber-line);
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
	/* An inaccessible name's mark: the text font's dagger, small, in secondary ink, never an operator. */
	.typeset :global(mtext.inacc) {
		font-family: 'STIX Two Text', var(--serif);
		font-style: normal;
		color: var(--ink-2);
	}
	math {
		font-family: 'vlean STIX Two Math', var(--math);
		font-size: 1.06em;
		math-style: normal;
	}
	/* An inline flex box takes its baseline from the math's main line even while it scrolls,
	   so the row's words, the name and the formula share one baseline however tall it is. */
	/* Scripts shrink one level only: a script inside a script (or a fraction in an exponent)
	   keeps the first script level's size, so nothing falls far below 10.5 px. */
	.typeset
		:global(
			:is(:is(msup, msub, msubsup, munder, mover) > :not(:first-child), mfrac > *)
				:is(:is(msup, msub, msubsup, munder, mover) > :not(:first-child), mfrac > *)
		) {
		math-depth: 1;
	}
	.typeset {
		display: inline-flex;
		align-items: baseline;
		max-width: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		padding-block: 0.45em;
		margin-block: -0.45em;
		vertical-align: baseline;
		white-space: normal;
	}
	/* A typeset formula breaks at its outermost relation, then `+` `-`, then `·`;
	   the operator starts each new line, indented one step (a hanging indent). */
	.wrap {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0;
		padding-left: 1.3em;
		min-width: 0;
		max-width: 100%;
		box-sizing: border-box;
	}
	.wrap > :global(:first-child) {
		margin-left: -1.3em;
	}
	.typeset:global([data-cut='right']) {
		mask-image: linear-gradient(to right, #000 calc(100% - 2.5em), transparent);
	}
	.typeset:global([data-cut='left']) {
		mask-image: linear-gradient(to left, #000 calc(100% - 2.5em), transparent);
	}
	.typeset:global([data-cut='both']) {
		mask-image: linear-gradient(
			to right,
			transparent,
			#000 2.5em,
			#000 calc(100% - 2.5em),
			transparent
		);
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
