<!--
	A Lean name in a step's word ("By Finset.prod_subset", "Lean checks (norm_num1)").
	A name is not broken inside: it goes whole to the next line when it fits there on
	its own. Only a name longer than the lane breaks, and then at a dot first; a part
	between two dots breaks at its underscores only when it is itself longer than the
	lane, and then begins its line (the dot before it ends one), so that the name's line
	ends at the dot before it ends at an underscore. Lean's text that is no name (a tactic
	with its words) breaks as a sentence's.
-->
<script lang="ts">
	import { lookLater, RANK, touched, watch } from '#lib/ui/settle.js';
	import { codeBreaks } from '#lib/side/wrap.js';

	let { s }: { s: string } = $props();

	/** A name alone: no space and no bracket. */
	const name = $derived(!/[\s()[\]{}⟨⟩]/u.test(s));
	/** `t` cut after each `ch` that something other than `ch` follows, and never before the first letter. */
	const cutAfter = (t: string, ch: string) => {
		const out: string[] = [];
		let cur = '';
		const cps = Array.from(t);
		cps.forEach((c, i) => {
			cur += c;
			const next = cps[i + 1];
			if (c === ch && next !== undefined && next !== ch && /[^._]/u.test(cur)) {
				out.push(cur);
				cur = '';
			}
		});
		if (cur) out.push(cur);
		return out;
	};
	/** The name's parts between its dots (each with its dot), and each part's pieces after its underscores. */
	const parts = $derived(cutAfter(s, '.').map((p) => cutAfter(p, '_')));

	/** Whether the whole name fits on a line of the lane; the parts that do not. */
	let whole = $state(true);
	let long = $state<number[]>([]);

	function fit(node: HTMLElement) {
		const words = node.closest<HTMLElement>('[data-pwords]');
		const lane = words?.parentElement;
		if (!words || !lane) return;
		/** A part's width as drawn on one line, however it is broken now. */
		const widthOf = (el: Element) => {
			const r = document.createRange();
			r.selectNodeContents(el);
			return [...r.getClientRects()].reduce((w, x) => w + x.width, 0);
		};
		// (read, then written: settle.ts runs the looks of a pass together, turn by turn)
		const check = function* () {
			const room = lane.getBoundingClientRect().right - words.getBoundingClientRect().left;
			const widths = [...node.querySelectorAll('.part')].map(widthOf);
			const all = widths.reduce((a, b) => a + b, 0);
			yield;
			const fits = all <= room + 0.5;
			const over = fits ? [] : widths.flatMap((w, i) => (w > room + 0.5 ? [i] : []));
			if (fits === whole && over.join() === long.join()) return;
			whole = fits;
			long = over;
			touched(
				`the name "${s}" ${fits ? 'whole' : `broken at its dots${over.length ? ' and underscores' : ''}`}: ${all.toFixed(1)} px in a ${room.toFixed(1)} px lane`
			);
		};
		const look = lookLater(check, RANK.fit);
		const unwatch = watch(lane, look.now, RANK.fit);
		// the name widens when its face comes in, the lane staying as it was
		document.fonts.addEventListener('loadingdone', look.ask);
		void document.fonts.ready.then(look.ask);
		return () => {
			unwatch();
			look.stop();
			document.fonts.removeEventListener('loadingdone', look.ask);
		};
	}
</script>

{#if name}<code class="code name" class:whole {@attach fit}>
		{#each parts as pieces, i (i)}{#if i && !whole}{#if long.includes(i)}<br />{:else}<wbr
					/>{/if}{/if}<span class="part" class:long={long.includes(i)}>
				{#each pieces as c, k (k)}{#if k && long.includes(i)}<wbr />{/if}{c}{/each}
			</span>{/each}
	</code>{:else}<code class="code">
		{#each codeBreaks(s) as c, k (k)}{#if k}<wbr />{/if}{c}{/each}
	</code>{/if}

<style>
	.code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere;
		word-spacing: -0.3em;
	}
	/* a name that fits the lane is one stretch; one that does not breaks between its parts.
	   (The places to break are drawn only where a break is allowed: Chromium ends a line at
	   a <wbr> inside a stretch that may not wrap, too.) */
	.name.whole,
	.part:not(.long) {
		white-space: nowrap;
	}
</style>
