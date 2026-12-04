/**
 * Lenses: layers over the same page, switched on and off from the header.
 * Their state is kept across pages (and visits) in local storage.
 */
const KEY = 'vlean.lens';

interface Saved {
	threads: boolean;
	lean: boolean;
}

class Lens {
	threads = $state(false);
	lean = $state(false);
	/** Whether the saved state has been read (after the first render, so hydration matches). */
	loaded = false;

	load() {
		if (this.loaded || typeof localStorage === 'undefined') return;
		this.loaded = true;
		try {
			const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
			this.threads = !!s.threads;
			this.lean = !!s.lean;
		} catch {
			// a damaged entry is the same as none
		}
	}

	save() {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(KEY, JSON.stringify({ threads: this.threads, lean: this.lean }));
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
