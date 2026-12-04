<!--
	The threads, in the page's left margin: one lane per fact alive at some
	visible row. A filled dot where the fact is made, joined to its row by a
	short stem; a ring at each use written by name, a smaller paler ring at each
	silent use, a short crossbar where a row names the fact and the term it built
	does not hold it (a dotted ring was tried and does not read at 7 px, 1x); a
	hollow ring in secondary ink for a fact the proof Lean built does not use,
	its line dashed when some row still names it. Rows are measured from the page, so the gutter folds with it.
	The file page draws its results with the same gutter: rows are declarations,
	a ring can be a link into the using proof, and a result nothing uses is its
	dot alone.
-->
<script lang="ts" module>
	/** What the gutter lights and selects: the reader on a proof's page, the file's own state on a file's. */
	export interface GutterHost {
		readonly lit: ReadonlySet<string>;
		hoverFact: string | null;
		selectFact(id: string | null): void;
	}
</script>

<script lang="ts">
	import { WORDS, type Ring, type StrandBase } from '#lib/derive/index.js';
	import { maybeReader } from './context';
	import ThreadMark from './ThreadMark.svelte';

	interface Props {
		strands: StrandBase[];
		lanes: number;
		/** Visible rows (`[data-row]` ids), in page order: strand positions index into this list. */
		visible: { id: string }[];
		/** Defaults to the reader of the page. */
		host?: GutterHost;
		/** Where a ring leads, if anywhere. */
		ringHref?: (s: StrandBase, g: Ring) => string | null;
		/** Words on a thread's dot. */
		dotTitle?: (s: StrandBase) => string | null;
	}

	let { strands, lanes, visible, host, ringHref, dotTitle }: Props = $props();

	const box = maybeReader();
	const reader = $derived.by((): GutterHost => {
		if (host) return host;
		if (!box) throw new Error('A thread gutter needs a host or a reader.');
		return box.current;
	});

	/** Lane pitch: about 7 px, 5 px past 16 lanes. */
	const pitch = $derived(lanes > 16 ? 5 : 7);
	/** From the gutter's lanes to the rows: the margin the choice diamonds sit in. */
	const REACH = 30;
	const width = $derived(lanes * pitch + 6 + REACH);
	const laneX = (k: number) => width - REACH - 4 - k * pitch;

	let ys = $state.raw<number[]>([]);
	let height = $state(0);

	/** Measure where each visible row's first line sits; again whenever the page changes size. */
	function measure(node: HTMLElement) {
		const spine = node.parentElement;
		if (!spine) return;
		const rows = visible;
		const run = () => {
			const top = spine.getBoundingClientRect().top;
			height = spine.offsetHeight;
			ys = rows.map((r) => {
				const el = spine.querySelector<HTMLElement>(`[data-row="${CSS.escape(r.id)}"]`);
				if (!el) return NaN;
				const mark = el.querySelector<HTMLElement>(':scope > .node');
				const b = (mark ?? el).getBoundingClientRect();
				return mark ? b.top + b.height / 2 - top : b.top + 14 - top;
			});
		};
		run();
		const ro = new ResizeObserver(run);
		ro.observe(spine);
		return () => ro.disconnect();
	}

	const y = (i: number) => (i < 0 ? 3 : (ys[i] ?? NaN));
	/** Line weight by use count: full when lit, a thin texture at rest. */
	const share = (n: number) => (Math.min(Math.max(n, 1), 6) - 1) / 5;
	const weight = (n: number) => 1.25 + share(n) * 2.75;
	const restWeight = (n: number) => 0.7 + share(n) * 1.1;
	const anyLit = $derived(reader.lit.size > 0);

	function enter(id: string) {
		reader.hoverFact = id;
	}
	function leave(id: string) {
		if (reader.hoverFact === id) reader.hoverFact = null;
	}
</script>

<!--
	A row that uses the fact more than once: the count is given on pointing, not
	drawn (at 9 px on the lines it could not be read; nothing is drawn smaller
	than the smallest text, 11 px).
