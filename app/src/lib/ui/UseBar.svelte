<!--
	One line that says where something is used: a head (what it is), then
	groups of words and places, each place a link or a button. The file's page
	uses it for a result or a member of the cast; a proof's page for the uses of
	a result followed from the file. The fact bar inside a proof reads the same.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { WORDS } from '#lib/derive/index.js';
	import type { UseGroup } from './uses';

	interface Props {
		label: string;
		head: Snippet;
		groups: UseGroup[];
		onClose: () => void;
	}

	let { label, head, groups, onClose }: Props = $props();
</script>

<div class="use-bar" role="group" aria-label={label}>
	<span class="what">{@render head()}</span>
	<span class="where">
		{#each groups as g, gi (gi)}
			{#if gi > 0}<span class="dot">·</span>{/if}
			<span class="word">{g.word}</span>
			{#each g.places ?? [] as p, i (i)}
				{#if p.href}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built with resolve() by the caller -->
					<a class={['ln', p.kind]} href={p.href} title={p.title}>{p.label}</a>
				{:else}
					<button class={['ln', p.kind]} title={p.title} onclick={p.onclick}>{p.label}</button>
				{/if}{#if i < (g.places?.length ?? 0) - 1}<span class="comma">,</span>{/if}
			{/each}
		{/each}
	</span>
	<button
		class="close"
		data-box="control"
		data-size="small"
		data-icon
		title={WORDS.letGo}
		onclick={onClose}
	>
		<span aria-hidden="true">×</span><span class="sr">{WORDS.letGo}</span>
	</button>
</div>

<style>
	.use-bar {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		min-width: 0;
		padding: 0.3rem 0 0.45rem;
		font-size: 0.95rem;
	}
	.what {
		flex: 0 1 auto;
		min-width: 4rem;
		max-width: 45%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--serif);
	}
	.where {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.3rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.word {
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.95rem;
	}
	.dot {
		color: var(--hairline-strong);
	}
	.comma {
		margin-left: -0.3rem;
	}
	.ln {
		border: 0;
		background: none;
		padding: 0 0.1rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		color: var(--teal);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.ln.silent {
		color: var(--ink-3);
	}
	.ln.name-only {
		color: var(--ink-3);
		text-decoration-style: dotted;
		text-decoration-color: currentColor;
	}
	.ln:hover {
		text-decoration-color: currentColor;
	}
	/* an icon control (app.css, data-box, data-icon) */
	.close {
		flex: none;
		align-self: center;
		margin-left: auto;
		border: var(--line) solid var(--hairline);
		background: none;
		color: var(--ink-2);
		font-size: 1.1rem;
		line-height: 1;
		cursor: pointer;
	}
	.close:hover {
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
