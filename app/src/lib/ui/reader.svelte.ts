/**
 * The reader's shared state: what is folded, which row is selected, which
 * rows show their Lean text, and which panels are open. The page, the "Still
 * to show" bar, the board and the strip all follow the one selection.
 */
import { SvelteSet } from 'svelte/reactivity';
import {
	allBlocks,
	allDecks,
	ancestors,
	boardAfter,
	boardAtStep,
	constantUses,
	factAt,
	foldDecls,
	initialOpen,
	nextLevel,
	rowsOfKind,
	stateOf,
	stopsOf,
	threadsOf,
	visibleRows,
	type LineRef,
	type ProofModel,
	type Row,
	type Thread,
	type ThreadUse,
	type Threads
} from '#lib/derive/index.js';

/** A result of the file whose uses in this proof are lit (a ring followed from the file's page). */
export interface LitUses {
	name: string;
	uses: ThreadUse[];
}

/** A visible row with the rows of its open side proofs, which are drawn inside it. */
export interface Item {
	row: Row;
	side: Item[];
}

/** Group the rows of open side proofs under the row they belong to (they follow it in page order). */
export function nest(model: ProofModel, rows: Row[]): Item[] {
	const out: Item[] = [];
	let i = 0;
	const under = (r: Row, ids: Set<string>) => {
		let p: Row | undefined = r;
		while (p) {
			if (ids.has(p.id)) return true;
			p = p.parentId ? model.byId.get(p.parentId) : undefined;
		}
		return false;
	};
	while (i < rows.length) {
		const row = rows[i++];
		const item: Item = { row, side: [] };
		if (row.side?.length) {
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local, never reactive
			const ids = new Set(row.side.map((s) => s.id));
			const inner: Row[] = [];
			while (i < rows.length && under(rows[i], ids)) inner.push(rows[i++]);
			item.side = nest(model, inner);
		}
		out.push(item);
	}
	return out;
}

export class Reader {
	readonly model: ProofModel;
	open: SvelteSet<string>;
	/** Decks (sibling blocks with identical bodies) shown as separate blocks. */
	decks = new SvelteSet<string>();
	leanShown = new SvelteSet<string>();
	selected = $state<string | null>(null);
	/**
	 * A line of the selected row's chain, when the selection is a state inside
	 * the row; null: the row itself. The row stays `selected` either way.
	 */
	line = $state.raw<LineRef | null>(null);
	/** Rows whose chain is open. */
	chainsOpen = new SvelteSet<string>();
	/** The row nearest the top of the viewport, tracked while scrolling. */
	topmost = $state<string | null>(null);
	/** Rows on screen, first and last, for the strip's window. */
	window = $state<[string, string] | null>(null);
	keys = $state(false);
	/** The board's sheet on narrow screens. */
	sheet = $state(false);
	/** The find palette. */
	finding = $state(false);

	/** Facts as threads, computed once per declaration. */
	readonly threads: Threads;
	/** The fact under the pointer or keyboard focus. */
	hoverFact = $state<string | null>(null);
	/** The selected fact (a thread id); separate from the selected row. */
	fact = $state<string | null>(null);
	/** Facts kept lit. */
	pins = new SvelteSet<string>();
	/** A result of the file whose uses here are lit. */
	uses = $state.raw<LitUses | null>(null);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
	usesAt = $derived.by(() => new Map((this.uses?.uses ?? []).map((u) => [u.row, u])));
	/** A tactic kind whose rows are lit (from its card's "in this proof"). */
	kindLit = $state<string | null>(null);
	/** The rows of the lit tactic kind, everything unfolded. */
	kindRows = $derived.by(
		() =>
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
			new Set(
				this.kindLit ? rowsOfKind(this.model, this.kindLit).map((r) => r.id) : ([] as string[])
			)
	);
	/** A variable piece of a formula under the pointer or keys: its board line is lit. */
	pointed = $state<{ ref?: string; name: string } | null>(null);

	factThread = $derived.by(() => (this.fact ? (this.threads.byFVar.get(this.fact) ?? null) : null));

