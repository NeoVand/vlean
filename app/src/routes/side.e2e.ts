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

/** The contrast of two CSS colours (`rgb(…)`), as WCAG reckons it. */
function contrast(a: string, b: string): number {
	const lum = (c: string) => {
		const [r, g, bl] = (c.match(/[\d.]+/gu) ?? []).slice(0, 3).map((x) => {
			const v = Number(x) / 255;
			return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
	};
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

for (const scheme of ['light', 'dark'] as const) {
	test(`a pointed block keeps its reading readable, and its cards stand out (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 1440, height: 900 });
		await open(page, '/side/infinitely-many-primes');
		const pair = page.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'have f1' })
		});
		await pair.hover();
		await page.waitForTimeout(250);
		const [ink, bg] = await pair.evaluate((n) => [
			getComputedStyle(n.querySelector('.reading .sentence')!).color,
			getComputedStyle(n).backgroundColor
		]);
		expect(contrast(ink, bg), `${ink} on ${bg}`).toBeGreaterThanOrEqual(7);
		// "Known here" open: the card is drawn with a hairline, so it does not melt into the tint
		await pair.getByRole('button', { name: 'Known here' }).click();
		const card = pair.locator('.known').last();
		await expect(card).toContainText('What we know');
		await expect(card).toContainText('f1: ');
		const border = await card.evaluate((n) => getComputedStyle(n).borderTopWidth);
		expect(border).toBe('1px');
		// a library name pressed in the Lean opens the same card
		await pair.locator('button.p-library', { hasText: 'factorial_pos' }).click();
		const opened = pair.locator('.opened');
		await expect(opened).toContainText('Nat.factorial_pos');
		expect(await opened.evaluate((n) => getComputedStyle(n).borderTopWidth)).toBe('1px');
	});
}

test('“Known here” says facts in words and names what the proof is talking about', async ({
	page
}) => {
	await open(page, '/side/infinitely-many-primes');
	const pair = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'have np' })
	});
	await pair.getByRole('button', { name: 'Known here' }).first().click();
	const card = pair.locator('.known').first();
	await expect(card).toContainText('What the proof is talking about');
	await expect(card).toContainText('pp: p is prime');
});

test('the header opens, and each of the three views shows what it says', async ({ page }) => {
	await open(page, '/side/infinitely-many-primes');
	await page.getByRole('button', { name: 'Show these 32 lines' }).click();
	await expect(
		page.locator('.lean-cell .line', { hasText: 'import Mathlib' }).first()
	).toBeVisible();
	for (const [name, lean, reading] of [
		['Reading only', 0, 1],
		['Lean only', 1, 0],
		['Side by side', 1, 1]
	] as const) {
		await page.getByRole('button', { name, exact: true }).click();
		const pair = page.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'have pp' })
		});
		await expect(pair.locator('.lean-cell')).toHaveCount(1);
		expect(await pair.locator('.lean-cell').isVisible()).toBe(!!lean);
		expect(await pair.locator('.reading').first().isVisible()).toBe(!!reading);
	}
});

test('a formula in a sentence is set as the same formula under “Left to prove”', async ({
	page
}) => {
	await open(page, '/side/bertrand');
	const pair = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'theorem real_main_inequality' })
	});
	// both the statement's sentence and "Left to prove" raise the powers
	const raised = pair.locator('.reading .formula.typeset', { has: page.locator('msup') });
	expect(await raised.count()).toBeGreaterThanOrEqual(2);
	const define = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'let f' })
	});
	await expect(define.locator('.reading').first()).toContainText('the function that sends');
});

test('a chapter’s title is the page’s h1 and the document’s title, said once', async ({ page }) => {
	await open(page, '/learn/a-first-theorem');
	await expect(page.locator('h1')).toHaveText('A first theorem');
	await expect(page).toHaveTitle('A first theorem · Learn to read Lean');
	await expect(page.getByText('A first theorem', { exact: true })).toHaveCount(1);
});

test('at 390 px “Known here” ends the head line, not a row of its own', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/side/infinitely-many-primes');
	const head = page
		.locator('section.pair', { has: page.locator('.lean-cell', { hasText: 'have f1' }) })
		.locator('.step-head')
		.first();
	const [b, s] = await Promise.all([
		head.locator('.known-toggle').boundingBox(),
		head.locator('.sentence').boundingBox()
	]);
	// the button stands on the sentence's last line
	expect(b!.y + b!.height).toBeLessThanOrEqual(s!.y + s!.height + 2);
});
