<!--
	A `sorry` the book wrote for its reader: "left as an exercise", and the
	book's own solution when its index pairs one with this declaration.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DeclLink } from '#lib/data/book.js';
	import { WORDS } from '#lib/derive/phrasebook.js';

	interface Props {
		solution: DeclLink | null;
	}

	let { solution }: Props = $props();
</script>

<span class="left">{WORDS.leftAsExercise}</span>{#if solution}<a
		class="solution"
		href={resolve('/read/[file]/[decl]', { file: solution.file, decl: solution.decl })}
		onclick={(e) => e.stopPropagation()}
	>
		{WORDS.solutionFromBook}
	</a>{/if}

<style>
	.left {
		font-style: italic;
		color: var(--gold-ink);
		margin-right: 0.5rem;
	}
	.solution {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink);
	}
</style>
