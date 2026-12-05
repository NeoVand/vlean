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
