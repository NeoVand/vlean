<!--
	The stage: a picture of what the proof talks about at the selected step.
	How many granted facts it drew, tagged and listed (each count a handle that
	lights those facts on the board), then one line per ordered number type
	that has something to draw, and the fixed sentence on scale. With nothing
	to draw the stage is the cast alone (the board below), and the counts say so.
-->
<script lang="ts">
	import { WORDS } from '#lib/derive/index.js';
	import type { Stage } from '#lib/derive/stage/index.js';
	import StageLine from './StageLine.svelte';

	interface Props {
		stage: Stage;
		glow: ReadonlySet<string> | null;
		onglow: (ids: string[] | null) => void;
	}

	let { stage, glow, onglow }: Props = $props();

	const kinds = ['drawn', 'tagged', 'listed'] as const;
	const literal = $derived(stage.axes.some((a) => a.literal));
	/** A count clicked stays lit until clicked again or the step changes. */
	let held = $derived.by(() => {
		void stage;
		return null as (typeof kinds)[number] | null;
	});
	function light(k: (typeof kinds)[number] | null) {
		onglow(k ? stage.counts[k] : held ? stage.counts[held] : null);
	}
</script>

<section class="stage" aria-label={WORDS.stage}>
	<h3>
		{WORDS.stage}
		<span class="counts">
			{#each kinds as k, i (k)}{#if i}<span class="dot">·</span>{/if}<button
					class={['count', held === k && 'on']}
					aria-pressed={held === k}
					data-count={k}
					disabled={stage.counts[k].length === 0}
					onpointerenter={() => light(k)}
					onpointerleave={() => light(null)}
					onfocus={() => light(k)}
					onblur={() => light(null)}
					onclick={() => {
						held = held === k ? null : k;
						light(held);
					}}
				>
					{WORDS[k]}
					<span class="n">{stage.counts[k].length}</span>
				</button>{/each}
		</span>
	</h3>
	{#if stage.axes.length}
		<div class="lines">
			{#each stage.axes as a (a.type)}
				<StageLine axis={a} {glow} {onglow} />
			{/each}
		</div>
		<p class="scale">{WORDS.notToScale(literal)}</p>
	{/if}
	{#if stage.cycle.size}<p class="scale">{WORDS.noOrderLine}</p>{/if}
</section>

<style>
	.stage {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding-bottom: 0.7rem;
		border-bottom: 1px solid var(--hairline);
	}
	h3 {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.5rem;
		margin: 0;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.counts {
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
	}
	.dot {
		margin: 0 0.3rem;
		color: var(--hairline-strong);
	}
	.count {
		border: 0;
		background: none;
		padding: 0 0.15rem;
		font: inherit;
		color: var(--ink-2);
		cursor: pointer;
		border-radius: 3px;
	}
	.count:disabled {
		cursor: default;
		color: var(--ink-3);
	}
	.count .n {
		font-variant-numeric: tabular-nums;
		color: var(--ink);
		text-decoration: underline dotted var(--hairline-strong);
		text-underline-offset: 3px;
	}
	.count:not(:disabled):hover .n,
	.count.on .n {
		text-decoration-color: var(--gold);
	}
	.count.on {
		background: var(--gold-bg);
	}
	.lines {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		overflow-x: auto;
		padding: 0.1rem 0.1rem 0.2rem;
	}
	.scale {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-style: italic;
		color: var(--ink-3);
	}
</style>
