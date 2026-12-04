<!--
	A statement as what is granted and what is to show: the initial goal's
	context, then its target, capped at three lines. Used on the welcome and
	file screens.
-->
<script lang="ts">
	import type { DeclSummary } from '#lib/data/load.js';
	import { WORDS } from '#lib/derive/index.js';
	import Formula from './Formula.svelte';
	import { binderText } from './format';

	interface Props {
		decl: DeclSummary;
	}

	let { decl }: Props = $props();

	const facts = $derived(decl.hypotheses.map((h) => `${h.name} : ${h.type.text}`).join(', '));
</script>

<span class="summary">
	{#if decl.conclusion !== null}
		{#if decl.objects.length}
			<span class="given">
				<span class="word">{WORDS.takeAny}</span>
				<Formula f={{ text: binderText(decl.objects) }} />
			</span>
		{/if}
		{#if decl.hypotheses.length}
			<span class="given">
				<span class="word">{WORDS.suppose}</span>
				<Formula f={{ text: facts }} />
			</span>
		{/if}
		{#if decl.instances}<span class="inst">{WORDS.instances(decl.instances)}</span>{/if}
		<span class="conclusion"><Formula f={{ text: decl.conclusion }} /></span>
	{:else}
		<span class="conclusion"><Formula f={{ text: decl.statement }} /></span>
	{/if}
</span>

<style>
	.summary {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}
	.given {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		font-size: 0.95rem;
		line-height: 1.4rem;
		color: var(--ink);
	}
	.given :global(.formula) {
		white-space: normal;
	}
	.word {
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
	}
	.inst {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.conclusion {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		margin-top: 0.15rem;
		font-size: 1.15rem;
		line-height: 1.6rem;
	}
	.conclusion :global(.formula) {
		white-space: normal;
	}
</style>
