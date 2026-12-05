/**
 * The first drawing fits: from the moment a page is opened until its formulas have
 * settled (`data-settled`, settle.ts), no frame the reader is shown has the page wider
 * than the window. A formula too wide for its column is set in the form that fits in
 * the resize observer's call, after layout and before paint, never a frame later.
 *
 * Each frame is looked at after it is drawn: a task posted from the frame's own
 * animation callback runs once that frame's rendering is done (observers' calls and
 * paint included). Looked at in the animation callback itself, the page would be seen
 * before the observers have set what they set.
 *
 * Once more with the faces held back (they come in after the page has first been
 * drawn): a formula widens when its face comes in, and that too must be set in the form
 * that fits before it is drawn. And no "ResizeObserver loop" is reported on the way.
 */
import { expect, test, type Page } from '@playwright/test';
import { settled } from './past-edge';

async function watchFrames(page: Page) {
	await page.addInitScript(() => {
		const w = window as unknown as { wideFrames: string[]; loops: string[] };
		w.wideFrames = [];
		w.loops = [];
		addEventListener('error', (e) => {
			if (/ResizeObserver/u.test(e.message)) w.loops.push(e.message);
		});
		const channel = new MessageChannel();
		const look = () => {
			const root = document.documentElement;
			if (root.hasAttribute('data-settled')) return;
			if (root.scrollWidth > root.clientWidth) {
				// what passes the window, for the message
				let what = '';
				for (const el of document.querySelectorAll<HTMLElement>('body *'))
					if (el.getBoundingClientRect().right > root.clientWidth + 0.5) {
						what = `${el.localName}.${String(el.className).slice(0, 40)} ${(el.closest<HTMLElement>('[data-lean]')?.dataset.lean ?? el.textContent ?? '').slice(0, 60)}`;
						if (!el.children.length) break;
					}
				w.wideFrames.push(`${root.scrollWidth} px in ${root.clientWidth}: ${what}`);
			}
			requestAnimationFrame(after);
		};
		channel.port1.onmessage = look;
		const after = () => channel.port2.postMessage(0);
		requestAnimationFrame(after);
	});
}

const CASES = [
	{ url: '/side/bertrand?detail=everything', width: 390, lateFaces: false },
	{ url: '/side/sensitivity?detail=everything', width: 1440, lateFaces: false },
	{ url: '/side/bertrand?detail=everything', width: 390, lateFaces: true }
];

for (const { url, width, lateFaces } of CASES)
	test(`at ${width} px no frame drawn before ${url} settles is wider than the window${lateFaces ? ', its faces coming in late' : ''}`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 844 });
		await watchFrames(page);
		if (lateFaces)
			await page.route(/\.(woff2?|otf|ttf)(\?|$)/u, async (r) => {
				await new Promise((s) => setTimeout(s, 1500));
				await r.continue();
			});
		await page.goto(url);
		await settled(page, 30_000);
		const [wide, loops] = await page.evaluate(() => {
			const w = window as unknown as { wideFrames: string[]; loops: string[] };
			return [w.wideFrames, w.loops];
		});
		expect(wide, 'a frame wider than the window').toEqual([]);
		expect(loops, 'a ResizeObserver loop').toEqual([]);
	});
