/**
 * No page of the reader is wider than its window, at 1440 px and at 390 px:
 * the welcome page, every proof on the shelf, every chapter of the tutorial,
 * and the three benchmark files. A long Lean term in a sentence, a long name, a
 * long number, a formula too wide to typeset in its column, and "Known here"
 * all stay inside it. When one does not, the pieces past the edge are named.
 */
import { expect, test } from '@playwright/test';
import { pastTheEdge } from './past-edge';

const SHELF = [
	'cantor',
	'two-squares',
	'infinitely-many-primes',
	'gauss-sum',
	'wilson',
	'birthday',
	'sqrt-two-irrational',
	'schroeder-bernstein',
	'konigsberg',
	'four-squares',
	'bertrand',
	'vitali',
	'imo-1988-q6',
	'fermat-little',
	'sensitivity'
];
const CHAPTERS = [
	'why-lean',
	'a-first-theorem',
	'known-and-left-to-prove',
	'rewriting-and-calculating',
	'the-words-of-logic',
	'facts-along-the-way',
	'induction',
	'one-expression',
	'the-library',
	'euclid-line-by-line'
];
const PAGES = [
	'/',
	...SHELF.map((s) => `/side/${s}`),
	...CHAPTERS.map((c) => `/side/learn-${c}`),
	'/side/AIGenerated',
	'/side/Euclid',
	'/side/TacticHeavy'
];

test('the welcome page links every proof on the shelf tested here', async ({ page }) => {
	await page.goto('/');
	const hrefs = await page
		.locator('main a[href*="/side/"]')
		.evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
	for (const s of SHELF)
		expect(
			hrefs.some((h) => h.endsWith(`/side/${s}`)),
			s
		).toBe(true);
});

for (const width of [1440, 390])
	for (const url of PAGES)
		test(`no wider than the window at ${width} px: ${url}`, async ({ page }) => {
			test.slow();
			await page.setViewportSize({ width, height: 900 });
			await page.goto(url);
			await expect(page.locator('main')).toBeVisible({ timeout: 30000 });
			await page.waitForLoadState('networkidle');
			// a formula too wide to typeset in its column is drawn again as Lean prints it, once measured
			const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
			await expect
				.poll(wide, { timeout: 4000 })
				.toBeLessThanOrEqual(width)
				.catch(() => {});
			const sw = await wide();
			const past = sw <= width ? [] : await pastTheEdge(page);
			expect(past, `the page is ${sw} px wide in a window of ${width} px`).toEqual([]);
			expect(sw).toBeLessThanOrEqual(width);
		});

// Squeezed to 280 px, every typeset formula wider than its column takes more than one line,
// and none passes its column (a formula whose shape cannot break there is drawn as Lean
// prints it). Its tail (the sentence's stop and "Known here") is not the formula.
for (const url of PAGES.filter((u) => u !== '/'))
	test(`squeezed to 280 px, every formula wider than its column breaks: ${url}`, async ({
		page
	}) => {
		test.slow();
		await page.setViewportSize({ width: 280, height: 900 });
		await page.goto(url);
		await expect(page.locator('main')).toBeVisible({ timeout: 30000 });
		await page.waitForLoadState('networkidle');
		await page.waitForTimeout(600);
		const bad = await page.evaluate(() => {
			const lines = (root: Element) => {
				const tops: number[] = [];
				for (const m of root.querySelectorAll('math')) {
					const t = m.getBoundingClientRect().top;
					if (!tops.some((x) => Math.abs(x - t) < 6)) tops.push(t);
				}
				return tops.length;
			};
			const out: string[] = [];
			for (const f of document.querySelectorAll<HTMLElement>('main .formula.typeset[data-lean]')) {
				if (f.closest('.moves') || f.parentElement!.closest('.formula')) continue;
				const copy = f.cloneNode(true) as HTMLElement;
				for (const w of copy.querySelectorAll('.wb, .tail')) w.remove();
				copy.style.cssText =
					'position:absolute;visibility:hidden;white-space:nowrap;width:max-content;max-width:none';
				f.after(copy);
				const one = copy.getBoundingClientRect().width;
				copy.remove();
				let holder = f.parentElement!;
				while (getComputedStyle(holder).display.startsWith('inline') && holder.parentElement)
					holder = holder.parentElement;
				const cs = getComputedStyle(holder);
				const box = holder.getBoundingClientRect();
				const room = box.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
				const right = box.right - parseFloat(cs.paddingRight);
				const past = [...f.querySelectorAll('math')].some(
					(m) => m.getBoundingClientRect().right > right + 1
				);
				if ((one > room + 1 && lines(f) < 2) || past)
					out.push(
						`${f.dataset.lean}: ${Math.round(one)} px of ${Math.round(room)}${past ? ', past its column' : ''}`
					);
			}
			return out;
		});
		expect(bad).toEqual([]);
	});
