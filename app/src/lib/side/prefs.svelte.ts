/**
 * The side-by-side page's choices, remembered between visits: the view, how
 * much the reading says (everything on the shelf, steps and reasons in the
 * tutorial, each remembered apart), symbols (typeset unless the reader chose
 * otherwise), the theme.
 */
import { lens } from '#lib/ui/lens.svelte.js';

const KEY = 'vlean.side';
const THEME_KEY = 'vlean.theme';

export type View = 'side' | 'reading' | 'lean';
export type Theme = 'system' | 'light' | 'dark';
/**
 * How much the reading says: each step's sentence; and its reasons and what
 * changed; and the notes on Lean words, library descriptions and the guide's
 * notes beside single steps.
 */
export type Level = 'steps' | 'reasons' | 'all';
const isLevel = (x: unknown): x is Level => x === 'steps' || x === 'reasons' || x === 'all';
/** The old setting "Explain Lean words": on is everything, off is steps and reasons. */
const fromExplain = (on: boolean): Level => (on ? 'all' : 'reasons');

interface Saved {
	view?: View;
	level?: Level;
	levelLearn?: Level;
	/** Saved before the levels: read once, then replaced by `level`. */
	explain?: boolean;
	explainLearn?: boolean;
	typeset?: boolean;
}

class Prefs {
	view = $state<View>('side');
	levelShelf = $state<Level>('all');
	levelLearn = $state<Level>('reasons');
	/** The page is a chapter of the tutorial. */
	learn = $state(false);
	typeset = $state(true);
	theme = $state<Theme>('system');
	loaded = false;

	get level(): Level {
		return this.learn ? this.levelLearn : this.levelShelf;
	}
	set level(l: Level) {
		if (this.learn) this.levelLearn = l;
		else this.levelShelf = l;
	}

	load() {
		if (typeof localStorage === 'undefined') return;
		if (!this.loaded) {
			this.loaded = true;
			try {
				const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved;
				if (s.view === 'side' || s.view === 'reading' || s.view === 'lean') this.view = s.view;
				if (isLevel(s.level)) this.levelShelf = s.level;
				else if (typeof s.explain === 'boolean') this.levelShelf = fromExplain(s.explain);
				if (isLevel(s.levelLearn)) this.levelLearn = s.levelLearn;
				else if (typeof s.explainLearn === 'boolean') this.levelLearn = fromExplain(s.explainLearn);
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
				level: this.levelShelf,
				levelLearn: this.levelLearn,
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
