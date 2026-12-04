<script lang="ts">
	import { tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import { resolve } from '$app/paths';
	import { afterNavigate, beforeNavigate, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import {
		WORDS,
		tacticsByMove,
		addressOf,
		allRows,
		commentsOf,
		planOf,
		namespacesOf,
		termIndex,
		rowAtAddress,
		lineAtAddress,
		stateAddress,
		weave,
		signOf,
		notationText,
		casesOf,
		formsOf,
		inThisFile,
		foldDecls,
		type FactLine,
		type FindEntry,
		type Row
	} from '#lib/derive/index.js';
	import AuthorWords from '#lib/ui/AuthorWords.svelte';
	import Board from '#lib/ui/Board.svelte';
	import DeckCard from '#lib/ui/DeckCard.svelte';
	import FactBar from '#lib/ui/FactBar.svelte';
	import UseBar from '#lib/ui/UseBar.svelte';
	import type { UseGroup } from '#lib/ui/uses.js';
	import Find from '#lib/ui/Find.svelte';
	import ThreadGutter from '#lib/ui/ThreadGutter.svelte';
	import { setNames, setPieces, setReader, type DefnCard } from '#lib/ui/context.js';
	import { lens } from '#lib/ui/lens.svelte.js';
	import Formula from '#lib/ui/Formula.svelte';
	import KeysDialog from '#lib/ui/KeysDialog.svelte';
	import LeanDrawer from '#lib/ui/LeanDrawer.svelte';
	import Mark from '#lib/ui/Mark.svelte';
	import Name from '#lib/ui/Name.svelte';
	import ProofRow from '#lib/ui/ProofRow.svelte';
	import Shape from '#lib/ui/Shape.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import Stage from '#lib/ui/Stage.svelte';
	import StillToShow from '#lib/ui/StillToShow.svelte';
	import { stageNeverDraws, stagesAfter } from '#lib/derive/stage/replay.js';
	import { stageLook } from '#lib/derive/stage/index.js';
	import Strip from '#lib/ui/Strip.svelte';
	import Tower from '#lib/ui/Tower.svelte';
	import ExerciseNote from '#lib/ui/ExerciseNote.svelte';
	import NotProof from '#lib/ui/defn/NotProof.svelte';
	import InThisFile from '#lib/ui/defn/InThisFile.svelte';
	import { exerciseOf } from '#lib/data/book.js';
	import { setExercise } from '#lib/ui/context.js';
	import {
		binderText,
		declLabel,
		factText,
		plural,
		rowName,
		sharedPrefix,
		splitName
	} from '#lib/ui/format.js';
	import { Reader, type Item } from '#lib/ui/reader.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const model = $derived(data.model);
	/** What the declaration is, by the data: a proof's page, or one for Lean that is not a proof. */
	const sign = $derived(signOf(data.data, data.model.decl));
	const proofPage = $derived(sign === 'theorem' || sign === 'example');
	/** A proof with steps: the board, the strip, find, threads and the stage are for it alone. */
	const proofy = $derived(proofPage && data.model.mode !== 'none');
	/** Steps a definition has (its `decreasing_by`, tactics), drawn as rows without a board. */
	const defnRows = $derived(!proofPage && data.model.mode === 'tactic');
	/** Where a declaration that is not a proof stands in its file: beside it from 1100 px, under it below. */
	const inFile = $derived(proofPage ? null : inThisFile(data.data, data.model.decl));
	const twoCols = new MediaQuery('min-width: 1100px');
	const reader = $derived(new Reader(data.model));
	setReader({
		get current() {
			return reader;
		}
	});
	const termTexts = $derived(termIndex(data.data));
	setPieces({
		terms: (text) => termTexts.get(text),
		hyp: (id) => data.data.hyps[id],
		pointVar: (v) => reader.pointVar(v),
		get pointed() {
			return reader.pointed;
		}
	});
	/** The file's own declarations (not this one): a name card leads to their pages. */
	const declaredHere = $derived(
		new Map(
			data.data.declarations
				.filter((d) => d.name !== data.model.decl.name)
				.map((d) => [
					d.name,
					{
						kind: d.kind,
						line: d.range[0],
						href: resolve('/read/[file]/[decl]', { file: data.file, decl: d.name })
					}
				])
		)
	);
	/** The constants table, and the file's own declarations it does not list (their cards in "In this file"). */
	const named = $derived.by(() => {
		const out = { ...data.data.constants };
		for (const d of data.data.declarations)
			if (!out[d.name] && declLabel(d.name) === d.name)
				out[d.name] = { type: d.type, binders: [], kind: d.kind, doc: d.doc };
		return out;
	});
	setNames({
		get current() {
			return named;
		},
		get namespaces() {
			return namespacesOf(data.model.decl.name);
		},
		here: (full: string) => declaredHere.get(full) ?? null,
		view: (full: string): DefnCard | null => {
			const d = data.data.declarations.find((x) => x.name === full);
			if (!d) return null;
			const s = signOf(data.data, d);
			const last = splitName(full).last;
			// what Lean did not check is never drawn as done: no table for a definition left with sorry
			if (d.sorry === true && s !== 'theorem' && s !== 'example')
				return { k: 'sorry', exercise: exerciseOf(data.book, full, true).exercise };
			if (s === 'cases') {
				const table = casesOf(data.data, d);
				return table ? { k: 'cases', table, name: last } : null;
			}
			if (s === 'type' || s === 'record' || s === 'class') {
				const forms = formsOf(data.data, d);
				return forms ? { k: 'forms', forms, name: last } : null;
			}
			return null;
		}
	});
	const exercise = $derived(exerciseOf(data.book, model.decl.name, model.decl.sorry === true));
	setExercise({
		get current() {
			return exercise;
		}
	});
	const name = $derived(splitName(model.decl.name));
	/** A notation is named by its command as written, never by Lean's generated name. */
	const commandOf = (full: string) => {
		const d = data.data.declarations.find((x) => x.name === full);
		return d ? notationText(data.data, d) : null;
	};
	const command = $derived(notationText(data.data, model.decl));
	const prevCmd = $derived(data.prev ? commandOf(data.prev) : null);
	/** The neighbours are named as the file's rows name them: without the file's shared namespace. */
	const prefix = $derived(sharedPrefix(foldDecls(data.data.declarations).tops.map((d) => d.name)));
	const nextCmd = $derived(data.next ? commandOf(data.next) : null);
	const comments = $derived(commentsOf(model));
	/** The author's comment before the first step: the plan, at the head of the rows. */
	const plan = $derived(planOf(model));
	const given = $derived(model.given);
	const GIVEN_CAP = 6;
	let givenAll = $state(false);
	let asLean = $state(false);

	/** Wide screens put the board beside the page; narrower ones give it a sheet. */
	const wide = new MediaQuery('min-width: 1180px');
	/** Below 900 px the gutter shows only the selected or pinned threads. */
	const roomy = new MediaQuery('min-width: 900px');

	/**
	 * The stage's band over the rows: the board's selected goal, the
	 * statement's picture before any row is selected. Below 1180 px it starts
	 * folded to its one-line head (the board's sheet has the stage too).
	 */
	const bandStage = $derived.by(() => {
		if (!lens.stage || !proofy) return null;
		// a proof whose stage has nothing at any row shows no band
		if (stageNeverDraws(reader.model)) return null;
		const g = reader.goal;
		if (!g) return null;
		const typed = [...g.objects, ...g.facts, { type: g.target }].some(
			(l) => (l.type.terms?.length ?? 0) > 0
		);
		return typed
			? (stagesAfter(reader.model, reader.board.row, reader.board.at?.state).get(g.key) ?? null)
			: null;
	});
	/** How much of the band shows (`stageLook`), and whether it is folded. */
	const bandLook = $derived(bandStage ? stageLook(bandStage) : 'none');
	/** Below 1180 px the band is folded until opened here, whatever the lens says. */
	let openNarrow = $state(false);
	const bandFolded = $derived(wide.current ? lens.stageFolded : !openNarrow);
	const bandLine = $derived(bandLook === 'line' || bandFolded);
	/** The sticky bar's height: the band sticks right under it. */
	let barH = $state(0);
	/** The band's height: rows scrolled to stop below it. */
	let bandH = $state(0);
	/**
	 * The proof's own map is drawn only when the proof is longer than the window (defect 82).
	 * Until the proof is measured it is drawn unseen: drawing it later, in a second pass, made
	 * the page's first draw 15% slower.
	 */
	let spineH = $state(0);
	const mapped = $derived(!spineH || spineH > (innerHeight.current ?? Infinity));
	/** How far below the window's top a row is brought into view: under the bar and the stage's band. */
	const above = $derived(
		barH + (bandStage && bandLook !== 'none' && (wide.current || !bandLine) ? bandH : 0) + 16
	);
	// on the scrolling root, not as a property every row inherits: set on the spine, each change of
	// the bar's height had the browser work out every row's style again
	$effect(() => {
		const root = document.documentElement;
		root.style.scrollPaddingTop = `${above}px`;
		return () => root.style.removeProperty('scroll-padding-top');
	});

	const drawerRange = $derived(reader.selectedRow?.range ?? null);
	const conclusion = $derived(model.conclusion ?? model.statement);

	/** Threads lens: only offered when the proof has facts to draw. */
	const hasThreads = $derived(proofy && reader.threads.list.length > 0);
	const threadsOn = $derived(lens.threads && hasThreads);
	const only = $derived.by(() => {
		if (roomy.current) return undefined;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const s = new Set(reader.pins);
		if (reader.fact) s.add(reader.fact);
		return s;
	});
	const gutter = $derived(
		threadsOn ? weave(model, reader.threads, reader.visible, only) : { strands: [], lanes: 0 }
	);
	/** The strip's threads column; not on phones, where the strip is a sliver. */
	const phone = new MediaQuery('max-width: 600px');
	const far = $derived(
		threadsOn && !phone.current ? weave(model, reader.threads, allRows(model)) : null
	);
	const gutterW = $derived(gutter.lanes ? gutter.lanes * (gutter.lanes > 16 ? 5 : 7) + 36 : 0);

	$effect(() => {
		const r = reader;
		lens.load();
		requestAnimationFrame(() => {
			r.ready = true;
			track();
			const uses = new URLSearchParams(location.search).get('uses');
			if (uses) r.showUses(uses);
			openAddress(r);
		});
	});

	/**
	 * Going back returns to the place one left (polish.md, round 3): where the
	 * selected row stood in the window, or how far the page was scrolled, kept
	 * per page and address when leaving it.
	 */
	const placeKey = (at: URL | Location = location) => `vlean.place:${at.pathname}`;
	let cameBack = false;
	beforeNavigate(({ from }) => {
		// on going back the address has already changed: the place is the page's being left
		if (!from) return;
		const sel = reader.selectedRow;
		const el = sel ? rowEl(sel.id) : null;
		const hash = el ? `#${addressOf(sel!)}` : '';
		const place = el ? { hash, row: el.getBoundingClientRect().top } : { hash, y: scrollY };
		try {
			sessionStorage.setItem(placeKey(from.url), JSON.stringify(place));
		} catch {
			// no storage: going back scrolls to the step as a link does
		}
	});
	afterNavigate(({ type }) => {
		cameBack = type === 'popstate';
	});
	type Place = { hash: string; row?: number; y?: number };
	function savedPlace(): Place | null {
		try {
			const p = JSON.parse(sessionStorage.getItem(placeKey()) ?? 'null') as Place | null;
			return p && p.hash === location.hash ? p : null;
		} catch {
			return null;
		}
	}

	/** Opening a URL with `#L<line>.<column>` selects that step, unfolds to it and scrolls to it. */
	function openAddress(r: Reader) {
		const hash = location.hash.slice(1);
		const back = cameBack ? savedPlace() : null;
		if (!hash) {
			if (back?.y !== undefined) window.scrollTo({ top: back.y });
			return;
		}
		const row = rowAtAddress(r.model, hash);
		if (row && back?.row !== undefined) {
			const top = back.row;
			r.reveal(row.id);
			r.select(row.id);
			void tick().then(() => {
				const el = rowEl(row.id);
				if (el) window.scrollBy({ top: el.getBoundingClientRect().top - top });
				el?.focus({ preventScroll: true });
				track();
			});
			return;
		}
		if (row) {
			void jump(row.id, false);
			return;
		}
		// an address inside a row's brackets: the row, at that line of its chain
		const at = lineAtAddress(r.model, hash);
		if (at) {
			r.reveal(at.row.id);
			r.selectLine(at.row.id, at.ref);
			void tick().then(() => {
				const el = document.querySelector(
					`[data-row="${CSS.escape(at.row.id)}"] [data-chain-line="${at.ref.line}"]`
				);
				el?.scrollIntoView({ block: 'center' });
				rowEl(at.row.id)?.focus({ preventScroll: true });
				track();
			});
		}
	}

	/** The selected step's address, kept in the URL: the row's, or the selected line's inside it. */
	function setAddress(row: Row | null) {
		const st = row && row === reader.selectedRow ? reader.lineState : null;
		const a = st ? stateAddress(model, st) : row ? addressOf(row) : null;
		const href = `${location.pathname}${location.search}${a ? `#${a}` : ''}`;
		if (href === `${location.pathname}${location.search}${location.hash}`) return;
		try {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the current page; only its hash changes
			void replaceState(href, page.state);
		} catch {
			// before the router is ready: the address will be set on the next selection
		}
	}

	// a line picked with the pointer: the address follows
	$effect(() => {
		if (reader.line) setAddress(reader.selectedRow);
	});

	function selectRow(id: string | null) {
		reader.select(id);
		setAddress(reader.selectedRow);
	}

	function goFind(e: FindEntry) {
		reader.finding = false;
		if (e.thread) reader.fact = e.thread;
		if (e.row) void jump(e.row);
		else window.scrollTo({ top: 0 });
	}

	let frame = 0;
	function track() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			const limit = Math.max(64, barH + bandH);
			const rows = document.querySelectorAll<HTMLElement>('[data-row]');
			let top: string | null = null;
			let last: string | null = null;
			for (const el of rows) {
				const b = el.getBoundingClientRect();
				if (b.bottom > limit && b.top < window.innerHeight) {
					top ??= el.dataset.row ?? null;
					last = el.dataset.row ?? null;
				}
			}
			reader.topmost = top;
			reader.window = top && last ? [top, last] : null;
		});
	}

	function rowEl(id: string) {
		return document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
	}

	async function jump(id: string | null, address = true) {
		if (id === null) {
			selectRow(null);
			window.scrollTo({ top: 0 });
			return;
		}
		reader.reveal(id);
		if (address) selectRow(id);
		else reader.select(id);
		await tick();
		const el = rowEl(id);
		el?.scrollIntoView({ block: 'center' });
		el?.focus({ preventScroll: true });
		track();
	}

	async function follow(id: string | null) {
		if (!id) return;
		setAddress(reader.selectedRow);
		await tick();
		const el = rowEl(id);
		el?.focus({ preventScroll: true });
		el?.scrollIntoView({ block: 'nearest' });
		track();
	}

	function onKey(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && proofy) {
			e.preventDefault();
			reader.finding = !reader.finding;
			return;
		}
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const t = e.target as HTMLElement;
		if (t.closest('input, textarea, select, [contenteditable], [role="slider"]')) return;
		const onButton = !!t.closest('button');
		switch (e.key) {
			case 'ArrowDown':
			case 'j':
				e.preventDefault();
				void follow(reader.step(1));
				break;
			case 'ArrowUp':
			case 'k':
				e.preventDefault();
				void follow(reader.step(-1));
				break;
			case 'ArrowRight':
				e.preventDefault();
				void follow(reader.right());
				break;
			case 'ArrowLeft':
				e.preventDefault();
				void follow(reader.left());
				break;
			case 'Enter':
				if (onButton || !reader.selectedRow || t.closest('[data-row]')) return;
				e.preventDefault();
				if (reader.selectedRow.children.length) reader.toggle(reader.selectedRow.id);
				break;
			case 'l':
				lens.toggle('lean');
				break;
			case 't':
				if (hasThreads) lens.toggle('threads');
				break;
			case 'm':
				lens.toggle('typeset');
				break;
			case 's':
				lens.toggle('stage');
				break;
			case '/':
				if (!proofy) break;
				e.preventDefault();
				reader.finding = true;
				break;
			case '?':
				reader.keys = !reader.keys;
				break;
			case 'Escape':
				if (reader.keys) reader.keys = false;
				else if (reader.sheet) reader.sheet = false;
				else if (reader.line) {
					reader.line = null;
					setAddress(reader.selectedRow);
				} else if (reader.letGo()) break;
				else if (lens.lean) lens.toggle('lean');
				else selectRow(null);
				break;
		}
	}

	/** The uses of a result of the file, followed from the file's page: where they are, by kind. */
	const usesBar = $derived.by((): UseGroup[] | null => {
		const u = reader.uses;
		if (!u) return null;
		const place = (x: { row: string }, kind?: 'silent' | 'name-only') => ({
			label: String(model.byId.get(x.row)?.range?.[0] ?? '?'),
			kind,
			onclick: () => void jump(x.row)
		});
		const named = u.uses.filter((x) => x.inTerm && x.named);
		const silent = u.uses.filter((x) => x.inTerm && !x.named);
		const nameOnly = u.uses.filter((x) => !x.inTerm);
		const groups: UseGroup[] = [];
		if (named.length) groups.push({ word: WORDS.usedAt, places: named.map((x) => place(x)) });
		if (silent.length)
			groups.push({
				word: WORDS.silentAt(silent.length),
				places: silent.map((x) => place(x, 'silent'))
			});
		if (nameOnly.length)
			groups.push({
				word: WORDS.namedNotInTermAt,
				places: nameOnly.map((x) => place(x, 'name-only'))
			});
		if (!groups.length) groups.push({ word: WORDS.notInProof });
		return groups;
	});

	const factsShown = $derived(
		given ? (givenAll ? given.facts : given.facts.slice(0, GIVEN_CAP)) : ([] as FactLine[])
	);

	function sideOpen(row: Row) {
		return (row.side ?? []).some((s) => reader.open.has(s.id));
	}
	function members(row: Row): Row[] {
		return (row.same?.members ?? []).flatMap((id) => model.byId.get(id) ?? []);
	}
