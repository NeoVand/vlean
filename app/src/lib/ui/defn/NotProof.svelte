<!--
	The page of a declaration that is not a proof (design/not-a-proof.md). Its
	form is chosen by the data (`signOf`), never by the name: a table of cases,
	a value as written, a type and its forms, a record, a structure given to a
	type, a notation. No word of proof anywhere.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		WORDS,
		casesOf,
		derivedOf,
		formsOf,
		givenLineOf,
		infoOf,
		notationText,
		notationsFor,
		instanceOf,
		ownerOf,
		recordOf,
		recursionOf,
		signOf,
		toBuildOf,
		typeIndicesOf,
		typeParamsOf,
		writtenOf,
		type Declaration,
		type LeanFile
	} from '#lib/derive/index.js';
	import AuthorWords from '../AuthorWords.svelte';
	import Formula from '../Formula.svelte';
	import Name from '../Name.svelte';
	import Tower from '../Tower.svelte';
	import { plural, splitName } from '../format.js';
	import CasesTable from './CasesTable.svelte';
	import Forms from './Forms.svelte';
	import InstanceFields from './InstanceFields.svelte';
	import RecordFields from './RecordFields.svelte';

	interface Props {
		data: LeanFile;
		decl: Declaration;
		/** The page of a declaration of this file, when it is one. */
		href: (full: string) => string | null;
		/** Steps the definition has (its `decreasing_by`, an instance's tactics), as rows. */
		steps?: Snippet;
		/** Under the header: what Lean did not check (`sorry`), as an exercise's page says it. */
		note?: Snippet;
	}

	let { data, decl, href, steps, note }: Props = $props();

	const sign = $derived(signOf(data, decl));
	const info = $derived(infoOf(decl));
	const name = $derived(splitName(decl.name));
	const isType = $derived(sign === 'type' || sign === 'record' || sign === 'class');
	const given = $derived(
		isType
			? typeParamsOf(data, decl)
			: sign === 'notation' || sign === 'part'
				? []
				: givenLineOf(data, decl)
	);
	/** A type's indices: a line of their own, "takes ℕ". */
	const indices = $derived(isType ? typeIndicesOf(data, decl) : []);
	/** A notation is named by its command as written. */
	const command = $derived(notationText(data, decl));
	const toBuild = $derived(
		sign === 'cases' || sign === 'expression' ? toBuildOf(decl, given.length) : null
	);
	/** The word Lean's text uses for it. */
	const leanWord = $derived.by(() => {
		if (info.abbrev) return 'abbrev';
		if (sign === 'class') return 'class';
		if (info.syntaxCommand) return info.syntaxCommand.split('.').pop() ?? null;
		return decl.kind === 'example' ? null : decl.kind;
	});
	const table = $derived(sign === 'cases' ? casesOf(data, decl) : null);
	const recursion = $derived(recursionOf(data, decl));
	const forms = $derived(isType ? formsOf(data, decl) : null);
	const record = $derived(sign === 'record' || sign === 'class' ? recordOf(decl) : null);
	const leanDerives = $derived(isType ? derivedOf(data, decl) : []);
	const inst = $derived(sign === 'instance' ? instanceOf(data, decl) : null);
	const owner = $derived(sign === 'part' ? ownerOf(data, decl) : null);
	/** The text as written: the value of a definition by one expression, a notation, a part. */
	const written = $derived(
		(sign === 'cases' && !table) || sign === 'expression' || sign === 'part'
			? writtenOf(data, decl)
			: null
	);
	const firstLine = $derived(written?.line ?? writtenOf(data, decl).line);
	const lines = $derived(decl.range[3] - firstLine + 1);
	type Piece = (typeof written & {})['pieces'][number];
	/**
	 * The text as written, by its own lines: each line's indent apart, so that a line too long
	 * for the box wraps hung under its own start (polish 89). A call keeps its dot on its last part.
	 */
	const writtenLines = $derived.by(() => {
		if (!written) return [];
		const lines: {
			indent: number;
			pieces: (Piece & { dot: boolean; pre: string; post: string })[];
		}[] = [{ indent: 0, pieces: [] }];
		for (const p of written.pieces) {
			const parts = p.text.split('\n');
			parts.forEach((text, k) => {
				if (k > 0) lines.push({ indent: 0, pieces: [] });
				if (text)
					lines.at(-1)!.pieces.push({ ...p, text, dot: k === parts.length - 1, pre: '', post: '' });
			});
		}
		for (const ln of lines) {
			const first = ln.pieces[0];
			if (first && !first.call) {
				const lead = first.text.length - first.text.trimStart().length;
				ln.indent = lead;
				first.text = first.text.slice(lead);
			}
			// the text touching a call without a space goes with it: a wrap never parts them
			ln.pieces.forEach((q, i) => {
				if (!q.call) return;
				const before = ln.pieces[i - 1];
				if (before && !before.call) {
					q.pre = /\S*$/u.exec(before.text)![0];
					before.text = before.text.slice(0, before.text.length - q.pre.length);
				}
				const after = ln.pieces[i + 1];
				if (after && !after.call) {
					q.post = /^\S*/u.exec(after.text)![0];
					after.text = after.text.slice(q.post.length);
				}
			});
		}
		return lines;
	});
	/** Whether it calls itself (the calls the table and the text mark with a dot). */
	const callsItself = $derived(
		!!table?.rows.some((r) => r.calls.some((c) => c.self)) ||
			!!written?.pieces.some((p) => p.call?.self)
	);
	/** Notations written for it in this file: "also written with ≼, from line 35 on". */
	const alsoWritten = $derived(notationsFor(data, decl));
	/** A type whose values are proofs: a statement and its rules. */
	const rules = $derived(!!forms?.prop);

	/** A name of the file, by its last part under `base` (`Tree.rec` under `Tree`). */
	const under = (full: string, base: string) =>
		full.startsWith(`${base}.`) ? full.slice(base.length + 1) : splitName(full).last;
