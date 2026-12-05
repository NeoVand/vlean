/**
 * After a pass of the looks that changed something, every column is observed again and
 * reported; a column is looked at again only if it is due (settle.ts): its size changed,
 * it was watched anew or woken, or one of its own looks changed something in the pass
 * before. The looks that measure the page (`RANK.page`) always run. The browser's
 * observer is stood in for here: its call is made by hand with the sizes given.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Settle = typeof import('./settle');
let call: (entries: { target: object; contentRect: { width: number; height: number } }[]) => void;
const listeners = new Map<string, () => void>();

beforeEach(() => {
	vi.resetModules();
	listeners.clear();
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(cb: typeof call) {
				call = cb;
			}
			observe() {}
			unobserve() {}
		}
	);
	vi.stubGlobal('addEventListener', (type: string, f: () => void) => listeners.set(type, f));
	vi.stubGlobal('requestAnimationFrame', () => 1);
	vi.stubGlobal('cancelAnimationFrame', () => {});
	vi.stubGlobal('document', {
		fonts: undefined,
		documentElement: { removeAttribute() {}, setAttribute() {} }
	});
});
afterEach(() => vi.unstubAllGlobals());

/** A column, a look on it that counts its runs (and may change something), and the call. */
async function setUp(rank?: 0 | 1 | 2) {
	const s: Settle = await import('./settle');
	const column = {} as Element;
	const runs = { n: 0, change: false };
	const look = () => {
		runs.n++;
		if (runs.change) s.touched('a change');
	};
	s.watch(column, look, rank ?? s.RANK.fit);
	const pass = (width = 100, height = 20) =>
		call([{ target: column, contentRect: { width, height } }]);
	return { s, column, runs, look, pass };
}

describe('a column is looked at again only when it is due', () => {
	it('is looked at when first watched, and skipped when reported again at the same size', async () => {
		const { runs, pass } = await setUp();
		pass();
		expect(runs.n).toBe(1);
		pass();
		expect(runs.n).toBe(1);
	});
	it('is looked at again when its size changed', async () => {
		const { runs, pass } = await setUp();
		pass();
		pass(100, 40);
		expect(runs.n).toBe(2);
	});
	it('is looked at again when it is watched anew, a look added to it', async () => {
		const { s, column, runs, pass } = await setUp();
		pass();
		let other = 0;
		s.watch(column, () => void other++, s.RANK.fit);
		pass();
		expect(runs.n).toBe(2);
		expect(other).toBe(1);
	});
	it('is looked at again when woken (the window changed)', async () => {
		const { runs, pass } = await setUp();
		pass();
		listeners.get('resize')!();
		pass();
		expect(runs.n).toBe(2);
	});
	it('is looked at once more after its own look changed something, to confirm it, and then skipped', async () => {
		const { runs, pass } = await setUp();
		runs.change = true;
		pass();
		runs.change = false;
		pass();
		expect(runs.n).toBe(2);
		pass();
		expect(runs.n).toBe(2);
	});
	it('always runs a look that measures the page as it stands', async () => {
		const { runs, pass } = await setUp(2);
		pass();
		pass();
		expect(runs.n).toBe(2);
	});
});
