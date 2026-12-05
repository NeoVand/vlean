/**
 * Whether the page's formulas have settled. A formula too wide for its column is
 * drawn once, measured, and drawn again in a form that fits (a sentence's formula
 * as Lean prints it, a range beside its sign, a smaller hang); each such look is
 * waited for here. The page's root carries `data-settled` once none is waited
 * for and the faces have come in; a look started again (a resize, a face that
 * came in, a formula drawn anew) takes it away until that look is done. A test
 * that measures the page waits for it, and for nothing else.
 */
let pending = 0;
let frame = 0;

function mark() {
	if (typeof document === 'undefined') return;
	const root = document.documentElement;
	root.removeAttribute('data-settled');
	cancelAnimationFrame(frame);
	if (pending > 0) return;
	// two frames: what a look changed is drawn, and any look it started has begun
	frame = requestAnimationFrame(() => {
		frame = requestAnimationFrame(() => {
			if (pending > 0) return;
			if (document.fonts.status === 'loaded') root.setAttribute('data-settled', '');
			else void document.fonts.ready.then(mark);
		});
	});
}

/** A look begins; the function returned ends it (a second call does nothing). */
export function busy(): () => void {
	pending++;
	mark();
	let done = false;
	return () => {
		if (done) return;
		done = true;
		pending--;
		mark();
	};
}

/**
 * A look in the next frame, waited for until it has run: `run` once per frame at
 * most, however often it is asked for; or at once (`now`). `stop` cancels it (and
 * ends the wait).
 */
export function lookLater(run: () => void): {
	ask: () => void;
	now: () => void;
	stop: () => void;
} {
	let id = 0;
	let end: (() => void) | null = null;
	return {
		/**
		 * At once: from a ResizeObserver's callback, after layout and before paint, so the
		 * form that fits is the one drawn (a look asked for a frame later is done now).
		 */
		now() {
			cancelAnimationFrame(id);
			const e = end;
			end = null;
			try {
				run();
			} finally {
				e?.();
			}
		},
		ask() {
			end ??= busy();
			cancelAnimationFrame(id);
			id = requestAnimationFrame(() => {
				const e = end;
				end = null;
				try {
					run();
				} finally {
					e?.();
				}
			});
		},
		stop() {
			cancelAnimationFrame(id);
			end?.();
			end = null;
		}
	};
}

/** The page's first look: settled once the faces are in, if no formula asks to be measured. */
export function settleStart() {
	busy()();
}

/**
 * One observer for every formula's column. Its callback comes after layout and
 * before paint: a formula that no longer fits is drawn in the form that does
 * before the reader sees it. A look that changes a formula changes its column's
 * height, and that of every box around it; observed still, the browser would
 * report a loop. So once a look has changed something, nothing is observed until
 * the next frame, when all is observed again (each column then looked at once more).
 */
const watched = new Map<Element, Set<() => void>>();
let observer: ResizeObserver | null = null;
let dirty = false;
let paused = 0;
let resume: (() => void) | null = null;

/** Said by a look that changed what is drawn. */
export function touched() {
	dirty = true;
}

function looks(entries: ResizeObserverEntry[]) {
	dirty = false;
	const done = new Set<() => void>();
	for (const e of entries)
		for (const f of watched.get(e.target) ?? [])
			if (!done.has(f)) {
				done.add(f);
				f();
			}
	if (!dirty || paused) return;
	dirty = false;
	for (const el of watched.keys()) observer!.unobserve(el);
	resume = busy();
	paused = requestAnimationFrame(() => {
		paused = 0;
		for (const el of watched.keys()) observer!.observe(el);
		const end = resume;
		resume = null;
		// (the looks the observing again brings come before the next paint)
		requestAnimationFrame(() => end?.());
	});
}

/** Look at `column` whenever its size changes, and once now; the function returned stops it. */
export function watch(column: Element, look: () => void): () => void {
	observer ??= new ResizeObserver(looks);
	const set = watched.get(column) ?? new Set();
	const fresh = !watched.has(column);
	watched.set(column, set);
	set.add(look);
	if (!paused) {
		// (observed already: observed anew, so that the first look comes, as for a new one)
		if (!fresh) observer.unobserve(column);
		observer.observe(column);
	}
	return () => {
		const s = watched.get(column);
		if (!s) return;
		s.delete(look);
		if (s.size) return;
		watched.delete(column);
		observer?.unobserve(column);
	};
}
