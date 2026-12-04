<!--
	A lemma applied to a lemma, opened under its row and read from the inside
	out (design/chain.md, "a third source"). One line per fact, innermost
	first; between two lines the lemma applied, with its other arguments as
	Lean prints them. Where Lean accepted a fact in a form that prints
	differently, that form is the next line, the fixed words "accepted by Lean
	as" between them. Several inner proofs are each their own short chain,
	indented, above the line that uses them. No marks and no alignment: the
	lines are different statements, not one expression rewritten.
-->
<script lang="ts">
	import { WORDS, type Chain, type ChainReason } from '#lib/derive/index.js';
	import FactHandle from './FactHandle.svelte';
	import Formula from './Formula.svelte';
	import NameCard from './NameCard.svelte';
	import NestedChain from './NestedChain.svelte';
	import { getReader } from './context';

	interface Props {
		chain: Chain;
		/** The outermost chain: it carries the head. */
		top?: boolean;
	}

	let { chain, top = true }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
</script>

{#snippet name(r: ChainReason)}
	{#if r.lemma}
		<NameCard full={r.lemma.full} equations={r.lemma.equations}>
			<code class="rule" data-box="chip">{r.text}</code>
		</NameCard>
	{:else if r.fact}
		{@const fact = r.fact}
		<FactHandle thread={reader.threads.byFVar.get(fact.fvarId) ?? null}>
			<code class="rule fact" data-box="chip">{r.text}</code>
		</FactHandle>
	{:else}
		<code class={['rule', r.code && 'plain']} data-box="chip">{r.text}</code>
	{/if}
	{#each r.args ?? [] as a, i (i)}<code class="arg">{a}</code>{/each}
{/snippet}

{#snippet reason(r: ChainReason)}
	<div class="reason">
		<span class="arrow" aria-hidden="true">↓</span>
		{#if r.accepted}<span class="word">{r.text}</span>
		{:else}<span class="why">{@render name(r)}</span>{/if}
	</div>
{/snippet}

<div class={['nested', top && 'top']} data-chain>
	{#if top}<div class="head"><span class="word">{WORDS.insideOut}</span></div>{/if}
	{#if chain.binders}
		<div class="binders">
			{#if chain.binders.objects.length}
				<span class="word">{WORDS.takeAny}</span>
				<Formula f={{ text: chain.binders.objects.join(' ') }} />
			{/if}
			{#each chain.binders.props as p, i (i)}
				<span class="word">{WORDS.suppose}</span>
				<Formula f={{ text: `${p.name} : ${p.prop}` }} />
			{/each}
		</div>
	{/if}
	{#each chain.lines as l, i (i)}
		{#each l.sub ?? [] as sc, j (j)}
			<div class="sub"><NestedChain chain={sc} top={false} /></div>
		{/each}
		{#if l.via}{@render reason(l.via)}{/if}
		<div class="line">
			{#if l.from}<span class="from">{@render name(l.from)}</span>{/if}
			<span class="fact"><Formula f={l.f} /></span>
		</div>
		{#if chain.reasons[i]}{@render reason(chain.reasons[i])}{/if}
	{/each}
</div>

<style>
	.nested {
		min-width: 0;
	}
	.nested.top {
		margin: 0.35rem 0 0.2rem;
		padding: 0.35rem 0 0.4rem 0.75rem;
		border-left: 2px solid var(--hairline-strong);
	}
	.head {
		margin-bottom: 0.2rem;
	}
	.word {
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
		font-size: 0.9rem;
	}
	.binders,
	.line {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		column-gap: 0.4rem;
		min-width: 0;
	}
	.line {
		font-size: 0.95rem;
		line-height: 1.5rem;
	}
	.fact {
		color: var(--ink);
		min-width: 0;
	}
	.from {
		display: inline-flex;
		align-items: baseline;
		gap: 0.3rem;
	}
	.sub {
		margin: 0.1rem 0 0.25rem;
		padding-left: 0.75rem;
		border-left: 1px solid var(--hairline);
	}
	.reason {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
		padding: 0.05rem 0 0.1rem 0.25rem;
		min-width: 0;
	}
	.why {
		display: inline-flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.3rem;
		min-width: 0;
	}
	.arrow {
		color: var(--ink-3);
		font-size: 0.8rem;
	}
	/* an argument after a rule: mono, no box */
	.arg {
		font-family: var(--mono);
		font-size: 12px;
	}
	/* geometry: a chip (app.css, data-box) */
	.rule {
		background: var(--teal-bg);
		color: var(--teal);
	}
	.rule.fact {
		background: var(--teal-bg);
		color: var(--teal);
		border-color: currentColor;
	}
	.rule.plain {
		background: var(--surface);
		color: var(--ink);
	}
	.arg {
		color: var(--ink-2);
	}
</style>
