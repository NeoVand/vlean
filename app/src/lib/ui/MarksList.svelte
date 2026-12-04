<!--
	Every mark the reader's pages can show, each drawn by the component the page
	draws it with and named from the phrasebook: the steps' marks and the gold
	diamond, the threads' marks, the stage's solid and dashed gold. One list for
	the welcome page and the keys panel.
-->
<script lang="ts">
	import { MOVES, MOVE_NAMES, WORDS } from '#lib/derive/index.js';
	import ChoiceDiamond from './ChoiceDiamond.svelte';
	import Mark from './Mark.svelte';
	import StageDisc from './StageDisc.svelte';
	import ThreadMark, { type ThreadMarkKind } from './ThreadMark.svelte';

	interface Props {
		/** In the keys panel: one column, smaller type. */
		compact?: boolean;
		/** The id of the heading this list is labelled by, if any. */
		labelledby?: string;
	}

	let { compact = false, labelledby }: Props = $props();

	const THREAD: [ThreadMarkKind, string][] = [
		['made', WORDS.madeMark],
		['use', WORDS.useMark],
		['silent', WORDS.silentMark],
		['mention', WORDS.mentionMark],
		['dead', WORDS.deadMark]
	];
</script>

<div class={['marks', compact && 'compact']} aria-labelledby={labelledby} role="group">
	<h3>{WORDS.marksMoves}</h3>
	<ul>
		{#each MOVES as m (m)}
			<li><span class="glyph"><Mark move={m} /></span><span>{MOVE_NAMES[m]}</span></li>
		{/each}
		<li><span class="glyph"><ChoiceDiamond /></span><span>{WORDS.choiceMark}</span></li>
	</ul>
	<h3>{WORDS.marksThreads}</h3>
	<ul>
		{#each THREAD as [k, words] (k)}
			<li>
				<span class="glyph thread">
					<svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true">
						{#if k !== 'dead'}<line x1="8" y1="0" x2="8" y2="14" class="lane" />{/if}
						<ThreadMark kind={k} x={8} y={7} lit />
					</svg>
				</span><span>{words}</span>
			</li>
		{/each}
	</ul>
	<h3>{WORDS.marksStage}</h3>
	<ul>
		<li><span class="glyph"><StageDisc /></span><span>{WORDS.scale.granted}</span></li>
		<li><span class="glyph"><StageDisc claim /></span><span>{WORDS.scale.claim}</span></li>
	</ul>
</div>

<style>
	h3 {
		margin: 1rem 0 0.45rem;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	h3:first-child {
		margin-top: 0;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr));
		gap: 0.45rem 1rem;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-2);
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.glyph {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 16px;
	}
	.thread {
		color: var(--teal);
	}
	.lane {
		stroke: currentColor;
		stroke-width: 1.25;
		opacity: 0.85;
	}
	.compact h3 {
		margin-top: 0.8rem;
	}
	.compact ul {
		grid-template-columns: 1fr;
		gap: 0.3rem;
		font-size: 0.85rem;
	}
</style>
