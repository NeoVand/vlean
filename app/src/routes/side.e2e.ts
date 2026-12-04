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

/** Where each shown Lean line of the page starts, in the page, with its number. */
async function leanLines(page: Page) {
	return page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('.lean-cell .line')]
			.filter((l) => !l.hidden)
			.map((l) => ({
				n: Number(l.querySelector('.no')!.textContent),
				y: l.getBoundingClientRect().top + window.scrollY,
				bottom: l.getBoundingClientRect().bottom + window.scrollY,
				text: l.textContent ?? '',
				guide: !!l.closest('section.pair')?.querySelector('[data-guide]')
			}))
	);
}

test('Euclid opens on the theorem, and its proof fits in two windows', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/infinitely-many-primes');
	const fold = page.locator('[data-fold="header"]');
	await expect(fold).toContainText('Lines 1 to 32');
	await expect(fold.getByRole('button')).toHaveText('Show these 32 lines');
	const lines = await leanLines(page);
	const first = lines.find((l) => l.n === 33)!;
	const last = lines.find((l) => l.text.includes('⟨p, np, pp⟩'))!;
	expect(last.bottom - first.y).toBeLessThanOrEqual(1800);
	// no line starts more than 110 px below the one before, unless a guide's note stands between
	for (let i = 1; i < lines.length; i++) {
		const [a, b] = [lines[i - 1], lines[i]];
		if (a.n < 33 || a.guide) continue;
		expect(b.y - a.y, `line ${a.n} to line ${b.n}`).toBeLessThanOrEqual(110);
	}
});

test("Why names every library fact of Euclid's steps", async ({ page }) => {
	await open(page, '/side/infinitely-many-primes');
	const why = (h: string) =>
		page
			.locator('section.pair', { has: page.locator('.lean-cell', { hasText: `have ${h}` }) })
			.locator('.why code.name');
	await expect(why('f1')).toHaveText(['ne_of_gt', 'succ_lt_succ', 'factorial_pos']);
	await expect(why('h₁')).toHaveText(['dvd_factorial', 'minFac_pos']);
	await expect(why('h₂')).toHaveText(['Nat.dvd_add_iff_right', 'minFac_dvd']);
});

test('in the tutorial a step without a guide’s note reads in at most three lines more than its Lean', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	for (const c of ['a-first-theorem', 'known-and-left-to-prove']) {
		await open(page, `/learn/${c}`);
		const over = await page.evaluate(() => {
			const lh = document.querySelector('.lean-cell .line')!.getBoundingClientRect().height;
			return [...document.querySelectorAll('section.pair')]
				.filter((s) => !s.querySelector('[data-guide]') && s.querySelector('.reading'))
				.map((s) => [
					s.querySelector('.line:not([hidden]) .no')?.textContent,
					(s.querySelector('.reading')!.getBoundingClientRect().height -
						s.querySelector('.lean-cell')!.getBoundingClientRect().height) /
						lh
				])
				.filter(([, d]) => Number(d) > 3);
		});
		expect(over, c).toEqual([]);
	}
});
