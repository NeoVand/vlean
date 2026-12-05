<!--
	How a proof moves: one row per step; what is known on the left, the step in
	the middle, what is left to prove on the right. The rows are a grid, so
	formulas wrap as on the page; the lines are one SVG over it, measured from
	the boxes after layout, on resize and when the fonts arrive.

	Lines: a thread of "left to prove" runs straight down one x per column; a
	use runs as one curve from a fact's box to its step's icon, each on its own
	track so that no two lie on each other; a claim proved inside crosses level
	from its tick to the fact it became. Pointing at a box or a step makes its
	own lines stronger and the others fainter; nothing needs it.
-->
<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Flag from '@lucide/svelte/icons/flag';
	import type { ProofModel } from '#lib/derive/index.js';
	import { SHAPE } from '#lib/reading/sentences.js';
	import Say from '#lib/side/Say.svelte';
	import { KIND_ICONS } from '#lib/side/kinds.js';
	import { SvelteSet } from 'svelte/reactivity';
	import { untrack } from 'svelte';
	import { sameDrawing, touched, watch } from '#lib/ui/settle.js';
	import { movesOf, type MoveRow } from './moves';

	let {
		model,
		onpick,
		again = false
	}: {
		model: ProofModel;
		/** A step's row, or a box, was pressed: the id of the step's row. */
		onpick?: (rowId: string) => void;
		/** Not the first picture on the page: one sentence in place of the caption. */
		again?: boolean;
	} = $props();

	const moves = $derived(movesOf(model));
	/** The proof has a claim that crosses: the caption says what that is. */
	const crosses = $derived(moves.rows.some((r) => r.known.some((k) => k.proved)));
	/** Each box's row, for `onpick`. */
	const rowOfBox = $derived.by(() => {
		return new Map<string, MoveRow>(
			moves.rows.flatMap((r) => [...r.known, ...r.left].map((b) => [b.id, r] as const))
		);
	});

	type Line = { d: string; kind: 'join' | 'use' | 'cross'; ends: string[] };
	let grid: HTMLDivElement | undefined = $state();
	let section: HTMLElement | undefined = $state();
	/**
	 * Whether the picture fits its box with each lane as wide as its longest
	 * unbreakable piece (null until measured). A picture that would fit only by
	 * cutting its formulas sideways is not drawn: a cut through a formula's middle
	 * line reads as a different statement, and no mark repairs that.
	 */
	let fits: boolean | null = $state(null);
	/** A picture before this one on the page is drawn: "the same kind of picture as above" holds. */
	let afterOne = $state(false);
	let lines: Line[] = $state([]);
	let size = $state({ w: 0, h: 0 });
	/** Boxes shown whole (pressed). */
	const whole = new SvelteSet<string>();
	/** Boxes whose statement is longer than the box shows: they end with a mark and say so. */
	let cut: string[] = $state([]);
	/** The box or step pointed at: its lines stronger, the others fainter. */
	let hot: string | null = $state(null);

	function pick(r: MoveRow | undefined) {
		if (r?.row) onpick?.(r.row.id);
	}
	function press(id: string) {
		if (whole.has(id)) whole.delete(id);
		else whole.add(id);
		pick(rowOfBox.get(id));
	}

	/** Where a thread runs inside its column: this far in from the box's left edge. */
	const IN = 14;
	/** The corner of a line that turns. */
	const R = 6;
	/** Below a box's four lines, typeset glyphs may reach this far (px) without a fifth line. */
	const SLACK = 8;
	/** Use lines' tracks: this far apart. */
	const TRACK = 10;

	/**
	 * Whether the picture, laid out with each lane as wide as its longest
	 * unbreakable piece, reaches past its own box. An engine may find a piece
	 * wider than another does (a formula it will not break, a wider font), so
	 * this is read from the layout itself, never assumed.
	 */
	function overflows(el: HTMLElement): boolean {
		const right = el.getBoundingClientRect().right;
		for (const c of el.querySelectorAll<HTMLElement>('.head, .known, .step, .lane, .box'))
			if (c.getBoundingClientRect().right > right + 1) return true;
		return false;
	}

	function measure() {
		if (!grid) return;
		// laid out unseen until this has run (`.frame.unseen`), so nothing half-drawn shows and
		// nothing passes the page's edge; drawn only if it fits
		const ok = !overflows(grid);
		if (ok !== untrack(() => fits)) fits = ok;
		const before = [...document.querySelectorAll('section.moves[data-drawn]')].some(
			(s) =>
				s !== section && !!(s.compareDocumentPosition(section!) & Node.DOCUMENT_POSITION_FOLLOWING)
		);
		if (before !== untrack(() => afterOne)) afterOne = before;
		if (!ok) {
			if (untrack(() => lines.length)) lines = [];
			return;
		}
		const g = grid.getBoundingClientRect();
		const at = (id: string) => {
			const el = grid!.querySelector<HTMLElement>(`[data-id="${id}"]`);
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return { l: r.left - g.left, r: r.right - g.left, t: r.top - g.top, b: r.bottom - g.top };
		};
		type Box = NonNullable<ReturnType<typeof at>>;
		const out: Line[] = [];

		/** Straight down at one x; a turn only where a thread moves to another column. */
		const down = (x1: number, y1: number, x2: number, y2: number) => {
			if (Math.abs(x1 - x2) < 1) return `M ${x1} ${y1} V ${y2}`;
			const s = Math.sign(x2 - x1);
			const m = Math.min(y1 + 12, (y1 + y2) / 2);
			const r = Math.min(R, Math.abs(x2 - x1) / 2, (y2 - y1) / 4);
			return `M ${x1} ${y1} V ${m - r} Q ${x1} ${m} ${x1 + s * r} ${m} H ${x2 - s * r} Q ${x2} ${m} ${x2} ${m + r} V ${y2}`;
		};

		// the left edge of the known lane, outside every box between two rows
		const knownBoxes = [...grid.querySelectorAll<HTMLElement>('.known .box')].map((el) => {
			const r = el.getBoundingClientRect();
			return { l: r.left - g.left, t: r.top - g.top, b: r.bottom - g.top };
		});
		/** A fact rewritten in place: from the old box to its successor, down the lane's left edge. */
		const aside = (a: Box, c: Box) => {
			const y1 = (a.t + a.b) / 2;
			const y2 = (c.t + c.b) / 2;
			const between = knownBoxes.filter((k) => k.b > y1 && k.t < y2);
			const x = Math.max(4, Math.min(a.l, c.l, ...between.map((k) => k.l)) - 10);
			const r = Math.min(R, (y2 - y1) / 2);
			return `M ${a.l} ${y1} H ${x + r} Q ${x} ${y1} ${x} ${y1 + r} V ${y2 - r} Q ${x} ${y2} ${x + r} ${y2} H ${c.l}`;
		};

		// uses, gathered first: each needs its own track
		const uses: { from: string; step: string; a: Box; s: Box }[] = [];
		for (const r of moves.rows) {
			for (const b of r.left)
				if (b.from) {
					const a = at(b.from);
					const c = at(b.id);
					if (a && c)
						out.push({
							d: down(a.l + IN, a.b, c.l + IN, c.t),
							kind: 'join',
							ends: [b.from, b.id]
						});
				}
			for (const k of r.known) {
				if (k.from) {
					const a = at(k.from);
					const c = at(k.id);
					if (a && c) out.push({ d: aside(a, c), kind: 'join', ends: [k.from, k.id] });
				}
				if (k.proved) {
					const a = at(k.proved);
					const c = at(k.id);
					if (a && c) {
						// level: the tick's middle, kept inside the fact's box
						const y = Math.max(c.t + 8, Math.min(c.b - 8, (a.t + a.b) / 2));
						// it passes behind the step's words: broken where the step column stands
						const s = at(`s${r.at}`);
						const d = s
							? `M ${a.l} ${y} H ${s.r} M ${s.l + 4} ${y} H ${c.r}`
							: `M ${a.l} ${y} H ${c.r}`;
						out.push({ d, kind: 'cross', ends: [k.proved, k.id] });
					}
				}
			}
			const s = at(`i${r.at}`);
			if (!s) continue;
			for (const u of r.uses) {
				const a = at(u);
				if (a) uses.push({ from: u, step: `s${r.at}`, a, s });
			}
		}

		// spread the ends: several lines leaving one box, or reaching one icon, sit apart
		const spread = (key: (u: (typeof uses)[number]) => string) => {
			const groups: Record<string, number[]> = {};
			uses.forEach((u, i) => (groups[key(u)] ??= []).push(i));
			const off = new Array<number>(uses.length).fill(0);
			for (const list of Object.values(groups))
				list.forEach((i, j) => (off[i] = (j - (list.length - 1) / 2) * 4));
			return off;
		};
		const offA = spread((u) => u.from);
		const offS = spread((u) => u.step);
		// tracks: a line takes the first track no line still running holds
		const order = uses.map((_, i) => i).sort((i, j) => uses[i].a.t - uses[j].a.t);
		const busy: number[] = [];
		for (const i of order) {
			const { a, s, from, step } = uses[i];
			const x1 = a.r;
			const y1 = Math.max(a.t + 4, Math.min(a.b - 4, (a.t + a.b) / 2 + offA[i]));
			const x2 = s.l - 3;
			const y2 = (s.t + s.b) / 2 + offS[i];
			let k = 0;
			while (busy[k] !== undefined && busy[k] > Math.min(y1, y2) - 2) k++;
			busy[k] = Math.max(y1, y2);
			const room = Math.max(8, x2 - x1 - 16);
			const tx = x1 + 10 + ((k * TRACK) % room);
			out.push({
				d: `M ${x1} ${y1} C ${tx} ${y1} ${tx} ${y2} ${x2} ${y2}`,
				kind: 'use',
				ends: [from, step]
			});
		}
		// a box cut short, as drawn: taller or wider than it shows
		// (a glyph that reaches below its line, as typeset mathematics does, is not a cut: only a
		// box held at its four lines with more than that below, or a formula wider than its box)
		const now = [...grid.querySelectorAll<HTMLElement>('.box[data-id]:not(.whole) .text')]
			.filter((t) => {
				const cap = parseFloat(getComputedStyle(t).maxHeight);
				const held = Number.isFinite(cap) && t.clientHeight >= cap - 1;
				return (
					(held && t.scrollHeight > t.clientHeight + SLACK) || t.scrollWidth > t.clientWidth + 2
				);
			})
			.map((t) => t.closest<HTMLElement>('.box')!.dataset.id!);
		if (now.join() !== untrack(() => cut.join())) cut = now;

		// crossings last: drawn over the lines they break
		lines = [...out.filter((l) => l.kind !== 'cross'), ...out.filter((l) => l.kind === 'cross')];
		size = { w: g.width, h: g.height };
	}

	$effect(() => {
		void moves;
		void whole.size;
		if (!grid) return;
		// measured in the observer's call, after layout and before paint: the lines are never
		// drawn for a grid of another size (at a narrower window, past its edge). What it finds
		// (a box cut short, and its mark) may change the grid's size again: the observer is
		// the formulas' own (settle.ts), told so, which then observes nothing until the next
		// frame, and looks once more there. (A change made in an observer's call that another
		// observer would have to report in the same frame is what the engines warn of as a
		// loop, "ResizeObserver loop completed with undelivered notifications".)
		const now = () => {
			// (what is drawn, number by number to within 0.75 px: a line moved by less is not a
			// change; a number rounded to the half pixel still flips when it sits on the edge)
			const drawn = () => untrack(() => JSON.stringify([fits, afterOne, size, cut, lines]));
			const was = drawn();
			measure();
			const is = drawn();
			if (sameDrawing(was, is)) return;
			// (named from where the two first differ)
			let at = 0;
			while (was[at] === is[at]) at++;
			const near = (t: string) => t.slice(Math.max(0, at - 40), at + 60);
			touched(`how the proof moves, drawn anew: …${near(was)}… → …${near(is)}…`);
		};
		const unwatch = watch(grid, now);
		measure();
		void document.fonts?.ready.then(() => measure());
		return unwatch;
	});

	const lineClass = (l: Line) => [l.kind, hot && (l.ends.includes(hot) ? 'hot' : 'cold')];
	const point = (id: string) => ({
		onpointerenter: () => (hot = id),
		onpointerleave: () => hot === id && (hot = null),
		onfocus: () => (hot = id),
		onblur: () => hot === id && (hot = null)
	});
