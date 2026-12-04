<!--
	The threads, in the page's left margin: one lane per fact alive at some
	visible row. A filled dot where the fact is made, joined to its row by a
	short stem; a ring at each use written by name, a smaller paler ring at each
	silent use, a short crossbar where a row names the fact and the term it built
	does not hold it (a dotted ring was tried and does not read at 7 px, 1x); a
	hollow ring in secondary ink for a fact the proof Lean built does not use,
	its line dashed when some row still names it. Rows are measured from the page, so the gutter folds with it.
-->
<script lang="ts">
	import type { Row, Strand } from '#lib/derive/index.js';
	import { getReader } from './context';

	interface Props {
		strands: Strand[];
		lanes: number;
		/** Visible rows, in page order: strand positions index into this list. */
		visible: Row[];
	}

	let { strands, lanes, visible }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);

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
					{#if s.unused && !s.namedOnly}
						<circle class="dead" cx={x} cy={y0} r="3" />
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
						{#if s.namedOnly}
							<circle class="dead" cx={x} cy={y0} r="3" />
						{:else}
							<circle class="made" cx={x} cy={y0} r={lit ? 3.2 : 2.3} />
						{/if}
						{#each s.rings as g (g.at)}
							{@const ry = y(g.at)}
							{#if g.inTerm}
								<circle
									class={['use', !g.named && 'silent']}
									cx={x}
									cy={ry}
									r={lit ? (g.named ? 2.6 : 1.9) : g.named ? 1.9 : 1.3}
								/>
							{:else}
								{@const half = Math.min(lit ? 4 : 2.8, pitch / 2 - 0.7)}
								<path class="mention" d={`M${x - half} ${ry} H${x + half}`} />
							{/if}
							{#if g.count > 1}
								<text class="count" x={x + 4} y={ry - 3}>{g.count}</text>
							{/if}
						{/each}
					{/if}
					<line class="hit" x1={x} y1={y0 - 4} x2={x} y2={y1 + 4} />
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
		color: var(--gold);
	}
	/* at rest the gutter is texture: thin, pale lines; a thread comes forward when lit */
	.strand.rest {
		color: #8fb3af;
	}
	.strand.rest .line {
		opacity: 0.7;
	}
	.strand.rest .stem {
		opacity: 0.3;
	}
	.strand.rest .use {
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
	}
	.unused .stem {
		stroke: var(--ink-3);
		stroke-dasharray: 1.5 2.5;
	}
	.made {
		fill: currentColor;
	}
	.use {
		fill: var(--paper);
		stroke: currentColor;
		stroke-width: 1.4;
	}
	.mention {
		stroke: currentColor;
		stroke-width: 1.3;
	}
	.strand.lit .mention {
		stroke-width: 1.6;
	}
	.unused .line {
		stroke-dasharray: 2 2.5;
	}
	.use.silent {
		stroke-width: 1;
		opacity: 0.6;
	}
	.dead {
		fill: var(--paper);
		stroke: var(--ink-2);
		stroke-width: 1.3;
	}
	.count {
		font-family: var(--sans);
		font-size: 9px;
		fill: currentColor;
		paint-order: stroke;
		stroke: var(--paper);
		stroke-width: 3px;
	}
	.hit {
		stroke: transparent;
		stroke-width: 7;
	}
	@media (prefers-reduced-motion: reduce) {
		.strand {
			transition: none;
		}
	}
</style>
