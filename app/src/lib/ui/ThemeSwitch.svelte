<!--
	The theme: as the system says, light, or dark. One button that moves
	through the three; the choice is remembered (app.html applies it before
	the first paint).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { WORDS } from '#lib/derive/index.js';

	/** On a phone the header's controls are small (the same width as the reader's header). */
	const phone = new MediaQuery('max-width: 600px');

	type Theme = 'system' | 'light' | 'dark';
	const KEY = 'vlean.theme';
	const NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };

	let theme = $state<Theme>('system');

	// read after mounting: the prerendered page says "system", and app.html
	// has already set the real choice on <html>
	onMount(() => {
		const t = document.documentElement.dataset.theme;
		theme = t === 'light' || t === 'dark' ? t : 'system';
	});

	function cycle() {
		theme = NEXT[theme];
		const root = document.documentElement;
		if (theme === 'system') delete root.dataset.theme;
		else root.dataset.theme = theme;
		try {
			if (theme === 'system') localStorage.removeItem(KEY);
			else localStorage.setItem(KEY, theme);
		} catch {
			// not remembered: this page keeps it
		}
	}
</script>

<button
	class="theme"
	data-box="control"
	data-size={phone.current ? 'small' : undefined}
	data-icon={phone.current ? '' : undefined}
	onclick={cycle}
	title={`${WORDS.theme.label}: ${WORDS.theme[theme]} (${WORDS.theme.next(WORDS.theme[NEXT[theme]])})`}
	aria-label={`${WORDS.theme.label}: ${WORDS.theme[theme]}`}
>
	<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
		{#if theme === 'light'}
			<circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.4" />
			<path
				d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"
				stroke="currentColor"
				stroke-width="1.3"
				stroke-linecap="round"
			/>
		{:else if theme === 'dark'}
			<path d="M11.8 10.6A5.2 5.2 0 0 1 5.4 4.2a5.2 5.2 0 1 0 6.4 6.4Z" fill="currentColor" />
		{:else}
			<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.3" />
			<path d="M8 2.4a5.6 5.6 0 0 1 0 11.2Z" fill="currentColor" />
		{/if}
	</svg>
	<span class="word">{WORDS.theme[theme]}</span>
</button>

<style>
	/* a regular control (app.css, data-box); on a phone a small icon control, the word left out */
	.theme {
		border: var(--line) solid var(--hairline);
		background: none;
		color: var(--ink-2);
		font-size: 0.8rem;
		cursor: pointer;
	}
	.theme:hover {
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	@media (max-width: 600px) {
		.word {
			display: none;
		}
	}
</style>
