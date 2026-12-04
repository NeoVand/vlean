/**
 * The side-by-side page's choices, remembered between visits: the view, the
 * notes on Lean words, the theme. Symbols (typeset or as typed) are the
 * reader's lens (`lens.typeset`), shared with the other pages.
 */
const KEY = 'vlean.side';
const THEME_KEY = 'vlean.theme';

export type View = 'side' | 'reading' | 'lean';
export type Theme = 'system' | 'light' | 'dark';

class Prefs {
	view = $state<View>('side');
	explain = $state(true);
	theme = $state<Theme>('system');
	loaded = false;

	load() {
		if (this.loaded || typeof localStorage === 'undefined') return;
		this.loaded = true;
		try {
			const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { view?: View; explain?: boolean };
			if (s.view === 'side' || s.view === 'reading' || s.view === 'lean') this.view = s.view;
			if (typeof s.explain === 'boolean') this.explain = s.explain;
		} catch {
			// a damaged entry is the same as none
		}
		const t = document.documentElement.dataset.theme;
		this.theme = t === 'light' || t === 'dark' ? t : 'system';
	}

	save() {
		try {
			localStorage.setItem(KEY, JSON.stringify({ view: this.view, explain: this.explain }));
		} catch {
			// not remembered: this page keeps it
		}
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
