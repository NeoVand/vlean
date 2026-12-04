<script lang="ts">
	import { page } from '$app/state';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
</script>

<SiteHeader />
<main>
	<h1>{page.status}</h1>
	<p>{page.error?.message}</p>
</main>

<style>
	main {
		max-width: 40rem;
		margin: 0 auto;
		padding: 3rem 1.5rem;
		font-family: var(--sans);
	}
	h1 {
		font-family: var(--serif);
		font-weight: 400;
	}
</style>
