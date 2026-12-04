<!--
	A declaration's sign in the margin of a file's outline (design/not-a-proof.md,
	"On the file's page"): one small drawing per kind, so that the shape of a
	file (three definitions, a type, nine theorems) shows without reading. The
	kind's word stands beside it; the sign is a picture of that word.
-->
<script lang="ts">
	import { WORDS, type DeclSign } from '#lib/derive/index.js';

	interface Props {
		sign: DeclSign;
	}

	let { sign }: Props = $props();
</script>

<svg
	class={['sign', sign]}
	width="14"
	height="14"
	viewBox="0 0 14 14"
	aria-hidden="true"
	fill="none"
	stroke="currentColor"
	stroke-width="1.2"
	stroke-linecap="round"
>
	<title>{WORDS.defn.sign[sign]}</title>
	{#if sign === 'theorem'}
		<!-- what is shown: a turnstile -->
		<path d="M4 2.5v9M4 7h7" />
	{:else if sign === 'example'}
		<path d="M4 2.5v9M4 7h7" stroke-dasharray="1.6 1.6" />
	{:else if sign === 'cases'}
		<!-- a table: a column of forms, a column of results -->
		<rect x="1.5" y="2.5" width="11" height="9" rx="1.5" />
		<path d="M1.5 7h11M6 2.5v9" />
	{:else if sign === 'expression'}
		<path d="M3 5.2h8M3 8.8h8" />
	{:else if sign === 'type'}
		<!-- its forms, one under another -->
		<circle cx="3.5" cy="3.5" r="1.1" fill="currentColor" stroke="none" />
		<circle cx="3.5" cy="7" r="1.1" fill="currentColor" stroke="none" />
		<circle cx="3.5" cy="10.5" r="1.1" fill="currentColor" stroke="none" />
		<path d="M6.5 3.5h5M6.5 7h5M6.5 10.5h5" />
	{:else if sign === 'record'}
		<!-- a card of fields -->
		<rect x="2" y="1.5" width="10" height="11" rx="1.5" />
		<path d="M4.5 5h5M4.5 7.5h5M4.5 10h3" />
	{:else if sign === 'class'}
		<rect x="2" y="1.5" width="10" height="11" rx="1.5" stroke-dasharray="2 1.5" />
		<path d="M4.5 5h5M4.5 7.5h5" />
	{:else if sign === 'instance'}
		<!-- a structure given to a type -->
		<path d="M1.5 7h5.5M5 4.8 7.2 7 5 9.2" />
		<rect x="8.5" y="3" width="4" height="8" rx="1" />
	{:else if sign === 'notation'}
		<path d="M3 4.5h8M3 9.5h8M5.5 2.5l3 9" />
	{:else}
		<circle cx="7" cy="7" r="1.6" fill="currentColor" stroke="none" />
	{/if}
</svg>

<style>
	.sign {
		display: inline-block;
		/* on the middle of the kind's capitals, beside them */
		vertical-align: -0.22em;
		margin-right: 0.45rem;
		/* no colour of its own: colours on the page already mean things */
		color: var(--ink-2);
	}
</style>
