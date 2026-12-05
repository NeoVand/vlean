<script lang="ts">
	import { contentsName } from '#lib/reading/kinds.js';
	import { readFile } from '#lib/reading/read.js';
	import { S, statementSay } from '#lib/reading/sentences.js';
	import { KIND_ICONS } from '#lib/side/kinds.js';
	import SidePage from '#lib/side/SidePage.svelte';
	import { tick } from 'svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const items = $derived(readFile(data.data, data.models, { file: data.file, foldHeader: true }));
	const title = $derived(data.title ?? data.file);
	/** The declarations the page reads, with their kind. */
	const decls = $derived(
		items.flatMap((it) => {
			if ('fold' in it || it.block.kind !== 'statement' || !it.block.decl) return [];
			const d = data.data.declarations.find((x) => x.name === it.block.decl);
			const shown = d ? contentsName(data.data, d) : null;
			return d && shown
				? [{ name: d.name, shown, kind: it.statement?.kind ?? statementSay(d).kind }]
				: [];
		})
	);
	function go(e: MouseEvent, name: string) {
		e.preventDefault();
		history.replaceState(history.state, '', `#decl-${name}`);
		document.getElementById(`decl-${name}`)?.scrollIntoView({ block: 'start' });
	}
	// the page is drawn after it loads, so the browser cannot scroll to its address's anchor: it is done here
	$effect(() => {
		void items;
		const id = decodeURIComponent(location.hash.slice(1));
		if (!id) return;
		const go = () => document.getElementById(id)?.scrollIntoView({ block: 'start' });
		// again once the fonts and the pictures above it have taken their size
		void tick()
			.then(go)
			.then(() => document.fonts.ready)
			.then(() => requestAnimationFrame(() => requestAnimationFrame(go)));
	});
</script>

<svelte:head><title>{S.pageTitle(title)}</title></svelte:head>

<SidePage data={data.data} {items}>
	{#snippet head()}
		<h1>{title}</h1>
		{#if decls.length > 1}
			<nav class="contents" aria-label={S.contents}>
				<span class="label">{S.contents}:</span>
				{#each decls as d (d.name)}
					{@const I = KIND_ICONS[d.kind]}
					<a href="#decl-{d.name}" onclick={(e) => go(e, d.name)}>
						<I size={14} strokeWidth={1.75} aria-hidden="true" /><code>{d.shown}</code>
						{#if d.name === data.main}<span class="main">({S.contentsMain})</span>{/if}
					</a>
				{/each}
			</nav>
		{:else if !decls.length}
			<p class="notice">{S.contentsNone}</p>
		{/if}
	{/snippet}
</SidePage>

<style>
	h1 {
		font-size: 1.7rem;
		margin: 0 0 0.5rem;
		overflow-wrap: anywhere;
	}
	.notice {
		max-width: 46rem;
		color: var(--ink-2);
		margin: 0 0 0.8rem;
	}
	.contents {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3rem 1rem;
		margin: 0 0 1rem;
		font-size: 0.9rem;
	}
	.contents .label {
		color: var(--ink-3);
	}
	.contents a {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--ink);
	}
	.contents .main {
		color: var(--ink-2);
	}
	.contents code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere;
	}
</style>
