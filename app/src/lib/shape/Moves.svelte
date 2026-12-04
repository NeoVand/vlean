<!--
	How a proof moves (a trial, briefShape.md): one row per step; what is known
	on the left, the step in the middle, what is left to prove on the right.
	The rows are a grid, so formulas wrap as on the page; the lines are one
	SVG over it, measured from the boxes after layout and on resize.
-->
<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Flag from '@lucide/svelte/icons/flag';
	import type { ProofModel } from '#lib/derive/index.js';
	import { SHAPE } from '#lib/reading/sentences.js';
	import Say from '#lib/side/Say.svelte';
	import { KIND_ICONS } from '#lib/side/kinds.js';
	import { SvelteSet } from 'svelte/reactivity';
	import { movesOf } from './moves';

	let { model }: { model: ProofModel } = $props();

	const moves = $derived(movesOf(model));

	let grid: HTMLDivElement | undefined = $state();
	let paths: { d: string; kind: 'join' | 'use' | 'cross' }[] = $state([]);
	let size = $state({ w: 0, h: 0 });
	/** Boxes shown whole (pressed). */
	const whole = new SvelteSet<string>();

	function toggle(id: string) {
		if (whole.has(id)) whole.delete(id);
		else whole.add(id);
	}

	function measure() {
		if (!grid) return;
		const g = grid.getBoundingClientRect();
		const at = (id: string) => {
			const el = grid!.querySelector<HTMLElement>(`[data-id="${id}"]`);
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return { l: r.left - g.left, r: r.right - g.left, t: r.top - g.top, b: r.bottom - g.top };
		};
		const out: typeof paths = [];
		const down = (a: NonNullable<ReturnType<typeof at>>, b: NonNullable<ReturnType<typeof at>>) => {
			const x1 = (a.l + a.r) / 2;
			const x2 = (b.l + b.r) / 2;
			const y1 = a.b;
			const y2 = b.t;
			if (Math.abs(x1 - x2) < 1) return `M ${x1} ${y1} V ${y2}`;
			const m = Math.min(y1 + 14, (y1 + y2) / 2);
			return `M ${x1} ${y1} V ${m - 8} Q ${x1} ${m} ${x1 + Math.sign(x2 - x1) * 8} ${m} H ${x2 - Math.sign(x2 - x1) * 8} Q ${x2} ${m} ${x2} ${m + 8} V ${y2}`;
		};
		for (const r of moves.rows) {
			for (const b of r.left)
				if (b.from) {
					const a = at(b.from);
					const c = at(b.id);
					if (a && c) out.push({ d: down(a, c), kind: 'join' });
				}
			for (const k of r.known) {
				if (k.from) {
					const a = at(k.from);
					const c = at(k.id);
					if (a && c) out.push({ d: down(a, c), kind: 'join' });
				}
				if (k.proved) {
					const a = at(k.proved);
					const c = at(k.id);
					if (a && c) {
						const y = (c.t + c.b) / 2;
						out.push({ d: `M ${a.l} ${(a.t + a.b) / 2} L ${c.r} ${y}`, kind: 'cross' });
					}
				}
			}
			const s = at(`s${r.at}`);
			if (!s) continue;
			for (const u of r.uses) {
				const a = at(u);
				if (!a) continue;
				const x1 = a.r;
				const y1 = (a.t + a.b) / 2;
				const x2 = s.l;
				const y2 = (s.t + s.b) / 2;
				const dx = Math.max(16, (x2 - x1) / 2);
				out.push({
					d: `M ${x1} ${y1} C ${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`,
					kind: 'use'
				});
			}
		}
		paths = out;
		size = { w: g.width, h: g.height };
	}

	$effect(() => {
		void moves;
		void whole.size;
		if (!grid) return;
		const ro = new ResizeObserver(() => measure());
		ro.observe(grid);
		measure();
		return () => ro.disconnect();
	});
</script>

