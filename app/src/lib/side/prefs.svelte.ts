/**
 * The side-by-side page's choices, remembered between visits: the view, the
 * notes on Lean words (on for the shelf, off in the tutorial, each remembered
 * apart), symbols (typeset unless the reader chose otherwise), the theme.
 */
import { lens } from '#lib/ui/lens.svelte.js';

const KEY = 'vlean.side';
const THEME_KEY = 'vlean.theme';

export type View = 'side' | 'reading' | 'lean';
export type Theme = 'system' | 'light' | 'dark';

interface Saved {
	view?: View;
	explain?: boolean;
	explainLearn?: boolean;
	typeset?: boolean;
}

class Prefs {
	view = $state<View>('side');
	explainShelf = $state(true);
	explainLearn = $state(false);
	/** The page is a chapter of the tutorial. */
	learn = $state(false);
	typeset = $state(true);
	theme = $state<Theme>('system');
	loaded = false;

	get explain() {
		return this.learn ? this.explainLearn : this.explainShelf;
	}
	set explain(on: boolean) {
		if (this.learn) this.explainLearn = on;
		else this.explainShelf = on;
	}

	load() {
		if (typeof localStorage === 'undefined') return;
		if (!this.loaded) {
			this.loaded = true;
			try {
				const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved;
				if (s.view === 'side' || s.view === 'reading' || s.view === 'lean') this.view = s.view;
				if (typeof s.explain === 'boolean') this.explainShelf = s.explain;
				if (typeof s.explainLearn === 'boolean') this.explainLearn = s.explainLearn;
				if (typeof s.typeset === 'boolean') this.typeset = s.typeset;
			} catch {
				// a damaged entry is the same as none
			}
			const t = document.documentElement.dataset.theme;
			this.theme = t === 'light' || t === 'dark' ? t : 'system';
		}
		// these pages' own choice of symbols, laid over the reader's lens for as long as they are open
		lens.typeset = this.typeset;
	}

	save() {
		try {
			const s: Saved = {
				view: this.view,
				explain: this.explainShelf,
				explainLearn: this.explainLearn,
				typeset: this.typeset
			};
			localStorage.setItem(KEY, JSON.stringify(s));
		} catch {
			// not remembered: this page keeps it
		}
	}

	setTypeset(on: boolean) {
		this.typeset = on;
		lens.typeset = on;
		this.save();
	}

	setTheme(t: Theme) {
		this.theme = t;
		const root = document.documentElement;
		if (t === 'system') delete root.dataset.theme;
		else root.dataset.theme = t;
		try {
			if (t === 'system') localStorage.removeItem(THEME_KEY);
			else localStorage.setItem(THEME_KEY, t);
		} catch {
			// not remembered
		}
	}
}

export const prefs = new Prefs();
