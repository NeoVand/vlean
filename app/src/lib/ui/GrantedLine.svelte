<!--
	One granted line on the board: `name : type`, a handle on its thread. What
	the step used is at full contrast with a bar at its edge (solid when the
	step's text names it, paler when the use is silent); what the step names
	without it being in the proof Lean built has a dotted bar and says so; what
	it added is outlined, what it changed keeps its contrast (the changed
	parts tinted, what they were on pointing), the rest is pale; a line is lit while something that names it is pointed at.
-->
<script lang="ts">
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { BoardFact } from '#lib/derive/index.js';
	import { SIGNS, WORDS, named, namedMany } from '#lib/derive/index.js';
	import { explain } from './explain';
	import FactHandle from './FactHandle.svelte';
	import Formula from './Formula.svelte';
	import { getPieces, getReader } from './context';

	interface Props {
		l: BoardFact;
		/** A row is selected: lines it did not touch are pale. */
		lit: boolean;
		/** Lit from elsewhere on the board (the stage, a count, a fact between objects). */
		glow?: boolean;
		/** Draw as a tag under an object: smaller, indented. */
		tag?: boolean;
		onenter?: () => void;
		onleave?: () => void;
		/** Objects of the same type the same step added, written on this line after `l`. */
		also?: BoardFact[];
		/** Drawn inside the outline of what the step added, with its neighbours (defect 91). */
		within?: boolean;
	}

	let {
		l,
		lit,
		glow = false,
		tag = false,
		onenter,
		onleave,
		also = [],
		within = false
	}: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const pieces = getPieces();
	const all = $derived([l, ...also]);
	const type = $derived({ ...l.type, terms: l.type.terms ?? pieces?.terms(l.type.text) });

	const pointed = $derived.by(() => {
		const v = reader.pointed;
		if (!v) return false;
		return all.some((x) => (v.ref ? v.ref === x.fvarId : v.name === x.name));
	});

	function arrive(node: Element, added: boolean) {
		return fly(node, {
			x: 12,
			duration: added && !prefersReducedMotion.current ? 220 : 0
		});
	}
</script>

<li
	data-box={tag ? 'tag' : 'formula'}
	class={[
		'fact',
		tag && 'tag',
		lit && !l.used && !l.named && !l.added && !l.changed && 'pale',
		l.changed && 'changed',
		l.added && 'added',
		within && 'within',
		l.used && 'used',
		l.used && !l.named && 'silent',
		lit && !l.used && l.named && 'name-only',
		(pointed || glow) && 'pointed'
	]}
	data-fvar={l.fvarId}
	{@attach lit && !l.used && !l.named && !l.added && !l.changed && explain(SIGNS.unused)}
	{@attach lit && l.added && l.from && explain(WORDS.madeFrom(l.from))}
	onpointerenter={onenter}
	onpointerleave={onleave}
	onfocusin={onenter}
	onfocusout={onleave}
	in:arrive={l.added}
>
	<FactHandle thread={reader.threads.byFVar.get(l.fvarId) ?? null}>
		<Formula
			f={also.length ? namedMany(all, type) : l.inst ? type : named(l.name, type, l.fvarId)}
		/>
	</FactHandle>
	{#if lit && !l.used && l.named}<span class="name-only-words">{WORDS.namedHere}</span>{/if}
</li>

<style>
	/*
	 * Every fact is a formula box (app.css, data-box), its border there and clear
	 * until the fact is added or pointed at: boxed or not, its text sits on the
	 * same line down the panel, and a fact that gains a border moves nothing.
	 * Marks hang on the box's left edge, inside it.
	 */
	.fact {
		border: var(--line) solid transparent;
		transition: color 180ms ease;
	}
	/* a whole number of pixels: a fractional line puts the capitals off centre */
	.fact:not(.tag) {
		font-size: 0.95rem;
		line-height: 22px;
	}
	/* under an object: a tag (app.css, data-box) */
	.fact.tag {
		max-width: 100%;
	}
	.fact.pale {
		color: var(--ink-4);
	}
	.fact.used {
		color: var(--ink);
		box-shadow: inset 2px 0 0 var(--teal);
	}
	.fact.used.silent {
		box-shadow: inset 2px 0 0 color-mix(in srgb, var(--teal) 45%, transparent);
	}
	/* named by the step and not in its term: the mark dotted */
	.fact.name-only {
		color: var(--ink-2);
		background: linear-gradient(var(--teal) 50%, transparent 0) left top / 2px 4px repeat-y;
	}
	.name-only-words {
		display: block;
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.8rem;
		line-height: 1.1rem;
		color: var(--ink-3);
	}
	.fact.pointed {
		color: var(--ink);
		background: var(--gold-bg);
		border-color: var(--gold-line);
	}
	.fact.added {
		border-color: var(--ink-2);
		background: var(--surface);
	}
	/* inside the outline of what the step added: the outline's border stands where this line's
	   would, so its text keeps its place and the rows their pitch (defect 91) */
	.fact.within.added {
		border-color: transparent;
		background: none;
	}
	.fact.within:not(.tag) {
		border-left-width: 0;
		border-right-width: 0;
	}
	:global(.added-outline > ul) > .fact.within:not(.tag):first-child {
		border-top-width: 0;
	}
	:global(.added-outline > ul) > .fact.within:not(.tag):last-child {
		border-bottom-width: 0;
	}
</style>
