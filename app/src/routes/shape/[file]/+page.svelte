<!-- A trial (briefShape.md): for each proof of a file, how it moves. Linked from nowhere. -->
<script lang="ts">
	import { SHAPE } from '#lib/reading/sentences.js';
	import Moves from '#lib/shape/Moves.svelte';
	import { movesWorth } from '#lib/shape/moves.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{SHAPE.title}: {data.file}</title></svelte:head>

<main class="shape-page">
	<h1><code>{data.file}</code></h1>
	<p class="notice">{SHAPE.notice}</p>
	{#each data.models as m, i (m.decl.name)}
		<article id="decl-{m.decl.name}">
			<h2><code>{m.decl.name}</code></h2>
			{#if !movesWorth(m)}<p class="notice">{SHAPE.notWorth}</p>{/if}
			<Moves model={m} again={i > 0} />
		</article>
	{:else}
		<p>{SHAPE.none}</p>
	{/each}
</main>

<style>
	.shape-page {
		max-width: 76rem;
		margin: 0 auto;
		padding: 2rem 1.5rem 6rem;
	}
	h1 {
		margin: 0 0 0.5rem;
		font-size: 1.3rem;
	}
	h2 {
		margin: 2.5rem 0 0.75rem;
		font-size: 1.05rem;
		overflow-wrap: anywhere;
	}
	code {
		font-family: var(--mono);
	}
	.notice {
		max-width: 46rem;
		font-family: var(--serif);
		color: var(--ink-2);
	}
</style>
