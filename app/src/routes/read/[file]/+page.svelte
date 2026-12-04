<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import {
		RESULT_KINDS,
		WORDS,
		fileStrands,
		namespacesOf,
		type Ring,
		type StrandBase
	} from '#lib/derive/index.js';
	import { exerciseOf } from '#lib/data/book.js';
	import AuthorWords from '#lib/ui/AuthorWords.svelte';
	import FileStrip from '#lib/ui/FileStrip.svelte';
	import Name from '#lib/ui/Name.svelte';
	import Shape from '#lib/ui/Shape.svelte';
	import Formula from '#lib/ui/Formula.svelte';
	import CasesTable from '#lib/ui/defn/CasesTable.svelte';
	import Forms from '#lib/ui/defn/Forms.svelte';
	import KindSign from '#lib/ui/defn/KindSign.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import ThreadGutter from '#lib/ui/ThreadGutter.svelte';
	import UseBar from '#lib/ui/UseBar.svelte';
	import type { UseGroup } from '#lib/ui/uses.js';
	import { setNames } from '#lib/ui/context.js';
	import { FileView } from '#lib/ui/fileview.svelte.js';
	import { declLabel, rowName, sharedPrefix, splitName } from '#lib/ui/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.summary);
	const w = $derived(s.weave);
	const heading = $derived(data.title ?? s.file);
	const book = $derived(data.book);
	/** A book's text file: its declarations with `sorry` are the exercises. */
	const exercises = $derived(book?.part === 'text' ? s.decls.filter((d) => d.sorry).length : 0);

	setNames({
		get current() {
			return data.names;
		},
		here: (full: string) => {
			const d = s.decls.find((x) => x.name === full);
			return d
				? {
						kind: d.kind,
						line: d.firstLine,
						href: resolve('/read/[file]/[decl]', { file: s.file, decl: d.name })
					}
				: null;
		}
	});

	const view = $derived(new FileView(s.decls.length));
	$effect(() => {
		view.load();
	});

	/** Below 900 px the gutter shows only the selected thread, as a proof's does. */
	const roomy = new MediaQuery('min-width: 900px');
	/** Phones: the strip is a sliver, without threads. */
	const phone = new MediaQuery('max-width: 600px');

	const ids = $derived(s.decls.map((_, i) => ({ id: `d${i}` })));
	const gutter = $derived.by(() => {
		if (roomy.current) return fileStrands(w);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const only = new Set<string>();
		if (view.fact) only.add(view.fact);
		return fileStrands(w, only);
	});
	const far = $derived(fileStrands(w));
	const gutterW = $derived(gutter.lanes ? gutter.lanes * (gutter.lanes > 16 ? 5 : 7) + 36 : 0);

	const resultAt = $derived(new Map(w.results.map((r) => [r.name, r])));
	const castAt = $derived(new Map(w.cast.map((c) => [c.name, c])));

	const declHref = (i: number) =>
		resolve('/read/[file]/[decl]', { file: s.file, decl: s.decls[i].name });
	/** A use of a result: the using proof, opened at the first step that uses it, its uses lit. */
	function useHref(result: number, user: number): string {
		const link = s.links[`${result}:${user}`];
		const q = `?uses=${encodeURIComponent(s.decls[result].name)}`;
		return `${declHref(user)}${q}${link ? `#${link.address}` : ''}`;
	}
	const ringHref = (st: StrandBase, g: Ring) => {
		const r = resultAt.get(st.thread.id);
		return r ? useHref(r.at, g.at) : null;
	};
	const dotTitle = (st: StrandBase) => (st.thread.uses.length ? null : WORDS.notUsedInFile);

	/** The declarations a lit cast member's mentions reach: about it, or only its proof. */
	const castGlow = $derived.by(() => {
		const c = view.cast ? castAt.get(view.cast) : undefined;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Map<number, 'about' | 'proof' | 'self'>();
		if (!c) return out;
		out.set(c.at, 'self');
		for (const m of c.mentions) out.set(m.at, m.about ? 'about' : 'proof');
		return out;
	});
	/** The declarations a lit result's uses reach. */
	const useGlow = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Set<number>();
		for (const id of view.lit) for (const u of resultAt.get(id)?.uses ?? []) out.add(u.at);
		return out;
	});

	const short = (name: string) => splitName(name).last;
	/** The namespace every named declaration of the file shares, said once under the title. */
	const prefix = $derived(sharedPrefix(s.decls.map((d) => d.name)));
	/** What later declarations mention it: a result's uses, a definition's mentions. */
	function usedBelow(name: string): { n: number; split: string } | null {
		const r = resultAt.get(name);
		if (r) {
			const inTerm = r.uses.filter((u) => u.inTerm).length;
			return {
				n: r.uses.length,
				split: WORDS.usedBelowSplitResult(inTerm, r.uses.length - inTerm)
			};
		}
		const c = castAt.get(name);
		if (!c) return null;
		const about = c.mentions.filter((m) => m.about).length;
		return { n: c.mentions.length, split: WORDS.usedBelowSplit(about, c.mentions.length - about) };
	}
	const place = (at: number) => ({ label: short(s.decls[at].name), title: s.decls[at].name });

	const bar = $derived.by((): { name: string; groups: UseGroup[] } | null => {
		const r = view.fact ? resultAt.get(view.fact) : undefined;
		if (r) {
			const named = r.uses.filter((u) => u.inTerm && u.named);
			const silent = r.uses.filter((u) => u.inTerm && !u.named);
			const nameOnly = r.uses.filter((u) => !u.inTerm);
			const go = (u: { at: number }, kind?: 'silent' | 'name-only') => ({
				...place(u.at),
				href: useHref(r.at, u.at),
				kind
			});
			const groups: UseGroup[] = [
				{
					word: WORDS.statedAtLine,
					places: [{ label: String(s.decls[r.at].firstLine), onclick: () => jump(r.at) }]
				}
			];
			if (!r.uses.length) groups.push({ word: WORDS.notUsedInFile });
			if (named.length) groups.push({ word: WORDS.usedIn, places: named.map((u) => go(u)) });
			if (silent.length)
				groups.push({
					word: WORDS.silentIn(silent.length),
					places: silent.map((u) => go(u, 'silent'))
				});
			if (nameOnly.length)
				groups.push({
					word: WORDS.namedNotInTermIn,
					places: nameOnly.map((u) => go(u, 'name-only'))
				});
			return { name: r.name, groups };
		}
		const c = view.castSel ? castAt.get(view.castSel) : undefined;
		if (c) {
			const about = c.mentions.filter((m) => m.about);
			const proof = c.mentions.filter((m) => !m.about);
			const go = (m: { at: number }) => ({ ...place(m.at), onclick: () => jump(m.at) });
			const groups: UseGroup[] = [];
			if (about.length) groups.push({ word: WORDS.castAbout, places: about.map(go) });
			if (proof.length) groups.push({ word: WORDS.castProofOnly, places: proof.map(go) });
			if (!groups.length) groups.push({ word: WORDS.notMentioned });
			return { name: c.name, groups };
		}
		return null;
	});

	function rowEl(i: number) {
		return document.querySelector<HTMLElement>(`[data-row="d${i}"]`);
	}
	function jump(i: number) {
		const el = rowEl(i);
		el?.scrollIntoView({ block: 'center' });
		el?.querySelector<HTMLElement>('a.name')?.focus({ preventScroll: true });
		track();
	}

	let frame = 0;
	function track() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			let first = -1;
			let last = -1;
			for (const el of document.querySelectorAll<HTMLElement>('[data-row]')) {
				const b = el.getBoundingClientRect();
				if (b.bottom > 64 && b.top < window.innerHeight) {
					const i = Number(el.dataset.row?.slice(1));
					if (first < 0) first = i;
					last = i;
				}
			}
			view.window = first >= 0 ? [first, last] : null;
		});
	}
	$effect(() => {
		void view.density;
		track();
	});

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') view.letGo();
	}

	const blocks = $derived(
		s.decls.map((d) => ({
			name: d.name,
			label: declLabel(d.name),
			lines: d.sourceLines,
			role: RESULT_KINDS.has(d.kind)
				? ('result' as const)
				: castAt.has(d.name)
					? ('cast' as const)
					: ('other' as const)
		}))
	);
	/** The parts by kind: constructors (or fields) first, the recursor last, the rest as they come. */
	function partGroups(
		parts: { name: string; kind: string }[]
	): [string, { name: string; kind: string }[]][] {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local, never reactive
		const m = new Map<string, { name: string; kind: string }[]>();
		for (const p of parts) m.set(p.kind, [...(m.get(p.kind) ?? []), p]);
		const rank = (k: string) => (k === 'constructor' ? 0 : k === 'recursor' ? 2 : 1);
		return [...m].sort((a, b) => rank(a[0]) - rank(b[0]));
	}
	/** A part's name without its declaration's: `V1` for `Konigsberg.Verts.V1`. */
	function partLabel(outer: string, name: string): string {
		return name.startsWith(`${outer}.`) ? name.slice(outer.length + 1) : splitName(name).last;
	}
	const stripGlow = $derived(new Set([...castGlow.keys(), ...useGlow]));
