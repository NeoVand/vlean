<!--
	Lean's printed text, never converted to another notation. Lean's own line
	breaks are kept on wide screens; below 600 px long expressions reflow. Names
	break only after `.` and `_`. The parts Lean's diff marked as changed are tinted.
-->
<script lang="ts">
	import type { Formula } from '#lib/derive/index.js';
	import { breakable, runs } from './format';

	interface Props {
		f: Formula;
		/** Tint colour family for changed parts. */
		tint?: 'rewrite' | 'none';
		/** Single line, cut with an ellipsis (the full text is in the title). */
		clip?: boolean;
	}

	let { f, tint = 'rewrite', clip = false }: Props = $props();

	const parts = $derived(
		runs(f).map((r) => ({ ...r, pieces: clip ? [r.text] : breakable(r.text) }))
	);
</script>

{#snippet text(pieces: string[])}{#each pieces as p, i (i)}{#if i}<wbr />{/if}{p}{/each}{/snippet}

<span class={['formula', clip && 'clip']} title={clip ? f.text : undefined}>
	{#each parts as part, i (i)}{#if part.tint && tint !== 'none'}<mark>
				{@render text(part.pieces)}
			</mark>{:else}{@render text(part.pieces)}{/if}{/each}
</span>

<style>
	.formula {
		font-family: var(--math);
		font-style: normal;
		font-variant-numeric: lining-nums;
		white-space: pre-wrap;
		overflow-wrap: normal;
	}
	.clip {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		display: inline-block;
		max-width: 100%;
		vertical-align: bottom;
	}
	mark {
		background: var(--violet-bg);
		color: inherit;
		border-radius: 2px;
		box-shadow: 0 0 0 1.5px var(--violet-bg);
	}
	@media (max-width: 600px) {
		.formula:not(.clip) {
			white-space: normal;
		}
	}
</style>
