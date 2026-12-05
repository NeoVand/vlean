<script lang="ts">
	import { resolve } from '$app/paths';
	import { SvelteSet } from 'svelte/reactivity';
	import { commentWords, readFile, type ReadBlock } from '#lib/reading/read.js';
	import { S } from '#lib/reading/sentences.js';
	import SidePage from '#lib/side/SidePage.svelte';
	import Reading from '#lib/side/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const chapter = $derived(data.index.chapters[data.at]);
	const prev = $derived(data.index.chapters[data.at - 1]);
	const next = $derived(data.index.chapters[data.at + 1]);
	const unwritten = $derived(next ? null : data.index.planned[0]);

	/** The chapter's text: from `textFrom`, without the closing `end Learn`. */
	const items = $derived(
		readFile(data.data, data.models, { file: data.file })
			.filter((it) => {
				if ('fold' in it) return it.from >= chapter.textFrom;
				const b = it.block;
				if (b.to < chapter.textFrom) return false;
				return !(b.kind === 'command' && /^end\s+Learn\b/u.test(b.text.trim()));
			})
			.map((it) => {
				// the chapter's own title is the page's h1: its heading in the text is not said twice
				if ('fold' in it || it.block.kind !== 'moduleDoc' || !it.block.comment) return it;
				const title = chapter.title.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
				const heading = new RegExp(`^(\\s*(?:/-!)?\\s*)#[ \\t]+${title}[ \\t]*\\n`, 'u');
				const text = it.block.comment.text.replace(heading, '$1');
				return text === it.block.comment.text
					? it
					: { ...it, block: { ...it.block, comment: { ...it.block.comment, text } } };
			})
	);

	/**
	 * The declarations after a module doc that holds the heading `## To read alone`
	 * (as its first line, or after the end of the section before), up to the next module doc.
	 */
	const alone = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Set<string>();
		let on = false;
		for (const it of items) {
			if ('fold' in it) continue;
			const b = it.block;
			if (b.kind === 'moduleDoc')
				on = /^##\s+To read alone\b/mu.test(commentWords(b.comment?.text ?? ''));
			else if (on && b.decl) out.add(b.decl);
		}
		return out;
	});
	const open = new SvelteSet<string>();
</script>

<svelte:head><title>{chapter.title} · {S.learnTitle}</title></svelte:head>

{#snippet reading(r: ReadBlock)}
	{@const d = r.block.decl}
	{#if d && alone.has(d)}
		{#if r.block.kind === 'statement'}
			<button
				type="button"
				class="alone"
				data-alone={d}
				aria-expanded={open.has(d)}
				onclick={() => (open.has(d) ? open.delete(d) : open.add(d))}
			>
				{open.has(d) ? S.hideReading : S.showReading}
			</button>
		{/if}
		{#if open.has(d)}<Reading {r} docs={false} />{/if}
	{:else}
		<Reading {r} docs={false} />
	{/if}
{/snippet}

<SidePage
	data={data.data}
	{items}
	authors={false}
	{reading}
	learn
	movesShown={(d: string) => !alone.has(d) || open.has(d)}
>
	{#snippet head()}
		<p class="kicker">
			<a href={resolve('/learn')}>{S.learnTitle}</a> · {S.chapterNumber(chapter.number)}
		</p>
		<h1>{chapter.title}</h1>
	{/snippet}
	{#snippet foot()}
		<footer>
			<p>
				{S.footChecked(data.index.leanVersion)}
				<a href={resolve('/side/[file]', { file: data.file })}>{S.footWhole}</a>.
			</p>
			{#if prev}
				<p>
					{S.previous}
					<a href={resolve('/learn/[chapter]', { chapter: prev.slug })}>{prev.title}</a>
				</p>
			{/if}
			{#if next}
				<p>
					{S.next} <a href={resolve('/learn/[chapter]', { chapter: next.slug })}>{next.title}</a>
				</p>
			{:else if unwritten}
				<p>{S.nextUnwritten(unwritten.number, unwritten.title)}</p>
			{:else}
				<p>{S.afterLast} <a href="{resolve('/')}#proofs">{S.afterLastLink}</a>.</p>
			{/if}
			<p><a href={resolve('/learn')}>{S.contentsLink}</a></p>
		</footer>
	{/snippet}
</SidePage>

<style>
	.kicker {
		color: var(--ink-2);
		font-size: 0.9rem;
		margin: 0 0 0.5rem;
	}
	h1 {
		font-size: 1.7rem;
		margin: 0 0 0.5rem;
		overflow-wrap: anywhere;
	}
	.alone {
		font: inherit;
		font-size: 0.9rem;
		color: var(--ink);
		background: var(--paper-2);
		border: var(--line, 1px) solid var(--hairline-strong);
		border-radius: var(--r-small, 4px);
		padding: 0.25rem 0.7rem;
		cursor: pointer;
		margin-bottom: 0.5rem;
	}
	footer {
		max-width: 46rem;
		margin-top: 2.5rem;
		padding-top: 1rem;
		border-top: var(--line, 1px) solid var(--hairline);
		color: var(--ink-2);
	}
	footer p {
		margin: 0 0 0.5rem;
	}
</style>
