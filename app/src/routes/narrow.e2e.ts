/**
 * At 390 px nothing on a page scrolls sideways: the welcome page, every
 * gallery file and its main declaration, a book chapter, the benchmark files.
 * The skyline scrolls inside its own box, which is meant to; the page does not.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { pastTheEdge } from './past-edge';

const DATA = resolve(import.meta.dirname, '../../static/data');
const gallery = JSON.parse(readFileSync(resolve(DATA, 'gallery/index.json'), 'utf8')) as {
	slug: string;
	main: string;
}[];

const ROUTES = [
	'/',
	'/old',
	...gallery.flatMap((g) => [`/read/${g.slug}`, `/read/${g.slug}/${encodeURIComponent(g.main)}`]),
	'/read/mil-sets-and-functions-sets',
	'/read/Euclid/Nat.vlean_exists_infinite_primes',
	'/read/AIGenerated',
	'/read/TacticHeavy'
];

test.use({ viewport: { width: 390, height: 844 } });

test('at 390 px no page scrolls sideways', async ({ page }) => {
	test.setTimeout(120_000);
	const wide: string[] = [];
	for (const url of ROUTES) {
		await page.goto(url);
		// the new welcome page has no site header: every page has its main
		await expect(page.locator('main').first()).toBeVisible();
		await page.waitForLoadState('networkidle');
		const [sw, cw] = await page.evaluate(() => [
			document.documentElement.scrollWidth,
			document.documentElement.clientWidth
		]);
		if (sw > cw) wide.push(`${url}: ${sw} > ${cw}: ${(await pastTheEdge(page)).join('; ')}`);
	}
	expect(wide).toEqual([]);
});

test('at 390 px the header keeps every control in view, on a line of its own when it must', async ({
	page
}) => {
	await page.goto('/read/cantor/Function.cantor_surjective');
	const header = page.locator('header.site');
	for (const b of await header.locator('button').all()) {
		const box = (await b.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(390);
	}
	// the crumbs keep their line: the declaration's name is not squeezed to nothing
	const crumb = (await header.locator('.crumb.here').boundingBox())!;
	expect(crumb.width).toBeGreaterThan(40);
});
