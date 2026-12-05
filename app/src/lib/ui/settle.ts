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
 *
 * That ends when a whole pass changes nothing. A look that changes something on
 * every pass (an engine that measures a box differently once it has been changed)
 * would keep the page at work for as long as it is open: after `MAX_PASSES` passes
 * in a row that changed something, nothing is observed again until the window
 * changes, the faces come in or the reader presses something (a level, a fold), the page is settled as it stands, and one warning
 * names what the last passes changed. A fault in one engine costs a pixel there,
 * not a page that never rests.
 */
const MAX_PASSES = 4;
const watched = new Map<Element, Set<() => void>>();
let observer: ResizeObserver | null = null;
let changes: string[] = [];
let paused = 0;
let resume: (() => void) | null = null;
/** Passes in a row that changed something, and what the last ones changed. */
let streak = 0;
let lastChanges: string[][] = [];
/** Past the bound: not observed again until the window or the faces change, or a press. */
let resting = false;

/**
 * For the browser tests: how many passes of the looks changed something, and how
 * often the bound was reached. A page at rest adds to neither.
 */
type ForTests = { changingPasses: number; boundReached: number };
function forTests(): ForTests | null {
	if (typeof window === 'undefined') return null;
	const w = window as unknown as { __vleanLooksForTests?: ForTests };
	return (w.__vleanLooksForTests ??= { changingPasses: 0, boundReached: 0 });
}

/**
 * Said by a look that changed what is drawn, and only then (each look compares
 * what it would set with what is set): `what` names the change, the formula and
 * the numbers before and after, for the warning should the page not come to rest.
 */
export function touched(what: string) {
	changes.push(what);
}

/** The first changes of a pass, and how many more (a page of formulas can say hundreds). */
function shown(c: string[]): string {
	const more = c.length > 12 ? `\n  … and ${c.length - 12} more` : '';
	return c.slice(0, 12).join('\n  ') + more;
}

function observeAll() {
	for (const el of watched.keys()) observer!.observe(el);
}

function wake() {
	if (!resting || !observer) return;
	resting = false;
	streak = 0;
	lastChanges = [];
	if (!paused) observeAll();
}

function looks(entries: ResizeObserverEntry[]) {
	changes = [];
	const done = new Set<() => void>();
	for (const e of entries)
		for (const f of watched.get(e.target) ?? [])
			if (!done.has(f)) {
				done.add(f);
				f();
			}
	if (!changes.length) {
		if (!paused) streak = 0;
		return;
	}
	const t = forTests();
	if (t) t.changingPasses++;
	if (paused) return;
	streak++;
	lastChanges = [...lastChanges.slice(-1), changes];
	for (const el of watched.keys()) observer!.unobserve(el);
	if (streak > MAX_PASSES) {
		// nothing observed again until the window or the faces change: the page rests as it is
		resting = true;
		if (t) t.boundReached++;
		console.warn(
			`vlean: the formulas' looks changed something on ${MAX_PASSES + 1} passes in a row; ` +
				`the page is left as it stands. The last two passes changed:\n` +
				lastChanges.map((c, i) => `pass ${i + 1}:\n  ${shown(c)}`).join('\n')
		);
		return;
	}
	resume = busy();
	paused = requestAnimationFrame(() => {
		paused = 0;
		if (!resting) observeAll();
		const end = resume;
		resume = null;
		// (the looks the observing again brings come before the next paint)
		requestAnimationFrame(() => end?.());
	});
}

/** Look at `column` whenever its size changes, and once now; the function returned stops it. */
export function watch(column: Element, look: () => void): () => void {
	if (!observer) {
		observer = new ResizeObserver(looks);
		addEventListener('resize', wake);
		// a press may change what is on the page (a level, a fold opened): looked at again
		addEventListener('click', wake, true);
		document.fonts?.addEventListener('loadingdone', wake);
	}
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

/** Numbers apart by less than this are the same in a drawing: no reader sees the move. */
export const DRAWN_ALIKE = 0.75;

/**
 * Two drawings, each as text (JSON, path data), are the same when they differ only in
 * their numbers, and each number by less than `DRAWN_ALIKE`. (Rounding each number and
 * comparing the texts still flips for a number that sits on a rounding edge.)
 */
export function sameDrawing(a: string, b: string): boolean {
	if (a === b) return true;
	const NUM = /-?\d+(?:\.\d+)?(?:e-?\d+)?/gu;
	if (a.replace(NUM, '#') !== b.replace(NUM, '#')) return false;
	const x = a.match(NUM) ?? [];
	const y = b.match(NUM) ?? [];
	return x.every((n, i) => Math.abs(Number(n) - Number(y[i])) < DRAWN_ALIKE);
}

/** A unit's room at its end smaller than this is none: no trim is begun for it. */
export const ROOM = 2;
/** A trim that is set is not made larger for a room that measures larger by no more than this. */
export const WOBBLE = 1.5;
/** A trim that is set never stands further past the room measured than this. */
export const PAST = 0.5;

/**
 * The trim a unit of a formula gets at its end: `before` is the trim that is set (0 for
 * none), `room` the room measured with every trim taken off. Both in px.
 *
 * No trim is begun for a room under 2 px: no reader sees it, and Firefox measures one of
 * a pixel after a set-builder's closing part on one pass and none on the next. A trim
 * that is set is compared with the room measured, not with what would be set, and it
 * gives way in one direction only. It stands while the room is no more than half a pixel
 * under it and no more than the wobble over it. Under a smaller room it comes down to
 * that room, so that what follows is never drawn into the unit's last glyph; and from
 * there the larger measure of a wobbling room leaves it be. So a room that measures now
 * one value and now another, less than the wobble apart, moves its trim twice at most.
 */
export function trimFor(before: number, room: number): number {
	if (before <= 0) return room >= ROOM ? room : 0;
	if (room < before - PAST) return room >= PAST / 2 ? room : 0;
	if (room - before <= WOBBLE || room < ROOM) return before;
	return room;
}
