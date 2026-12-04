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

<!-- gold, edged in the gold's ink: the fill alone is too pale on paper to read as a mark -->
<span class="diamond" {title}>
	<svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
		<path d="M5.5 0.7 10.3 5.5 5.5 10.3 0.7 5.5Z" />
	</svg>
</span>

<style>
	.diamond {
		display: inline-block;
		line-height: 1;
	}
	svg {
		display: block;
	}
	path {
		fill: var(--gold);
		stroke: var(--gold-ink);
		stroke-width: 1;
	}
</style>
