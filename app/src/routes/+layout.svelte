<script lang="ts">
	import { onMount } from 'svelte';
	import '../app.css';
	import { lens } from '#lib/ui/lens.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// the saved lenses are read after the first render, so prerendered pages hydrate as built
	onMount(() => lens.load());
</script>

{@render children()}
