<!--
	The gold diamond: a step where the author chose something the goal did not
	force. The page's rows and the list of marks draw with this one component.
-->
<script lang="ts">
	interface Props {
		title?: string;
	}

	let { title }: Props = $props();
</script>

<span class="diamond" {title}>◆</span>

<style>
	.diamond {
		color: var(--gold);
		font-family: var(--math);
		font-size: 0.95rem;
		line-height: 1;
	}
</style>
