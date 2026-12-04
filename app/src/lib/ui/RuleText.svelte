<!--
	The Lean text of a rewrite's rule, in its chip: it breaks at its spaces and
	after a name's `.` and `_`, and the arrow of a rule used backwards (`←`)
	stays with what follows it, never alone on a line (defect 79).
-->
<script lang="ts">
	import { breakable } from './format';

	interface Props {
		text: string;
	}

	let { text }: Props = $props();

	const pieces = $derived.by(() => {
		const m = /^([←→])\s+/u.exec(text);
		// a no-break space joins the arrow to the first piece of the name
		const rest = breakable(m ? text.slice(m[0].length) : text);
		if (m) rest[0] = `${m[1]}\u00a0${rest[0]}`;
		return rest;
	});
</script>

{#each pieces as p, i (i)}{#if i}<wbr />{/if}{p}{/each}
