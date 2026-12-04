<!--
	The small mark that hangs a row on the spine. One shape and colour per move;
	the meanings are fixed (see the legend on the welcome page).
-->
<script lang="ts">
	import type { Move } from '#lib/derive/index.js';

	interface Props {
		move: Move | null;
		size?: number;
	}

	let { move, size = 14 }: Props = $props();
</script>

<svg
	class="mark"
	width={size}
	height={size}
	viewBox="0 0 14 14"
	aria-hidden="true"
	data-move={move ?? 'header'}
>
	{#if move === 'take'}
		<circle cx="7" cy="7" r="4.2" fill="var(--surface)" stroke="var(--ink)" stroke-width="1.4" />
	{:else if move === 'suppose'}
		<circle cx="7" cy="7" r="4.2" fill="var(--coral-bg)" stroke="var(--coral)" stroke-width="1.4" />
	{:else if move === 'choose'}
		<circle cx="7" cy="7" r="4.4" fill="var(--gold)" stroke="var(--gold-ink)" stroke-width="1" />
	{:else if move === 'claim'}
		<rect
			x="2.9"
			y="2.9"
			width="8.2"
			height="8.2"
			rx="1"
			fill="var(--surface)"
			stroke="var(--ink)"
			stroke-width="1.4"
		/>
	{:else if move === 'known'}
		<circle cx="7" cy="7" r="3" fill="var(--ink)" />
	{:else if move === 'define'}
		<rect
			x="2.9"
			y="2.9"
			width="8.2"
			height="8.2"
			rx="1"
			fill="var(--gold-bg)"
			stroke="var(--gold-line)"
			stroke-width="1.4"
		/>
		<path d="M5 6h4M5 8.2h4" stroke="var(--gold-ink)" stroke-width="1.1" />
	{:else if move === 'sorry'}
		<!-- a gap in the proof: an open ring, dashed -->
		<circle
			cx="7"
			cy="7"
			r="4.4"
			fill="none"
			stroke="var(--coral)"
			stroke-width="1.4"
			stroke-dasharray="2 1.6"
		/>
	{:else if move === 'use'}
		<path d="M3.2 2.8 L11.2 7 L3.2 11.2 Z" fill="var(--teal)" />
	{:else if move === 'rewrite'}
		<circle
			cx="7"
			cy="7"
			r="4.2"
			fill="var(--violet-bg)"
			stroke="var(--violet)"
			stroke-width="1.4"
		/>
		<path d="M7 2.8 A4.2 4.2 0 0 1 7 11.2 Z" fill="var(--violet)" />
	{:else if move === 'chain'}
		<!--
			Two candidates, for the coordinator to choose between (Phase J); the other
			goes once chosen. A: two links of a chain, in the rewrite's violet.
			B: a column of relations, the signs stacked on one rule.
		-->
		<g class="chain-a">
			<rect
				x="4"
				y="1.6"
				width="6"
				height="6.4"
				rx="3"
				fill="none"
				stroke="var(--violet)"
				stroke-width="1.4"
			/>
			<rect
				x="4"
				y="6"
				width="6"
				height="6.4"
				rx="3"
				fill="var(--violet-bg)"
				fill-opacity="0.6"
				stroke="var(--violet)"
				stroke-width="1.4"
			/>
		</g>
		<g class="chain-b">
			<path
				d="M4 2.4v9.2M6.4 3.6h4.4M6.4 7h4.4M6.4 10.4h4.4"
				fill="none"
				stroke="var(--violet)"
				stroke-width="1.4"
				stroke-linecap="round"
			/>
		</g>
	{:else if move === 'split'}
		<path
			d="M7 12V7.2M7 7.2 3 2.6M7 7.2l4-4.6"
			fill="none"
			stroke="var(--amber-line)"
			stroke-width="1.6"
			stroke-linecap="round"
		/>
	{:else if move === 'machine'}
		<rect
			x="2.6"
			y="2.6"
			width="8.8"
			height="8.8"
			rx="1"
			fill="var(--surface)"
			stroke="var(--grey)"
			stroke-width="1.2"
		/>
		<path d="M3 8.6 8.6 3M5.2 11 11 5.2" stroke="var(--grey)" stroke-width="1.1" />
	{:else if move === 'restate'}
		<circle
			cx="7"
			cy="7"
			r="4.2"
			fill="none"
			stroke="var(--ink-2)"
			stroke-width="1.3"
			stroke-dasharray="2 1.6"
		/>
	{:else if move === 'contradiction'}
		<path
			d="M7 1.8v10.4M2.5 4.4l9 5.2M2.5 9.6l9-5.2"
			stroke="var(--coral)"
			stroke-width="1.6"
			stroke-linecap="round"
		/>
	{:else if move === 'unknown'}
		<circle
			cx="7"
			cy="7"
			r="4.2"
			fill="none"
			stroke="var(--grey)"
			stroke-width="1.2"
			stroke-dasharray="1.2 1.6"
		/>
	{:else}
		<rect x="5" y="5" width="4" height="4" fill="var(--ink-2)" transform="rotate(45 7 7)" />
	{/if}
</svg>

<style>
	.mark {
		display: block;
		flex: none;
	}
	.chain-b,
	:global(:root[data-chain-mark='b']) .chain-a {
		display: none;
	}
	:global(:root[data-chain-mark='b']) .chain-b {
		display: inline;
	}
</style>
