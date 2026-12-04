<!-- Everything known after a step, and what is left to prove: Lean's own record of that point. -->
<script lang="ts">
	import { boardAfter, type ProofModel, type Row } from '#lib/derive/index.js';
	import { S, goalLine, knownFact, knownLine } from '#lib/reading/sentences.js';
	import Say from './Say.svelte';

	let { model, row }: { model: ProofModel; row: Row } = $props();
	const board = $derived.by(() => {
		try {
			return boardAfter(model, row);
		} catch {
			return null;
		}
	});
</script>

<div class="known">
	{#if !board || (!board.goals.length && !board.closed)}
		<p>{S.knownUnavailable}</p>
	{:else if !board.goals.length}
		<p>{S.knownClosed}</p>
	{:else}
		{#each board.goals as g (g.key)}
			{#if g.objects.length}
				<p class="label">{S.knownObjects}</p>
				<ul>
					{#each g.objects as o (o.fvarId)}<li>
							<Say say={knownLine(o.name, o.type, o.inst)} />
						</li>{/each}
				</ul>
			{/if}
			<p class="label">{S.knownFacts}</p>
			{#if g.facts.length}
				<ul>
					{#each g.facts as o (o.fvarId)}<li>
							<Say say={o.inst ? knownLine(o.name, o.type, true) : knownFact(o.name, o.type)} />
						</li>{/each}
				</ul>
			{:else}
				<p>{S.knownNone}</p>
			{/if}
			<p class="label">{S.knownGoal}</p>
			<p><Say say={goalLine(g.target, model.decl)} /></p>
		{/each}
	{/if}
</div>

<style>
	.known {
		margin-top: 0.4rem;
		/* a plain card that holds on the page and on a pointed block alike */
		padding: 0.6rem 0.75rem;
		background: var(--paper);
		border: var(--line) solid var(--hairline-strong);
		border-radius: 0;
		font-size: 0.93em;
	}
	.label {
		font-weight: 600;
		margin: 0.4rem 0 0.15rem;
	}
	.label:first-child {
		margin-top: 0;
	}
	p {
		margin: 0;
	}
	ul {
		margin: 0;
		padding-left: 1.2em;
	}
</style>
