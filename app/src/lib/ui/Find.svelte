<!--
	Find, over the current declaration: facts, steps, library names. Each
	result says which it is, its line, and for a fact how often it is used.
	Enter goes there.
-->
<script lang="ts">
	import { WORDS, findIndex, search, type FindEntry } from '#lib/derive/index.js';
	import Formula from './Formula.svelte';
	import Name from './Name.svelte';
	import { getReader } from './context';

	interface Props {
		onGo: (e: FindEntry) => void;
		onClose: () => void;
	}

	let { onGo, onClose }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const index = $derived(findIndex(reader.model, reader.threads));
	let query = $state('');
	let at = $state(0);
	const results = $derived(search(index, query));
	let list: HTMLElement | undefined;
	/** Keep a handle on the result list, to scroll the highlighted result into view. */
	function holdList(node: HTMLElement) {
		list = node;
		return () => (list = undefined);
	}

	function focusInput(node: HTMLInputElement) {
		node.focus();
	}

	function go(e: FindEntry | undefined) {
		if (!e) return;
		onGo(e);
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			at = Math.min(results.length - 1, at + 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			at = Math.max(0, at - 1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			go(results[at]);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			onClose();
		} else return;
		list?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' });
	}
</script>

<div class="backdrop" role="presentation" onclick={onClose}></div>
<!-- a panel (app.css, data-box); each result a row fill -->
<div class="find" data-box="panel" role="dialog" aria-modal="true" aria-label="Find">
	<label class="field">
		<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
			<circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.5" /><path
				d="M10.5 10.5 14 14"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
			/>
		</svg>
		<input
			type="text"
			placeholder={WORDS.find}
			aria-label={WORDS.find}
			aria-controls="find-results"
			aria-activedescendant={results.length ? `find-${at}` : undefined}
			autocomplete="off"
			spellcheck="false"
			bind:value={query}
			oninput={() => (at = 0)}
			onkeydown={onKey}
			{@attach focusInput}
		/>
	</label>
	{#if query.trim()}
		<ul id="find-results" role="listbox" aria-label="Results" {@attach holdList}>
			{#each results as e, i (`${e.kind}:${e.row}:${e.text}`)}
				<li
					id={`find-${i}`}
					data-i={i}
					role="option"
					aria-selected={i === at}
					class={['result', i === at && 'at']}
					data-box="row"
					onmousemove={() => (at = i)}
					onclick={() => go(e)}
					onkeydown={() => {}}
				>
					<span class={['kind', e.kind]}>{WORDS.findKinds[e.kind]}</span>
					<span class="text">
						{#if e.kind === 'fact'}<Formula f={{ text: e.text }} clip />
						{:else if e.kind === 'name'}<code><Name name={e.text} /></code>
						{:else}<code class="step">{e.text}</code>{/if}
					</span>
					<span class="where">
						{#if e.line !== null}{WORDS.line} {e.line}{:else}{WORDS.inStatement}{/if}
						{#if e.kind === 'fact'}<span class="dot">·</span>{WORDS.usedTimes(e.count)}{/if}
						{#if e.kind === 'name'}<span class="dot">·</span>{WORDS.stepsUsing(e.count)}{/if}
					</span>
				</li>
			{:else}
				<li class="none">{WORDS.noMatch}</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 40;
		background: color-mix(in srgb, var(--shadow) 12%, transparent);
	}
	.find {
		position: fixed;
		z-index: 41;
		top: 4.5rem;
		left: 50%;
		transform: translateX(-50%);
		width: min(40rem, calc(100vw - 1.5rem));
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		box-shadow: 0 16px 40px color-mix(in srgb, var(--shadow) 18%, transparent);
		overflow: hidden;
	}
	.field {
		display: flex;
		align-items: center;
		gap: var(--s-8);
		padding: 0 var(--s-8) var(--s-12);
		color: var(--ink-3);
		border-bottom: 1px solid var(--hairline);
	}
	input {
		flex: 1;
		min-width: 0;
		border: 0;
		outline: 0;
		background: none;
		font-family: var(--serif);
		font-size: 1.1rem;
		color: var(--ink);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: var(--s-8) 0 0;
		max-height: min(60vh, 28rem);
		overflow-y: auto;
	}
	.result {
		display: grid;
		grid-template-columns: 3.4rem minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 0.75rem;
		cursor: pointer;
	}
	.result.at {
		background: var(--gold-bg);
	}
	.kind {
		justify-self: start;
		font-family: var(--sans);
		font-size: 0.68rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		padding: 0.05rem 0.4rem;
		border-radius: 4px;
	}
	.kind.fact {
		background: var(--teal-bg);
		color: var(--teal);
	}
	.kind.step {
		background: var(--coral-bg);
		color: var(--coral-ink);
	}
	.kind.name {
		background: var(--violet-bg);
		color: var(--violet-ink);
	}
	.text {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 1rem;
	}
	code {
		font-family: var(--mono);
		font-size: 0.82rem;
	}
	.where {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.dot {
		margin: 0 0.3rem;
		color: var(--hairline-strong);
	}
	.none {
		padding: 0.6rem 0.9rem;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-3);
	}
	@media (max-width: 600px) {
		.find {
			top: 3.5rem;
		}
		.result {
			grid-template-columns: 3.2rem minmax(0, 1fr);
		}
		.where {
			grid-column: 2;
		}
	}
</style>
