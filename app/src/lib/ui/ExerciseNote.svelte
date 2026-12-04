<!--
	In the head of a book's declaration: an exercise the text leaves to the
	reader, with the book's solution when its index pairs one; or, in the
	solutions file, the exercises this declaration solves.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DeclExercise } from '#lib/data/book.js';
	import { WORDS } from '#lib/derive/phrasebook.js';
	import { declLabel } from './format';
	import Name from './Name.svelte';

	interface Props {
		exercise: DeclExercise;
	}

	let { exercise }: Props = $props();
</script>

{#if exercise.exercise}
	<p class="note">
		<span class="tag">{WORDS.exercise}</span>
		<span class="left">{WORDS.leftAsExercise}</span>
		{#if exercise.solution}
			<a
				href={resolve('/read/[file]/[decl]', {
					file: exercise.solution.file,
					decl: exercise.solution.decl
				})}
			>
				{WORDS.solutionFromBook}
			</a>
		{:else}
			<span class="none">{WORDS.noSolution}</span>
		{/if}
	</p>
{/if}
{#each exercise.solves as x (x.decl)}
	<p class="note">
		{WORDS.solves}
		<a href={resolve('/read/[file]/[decl]', { file: x.file, decl: x.decl })}>
			<Name name={declLabel(x.decl)} />
		</a>
		{WORDS.solvesIn}
	</p>
{/each}

<style>
	.note {
		margin: 0.5rem 0 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.3rem 0.6rem;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-2);
	}
	.tag {
		padding: 0 0.4rem;
		border-radius: 3px;
		background: var(--gold-bg);
		color: var(--gold-ink);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.04em;
	}
	.left {
		font-style: italic;
		color: var(--gold-ink);
	}
	a {
		color: var(--ink);
	}
	.none {
		color: var(--ink-3);
	}
</style>
