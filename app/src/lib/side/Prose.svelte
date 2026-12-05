<!--
	Words an author wrote in Markdown (a module doc, a docstring, a comment), as
	prose: headings, paragraphs, lists, emphasis, code, fenced Lean coloured by
	the tokenizer. The Markdown reader (`markdown.ts`) makes a tree of text; no
	HTML from the source ever becomes an element. Links go only to http(s).
-->
<script lang="ts">
	import { parseMarkdown, type Inline } from '#lib/derive/markdown.js';
	import { tokenize } from '#lib/reading/lean-tokens.js';

	let { text, small = false }: { text: string; small?: boolean } = $props();
	const blocks = $derived(parseMarkdown(text));
</script>

{#snippet inl(
	xs: Inline[]
)}{#each xs as x, i (i)}{#if x.t === 'text'}{x.s}{:else if x.t === 'code'}<code>
				{x.s}
			</code>{:else if x.t === 'em'}<em>
				{@render inl(x.kids)}
			</em>{:else if x.t === 'strong'}<strong>
				{@render inl(x.kids)}
			</strong>{:else if x.t === 'link' && /^https?:\/\//u.test(x.href)}<a
				href={x.href}
				rel="noopener noreferrer external"
				target="_blank"
			>
				{@render inl(x.kids)}
			</a>{:else}{@render inl(x.kids)}{/if}{/each}{/snippet}

<div class="prose" class:small>
	{#each blocks as b, i (i)}
		{#if b.t === 'h'}
			<p class="h h{Math.min(b.level, 3)}" role="heading" aria-level={Math.min(b.level + 1, 6)}>
				{@render inl(b.kids)}
			</p>
		{:else if b.t === 'p'}
			<p>{@render inl(b.kids)}</p>
		{:else if b.t === 'ul'}
			<ul>
				{#each b.items as it, k (k)}<li>{@render inl(it)}</li>{/each}
			</ul>
		{:else if b.t === 'ol'}
			<ol start={b.start}>
				{#each b.items as it, k (k)}<li>{@render inl(it)}</li>{/each}
			</ol>
		{:else if b.t === 'pre'}
			<pre class="lean">{#each tokenize(b.s) as t, k (k)}<span class="t-{t.kind}">{t.text}</span
					>{/each}</pre>
		{:else}
			<hr />
		{/if}
	{/each}
</div>

<style>
	.prose {
		line-height: 1.6;
	}
	.prose > :first-child {
		margin-top: 0;
	}
	.prose > :last-child {
		margin-bottom: 0;
	}
	.small {
		font-size: 0.93em;
	}
	p,
	ul,
	ol {
		margin: 0 0 0.7em;
		/* an author's words may hold a long Lean term outside backticks: it breaks rather than leave the column */
		overflow-wrap: break-word;
	}
	ul,
	ol {
		padding-left: 1.4em;
	}
	.h {
		font-weight: 650;
		margin: 1.1em 0 0.4em;
		line-height: 1.3;
	}
	.h1 {
		font-size: 1.45em;
	}
	.h2 {
		font-size: 1.2em;
	}
	.h3 {
		font-size: 1.05em;
	}
	code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere;
		/* a code face's space is as wide as a letter: in running text, `a = 2 * k` keeps the gaps of prose (as in the reading) */
		word-spacing: -0.3em;
	}
	pre {
		font-family: var(--mono);
		font-size: 0.88em;
		background: var(--code-bg);
		border-radius: var(--r-small, 4px);
		padding: 0.6em 0.8em;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		margin: 0 0 0.8em;
	}
	a {
		color: inherit;
	}
	.t-keyword {
		color: var(--violet-ink, var(--violet));
		font-weight: 600;
	}
	.t-comment,
	.t-doc {
		color: var(--ink-3);
		font-style: italic;
	}
	.t-string,
	.t-number {
		color: var(--coral-ink, var(--coral));
	}
</style>
