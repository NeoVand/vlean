/**
 * The file's page state: which result is selected or pointed at (its thread
 * lit), which member of the cast is, how much of each declaration to show,
 * and what is on screen for the strip.
 */
import type { GutterHost } from './ThreadGutter.svelte';

export type Density = 'full' | 'outline';

const KEY = 'vlean.fileDensity';
/** Above this many declarations (after folding) a file opens in outline. */
export const OUTLINE_ABOVE = 12;

export class FileView implements GutterHost {
	/** The selected result (its name). */
	fact = $state<string | null>(null);
	hoverFact = $state<string | null>(null);
	/** The cast member pointed at, and the one selected. */
	castHover = $state<string | null>(null);
	castSel = $state<string | null>(null);
	/** First and last declarations on screen (indexes), for the strip's window. */
	window = $state<[number, number] | null>(null);
	/** The reader's own choice of density; null: the file's default. */
	#chosen = $state<Density | null>(null);
	readonly #count: number;

	constructor(count: number) {
		this.#count = count;
	}

	/** Read the remembered density; in the browser, after the page is first drawn. */
	load() {
		try {
			const v = localStorage.getItem(KEY);
			if (v === 'full' || v === 'outline') this.#chosen = v;
		} catch {
			// no storage (prerendering, private mode): the default holds
		}
	}

	get density(): Density {
		return this.#chosen ?? (this.#count > OUTLINE_ABOVE ? 'outline' : 'full');
	}
	set density(d: Density) {
		this.#chosen = d;
		try {
			localStorage.setItem(KEY, d);
		} catch {
			// remembered for this page only
		}
	}

	lit = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Set<string>();
		if (this.fact) out.add(this.fact);
		if (this.hoverFact) out.add(this.hoverFact);
		return out;
	});

	/** The cast member whose mentions are lit. */
	cast = $derived(this.castHover ?? this.castSel);

	selectFact(id: string | null) {
		this.fact = id !== null && this.fact === id ? null : id;
		if (this.fact) this.castSel = null;
	}

	selectCast(name: string | null) {
		this.castSel = name !== null && this.castSel === name ? null : name;
		if (this.castSel) this.fact = null;
	}

	/** Esc: let go of what is selected. */
	letGo(): boolean {
		if (this.fact || this.castSel) {
			this.fact = null;
			this.castSel = null;
			return true;
		}
		return false;
	}
}
