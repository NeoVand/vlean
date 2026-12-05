<!--
	The mark Lean puts on a name the proof text cannot use (`n✝¹`): one small
	raised dagger with its index, in secondary ink, drawn by the text font.
	Copying yields Lean's own characters. With `card`, pointing or focusing
	shows the glossary's sentence.
-->
<script lang="ts">
	import { GLOSSARY } from '#lib/derive/index.js';
	import { inaccShown } from './format';

	interface Props {
		/** Lean's text of the mark: `✝`, `✝¹`, … */
		mark: string;
		/** Show its own card (off inside a formula that has its own). */
		card?: boolean;
	}

	let { mark, card = true }: Props = $props();
	let shown = $state(false);
	const id = $props.id();
</script>

{#if card}
	<span
		class="inacc"
		data-inacc
		data-lean-root
		data-lean={mark}
		role="button"
		tabindex="0"
		aria-label={`${mark}: ${GLOSSARY.inaccessible}`}
		aria-describedby={shown ? id : undefined}
		onmouseenter={() => (shown = true)}
		onmouseleave={() => (shown = false)}
		onfocus={() => (shown = true)}
		onblur={() => (shown = false)}
	>
		{inaccShown(mark)}{#if shown}<span class="card" {id} role="tooltip">
				{GLOSSARY.inaccessible}
			</span>{/if}
	</span>
{:else}
	<span class="inacc" data-inacc data-lean-root data-lean={mark}>{inaccShown(mark)}</span>
{/if}

<style>
	/* global: a formula draws the same mark in its own markup (Formula.svelte, `textHtml`) */
	:global(span.inacc) {
		position: relative;
		display: inline-block;
		margin-left: 0.04em;
		font-family: 'STIX Two Text', serif;
		font-style: normal;
		/* at least 11px (was 0.68em alone, 10.3px in small text): nothing drawn smaller (defect 50) */
		font-size: max(0.68em, 11px);
		line-height: 1;
		vertical-align: 0.55em;
		letter-spacing: 0;
		/* its own box: inside a hanging unit of a formula (a negative first-line indent) it would
		   take the unit's indent, and its dagger would stand a step to the left, over the name */
		text-indent: 0;
		color: var(--ink-2);
		cursor: help;
	}
	:global(span.inacc:focus-visible) {
		outline: 2px solid var(--teal);
		outline-offset: 1px;
	}
	.card {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 40;
		width: max-content;
		max-width: min(20rem, 80vw);
		padding: 0.4rem 0.6rem;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		border-radius: 6px;
		box-shadow: 0 8px 24px color-mix(in srgb, var(--shadow) 12%, transparent);
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.35;
		color: var(--ink);
		white-space: normal;
		vertical-align: baseline;
	}
</style>
