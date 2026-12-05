/**
 * The side-by-side page's choices, remembered between visits: the view, how
 * much the reading says (steps on the shelf, steps and reasons in the
 * tutorial, each remembered apart, and only once the reader chose it), symbols
 * (typeset unless the reader chose otherwise), the theme. A level asked for
 * in the address (`?detail=`), and a view (`?view=`), is for that page while it is open: not saved.
 */
import { lens } from '#lib/ui/lens.svelte.js';

const KEY = 'vlean.side';
const THEME_KEY = 'vlean.theme';

/** `picture`: the Lean, and beside it the picture of how each proof moves, row for row (a trial). */
export type View = 'side' | 'reading' | 'lean' | 'picture';
const isView = (x: unknown): x is View =>
	x === 'side' || x === 'reading' || x === 'lean' || x === 'picture';
export type Theme = 'system' | 'light' | 'dark';
/**
 * How much the reading says: each step's sentence; and its reasons and what
 * changed; and the notes on Lean words, library descriptions and the guide's
 * notes beside single steps.
 */
export type Level = 'steps' | 'reasons' | 'all';
const isLevel = (x: unknown): x is Level => x === 'steps' || x === 'reasons' || x === 'all';
/** The words of the address's `?detail=`, to a level. */
const ADDRESS: Record<string, Level> = { steps: 'steps', reasons: 'reasons', everything: 'all' };
/** The level a page of the shelf opens at (and the welcome page's example is drawn at). */
export const SHELF_LEVEL: Level = 'steps';
const SHELF = SHELF_LEVEL;
/**
 * An old saved level, or else an old "Explain Lean words" (on: everything, off: steps
 * and reasons), counted only where it differs from what was then the default.
 */
function oldChoice(level: unknown, explain: unknown, was: Level): Level | undefined {
	const l = isLevel(level)
		? level
		: typeof explain === 'boolean'
			? explain
				? 'all'
				: 'reasons'
			: undefined;
	return l === was ? undefined : l;
}
const LEARN: Level = 'reasons';

interface Saved {
	view?: View;
	/** The level the reader chose, on the shelf and in the tutorial; absent until they chose one. */
	detail?: Level;
	detailLearn?: Level;
	/**
	 * Saved before (read, never written): round 1's levels and "Explain Lean words", which
	 * were written whenever anything was saved. A value equal to its old default says nothing.
	 */
	level?: Level;
	levelLearn?: Level;
	explain?: boolean;
	explainLearn?: boolean;
	typeset?: boolean;
}

class Prefs {
	view = $state<View>('side');
	/** The view the reader chose with a press: the one saved (`?view=` is not). */
	chosenView: View = 'side';
	levelShelf = $state<Level>(SHELF);
	levelLearn = $state<Level>(LEARN);
	/** The levels the reader chose with a press: only these are saved. */
	chosenShelf: Level | undefined;
	chosenLearn: Level | undefined;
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
				if (isView(s.view)) this.chosenView = s.view;
				this.chosenShelf = isLevel(s.detail) ? s.detail : oldChoice(s.level, s.explain, 'all');
				this.chosenLearn = isLevel(s.detailLearn)
					? s.detailLearn
					: oldChoice(s.levelLearn, s.explainLearn, 'reasons');
				if (typeof s.typeset === 'boolean') this.typeset = s.typeset;
			} catch {
				// a damaged entry is the same as none
			}
			const t = document.documentElement.dataset.theme;
			this.theme = t === 'light' || t === 'dark' ? t : 'system';
		}
		// each page opens at the reader's choice, or the default; `?detail=` in the address
		// sets the level for this page while it is open, and is not saved (a press is)
		this.levelShelf = this.chosenShelf ?? SHELF;
		this.levelLearn = this.chosenLearn ?? LEARN;
		const params = new URLSearchParams(location.search);
		const view = params.get('view');
		this.view = isView(view) ? view : this.chosenView;
		const asked = ADDRESS[new URLSearchParams(location.search).get('detail') ?? ''];
		if (asked) this.level = asked;
		// these pages' own choice of symbols, laid over the reader's lens for as long as they are open
		lens.typeset = this.typeset;
	}

	save() {
		try {
			const s: Saved = {
				view: this.chosenView,
				detail: this.chosenShelf,
				detailLearn: this.chosenLearn,
				typeset: this.typeset
			};
			localStorage.setItem(KEY, JSON.stringify(s));
		} catch {
			// not remembered: this page keeps it
		}
	}

	/** The reader's choice of view: kept and saved. */
	chooseView(v: View) {
		this.view = v;
		this.chosenView = v;
		this.save();
	}

	/** The reader's choice of level, for the kind of page open (shelf or tutorial): kept and saved. */
	choose(l: Level) {
		this.level = l;
		if (this.learn) this.chosenLearn = l;
		else this.chosenShelf = l;
		this.save();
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
