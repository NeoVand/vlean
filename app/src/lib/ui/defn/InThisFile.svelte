<!--
	Beside a declaration that is not a proof (design/not-a-proof.md): where it
	stands in its file. Up to five lists, read from the file's weave and from
	Lean's names of the instances: what it is built from, the definitions made
	with it, the structures it is given, the facts stated about it, and where
	else it is used. An empty list is not drawn; a long one shows five first.
-->
<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { WORDS, type InFileName, type InThisFile } from '#lib/derive/index.js';
	import Name from '../Name.svelte';
	import More from '../More.svelte';
	import NameCard from '../NameCard.svelte';
	import Shape from '../Shape.svelte';
	import { splitName } from '../format.js';
	import KindSign from './KindSign.svelte';

	interface Props {
		view: InThisFile;
		/** The page of a declaration of this file. */
		href: (full: string) => string | null;
	}

	let { view, href }: Props = $props();

	const CAP = 5;
	const W = WORDS.defn.inFile;
	/** The lists shown whole. */
	const open = new SvelteSet<string>();
	const cut = <T,>(key: string, list: T[]) => (open.has(key) ? list : list.slice(0, CAP));
</script>

{#snippet heading(key: string, words: string, n: number)}
	<h3 id="in-file-{key}">
		{words}{#if n > CAP}<span class="count">{n}</span>{/if}
	</h3>
{/snippet}

{#snippet more(key: string, n: number)}
	{#if n > CAP}
		<More
			hidden={n - CAP}
			open={open.has(key)}
			controls="in-file-list-{key}"
			onclick={() => (open.has(key) ? open.delete(key) : open.add(key))}
		/>
	{/if}
{/snippet}

{#snippet named(full: string, label: string)}
	{@const h = href(full)}
	<NameCard {full} href={h ?? undefined}>
		<code class="chip" data-box="chip"><Name name={label} /></code>
	</NameCard>
{/snippet}

{#snippet names(key: string, words: string, list: InFileName[])}
	{#if list.length}
		<section class="list" aria-labelledby="in-file-{key}">
			{@render heading(key, words, list.length)}
			<ul id="in-file-list-{key}">
				{#each cut(key, list) as x (x.name)}
					<li class="line">
						<KindSign sign={x.sign} />{@render named(x.name, x.gives ?? splitName(x.name).last)}
					</li>
				{/each}
			</ul>
			{@render more(key, list.length)}
		</section>
	{/if}
{/snippet}

<aside class="in-file" aria-labelledby="in-file-heading">
	<h2 id="in-file-heading">{W.heading}</h2>
	{@render names('from', W.builtFrom, view.builtFrom)}
	{@render names('with', W.definedWith, view.definedWith)}
	{#if view.structures.length}
		<section class="list" aria-labelledby="in-file-structures">
			{@render heading(
				'structures',
				view.isClass ? W.givenTo : W.structures,
				view.structures.length
			)}
			<ul id="in-file-list-structures">
				{#each cut('structures', view.structures) as x (x.name)}
					<li class="line">
						<KindSign sign="instance" />{@render named(x.name, x.label.text)}
						{#if x.derived}<span class="note">{W.derived}</span>{/if}
					</li>
				{/each}
			</ul>
			{@render more('structures', view.structures.length)}
		</section>
	{/if}
	{#if view.facts.length}
		<section class="list" aria-labelledby="in-file-facts">
			{@render heading('facts', W.facts, view.facts.length)}
			<ul id="in-file-list-facts" class="facts">
				{#each cut('facts', view.facts) as x (x.name)}
					<li class="fact">
						<span class="line">
							<KindSign sign={x.sign} />{@render named(x.name, x.gives ?? splitName(x.name).last)}
						</span>
						<div class="stmt">
							<Shape statement={x.statement} skeleton={x.skeleton} small bare />
						</div>
					</li>
				{/each}
			</ul>
			{@render more('facts', view.facts.length)}
		</section>
	{/if}
	{@render names('also', W.alsoUsedIn, view.alsoUsedIn)}
	{#if view.unused}
		<p class="unused">{W.unused}</p>
	{/if}
</aside>

<style>
	.in-file {
		display: grid;
		gap: var(--s-16);
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.8rem;
		font-weight: 600;
		line-height: 20px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-2);
	}
	.list {
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	h3 {
		margin: 0;
		display: flex;
		align-items: baseline;
		gap: var(--s-6);
		font-family: var(--sans);
		font-size: 0.85rem;
		font-weight: 600;
		line-height: 20px;
		color: var(--ink);
	}
	.count {
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		color: var(--ink-3);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.facts {
		gap: var(--s-12);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-6);
		min-width: 0;
		line-height: 24px;
		color: var(--ink-2);
	}
	.fact {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.stmt {
		min-width: 0;
		padding-left: calc(14px + var(--s-6));
	}
	.chip {
		border-color: var(--hairline);
		color: var(--ink);
	}
	.note {
		font-family: var(--sans);
		font-size: 0.75rem;
		font-style: italic;
		color: var(--ink-3);
	}

	.unused {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		font-style: italic;
		line-height: 20px;
		color: var(--ink-3);
	}
</style>