	/** Threads lit: hovered, selected or pinned. */
	lit = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Set<string>(this.pins);
		if (this.fact) out.add(this.fact);
		if (this.hoverFact) out.add(this.hoverFact);
		return out;
	});

	visible = $derived.by(() => visibleRows(this.model, this.open, this.decks));

	items = $derived.by(() => nest(this.model, this.visible));

	/** Whether the page has finished its first render: rows animate only after that. */
	ready = $state(false);

	selectedRow = $derived.by(() =>
		this.selected ? (this.model.byId.get(this.selected) ?? null) : null
	);

	/** The row whose enclosing claims the sticky bar shows. */
	current = $derived.by(() => {
		const id = this.selected ?? this.topmost;
		return id ? (this.model.byId.get(id) ?? null) : null;
	});

	chain = $derived.by(() => {
		const r = this.current;
		if (!r) return [] as Row[];
		const up = ancestors(this.model, r);
		return r.children.length && this.open.has(r.id) ? [...up, r] : up;
	});

	/** The recorded state the selected line shows, if a line is selected. */
	lineState = $derived.by(() => stateOf(this.selectedRow, this.line));

	/**
	 * Where things stand after the selected row, or at the selected line inside
	 * it; the start of the proof when nothing is selected.
	 */
	board = $derived.by(() => {
		const r = this.selectedRow;
		const st = this.lineState;
		return r && st ? boardAtStep(this.model, r, st) : boardAfter(this.model, r);
	});

	/** The board's goal tab, for the board it was chosen on (a new board starts at its first goal). */
	#tab = $state<{ row: string | null; tab: number }>({ row: null, tab: 0 });
	get goalTab(): number {
		const row = this.board.row?.id ?? null;
		const t = this.#tab.row === row ? this.#tab.tab : 0;
		return t < this.board.goals.length ? t : 0;
	}
	set goalTab(tab: number) {
		this.#tab = { row: this.board.row?.id ?? null, tab };
	}
	/** The goal the board and the stage show. */
	goal = $derived.by(() => this.board.goals[this.goalTab] ?? this.board.goals[0]);

	/** Facts and objects lit from the stage, a count or a fact between objects (fvar ids). */
	glow = $state<ReadonlySet<string> | null>(null);

	constructor(model: ProofModel) {
		this.model = model;
		this.open = new SvelteSet(initialOpen(model));
		this.threads = threadsOf(model);
	}

	/** Point at a variable piece of a formula; a fact also lights its thread. */
	pointVar(v: { ref?: string; name: string } | null) {
		const before = this.pointed?.ref ? this.threads.byFVar.get(this.pointed.ref) : undefined;
		this.pointed = v;
		const t = v?.ref ? this.threads.byFVar.get(v.ref) : undefined;
		if (t) this.hoverFact = t.id;
		else if (before && this.hoverFact === before.id) this.hoverFact = null;
	}

	/**
	 * Light the uses of a declaration of this file (with its parts: a
	 * generated `ext_iff` is its too), as Lean's record has them. Null: let go.
	 */
	showUses(name: string | null) {
		if (!name) {
			this.uses = null;
			return;
		}
		const { outer } = foldDecls(this.model.data.declarations);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local, never reactive
		const names = new Set([...outer].filter(([, o]) => o === name).map(([n]) => n));
		if (!names.size) names.add(name);
		this.uses = { name, uses: constantUses(this.model, names) };
	}

	/** Light the rows of one tactic kind; the same kind again lets go. */
	lightKind(kind: string | null) {
		this.kindLit = kind !== null && this.kindLit === kind ? null : kind;
	}

	/** The fact a name written on a row refers to. */
	factAt(row: Row, name: string): Thread | null {
		return factAt(this.model, this.threads, row, name);
	}

	selectFact(id: string | null) {
		this.fact = id !== null && this.fact === id ? null : id;
	}

	togglePin(id: string) {
		if (this.pins.has(id)) this.pins.delete(id);
		else this.pins.add(id);
	}

	/** Esc: let go of the selected fact, then of the pins. Returns whether there was one. */
	letGo(): boolean {
		if (this.fact) {
			this.fact = null;
			return true;
		}
		if (this.pins.size) {
			this.pins.clear();
			return true;
		}
		if (this.uses) {
			this.uses = null;
			return true;
		}
		if (this.kindLit) {
			this.kindLit = null;
			return true;
		}
		return false;
	}

	toggle(id: string) {
		if (this.open.has(id)) this.open.delete(id);
		else this.open.add(id);
	}

	/** Open or close all side proofs of a row together. */
	toggleSide(row: Row) {
		const ids = (row.side ?? []).map((s) => s.id);
		const shown = ids.some((id) => this.open.has(id));
		for (const id of ids) {
			if (shown) this.open.delete(id);
			else this.open.add(id);
		}
	}

	toggleDeck(lead: string) {
		if (this.decks.has(lead)) this.decks.delete(lead);
		else this.decks.add(lead);
	}

	foldAll() {
		this.open.clear();
		this.decks.clear();
	}

	unfoldLevel() {
		for (const id of nextLevel(this.model, this.open, this.decks)) this.open.add(id);
	}

	unfoldAll() {
		for (const id of allBlocks(this.model)) this.open.add(id);
		for (const id of allDecks(this.model)) this.decks.add(id);
	}

	/** Whether any row can fold at all: a proof of one flat row has nothing for the fold controls to do. */
	get canFold() {
		return allBlocks(this.model).length > 0 || allDecks(this.model).length > 0;
	}

	get canUnfold() {
		return nextLevel(this.model, this.open, this.decks).length > 0;
	}

	get allOpen() {
		return (
			allBlocks(this.model).every((id) => this.open.has(id)) &&
			allDecks(this.model).every((id) => this.decks.has(id))
		);
	}

	/** Open every block, side proof and deck on the way to a row, so that it is visible. */
	reveal(id: string) {
		const r = this.model.byId.get(id);
		if (!r) return;
		for (const a of [...ancestors(this.model, r), r]) {
			if (a !== r) this.open.add(a.id);
			if (a.same && a.same.index !== 0) this.decks.add(a.same.lead);
		}
	}

	select(id: string | null) {
		this.selected = id;
		this.line = null;
	}

	/** Select a line of a row's chain (its chain opens). */
	selectLine(row: string, ref: LineRef | null) {
		this.selected = row;
		this.line = ref;
		if (ref) this.chainsOpen.add(row);
	}

	toggleChain(row: string) {
		if (this.chainsOpen.has(row)) {
			this.chainsOpen.delete(row);
			if (this.selected === row) this.line = null;
		} else this.chainsOpen.add(row);
	}

	/**
	 * Inside an open chain of the selected row: down enters it, up and down
	 * move among its lines, up from the first returns to the row. Returns null
	 * when the move leaves the chain (down from the last line) or does not
	 * concern it.
	 */
	#stepInChain(delta: number): string | null {
		const r = this.selectedRow;
		if (!r || !this.chainsOpen.has(r.id)) return null;
		const stops = stopsOf(r);
		if (!stops.length) return null;
		const cur = this.line;
		if (!cur) {
			if (delta <= 0) return null;
			this.line = { chain: stops[0].chain, line: stops[0].line };
			return r.id;
		}
		const at = stops.findIndex((s) => s.chain === cur.chain && s.line === cur.line);
		const j = at + delta;
		if (j < 0) {
			this.line = null;
			return r.id;
		}
		if (j < stops.length) {
			this.line = { chain: stops[j].chain, line: stops[j].line };
			return r.id;
		}
		this.line = null;
		return null;
	}

	/** Move the selection among visible rows, and among the lines of an open chain. */
	step(delta: number): string | null {
		const inChain = this.#stepInChain(delta);
		if (inChain) return inChain;
		const list = this.visible;
		if (!list.length) return null;
		const at = this.selected ? list.findIndex((r) => r.id === this.selected) : -1;
		let i: number;
		if (at < 0) {
			const top = this.topmost ? list.findIndex((r) => r.id === this.topmost) : -1;
			i = delta > 0 ? Math.max(top, 0) : Math.max(top, 0);
		} else i = Math.min(list.length - 1, Math.max(0, at + delta));
		this.selected = list[i].id;
		this.line = null;
		return this.selected;
	}

	/** Right: unfold the selected block, or go to its first row if it is open. */
	right(): string | null {
		const r = this.selectedRow;
		if (!r) return this.step(1);
		if (this.line) return r.id;
		const opens = r.children.length > 0;
		if (opens && !this.open.has(r.id)) {
			this.open.add(r.id);
			return r.id;
		}
		if (r.side?.length && !r.side.some((s) => this.open.has(s.id))) {
			this.toggleSide(r);
			return r.id;
		}
		if (r.same && !this.decks.has(r.same.lead)) {
			this.decks.add(r.same.lead);
			return r.id;
		}
		return this.step(1);
	}

	/** Left: fold the selected block, or go to the block around it. */
	left(): string | null {
		const r = this.selectedRow;
		if (!r) return null;
		if (this.line) {
			this.line = null;
			return r.id;
		}
		if (r.children.length && this.open.has(r.id)) {
			this.open.delete(r.id);
			return r.id;
		}
		if (r.side?.some((s) => this.open.has(s.id))) {
			this.toggleSide(r);
			return r.id;
		}
		if (r.parentId) {
			const p = this.model.byId.get(r.parentId);
			if (p?.role === 'side') {
				this.open.delete(p.id);
				this.selected = p.parentId;
				this.line = null;
				return this.selected;
			}
			this.selected = r.parentId;
			this.line = null;
			return r.parentId;
		}
		return r.id;
	}

	toggleLean(id: string) {
		if (this.leanShown.has(id)) this.leanShown.delete(id);
		else this.leanShown.add(id);
	}
}