</script>

{#snippet link(full: string, label: string)}
	{@const h = href(full)}
	{#if h}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
		<a class="ref" href={h}><code data-box="chip"><Name name={label} /></code></a>
	{:else}
		<code data-box="chip"><Name name={label} /></code>
	{/if}
{/snippet}

<header class="statement defn">
	<p class="kind">
		<span>{rules ? WORDS.defn.heads.rules : WORDS.defn.heads[sign]}</span>
		{#if leanWord}<code class="lean-word" data-box="chip">{leanWord}</code>{/if}
	</p>
	{#if command}
		<h1 class="decl-name command"><code>{command}</code></h1>
	{:else}
		<h1 class="decl-name">
			{#if name.ns}<span class="ns"><Name name={name.ns} /></span>{/if}<span class="last">
				<Name name={name.last} />
			</span>
		</h1>
	{/if}
	{#each alsoWritten as n (n.name)}
		{@const h = href(n.name)}
		<p class="also-written">
			{WORDS.defn.alsoWrittenWith}
			{#if h}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
				<a class="ref" href={h} title={n.text ?? undefined}>
					<code data-box="chip">{n.symbols.join(' … ')}</code>
				</a>{:else}<code data-box="chip">{n.symbols.join(' … ')}</code>{/if}, {WORDS.defn.fromLineOn(
				n.line
			)}
		</p>
	{/each}
	{#if decl.doc}
		<div class="doc"><AuthorWords text={decl.doc} label={WORDS.fromSource} /></div>
	{/if}

	{#if owner}
		<p class="line">
			<span class="w">{decl.kind === 'constructor' ? WORDS.defn.formOf : WORDS.defn.madeFor}</span>
			{@render link(owner, splitName(owner).last)}
		</p>
	{/if}

	{#if given.length}
		<p class="line given">
			<span class="w">{WORDS.defn.given}</span>
			<span class="things">
				{#each given as g, i (i)}<span class={['thing', g.implicit && 'pale']}>
						<Formula
							f={g.inst
								? { text: g.name ? `[${g.name} : ${g.type.text}]` : `[${g.type.text}]` }
								: g.name
									? { text: `${g.name} : ${g.type.text}` }
									: g.type}
						/>{#if i < given.length - 1}<span class="comma">,</span>{/if}
					</span>{/each}
			</span>
		</p>
	{/if}
	{#if indices.length}
		<p class="line given">
			<span class="w">{WORDS.defn.takes}</span>
			<span class="things">
				{#each indices as t, i (i)}<span class="thing">
						<Formula f={t} />{#if i < indices.length - 1}<span class="comma">,</span>{/if}
					</span>{/each}
			</span>
		</p>
	{/if}
	{#if toBuild}
		<p class="line">
			<span class="w">{toBuild.whole ? WORDS.defn.itsType : WORDS.defn.toBuild}</span>
			<span class="build"><Formula f={toBuild.f} /></span>
		</p>
	{:else if sign === 'part'}
		<p class="line">
			<span class="build"><Formula f={{ text: decl.type }} /></span>
		</p>
	{/if}
	{@render note?.()}
</header>

<div class="body">
	{#if table}
		<CasesTable {table} name={name.last} {href} />
	{/if}

	{#if forms}
		{#if !record}
			<section class="part" aria-label={WORDS.defn.formsLabel(name.last)}>
				<h2>
					{rules ? WORDS.defn.rules(forms.forms.length) : WORDS.defn.forms(forms.forms.length)}
				</h2>
				<Forms {forms} name={name.last} {href} />
			</section>
		{/if}
	{/if}
	{#if record}
		<RecordFields {record} {href} />
	{/if}
	{#if inst}
		<InstanceFields {inst} {href} {steps} />
	{/if}

	{#if written}
		<section class="part written" aria-label={WORDS.defn.asWritten}>
			{#if sign !== 'notation'}<h2>{WORDS.defn.asWritten}</h2>{/if}
			<!-- prettier-ignore -->
			<pre class="src" data-box="formula">{#each writtenLines as ln, j (j)}<span class="ln" style:padding-left="{ln.indent}ch">{#each ln.pieces as p, i (i)}{#if p.call}<span class="glue">{p.pre}{#if p.call.self}<span class="call-at"><mark class="call" title={WORDS.defn.callSelf}>{p.text}</mark>{#if p.dot}<span class="dot" aria-hidden="true"></span>{/if}</span>{:else}<mark class="call" title={WORDS.defn.callOther}>{p.text}</mark>{/if}{p.post}</span>{:else}{p.text}{/if}{/each}{#if !ln.pieces.length}&#8203;{/if}</span>{/each}</pre>
		</section>
	{/if}

	{#if recursion}
		<section class="part why" aria-label={WORDS.defn.whyEnd}>
			{#if recursion.kind === 'structural' && callsItself}
				<p class="line key">
					<span class="dot" aria-hidden="true"></span>
					<span class="words"><span class="w">{WORDS.defn.selfSmaller}</span></span>
				</p>
			{:else if recursion.kind === 'structural'}
				<!-- calls only the definitions made with it: no dot of its own to explain -->
				<p class="line"><span class="w">{WORDS.defn.structural}</span></p>
			{:else if recursion.kind === 'wellFounded'}
				<p class={['line', callsItself && 'key']}>
					{#if callsItself}<span class="dot" aria-hidden="true"></span>{/if}
					<span class="words">
						<span class="w">{callsItself ? WORDS.defn.selfMeasure : WORDS.defn.wellFounded}</span>
						{#if recursion.measure}<code class="measure" data-box="chip">
								{recursion.measure}
							</code>{/if}
					</span>
				</p>
				{#if steps}
					<p class="line"><span class="w">{WORDS.defn.checkedBy}</span></p>
					{@render steps()}
				{/if}
			{/if}
			{#if recursion.together.length}
				<p class="line">
					<span class="w">{WORDS.defn.together}</span>
					{#each recursion.together as t (t)}{@render link(t, splitName(t).last)}{/each}
				</p>
			{/if}
		</section>
	{/if}

	{#if leanDerives.length}
		<p class="line">
			<span class="w">{WORDS.defn.derives}</span>
			{#each leanDerives as x (x.name)}
				{@const h = href(x.name)}
				{#if h}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
					<a class="ref" href={h}><span class="build"><Formula f={x.for} /></span></a>
				{:else}
					<span class="build"><Formula f={x.for} /></span>
				{/if}
			{/each}
		</p>
	{/if}

	{#if info.generated?.count}
		<details class="adds">
			<summary>{WORDS.defn.leanAdds(info.generated.count)}</summary>
			<ul>
				{#each info.generated.names as n (n)}
					<li>{@render link(n, under(n, decl.name))}</li>
				{/each}
			</ul>
		</details>
	{/if}

	<p class="meta">
		{#if lines === 1}{WORDS.defn.atLine(firstLine)}{:else}{plural(lines, 'line')} of Lean, {firstLine}–{decl
				.range[3]}{/if}
	</p>
	<Tower {decl} />
</div>

<style>
	/* the header as a proof's page has it: the same place, sizes and words' look */
	.statement {
		display: grid;
		gap: var(--s-8);
		/* the page's head line; the column beside it starts on the same (--head-top, the decl page) */
		padding: var(--head-top, 2.5rem) 0 0;
	}
	.kind {
		margin: 0;
		display: flex;
		align-items: baseline;
		gap: var(--s-8);
		font-family: var(--sans);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 16px;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.lean-word {
		font-family: var(--mono);
		font-size: 0.72rem;
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
		color: var(--ink-2);
	}
	.decl-name {
		margin: 0;
		font-family: var(--serif);
		font-size: 1.5rem;
		font-weight: 400;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	.ns {
		color: var(--ink-3);
	}
	/* a notation: its command as written, in Lean's face */
	.command code {
		font-family: var(--mono);
		font-size: 1.1rem;
		white-space: pre-wrap;
	}
	.also-written {
		margin: var(--s-4) 0 0;
		font-family: var(--serif);
		font-size: 1rem;
		line-height: 24px;
		color: var(--ink-2);
	}
	.also-written code {
		border-color: var(--hairline);
		color: var(--ink);
	}
	.also-written a.ref:hover code {
		border-color: var(--ink-3);
	}
	.doc {
		margin-top: var(--s-4);
	}
	.line {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-8);
		font-family: var(--serif);
		font-size: 1.1rem;
		line-height: 28px;
	}
	.w {
		font-style: italic;
		color: var(--ink-2);
	}
	/* a wrapped list of given things hangs under its first thing, as a statement's objects */
	.given {
		flex-wrap: nowrap;
	}
	.given > .w {
		flex: none;
	}
	.things {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-8);
		min-width: 0;
	}
	.thing {
		min-width: 0;
		max-width: 100%;
	}
	.comma {
		color: var(--ink-3);
	}
	.pale {
		color: var(--ink-3);
	}
	.build {
		min-width: 0;
	}
	.body {
		display: grid;
		gap: var(--s-24);
		margin-top: var(--s-24);
	}
	.part {
		display: grid;
		gap: var(--s-8);
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		line-height: 16px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.src {
		margin: 0;
		max-width: 100%;
		background: var(--surface);
		border: var(--line) solid var(--hairline-strong);
		font-family: var(--mono);
		font-size: 0.85rem;
		line-height: 22px;
		color: var(--ink);
	}
	mark.call {
		padding: 0 1px;
		margin: 0 -1px;
		border-radius: 2px;
		background: var(--violet-bg);
		color: inherit;
	}
	.measure {
		background: var(--surface);
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.why {
		gap: var(--s-4);
	}
	.adds summary {
		width: fit-content;
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 20px;
		color: var(--ink-3);
		cursor: pointer;
	}
	.adds summary:focus-visible,
	a.ref:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 3px;
	}
	.adds ul {
		margin: var(--s-8) 0 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-6);
	}
	a.ref {
		text-decoration: none;
	}
	.meta {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	/* the dot a call of itself carries in the table, as the key of the line that says what it is */
	/* a sign and its words are one row: the dot in its own narrow column, wrapped lines hung under the words */
	.key {
		display: grid;
		grid-template-columns: 6px minmax(0, 1fr);
		column-gap: var(--s-8);
		align-items: start;
	}
	.key .words {
		min-width: 0;
	}

	/* a line of Lean as written: its own indent; too long, it wraps hung under its own start */
	.ln {
		display: block;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	/* a call and the brackets touching it: one piece for the wrap */
	.glue {
		white-space: nowrap;
	}
	/* a call of itself in the text: its dot under it, as in a table */
	.call-at {
		position: relative;
		display: inline-block;
		/* room under its line for the dot, when the line wraps */
		margin-bottom: 7px;
	}
	.call-at .dot {
		position: absolute;
		left: calc(50% - 3px);
		bottom: -6px;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--violet);
	}
	/* centred on the words' first line (28 px) */
	.key .dot {
		margin-top: 11px;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--violet);
	}
</style>
