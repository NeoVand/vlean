<!-- A line of Markdown-like text of ours (`code` in backticks), as inline text. -->
<script lang="ts">
	import { inline, type Inline } from '#lib/derive/markdown.js';

	let { text }: { text: string } = $props();
	const xs = $derived(inline(text));
	/** Code this short is one piece: a note's line keeps it whole (Reading's .note). */
	const SHORT = 16;
</script>

{#snippet inl(
	xs: Inline[]
)}{#each xs as x, i (i)}{#if x.t === 'text'}{x.s}{:else if x.t === 'code'}<code
				class:short={x.s.length <= SHORT}
			>
				{x.s}
			</code>{:else if x.t === 'em'}<em>
				{@render inl(x.kids)}
			</em>{:else if x.t === 'strong'}<strong>{@render inl(x.kids)}</strong>{:else}{@render inl(
				x.kids
			)}{/if}{/each}{/snippet}

{@render inl(xs)}

<style>
	code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere; /* a code face's space is as wide as a letter: in running text, `n ≠ 1` keeps the gaps of prose */
		word-spacing: -0.3em;
	}
</style>
