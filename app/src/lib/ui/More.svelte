<!--
	"show N more" / "show fewer": the one control that opens a cut list, on
	the board and beside a declaration. Underlined words, not a box.
-->
<script lang="ts">
	import { WORDS } from '#lib/derive/index.js';

	interface Props {
		/** How many are not shown. */
		hidden: number;
		/** Whether the whole list is shown. */
		open: boolean;
		onclick: () => void;
		/** The list it opens, for a screen reader. */
		controls?: string;
	}

	let { hidden, open, onclick, controls }: Props = $props();
</script>

<button
	type="button"
	class="more"
	aria-expanded={controls ? open : undefined}
	aria-controls={controls}
	{onclick}
>
	{open ? WORDS.fewer : WORDS.more(hidden)}
</button>

<style>
	.more {
		align-self: flex-start;
		justify-self: start;
		margin-top: 0.25rem;
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.more:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 2px;
	}
</style>
