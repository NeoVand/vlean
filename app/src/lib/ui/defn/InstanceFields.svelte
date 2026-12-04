<!--
	Giving a type a structure (design/not-a-proof.md): "Gives ℕ the structure
	Size", then each field of the structure as filled in. A law's statement is
	the structure's own (the data does not instantiate it), so it says so.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { WORDS, type InstanceView } from '#lib/derive/index.js';
	import Formula from '../Formula.svelte';
	import Name from '../Name.svelte';
	import { splitName } from '../format.js';

	interface Props {
		inst: InstanceView;
		href?: (full: string) => string | null;
		small?: boolean;
		/** The steps that build it, when it is built by tactics. */
		steps?: Snippet;
	}

	let { inst, href = () => null, small = false, steps }: Props = $props();
	const classHref = $derived(href(inst.class));
</script>

<div class={['inst', small && 'small']}>
	<p class="gives">
		<span class="w">{WORDS.defn.gives}</span>
		{#if inst.target && inst.structure}
			<span class="ft"><Formula f={inst.target} /></span>
			<span class="w">{WORDS.defn.theStructure}</span>
			{#if classHref}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
				<a href={classHref} class="ft"><Formula f={inst.structure} /></a>
			{:else}
				<span class="ft"><Formula f={inst.structure} /></span>
			{/if}
		{:else if inst.for}
			<span class="w">{WORDS.defn.theStructure}</span>
			<span class="ft"><Formula f={inst.for} /></span>
		{:else}
			<span class="w">{WORDS.defn.theStructure}</span>
			<code data-box="chip"><Name name={splitName(inst.class).last} /></code>
		{/if}
	</p>
	{#if inst.given === 'deriving'}
		<p class="note">{WORDS.defn.byDeriving}</p>
	{/if}
	{#if inst.fields.length}
		<section aria-label={WORDS.defn.fieldsFilled}>
			<h3>{WORDS.defn.fieldsFilled}</h3>
			<ul>
				{#each inst.fields as f (f.name)}
					<!-- a line, as a row's: the audit measures a label against the line it heads -->
					<li class="field line">
						{#if f.proof}
							<span class="law" data-box="tag">{WORDS.defn.law}</span>
							<span class="ft">{f.name}</span>
							{#if f.statement}
								<span class="ft"><Formula f={{ text: f.statement }} /></span>
								{#if !small}<span class="note">
										{WORDS.defn.lawAsked} · {WORDS.defn.lawInLean}
									</span>{/if}
							{:else if !small}
								<span class="note">{WORDS.defn.lawInLean}</span>
							{/if}
						{:else}
							<span class="ft"><Formula f={{ text: `${f.name} := ${f.value.text}` }} /></span>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if inst.given === 'term' && !small}
		<p class="note">{WORDS.defn.byTerm}</p>
	{:else if inst.given === 'tactic' && steps}
		<p class="note">{WORDS.defn.byTactic}</p>
		{@render steps()}
	{/if}
</div>

<style>
	.inst {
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
	p {
		margin: 0;
	}
	.gives {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-8);
		font-size: 1.12em;
	}
	.small .gives {
		font-size: 1em;
	}
	.w {
		font-style: italic;
		color: var(--ink-2);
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
	}
	/* a tag (app.css, data-box): its face and size are the kind's */
	.law {
		background: var(--coral-bg);
		border-color: var(--coral);
		color: var(--ink-2);
	}
	.note {
		font-family: var(--sans);
		font-size: 0.82rem;
		line-height: 20px;
		color: var(--ink-3);
	}
	a {
		color: inherit;
		text-decoration: underline dotted;
		text-underline-offset: 3px;
	}
	a:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 3px;
	}
</style>
