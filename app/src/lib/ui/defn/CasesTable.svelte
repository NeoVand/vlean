<!--
	A function given by cases, as a table (design/not-a-proof.md): one line per
	case in Lean's order, the forms of the arguments on the left (one column
	each, as written), the result on the right. Where the function calls
	itself, the call carries a dot under it and its card says at what. A rule a
	rewrite used is lit. A real table: a screen reader reads its headers.
-->
<script lang="ts">
	import {
		WORDS,
		placeShown,
		type CallMark,
		type CaseRow,
		type CasesTable,
		type PatternForm
	} from '#lib/derive/index.js';
	import Formula from '../Formula.svelte';
	import Name from '../Name.svelte';
	import Peek from './Peek.svelte';

	interface Props {
		table: CasesTable;
		/** The function's name, as the page shows it. */
		name: string;
		/** The rule a rewrite used (from 0), lit. */
		lit?: number | null;
		/** Small, for a card: no cards of its own, fewer lines. */
		small?: boolean;
		/** Lines shown before "show all"; the rest on request. */
		cap?: number;
		/** The page of a declaration of this file, when it is one. */
		href?: (full: string) => string | null;
	}

	let {
		table,
		name,
		lit = null,
		small = false,
		cap = small ? 6 : 16,
		href = () => null
	}: Props = $props();

	let all = $state(false);
	/** A table a little longer than the cap is shown whole: hiding two lines saves nothing. */
	const shown = $derived(
		all || table.rows.length <= cap + 2 ? table.rows : table.rows.slice(0, cap)
	);

	/** A call with the text it is joined to without a space (brackets, commas): never parted by a wrap. */
	type Seg =
		{ k: 'text'; s: string } | { k: 'call'; s: string; c: CallMark; pre: string; post: string };
	function segments(r: CaseRow): Seg[] {
		const cps = Array.from(r.result.text);
		const out: Seg[] = [];
		let at = 0;
		for (const c of r.calls) {
			if (c.s < at) continue;
			if (c.s > at) out.push({ k: 'text', s: cps.slice(at, c.s).join('') });
			out.push({ k: 'call', s: cps.slice(c.s, c.e).join(''), c, pre: '', post: '' });
			at = c.e;
		}
		if (at < cps.length) out.push({ k: 'text', s: cps.slice(at).join('') });
		// the text touching a call on either side goes with it
		out.forEach((g, i) => {
			if (g.k !== 'call') return;
			const before = out[i - 1];
			if (before?.k === 'text') {
				const m = /\S*$/u.exec(before.s)![0];
				g.pre = m;
				before.s = before.s.slice(0, before.s.length - m.length);
			}
			const after = out[i + 1];
			if (after?.k === 'text') {
				const m = /^\S*/u.exec(after.s)![0];
				g.post = m;
				after.s = after.s.slice(m.length);
			}
		});
		return out;
	}
</script>

