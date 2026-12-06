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
 * A look is a function, or a generator that reads and writes in turns: it reads
 * what it needs, yields, writes what it decided, yields, and so on, always in that
 * order (a turn with nothing to do is an empty one). The looks of a pass are run
 * together, turn by turn: every look's reads, then every look's writes. So the
 * browser lays the page out once for each turn of reads, not once for each
 * formula, as it must when one formula's writes come before the next one's reads.
 */
export type Look = () => Generator<void, void, void> | void;

/**
 * The ranks of the looks of a pass, run one after another: a rank begins once the one
 * before it has ended, so that no look ever measures what another has half written.
 * `drawing`: those that change a formula's own drawing over several turns (the hug takes
 * every trim off, then sets them again, depth by depth), each measured from its drawing
 * alone. `fit`: those that fit a formula to its column (its hang's step, a range beside
 * its sign, a sentence's formula as Lean prints it), with the drawings whole. `page`:
 * those that measure the page as it then stands (the pictures and their lines).
 */
export const RANK = { drawing: 0, fit: 1, page: 2 } as const;
export type Rank = (typeof RANK)[keyof typeof RANK];

/** Looks begun (each the generator a look returned), run together turn by turn to their ends. */
export function together(runs: (Generator<void, void, void> | void)[]): void {
	/** The looks not ended yet, in their order. */
	const live = new Set(runs.filter((r): r is Generator<void, void, void> => !!r));
	try {
		while (live.size)
			for (const g of [...live]) {
				// (out of those live before it runs: one that throws has ended)
				live.delete(g);
				if (!g.next().done) live.add(g);
			}
	} catch (err) {
		// one look that throws ends the others it was run with, so that each ends its wait
		// (a generator left unfinished never runs its `finally`, and the page would never settle)
		for (const g of live)
			try {
				g.return();
			} catch {
				// its own fault: the error that came first is the one told
			}
		throw err;
	}
}

/** Looks begun rank by rank (`RANK`): each rank's looks together, turn by turn, to their ends. */
export function inRanks(looks: Iterable<[Look, Rank]>): void {
	const all = [...looks];
	for (const rank of [RANK.drawing, RANK.fit, RANK.page])
		together(all.filter(([, r]) => r === rank).map(([look]) => look()));
}

/** Looks asked for, run together in the next frame, and the waits they end. */
const asked = new Map<Look, { rank: Rank; take: () => (() => void) | null }>();
let askedFrame = 0;
function runAsked() {
	askedFrame = 0;
	const list = [...asked];
	asked.clear();
	// each wait taken before the looks run: a look asked for again while they run waits anew
	const ends = list.map(([, a]) => a.take());
	try {
		inRanks(list.map(([run, a]) => [run, a.rank]));
	} finally {
		for (const e of ends) e?.();
	}
}

/**
 * A look in the next frame, waited for until it has run: `run` once per frame at
 * most, however often it is asked for; or at once (`now`). `stop` cancels it (and
 * ends the wait). The looks asked for in one frame are run there together, by `rank`.
 */
