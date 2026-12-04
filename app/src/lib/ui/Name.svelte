<!--
	A Lean name, upright, breaking only after `.` and `_`.
-->
<script lang="ts">
	import { breakable } from './format';

	interface Props {
		name: string;
	}

	let { name }: Props = $props();

	const pieces = $derived(breakable(name));
</script>

{#each pieces as p, i (i)}{#if i}<wbr />{/if}{p}{/each}
