<!--
	Under the shelf: what each book's main declaration stands on, all at one
	scale (the same pixels per layer and per thing), on one ground, in the
	shelf's order. A tower is a link to its book; a book and its tower light
	together. The towers share most of their foot, which the data does not
	measure: the words under the heading say so.

	Narrow screens keep the same picture and scroll it sideways (the strip is
	never laid out narrower than MIN_W).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { WORDS } from '#lib/derive/phrasebook.js';
	import {
		areaTotals,
		legendOf,
		namedAreas,
		rectsOf,
		shapeOf,
		skylineLayout,
		sumTotals,
		type TowerPair
	} from '#lib/derive/tower.js';
	import TowerBands from './TowerBands.svelte';
	import TowerLegend from './TowerLegend.svelte';

	interface Props {
		/** The books' towers; `slug` is the file id each links to. */
		towers: { slug: string; title: string; pair: TowerPair }[];
		/** The book lit on the page (pointed at or focused), here or on the shelf. */
		lit: string | null;
		onlight: (slug: string | null) => void;
	}

	let { towers, lit, onlight }: Props = $props();

	const T = WORDS.tower;
	const MIN_W = 720;
	const HEIGHT = 230;
	const TOP = 22;
	const LABELS = 118;

	let width = $state(0);
	const W = $derived(Math.max(MIN_W, width));
	const scrolls = $derived(width > 0 && width < MIN_W);

	const totals = $derived(sumTotals(towers.map((t) => areaTotals(t.pair.all))));
	// fifteen towers bring more areas than one: name a few more (Analysis tops Bertrand's)
	const named = $derived(namedAreas(totals, 8));
	const legend = $derived(legendOf(totals, named));
	const shapes = $derived(towers.map((t) => shapeOf(t.pair, named)));
	const layout = $derived(
		skylineLayout(
			shapes.map((s) => ({ widest: s.widest, layers: s.layers.length })),
			// room on the right for the last tower's turned title
			W - 4 - 80,
			HEIGHT,
			{ minCol: 36, gap: 6 }
		)
	);
	const ground = $derived(TOP + layout.height);
	const drawn = $derived(
		towers.map((t, i) => {
			const col = layout.columns[i];
			const top = ground - shapes[i].layers.length * layout.scale.layer;
			return {
				...t,
				col: { ...col, x: col.x + 2, cx: col.cx + 2 },
				top,
				rects: rectsOf(shapes[i], layout.scale, col.cx + 2, ground)
			};
		})
	);
	const svgH = $derived(ground + LABELS);

	/** Titles under the ground, turned so that neighbours do not collide; cut past this many characters. */
	const cut = (s: string) => (s.length > 26 ? `${s.slice(0, 25)}…` : s);
</script>

<div class="skyline">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class={['strip', scrolls && 'scrolls']}
		bind:clientWidth={width}
		tabindex={scrolls ? 0 : undefined}
		role={scrolls ? 'region' : undefined}
		aria-label={scrolls ? T.skylineScroll : undefined}
	>
		{#if width > 0}
			<svg width={W} height={svgH} viewBox="0 0 {W} {svgH}" class={[lit && 'some-lit']}>
				{#each drawn as t (t.slug)}
					<a
						href={resolve('/read/[file]', { file: t.slug })}
						class={['tower', lit === t.slug && 'lit']}
						aria-label="{t.title}, {WORDS.standsOn(t.pair.all.total)}"
						onmouseenter={() => onlight(t.slug)}
						onmouseleave={() => onlight(null)}
						onfocus={() => onlight(t.slug)}
						onblur={() => onlight(null)}
					>
						<rect class="hit" x={t.col.x} y="0" width={t.col.w} height={svgH} />
						<TowerBands rects={t.rects} />
						<text class="total" x={t.col.cx} y={t.top - 6} text-anchor="middle">
							{T.total(t.pair.all.total)}
						</text>
						<text class="title" transform="translate({t.col.cx - 4},{ground + 12}) rotate(52)">
							{cut(t.title)}
						</text>
					</a>
				{/each}
				<line class="ground" x1="0" x2={W} y1={ground + 0.5} y2={ground + 0.5} />
			</svg>
		{/if}
	</div>
	<TowerLegend items={legend} />
</div>

<style>
	/* the strip scrolls inside its own width: no track or item of the page is sized by the
	   picture (a grid item's least width is its content's; in Firefox the 720 px picture
	   widened the welcome page at 390 px, defect 58) */
	.skyline {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.6rem;
		min-width: 0;
		max-width: 100%;
	}
	.strip {
		min-width: 0;
		overflow-x: auto;
		overflow-y: hidden;
		border-radius: 4px;
	}
	.strip svg {
		display: block;
	}
	.hit {
		fill: transparent;
	}
	.tower {
		transition: opacity 150ms ease;
		outline: none;
	}
	.some-lit .tower:not(.lit) {
		opacity: 0.35;
	}
	.tower.lit .hit {
		fill: color-mix(in srgb, var(--ink) 5%, transparent);
	}
	.tower:focus-visible .hit {
		stroke: var(--ink);
		stroke-width: 2;
	}
	.total {
		font-family: var(--sans);
		/* 11px (was 10.5px): nothing drawn smaller (design/polish.md, defect 50) */
		font-size: 11px;
		fill: var(--ink-3);
		font-variant-numeric: tabular-nums;
	}
	.lit .total {
		fill: var(--ink);
		font-weight: 600;
	}
	.title {
		pointer-events: none;
		font-family: var(--serif);
		font-size: 11.5px;
		fill: var(--ink-2);
	}
	.lit .title {
		fill: var(--ink);
	}
	.ground {
		stroke: var(--ink);
		stroke-width: 1;
	}
</style>
