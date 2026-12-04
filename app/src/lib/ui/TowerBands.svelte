<!--
	The bands of one tower, as SVG rectangles: the one drawing every tower on
	the site uses (the small silhouette, the full tower, the skyline). The
	geometry comes from `rectsOf` in `derive/tower.ts`.
-->
<script lang="ts">
	import type { Rect } from '#lib/derive/tower.js';

	interface Props {
		rects: Rect[];
	}

	let { rects }: Props = $props();
</script>

{#each rects as r, i (i)}
	<rect
		x={r.x}
		y={r.y}
		width={r.w}
		height={r.h + 0.3}
		style:fill={r.fill}
		data-gold={r.gold ? r.layer : undefined}
	/>
{/each}
