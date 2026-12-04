<!--
	What a declaration stands on. In the page's head: the tower in small and
	its counts ("to say it: 120 · to prove it: 21,414 · on 3 axioms"). Opened in
	place: the full tower, one band per layer, as wide as the things on it,
	split by library area; the statement's part in gold when the data has it;
	the axioms named under the ground. Pointing at a layer, or moving through
	the layers with the arrow keys, reads what is on it.
-->
<script lang="ts">
	import type { Declaration } from '#lib/derive/index.js';
	import { SIGNS, WORDS } from '#lib/derive/phrasebook.js';
	import { explain } from './explain';
	import {
		areaLabel,
		areaTotals,
		fitTower,
		isTheoremKind,
		legendOf,
		namedAreas,
		readLayer,
		rectsOf,
		shapeOf,
		towerPair
	} from '#lib/derive/tower.js';
	import { declLabel } from './format';
	import Mark from './Mark.svelte';
	import Name from './Name.svelte';
	import NameCard from './NameCard.svelte';
	import TowerBands from './TowerBands.svelte';
	import TowerLegend from './TowerLegend.svelte';

	interface Props {
		decl: Declaration;
	}

	let { decl }: Props = $props();

	const T = WORDS.tower;
	const pair = $derived(towerPair(decl.tower));
	const theorem = $derived(isTheoremKind(decl.kind));
	const totals = $derived(pair ? areaTotals(pair.all) : []);
	const named = $derived(namedAreas(totals));
	const shape = $derived(pair ? shapeOf(pair, named) : null);
	const legend = $derived(legendOf(totals, named));

	let open = $state(false);
	/** The layer read out: pointed at, or moved to with the keys. */
	let layer = $state<number | null>(null);
	let width = $state(0);

	const id = $props.id();

	// the small silhouette: no taller than 64 px
	const SMALL_W = 84;
	const SMALL_H = 64;
	const small = $derived.by(() => {
		if (!shape) return null;
		const n = shape.layers.length;
		const scale = { thing: SMALL_W / Math.max(1, shape.widest), layer: Math.min(6, SMALL_H / n) };
		const h = n * scale.layer;
		return { h, rects: rectsOf(shape, scale, SMALL_W / 2, h) };
	});

	// the full tower: the widest layer fits the width; layers 2 to 12 px high
	const TOP = 22;
	const SIDE = 8;
	const full = $derived.by(() => {
		if (!shape || width <= 0) return null;
		const scale = fitTower(shape, width - 2 * SIDE, 380, { maxThing: 24, whole: true });
		const h = shape.layers.length * scale.layer;
		const ground = TOP + h;
		return {
			scale,
			ground,
			height: ground + 2,
			rects: rectsOf(shape, scale, width / 2, ground)
		};
	});

	const reading = $derived(pair && layer !== null ? readLayer(pair, layer) : null);
	function readingText(r: NonNullable<typeof reading>): string {
		const parts = [T.layer(r.index, r.of, r.total)];
		const areas = r.areas.map(([a, n]) => `${areaLabel(a)} ${n.toLocaleString('en')}`);
		if (r.rest) areas.push(T.otherAreas(r.rest));
		if (areas.length) parts.push(areas.join(', '));
		if (r.gold !== null) parts.push(T.needs(r.gold, theorem));
		return parts.join(' · ');
	}
	const said = $derived(reading ? readingText(reading) : '');

	/** The band of the layer read out, outlined. */
	const mark = $derived.by(() => {
		if (!full || !shape || layer === null) return null;
		const l = shape.layers[layer];
		const w = Math.max(1, l.total * full.scale.thing);
		const y = full.ground - (layer + 1) * full.scale.layer;
		return { x: width / 2 - w / 2 - 2, y: y - 1, w: w + 4, h: full.scale.layer + 2, yMid: y };
	});

	function layerAt(e: PointerEvent) {
		if (!full || !shape) return;
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const y = e.clientY - box.top;
		const i = Math.floor((full.ground - y) / full.scale.layer);
		layer = Math.min(shape.layers.length - 1, Math.max(0, i));
	}

	function onKey(e: KeyboardEvent) {
		if (!shape) return;
		const n = shape.layers.length;
		const cur = layer ?? n - 1;
		const to: Record<string, number> = {
			ArrowUp: cur + 1,
			ArrowRight: cur + 1,
			ArrowDown: cur - 1,
			ArrowLeft: cur - 1,
			PageUp: cur + 10,
			PageDown: cur - 10,
			Home: 0,
			End: n - 1
		};
		if (!(e.key in to)) return;
		e.preventDefault();
		e.stopPropagation();
		layer = Math.min(n - 1, Math.max(0, to[e.key]));
	}

	/** `sorry` is an axiom to Lean (`sorryAx`); here it is told apart, in the words its row uses. */
	const SORRY = 'sorryAx';
	const axioms = $derived((pair?.all.axioms ?? []).filter((a) => a !== SORRY));
	const hasSorry = $derived((pair?.all.axioms ?? []).includes(SORRY));

	const summary = $derived(
		!pair
			? ''
			: theorem
				? [
						T.toSay(pair.statement.total),
						T.toProve(pair.all.total),
						T.onAxioms(axioms.length) + (hasSorry ? `, ${T.andSorry}` : '')
					].join(' · ')
				: [T.toStateType(pair.statement.total), T.toDefine(pair.all.total)].join(' · ')
	);
