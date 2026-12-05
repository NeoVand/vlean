<!--
	The file as a map, at the top of a page in the view "Lean and picture" (a trial):
	one row for each declaration the page reads, in the file's order, its kind's icon,
	its name (a link to it) and a bar as long as its proof's steps; to the left, a
	track from each result down to the later rows whose proof uses it (filemap.ts).
	Sentences over it say what it shows, and only what this page's map has. A map of
	more than sixteen rows is drawn with its rows lower, where the window has the room
	(a phone keeps rows a finger can press). A file in which no result is used by a
	later declaration has no lines to show: there the page's list stands instead
	(`list`). `?map=rows` draws every definition on a row of its own, `?map=compact`
	the lower rows on any file (tries, to compare).
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import type { LeanFile } from '#lib/derive/schema.js';
	import { KIND_WORDS, S, type ReadKind } from '#lib/reading/sentences.js';
	import { KIND_ICONS } from './kinds.js';
	import { fileMap, type MapDecl } from './filemap.js';
	import { declLabel } from '#lib/ui/format.js';

	let {
		data,
		decls,
		steps,
		go,
		list
	}: {
		data: LeanFile;
		decls: { name: string; shown: string; kind: ReadKind }[];
		steps: ReadonlyMap<string, number>;
		go: (e: MouseEvent, name: string) => void;
		/** The page's list of the file's names: what stands here when the map has no lines. */
		list: Snippet;
	} = $props();

	/** A map of more rows than this is drawn with lower rows. */
	const LONG = 16;

	/** The try shown: runs of definitions as one row (the default), every one on its row, or rows half as high. */
	let form = $state<'runs' | 'rows' | 'compact'>('runs');
	/** The window is wide enough for rows that are not pressed with a finger. */
	let roomy = $state(false);
	onMount(() => {
		const f = new URLSearchParams(location.search).get('map');
		if (f === 'rows' || f === 'compact') form = f;
		const wide = window.matchMedia('(min-width: 900px)');
		const see = () => (roomy = wide.matches);
		see();
		wide.addEventListener('change', see);
		return () => wide.removeEventListener('change', see);
	});

	const map = $derived(fileMap(data, decls, steps, form !== 'rows'));
	const low = $derived(form === 'compact' || (form === 'runs' && roomy && map.rows.length > LONG));
	const hasBars = $derived(map.most > 0);
	const hasEnds = $derived(map.rows.some((r) => r.decls.some((d) => d.end)));
	/** A row's height and a lane's width, in px. */
	const ROW = $derived(low ? 16 : 26);
	const LANE = 9;
	const R = 4;
	const gutter = $derived(map.lanes ? map.lanes * LANE + 8 : 0);
	const ys = (row: number) => row * ROW + ROW / 2;
	const xs = (lane: number) => gutter - 8 - lane * LANE - LANE / 2;
	const paths = $derived(
		map.tracks.map((t) => {
			const x = xs(t.lane);
			const y0 = ys(t.from);
			const y1 = ys(t.uses[t.uses.length - 1]);
			const d =
				`M ${gutter} ${y0} H ${x + R} Q ${x} ${y0} ${x} ${y0 + R} ` +
				`V ${y1 - R} Q ${x} ${y1} ${x + R} ${y1} H ${gutter}` +
				t.uses
					.slice(0, -1)
					.map((u) => ` M ${x} ${ys(u)} H ${gutter}`)
					.join('');
			return { d, dots: t.uses.map((u) => ({ x, y: ys(u) })) };
		})
	);
	const runSay = (ds: MapDecl[]) => {
		const counts: [string, number][] = [];
		for (const d of ds) {
			const w = KIND_WORDS[d.kind] ?? d.kind;
			const c = counts.find(([k]) => k === w);
			if (c) c[1]++;
			else counts.push([w, 1]);
		}
		return S.mapRun(counts);
	};
</script>

