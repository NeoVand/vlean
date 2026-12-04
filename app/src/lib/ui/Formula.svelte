<!--
	Lean's printed text, never converted to another notation. Lean's own line
	breaks are kept; the parts Lean's diff marked as changed are tinted.
-->
<script lang="ts">
	import type { Formula } from '#lib/derive/index.js';
	import { runs } from './format';

	interface Props {
		f: Formula;
		/** Tint colour family for changed parts. */
		tint?: 'rewrite' | 'none';
		/** Single line, cut with an ellipsis (the full text is in the title). */
		clip?: boolean;
	}

	let { f, tint = 'rewrite', clip = false }: Props = $props();

	const parts = $derived(runs(f));
</script>

<span class={['formula', clip && 'clip']} title={clip ? f.text : undefined}>
	{#each parts as part, i (i)}{#if part.tint && tint !== 'none'}<mark>
				{part.text}
			</mark>{:else}{part.text}{/if}{/each}
</span>

<style>
	.formula {
		font-family: var(--math);
		font-variant-numeric: lining-nums;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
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
</style>