<section class="moves" aria-label={SHAPE.title}>
	<h3>{SHAPE.title}</h3>
	<p class="caption">{SHAPE.caption}</p>
	<div class="grid" bind:this={grid} style:--cols={moves.cols}>
		<div class="head">{SHAPE.known}</div>
		<div class="head mid">{SHAPE.step}</div>
		<div class="head">{SHAPE.left}</div>
		{#each moves.rows as r (r.at)}
			<div class="known">
				{#each r.known as k (k.id)}
					<button
						type="button"
						class={['box', k.kind, whole.has(k.id) && 'whole']}
						data-id={k.id}
						aria-expanded={whole.has(k.id)}
						title={whole.has(k.id) ? undefined : SHAPE.showWhole}
						onclick={() => toggle(k.id)}
					>
						{#if k.proved}<span class="note">{SHAPE.provedHere}</span>{/if}
						<span class="text">
							{#if k.name}<code class="name">{k.name}</code>{/if}<Say say={k.say} />
						</span>
					</button>
				{/each}
			</div>
			<div class="step" data-id="s{r.at}" style:--depth={r.depth}>
				{#if r.kind}
					{@const Icon = KIND_ICONS[r.kind]}
					<Icon size={15} aria-hidden="true" /><span>{r.word}</span>
				{:else}
					<span class="start">{SHAPE.start}</span>
				{/if}
			</div>
			<div class="lane">
				{#each r.left as b (b.id)}
					{#if b.kind === 'done'}
						<div class="box done" data-id={b.id} style:grid-column={b.col + 1}>
							<CircleCheck size={15} aria-hidden="true" />
							<span>{SHAPE.nothingLeft}</span>
						</div>
					{:else}
						<button
							type="button"
							class={['box', b.kind, whole.has(b.id) && 'whole']}
							data-id={b.id}
							style:grid-column={b.col + 1}
							aria-expanded={whole.has(b.id)}
							title={whole.has(b.id) ? undefined : SHAPE.showWhole}
							onclick={() => toggle(b.id)}
						>
							{#if b.title.length}
								<span class="note">
									{#if b.kind === 'claim'}<Flag size={13} aria-hidden="true" />{/if}
									<Say say={b.title} />
								</span>
							{/if}
							<span class="text"><Say say={b.say} /></span>
						</button>
					{/if}
				{/each}
			</div>
		{/each}
		<svg class="lines" width={size.w} height={size.h} aria-hidden="true">
			{#each paths as p, i (i)}
				<path d={p.d} class={p.kind} />
			{/each}
		</svg>
	</div>
</section>

<style>
	.moves {
		margin: 0 0 4rem;
	}
	h3 {
		margin: 0 0 0.4rem;
		font-family: var(--serif);
		font-size: 1.15rem;
		font-weight: 600;
	}
	.caption {
		margin: 0 0 1.25rem;
		max-width: 46rem;
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.5;
		color: var(--ink-2);
	}
	.grid {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 8.5rem minmax(0, 1.25fr);
		column-gap: 1.5rem;
		row-gap: 0.75rem;
		align-items: start;
	}
	.head {
		font-family: var(--sans);
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--ink-2);
		padding-bottom: 0.25rem;
		border-bottom: 1px solid var(--hairline);
	}
	.known {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.4rem;
		min-width: 0;
	}
	.lane {
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		column-gap: 0.75rem;
		row-gap: 0.4rem;
		min-width: 0;
	}
	.step {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 2rem;
		padding-left: calc(var(--depth) * 0.75rem);
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		position: relative;
		z-index: 1;
	}
	.start {
		font-style: italic;
	}
	.box {
		position: relative;
		z-index: 1;
		display: block;
		max-width: 100%;
		min-width: 0;
		margin: 0;
		padding: 0.35rem 0.6rem;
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
	.box:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
	}
	.box .text {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		/* The formulas carry their own line breaks, which line-clamp does not
		   count; the height cap is what holds a box to two lines. */
		max-height: 2.8em;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.box.whole .text {
		display: block;
		max-height: none;
		-webkit-line-clamp: none;
		line-clamp: none;
	}
	.box.object {
		border-style: dashed;
		background: transparent;
		color: var(--ink-2);
	}
	.box.claim {
		border-color: var(--gold-line);
	}
	.box.done {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		width: max-content;
		border-color: var(--green);
		color: var(--green-ink);
		font-family: var(--sans);
		font-size: 0.85rem;
		cursor: default;
	}
	.note {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		margin-bottom: 0.15rem;
		font-family: var(--sans);
		font-size: 0.75rem;
		color: var(--ink-2);
	}
	.name {
		font-family: var(--mono);
		font-size: 0.85em;
	}
	@media (max-width: 640px) {
		.grid {
			grid-template-columns: minmax(0, 1fr) 4rem minmax(0, 1fr);
			column-gap: 0.5rem;
		}
		.step {
			flex-direction: column;
			gap: 0.1rem;
			padding-left: 0;
			font-size: 0.7rem;
			text-align: center;
		}
		.box {
			font-size: 0.85rem;
			padding: 0.3rem 0.4rem;
		}
		.lane {
			column-gap: 0.4rem;
		}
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
	}
	.lines .join {
		stroke: var(--hairline-strong);
	}
	.lines .use {
		stroke: var(--violet);
		opacity: 0.55;
	}
	.lines .cross {
		stroke: var(--gold-line);
	}
</style>
