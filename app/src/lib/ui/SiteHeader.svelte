<!--
	The thin header shared by every screen: the name, where you are, and
	(on the reader) the controls for the whole page.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import ThemeSwitch from './ThemeSwitch.svelte';

	interface Props {
		crumbs?: { label: string; href?: string; mono?: boolean }[];
		actions?: Snippet;
	}

	let { crumbs = [], actions }: Props = $props();
</script>

<header class="site">
	<a class="name" href={resolve('/')}>vlean</a>
	{#each crumbs as c, i (i)}
		<span class="sep" aria-hidden="true">/</span>
		{#if c.href}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass hrefs built with resolve() -->
			<a class={['crumb', c.mono && 'mono']} href={c.href}>{c.label}</a>
		{:else}
			<span class={['crumb', 'here', c.mono && 'mono']}>{c.label}</span>
		{/if}
	{/each}
	<span class="space"></span>
	{@render actions?.()}
	<ThemeSwitch />
</header>

<style>
	.site {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		height: 3rem;
		padding: 0 1.5rem;
		border-bottom: 1px solid var(--hairline);
		background: var(--paper);
		font-family: var(--sans);
		font-size: 0.9rem;
		min-width: 0;
	}
	.name {
		font-family: var(--serif);
		font-style: italic;
		font-weight: 600;
		font-size: 1.2rem;
		text-decoration: none;
		color: var(--ink);
		letter-spacing: 0.01em;
	}
	.sep {
		color: var(--hairline-strong);
	}
	.crumb {
		color: var(--ink-2);
		text-decoration: none;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		min-width: 0;
	}
	a.crumb:hover {
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.crumb.here {
		color: var(--ink);
	}
	.mono {
		font-family: var(--mono);
		font-size: 0.8rem;
	}
	.space {
		flex: 1;
	}
	@media (max-width: 40rem) {
		.site {
			padding: 0 1rem;
		}
	}
</style>
