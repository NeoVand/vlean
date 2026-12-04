<!--
	The authors' own words — a docstring, a module doc, a comment — shown as
	theirs: upright, in secondary ink, behind a thin rule, with a small label
	saying where they come from. Read as Markdown (headings, paragraphs, lists,
	emphasis, code); anything else stays the literal text the author wrote. A
	code span that is exactly a known constant's name opens its name card.
-->
<script lang="ts">
	import { parseMarkdown, resolveName, type Inline } from '#lib/derive/markdown.js';
	import NameCard from './NameCard.svelte';
	import Name from './Name.svelte';
	import { getNames } from './context';
	import { breakable } from './format';
	import { WORDS } from '#lib/derive/index.js';

	interface Props {
		text: string;
		/** Where the words come from, e.g. "from the source". */
		label?: string;
		/** Inside a card: no label, no name cards, tighter type. */
		compact?: boolean;
		/** A heading over a run of rows. */
		heading?: boolean;
		/** Namespaces to resolve names in, when they differ from the page's. */
		namespaces?: string[];
		/** Only the headings (the file's page in outline). */
		headingsOnly?: boolean;
		/**
		 * A comment in a proof: the author's line breaks and indentation kept (it
		 * may hold Lean); folded after four lines, with a way to see all of it.
		 */
		comment?: boolean;
	}

	let {
		text,
		label,
		compact = false,
		heading = false,
		namespaces,
		headingsOnly = false,
		comment = false
	}: Props = $props();

	/** Folded after four lines: whether there is more, and whether all of it is shown. */
	let long = $state(false);
	let all = $state(false);
	function measure(node: HTMLElement) {
		void text;
		const lh = parseFloat(getComputedStyle(node).lineHeight);
		long = node.scrollHeight > 4 * lh + 2;
	}

	const names = getNames();
	const blocks = $derived(
		headingsOnly ? parseMarkdown(text).filter((b) => b.t === 'h') : parseMarkdown(text)
	);

	/**
	 * Punctuation stays with what it follows (defect 57): a comma or full stop
	 * right after a code chip is drawn inside the chip's unbreakable group.
	 */
	type Glued = Inline | { t: 'code'; s: string; tail: string };
	function glued(xs: Inline[]): Glued[] {
		const out: Glued[] = [];
		for (const x of xs) {
			const prev = out[out.length - 1];
			const m = x.t === 'text' && prev?.t === 'code' ? /^[,.;:!?)\]]+/u.exec(x.s) : null;
			if (m && prev.t === 'code' && x.t === 'text') {
				out[out.length - 1] = { ...prev, tail: m[0] };
				if (x.s.length > m[0].length) out.push({ t: 'text', s: x.s.slice(m[0].length) });
			} else out.push(x);
		}
		return out;
	}
	const tailOf = (x: Glued) => ('tail' in x ? x.tail : '');

	function constant(code: string): string | null {
		if (compact || !names) return null;
		const known = names.current;
		return resolveName(code, (n) => n in known, namespaces ?? names.namespaces);
	}
</script>