export function lookLater(
	run: Look,
	rank: Rank = RANK.fit
): {
	ask: () => void;
	now: () => Generator<void, void, void> | void;
	stop: () => void;
} {
	let end: (() => void) | null = null;
	const unask = () => {
		if (!asked.delete(run)) return;
		if (!asked.size && askedFrame) {
			cancelAnimationFrame(askedFrame);
			askedFrame = 0;
		}
	};
	return {
		/**
		 * At once: from a ResizeObserver's callback, after layout and before paint, so the
		 * form that fits is the one drawn (a look asked for a frame later is done now).
		 * What it returns is run by the caller, with the other looks of its pass.
		 */
		now() {
			unask();
			const e = end;
			end = null;
			let r: Generator<void, void, void> | void;
			try {
				r = run();
			} catch (err) {
				e?.();
				throw err;
			}
			if (!r) {
				e?.();
				return;
			}
			if (!e) return r;
			const g = r;
			// (the wait ends with the look)
			return (function* () {
				try {
					yield* g;
				} finally {
					e();
				}
			})();
		},
		ask() {
			end ??= busy();
			asked.set(run, {
				rank,
				take: () => {
					const e = end;
					end = null;
					return e;
				}
			});
			askedFrame ||= requestAnimationFrame(runAsked);
		},
		stop() {
			unask();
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
 *
 * What is counted is a pass that changed something already looked at. A formula's first
 * look in a column never watched before is not counted: it is a formula coming onto the
 * page, not a look going back and forth, and a page drawn in pieces brings new ones on
 * many passes in a row. (A formula drawn anew in a column watched before still counts.)
 * Counted so, every shelf page's longest run is one pass shorter than it was when every
 * changing pass was counted (Chromium, at 1440, 390 and 280 px, as opened and with
 * everything shown: the worst was 3, now 2), and the bound is one lower with it, so
 * that what is allowed beyond the worst page is what it was.
 */
const MAX_PASSES = 3;
const watched = new Map<Element, Map<Look, Rank>>();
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
	if (lookingAt) changedIn.add(lookingAt);
	if (!lookingAt || !firstLook.has(lookingAt)) again = true;
}

/** The first changes of a pass, and how many more (a page of formulas can say hundreds). */
function shown(c: string[]): string {
	const more = c.length > 12 ? `\n  … and ${c.length - 12} more` : '';
	return c.slice(0, 12).join('\n  ') + more;
}

/**
 * Observed again after a pass that changed something, every column is reported, as the
 * observer reports any element it begins to observe; and each was looked at again. On a
 * long page that is every formula of the page again after each pass. A column is now
 * looked at again only if it is due: its size is not the size it had at its last look,
 * or it was watched anew or woken (the window, the faces, a press), or one of its own
 * looks changed something in the pass before (the look that confirms it is due once more,
 * so that a pass that changes nothing still comes, and the bound counts true). A column
 * with none of these is skipped: its looks would find what they found. The looks that
 * measure the page as it stands (`RANK.page`) always run: what they measure may have
 * moved inside a box of the same size.
 */
const seenAt = new WeakMap<Element, string>();
const due = new WeakSet<Element>();
const sizeOf = (e: ResizeObserverEntry) => `${e.contentRect.width} ${e.contentRect.height}`;
/** The column whose look is running, and the columns whose looks changed something in the pass. */
let lookingAt: Element | null = null;
let changedIn = new Set<Element>();
/**
 * The bound counts the passes in a row that changed something already looked at: the
 * first look at a column never watched before (the formulas of a piece just drawn) is no
 * sign of a page that will not rest. Drawn a piece at a time, a long page has new formulas in every
 * frame for seconds, each set in its form at its first look; counted, they reached the
 * bound on Sensitivity while nothing was changing back and forth.
 */
const watchedAnew = new WeakSet<Element>();
const everWatched = new WeakSet<Element>();
let firstLook = new Set<Element>();
let again = false;
/** A column's look, run with the column named, so that what it changes is put down to it. */
function lookIn(column: Element, look: Look): Look {
	const at = <T>(run: () => T): T => {
		lookingAt = column;
		try {
			return run();
		} finally {
			lookingAt = null;
		}
	};
	return () => {
		const g = at(look);
		if (!g) return;
		return (function* () {
			try {
				while (!at(() => g.next()).done) yield;
			} finally {
				at(() => g.return());
			}
		})();
	};
}

function observeAll() {
	for (const el of watched.keys()) observer!.observe(el);
}

function wake() {
	for (const el of watched.keys()) due.add(el);
	if (!resting || !observer) return;
	resting = false;
	streak = 0;
	lastChanges = [];
	if (!paused) observeAll();
}

function looks(entries: ResizeObserverEntry[]) {
	changes = [];
	changedIn = new Set();
	firstLook = new Set();
	again = false;
	const done = new Map<Look, [Element, Rank]>();
	for (const e of entries) {
		if (watchedAnew.delete(e.target)) firstLook.add(e.target);
		const size = sizeOf(e);
		const same = !due.has(e.target) && seenAt.get(e.target) === size;
		due.delete(e.target);
		seenAt.set(e.target, size);
		for (const [f, rank] of watched.get(e.target) ?? [])
			if (!same || rank === RANK.page) done.set(f, [e.target, rank]);
	}
	try {
		inRanks([...done].map(([f, [column, rank]]) => [lookIn(column, f), rank]));
	} finally {
		// a column whose look changed something is looked at once more, to confirm it
		for (const column of changedIn) due.add(column);
	}
	if (!changes.length) {
		if (!paused) streak = 0;
		return;
	}
	const t = forTests();
	if (t) t.changingPasses++;
	if (paused) return;
	if (again) {
		streak++;
		lastChanges = [...lastChanges.slice(-1), changes];
	}
	for (const el of watched.keys()) observer!.unobserve(el);
	if (streak > MAX_PASSES) {
		// nothing observed again until the window or the faces change: the page rests as it is
		resting = true;
		if (t) t.boundReached++;
		console.warn(
			`vlean: the formulas' looks changed something already looked at on ${MAX_PASSES + 1} ` +
				`passes in a row (a formula's first look in a new column is not counted); ` +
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

/**
 * Look at `column` whenever its size changes, and once now, in its `rank` of the pass (a
 * look that measures the page as it stands, unless said); the function returned stops it.
 */
export function watch(column: Element, look: Look, rank: Rank = RANK.page): () => void {
	if (!observer) {
		observer = new ResizeObserver(looks);
		addEventListener('resize', wake);
		// a press may change what is on the page (a level, a fold opened): looked at again
		addEventListener('click', wake, true);
		document.fonts?.addEventListener('loadingdone', wake);
	}
	const set = watched.get(column) ?? new Map<Look, Rank>();
	const fresh = !watched.has(column);
	watched.set(column, set);
	set.set(look, rank);
	due.add(column);
	// (a column watched for the first time; a formula drawn again in a column already watched,
	// as one set in another form is, counts: changing back and forth is what the bound is for)
	// (and only the first time ever: a formula drawn anew unwatches its column, then watches it)
	if (!everWatched.has(column)) watchedAnew.add(column);
	everWatched.add(column);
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
