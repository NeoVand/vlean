<!--
	The key to a tower's colours: the library areas a view names, then "other";
	with the statement's gold when the view draws it.
-->
<script lang="ts">
	interface Props {
		items: { area: string; label: string; colour: string }[];
		/** A gold swatch first, with this label. */
		gold?: string | null;
	}

	let { items, gold = null }: Props = $props();
</script>

<ul class="legend">
	{#if gold}
		<li><span class="swatch" style:background="var(--gold)"></span>{gold}</li>
	{/if}
	{#each items as it (it.area)}
		<li><span class="swatch" style:background={it.colour}></span>{it.label}</li>
	{/each}
</ul>

<style>
	.legend {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.9rem;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-2);
	}
	li {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		white-space: nowrap;
	}
	.swatch {
		display: inline-block;
		width: 0.65rem;
		height: 0.65rem;
		border-radius: 2px;
	}
</style>