</script>

<svelte:head>
	<title>{command ?? name.last} · vlean</title>
</svelte:head>

<svelte:window onscroll={track} onresize={track} onkeydown={onKey} />

{#snippet spine()}
	<div
		class="spine"
		role="tree"
		aria-label={proofPage ? 'Proof' : WORDS.defn.stepsLabel}
		bind:clientHeight={spineH}
	>
		{#if threadsOn && gutter.strands.length}
			<ThreadGutter strands={gutter.strands} lanes={gutter.lanes} visible={reader.visible} />
		{/if}
		{#each reader.items as item (item.row.id)}
			{@render rowView(item, 0)}
		{/each}
	</div>
{/snippet}

{#snippet rowView(item: Item, base: number)}
	{@const row = item.row}
	{#if row.same && !reader.decks.has(row.same.lead)}
		<DeckCard
			lead={row}
			members={members(row)}
			selected={reader.selected === row.id}
			onSelect={(id: string) => selectRow(reader.selected === id ? null : id)}
			onExpand={(lead: string) => reader.toggleDeck(lead)}
		/>
	{:else}
		<ProofRow
			{row}
			{base}
			animate={reader.ready}
			open={reader.open.has(row.id)}
			selected={reader.selected === row.id}
			leanShown={reader.leanShown.has(row.id)}
			sideOpen={sideOpen(row)}
			onToggle={(id: string) => reader.toggle(id)}
			onSelect={(id: string) => selectRow(reader.selected === id ? null : id)}
			onLean={(id: string) => reader.toggleLean(id)}
			onSide={(r: Row) => reader.toggleSide(r)}
			words={comments.get(row.id)}
		>
			{#snippet side()}
				{#each item.side as inner (inner.row.id)}
					{@render rowView(inner, row.depth + 1)}
				{/each}
			{/snippet}
		</ProofRow>
	{/if}
{/snippet}

<SiteHeader
	crumbs={[
		{ label: data.title ?? data.file, href: resolve('/read/[file]', { file: data.file }) },
		command
			? { label: command, mono: true }
			: { label: declLabel(model.decl.name), mono: declLabel(model.decl.name) === model.decl.name }
	]}
>
	{#snippet actions()}
		{#if proofy}
			<button
				class="find-button"
				data-box="control"
				data-size={phone.current ? 'small' : undefined}
				data-icon={phone.current ? '' : undefined}
				onclick={() => (reader.finding = true)}
				title="Find (/)"
			>
				<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
					<circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.5" /><path
						d="M10.5 10.5 14 14"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
					/>
				</svg>
				<span class="find-label">{WORDS.find}</span>
				<kbd data-box="chip">/</kbd>
			</button>
		{/if}
		<span class="lenses" role="group" aria-label="Lenses">
			{#if hasThreads}
				<button
					class={['head-button', 'lens', threadsOn && 'on']}
					data-box="control"
					data-size={phone.current ? 'small' : undefined}
					aria-pressed={threadsOn}
					title="Threads (t)"
					onclick={() => lens.toggle('threads')}
				>
					<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
						<path
							d="M4 2v12M8 4v10M12 2v8"
							stroke="currentColor"
							stroke-width="1.4"
							stroke-linecap="round"
						/><circle cx="4" cy="2.5" r="1.6" fill="currentColor" /><circle
							cx="8"
							cy="9"
							r="1.6"
							fill="var(--surface)"
							stroke="currentColor"
							stroke-width="1.2"
						/>
					</svg>
					{WORDS.threads}
				</button>
			{/if}
			<button
				class={['head-button', 'lens', lens.typeset && 'on']}
				data-box="control"
				data-size={phone.current ? 'small' : undefined}
				aria-pressed={lens.typeset}
				title="Typeset formulas (m)"
				onclick={() => lens.toggle('typeset')}
			>
				{WORDS.typeset}
			</button>
			{#if proofy}<button
					class={['head-button', 'lens', lens.stage && 'on']}
					data-box="control"
					data-size={phone.current ? 'small' : undefined}
					aria-pressed={lens.stage}
					title="Stage (s)"
					onclick={() => lens.toggle('stage')}
				>
					{WORDS.stage}
				</button>{/if}
			<button
				class={['head-button', 'lens', lens.lean && 'on']}
				data-box="control"
				data-size={phone.current ? 'small' : undefined}
				aria-pressed={lens.lean}
				title="Lean source (l)"
				onclick={() => lens.toggle('lean')}
			>
				{WORDS.lean}
			</button>
		</span>
		<button
			class={['head-button', reader.keys && 'on']}
			data-box="control"
			data-size={phone.current ? 'small' : undefined}
			aria-pressed={reader.keys}
			title="Keys (?)"
			onclick={() => (reader.keys = !reader.keys)}
		>
			?
		</button>
	{/snippet}
</SiteHeader>

<div class="sticky" bind:clientHeight={barH}>
	<div class="layout bar-row">
		<div class="page-col">
			{#if proofPage}<StillToShow
					statement={conclusion}
					chain={reader.chain}
					onJump={jump}
					now={reader.board.at && !reader.board.closed
						? reader.board.goals[0]?.target.text
						: undefined}
				/>{/if}
			{#if reader.factThread}
				<FactBar thread={reader.factThread} onJump={jump} />
			{/if}
			{#if reader.uses && usesBar}
				<UseBar
					label={`${WORDS.usesOf} ${declLabel(reader.uses.name)}`}
					groups={usesBar}
					onClose={() => reader.showUses(null)}
				>
					{#snippet head()}<span class="uses-of">{WORDS.usesOf}</span>
						<code class="uses-name">
							<Name name={declLabel(reader.uses?.name ?? '')} />
						</code>{/snippet}
				</UseBar>
			{/if}
		</div>
	</div>
</div>

{#snippet unfinished()}
	{#if model.decl.sorry === true && !exercise.exercise}
		<p class="unfinished">
			{WORDS.unfinished[0]} <code>{WORDS.unfinished[1]}</code>
			{WORDS.unfinished[2]}
		</p>
	{/if}
	<ExerciseNote {exercise} />
{/snippet}

<div
	class={['layout', threadsOn && 'threads-on', !proofPage && 'defn']}
	style:--gutter-w={`${gutterW}px`}
	style:--far-w={far && far.lanes ? `${far.lanes * 2 + 4}px` : '0px'}
>
	<main class="page-col">
		{#if !proofPage}
			<NotProof
				data={data.data}
				decl={model.decl}
				href={(full: string) => declaredHere.get(full)?.href ?? null}
				steps={defnRows ? spine : undefined}
				note={model.decl.sorry === true || exercise.solves.length ? unfinished : undefined}
			/>
			{#if inFile && !twoCols.current}
				<div class="in-file-under">
					<InThisFile view={inFile} href={(full: string) => declaredHere.get(full)?.href ?? null} />
				</div>
			{/if}
		{:else}
			<header class="statement">
				<p class="kind">{sign === 'example' ? WORDS.defn.heads.example : model.decl.kind}</p>
				<h1 class="decl-name">
					{#if name.ns}<span class="ns"><Name name={name.ns} /></span>{/if}<span class="last">
						<Name name={name.last} />
					</span>
				</h1>
				{#if model.decl.doc}
					<div class="doc">
						<AuthorWords text={model.decl.doc} label={WORDS.fromSource} />
					</div>
				{/if}

				{#if model.decl.skeleton}
					<div class="shape-statement">
						<Shape statement={model.statement} skeleton={model.decl.skeleton} />
					</div>
				{:else}
					{#if given}
						<div class="given">
							{#if given.objects.length}
								<div class="given-line">
									<span class="gmark"><Mark move="take" /></span>
									<span class="gword">{WORDS.takeAny}</span>
									<span class="gexpr"><Formula f={{ text: binderText(given.objects) }} /></span>
								</div>
							{/if}
							{#if given.facts.length}
								<div class="given-line">
									<span class="gmark"><Mark move="suppose" /></span>
									<span class="gword">{WORDS.suppose}</span>
									{#if given.facts.length === 1}
										<span class="gexpr">
											<Formula f={{ text: factText(given.facts[0]) }} />
										</span>
									{/if}
								</div>
								{#if given.facts.length > 1}
									<div class="given-facts">
										{#each factsShown as l, i (i)}
											<div><Formula f={{ text: factText(l) }} /></div>
										{/each}
										{#if given.facts.length > GIVEN_CAP}
											<button class="more" onclick={() => (givenAll = !givenAll)}>
												{givenAll ? 'show fewer' : WORDS.more(given.facts.length - GIVEN_CAP)}
											</button>
										{/if}
									</div>
								{/if}
							{/if}
							{#if given.instances}
								<div class="given-inst">{WORDS.instances(given.instances)}</div>
							{/if}
						</div>
						<p class="to-show">{WORDS.toShow}</p>
					{/if}
					<p class="claim"><Formula f={{ text: conclusion }} /></p>
					{#if model.conclusion !== null}
						<button class="as-lean" aria-expanded={asLean} onclick={() => (asLean = !asLean)}>
							{WORDS.asLeanStates}
						</button>
						{#if asLean}
							<p class="lean-statement"><Formula f={{ text: model.statement }} /></p>
						{/if}
					{/if}
				{/if}
				<p class="meta">
					{#if model.mode === 'none'}
						no proof steps recorded
					{:else}
						<span class="count" title={WORDS.stepDef}>{WORDS.steps(model.steps)}</span>
						<span class="dot">·</span>
						{plural(model.sourceLines, 'line')} of Lean, {model.firstLine}–{model.decl.range[3]}
						<span class="dot">·</span>
						{model.mode === 'term' ? 'term-mode proof' : 'tactic proof'}
					{/if}
				</p>
				<ExerciseNote {exercise} />
				<Tower decl={model.decl} />
			</header>
		{/if}

		{#if bandStage && bandLook !== 'none'}
			<!-- a panel when there is a picture to show; folded, or with nothing to draw, one plain line -->
			<div
				class={['stage-band', bandLine && 'line']}
				data-box={bandLine ? undefined : 'panel'}
				style:top="{barH}px"
				bind:clientHeight={bandH}
			>
				<Stage
					stage={bandStage}
					glow={reader.glow}
					onglow={(ids: string[] | null) => (reader.glow = ids ? new Set(ids) : null)}
					band
					folded={bandFolded}
					onfold={() => {
						if (!wide.current) openNarrow = !openNarrow;
						else lens.toggle('stageFolded');
					}}
				/>
			</div>
		{/if}

		{#if !proofPage}
			<!-- drawn by NotProof -->
		{:else if model.mode === 'none'}
			<pre class="bare" data-box="formula">{model.source}</pre>
		{:else}
			<div class="controls" role="toolbar" aria-label="Folding">
				<!-- a control that would change nothing is not shown (polish.md, round 3) -->
				{#if reader.canFold}
					{#if reader.open.size > 0}
						<button onclick={() => reader.foldAll()}>Fold all</button>
					{/if}
					{#if reader.canUnfold}
						<button onclick={() => reader.unfoldLevel()}>Unfold one more level</button>
					{/if}
					{#if !reader.allOpen}
						<button onclick={() => reader.unfoldAll()}>Unfold all</button>
					{/if}
				{/if}
				<span class="visible">{plural(reader.visible.length, 'row')} shown</span>
			</div>

			{#if plan}
				<div class="plan">
					<AuthorWords text={plan} label={WORDS.authorsPlan} comment />
				</div>
			{/if}
			{@render spine()}
		{/if}

		<nav class="neighbours" aria-label="Other declarations in this file">
			{#if data.prev}
				<a href={resolve('/read/[file]/[decl]', { file: data.file, decl: data.prev })}>
					<span class="dir">previous</span><span class="nm">
						{#if prevCmd}<code class="cmd">{prevCmd}</code>{:else}{@const rn = rowName(
								data.prev,
								prefix
							)}{#if rn.ns}<span class="nns"><Name name={rn.ns} /></span>{/if}<Name
								name={rn.last}
							/>{/if}
					</span>
				</a>
			{:else}<span></span>{/if}
			{#if data.next}
				<a class="next" href={resolve('/read/[file]/[decl]', { file: data.file, decl: data.next })}>
					<span class="dir">next</span><span class="nm">
						{#if nextCmd}<code class="cmd">{nextCmd}</code>{:else}{@const rn = rowName(
								data.next,
								prefix
							)}{#if rn.ns}<span class="nns"><Name name={rn.ns} /></span>{/if}<Name
								name={rn.last}
							/>{/if}
					</span>
				</a>
			{/if}
		</nav>
	</main>

	{#if inFile && twoCols.current}
		<div class="in-file-col">
			<InThisFile view={inFile} href={(full: string) => declaredHere.get(full)?.href ?? null} />
		</div>
	{/if}
	{#if proofy}
		{#if wide.current}
			<aside class="board-col" aria-label="Board">
				<div class="board-box" data-box="panel">
					<Board board={reader.board} />
				</div>
			</aside>
		{/if}
		<div class="strip-col">
			<div class="strip-box" style:visibility={spineH ? null : 'hidden'}>
				{#if mapped}<Strip
						{model}
						window={reader.window}
						selected={reader.selected}
						onJump={jump}
						weave={far}
						lit={reader.lit}
						marked={reader.kindRows}
						onFact={(id: string | null, hover: boolean) => {
							if (hover) reader.hoverFact = id;
							else if (id) reader.selectFact(id);
						}}
					/>{/if}
			</div>
		</div>
	{/if}
</div>

{#if proofy && !wide.current}
	<section class={['sheet', reader.sheet && 'up']} aria-label="Board">
		<button
			class="handle"
			aria-expanded={reader.sheet}
			onclick={() => (reader.sheet = !reader.sheet)}
		>
			<span class="grip" aria-hidden="true"></span>
			<span class="peek">
				<span class="peek-label">{reader.board.closed ? WORDS.closedGoal : WORDS.toShow}</span>
				<Formula f={reader.board.goals[0]?.target ?? { text: '' }} clip />
			</span>
		</button>
		{#if reader.sheet}
			<div class="sheet-body">
				<Board board={reader.board} withStage />
			</div>
		{/if}
	</section>
{/if}

{#if reader.finding}
	<Find onGo={goFind} onClose={() => (reader.finding = false)} />
{/if}

{#if lens.lean}
	<LeanDrawer
		source={data.data.source}
		path={data.data.file}
		decl={[model.firstLine, model.decl.range[3]]}
		range={drawerRange}
		onClose={() => lens.toggle('lean')}
	/>
{/if}

{#if reader.keys}
	<KeysDialog onClose={() => (reader.keys = false)} tactics={tacticsByMove(model)} />
{/if}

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
	/* a notation's command, named as written */
	.cmd {
		font-family: var(--mono);
		font-size: 0.85rem;
	}
	.layout {
		--strip-w: 2.75rem;
		display: grid;
		/*
		 * The page centred between two margins that hold the threads' gutter
		 * (left) and their far column beside the strip (right) while they have
		 * room for them: turning Threads on moves nothing but what it draws
		 * (defect 40). Only where a margin is too narrow does the page give way.
		 */
		grid-template-columns:
			[lm] minmax(max(0px, calc(var(--gutter-w, 0px) - 1.75rem)), 1fr)
			[page] minmax(0, 44rem) 2.5rem [board] 22rem 2.5rem [strip] var(--strip-w)
			[rm] minmax(max(0px, calc(var(--far-w, 0px) - 1rem)), 1fr);
		padding: 0 1.5rem 0 3rem;
	}
	.page-col {
		grid-column: page;
		min-width: 0;
	}
	.uses-of {
		font-style: italic;
		color: var(--ink-2);
	}
	.uses-name {
		padding: 0.05rem 0.375rem;
		border-radius: 4px;
		background: var(--gold-bg);
		color: var(--gold-ink);
		font-family: var(--mono);
		font-size: 0.8rem;
	}
	.sticky {
		position: sticky;
		top: 0;
		z-index: 10;
		background: color-mix(in srgb, var(--paper) 94%, transparent);
		backdrop-filter: blur(6px);
		border-bottom: 1px solid var(--hairline);
	}
	main {
		padding-bottom: 6rem;
	}
	/* The stage's band: as wide as the rows, in the flow under the statement, sticky under the bar. */
	/* a panel (app.css, data-box) over the rows */
	.stage-band {
		position: sticky;
		z-index: 9;
		max-height: 40vh;
		overflow: hidden;
		margin: 0 0 var(--s-12);
		background: var(--surface);
		border: var(--line) solid var(--hairline);
		/* the paper reaches into the margins, so that the rows' marks pass under it */
		box-shadow: -4rem 0 0 var(--paper);
	}
	/* folded, or nothing to draw: one plain line, no panel; on a phone it scrolls away with the page */
	.stage-band.line {
		padding: 0;
		border: 0;
		background: var(--paper);
		box-shadow: none;
	}
	@media (max-width: 1179px) {
		.stage-band.line {
			position: static;
			/* nothing scrolls under it here, so it needs no ground of its own */
			background: none;
		}
	}

	.board-col {
		grid-column: board;
	}
	.board-box {
		position: sticky;
		top: 4.25rem;
		max-height: calc(100vh - 5.25rem);
		overflow-y: auto;
		margin-top: var(--s-48);
		background: var(--surface);
		border: var(--line) solid var(--hairline);
		overscroll-behavior: contain;
	}
	.strip-col {
		grid-column: strip;
	}
	.strip-box {
		position: sticky;
		top: 4.25rem;
		/* the threads' far column reaches into the right margin */
		width: calc(100% + var(--far-w, 0px));
		height: calc(100vh - 5.25rem);
		margin-top: 2.5rem;
	}

	.statement {
		padding: 2.5rem 0 1.25rem;
	}
	.kind {
		margin: 0 0 0.35rem;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.decl-name {
		margin: 0 0 1.1rem;
		font-family: var(--serif);
		font-weight: 400;
		font-size: 1.5rem;
		line-height: 1.25;
	}
	.ns {
		color: var(--ink-3);
	}
	.to-show {
		margin: 0.9rem 0 0.15rem;
		font-family: var(--serif);
		font-style: italic;
		font-size: 1.0625rem;
		color: var(--ink-2);
	}
	.claim {
		margin: 0 0 0.35rem;
		font-size: 1.6rem;
		line-height: 1.4;
		color: var(--ink);
	}
	.as-lean,
	.more {
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.as-lean:hover,
	.more:hover {
		color: var(--ink);
	}
	.doc {
		margin: 0.6rem 0 1.1rem;
		max-width: 40rem;
	}
	/* the author's plan, above the rows it speaks of, as wide as the docstring */
	.plan {
		margin: 0 0 0.9rem;
		max-width: 40rem;
	}
	.shape-statement {
		margin: 0.9rem 0 0.4rem;
		font-size: 1.12rem;
	}
	.lean-statement {
		margin: 0.4rem 0 0;
		padding: 0.5rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: var(--radius);
		font-size: 1.05rem;
		line-height: 1.5;
	}
	.meta {
		margin: 0.9rem 0 0;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.count {
		color: var(--ink);
		font-weight: 600;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.35rem;
	}

	.given {
		font-family: var(--serif);
		font-size: 1.0625rem;
		line-height: 1.6rem;
	}
	.given-line {
		display: flex;
		align-items: baseline;
		gap: 0.4rem;
	}
	.gmark {
		width: 1.1rem;
		height: 1.6rem;
		flex: none;
		display: flex;
		align-items: center;
		align-self: flex-start;
	}
	.gword {
		font-style: italic;
		color: var(--ink-2);
		flex: none;
	}
	.gexpr {
		min-width: 0;
	}
	.given-facts,
	/* the stage's panel is the line between the statement and the rows: no rule under it */
	.stage-band:not(.line) + .controls {
		border-top-color: transparent;
	}
	.given-inst {
		padding-left: 1.5rem;
		font-size: 1rem;
		line-height: 1.45rem;
	}
	.given-inst {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		padding-top: 0.15rem;
	}

	.controls {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.25rem 1.1rem;
		padding: 0.9rem 0 0.9rem;
		border-top: 1px solid var(--hairline);
		font-family: var(--sans);
		font-size: 0.85rem;
	}
	.controls button {
		border: 0;
		background: none;
		padding: 0;
		color: var(--ink-2);
		cursor: pointer;
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
	}
	.controls button:hover:not(:disabled) {
		color: var(--ink);
		text-decoration-color: var(--ink);
	}
	.controls button:disabled {
		color: var(--ink-3);
		opacity: 0.6;
		text-decoration: none;
		cursor: default;
	}
	.visible {
		margin-left: auto;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
	}

	.spine {
		position: relative;
	}
	.spine :global([data-row]) {
		scroll-margin-bottom: 4rem;
	}

	.bare {
		--sink: var(--sink-mono);
		margin: var(--s-2) 0 var(--s-12);
		background: var(--surface);
		border: var(--line) solid var(--hairline);
		font-family: var(--mono);
		font-size: 0.78rem;
		line-height: 1.25rem;
		overflow-x: auto;
	}

	/* the header's controls (app.css, data-box): regular, small on a phone */
	.head-button {
		font-size: 0.85rem;
		min-width: 30px;
		border: var(--line) solid var(--hairline-strong);
		background: var(--surface);
		color: var(--ink);
		cursor: pointer;
	}
	/* one group in the header (SiteHeader: 16 between groups) */
	.lenses {
		display: inline-flex;
		gap: var(--s-6);
	}
	.head-button.lens.on {
		background: var(--teal-bg);
		color: var(--teal);
		border-color: var(--teal);
	}
	.find-button {
		min-width: 0;
		border: var(--line) solid var(--hairline-strong);
		background: var(--surface);
		font-size: 0.85rem;
		color: var(--ink-3);
		cursor: pointer;
	}
	.find-button svg {
		flex: none;
	}
	.find-button:hover {
		border-color: var(--ink-3);
		color: var(--ink-2);
	}
	.find-label {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	/* a key: a chip (app.css, data-box), outlined */
	kbd {
		border-color: var(--hairline-strong);
		color: var(--ink-2);
	}
	.head-button:hover {
		border-color: var(--ink-3);
	}
	.head-button.on {
		background: var(--ink);
		color: var(--surface);
		border-color: var(--ink);
	}

	.neighbours {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 3rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--hairline);
		font-family: var(--sans);
	}
	.neighbours a {
		display: flex;
		flex-direction: column;
		text-decoration: none;
		min-width: 0;
	}
	.neighbours .next {
		text-align: right;
	}
	.dir {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ink-3);
	}
	.nm {
		font-family: var(--serif);
		font-size: 1.05rem;
		color: var(--ink);
	}
	.neighbours a:hover .nm {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* The board's sheet, on screens without room beside the page. */
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 20;
		background: var(--surface);
		border-top: 1px solid var(--hairline-strong);
		box-shadow: 0 -8px 24px color-mix(in srgb, var(--shadow) 8%, transparent);
		border-radius: 12px 12px 0 0;
	}
	.handle {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0.2rem;
		width: 100%;
		padding: 0.35rem 1rem 0.6rem;
		border: 0;
		background: none;
		cursor: pointer;
		text-align: left;
	}
	.grip {
		align-self: center;
		width: 2.5rem;
		height: 4px;
		border-radius: 2px;
		background: var(--hairline-strong);
		margin-bottom: 0.2rem;
	}
	.peek {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		min-width: 0;
		font-size: 1rem;
	}
	.peek-label {
		flex: none;
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
	}
	.sheet-body {
		max-height: 62vh;
		overflow-y: auto;
		padding: 0.25rem 1rem 1.25rem;
		overscroll-behavior: contain;
	}

	@media (max-width: 1179px) {
		.layout {
			--strip-w: calc(2.25rem + var(--far-w, 0px));
			grid-template-columns: [page] minmax(0, 46rem) [strip] var(--strip-w);
			column-gap: 1.75rem;
			justify-content: center;
			padding: 0 1.5rem 0 max(3rem, calc(var(--gutter-w, 0px) + 1.25rem));
		}
		.strip-box {
			width: auto;
		}
		main {
			padding-bottom: 8rem;
		}
	}
	@media (max-width: 600px) {
		.layout {
			--strip-w: calc(1rem + var(--far-w, 0px));
			grid-template-columns: [page] minmax(0, 1fr) [strip] var(--strip-w);
			column-gap: 0.6rem;
			padding: 0 0.5rem 0 max(1.6rem, calc(var(--gutter-w, 0px) + 0.4rem));
		}
		.find-label,
		kbd {
			display: none;
		}
		/* the header's controls share one line on a phone */
		.lenses {
			gap: var(--s-4);
		}
		.strip-box {
			margin-top: 1rem;
		}
		.statement {
			padding-top: 1.5rem;
		}
		.decl-name {
			font-size: 1.2rem;
		}
		.claim {
			font-size: 1.3rem;
		}
		.visible {
			display: none;
		}
	}
	/* a page that is not a proof: the declaration, and beside it where it stands in its file */
	.in-file-col {
		grid-column: board;
		min-width: 0;
		/* its heading on the line of the declaration's kind: one rule, the same top as the header's */
		padding-top: var(--head-top);
	}
	.in-file-under {
		margin-top: var(--s-48);
		padding-top: var(--s-24);
		border-top: var(--line) solid var(--hairline);
	}
	.layout.defn {
		--head-top: 2.5rem;
	}
	/* wide, the page's own grid holds it in the board's column; just under, a column is made for it */
	@media (min-width: 1100px) and (max-width: 1179px) {
		.layout.defn {
			grid-template-columns: [page] minmax(0, 44rem) [board] minmax(0, 22rem);
			column-gap: 2.5rem;
		}
	}
	.unfinished {
		margin: 0.5rem 0 0;
		font-family: var(--sans);
		font-size: 0.9rem;
		font-style: italic;
		color: var(--gold-ink);
	}
	.unfinished code {
		font-family: var(--mono);
		font-size: 0.85rem;
		font-style: normal;
	}
	/* a neighbour's namespace inside the file's: paler, as on the file's rows */
	.nns {
		color: var(--ink-3);
	}
</style>