</script>

<svelte:head>
	<title>{heading} · vlean</title>
</svelte:head>

<svelte:window onscroll={track} onresize={track} onkeydown={onKey} />

<SiteHeader crumbs={[{ label: heading }]} />

{#if bar}
	<div class="sticky">
		<div class="layout bar-row" style:--gutter-w={`${gutterW}px`}>
			<div class="page-col">
				<UseBar label={declLabel(bar.name)} groups={bar.groups} onClose={() => view.letGo()}>
					{#snippet head()}<Name name={declLabel(bar.name)} />{/snippet}
				</UseBar>
			</div>
		</div>
	</div>
{/if}

<div
	class="layout"
	style:--gutter-w={`${gutterW}px`}
	style:--far-w={!phone.current && far.lanes ? `${far.lanes * 2 + 4}px` : '0px'}
>
	<main class="page-col">
		<header>
			<h1>{heading}</h1>
			{#if book}
				<p class="book">
					<a href="{resolve('/old')}#book-{book.book}">{book.bookTitle}</a>, {WORDS.book.by(
						book.authors
					)}
					{#if book.other}
						<span class="dot">·</span>
						<a href={resolve('/read/[file]', { file: book.other })}>
							{book.part === 'text' ? WORDS.book.solutionsFile : WORDS.book.textOf}
						</a>
					{/if}
				</p>
			{/if}
			<!-- a separator is not drawn where the line breaks (defect 57): each item's dot
			     sits in the room the list gives up at its left, cut off at a line's start -->
			<p class="path">
				<span class="seps">
					<span><code>{data.path}</code></span>
					{#if data.credit?.authors.length}<span>{WORDS.book.byAll(data.credit.authors)}</span>{/if}
					{#if data.credit?.licence}<span>{WORDS.book.licenceOf(data.credit.licence)}</span>{/if}
					<span>Lean {s.leanVersion}</span>
					{#if prefix}<span><code class="namespace">{WORDS.namespace} {prefix}</code></span>{/if}
					{#if exercises}<span class="exercises">{WORDS.exercises(exercises)}</span>{/if}
				</span>
			</p>
		</header>

		{#if s.moduleDoc}
			<div class="opening">
				<AuthorWords
					text={s.moduleDoc}
					label={WORDS.moduleDoc}
					headingsOnly={view.density === 'outline'}
				/>
			</div>
		{/if}

		{#if s.notations.length}
			<p class="notations">
				<span class="cast-title">{WORDS.defn.heads.notation}</span>
				<span class="nt-list">
					{#each s.notations as nt (nt.name)}<a
							href={resolve('/read/[file]/[decl]', { file: s.file, decl: nt.name })}
						>
							<code data-box="chip">{nt.text}</code>
						</a>{/each}
				</span>
			</p>
		{/if}

		<div class="density">
			<!-- one joined control, as the board's "by object / in order" (app.css, data-joined) -->
			<span
				role="radiogroup"
				aria-label={WORDS.density}
				data-box="control"
				data-size="small"
				data-joined
			>
				{#each ['outline', 'full'] as const as d (d)}<button
						role="radio"
						data-segment
						aria-checked={view.density === d}
						onclick={() => (view.density = d)}
					>
						{d === 'full' ? WORDS.full : WORDS.outline}
					</button>{/each}
			</span>
		</div>

		<div class={['spine', view.density]}>
			{#if gutter.strands.length}
				<ThreadGutter
					strands={gutter.strands}
					lanes={gutter.lanes}
					visible={ids}
					host={view}
					{ringHref}
					{dotTitle}
				/>
			{/if}
			<ol class="decls">
				{#each s.decls as d, i (d.name)}
					{@const n = splitName(d.name)}
					{@const rn = rowName(d.name, prefix)}
					{@const below = usedBelow(d.name)}

					{@const href = declHref(i)}
					{@const ex = exerciseOf(book, d.name, d.sorry)}
					{@const r = resultAt.get(d.name)}
					{@const c = r ? undefined : castAt.get(d.name)}
					{@const glow = castGlow.get(i)}
					{@const parts = w.decls[i]?.parts ?? []}
					{#each d.sections as sec, k (k)}
						{#if view.density === 'full' || /^\s*#/m.test(sec)}
							<li class="section">
								<AuthorWords
									text={sec}
									label={WORDS.moduleDoc}
									namespaces={namespacesOf(d.name)}
									headingsOnly={view.density === 'outline'}
								/>
							</li>
						{/if}
					{/each}
					<!-- pointing at or focusing a definition's row lights the later rows that mention it -->
					<li
						onmouseenter={c ? () => (view.castHover = c.name) : undefined}
						onmouseleave={c
							? () => {
									if (view.castHover === c.name) view.castHover = null;
								}
							: undefined}
						onfocusin={c ? () => (view.castHover = c.name) : undefined}
						onfocusout={c
							? () => {
									if (view.castHover === c.name) view.castHover = null;
								}
							: undefined}
						class={[
							'decl',
							glow,
							useGlow.has(i) && 'used',
							r && view.lit.has(r.name) && 'lit-source'
						]}
						data-row="d{i}"
						data-texture
					>
						<span class="node" aria-hidden="true"></span>
						<span class="head">
							<span class="kind"><KindSign sign={d.sign} />{d.kind}</span>
							{#if ex.exercise}<span class="exercise">{WORDS.exercise}</span>{/if}
							<a class="name" {href}>
								<span class={['ns', prefix && 'inner']}><Name name={rn.ns} /></span><Name
									name={rn.last}
								/>
							</a>
							{#if view.density === 'outline'}
								<span class="one-line"><Formula f={{ text: d.statement }} clip /></span>
							{/if}
							<!-- only what is used says so: the same sign on every line says nothing (defect 55) -->
							{#if r && r.uses.length}
								<button
									data-box="control"
									data-size="small"
									class={['uses', view.fact === r.name && 'on']}
									aria-pressed={view.fact === r.name}
									onclick={() => view.selectFact(r.name)}
									onmouseenter={() => (view.hoverFact = r.name)}
									onmouseleave={() => {
										if (view.hoverFact === r.name) view.hoverFact = null;
									}}
									title={below?.split || undefined}
								>
									{WORDS.usedBelow(r.uses.length)}
								</button>
							{:else if c && below?.n}
								<button
									data-box="control"
									data-size="small"
									class={['uses', view.castSel === c.name && 'on']}
									aria-pressed={view.castSel === c.name}
									title={below.split || undefined}
									onclick={() => view.selectCast(c.name)}
								>
									{WORDS.usedBelow(below.n)}
								</button>
							{/if}
							<span class="line">line {d.firstLine}</span>
						</span>
						{#if view.density === 'full'}
							{#if d.docstring}
								<AuthorWords
									text={d.docstring}
									label={WORDS.fromSource}
									namespaces={namespacesOf(d.name)}
								/>
							{/if}
							{#if d.sign === 'theorem' || d.sign === 'example'}
								<div class="stmt"><Shape statement={d.statement} skeleton={d.skeleton} /></div>
							{:else}
								<!-- not a statement: its type, as Lean prints it, without the words of one -->
								<div class="stmt type"><Formula f={{ text: d.statement }} /></div>
							{/if}
							{#if d.cases}
								<div class="view"><CasesTable table={d.cases} name={n.last} small /></div>
							{:else if d.forms}
								<div class="view">
									<Forms
										forms={d.forms}
										name={n.last}
										small
										href={(full: string) =>
											resolve('/read/[file]/[decl]', { file: s.file, decl: full })}
									/>
								</div>
							{/if}
							{#if d.mode !== 'none' && (d.sign === 'theorem' || d.sign === 'example')}
								<a class="proof" {href}>
									{WORDS.bodyOf(d.kind)}, <span title={WORDS.stepDef}>{WORDS.steps(d.steps)}</span>
								</a>
							{:else if RESULT_KINDS.has(d.kind)}
								<!-- the words are for a theorem; a type or a definition without steps says nothing here -->
								<a class="proof" {href}>{WORDS.noStepsRecorded}</a>
							{/if}
						{/if}
						{#if view.density === 'full' && parts.length}
							<details class="parts">
								<summary>
									{d.adds
										? WORDS.defn.leanAdds(d.adds)
										: WORDS.parts(partGroups(parts).map(([k, ps]) => [k, ps.length]))}
								</summary>
								<ul>
									{#each partGroups(parts) as [kind, ps] (kind)}
										<li>
											<span class="part-kind">{kind}</span>
											{#each ps as p (p.name)}
												<a href={resolve('/read/[file]/[decl]', { file: s.file, decl: p.name })}>
													<Name name={partLabel(d.name, p.name)} />
												</a>
											{/each}
										</li>
									{/each}
								</ul>
							</details>
						{/if}
						{#if ex.solution}
							<a
								class="pair"
								href={resolve('/read/[file]/[decl]', {
									file: ex.solution.file,
									decl: ex.solution.decl
								})}
							>
								{WORDS.solutionFromBook}
							</a>
						{/if}
						{#each ex.solves as x (x.decl)}
							<span class="pair">
								{WORDS.solves}
								<a href={resolve('/read/[file]/[decl]', { file: x.file, decl: x.decl })}>
									<Name name={declLabel(x.decl)} />
								</a>
								{WORDS.solvesIn}
							</span>
						{/each}
					</li>
				{/each}
			</ol>
		</div>
	</main>

	<div class="strip-col">
		<!-- a file of one or two declarations is its own overview: no strip (defects 56, 73) -->
		<div class="strip-box">
			{#if blocks.length > 2}<FileStrip
					{blocks}
					strands={phone.current ? [] : far.strands}
					lanes={phone.current ? 0 : far.lanes}
					lit={view.lit}
					glow={stripGlow}
					window={view.window}
					onJump={(i: number) => jump(i)}
					onFact={(id: string | null, hover: boolean) => {
						if (hover) view.hoverFact = id;
						else if (id) view.selectFact(id);
					}}
				/>{/if}
		</div>
	</div>
</div>

<style>
	/* set on the layout and read by it alone: not inherited, so a change restyles only the layout box */
	@property --gutter-w {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}
	@property --far-w {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}
	@property --strip-w {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}
	.layout {
		--strip-w: calc(2.75rem + var(--far-w, 0px));
		display: grid;
		grid-template-columns: minmax(0, 50rem) var(--strip-w);
		column-gap: 2.5rem;
		justify-content: center;
		padding: 0 1.5rem 0 max(1.5rem, calc(var(--gutter-w, 0px) + 1.25rem));
	}
	.page-col {
		grid-column: 1;
		min-width: 0;
	}
	main {
		padding: 3rem 0 5rem;
	}
	.sticky {
		position: sticky;
		top: 0;
		z-index: 10;
		background: color-mix(in srgb, var(--paper) 94%, transparent);
		backdrop-filter: blur(6px);
		border-bottom: 1px solid var(--hairline);
	}
	.bar-row {
		padding-top: 0.2rem;
	}
	.strip-col {
		grid-column: 2;
	}
	.strip-box {
		position: sticky;
		top: 4.25rem;
		height: calc(100vh - 5.25rem);
		/* never taller than what it maps: the column beside the file's page (defect 73) */
		max-height: calc(100% - 3rem);
		margin-top: 3rem;
	}
	h1 {
		margin: 0;
		font-family: var(--serif);
		font-weight: 400;
		font-size: 2.4rem;
	}
	.path {
		margin: 0.4rem 0 2rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
	}
	.path {
		overflow: hidden;
	}
	.seps {
		display: flex;
		flex-wrap: wrap;
		margin-left: -1.2rem;
	}
	/* an item that wraps keeps its further lines clear of the cut-off room */
	.seps > * {
		position: relative;
		min-width: 0;
		padding-left: 1.2rem;
	}
	.seps > ::before {
		content: '·';
		position: absolute;
		left: 0;
		width: 1.2rem;
		text-align: center;
		color: var(--hairline-strong);
	}
	.path code {
		font-family: var(--mono);
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.3rem;
	}
	.opening {
		margin: 0 0 2rem;
		max-width: 40rem;
	}

	/* a label before a list of chips (the file's notations) */
	.cast-title {
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}

	.density {
		display: flex;
		justify-content: flex-end;
		margin: 0 0 0.5rem;
	}

	.spine {
		position: relative;
	}
	.decls {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--hairline);
	}
	.decls li {
		border-bottom: 1px solid var(--hairline);
	}
	.section {
		padding: 1.6rem 0 1.2rem;
		max-width: 40rem;
	}
	.outline .section {
		padding: 0.9rem 0 0.4rem;
	}
	.decl {
		position: relative;
		display: grid;
		gap: 0.6rem;
		padding: 1.2rem 0.25rem 1.25rem;
		color: var(--ink);
		transition: background 150ms ease;
	}
	.outline .decl {
		padding: 0.35rem 0.25rem;
	}
	/* where the gutter's marks sit: the middle of the head line */
	.node {
		position: absolute;
		left: 0;
		top: 1.2rem;
		height: 1.6rem;
		width: 0;
	}
	.outline .node {
		top: 0.35rem;
	}
	.decl.self {
		background: var(--gold-bg);
	}
	.decl.about {
		box-shadow: inset 3px 0 0 var(--gold-line);
		background: color-mix(in srgb, var(--gold-bg) 45%, transparent);
	}
	.decl.proof {
		box-shadow: inset 3px 0 0 var(--gold-line);
	}
	.decl.used,
	.decl.lit-source {
		background: color-mix(in srgb, var(--gold-bg) 35%, transparent);
	}
	.decl > :global(.words) {
		max-width: 40rem;
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		min-width: 0;
		min-height: 1.6rem;
	}
	.kind {
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
		flex: none;
	}
	.outline .kind {
		width: 6.6rem;
	}
	/* the label, and its entries in a column of their own: a wrapped entry hangs under the first */
	.notations {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: baseline;
		column-gap: 0.75rem;
		margin: 0 0 1.25rem;
	}
	.nt-list {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.4rem 0.5rem;
		min-width: 0;
	}
	.nt-list a {
		max-width: 100%;
	}
	.notations a {
		text-decoration: none;
		color: var(--ink);
	}
	.notations a:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 3px;
	}

	.view {
		min-width: 0;
	}
	.stmt.type {
		font-family: var(--serif);
		font-size: 1.1rem;
		line-height: 1.55;
		color: var(--ink-2);
	}
	.name {
		font-family: var(--serif);
		font-size: 1.2rem;
		min-width: 0;
		color: var(--ink);
		text-decoration: none;
		flex: none;
		max-width: 60%;
		overflow-wrap: anywhere;
	}
	.outline .name {
		font-size: 1.05rem;
	}
	.name:hover {
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 4px;
	}
	.ns {
		color: var(--ink-3);
	}
	/* the statement on one line, fading where the line ends */
	.one-line {
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		color: var(--ink-2);
		mask-image: linear-gradient(to right, black calc(100% - 3rem), transparent);
	}
	.one-line :global(.clip) {
		text-overflow: clip;
		max-width: none;
	}
	.uses {
		margin-left: auto;
		flex: none;
		border: var(--line) solid transparent;
		background: none;
		font-size: 0.78rem;
		color: var(--teal);
		cursor: pointer;
	}
	.uses:hover,
	.uses.on {
		border-color: var(--hairline-strong);
	}
	.outline .uses {
		margin-left: 0;
	}
	.line {
		margin-left: auto;
		flex: none;
		min-width: 4.2rem;
		text-align: right;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
	}
	.uses + .line {
		margin-left: 0;
	}
	.stmt {
		min-width: 0;
	}
	.book {
		margin: 0.5rem 0 0;
		font-family: var(--serif);
		font-size: 1.05rem;
		color: var(--ink-2);
	}
	.book a {
		color: var(--ink);
	}
	.exercises {
		color: var(--gold-ink);
	}
	.exercise {
		flex: none;
		padding: 0 0.4rem;
		border-radius: 3px;
		background: var(--gold-bg);
		color: var(--gold-ink);
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.04em;
	}
	.pair {
		justify-self: start;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.pair a {
		color: var(--ink);
		font-family: var(--serif);
	}
	.parts {
		justify-self: start;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.parts summary {
		cursor: pointer;
		width: fit-content;
	}
	.parts ul {
		list-style: none;
		margin: 0.4rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.3rem;
	}
	.parts li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.2rem 0.7rem;
	}
	.part-kind {
		min-width: 6.5rem;
		font-size: 0.68rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.parts a {
		font-family: var(--mono);
		font-size: 0.8rem;
		color: var(--ink);
	}
	.proof {
		justify-self: start;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	@media (max-width: 600px) {
		.layout {
			--strip-w: calc(1rem + var(--far-w, 0px));
			column-gap: 0.6rem;
			padding: 0 0.5rem 0 max(1rem, calc(var(--gutter-w, 0px) + 0.4rem));
		}
		main {
			padding-top: 2rem;
		}
		h1 {
			font-size: 1.8rem;
		}
		.line {
			display: none;
		}
		.outline .kind {
			width: auto;
		}
		/* the namespace is the file's; on a phone the outline keeps the last part */
		.outline .ns:not(.inner) {
			display: none;
		}
		/* a long name and its "used in" do not fit one line on a phone: the button goes under it */
		.head {
			flex-wrap: wrap;
			row-gap: 0;
		}
		.name {
			flex: 0 1 auto;
			max-width: none;
		}
		.outline .one-line {
			flex-basis: 100%;
		}
		.uses {
			margin-left: auto;
		}
		.strip-box {
			margin-top: 2rem;
			max-height: calc(100% - 2rem);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.decl {
			transition: none;
		}
	}
</style>
