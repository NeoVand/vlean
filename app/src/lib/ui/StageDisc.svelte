<!--
	A point on the stage's line: solid ink for a granted fact, dashed gold for
	what is still to show. The stage and the list of marks draw with this one
	component.
-->
<script lang="ts">
	interface Props {
		/** Still to show: dashed gold. */
		claim?: boolean;
	}

	let { claim = false }: Props = $props();
</script>

<span class={['disc', claim && 'claim']}></span>

<style>
	.disc {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--ink);
		flex: none;
		box-sizing: content-box;
	}
	.claim {
		width: 12px;
		height: 12px;
		margin-left: -1.5px;
		background: transparent;
		border: 1.6px dashed var(--gold-line);
	}
</style>
