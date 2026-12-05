<!--
	Lean as the author wrote it: line numbers (in a file), colours from what each name is
	(colours.ts), long lines wrapped with a hanging indent. A library name is a
	button: pressed, what it says opens in place, under its line.
-->
<script lang="ts">
	import type { Declaration, LeanFile } from '#lib/derive/index.js';
	import type { Painter } from '#lib/reading/colours.js';
	import { S, factSay, libraryOf } from '#lib/reading/sentences.js';
	import { SvelteSet } from 'svelte/reactivity';
	import Say from './Say.svelte';

	interface Props {
		text: string;
		from: number;
		painter: Painter;
		data: LeanFile;
		decl?: Declaration;
		/** The line numbers in the margin; off where the code is an example, not a file. */
		numbers?: boolean;
	}
	let { text, from, painter, data, decl, numbers = true }: Props = $props();

	const lines = $derived(painter.paint(text.replace(/\n$/u, ''), from, decl));
	/** A line with nothing on it adds no second gap: blocks are spaced by the page. */
	const blank = (ps: { text: string }[]) => ps.every((p) => !p.text.trim());
	const open = new SvelteSet<string>();
	const key = (line: number, full: string) => `${line}:${full}`;
	function toggle(k: string) {
		if (open.has(k)) open.delete(k);
		else open.add(k);
	}
	/** Leading spaces of a line, for its hanging indent. */
	const lead = (ps: { text: string }[]) => {
		const first = ps[0]?.text ?? '';
		return /^\s*$/u.test(first) ? first.length : 0;
	};
</script>

<div class={['lean', !numbers && 'bare']}>
	{#each lines as ps, i (i)}
		{@const n = from + i}
		{@const indent = lead(ps)}
		<div class="line" id={numbers ? `L${n}` : undefined} hidden={blank(ps)}>
			{#if numbers}<span class="no" aria-hidden="true">{n}</span>{/if}
			<span class="text" style:--lead="{indent}ch">
				{#each indent ? ps.slice(1) : ps as p, k (k)}{#if p.paint === 'library' && p.full}<button
							type="button"
							class="p-library"
							aria-expanded={open.has(key(n, p.full))}
							title={open.has(key(n, p.full)) ? S.statementClose(p.full) : S.statementOpen(p.full)}
							onclick={() => toggle(key(n, p.full!))}
						>
							{p.text}
						</button>{:else}<span class="p-{p.paint}">
							{p.text}
						</span>{/if}{/each}{#if !ps.length}&#8203;{/if}
			</span>
		</div>
		{#each ps as p, k (k)}
			{#if p.paint === 'library' && p.full && open.has(key(n, p.full)) && ps.findIndex((x) => x.full === p.full) === k}
				{@const c = data.constants[p.full]}
				<div class="opened">
					<p class="what"><code>{p.full}</code></p>
					{#if c}
						<p><Say say={factSay(c.type, c.kind)} /></p>
						<p class="from">
							{libraryOf(c.module) ? S.fromLibrary(libraryOf(c.module)!) : S.fromThisFile}
						</p>
					{/if}
				</div>
			{/if}
		{/each}
	{/each}
</div>

<style>
	.lean {
		font-family: var(--mono);
		font-size: 0.86rem;
		line-height: 1.55;
	}
	.line {
		display: grid;
		grid-template-columns: 3.2ch minmax(0, 1fr);
		column-gap: 1.2ch;
		/* a line reached from a guide's note stands below the page's bar */
		scroll-margin-top: 6rem;
	}
	.line:target {
		background: var(--gold-bg);
		border-radius: 2px;
	}
	.bare .line {
		grid-template-columns: minmax(0, 1fr);
	}
	.bare .opened {
		margin-left: 0;
	}
	.line[hidden] {
		display: none;
	}
	.no {
		color: var(--ink-4);
		text-align: right;
		user-select: none;
		font-size: 0.85em;
		padding-top: 0.1em;
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		/* a wrapped line continues four spaces in from where the line starts */
		padding-left: calc(var(--lead) + 4ch);
		text-indent: -4ch;
		min-width: 0;
	}
	button.p-library {
		font: inherit;
		color: var(--teal);
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		text-indent: 0;
	}
	button.p-library[aria-expanded='true'] {
		text-decoration-style: solid;
	}
	.p-keyword {
		color: var(--violet);
		font-weight: 600;
	}
	.p-tactic {
		color: var(--coral);
		font-weight: 600;
	}
	.p-local {
		color: var(--gold-ink, var(--gold));
	}
	.p-own {
		font-weight: 700;
	}
	.p-comment,
	.p-doc {
		color: var(--note-ink);
		font-style: italic;
	}
	.p-string,
	.p-number {
		color: var(--green-ink, var(--green));
	}
	.p-symbol {
		color: var(--ink-2);
	}
	.opened {
		margin: 0.3rem 0 0.5rem 4.4ch;
		/* the same plain card as "Known here": it holds on the page and on a pointed block */
		padding: 0.6rem 0.75rem;
		background: var(--paper);
		border: var(--line) solid var(--hairline-strong);
		border-radius: 0;
		font-family: var(--sans);
		font-size: 0.92rem;
		line-height: 1.5;
	}
	.opened p {
		margin: 0 0 0.25rem;
	}
	.opened .what code {
		font-family: var(--mono);
		font-size: 0.9em;
	}
	.opened .from {
		color: var(--note-ink);
		font-size: 0.9em;
		margin: 0;
	}
</style>