-->
{#snippet ring(g: Ring, x: number, ry: number, lit: boolean)}
	{#if g.count > 1}
		<g>
			<title>{WORDS.usedTimes(g.count)}</title>
			<ThreadMark
				kind={g.inTerm ? (g.named ? 'use' : 'silent') : 'mention'}
				{x}
				y={ry}
				{lit}
				{pitch}
			/>
		</g>
	{:else}
		<ThreadMark
			kind={g.inTerm ? (g.named ? 'use' : 'silent') : 'mention'}
			{x}
			y={ry}
			{lit}
			{pitch}
		/>
	{/if}
{/snippet}

<div class="gutter" style:width={`${width}px`} {@attach measure} aria-hidden="true">
	{#if ys.length === visible.length}
		<svg {width} {height}>
			{#each strands as s (s.thread.id)}
				{@const x = laneX(s.lane)}
				{@const lit = reader.lit.has(s.thread.id)}
				{@const y0 = y(s.from)}
				{@const y1 = y(s.to)}
				<g
					class={[
						'strand',
						lit && 'lit',
						!lit && 'rest',
						anyLit && !lit && 'faded',
						s.unused && 'unused'
					]}
					role="presentation"
					onmouseenter={() => enter(s.thread.id)}
					onmouseleave={() => leave(s.thread.id)}
					onclick={() => reader.selectFact(s.thread.id)}
				>
					<!-- under the marks, so that a ring that is a link takes its own click -->
					<line class="hit" x1={x} y1={y0 - 4} x2={x} y2={y1 + 4} />
					{#if s.unused && !s.namedOnly}
						<ThreadMark kind="dead" {x} y={y0} />
						<path class="stem" d={`M${x + 3} ${y0} H${width}`} />
					{:else}
						<line
							class="line"
							x1={x}
							y1={y0}
							x2={x}
							y2={y1}
							stroke-width={lit ? weight(s.thread.uses.length) : restWeight(s.thread.uses.length)}
						/>
						{#if s.made >= 0}<path class="stem" d={`M${x} ${y0} H${width}`} />{/if}
						{@const words = dotTitle?.(s)}
						<ThreadMark kind={s.namedOnly ? 'dead' : 'made'} {x} y={y0} {lit} title={words} />
						{#each s.rings as g (g.at)}
							{@const ry = y(g.at)}
							{@const href = ringHref?.(s, g) ?? null}
							{#if href}
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built with resolve() by the page -->
								<a {href} tabindex="-1" class="ring-link">
									<circle class="ring-hit" cx={x} cy={ry} r="5" />
									{@render ring(g, x, ry, lit)}
								</a>
							{:else}
								{@render ring(g, x, ry, lit)}
							{/if}
						{/each}
					{/if}
				</g>
			{/each}
		</svg>
	{/if}
</div>

<style>
	.gutter {
		position: absolute;
		top: 0;
		bottom: 0;
		right: 100%;
		pointer-events: none;
	}
	svg {
		display: block;
		overflow: visible;
	}
	.strand {
		color: var(--teal);
		cursor: pointer;
		pointer-events: visiblePainted;
		transition: opacity 180ms ease;
	}
	.strand.lit {
		color: var(--gold-line);
	}
	/* at rest the gutter is texture: thin, pale lines; a thread comes forward when lit */
	.strand.rest {
		color: var(--thread-rest);
	}
	.strand.rest .line {
		opacity: 0.7;
	}
	.strand.rest .stem {
		opacity: 0.3;
	}
	.strand.rest :global(.use) {
		stroke-width: 1;
	}
	.strand.rest:hover {
		color: var(--teal);
	}
	.strand.faded {
		opacity: 0.35;
	}
	.line {
		stroke: currentColor;
		stroke-linecap: round;
		opacity: 0.85;
	}
	.stem {
		stroke: currentColor;
		stroke-width: 1;
		fill: none;
		opacity: 0.45;
		/* a stem crosses other lanes at its row: it must not take their rings' clicks */
		pointer-events: none;
	}
	.unused .stem {
		stroke: var(--ink-3);
		stroke-dasharray: 1.5 2.5;
	}
	.strand.lit :global(.mention) {
		stroke-width: 1.6;
	}
	.unused .line {
		stroke-dasharray: 2 2.5;
	}
	.hit {
		stroke: transparent;
		stroke-width: 7;
	}
	.ring-hit {
		fill: transparent;
	}
	.ring-link:hover :global(.use),
	.ring-link:hover :global(.mention) {
		stroke-width: 2.2;
	}
	@media (prefers-reduced-motion: reduce) {
		.strand {
			transition: none;
		}
	}
</style>
