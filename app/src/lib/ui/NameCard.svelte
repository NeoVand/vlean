<!--
	What is this name: a library name the step used, with a card on hover or
	keyboard focus. The card shows the name and its statement exactly as Lean
	prints it (`constants[name].type`); with the richer data, also its kind,
	docstring and module. No other words.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import AuthorWords from './AuthorWords.svelte';
	import Formula from './Formula.svelte';
	import Name from './Name.svelte';
	import { WORDS, equationIndex } from '#lib/derive/index.js';
	import { getNames } from './context';
	import CasesTable from './defn/CasesTable.svelte';
	import Forms from './defn/Forms.svelte';

	interface Props {
		/** The constant's full name. */
		full: string;
		/** A rewrite with the definition's own equations: the rule it used is lit in its table. */
		equations?: string[];
		/** The name is a link to this page: it takes focus, and the card shows on focus and hover. */
		href?: string;
		children: Snippet;
	}

	let { full, equations, href, children }: Props = $props();

	const names = getNames();
	const info = $derived(names?.current[full]);
	/** Declared in this file: the card leads to its proof. */
	const here = $derived(names?.here?.(full) ?? null);
	let shown = $state(false);
	/** A definition or type of this file: its cases or its forms, small. */
	const view = $derived(shown ? (names?.view?.(full) ?? null) : null);
	const lit = $derived(equations?.length ? equationIndex(full, equations[0]) : null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function show() {
		clearTimeout(timer);
		timer = setTimeout(() => (shown = true), 120);
	}
	function hide() {
		clearTimeout(timer);
		timer = setTimeout(() => (shown = false), 150);
	}
	/**
	 * Keep the card inside the window: shift it left when it would run past the
	 * right edge; open it above the name when it would run past the foot and
	 * there is room above (polish.md, round 3).
	 */
	function fit(node: HTMLElement) {
		const b = node.getBoundingClientRect();
		const over = b.right - (document.documentElement.clientWidth - 8);
		if (over > 0) node.style.translate = `${-Math.min(over, b.left - 8)}px 0`;
		const anchor = node.parentElement!.getBoundingClientRect();
		if (b.bottom > window.innerHeight - 8 && anchor.top - 6 - b.height >= 8) {
			node.style.top = 'auto';
			node.style.bottom = 'calc(100% + 6px)';
		}
	}
	const cardId = $derived(`card-${full.replace(/[^\w]/g, '_')}`);
</script>

{#if info}
	<!-- Hover on the wrapper is a pointer convenience; the anchor inside takes keyboard focus. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<span class="name-card" onmouseenter={show} onmouseleave={hide}>
		{#if href}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller passes hrefs built with resolve() -->
			<a
				class="anchor link"
				{href}
				aria-describedby={shown ? cardId : undefined}
				onfocus={() => {
					clearTimeout(timer);
					shown = true;
				}}
				onblur={hide}
				onkeydown={(e) => {
					if (e.key === 'Escape' && shown) {
						e.stopPropagation();
						shown = false;
					}
				}}
			>
				{@render children()}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{:else}
			<span
				class="anchor"
				tabindex="0"
				role="button"
				aria-expanded={shown}
				aria-describedby={shown ? cardId : undefined}
				onfocus={() => {
					clearTimeout(timer);
					shown = true;
				}}
				onblur={hide}
				onclick={() => (shown = !shown)}
				onkeydown={(e) => {
					if (e.key === 'Escape' && shown) {
						e.stopPropagation();
						shown = false;
					} else if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						shown = !shown;
					}
				}}
			>
				{@render children()}
			</span>
		{/if}
		{#if shown}
			<span class="card" data-box="panel" id={cardId} role="tooltip" {@attach fit}>
				<span class="head">
					{#if info.kind}<span class="kind">{info.kind}</span>{/if}<code
						class="full"
						data-box="chip"
					>
						<Name name={full} />
					</code>
				</span>
				<span class="type"><Formula f={{ text: info.type }} /></span>
				{#if view?.k === 'cases'}
					<span class="view"><CasesTable table={view.table} name={view.name} {lit} small /></span>
				{:else if view?.k === 'forms'}
					<span class="view"><Forms forms={view.forms} name={view.name} small /></span>
				{:else if view?.k === 'sorry'}
					<span class="sorry">
						{#if view.exercise}<span class="ex">{WORDS.exercise}</span>
							{WORDS.leftAsExercise}{:else}{WORDS.unfinished[0]} <code>{WORDS.unfinished[1]}</code>
							{WORDS.unfinished[2]}{/if}
					</span>
				{/if}
				{#if info.doc}<span class="doc"><AuthorWords text={info.doc} compact /></span>{/if}
				{#if here && href}
					<!-- the name is itself the link to its page -->
				{:else if here}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page passes hrefs built with resolve() -->
					<a class="here" href={here.href}>
						{here.kind === 'theorem' || here.kind === 'lemma'
							? WORDS.provedHere(here.line)
							: WORDS.definedHere(here.line)}
					</a>
				{:else if info.module}<span class="module"><Name name={info.module} /></span>{/if}
			</span>
		{/if}
	</span>
{:else if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller passes hrefs built with resolve() -->
	<a class="link" {href}>{@render children()}</a>
{:else}
	{@render children()}
{/if}

<style>
	/* a name of several lines stands on its first line, beside its label (defect 77) */
	.name-card {
		position: relative;
		display: inline-block;
		max-width: 100%;
		baseline-source: first;
	}
	.anchor {
		display: inline-block;
		max-width: 100%;
		baseline-source: first;
		border-radius: 4px;
		cursor: help;
	}
	.link {
		cursor: pointer;
		color: inherit;
		text-decoration: none;
	}
	.anchor:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 1px;
	}
	.card {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 30;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		width: max-content;
		max-width: min(28rem, 80vw);
		background: var(--surface);
		border: var(--line) solid var(--hairline-strong);
		box-shadow: 0 8px 24px color-mix(in srgb, var(--shadow) 12%, transparent);
		font-style: normal;
		text-align: left;
		white-space: normal;
		cursor: auto;
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.here {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--teal);
		text-underline-offset: 3px;
	}
	.kind {
		font-family: var(--mono);
		font-size: 0.75rem;
		color: var(--ink-2);
	}
	.full {
		color: var(--ink);
		background: repeating-linear-gradient(-45deg, var(--paper) 0 4px, var(--hatch-bg) 4px 8px);
	}
	.type {
		font-family: var(--serif);
		font-size: 1rem;
		line-height: 1.45rem;
		color: var(--ink);
	}
	.view {
		display: block;
		max-width: 100%;
		padding-top: 0.35rem;
		border-top: 1px solid var(--hairline);
	}
	.doc {
		display: block;
		max-height: 14rem;
		overflow: auto;
		font-size: 0.92rem;
	}
	.module {
		padding-top: 0.35rem;
		border-top: 1px solid var(--hairline);
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.sorry {
		font-family: var(--sans);
		font-size: 0.85rem;
		font-style: italic;
		color: var(--gold-ink);
	}
	.sorry .ex {
		margin-right: 0.3rem;
		padding: 0 0.4rem;
		border-radius: 3px;
		background: var(--gold-bg);
		font-size: 0.72rem;
		font-style: normal;
		font-weight: 600;
		letter-spacing: 0.04em;
	}
	.sorry code {
		font-family: var(--mono);
		font-style: normal;
	}
</style>
