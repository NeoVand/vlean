<script lang="ts">
	import { readFile } from '#lib/reading/read.js';
	import { S } from '#lib/reading/sentences.js';
	import SidePage from '#lib/side/SidePage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const items = $derived(readFile(data.data, data.models, { file: data.file }));
	const title = $derived(data.title ?? data.file);
	const decls = $derived(
		items.flatMap((it) =>
			'fold' in it || it.block.kind !== 'statement' || !it.block.decl ? [] : [it.block.decl]
		)
	);
</script>

<svelte:head><title>{S.pageTitle(title)}</title></svelte:head>

<SidePage data={data.data} {items}>
	{#snippet head()}
		<h1>{title}</h1>
		<p class="notice">{S.notice}</p>
		<nav class="contents" aria-label={S.contents}>
			<p class="label">{S.contents}</p>
			{#if decls.length}
				<ul>
					{#each decls as d (d)}<li><a href="#decl-{d}"><code>{d}</code></a></li>{/each}
				</ul>
			{:else}
				<p>{S.contentsNone}</p>
			{/if}
		</nav>
	{/snippet}
</SidePage>

<style>
	h1 {
		font-size: 1.7rem;
		margin: 0 0 0.6rem;
		overflow-wrap: anywhere;
	}
	.notice {
		max-width: 46rem;
		color: var(--ink-2);
		margin: 0 0 1rem;
	}
	.contents {
		margin: 0 0 1.5rem;
	}
	.contents .label {
		font-weight: 600;
		margin: 0 0 0.2rem;
	}
	.contents ul {
		margin: 0;
		padding-left: 1.2em;
	}
	.contents code {
		font-family: var(--mono);
		font-size: 0.88em;
		overflow-wrap: anywhere;
	}
</style>
