<!--
	Every mark the reader's pages can show, each drawn by the component the page
	draws it with and named from the phrasebook: the steps' marks and the gold
	diamond, the threads' marks, the stage's solid and dashed gold. One list for
	the welcome page and the keys panel.
-->
<script lang="ts">
	import { MOVES, MOVE_NAMES, SIGNS, WORDS, type Move } from '#lib/derive/index.js';
	import ChoiceDiamond from './ChoiceDiamond.svelte';
	import Mark from './Mark.svelte';
	import StageDisc from './StageDisc.svelte';
	import ThreadMark, { type ThreadMarkKind } from './ThreadMark.svelte';

	interface Props {
		/** In the keys panel: one column, smaller type. */
		compact?: boolean;
		/** The id of the heading this list is labelled by, if any. */
		labelledby?: string;
		/** In a proof's keys panel: per move, the tactics of this proof read as that move. */
		tactics?: Map<Move, { name: string; count: number }[]>;
	}

	let { compact = false, labelledby, tactics }: Props = $props();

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
			{@const used = tactics?.get(m) ?? []}
			<li>
				<span class="glyph"><Mark move={m} /></span><span>{MOVE_NAMES[m]}</span>
				{#if used.length}
					<span class="tactics">
						{#each used as t (t.name)}<code data-box="chip" title={WORDS.steps(t.count)}>
								{t.name}
							</code>{/each}
					</span>
				{/if}
			</li>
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
	<!-- our other signs, in the sentences they give where they stand (SIGNS) -->
	<h3>{WORDS.marksSigns}</h3>
	<ul class="signs">
		<li><span class="glyph sign">⊢</span><span>{SIGNS.turnstile}</span></li>
		<li><span class="glyph sign pale">h</span><span>{SIGNS.unused}</span></li>
		<li><span class="glyph sign dotted">−</span><span>{SIGNS.dottedSign}</span></li>
		<li><span class="glyph sign">✝</span><span>{SIGNS.dagger}</span></li>
		<li><span>{SIGNS.counts}</span></li>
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
		flex-wrap: wrap;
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
	.tactics {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-left: 0.25rem;
	}
	.tactics code {
		color: var(--ink);
		background: color-mix(in srgb, var(--ink) 7%, transparent);
	}
	.lane {
		stroke: currentColor;
		stroke-width: 1.25;
		opacity: 0.85;
	}
	/* the signs' sentences are long: one per line */
	ul.signs {
		grid-template-columns: 1fr;
	}
	.sign {
		font-family: var(--math);
		color: var(--ink);
	}
	.sign.pale {
		color: var(--ink-4);
	}
	.sign.dotted {
		text-decoration: underline dotted var(--amber-line);
		text-underline-offset: 3px;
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
