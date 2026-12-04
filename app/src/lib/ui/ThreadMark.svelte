<!--
	One mark of a thread, as the gutter draws it: the dot where a fact is made
	(or a result stated), a ring at a use written by name, the paler ring at a
	silent use, the crossbar where a row names it and the term it built does
	not hold it, the hollow ring of a fact the proof Lean built does not use.
	The gutter and the list of marks draw with this one component.
-->
<svelte:options namespace="svg" />

<script lang="ts" module>
	export type ThreadMarkKind = 'made' | 'use' | 'silent' | 'mention' | 'dead';
</script>

<script lang="ts">
	interface Props {
		kind: ThreadMarkKind;
		x: number;
		y: number;
		lit?: boolean;
		/** The gutter's lane pitch: a crossbar stays inside its lane. */
		pitch?: number;
		title?: string | null;
	}

	let { kind, x, y, lit = false, pitch = 7, title = null }: Props = $props();

	const r = $derived(
		kind === 'made'
			? lit
				? 3.2
				: 2.3
			: kind === 'use'
				? lit
					? 2.6
					: 1.9
				: kind === 'silent'
					? lit
						? 1.9
						: 1.3
					: 3
	);
	const half = $derived(Math.min(lit ? 4 : 2.8, pitch / 2 - 0.7));
</script>

{#if kind === 'mention'}
	<path class="mark mention" d={`M${x - half} ${y} H${x + half}`} />
{:else}
	<circle class={['mark', kind === 'silent' ? 'use silent' : kind]} cx={x} cy={y} {r}>
		{#if title}<title>{title}</title>{/if}
	</circle>
{/if}

<style>
	.made {
		fill: currentColor;
	}
	.use {
		fill: var(--paper);
		stroke: currentColor;
		stroke-width: 1.4;
	}
	.use.silent {
		stroke-width: 1;
		opacity: 0.6;
	}
	.mention {
		stroke: currentColor;
		stroke-width: 1.3;
	}
	.dead {
		fill: var(--paper);
		stroke: var(--ink-2);
		stroke-width: 1.3;
	}
</style>
