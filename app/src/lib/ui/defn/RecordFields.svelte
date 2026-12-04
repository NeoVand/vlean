<!--
	A record (design/not-a-proof.md): its data first, then its laws, each field
	"name : type" in Lean's order; a default after "by default"; fields it gets
	from a record it extends paler, with where they come from.
-->
<script lang="ts">
	import { WORDS, type Field, type RecordView } from '#lib/derive/index.js';
	import Formula from '../Formula.svelte';
	import Name from '../Name.svelte';
	import { splitName } from '../format.js';

	interface Props {
		record: RecordView;
		/** The page of a declaration of this file, when it is one. */
		href?: (full: string) => string | null;
		small?: boolean;
	}

	let { record, href = () => null, small = false }: Props = $props();
</script>

{#snippet field(f: Field)}
	<li class={['field', 'line', f.from && 'inherited']}>
		<span class="ft"><Formula f={{ text: `${f.name} : ${f.type.text}` }} /></span>
		{#if f.default}
			<span class="w">{WORDS.defn.byDefault}</span>
			<span class="ft"><Formula f={f.default} /></span>
		{/if}
		{#if f.from && !small}
			<span class="from">{WORDS.defn.from} <Name name={splitName(f.from).last} /></span>
		{/if}
	</li>
{/snippet}

<div class={['record', small && 'small']}>
	{#if record.parents.length && !small}
		<p class="parents">
			<span class="w">{WORDS.defn.extends}</span>
			{#each record.parents as p, i (p)}{#if i}<span class="sep">,</span>{/if}{@const h = href(p)}
				{#if h}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
					<a href={h}><code data-box="chip"><Name name={splitName(p).last} /></code></a>
				{:else}
					<code data-box="chip"><Name name={splitName(p).last} /></code>
				{/if}
			{/each}
		</p>
	{/if}
	{#if record.data.length}
		<section aria-label={WORDS.defn.data}>
			<h3>{WORDS.defn.data}</h3>
			<ul>
				{#each record.data as f (f.name)}{@render field(f)}{/each}
			</ul>
		</section>
	{/if}
	{#if record.laws.length}
		<section aria-label={WORDS.defn.laws}>
			<h3>{WORDS.defn.laws}</h3>
			<ul>
				{#each record.laws as f (f.name)}{@render field(f)}{/each}
			</ul>
		</section>
	{/if}
	{#if record.written && !small}
		<!-- how one is written, where a type's forms say theirs -->
		<p class="written line">
			<span class="w">{WORDS.defn.writtenAs}</span>
			<span class="ft"><Formula f={record.written} /></span>
		</p>
	{/if}
</div>

<style>
	.record {
		display: grid;
		gap: var(--s-12);
		font-family: var(--serif);
		font-size: 1.05rem;
		line-height: 28px;
	}
	.small {
		gap: var(--s-6);
		font-size: 0.95rem;
		line-height: 24px;
	}
	.parents {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-6);
	}
	h3 {
		margin: 0 0 var(--s-4);
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		line-height: 16px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.small h3 {
		margin: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-4);
	}
	.field {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-8);
		color: var(--ink);
	}
	.written {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-8);
		font-size: 0.9em;
		color: var(--ink-2);
	}
	.inherited {
		color: var(--ink-3);
	}
	.w {
		font-style: italic;
		color: var(--ink-2);
	}
	.inherited .w {
		color: var(--ink-3);
	}
	.from {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.sep {
		margin-left: calc(-1 * var(--s-6));
		color: var(--ink-3);
	}
	a {
		text-decoration: none;
	}
	a:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 3px;
	}
</style>