{#if !map.tracks.length}
	{@render list()}
{:else}
	<nav
		class={['map', form, low && 'compact']}
		aria-label={S.mapLabel}
		style:--row="{ROW}px"
		style:--gutter="{gutter}px"
	>
		<p class="says">
			{S.mapRows}
			{S.mapLines}
			{#if hasBars}{S.mapBars}{/if}
			{#if hasEnds}{S.mapEnds}{/if}
		</p>
		<div class={['sheet', gutter > 48 && 'wide']}>
			{#if gutter}
				<svg class="tracks" width={gutter} height={map.rows.length * ROW} aria-hidden="true">
					{#each paths as p, i (i)}
						<path d={p.d} />
						{#each p.dots as o, k (k)}
							<circle cx={o.x} cy={o.y} r="2.25" />
						{/each}
					{/each}
				</svg>
			{/if}
			<ol>
				{#each map.rows as r, i (i)}
					<li class:run={r.run} data-map-row>
						{#if r.run}
							<span class="runsay">{runSay(r.decls)}:</span>
							{#each r.decls as d, k (d.name)}
								{@const I = KIND_ICONS[d.kind]}
								<a href="#decl-{d.name}" onclick={(e) => go(e, d.name)} data-map-decl={d.name}>
									<I size={12} strokeWidth={1.75} aria-label={KIND_WORDS[d.kind]} /><code>
										{declLabel(d.shown)}
									</code>
								</a>{#if k < r.decls.length - 1}<span class="sep">,</span>{/if}
							{/each}
						{:else}
							{@const d = r.decls[0]}
							{@const I = KIND_ICONS[d.kind]}
							<a
								href="#decl-{d.name}"
								onclick={(e) => go(e, d.name)}
								class:end={d.end}
								data-map-decl={d.name}
							>
								<I size={14} strokeWidth={1.75} aria-label={KIND_WORDS[d.kind]} /><code>
									{declLabel(d.shown)}
								</code>
							</a>
							{#if d.steps}
								<span class="bar" style:--len={d.steps / Math.max(map.most, 1)}></span>
								<span class="count">{S.mapSteps(d.steps)}</span>
							{/if}
						{/if}
					</li>
				{/each}
			</ol>
		</div>
	</nav>
{/if}

<style>
	.map {
		margin: 0 0 1rem;
		font-size: 0.9rem;
	}
	.says {
		max-width: 46rem;
		margin: 0 0 0.6rem;
		color: var(--ink-2);
		font-size: 0.92em;
	}
	.sheet {
		position: relative;
		padding-left: var(--gutter);
	}
	.tracks {
		position: absolute;
		left: 0;
		top: 0;
		overflow: visible;
	}
	path {
		fill: none;
		stroke: var(--violet);
		stroke-opacity: 0.6;
		stroke-width: 1.25;
		stroke-linecap: round;
	}
	circle {
		fill: var(--violet);
		fill-opacity: 0.8;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0 0 0 0.4rem;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		height: var(--row);
		white-space: nowrap;
		overflow: hidden;
	}
	a {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--ink);
		text-decoration: none;
		min-width: 0;
	}
	a :global(svg) {
		flex: none;
	}
	a code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.end {
		font-weight: 650;
	}
	.run {
		gap: 0.3rem;
		color: var(--ink-3);
	}
	.runsay {
		font-size: 0.9em;
	}
	.sep {
		margin-left: -0.3rem;
	}
	.bar {
		flex: none;
		height: 4px;
		width: calc(var(--len) * 10rem);
		max-width: 25vw;
		min-width: 3px;
		border-radius: 2px;
		background: var(--ink-4);
	}
	.count {
		font-size: 0.85em;
		color: var(--ink-3);
	}
	.compact {
		font-size: 0.8rem;
	}
	.compact .says {
		font-size: 1.05em;
	}
	/* a phone: the tracks stay when they fit in 3rem */
	@media (max-width: 899px) {
		.wide {
			padding-left: 0;
		}
		.wide .tracks {
			display: none;
		}
	}
</style>
