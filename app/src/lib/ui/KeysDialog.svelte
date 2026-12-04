<!--
	The keys, listed. Opened with `?`.
-->
<script lang="ts">
	import { WORDS, type Move } from '#lib/derive/index.js';
	import MarksList from './MarksList.svelte';

	interface Props {
		onClose: () => void;
		/** Per move, the tactics of this proof read as that move. */
		tactics?: Map<Move, { name: string; count: number }[]>;
	}

	let { onClose, tactics }: Props = $props();

	const KEYS: [string[], string][] = [
		[['↓', 'j'], 'next row'],
		[['↑', 'k'], 'previous row'],
		[['→'], 'unfold, or go into the block'],
		[['←'], 'fold, or go to the block around'],
		[['Enter'], 'fold or unfold the selected block'],
		[['l'], 'show or hide the Lean source'],
		[['t'], 'show or hide the threads'],
		[['m'], 'typeset formulas, or show them as Lean prints them'],
		[['s'], 'show or hide the stage, a picture of the objects at the selected step'],
		[['←', '→'], 'in a focused formula: move among its pieces'],
		[['/', 'Ctrl K'], 'find a fact, a step, a name'],
		[['?'], 'show or hide these keys'],
		[['Esc'], 'close, let go of the fact, or clear the selection']
	];

	function focusFirst(node: HTMLElement) {
		node.focus();
	}
</script>

<div
	class="keys"
	data-box="panel"
	role="dialog"
	aria-modal="false"
	aria-labelledby="keys-title"
	tabindex="-1"
	{@attach focusFirst}
>
	<header>
		<h2 id="keys-title">Keys</h2>
		<button
			class="close"
			data-box="control"
			data-size="small"
			data-icon
			onclick={onClose}
			aria-label="Close the list of keys"
		>
			<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
				<path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" />
			</svg>
		</button>
	</header>
	<dl>
		{#each KEYS as [keys, what] (what)}
			<dt>
				{#each keys as k, i (k)}{#if i}<span class="or">or</span>{/if}<kbd data-box="chip">
						{k}
					</kbd>{/each}
			</dt>
			<dd>{what}</dd>
		{/each}
	</dl>
	<p class="def">{WORDS.stepDef}</p>
	<h2 id="marks-title" class="marks-title">{WORDS.marks}</h2>
	<MarksList compact labelledby="marks-title" {tactics} />
</div>

<style>
	.keys {
		position: fixed;
		right: 1.25rem;
		top: 3.5rem;
		z-index: 40;
		width: min(22rem, calc(100vw - 2rem));
		max-height: calc(100vh - 4.5rem);
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--surface);
		border: var(--line) solid var(--hairline-strong);
		box-shadow: 0 10px 30px color-mix(in srgb, var(--shadow) 12%, transparent);
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink);
	}
	.keys:focus-visible {
		outline-offset: 0;
	}
	header {
		display: flex;
		align-items: center;
		margin-bottom: 0.6rem;
	}
	h2 {
		margin: 0;
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.marks-title {
		margin: 1.1rem 0 0.7rem;
		padding-top: 0.9rem;
		border-top: 1px solid var(--hairline);
	}
	/* an icon control (app.css, data-box, data-icon) */
	.close {
		margin-left: auto;
		border: var(--line) solid var(--hairline);
		background: none;
		color: var(--ink-2);
		cursor: pointer;
	}
	.close:hover {
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.35rem 1rem;
		margin: 0;
	}
	dt {
		display: flex;
		align-items: baseline;
		gap: 0.3rem;
	}
	dd {
		margin: 0;
		color: var(--ink-2);
	}
	/* a chip (app.css, data-box) */
	kbd {
		border-color: var(--hairline-strong);
		background: var(--paper);
	}
	.or {
		font-size: 0.75rem;
		color: var(--ink-3);
		font-style: italic;
	}
	.def {
		margin: 0.9rem 0 0;
		padding-top: 0.7rem;
		border-top: 1px solid var(--hairline);
		color: var(--ink-2);
		line-height: 1.45;
	}
</style>
