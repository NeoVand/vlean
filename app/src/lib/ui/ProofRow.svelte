<!--
	One row of the page: a step the author wrote, the header of a block, or the
	header of a side proof. Every word comes from the phrasebook, Lean's printed
	text, or a count. Our words are italic in secondary ink; Lean's text is
	upright in full ink.
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Choice, FactLine, Row, RowWords, Seg } from '#lib/derive/index.js';
	import { SIGNS, WORDS, rowsOfKind, tacticWords } from '#lib/derive/index.js';
	import FactHandle from './FactHandle.svelte';
	import AuthorWords from './AuthorWords.svelte';
	import Chain from './Chain.svelte';
	import ChoiceDiamond from './ChoiceDiamond.svelte';
	import Formula from './Formula.svelte';
	import Mark from './Mark.svelte';
	import Name from './Name.svelte';
	import NestedChain from './NestedChain.svelte';
	import TacticCard from './TacticCard.svelte';
	import NameCard from './NameCard.svelte';
	import { getExercise, getNames, getReader, setRowFocus } from './context';
	import { unrootName } from './rootname';
	import RuleText from './RuleText.svelte';
	import LeftAsExercise from './LeftAsExercise.svelte';
	import { indentOf } from './format';
	import { emWidth } from './hang.svelte';
	import { explain } from './explain';

	interface Props {
		row: Row;
		open: boolean;
		selected: boolean;
		leanShown: boolean;
		/** Whether this row's side proofs are shown. */
		sideOpen?: boolean;
		/** Depth of the level this row is drawn from (side proofs restart inside their row). */
		base?: number;
		/** Animate the row's arrival (a block unfolding). */
		animate?: boolean;
		onToggle: (id: string) => void;
		onSelect: (id: string) => void;
		onLean: (id: string) => void;
		onSide?: (row: Row) => void;
		/** The rows of this row's open side proofs. */
		side?: Snippet;
		/** The author's comments placed on this row. */
		words?: RowWords[];
	}

	let {
		row,
		open,
		selected,
		leanShown,
		sideOpen = false,
		base = 0,
		animate = false,
		onToggle,
		onSelect,
		onLean,
		onSide,
		side,
		words = []
	}: Props = $props();

	const box = getReader();
	const names = getNames();
	const known = (n: string) => !!names?.current[n];
	const exercise = getExercise();
	const reader = $derived(box.current);
	setRowFocus({
		get selected() {
			return selected;
		}
	});
	const depth = $derived(row.depth - base);

	/** The fact a name on this row refers to. */
	const factOf = (name: string) => reader.factAt(row, name);
	/** Code cut at whole-name occurrences of the given names. */
	function byNames(text: string, names: string[]): { s: string; name?: string }[] {
		const out: { s: string; name?: string }[] = [];
		const id = /[\p{L}\p{N}_'!?₀-₉ₐ-ₜ.]/u;
		let at = 0;
		for (let i = 0; i < text.length;) {
			const n = names.find(
				(m) =>
					text.startsWith(m, i) &&
					!id.test(text[i - 1] ?? ' ') &&
					!id.test(text[i + m.length] ?? ' ')
			);
			if (!n) {
				i++;
				continue;
			}
			if (i > at) out.push({ s: text.slice(at, i) });
			out.push({ s: n, name: n });
			i += n.length;
			at = i;
		}
		if (at < text.length) out.push({ s: text.slice(at) });
		return out;
	}
	/** A `name : type` expression in the phrase that states a fact this row makes. */
	function madeHere(text: string) {
		const m = /^(\S+) : /u.exec(text);
		if (!m) return null;
		const t = reader.factAt(row, m[1]);
		return t && (t.made === row.id || t.vars.some((v) => v.from === row.id)) ? t : null;
	}
	const isBlock = $derived(row.children.length > 0);
	const choice = $derived(row.flags.find((f) => f !== 'claim'));
	const leanStart = $derived(row.range?.[0] ?? 1);
	/** What a step changed is marked on the chosen step only (what-a-step-does.md). */
	const mine = $derived<'rewrite' | 'none'>(selected ? 'rewrite' : 'none');
	/**
	 * The row's sentence in runs: one of our words with the thing it introduces
	 * is one run that never breaks between them (polish.md, how a formula breaks, 6).
	 */
	const phraseRuns = $derived.by(() => {
		const out: Seg[][] = [];
		for (const seg of row.phrase) {
			const prev = out[out.length - 1];
			if (prev?.length === 1 && prev[0].k === 'word' && prev[0].s !== ',' && seg.k !== 'word')
				prev.push(seg);
			// a comma stays with what it follows, never begins a line (defect 87)
			else if (prev?.length === 2 && seg.k === 'word' && seg.s === ',') prev.push(seg);
			else out.push([seg]);
		}
		return out;
	});
	/**
	 * A formula's flex basis beside its word: its own width up to 8em, read from its
	 * text in the formula's face (a short one stays beside its word), and never less
	 * than its name (`h :`), its widest word and two steps of hang: a statement left
	 * narrower than that beside its word breaks inside its names (polish.md, rule 8).
	 * Less two pixels of slack: the phrase is as wide as its word and formula drawn,
	 * and a basis a hair wider than the drawn formula would push it to the next line.
	 * The same in every engine (defect 70: a size keyword one engine lacks left the
	 * others with a fallback that did not hold). A formula that fits a line of its own
	 * but not the rest of its word's line takes its own line, hung under the word
	 * (defect 112), rather than breaking into slivers beside it.
	 */
	const basisOf = (seg: Seg) => {
		if (seg.k !== 'expr') return undefined;
		const text = seg.f.text;
		const whole = emWidth(text);
		const label = /^\S+ : /u.exec(text)?.[0] ?? '';
		const widest = Math.max(0, ...text.slice(label.length).split(/\s+/u).map(emWidth));
		const need = Math.min(whole, Math.max(Math.min(whole, 8), emWidth(label) + widest + 2));
		return `calc(${need.toFixed(2)}em - 2px)`;
	};
	/**
	 * Whole on a line of its own, hung under its word, when it broke beside the word and
	 * a line of its own holds it (defect 112). Read from the layout: the width is the
	 * formula's text in its face, and the test runs again when the phrase's width changes.
	 */
	const ownLine = (seg: Seg) => (tail: HTMLElement) => {
		if (seg.k !== 'expr') return;
		const glue = tail.parentElement!;
		const check = () => {
			const f = tail.querySelector<HTMLElement>('.formula');
			if (!f) return;
			tail.removeAttribute('data-own');
			const cs = getComputedStyle(f);
			const broken = f.getBoundingClientRect().height > 1.5 * (parseFloat(cs.lineHeight) || 20);
			const room = glue.clientWidth - parseFloat(getComputedStyle(glue).paddingLeft);
			if (broken && emWidth(seg.f.text) * parseFloat(cs.fontSize) <= room)
				tail.setAttribute('data-own', '');
		};
		// on a change of width only: the test itself changes the phrase's height
		let width = -1;
		const ro = new ResizeObserver(([e]) => {
			const w = Math.round(e.contentRect.width);
			if (w === width) return;
			width = w;
			requestAnimationFrame(check);
		});
		ro.observe(glue);
		return () => ro.disconnect();
	};
	const leanLines = $derived(row.lean.split('\n'));
	/** A line's own indentation, in characters: where its continuation hangs on a phone. */
	const indentWidth = (line: string) => line.length - line.trimStart().length;
	const inlineChild = $derived(row.inline && !open ? row.children[0] : undefined);
	/**
	 * The tick ends the row's sentence and takes the last word with it (rule 11):
	 * drawn inside the last fact chip or the last name used, with no break
	 * before it; after anything else, at the end of the line.
	 */
	const tickWith = $derived.by(() => {
		if (!(row.closes && row.role === 'step' && !isBlock)) return null;
		if (sideCount || chainable || row.restates || inlineChild || row.from?.length) return 'end';
		if (row.using.length) return 'using';
		if (row.facts.length && !row.facts.some((c) => c.notInTerm)) return 'facts';
		if (!row.facts.length && !row.hints.length && phraseRuns.length) return 'phrase';
		// the last rule of a rewrite, when all are shown (rule 11)
		if (!row.facts.length && row.hints.length && row.hints.length <= HINT_CAP) return 'hints';
		return 'end';
	});
	/** Rewrite and automation rows with many arguments show the first two. */
	const HINT_CAP = 3;
	let hintsAll = $state(false);
	const hints = $derived(
		row.hints.length > HINT_CAP && !hintsAll ? row.hints.slice(0, 2) : row.hints
	);
	const sideCount = $derived(row.side?.length ?? 0);
	/** A rewrite with more than one rule opens into its chain, in place; folded by default. */
	const chainable = $derived(
		!!row.chains?.length && ((row.rewrites ?? 0) > 1 || (row.lemmas ?? 0) > 1)
	);
	/** A lemma applied to a lemma: its chain reads from the inside out. */
	const nestedOnly = $derived(row.chains?.[0]?.source === 'nested');
	const chainOpen = $derived(reader.chainsOpen.has(row.id));
	/** One rule at a hypothesis: the hypothesis as it now reads, unless a line already shows it. */
	const lastOnly = $derived.by(() => {
		const c = row.chains;
		if (c?.length !== 1 || row.rewrites !== 1 || c[0].what.k !== 'hyp') return false;
		const name = c[0].what.name;
		return !row.lines.some((l) => l.name === name);
	});
	/** A side proof of one row is named by its Lean text; otherwise counted. */
	const sideLabel = $derived.by(() => {
		if (!row.side?.length) return '';
		const only = row.side.length === 1 && row.side[0].children.length === 1;
		const text = only ? firstLine(row.side[0].children[0].lean) : '';
		return text && text.length <= 32 ? text : WORDS.sideProofs(row.side.length);
	});

	const CHOICE_TITLES: Record<Choice, string> = {
		witness: 'choice: a witness',
		definition: 'choice: a definition',
		splitOn: 'choice: what to split on',
		induction: 'choice: induction',
		reduction: 'choice: a reduction',
		claim: 'a stated claim'
	};

	function firstLine(s: string): string {
		const line = s.split('\n')[0].trim();
		return s.includes('\n') ? `${line} …` : line;
	}

	/** Lean's own words on the row's tactic: none for a kind that is not a tactic. */
	const tacticWords_ = $derived(
		row.origin === 'tactic' && row.stepId !== undefined
			? tacticWords(reader.model.data, row.kind)
			: null
	);
	const kindCount = $derived(tacticWords_ ? rowsOfKind(reader.model, row.kind).length : 0);

	/** Rails: one hairline per enclosing level, the nearest clear and the outer ones faint. */
	const rails = $derived(Array.from({ length: depth + 1 }, (_, k) => k));

	function onRowClick(e: MouseEvent) {
		const sel = window.getSelection();
		if (sel && !sel.isCollapsed) return;
		const t = e.target as HTMLElement;
		// Rows of side proofs sit inside this row; they select themselves. An open chain
		// handles its own clicks: a line or a reason selects a state, the rest nothing.
		if (
			t.closest('button, [data-fact], .name-card, [data-chain]') ||
			t.closest('[data-row]') !== e.currentTarget
		)
			return;
		onSelect(row.id);
	}

	function onKey(e: KeyboardEvent) {
		if (e.target !== e.currentTarget) return;
		if ((e.key === 'Enter' || e.key === ' ') && isBlock) {
			e.preventDefault();
			onToggle(row.id);
		}
	}

	/**
	 * A chain opens by growing to whatever height its lines take, frame by frame
	 * (a grid row from 0fr to 1fr), not to a height measured once: its lines may
	 * stack after the first frame, and a slide measured before that ends short
	 * and snaps.
	 */
	function opening(node: HTMLElement) {
		if (untrack(() => animate) && !prefersReducedMotion.current) node.classList.add('opening');
	}

	function unfold(node: Element) {
		return slide(node, { duration: animate && !prefersReducedMotion.current ? 180 : 0 });
	}
</script>

{#snippet chainToggle()}
	<button
		class={['chain-toggle', chainOpen && 'on']}
		aria-expanded={chainOpen}
		onclick={() => reader.toggleChain(row.id)}
	>
		<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
			<path d="M3 1.5 7.5 5 3 8.5Z" fill="currentColor" />
		</svg>{nestedOnly ? WORDS.lemmas(row.lemmas ?? 0) : WORDS.rewrites(row.rewrites ?? 0)}
	</button>
{/snippet}

{#snippet factChip(fact: Row['facts'][number])}{#if fact.suffix}
		<!-- a lemma reached by field notation: one chip as written, a card on each part -->
		<code
			data-box="chip"
			class={[
				'chip',
				fact.notInTerm && 'name-only',
				(reader.uses?.name === fact.full || reader.uses?.name === fact.suffix.full) && 'lit'
			]}
		>
			<NameCard full={fact.full}><Name name={fact.name} /></NameCard><NameCard
				full={fact.suffix.full}
			>
				<span class="suffix">{fact.suffix.text}</span>
			</NameCard>
		</code>
	{:else}<NameCard full={fact.full} equations={fact.equations}>
			<code
				data-box="chip"
				class={['chip', fact.notInTerm && 'name-only', reader.uses?.name === fact.full && 'lit']}
			>
				<Name name={fact.name} />
			</code>
		</NameCard>{/if}{/snippet}

<!-- a fact chip; the last one carries the tick, with no break before it (rule 11) -->
{#snippet chipTick(
	fact: Row['facts'][number],
	last: boolean
)}{#if last && tickWith === 'facts'}<span class="nobr">
			{@render factChip(fact)}&#x2060;{@render check()}
		</span>{:else}{@render factChip(fact)}{/if}{/snippet}

{#snippet proofChip(child: Row)}<button
		data-box="chip"
		class={['proof', child.move === 'machine' && 'hatched']}
		title="Show this proof"
		onclick={() => onToggle(row.id)}
	>
		<code>{firstLine(child.lean)}</code>
	</button>{/snippet}

{#snippet seg(seg: Seg, trail?: string)}
	{#if seg.k === 'word'}
		<span class={['word', seg.s === ',' && 'comma']}>{seg.s}</span>
	{:else if seg.k === 'expr'}
		<span class={['expr', row.restates && 'restated']}>
			<FactHandle thread={madeHere(seg.f.text)}>
				<Formula f={seg.f} clip={row.restates} tint={mine} />
			</FactHandle>
		</span>
	{:else if seg.k === 'name'}
		<span class="lead">
			<!-- a comma after a name ends the name's last line, inside its block (defect 87) -->
			{#snippet comma()}<span class="trail">{trail}</span>{/snippet}
			{#if seg.full}<NameCard full={seg.full}>
					<Name name={seg.s} trail={trail && !seg.suffix ? comma : undefined} />
				</NameCard>
			{:else}<Name
					name={seg.s}
					trail={trail && !seg.suffix ? comma : undefined}
				/>{/if}{#if seg.suffix}<NameCard full={seg.suffix.full}>
					<span class="suffix">{seg.suffix.text}</span>{#if trail}{@render comma()}{/if}
				</NameCard>{/if}
		</span>
	{:else if row.kind === 'Lean.Parser.Tactic.tacticSorry' && exercise?.current.exercise}
		<LeftAsExercise solution={exercise.current.solution} />
	{:else if seg.handles?.length}
		<code class="code">
			{#each byNames(seg.s, seg.handles) as p, j (j)}{#if p.name}<FactHandle
						thread={factOf(p.name)}
					>
						{p.s}
					</FactHandle>{:else}{p.s}{/if}{/each}
		</code>
	{:else}
		<code class="code">{seg.s}</code>
	{/if}
{/snippet}

{#snippet factLine(l: FactLine)}
	<div class="fact">
		<FactHandle thread={factOf(l.name)}>{@render factText(l)}</FactHandle>
	</div>
{/snippet}

{#snippet caseFact(l: FactLine)}
	<span class="case-fact">
		<FactHandle thread={factOf(l.name)}>
			<Formula f={{ text: `${l.name} : ${l.type.text}` }} />
		</FactHandle>
	</span>
{/snippet}

{#snippet factText(l: FactLine)}
	<!-- rule 9: the statement beside its name, its further lines hanging from where it starts (defect 63) -->
	<span class="stated">
		{#if l.replaces}<span class="replaced" title={`replaces ${l.replaces}`}> ↻ </span>{/if}<Formula
			f={{ text: `${l.name} : `, spans: [] }}
		/><Formula f={l.type} tint={mine} />
	</span>
{/snippet}

{#snippet check()}
	<span class="closed" title={WORDS.closed}>
		<svg width="13" height="13" viewBox="0 0 13 13" aria-label={WORDS.closed}>
			<path
				d="M2.5 7 5.3 9.6 10.6 3.6"
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
	</span>
{/snippet}

<div
	class={[
		'row',
		row.role,
		row.move,
		{
			selected,
			block: isBlock,
			folded: isBlock && !open,
			uses: reader.usesAt.has(row.id),
			'kind-lit': reader.kindRows.has(row.id)
		}
	]}
	style:--x={indentOf(depth)}
	data-box="row"
	data-row={row.id}
	role="treeitem"
	aria-level={row.depth + 1}
	aria-selected={selected}
	aria-expanded={isBlock ? open : undefined}
	tabindex={selected ? 0 : -1}
	onclick={onRowClick}
	onkeydown={onKey}
	in:unfold
>
	<span class="gutter" aria-hidden={!choice}>
		{#if choice}
			<ChoiceDiamond title={CHOICE_TITLES[choice]} />
		{/if}
	</span>
	<span class="rails" aria-hidden="true">
		{#each rails as k (k)}
			<span class={['rail', k === depth && 'near']} style:--at={indentOf(k)}></span>
		{/each}
	</span>
	<span class="node">
		{#if isBlock}
			<!-- the paper hides the thread behind the icon: a mask, not a box -->
			<button
				class="fold"
				data-mask
				aria-label={open ? 'Fold' : 'Unfold'}
				aria-expanded={open}
				onclick={() => onToggle(row.id)}
			>
				<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
					<path d="M3 1.5 7.5 5 3 8.5Z" fill="currentColor" />
				</svg>
			</button>
		{/if}
		{#if row.role === 'step'}<Mark move={row.move} />{/if}
	</span>

	<div
		class="body"
		data-box={row.role === 'header' ? 'formula' : undefined}
		data-texture={row.move === 'machine' ? '' : undefined}
	>
		{#each words as w, i (i)}
			<div class={['words', w.heading && 'heading']}>
				<AuthorWords text={w.text} label={WORDS.fromSource} heading={w.heading} comment />
			</div>
		{/each}
		<div class={['line', row.link && 'linked', row.role === 'header' && row.caseTag && 'tagged']}>
			{#if row.link}
				{#if row.link.sign}<span class="sign"><Formula f={row.link.sign} /></span>{/if}
				<span class="link-rhs"><Formula f={row.link.rhs} /></span>
			{/if}
			{#if (row.role === 'header' && row.caseTag) || row.arm}
				<span class="case" data-box="chip">{row.arm ?? row.caseTag}</span>
			{/if}
			{#if row.role === 'side'}<span class="word">{WORDS.sideProof}</span>{/if}
			{#each phraseRuns as run, i (i)}{@const tick =
					tickWith === 'phrase' && i === phraseRuns.length - 1}{#if run.length > 1}<span
						class={['glue', run[1].k === 'expr' && 'phrase']}
						data-connect
					>
						{@render seg(run[0])}
						<span class="tail" style:--basis={basisOf(run[1])} {@attach ownLine(run[1])}>
							{@render seg(
								run[1],
								run[1].k === 'name' && run[2]?.k === 'word' ? run[2].s : undefined
							)}{#if run[2] && run[1].k !== 'name'}{@render seg(
									run[2]
								)}{/if}{#if tick}&#x2060;{@render check()}{/if}
						</span>
					</span>{:else if tick}<span class="nobr">
						{@render seg(run[0])}&#x2060;{@render check()}
					</span>{:else}{@render seg(run[0])}{/if}
			{/each}
			{#snippet hintChip(h: string, i: number)}
				{@const rule = row.hintRules?.[i]}
				{#if rule}<NameCard full={rule.full} equations={rule.equations}>
						<code class="chip hint" data-box="chip">
							<RuleText text={unrootName(h, known)} />
						</code>
					</NameCard>{:else}<code class="chip hint" data-box="chip">
						<RuleText text={unrootName(h, known)} />
					</code>{/if}
			{/snippet}
			{#if row.hints.length}
				<span class="chips">
					{#each hints as h, i (i)}{#if tickWith === 'hints' && i === hints.length - 1}<span
								class="nobr"
							>
								{@render hintChip(h, i)}&#x2060;{@render check()}
							</span>{:else}{@render hintChip(h, i)}{/if}{/each}
					{#if row.hints.length > HINT_CAP}
						<button class="more-args" onclick={() => (hintsAll = !hintsAll)}>
							{hintsAll ? 'fewer' : WORDS.moreArgs(row.hints.length - 2)}
						</button>
					{/if}
				</span>
			{/if}
			{#if row.facts.length}
				<span class="chips">
					{#if row.move === 'known' || row.move === 'claim' || row.move === 'contradiction'}<span
							class="glue"
							data-connect
						>
							<span class="word">{WORDS.by}</span>
							{@render chipTick(row.facts[0], row.facts.length === 1)}
						</span>{:else}{@render chipTick(
							row.facts[0],
							row.facts.length === 1
						)}{/if}{#each row.facts.slice(1) as fact, i (fact.full)}
						{@render chipTick(
							fact,
							i === row.facts.length - 2
						)}{/each}{#if row.facts.some((c) => c.notInTerm)}<span class="word name-only-words">
							{row.facts.every((c) => c.notInTerm) ? WORDS.namedHere : `${WORDS.dottedMeans}`}
						</span>{/if}
				</span>
			{/if}
			{#if row.from?.length}
				<!-- a nested application, folded: what the proofs fed to the outermost lemma prove -->
				<span class="from">
					{#each row.from as fed, i (i)}<span class="glue" data-connect>
							<span class="word">{i > 0 ? WORDS.and : WORDS.from}</span>
							<span class="expr">
								<FactHandle thread={madeHere(fed.text)}><Formula f={fed} /></FactHandle>
							</span>
						</span>
					{/each}
				</span>
			{/if}
			{#if row.using.length}
				<span class="using">
					{#each row.using as u, i (i)}{#if i === 0}<span class="glue" data-connect>
								<span class="word">{row.opens ? WORDS.from : WORDS.using}</span>
								<span class="uname">
									<FactHandle thread={factOf(u)}>
										<Name name={u} />
									</FactHandle>{#if row.using.length === 1 && tickWith === 'using'}&#x2060;{@render check()}{/if}{#if row.using.length > 1}<span
											class="sep"
										>
											,
										</span>{/if}
								</span>
							</span>{:else}<!-- the comma inside the name's unbroken run: a list breaks after a comma, never before one (defect 87) --><span
								class="uname"
							>
								<FactHandle thread={factOf(u)}>
									<Name name={u} />
								</FactHandle>{#if i === row.using.length - 1 && tickWith === 'using'}&#x2060;{@render check()}{/if}{#if i < row.using.length - 1}<span
										class="sep"
									>
										,
									</span>{/if}
							</span>{/if}
					{/each}
				</span>
			{/if}
			{#if inlineChild}
				<span class="inline">
					{#if !row.facts.length}<span class="glue" data-connect>
							<span class="word">{WORDS.by}</span>
							{@render proofChip(inlineChild)}
						</span>{:else}{@render proofChip(inlineChild)}{/if}
					{@render check()}
				</span>
			{/if}
			{#if sideCount}
				<button
					data-box="chip"
					class={['proof', 'side-chip', sideOpen && 'on']}
					aria-expanded={sideOpen}
					title={WORDS.sideProofs(sideCount)}
					onclick={() => onSide?.(row)}
				>
					<span class="plus" aria-hidden="true">{sideOpen ? '−' : '+'}</span><code>
						{sideLabel}
					</code>
				</button>
			{/if}
			<!-- the tick kept on the line of what comes last (rule 11) -->
			{#if chainable}{#if tickWith === 'end' && !row.restates}<span class="nobr">
						{@render chainToggle()}&#x2060;{@render check()}
					</span>{:else}{@render chainToggle()}{/if}{/if}
			{#if row.restates}{#if tickWith === 'end'}<span class="nobr">
						<span class="word note">{WORDS.restates}</span>&#x2060;{@render check()}
					</span>{:else}<span class="word note">{WORDS.restates}</span>{/if}{/if}
			{#if tickWith === 'end' && !chainable && !row.restates}
				{@render check()}
			{/if}
		</div>

		{#if side && sideOpen}
			<div class="side-rows" role="group">
				{@render side()}
			</div>
		{/if}

		{#if row.lines.length}
			<div class="facts">
				{#each row.lines as l, i (i)}{@render factLine(l)}{/each}
			</div>
		{/if}

		{#if row.cases.length && !(isBlock && open)}
			<div class="cases">
				{#each row.cases as c, i (i)}
					<!-- the tag and what follows it first are one piece: the tag is never alone on its line (rule 9) -->
					<div class="case-line">
						<span class="case-head">
							{#if c.tag}<span class="case" data-box="chip">
									{c.tag}
								</span>{/if}{#if c.added.length}{@render caseFact(c.added[0])}{:else}<span
									class="labelled"
								>
									<span class="turnstile" {@attach explain(SIGNS.turnstile)}>⊢</span><Formula
										f={c.target}
										tint={mine}
									/>
								</span>{/if}
						</span>{#each c.added.slice(1) as l, j (j)}{@render caseFact(l)}{/each}
					</div>
				{/each}
			</div>
		{/if}

		{#if chainable && chainOpen && row.chains}
			<div class="chains" {@attach opening}>
				<div class="chains-in">
					{#each row.chains as c, i (i)}{#if c.source === 'nested'}<NestedChain
								chain={c}
							/>{:else}<Chain
								chain={c}
								headed={(row.chains?.length ?? 0) > 1}
								row={row.id}
								index={i}
							/>{/if}{/each}
				</div>
			</div>
		{:else if lastOnly && row.chains}
			<Chain chain={row.chains[0]} last />
		{:else if row.after.length}
			<div class="after">
				{#each row.after as a, i (i)}
					<div class="goal">
						<span class="stated">
							<span class="turnstile" {@attach explain(SIGNS.turnstile)}>⊢</span><Formula
								f={a}
								tint={mine}
							/>
						</span>
					</div>
				{/each}
			</div>
		{/if}

		{#if row.calc?.start && isBlock && open}
			<!--
				The chain's first line, the first relation's left side alone: it belongs
				to the block, so it sits in the block's row, at its links' depth.
			-->
			<div class="link-start" style:--dx="calc({indentOf(depth + 1)} - {indentOf(depth)})">
				<Formula f={row.calc.start} />
			</div>
		{/if}
	</div>

	<div class="meta">
		{#if isBlock && !row.inline}
			<span class="weight" title={WORDS.stepDef}>{WORDS.steps(row.weight)}</span>
		{/if}
		<TacticCard {row} words={tacticWords_} count={kindCount}>
			<button
				data-box="chip"
				class={['tag', leanShown && 'on']}
				aria-expanded={leanShown}
				title="Show this step's Lean"
				onclick={() => onLean(row.id)}
			>
				{row.tag}
			</button>
		</TacticCard>
	</div>
</div>

{#if leanShown}
	<div class="lean" style:--x={indentOf(depth)}>
		<!-- nothing between the tags inside the pre: its whitespace is printed -->
		<pre data-box="formula"><code
				>{#each leanLines as line, i (i)}<span class="l" style:--ind={indentWidth(line)}
						><span class="ln">{leanStart + i}</span><span class="t">{line}</span></span
					>{/each}</code
			></pre>
	</div>
{/if}

<style>
	.row {
		position: relative;
		display: grid;
		grid-template-columns: var(--x) 2.25rem minmax(0, 1fr) auto;
		align-items: start;
		/* padding and radius: a row (app.css, data-box), selected or not, so that selecting moves nothing */
		cursor: default;
	}
	.row:focus-visible {
		outline-offset: -2px;
	}
	.row.selected {
		background: var(--select-bg);
		box-shadow: inset 2px 0 0 var(--ink);
	}
	/* A use of the file's result opened from the file's page. */
	.row.uses:not(.selected) {
		box-shadow: inset 2px 0 0 var(--gold-line);
	}

	/* A row written with the tactic whose card's count was pressed. */
	.row.kind-lit:not(.selected) {
		box-shadow: inset 3px 0 0 var(--violet);
		background: color-mix(in srgb, var(--violet-bg) 45%, transparent);
	}

	/* The spine: one hairline per level, through the marks of that level. */
	.rails {
		position: absolute;
		inset: 0 auto 0 0;
		pointer-events: none;
	}
	.rail {
		position: absolute;
		top: 0;
		bottom: 0;
		left: calc(var(--s-8) + var(--at) + 1.75rem - 7px);
		width: 1px;
		background: var(--hairline);
		opacity: 0.55;
	}
	.rail.near {
		background: var(--hairline-strong);
		opacity: 1;
	}

	.gutter {
		position: absolute;
		left: -1.5rem;
		top: var(--s-4);
		width: 1.25rem;
		height: 1.6rem;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.node {
		grid-column: 2;
		grid-row: 1;
		position: relative;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.125rem;
		height: 1.6rem;
		padding-right: 0.5rem;
	}
	.fold {
		display: grid;
		place-items: center;
		width: 1.125rem;
		height: 1.125rem;
		padding: 0;
		border: 0;
		background: var(--paper);
		color: var(--ink-2);
		border-radius: var(--r-small);
		cursor: pointer;
	}
	/* beside a header's box, never on its border (defect 51): the box reaches back its inset and line */
	.row.header .node {
		padding-right: calc(var(--inset) + var(--line) + var(--s-4));
	}
	/* a mark, not a box (polish.md, decisions after round 1): pointing changes its colour only */
	.fold:hover {
		color: var(--ink);
	}
	.fold svg {
		transition: transform 180ms ease;
	}
	.block:not(.folded) .fold svg {
		transform: rotate(90deg);
	}

	.body {
		grid-column: 3;
		min-width: 0;
		/* a formula's indent steps narrow with the column (Formula.svelte) */
		container-type: inline-size;
		font-family: var(--serif);
		font-size: 1.0625rem;
		line-height: 1.6rem;
	}
	.words {
		margin: 0.15rem 0 0.35rem;
		max-width: 40rem;
		font-size: 0.95rem;
		line-height: 1.45;
	}
	.words.heading {
		margin-top: 0.6rem;
		font-size: 1.02rem;
	}
	/*
	 * A link of a `calc`: the sign in a column of its own at the left, the right
	 * side after it, then the justification. Every link of a block is at the same
	 * depth, so the signs align; a side too wide wraps under itself, never under
	 * the sign.
	 */
	.line.linked {
		position: relative;
		padding-left: 1.75rem;
	}
	.line.linked > .sign {
		position: absolute;
		left: 0;
		width: 1.75rem;
		margin: 0;
		text-align: center;
		color: var(--ink);
	}
	.link-rhs {
		color: var(--ink);
	}
	.line.linked > .link-rhs {
		margin-right: 0.9rem;
	}
	/* the block's first line: at its links' depth, past their sign column */
	.link-start {
		margin: 0.45rem 0 -0.2rem calc(var(--dx) + 1.75rem);
		color: var(--ink);
	}
	/* The row's line flows like a sentence: Lean's text wraps where it must. */
	.line > :global(*) {
		margin-right: 0.4rem;
	}
	.line > :global(*:last-child) {
		margin-right: 0;
	}
	.chips {
		display: inline;
	}
	.chips > :global(*) {
		margin-right: 0.25rem;
	}
	/* Our words: italic, secondary ink. */
	.word {
		font-style: italic;
		color: var(--ink-2);
	}
	.trail {
		font-style: italic;
		color: var(--ink-2);
	}
	.word.comma {
		margin-left: -0.4rem;
	}
	.restated {
		color: var(--ink-2);
	}
	.note {
		font-size: 0.9rem;
		color: var(--ink-3);
	}
	/* Lean's text: upright, full ink. */
	/* a formula in a sentence moves down whole when it fits on the next line */
	.expr {
		display: inline-block;
		max-width: 100%;
		color: var(--ink);
	}
	/* a formula in the sentence: its own lines step in from where it starts (rule 8) */
	.expr > :global(.formula.pieces:not(.typeset, .headed)) {
		display: inline-block;
		max-width: 100%;
	}
	/* a case's name and its goal: the goal starts beside the name and hangs from there (rule 9) */
	.line.tagged {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.4rem;
	}
	/* 5em (was 8em): on a phone's deep row the goal still starts beside the name */
	.line.tagged > .expr,
	.line.tagged > .code {
		flex: 1 1 5em;
		min-width: 0;
	}
	/* Lean's text beside a case's name breaks at its spaces and underscores: a short
	   start is enough to keep it beside the name (rule 9) */
	.line.tagged > .code {
		flex-basis: 3em;
	}
	.lead {
		font-family: var(--mono);
		font-size: 0.8125rem;
		color: var(--teal);
	}
	.code {
		font-family: var(--mono);
		font-size: 0.8125rem;
		color: var(--ink);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	/* geometry: a chip (app.css, data-box) */
	.chip {
		background: var(--teal-bg);
		color: var(--teal);
	}
	/* Named by the step, not in the proof term it built: an outline of dots, no fill. */
	.chip.name-only {
		background: none;
		color: var(--ink-2);
		box-shadow: none;
		outline: 1px dotted var(--ink-3);
		outline-offset: -1px;
	}
	.chip.lit {
		background: var(--gold-bg);
		color: var(--gold-ink);
	}
	.chip.name-only.lit {
		background: none;
		outline-color: var(--gold-line);
	}
	.name-only-words {
		font-size: 0.85rem;
		color: var(--ink-3);
	}
	.chip.hint {
		background: var(--surface);
		color: var(--ink);
		border-color: var(--hairline-strong);
	}
	.rewrite .chip.hint {
		background: var(--violet-bg);
		border-color: transparent;
		color: var(--violet-ink);
	}
	.chain-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		border: 0;
		background: none;
		padding: 0 0.2rem;
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.9rem;
		color: var(--violet);
		cursor: pointer;
	}
	.chain-toggle svg {
		transition: transform 160ms ease;
	}
	.chain-toggle.on svg {
		transform: rotate(90deg);
	}
	.chain-toggle:hover {
		text-decoration: underline dotted;
		text-underline-offset: 3px;
	}
	.chains {
		display: grid;
		grid-template-rows: 1fr;
		min-width: 0;
	}
	.chains-in {
		min-width: 0;
		min-height: 0;
	}
	.chains:global(.opening) {
		animation: chains-open 180ms ease;
	}
	.chains:global(.opening) > .chains-in {
		animation: chains-clip 180ms;
	}
	@keyframes chains-open {
		from {
			grid-template-rows: 0fr;
			opacity: 0.4;
		}
	}
	/* the clip only while it opens: a name card inside may hang out of the chain afterwards.
	   `clip`, not `hidden`: a hidden box can still be scrolled by a script (a scroll into view
	   of a line below the opening edge), and its scroll then runs back as it opens, sliding
	   the lines up to 206 px under the pointer between a press and its release */
	@keyframes chains-clip {
		from,
		to {
			overflow: clip;
		}
	}
	/* On a phone, past six levels, what a step grants and leaves (its facts, goals and cases)
	   moves left over the rails to where the sixth level starts: the rails above and below
	   carry the depth, and a statement keeps room for its words (defect 66; what a phone does
	   with a proof twelve levels deep is a design still to make) */
	@media (max-width: 600px) {
		.facts,
		.after,
		.cases {
			margin-left: calc(-1 * max(0px, var(--x) - 6 * var(--indent)));
			position: relative;
			background: inherit;
		}
	}
	/* On a phone the chain leaves the nesting indent: its lines need the width. */
	@media (max-width: 600px) {
		.chains {
			margin-left: calc(-1 * var(--x) - 2.25rem + 0.25rem);
			position: relative;
			background: inherit;
		}
	}
	.more-args {
		border: 0;
		background: none;
		padding: 0 0.2rem;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-2);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.using {
		color: var(--ink);
	}
	/* one of our words and what it introduces: never broken between them; a formula
	   in it that does not fit on the rest of the line moves down whole */
	/* `from a and b`: the space between the glued pieces (the markup's is trimmed at the block's edge) */
	.from > .glue + .glue {
		margin-left: 0.25em;
	}
	.glue {
		display: inline-block;
		max-width: 100%;
		white-space: nowrap;
	}
	/* A label sits at the first line of what it labels: a word, a chip or a formula of several
	   lines stands on its first line in the sentence (defect 77) */
	.glue,
	.expr {
		baseline-source: first;
	}
	/* the word and what it introduces as far apart as any two things on the line
	   (0.4rem): the space between them in the markup, and the rest as a margin */
	.glue > :global(*:first-child) {
		margin-right: calc(0.4rem - 0.25em);
	}
	.glue :global(.formula:not(.clip)) {
		white-space: pre-wrap;
	}
	/* a word and a formula after it in a phrase: the formula takes the rest of the line beside
	   the word and breaks there, or, with less left than it or 8em, starts the next line (kept on one
	   line with the word, a formula ran past the line's end) */
	.glue.phrase {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.4rem;
	}
	.glue.phrase > :global(*:first-child) {
		margin-right: 0;
	}
	/* a formula on the line after its word hangs one step under it (defect 112): the
	   phrase's padding, taken back on the word's own line */
	.glue.phrase {
		padding-left: min(1em, 6cqi);
	}
	.glue.phrase > :global(*:first-child) {
		margin-left: calc(-1 * min(1em, 6cqi));
	}
	.phrase > .tail:global([data-own]) {
		flex-basis: 100%;
	}
	.phrase > .tail {
		flex: 1 1 var(--basis, 4em);
		min-width: 0;
		white-space: normal;
	}
	/* `.symm` after its receiver: the same chip, its own card */
	.suffix {
		color: var(--ink-2);
	}
	.uname {
		font-family: var(--math);
	}
	.sep {
		color: var(--ink-3);
		margin-right: 0.25rem;
	}
	.closed {
		color: var(--green);
		display: inline-block;
		vertical-align: -1px;
	}
	/* the tick with the last word of its sentence: no break between them (rule 11) */
	.nobr,
	.uname {
		white-space: nowrap;
	}
	/* a short list moves to the next line whole rather than parting (defect 87) */
	.using {
		display: inline-block;
		max-width: 100%;
		baseline-source: first;
	}
	:is(.nobr, .uname, .glue) > .closed {
		margin-left: 0.4rem;
	}
	@media (prefers-reduced-motion: no-preference) {
		.closed path {
			stroke-dasharray: 12;
			animation: draw 220ms ease-out both;
		}
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 12;
		}
		to {
			stroke-dashoffset: 0;
		}
	}

	/* A proof folded into its row: a one-row proof, or side proofs. */
	.inline > :global(*) {
		margin-right: 0.4rem;
	}
	.inline > :global(*:last-child) {
		margin-right: 0;
	}
	/* the Lean of a proof at the row's edge: a chip (app.css, data-box), outlined */
	.proof {
		color: var(--ink);
		background: var(--surface);
		border-color: var(--hairline-strong);
		cursor: pointer;
		text-align: left;
	}
	.proof code {
		font: inherit;
	}
	.proof.hatched {
		color: var(--ink-2);
		background: repeating-linear-gradient(
			-45deg,
			color-mix(in srgb, var(--grey) 16%, transparent) 0 1px,
			var(--surface) 1px 5px
		);
	}
	.proof:hover {
		border-color: var(--ink-3);
		color: var(--ink);
	}
	.side-chip {
		color: var(--ink-2);
	}
	.side-chip.on {
		border-color: var(--ink-3);
	}
	.plus {
		color: var(--ink-3);
		margin-right: 0.3rem;
	}
	.side-rows {
		margin: 0.3rem 0 0.2rem -0.4rem;
		padding: 0.1rem 0 0.1rem 0;
		border-left: 2px solid var(--hairline-strong);
		background: repeating-linear-gradient(
			-45deg,
			color-mix(in srgb, var(--grey) 6%, transparent) 0 1px,
			transparent 1px 7px
		);
		border-radius: 0 4px 4px 0;
	}

	.facts,
	.after,
	.cases {
		font-size: 1rem;
		line-height: 1.45rem;
		margin-top: 0.05rem;
	}
	.fact,
	.goal,
	.case-line {
		padding-left: 0.1rem;
	}
	/* New facts flow side by side; a long one takes its own line. */
	.facts {
		display: flex;
		flex-wrap: wrap;
		column-gap: 1.5rem;
	}
	/* a label (`h :`, `⊢`) and its statement: the statement takes the rest of the line
	   beside it and breaks there, never leaving the label alone (rule 9, defects 63, 65) */
	.stated {
		display: inline-flex;
		align-items: baseline;
		column-gap: 0.25em;
		max-width: 100%;
	}
	.stated > :global(*) {
		flex: none;
	}
	.stated > :global(:last-child) {
		flex: 0 1 auto;
		min-width: 0;
	}
	.replaced {
		color: var(--violet);
		font-family: var(--sans);
		font-size: 0.8rem;
		margin-right: 0.3rem;
	}
	.turnstile {
		color: var(--ink-3);
		margin-right: 0.45rem;
	}
	.stated > .turnstile {
		margin-right: calc(0.45rem - 0.25em);
	}
	/* a case tag: a chip (app.css, data-box) */
	.case {
		color: var(--case-ink);
		background: var(--case-bg);
		margin-right: var(--s-2);
	}
	/* beside a statement that may run to several lines: centred on its first line */
	.case-head > .case,
	.line.tagged > .case {
		align-self: flex-start;
		margin-top: calc((var(--lh) - 20px) / 2);
	}
	.line {
		--lh: 1.6rem;
	}
	.cases {
		--lh: 1.45rem;
	}
	.case-line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.15rem 0.6rem;
	}
	.case-fact {
		color: var(--ink);
	}
	.case-head {
		display: inline-flex;
		align-items: baseline;
		column-gap: 0.6rem;
		max-width: 100%;
		min-width: 0;
	}
	.case-head > :global(*) {
		flex: none;
	}
	.case-head > :global(:last-child:not(.case)) {
		flex: 0 1 auto;
		min-width: 0;
	}
	/* ⊢ and its statement: the statement starts beside it and its lines hang from there (rule 9) */
	.labelled {
		display: flex;
		align-items: baseline;
		flex: 1 1 8em;
		min-width: 0;
	}
	.labelled > :global(.formula) {
		min-width: 0;
	}

	.meta {
		grid-column: 4;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		min-width: 7.5rem;
		gap: 0.6rem;
		height: 1.6rem;
		padding-left: 0.75rem;
	}
	.weight {
		font-family: var(--sans);
		font-size: 0.8125rem;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.folded .weight {
		color: var(--ink);
		font-weight: 600;
	}
	/* the Lean word at the row's edge: a chip (app.css, data-box) */
	.tag {
		color: var(--ink-3);
		background: transparent;
		cursor: pointer;
		white-space: nowrap;
		max-width: 7rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tag:hover {
		color: var(--ink);
		background: color-mix(in srgb, var(--ink) 6%, transparent);
	}
	.tag.on {
		color: var(--surface);
		background: var(--ink);
	}

	/* Automation: hatched. */
	.machine .body {
		background: repeating-linear-gradient(
			-45deg,
			color-mix(in srgb, var(--grey) 13%, transparent) 0 1px,
			transparent 1px 6px
		);
		border-radius: 4px;
		padding: 0 0.4rem;
		margin-left: -0.4rem;
	}
	.machine .code {
		color: var(--ink-2);
	}

	/* Block headers: a quiet band naming what the block proves. */
	/* a formula box (app.css, data-box), its text on the line of the rows' text */
	.row.header .body {
		background: var(--surface);
		border: var(--line) solid var(--hairline);
		margin-left: calc(-1 * (var(--inset) + var(--line)));
	}

	.row.side .body {
		font-size: 0.95rem;
	}

	.unknown .code {
		color: var(--ink);
	}

	.lean {
		margin: 0.15rem 0.5rem 0.5rem calc(var(--x) + 2.25rem);
	}
	/* a formula box (app.css, data-box) in the mono face */
	.lean pre {
		--sink: var(--sink-mono);
		margin: 0;
		background: var(--surface);
		border: var(--line) solid var(--hairline);
		font-family: var(--mono);
		font-size: 0.78rem;
		line-height: 1.25rem;
		color: var(--ink);
		overflow-x: auto;
		white-space: pre;
	}
	/* one line of Lean: its number in a column of its own, then its text */
	.l {
		display: block;
	}
	.ln {
		display: inline-block;
		width: 2.5rem;
		color: var(--ink-3);
		user-select: none;
		text-align: right;
		padding-right: 0.9rem;
	}
	/* on a phone a long line wraps: the continuation hangs two characters past the
	   line's own start, under no number */
	@media (max-width: 600px) {
		.lean pre {
			overflow-x: visible;
			white-space: pre-wrap;
		}
		.l {
			display: grid;
			grid-template-columns: 2.5rem minmax(0, 1fr);
		}
		.ln {
			display: block;
			width: auto;
		}
		.t {
			padding-left: calc((var(--ind) + 2) * 1ch);
			text-indent: calc((var(--ind) + 2) * -1ch);
			overflow-wrap: break-word;
		}
	}

	@media (max-width: 600px) {
		.row {
			grid-template-columns: var(--x) 2rem minmax(0, 1fr) auto;
		}
		.rail {
			left: calc(var(--s-8) + var(--at) + 1.5rem - 7px);
		}
		.body {
			font-size: 1rem;
		}
		.meta {
			min-width: 0;
			padding-left: 0.35rem;
			gap: 0.3rem;
		}
		.weight {
			font-size: 0.75rem;
		}
	}
</style>