</script>

{#if pair && shape && small}
	<div class="tower">
		<button
			class="head"
			aria-expanded={open}
			aria-controls="{id}-full"
			{@attach explain(SIGNS.counts)}
			onclick={() => (open = !open)}
		>
			<svg
				class="small"
				width={SMALL_W}
				height={small.h}
				viewBox="0 0 {SMALL_W} {small.h}"
				aria-hidden="true"
			>
				<TowerBands rects={small.rects} />
			</svg>
			<span class="counts">{summary}</span>
			<span class="chev" aria-hidden="true">{open ? '−' : '+'}</span>
		</button>

		{#if open}
			<div class="full" id="{id}-full" bind:clientWidth={width}>
				{#if full}
					<div
						class="figure"
						role="slider"
						tabindex="0"
						aria-label={T.label(declLabel(decl.name))}
						aria-valuemin={1}
						aria-valuemax={shape.layers.length}
						aria-valuenow={(layer ?? shape.layers.length - 1) + 1}
						aria-valuetext={said || T.layer(shape.layers.length, shape.layers.length, 1)}
						aria-orientation="vertical"
						onpointermove={layerAt}
						onpointerdown={layerAt}
						onkeydown={onKey}
						onfocus={() => (layer ??= shape.layers.length - 1)}
					>
						<svg {width} height={full.height} viewBox="0 0 {width} {full.height}">
							<text class="top-name" x={width / 2} y={TOP - 7} text-anchor="middle">
								{declLabel(decl.name)}
							</text>
							<TowerBands rects={full.rects} />
							{#if mark}
								<rect class="mark" x={mark.x} y={mark.y} width={mark.w} height={mark.h} />
								<line
									class="tick"
									x1="0"
									x2="6"
									y1={mark.yMid + full.scale.layer / 2}
									y2={mark.yMid + full.scale.layer / 2}
								/>
							{/if}
							<line
								class="ground"
								x1="0"
								x2={width}
								y1={full.ground + 0.5}
								y2={full.ground + 0.5}
							/>
						</svg>
					</div>
				{/if}
				<p class="reading" aria-live="polite">{said || T.pointAt}</p>

				<div class="axioms">
					<span class="axioms-label">{T.axioms}</span>
					{#if axioms.length}
						{#each axioms as a (a)}
							<NameCard full={a}><code class="axiom"><Name name={a} /></code></NameCard>
						{/each}
					{:else}
						<span class="none">{T.noAxioms}</span>
					{/if}
				</div>
				{#if hasSorry}
					<div class="axioms sorry">
						<Mark move="sorry" />
						<NameCard full={SORRY}><code class="axiom">sorry</code></NameCard>
						<span class="sorry-words">{WORDS.notProved}</span>
					</div>
				{/if}

				<TowerLegend items={legend} gold={shape.hasGold ? T.goldKey(theorem) : null} />
				<p class="note">{T.howToRead(theorem)}</p>
				{#if shape.hasGold}<p class="note">{T.gold(theorem)}</p>{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.tower {
		margin-top: 0.6rem;
	}
	.head {
		display: inline-flex;
		align-items: flex-end;
		gap: 0.75rem;
		max-width: 100%;
		padding: 0.25rem 0.5rem 0.25rem 0.25rem;
		border: 1px solid transparent;
		border-radius: var(--radius);
		background: none;
		cursor: pointer;
		text-align: left;
	}
	.head:hover {
		border-color: var(--hairline);
		background: var(--surface);
	}
	.small {
		flex: none;
		display: block;
		border-bottom: 1px solid var(--ink-3);
	}
	.counts {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.chev {
		font-family: var(--sans);
		color: var(--ink-3);
		width: 0.8rem;
	}
	.full {
		margin: 0.75rem 0 0.5rem;
		padding: 1rem 0 0.5rem;
		border-top: 1px solid var(--hairline);
		display: grid;
		gap: 0.7rem;
	}
	.figure {
		touch-action: none;
		cursor: crosshair;
		border-radius: 4px;
	}
	.figure svg {
		display: block;
	}
	.top-name {
		font-family: var(--mono);
		font-size: 11px;
		fill: var(--ink);
	}
	.mark {
		fill: none;
		stroke: var(--ink);
		stroke-width: 1;
	}
	.tick {
		stroke: var(--ink);
		stroke-width: 2;
	}
	.ground {
		stroke: var(--ink);
		stroke-width: 1;
	}
	.reading {
		margin: 0;
		min-height: 2.6em;
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.3;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.axioms {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.3rem 0.8rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.axioms-label {
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.sorry {
		align-items: center;
		gap: 0.45rem;
	}
	.sorry-words {
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.95rem;
	}
	.axiom {
		font-family: var(--mono);
		font-size: 0.8rem;
		color: var(--ink);
	}
	.note {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.82rem;
		line-height: 1.4;
		color: var(--ink-3);
	}
</style>