</script>

<section
	class="moves"
	aria-label={SHAPE.title}
	bind:this={section}
	data-drawn={fits ? '' : undefined}
>
	<h3>{SHAPE.title}</h3>
	{#if fits !== false}
		<!-- until measured, the caption of a picture that fits: most do, and nothing then moves -->
		<p class="caption">
			{[again && afterOne ? SHAPE.again : SHAPE.caption, crosses ? SHAPE.crossing : '']
				.join(' ')
				.trim()}
		</p>
	{:else if fits === false}
		<p class="caption">{SHAPE.narrow}</p>
	{/if}
	<div class={['frame', fits === null && 'pending', fits === false && 'unseen']}>
		<div class="grid" bind:this={grid} style:--cols={moves.cols}>
			<div class="head known-head">{SHAPE.known}</div>
			<div class="head step-head">{SHAPE.step}</div>
			<div class="head">{SHAPE.left}</div>
			{#each moves.rows as r (r.at)}
				<div class="known">
					{#each r.known as k (k.id)}
						<button
							type="button"
							class={[
								'box',
								k.kind,
								whole.has(k.id) && 'whole',
								cut.includes(k.id) && 'cut',
								hot === k.id && 'pointed'
							]}
							data-id={k.id}
							aria-expanded={whole.has(k.id)}
							title={SHAPE.showWhole}
							onclick={() => press(k.id)}
							{...point(k.id)}
						>
							{#if k.proved}<span class="note">{SHAPE.provedHere}</span>{/if}
							{#if k.supposed}<span class="note">{SHAPE.supposedHere}</span>{/if}
							{#if k.hypothesis}<span class="note">{SHAPE.hypothesis}</span>{/if}
							<span class="text">
								{#if k.name}<code class="name">{k.name}</code>{/if}<Say say={k.say} />
							</span>
							{#if cut.includes(k.id)}<span class="hidden">{SHAPE.cut}</span>{/if}
						</button>
					{/each}
				</div>
				{#if r.kind && r.row}
					{@const Icon = KIND_ICONS[r.kind]}
					<button
						type="button"
						class={['step', hot === `s${r.at}` && 'pointed']}
						data-id="s{r.at}"
						style:--depth={r.depth}
						onclick={() => pick(r)}
						{...point(`s${r.at}`)}
					>
						<span class="icon" data-id="i{r.at}"><Icon size={15} aria-hidden="true" /></span>
						<span class="words long"><Say say={r.step} /></span>
						<span class="words short">{r.word}</span>
					</button>
				{:else}
					<div class="step start" data-id="s{r.at}">{SHAPE.start}</div>
				{/if}
				<div class="lane">
					{#each r.left as b (b.id)}
						{#if b.kind === 'done'}
							<div
								class={['box', 'done', hot === b.id && 'pointed']}
								data-id={b.id}
								style:grid-column={b.col + 1}
								role="img"
								aria-label={SHAPE.nothingLeft}
								{...point(b.id)}
							>
								<CircleCheck size={15} aria-hidden="true" />
								<span>{SHAPE.nothingLeft}</span>
							</div>
						{:else}
							<button
								type="button"
								class={[
									'box',
									b.kind,
									whole.has(b.id) && 'whole',
									cut.includes(b.id) && 'cut',
									hot === b.id && 'pointed'
								]}
								data-id={b.id}
								style:grid-column={b.col + 1}
								aria-expanded={whole.has(b.id)}
								title={SHAPE.showWhole}
								onclick={() => press(b.id)}
								{...point(b.id)}
							>
								{#if b.label || b.title.length}
									<span class="note">
										{#if b.kind === 'claim'}<Flag size={12} aria-hidden="true" />{/if}
										{#if b.label}<span>{b.label}</span>{/if}
										{#if b.code}<code class="name">{b.code}</code>{/if}
										{#if b.title.length}<span><Say say={b.title} /></span>{/if}
									</span>
								{/if}
								<span class="text"><Say say={b.say} /></span>
								{#if cut.includes(b.id)}<span class="hidden">{SHAPE.cut}</span>{/if}
							</button>
						{/if}
					{/each}
				</div>
			{/each}
			<svg class="lines" width={size.w} height={size.h} aria-hidden="true">
				{#each lines as l, i (i)}
					<!-- a crossing breaks the lines it passes over, so they do not read as joined -->
					{#if l.kind === 'cross'}<path d={l.d} class="halo" />{/if}
					<path d={l.d} class={lineClass(l)} />
				{/each}
			</svg>
		</div>
	</div>
</section>

<style>
	.moves {
		margin: 0;
	}
	/* until measured: laid out and taking its room, so that nothing below it moves when it shows
	   (in the page as first served, before the script runs), but unseen, and clipped at the
	   sides, so that nothing half-drawn shows and nothing of it passes the page's edge */
	.frame.pending {
		overflow: hidden;
		visibility: hidden;
	}
	/* when it does not fit: still laid out, so that it can be measured again, but taking no room */
	.frame.unseen {
		height: 0;
		overflow: hidden;
		visibility: hidden;
	}
	h3 {
		margin: 0 0 0.4rem;
		font-family: var(--serif);
		font-size: 1.15rem;
		font-weight: 600;
	}
	.caption {
		margin: 0 0 1.5rem;
		max-width: 46rem;
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.5;
		color: var(--ink-2);
	}
	.grid {
		position: relative;
		display: grid;
		/* a lane is never narrower than its longest unbreakable piece of formula; a picture that
		   does not fit so is not drawn (`fits`) */
		grid-template-columns: minmax(min-content, 1fr) 14rem minmax(min-content, 1.25fr);
		column-gap: 1.5rem;
		row-gap: 0.75rem;
		align-items: start;
	}
	.head {
		overflow-wrap: anywhere;
		font-family: var(--sans);
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--ink-2);
		padding-bottom: 0.35rem;
		border-bottom: 1px solid var(--hairline);
	}
	.known-head {
		text-align: right;
	}
	.step-head {
		padding-left: 2rem;
	}
	.known {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.5rem;
		min-width: 0;
	}
	.lane {
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(min-content, 1fr));
		column-gap: 0.75rem;
		row-gap: 0.5rem;
		align-items: start;
		justify-items: start;
		min-width: 0;
	}

	/* the step: its icon and the reading's words, level with the first line of a box */
	.step {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: flex-start;
		gap: 0.4rem;
		min-width: 0;
		margin: 0;
		padding: 0.45rem 0.25rem 0.45rem calc(2rem + var(--depth) * 0.75rem);
		border: 0;
		background: none;
		color: var(--ink-2);
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.35;
		text-align: left;
	}
	button.step {
		cursor: pointer;
	}
	button.step:hover .words,
	.step.pointed .words {
		color: var(--ink);
	}
	.step:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: -2px;
		border-radius: 6px;
	}
	.step .icon {
		display: inline-flex;
		flex: none;
		margin-top: 0.05rem;
	}
	.step .words {
		min-width: 0;
		overflow-wrap: break-word;
	}
	.step .short {
		display: none;
	}
	.step.start {
		font-style: italic;
	}

	.box {
		position: relative;
		z-index: 1;
		display: block;
		max-width: 100%;
		min-width: 0;
		margin: 0;
		padding: 0.4rem 0.65rem;
		border: 1px solid var(--hairline-strong);
		border-radius: 6px;
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.4;
		text-align: left;
		cursor: pointer;
	}
	.box:hover,
	.box.pointed {
		border-color: var(--ink-2);
	}
	.box:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
	}
	.box .text {
		position: relative;
		display: block;
		/* up to four lines, wrapped; the formulas carry their own line breaks,
		   which line-clamp does not count, so the height is what holds them */
		max-height: 5.6em;
		overflow: hidden;
		/* a typeset glyph's overhang (an italic letter, a root's bar) is drawn into the box's
		   padding, not clipped and not taken for a cut */
		padding-inline-end: 4px;
		margin-inline-end: -4px;
	}
	/* cut short: a real mark as the last thing in the box, over the end of its last line */
	.box.cut .text::after {
		content: '…';
		position: absolute;
		right: 0;
		bottom: 0;
		padding: 0 0.1em 0 0.35em;
		background: var(--surface);
		line-height: 1.4;
	}
	.box.object.cut .text::after {
		background: var(--paper);
	}
	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	/* pressed, the whole statement: all its lines */
	.box.whole .text {
		max-height: none;
	}
	.box.object {
		border-style: dashed;
		background: var(--paper);
		color: var(--ink-2);
	}
	.box.claim {
		border-color: var(--gold-line);
	}
	.box.done {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		border-color: var(--green);
		color: var(--green-ink);
		font-family: var(--sans);
		font-size: 0.85rem;
		cursor: default;
	}
	.note {
		display: flex;
		flex-wrap: wrap;
		overflow-wrap: anywhere;
		align-items: center;
		gap: 0.3rem;
		margin-bottom: 0.2rem;
		font-family: var(--sans);
		font-size: 0.75rem;
		line-height: 1.3;
		color: var(--ink-2);
	}
	.name {
		margin-right: 0.05em;
		font-family: var(--mono);
		font-size: 0.85em;
	}

	.lines {
		position: absolute;
		inset: 0;
		pointer-events: none;
		overflow: visible;
	}
	.lines path {
		fill: none;
		stroke-width: 1.25;
		stroke-linecap: round;
		transition: opacity 120ms ease;
	}
	.lines .join {
		stroke: var(--hairline-strong);
	}
	.lines .use {
		stroke: var(--violet);
		opacity: 0.6;
	}
	.lines .cross {
		stroke: var(--gold-line);
	}
	.lines .halo {
		stroke: var(--paper);
		stroke-width: 7;
		stroke-linecap: butt;
	}
	.lines .hot {
		opacity: 1;
		stroke-width: 2;
	}
	.lines .cold {
		opacity: 0.18;
	}

	@media (max-width: 640px) {
		.grid {
			grid-template-columns:
				minmax(min-content, 0.85fr) minmax(3.75rem, 5.25rem)
				minmax(min-content, 1.15fr);
			column-gap: 0.4rem;
		}
		.step-head {
			padding-left: 0.6rem;
		}
		.step {
			flex-direction: column;
			align-items: center;
			gap: 0.15rem;
			padding: 0.35rem 0 0.35rem 0.6rem;
			font-size: 0.7rem;
			text-align: center;
		}
		.step .long {
			display: none;
		}
		.step .short {
			display: block;
		}
		.box {
			padding: 0.3rem 0.45rem;
			font-size: 0.85rem;
		}
		.lane {
			column-gap: 0.4rem;
		}
		.box.done {
			flex-direction: column;
			gap: 0.1rem;
			padding: 0.3rem 0.4rem;
			font-size: 0.75rem;
			text-align: center;
		}
	}
</style>
