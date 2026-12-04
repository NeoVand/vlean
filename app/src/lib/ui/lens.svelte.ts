/**
 * Lenses: layers over the same page, switched on and off from the header.
 * Their state is kept across pages (and visits) in local storage.
 */
const KEY = 'vlean.lens';

interface Saved {
	threads: boolean;
	lean: boolean;
	/** Formulas laid out as mathematics (MathML) rather than as Lean prints them. */
	typeset: boolean;
	/** Statements as Lean states them, rather than as their shape. */
	asLean: boolean;
	/** The stage: a picture of what the proof talks about, at the top of the board. */
	stage: boolean;
	/** The stage's band folded to its counts line. */
	stageFolded: boolean;
	/** The board's granted side in Lean's order rather than by object (a switch on the board). */
	inOrder: boolean;
}

const NAMES: (keyof Saved)[] = [
	'threads',
	'lean',
	'typeset',
	'asLean',
	'stage',
	'stageFolded',
	'inOrder'
];

class Lens {
	threads = $state(false);
	lean = $state(false);
	typeset = $state(false);
	asLean = $state(false);
	stage = $state(false);
	stageFolded = $state(false);
	inOrder = $state(false);
	/** Whether the saved state has been read (after the first render, so hydration matches). */
	loaded = false;

	load() {
		if (this.loaded || typeof localStorage === 'undefined') return;
		this.loaded = true;
		try {
			const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
			for (const k of NAMES) this[k] = !!s[k];
		} catch {
			// a damaged entry is the same as none
		}
	}

	save() {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(NAMES.map((k) => [k, this[k]]))));
		} catch {
			// storage may be unavailable (private windows); the lens still works for this page
		}
	}

	toggle(which: keyof Saved) {
		this[which] = !this[which];
		this.save();
	}
}

export const lens = new Lens();
