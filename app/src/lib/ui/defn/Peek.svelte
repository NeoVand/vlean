<!--
	Something with a card: the card opens on pointing (after a short pause) or
	on keyboard focus, and closes on leaving or Escape, as a name's card does.
	The card is fixed to the window under its anchor, so that a box scrolling
	sideways (a wide table) does not cut it off, and it stays inside the window.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** The anchor's class, for the caller's styles. */
		class?: string;
		children: Snippet;
		card: Snippet;
	}

	let { class: cls = '', children, card }: Props = $props();

	let shown = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const id = $props.id();

	function show() {
		clearTimeout(timer);
		timer = setTimeout(() => (shown = true), 100);
	}
	function hide() {
		clearTimeout(timer);
		timer = setTimeout(() => (shown = false), 150);
	}
	function place(node: HTMLElement) {
		const a = node.parentElement?.getBoundingClientRect();
		if (!a) return;
		const w = node.offsetWidth;
		const left = Math.max(8, Math.min(a.left, window.innerWidth - 8 - w));
		const below = a.bottom + 10;
		const top =
			below + node.offsetHeight > window.innerHeight - 8
				? Math.max(8, a.top - 10 - node.offsetHeight)
				: below;
		node.style.left = `${left}px`;
		node.style.top = `${top}px`;
	}
</script>

<span
	class={['peek', cls]}
	role="button"
	tabindex="0"
	aria-expanded={shown}
	aria-describedby={shown ? id : undefined}
	onmouseenter={show}
	onmouseleave={hide}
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
	{@render children()}{#if shown}<span
			class="peek-card"
			data-box="panel"
			role="tooltip"
			{id}
			{@attach place}
		>
			{@render card()}
		</span>{/if}
</span>

<style>
	.peek {
		position: relative;
		cursor: help;
	}
	.peek:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 2px;
	}
	.peek-card {
		position: fixed;
		top: 0;
		left: 0;
		z-index: 30;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		width: max-content;
		max-width: min(26rem, calc(100vw - 16px));
		background: var(--surface);
		border: var(--line) solid var(--hairline-strong);
		box-shadow: 0 8px 24px color-mix(in srgb, var(--shadow) 12%, transparent);
		font-family: var(--serif);
		font-size: 1rem;
		font-style: normal;
		font-weight: 400;
		line-height: 24px;
		letter-spacing: normal;
		text-transform: none;
		white-space: normal;
		text-align: left;
		color: var(--ink);
		cursor: auto;
	}
</style>
