<script lang="ts">
	import { contentsName, sharedNamespace } from '#lib/reading/kinds.js';
	import { readFile } from '#lib/reading/read.js';
	import { KIND_WORDS, S, statementSay, type ReadKind } from '#lib/reading/sentences.js';
	import { KIND_ICONS } from '#lib/side/kinds.js';
	import SidePage from '#lib/side/SidePage.svelte';
	import FileMap from '#lib/side/FileMap.svelte';
	import { prefs } from '#lib/side/prefs.svelte.js';
	import { declLabel } from '#lib/ui/format.js';
	import { tick } from 'svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const items = $derived(readFile(data.data, data.models, { file: data.file, foldHeader: true }));
	const title = $derived(data.title ?? data.file);
	/** The declarations the page reads, with their kind. */
	const listed = $derived(
		items.flatMap((it) => {
			if ('fold' in it || it.block.kind !== 'statement' || !it.block.decl) return [];
			const d = data.data.declarations.find((x) => x.name === it.block.decl);
			const shown = d ? contentsName(data.data, d) : null;
			return d && shown
				? [{ name: d.name, shown, kind: it.statement?.kind ?? statementSay(d).kind }]
				: [];
		})
	);
	/** Each named as inside the file's own namespace: `Q.ext` for `Sensitivity.Q.ext`. */
	const decls = $derived.by(() => {
		const ns = sharedNamespace(
			data.data,
			listed.filter((d) => d.shown === d.name).map((d) => d.name)
		);
		return listed.map((d) =>
			ns && d.shown === d.name ? { ...d, shown: d.name.slice(ns.length) } : d
		);
	});
	/** The kinds the list holds, in the order they are first met: the key gives their icons words. */
	const kinds = $derived([...new Set(decls.map((d) => d.kind))] as ReadKind[]);
	const main = $derived(decls.find((d) => d.name === data.main));
	/** The steps of each declaration's proof, as the page reads them (the map's bars). */
	const steps = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built anew each time, never changed after
		const out = new Map<string, number>();
		for (const it of items)
			if (
				!('fold' in it) &&
				it.block.kind === 'step' &&
				it.block.decl &&
				// a definition's arms are not steps of a proof
				it.model?.decl.isProof === true
			)
				out.set(it.block.decl, (out.get(it.block.decl) ?? 0) + it.steps.length);
		return out;
	});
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

<!-- the list of the file's names: at the page's head, or in the map's place where a map has no lines -->
{#snippet list()}
	<nav class="contents" aria-label={S.contents}>
		<p class="head">
			<span class="label">{S.contents}</span>
			<span class="key" role="note" aria-label={S.contentsKey}>
				{#each kinds as k (k)}
					{@const I = KIND_ICONS[k]}
					<span>
						<I size={13} strokeWidth={1.75} aria-hidden="true" />{KIND_WORDS[k].toLowerCase()}
					</span>
				{/each}
			</span>
		</p>
		{#if main && !decls.includes(main)}
			{@const I = KIND_ICONS[main.kind]}
			<p class="about">
				{S.contentsAbout}:
				<a href="#decl-{main.name}" onclick={(e) => go(e, main.name)}>
					<I size={14} strokeWidth={1.75} aria-hidden="true" /><code>{main.shown}</code>
				</a>
			</p>
		{/if}
		<ul>
			{#each decls as d (d.name)}
				{@const I = KIND_ICONS[d.kind]}
				<li class:main={d === main}>
					<a href="#decl-{d.name}" onclick={(e) => go(e, d.name)}>
						<I size={14} strokeWidth={1.75} aria-label={KIND_WORDS[d.kind]} /><code>
							{declLabel(d.shown)}
						</code>{#if d === main}<span class="sr">{S.contentsMain}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/snippet}

<SidePage data={data.data} {items}>
	{#snippet head()}
		<h1>{title}</h1>
		{#if prefs.view === 'picture' && decls.length > 1}
			<FileMap data={data.data} {decls} {steps} {go} {list} />
		{:else if decls.length > 1}
			{@render list()}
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
		margin: 0 0 1rem;
		font-size: 0.9rem;
	}
	.contents p {
		margin: 0 0 0.35rem;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.2rem 1rem;
		color: var(--ink-3);
	}
	.key {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.9rem;
		font-size: 0.85em;
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}
	.about {
		color: var(--ink-2);
	}
	.contents ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1rem;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.contents a {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--ink);
	}
	.main a {
		font-weight: 600;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.contents code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere;
	}
</style>
