<script lang="ts">
	import { resolve } from '$app/paths';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { S } from '#lib/reading/sentences.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{S.learnTitle}</title></svelte:head>

<main>
	<a class="home" href={resolve('/')}><ArrowLeft size={15} aria-hidden="true" /> {S.back}</a>
	<h1>{S.learnTitle}</h1>
	<p class="about">{S.learnAbout}</p>
	<ol>
		{#each data.index.chapters as c (c.slug)}
			<li value={c.number}>
				<a href={resolve('/learn/[chapter]', { chapter: c.slug })}>{c.title}</a>
				<span class="what">{c.about}</span>
			</li>
		{/each}
		{#each data.index.planned as c (c.number)}
			<li value={c.number} class="planned">
				<span>{c.title}</span>
				<span class="what">{S.notWritten}</span>
			</li>
		{/each}
	</ol>
</main>

<style>
	main {
		max-width: 44rem;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 4rem;
		line-height: 1.6;
	}
	.home {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--ink-2);
		text-decoration: none;
		font-size: 0.88rem;
	}
	h1 {
		font-size: 1.8rem;
		margin: 1rem 0 0.5rem;
	}
	.about {
		color: var(--ink-2);
	}
	ol {
		padding-left: 1.6em;
	}
	li {
		margin: 0.5rem 0;
	}
	li a {
		font-weight: 600;
	}
	.what {
		display: block;
		color: var(--ink-2);
	}
	.planned {
		color: var(--ink-3);
	}
	.planned .what {
		color: var(--ink-3);
		font-style: italic;
	}
</style>