{#snippet formLine(text: string, form: PatternForm)}
	{@const h = form.type ? href(form.type) : null}
	<span class="cline">
		<Formula f={{ text }} />
		<span class="w">{WORDS.defn.isTheForm}</span>
		{#if h}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
			<a href={h}>
				<code class="ctor" data-box="chip"><Name name={form.ctor} /></code>
			</a>{:else}<code class="ctor" data-box="chip">
				<Name name={form.ctor} />
			</code>{/if}{#if form.places.length}<span class="sep">:</span>
			{#each form.places.map(placeShown) as pl, n (n)}{#if n}<span class="sep">,</span>{/if}<span
					class="place"
				>
					{#if pl.name}<span class="pn">{pl.name}</span>{/if}{#if pl.value}
						<Formula f={{ text: pl.value }} />{/if}
				</span>{/each}{/if}
	</span>
{/snippet}

<div class={['cases', small && 'small']} role="region" aria-label={WORDS.defn.casesLabel(name)}>
	<table>
		<thead>
			<tr>
				{#each { length: table.columns }, i (i)}
					<th scope="col">{WORDS.defn.formColumn(i + 1, table.columns)}</th>
				{/each}
				<th scope="col"><span class="sr">{WORDS.defn.mapsTo}</span></th>
				<th scope="col">{WORDS.defn.resultColumn}</th>
			</tr>
		</thead>
		<tbody>
			{#each shown as r, k (k)}
				<tr class={['line', lit === k && 'lit']} aria-current={lit === k ? 'true' : undefined}>
					{#each r.cells as cell, i (i)}
						{@const form = r.ctors?.[i] ?? null}
						{@const own = r.cellFresh[i] ?? []}
						{@const fresh = own.length > 0}
						<td class="form">
							{#if !small && (fresh || form)}
								<Peek class="cell-peek">
									<span class="cell" data-box="formula"><Formula f={cell} /></span>
									{#snippet card()}
										{#if form}{@render formLine(cell.text, form)}{/if}
										{#if fresh}<span class="note">{WORDS.defn.newThings}</span>{/if}
										{#each own as v (v.fvarId)}
											<span class="cline">
												<Formula f={{ text: `${v.name} : ${v.type.text}` }} />
											</span>
										{/each}
									{/snippet}
								</Peek>
							{:else}
								<span class="cell" data-box="formula"><Formula f={cell} /></span>
							{/if}
						</td>
					{/each}
					<td class="to" aria-hidden="true">
						<svg width="18" height="10" viewBox="0 0 18 10">
							<path
								d="M1.5 2v6M1.5 5h13M12 1.8 16 5l-4 3.2"
								stroke="currentColor"
								stroke-width="1.2"
								fill="none"
							/>
						</svg>
					</td>
					<td class="result">
						<span class="formula">
							<!-- prettier-ignore -->
							{#each segments(r) as sg, j (j)}{#if sg.k === 'text'}{sg.s}{:else}{@const c = sg.c}<span class="glue">{sg.pre}{#if small}<mark class="call">{sg.s}</mark>{:else}<Peek class="call-at"><mark class="call">{sg.s}</mark><span class="dot" aria-hidden="true"></span>{#snippet card()}
								<span class="cline">
									<code class="who" data-box="chip"><Name name={c.callee} /></code>
									<span class="w">{WORDS.defn.callAt}</span>
									{#each c.args as a, n (n)}{#if n}<span class="sep">,</span>{/if}<Formula f={a} />{/each}{#if c.partOf}<span class="w">{WORDS.defn.partOf}</span>
										<Formula f={{ text: c.partOf }} />{/if}
								</span>
								<span class="note">{c.self ? WORDS.defn.callSelf : WORDS.defn.callOther}</span>
							{/snippet}</Peek>{/if}{sg.post}</span>{/if}{/each}
						</span>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if shown.length < table.rows.length}
		<button class="more" onclick={() => (all = true)}>
			{WORDS.showAll(table.rows.length)}
		</button>
	{/if}
</div>

<style>
	.cases {
		max-width: 100%;
		overflow-x: auto;
		/* room for the dots under the last line */
		padding-bottom: var(--s-4);
		font-family: var(--serif);
		font-size: 1.12rem;
		line-height: 28px;
	}
	.small {
		font-size: 0.95rem;
		line-height: 22px;
	}
	table {
		border-collapse: collapse;
	}
	thead th {
		padding: 0 var(--s-12) var(--s-6) 0;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		line-height: 16px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		text-align: left;
		white-space: nowrap;
		color: var(--ink-3);
	}
	.small thead,
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	td {
		padding: var(--s-8) 0;
		vertical-align: top;
	}
	.small td {
		padding: var(--s-4) 0;
	}
	tbody tr + tr td {
		border-top: var(--line) solid var(--hairline);
	}
	.form {
		padding-right: var(--s-12);
		white-space: nowrap;
	}
	.small .form {
		padding-right: var(--s-8);
	}
	/* a form as written: a formula box (app.css, data-box), as a case of an induction */
	.cell {
		display: inline-block;
		/* a form is never broken: the table scrolls sideways instead */
		white-space: nowrap;
		background: var(--surface);
		border: var(--line) solid var(--hairline-strong);
		/* the face and size of a goal's box (StillToShow): its capitals on the box's middle */
		font-size: 0.95rem;
		line-height: 1.5rem;
	}
	.small .cell {
		font-size: 0.9rem;
		line-height: 1.35rem;
	}
	.lit .cell {
		background: var(--gold-bg);
		border-color: var(--gold-line);
	}
	.lit .result {
		color: var(--gold-ink);
	}
	/* the arrow on the middle of the form's box (38 px high; 36 in a card) */
	.to {
		padding-top: calc(var(--s-8) + 14px);
		padding-right: var(--s-12);
		line-height: 0;
		color: var(--ink-3);
	}
	.small .to {
		padding-top: calc(var(--s-4) + 13px);
		padding-right: var(--s-8);
	}
	/* the result's first line level with the form's text */
	.result {
		padding-top: calc(var(--s-8) + 5px);
		color: var(--ink);
	}
	.small .result {
		padding-top: calc(var(--s-4) + 6px);
	}
	.formula {
		white-space: normal;
	}
	/* a call of the function: a highlight (not a box), the dot under its middle */
	/* its line keeps room under it for the dot: a wrapped result's next line never meets it */
	.cases :global(.call-at) {
		display: inline-block;
		margin-bottom: 7px;
	}
	mark.call {
		padding: 0 1px;
		margin: 0 -1px;
		border-radius: 2px;
		background: var(--violet-bg);
		color: inherit;
	}
	.dot {
		position: absolute;
		left: calc(50% - 3px);
		bottom: -6px;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--violet);
	}
	.cline {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-6);
	}
	.note {
		font-family: var(--sans);
		font-size: 0.8rem;
		line-height: 18px;
		color: var(--ink-3);
	}
	.who {
		background: var(--violet-bg);
		color: var(--violet-ink);
	}
	.w {
		font-style: italic;
		color: var(--ink-2);
	}
	.sep {
		margin-left: calc(-1 * var(--s-6));
		color: var(--ink-3);
	}
	.more {
		margin-top: var(--s-8);
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.more:hover {
		color: var(--ink);
		text-decoration-style: solid;
	}
	/* a pattern's form: the constructor, and its places by Lean's names for them */
	.ctor {
		border-color: var(--hairline);
		color: var(--ink);
	}
	.cline a {
		text-decoration: none;
	}
	.cline a:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 3px;
	}
	.pn {
		margin-right: var(--s-4);
		font-family: var(--sans);
		font-size: 0.85rem;
		font-style: italic;
		color: var(--ink-2);
	}
	/* a call and the brackets touching it: one piece for the wrap */
	.glue {
		white-space: nowrap;
	}
</style>
