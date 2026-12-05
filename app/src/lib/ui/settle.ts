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
 * most, however often it is asked for. `stop` cancels it (and ends the wait).
 */
export function lookLater(run: () => void): { ask: () => void; stop: () => void } {
	let id = 0;
	let end: (() => void) | null = null;
	return {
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