{#snippet inl(
	xs: Inline[]
)}{#each glued(xs) as x, i (i)}{#if x.t === 'text'}{x.s}{:else if x.t === 'code'}{@const full = constant(
				x.s
			)}<span class={{ glue: !!tailOf(x) }}
				>{#if full}<NameCard {full}>
						<code class="name" data-box="chip"><Name name={x.s} /></code>
					</NameCard>{:else}<code data-box="chip">
						{#each x.s.split(/(\s+)/u) as w, j (j)}{#if j % 2}{w}{:else if w}<span class="nm">
									{#each breakable(w) as p, k (k)}{#if k}<wbr />{/if}{p}{/each}
								</span>{/if}{/each}
					</code>{/if}{tailOf(x)}</span
			>{:else if x.t === 'em'}<em>
				{@render inl(x.kids)}
			</em>{:else if x.t === 'cite'}<span class="cite" title={x.key}>
				{@render inl(x.kids)}
			</span>{:else if x.t === 'link'}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an author's external link, http(s) only -->
			<a href={x.href} target="_blank" rel="noopener noreferrer">
				{@render inl(x.kids)}
			</a>{:else}<strong>
				{@render inl(x.kids)}
			</strong>{/if}{/each}{/snippet}

<div class={['words', compact && 'compact', heading && 'heading', comment && 'comment']}>
	{#if label && !compact}<div class="label">{label}</div>{/if}
	{#if comment}
		<div class={['body', long && !all && 'folded']} {@attach measure}>
			{@render content()}
		</div>
		{#if long}
			<button class="whole" aria-expanded={all} onclick={() => (all = !all)}>
				{all ? WORDS.shortComment : WORDS.wholeComment}
			</button>
		{/if}
	{:else}
		{@render content()}
	{/if}
</div>

{#snippet content()}
	{#each blocks as b, i (i)}
		{#if b.t === 'h'}
			<div class="h h{Math.min(b.level, 3)}" role="heading" aria-level={Math.min(b.level + 2, 6)}>
				{@render inl(b.kids)}
			</div>
		{:else if b.t === 'p'}
			<p>{@render inl(b.kids)}</p>
		{:else if b.t === 'ul'}
			<ul>
				{#each b.items as it, j (j)}<li>{@render inl(it)}</li>{/each}
			</ul>
		{:else if b.t === 'ol'}
			<ol start={b.start}>
				{#each b.items as it, j (j)}<li>{@render inl(it)}</li>{/each}
			</ol>
		{:else if b.t === 'pre'}
			<pre data-box="formula"><code>{b.s}</code></pre>
		{:else}
			<hr />
		{/if}
	{/each}
{/snippet}

<style>
	.glue {
		white-space: nowrap;
	}
	.words {
		display: flow-root;
		padding: 0.05rem 0 0.1rem 0.8rem;
		border-left: 1.5px solid var(--hairline-strong);
		font-family: var(--serif);
		font-style: normal;
		font-size: 0.98rem;
		line-height: 1.5;
		color: var(--ink-2);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.compact {
		padding-left: 0.6rem;
		font-size: 0.92rem;
		line-height: 1.42;
	}
	/* a comment keeps its author's lines; past four, folded, its last line fading */
	.comment p {
		white-space: pre-wrap;
	}
	.body.folded {
		max-height: 6em;
		overflow: hidden;
		mask-image: linear-gradient(to bottom, #000 calc(100% - 1.5em), transparent);
	}
	/* a text button (polish.md, not a box) */
	.whole {
		margin-top: 0.15rem;
		padding: 0;
		border: 0;
		background: none;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-2);
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.whole:hover {
		color: var(--ink);
		text-decoration-style: solid;
	}
	.label {
		margin-bottom: 0.15rem;
		font-family: var(--sans);
		font-size: 0.7rem;
		letter-spacing: 0.04em;
		color: var(--ink-3);
	}
	p,
	ul,
	ol,
	pre,
	.h {
		margin: 0 0 0.45em;
	}
	:is(p, ul, ol, pre, .h):last-child {
		margin-bottom: 0;
	}
	ul,
	ol {
		padding-left: 1.3em;
	}
	.h {
		font-weight: 600;
		color: var(--ink);
	}
	.h1 {
		font-size: 1.25em;
	}
	.h2 {
		font-size: 1.08em;
	}
	.heading {
		color: var(--ink);
	}
	em {
		/* the author's emphasis, kept: the words around it are upright */
		font-style: italic;
	}
	a {
		color: inherit;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
	}
	strong {
		font-weight: 600;
		color: var(--ink);
	}
	/* Lean in the authors' words: a chip in a sentence (app.css, data-box), a formula box as a block */
	code {
		max-width: 100%;
		background: var(--code-bg);
		color: var(--ink);
	}
	/* Lean quoted in prose moves down whole; wider than its line, it breaks after a
	   dot or an underscore only (polish.md, how a formula breaks, 5) */
	/* each name in the span is one piece (it moves down whole, and breaks inside only when wider than its line) */
	code .nm {
		display: inline-block;
		max-width: 100%;
	}
	code.name {
		border-bottom-color: var(--hairline-strong);
	}
	pre {
		--sink: var(--sink-mono);
		overflow-x: auto;
		white-space: pre;
		font-family: var(--mono);
		font-size: 12px;
		background: var(--code-bg);
	}
	pre code {
		display: block;
		background: none;
	}
	hr {
		border: 0;
		border-top: 1px solid var(--hairline);
		margin: 0.5em 0;
		width: 3rem;
	}
</style>
