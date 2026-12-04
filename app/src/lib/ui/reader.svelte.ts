/**
 * The reader's shared state: what is folded, which row is selected, which
 * rows show their Lean text, and whether the Lean drawer is open.
 */
import { SvelteSet } from 'svelte/reactivity';
import {
	allBlocks,
	ancestors,
	initialOpen,
	nextLevel,
	visibleRows,
	type ProofModel,
	type Row
} from '#lib/derive/index.js';

export class Reader {
	readonly model: ProofModel;
	open: SvelteSet<string>;
	leanShown = new SvelteSet<string>();
	selected = $state<string | null>(null);
	/** The row nearest the top of the viewport, tracked while scrolling. */
	topmost = $state<string | null>(null);
	drawer = $state(false);

	visible = $derived.by(() => visibleRows(this.model, this.open));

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

	constructor(model: ProofModel) {
		this.model = model;
		this.open = new SvelteSet(initialOpen(model));
	}

	toggle(id: string) {
		if (this.open.has(id)) this.open.delete(id);
		else this.open.add(id);
	}

	foldAll() {
		this.open.clear();
	}

	unfoldLevel() {
		for (const id of nextLevel(this.model, this.open)) this.open.add(id);
	}

	unfoldAll() {
		for (const id of allBlocks(this.model)) this.open.add(id);
	}

	get canUnfold() {
		return nextLevel(this.model, this.open).length > 0;
	}

	/** Open every block on the way to a row, so that it is visible. */
	reveal(id: string) {
		const r = this.model.byId.get(id);
		if (!r) return;
		for (const a of ancestors(this.model, r)) this.open.add(a.id);
	}

	select(id: string | null) {
		this.selected = id;
	}

	toggleLean(id: string) {
		if (this.leanShown.has(id)) this.leanShown.delete(id);
		else this.leanShown.add(id);
	}
}
