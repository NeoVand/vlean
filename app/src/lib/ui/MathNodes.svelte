<!--
	A typeset layout (see `derive/pieces.ts`) as MathML. Lean's text is split
	into identifiers, numbers and operators so the browser can space it; every
	character is Lean's, except `·` for `*`. Pieces are `mrow`s carrying their
	index, the handles the formula listens on.
-->
<svelte:options namespace="mathml" />

<script lang="ts">
	import type { M } from '#lib/derive/index.js';
	import Self from './MathNodes.svelte';
	import { inaccShown } from './format';

	interface Props {
		ms: M[];
		/** The piece pointed at. */
		on?: number | null;
	}

	let { ms, on = null }: Props = $props();

	type Tok = { k: 'mi' | 'mn' | 'mo' | 'sp'; s: string };

	const TOKEN =
		/(\s+)|(\d+(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_'.!?₀-₉ₐ-ₜᵢ-ᵪ]*)|([:=<>|&~!+\-*/%^.]{2,}|'+|.)/gsu;
	const PAREN = /^[()[\]{}⟨⟩]$/u;

	function tokens(text: string): Tok[] {
		const out: Tok[] = [];
		for (const m of text.matchAll(TOKEN)) {
			if (m[1]) out.push({ k: 'sp', s: m[1] });
			else if (m[2]) out.push({ k: 'mn', s: m[2] });
			else if (m[3]) out.push({ k: 'mi', s: m[3] });
			else out.push({ k: 'mo', s: m[4] });
		}
		// a space between two operands is application (`log x`): keep it as a thin space
		return out.filter(
			(t, i) =>
				t.k !== 'sp' || ((out[i - 1]?.k ?? 'mi') !== 'mo' && (out[i + 1]?.k ?? 'mi') !== 'mo')
		);
	}
</script>

{#snippet text(s: string, fence = false)}{#each tokens(s) as t, i (i)}{#if t.k === 'sp'}<mspace
				width="0.28em"
			/>{:else if t.k === 'mi'}<mi>{t.s}</mi>{:else if t.k === 'mn'}<mn>
				{t.s}
			</mn>{:else if PAREN.test(t.s)}<mo stretchy={fence ? 'true' : 'false'}>{t.s}</mo>{:else}<mo>
				{t.s}
			</mo>{/if}{/each}{/snippet}

{#each ms as m, i (i)}{#if m.t === 'text'}{#if m.mark}<mo class="mk" data-mark={m.mark}>
				{m.text.trim()}
			</mo>{:else if m.tint}<mrow class="tint">{@render text(m.text)}</mrow>{:else}{@render text(
				m.text,
				m.fence
			)}{/if}{:else if m.t === 'inacc'}<msup class="inacc-sup">
			<mrow></mrow><mtext class="inacc" data-inacc>{inaccShown(m.text)}</mtext>
		</msup>{:else if m.t === 'op'}<mo data-lean={m.lean}>
			{m.text}
		</mo>{:else if m.t === 'node'}<mrow data-p={m.p.index} class={['pc', on === m.p.index && 'on']}>
			<Self ms={m.kids} {on} />
		</mrow>{:else if m.t === 'sup'}<msup>
			<mrow><Self ms={m.base} {on} /></mrow><mrow><Self ms={m.exp} {on} /></mrow>
		</msup>{:else if m.t === 'frac'}<mfrac>
			<mrow><Self ms={m.num} {on} /></mrow><mrow><Self ms={m.den} {on} /></mrow>
		</mfrac>{:else if m.t === 'sqrt'}<msqrt>
			<Self ms={m.arg} {on} />
		</msqrt>{:else if m.t === 'under'}<munder>
			<mo movablelimits="false" largeop="true">{m.sign}</mo><mrow><Self ms={m.under} {on} /></mrow>
		</munder><mrow><Self ms={m.body} {on} /></mrow>{/if}{/each}
