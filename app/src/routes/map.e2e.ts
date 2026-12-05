/**
 * The file as a map (the view "Lean and picture", a trial): at the top of a page,
 * in place of the list "In this file", one row for each declaration the list
 * names, in the same order, each a link to its declaration on the page.
 */
import { expect, test, type Page } from '@playwright/test';

const PAGES = ['infinitely-many-primes', 'sqrt-two-irrational', 'bertrand', 'sensitivity'];

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
	await expect(page.locator('h1').first()).toBeVisible();
}

for (const f of PAGES)
	test(`the map names what the list names, in its order, each a link to its declaration: ${f}`, async ({
		page
	}) => {
		test.slow();
		await page.setViewportSize({ width: 1440, height: 900 });
		await open(page, `/side/${f}`);
		const list = await page
			.locator('nav.contents li a')
			.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
		expect(list.length).toBeGreaterThan(1);
		await expect(page.locator('nav.map')).toHaveCount(0);
		await open(page, `/side/${f}?view=picture`);
		const map = page.locator('nav.map');
		await expect(map).toBeVisible();
		await expect(page.locator('nav.contents')).toHaveCount(0);
		const links = await map
			.locator('[data-map-decl]')
			.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
		expect(links).toEqual(list);
		for (const h of links) expect(await page.locator(`[id="${h!.slice(1)}"]`).count(), h!).toBe(1);
		// the map says what it shows, in words, where it stands
		await expect(map.locator('.says')).toContainText('Each row is one declaration');
		const sw = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(sw).toBeLessThanOrEqual(1440);
	});

test('a name in bold is where the lines end, and a definition has no bar: sensitivity', async ({
	page
}) => {
	test.slow();
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/sensitivity?view=picture');
	const map = page.locator('nav.map');
	await expect(map).toBeVisible();
	// four small lemmas of this file are used by nothing later and use nothing earlier: not ends
	const bold = await map.locator('a.end').evaluateAll((as) => as.map((a) => a.textContent.trim()));
	expect(bold).toEqual(['finrank_V', 'huang_degree_theorem']);
	await expect(map.locator('.says')).toContainText('A name in bold is where the lines end');
	// `def V` has two arms, which are not steps of a proof
	const v = map.locator('li', { has: page.locator('[data-map-decl="Sensitivity.V"]') });
	await expect(v).toHaveCount(1);
	await expect(v.locator('.bar')).toHaveCount(0);
	// 35 rows stand above the first line of Lean on one screen
	const bottom = await map.evaluate((m) => m.getBoundingClientRect().bottom + scrollY);
	expect(bottom).toBeLessThan(900);
});

test('a file in which no result is used later keeps its list: there are no lines to show', async ({
	page
}) => {
	test.slow();
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/mil-sets-and-functions-sets?view=picture');
	await expect(page.locator('[data-pic-head]').first()).toBeVisible();
	await expect(page.locator('nav.contents')).toBeVisible();
	await expect(page.locator('nav.map')).toHaveCount(0);
});
