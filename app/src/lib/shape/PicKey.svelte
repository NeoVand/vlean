<!--
	The key over the first proof of a page in the view "Lean and picture": one short
	sentence for what the lanes are, then a small sample of each mark the page draws,
	drawn as the picture draws it, with its words beside it. Only the marks the page uses.
	(The lines are not drawn on a phone: there their samples are not shown either.)
-->
<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { SHAPE } from '#lib/reading/sentences.js';
	import Formula from '#lib/ui/Formula.svelte';
	import { prefs } from '#lib/side/prefs.svelte.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';

	let {
		uses = false,
		crossing = false,
		waits = false,
		went = false,
		came = false
	}: {
		/** A line from a fact to a step that uses it, with a dot where it turns off. */
		uses?: boolean;
		/** A claim proved inside, crossing to the fact it became. */
		crossing?: boolean;
		/** The rail of a part that waits. */
		waits?: boolean;
		/** A part of a formula that goes at the next step. */
		went?: boolean;
		/** A part of a formula that came at this step. */
		came?: boolean;
	} = $props();

	/** A small formula with the mark on it: drawn by Formula, as in the picture. */
	const sample = (tag: 'went' | 'came'): FormulaT => ({
		text: 'x + 1',
		terms: [
			{ s: 0, e: 5, k: 'sub', head: 'HAdd.hAdd' },
			{ s: 0, e: 1, k: 'bound' },
			{ s: 4, e: 5, k: 'lit' }
		],
		spans: [{ s: 0, e: 5, tag }]
	});
</script>

<div class="key" data-pic-caption>
	<p class="what">
		<span class="beside">{SHAPE.keyBeside}</span>
		<span class="stacked">{SHAPE.keyStacked}</span>
		<!-- at "Steps" the picture leaves out the statement after a step that changes only a piece of it (shape/marks.ts, thinned) -->
		{#if prefs.level === 'steps'}<span class="thinned">{SHAPE.keyThinned}</span>{/if}
	</p>
	<ul class="samples">
		<!-- every picture ends in it: always said -->
		<li class="done-sample">
			<span class="done"><CircleCheck size={14} aria-hidden="true" />{SHAPE.nothingLeft}</span>
			<span>{SHAPE.keyDone}</span>
		</li>
		{#if uses}
			<li class="line-sample">
				<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true">
					<path class="use" d="M 1 3 H 9 Q 13 3 13 7 V 13 H 33" />
					<path class="use" d="M 13 8 H 33" />
					<circle class="dot" cx="13" cy="8" r="2.5" />
				</svg>
				<span>{SHAPE.keyUses}</span>
			</li>
		{/if}
		{#if crossing}
			<li class="line-sample">
				<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true">
					<path class="cross" d="M 1 8 H 33" />
				</svg>
				<span>{SHAPE.keyCrossing}</span>
			</li>
		{/if}
		{#if waits}
			<li class="line-sample">
				<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true">
					<path class="rail" d="M 9 1 V 15" />
				</svg>
				<span>{SHAPE.keyWaits}</span>
			</li>
		{/if}
		{#if went}
			<li>
				<span class="mark-sample"><Formula f={sample('went')} /></span><span>
					{SHAPE.keyWent}
				</span>
			</li>
		{/if}
		{#if came}
			<li>
				<span class="mark-sample"><Formula f={sample('came')} /></span><span>
					{SHAPE.keyCame}
				</span>
			</li>
		{/if}
	</ul>
</div>

<style>
	.key {
		margin: 0.75rem 0 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.4;
		color: var(--ink-2);
	}
	.what {
		margin: 0;
		font-family: var(--serif);
		font-size: 0.95rem;
	}
	.stacked {
		display: none;
	}
	.thinned {
		display: block;
		margin-top: 0.25rem;
	}
	.samples {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.5rem;
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	.samples li {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
	}
	.done-sample {
		flex-basis: 100%;
	}
	.done {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.3rem;
		color: var(--green-ink);
	}
	.done :global(svg) {
		color: var(--green);
	}
	.mark-sample {
		font-family: var(--serif);
		font-size: 0.95rem;
		color: var(--ink);
	}
	svg {
		flex: none;
		overflow: visible;
	}
	path {
		fill: none;
		stroke-width: 1.25;
		stroke-linecap: round;
	}
	.use {
		stroke: var(--violet);
		opacity: 0.6;
	}
	.dot {
		fill: var(--violet);
	}
	.cross {
		stroke: var(--gold-line);
	}
	.rail {
		stroke: var(--ink-3);
		stroke-dasharray: 2 3;
	}
	/* a phone: the lanes stand one under the other, and no line is drawn */
	@media (max-width: 899px) {
		.beside,
		.line-sample {
			display: none;
		}
		.stacked {
			display: inline;
		}
	}
</style>
