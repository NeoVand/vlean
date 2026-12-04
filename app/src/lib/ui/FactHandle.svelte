<!--
	An occurrence of a fact: a handle on its thread. Hover (or focus) lights the
	thread; click (or Enter) selects the fact. Without a thread, just the text.
	A span, not a button, so that the text stays selectable.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Thread } from '#lib/derive/index.js';
	import { getReader } from './context';

	interface Props {
		thread: Thread | null;
		children: Snippet;
	}

	let { thread, children }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const id = $derived(thread?.id ?? null);
	const lit = $derived(id !== null && reader.lit.has(id));
	const on = $derived(id !== null && reader.fact === id);

	function enter() {
		if (id) reader.hoverFact = id;
	}
	function leave() {
		if (reader.hoverFact === id) reader.hoverFact = null;
	}
	function choose(e: Event) {
		e.stopPropagation();
		const sel = window.getSelection();
		if (e.type === 'click' && sel && !sel.isCollapsed) return;
		if (id) reader.selectFact(id);
	}
</script>

{#if thread}
	<span
		class={['handle', lit && 'lit', on && 'on']}
		role="button"
		tabindex="0"
		aria-pressed={on}
		data-fact={thread.id}
		onmouseenter={enter}
		onmouseleave={leave}
		onfocus={enter}
		onblur={leave}
		onclick={choose}
		onkeydown={(e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				choose(e);
			}
		}}
	>
		{@render children()}
	</span>
{:else}
	{@render children()}
{/if}

<style>
	.handle {
		cursor: pointer;
		border-radius: 3px;
		text-decoration: underline dotted transparent;
		text-underline-offset: 4px;
		transition:
			background-color 150ms ease,
			text-decoration-color 150ms ease;
	}
	.handle:hover,
	.handle:focus-visible {
		text-decoration-color: var(--teal);
	}
	.handle:focus-visible {
		outline: 2px solid var(--teal);
		outline-offset: 1px;
	}
	.handle.lit {
		background: var(--gold-bg);
		box-shadow: 0 0 0 2px var(--gold-bg);
	}
	.handle.on {
		text-decoration: underline solid var(--gold-line);
		text-decoration-thickness: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.handle {
			transition: none;
		}
	}
</style>
