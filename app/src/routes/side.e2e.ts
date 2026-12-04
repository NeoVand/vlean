/**
 * The side-by-side page (design/side-by-side.md) and the tutorial drawn with it:
 * each page renders with no error, nothing scrolls sideways at 390 px, the
 * guide's notes stand where they are written, and a "to read alone" reading
 * opens on a press without moving the Lean beside it.
 */
import { expect, test, type Page } from '@playwright/test';

const SIDE = ['infinitely-many-primes', 'cantor', 'sqrt-two-irrational'];
const LEARN = ['why-lean', 'a-first-theorem', 'known-and-left-to-prove'];
const PAGES = [...SIDE.map((f) => `/side/${f}`), '/learn', ...LEARN.map((c) => `/learn/${c}`)];

async function open(page: Page, url: string) {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	await page.goto(url);
	await expect(page.locator('main')).toBeVisible();
	await expect(page.locator('h1, .kicker').first()).toBeVisible();
	return errors;
}

for (const url of PAGES) {
	test(`renders with no error: ${url}`, async ({ page }) => {
		const errors = await open(page, url);
		await page.waitForTimeout(300);
		expect(errors).toEqual([]);
		const unread = await page.locator('[data-unread]').count();
		console.log(
			`${url}: ${unread} block(s) say "No reading for this piece yet" or have a body not read`
		);
	});

	test(`nothing scrolls sideways at 390 px: ${url}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await open(page, url);
		await page.waitForTimeout(300);
		const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
		expect(sw).toBeLessThanOrEqual(w);
	});
}

test("Euclid's page shows the guide's five notes; Cantor's none", async ({ page }) => {
	await open(page, '/side/infinitely-many-primes');
	await expect(page.locator('[data-guide]')).toHaveCount(5);
	await open(page, '/side/cantor');
	await expect(page.locator('h1')).toBeVisible();
	await expect(page.locator('[data-guide]')).toHaveCount(0);
});

test('a reading to read alone is closed, opens on a press, and the Lean beside it stays', async ({
	page
}) => {
	await open(page, '/learn/a-first-theorem');
	const button = page.locator('[data-alone="Learn.mul_comm_two"]');
	await expect(button).toHaveText('Show the reading');
	const pair = page.locator('section.pair', { has: button });
	const lean = pair.locator('.lean-cell');
	// where the Lean stands in the page (not in the window, which the press may scroll)
	const top = () => lean.evaluate((n) => n.getBoundingClientRect().top + window.scrollY);
	const height = (await lean.boundingBox())!.height;
	const before = await top();
	await expect(pair.locator('.reading')).toHaveCount(0);
	await button.click();
	await expect(button).toHaveText('Hide the reading');
	await expect(pair.locator('.reading')).toHaveCount(1);
	expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(height);
});
