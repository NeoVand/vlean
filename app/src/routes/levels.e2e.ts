/**
 * How much the reading says (design/side-by-side.md, "Compress, measured"):
 * the bar's "Detail" sets three levels. At "Steps" a row shows its sentences,
 * and a row with more to say opens the rest with its own control, for that row
 * only. The level is remembered, apart for the shelf and the tutorial, and a
 * choice saved under the old "Explain Lean words" carries over.
 */
import { expect, test, type Page } from '@playwright/test';

const EUCLID = '/side/infinitely-many-primes';

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
	await expect(page.locator('h1, .kicker').first()).toBeVisible();
}

const detail = (page: Page) => page.getByRole('group', { name: 'Detail' });
const level = (page: Page, word: string) =>
	detail(page).getByRole('button', { name: word, exact: true });

/** What only a row's detail shows: reasons, what changed, notes, a guide's note beside a single step. */
const DETAIL =
	'.read-cell :is(.why, .changed, .note), .pair:not([data-kind="statement"]) [data-guide]';

for (const width of [1440, 390]) {
	test(`at “Steps” a row’s detail opens with its own control, for that row only (${width} px)`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await open(page, EUCLID);
		if (width < 720) await page.getByRole('button', { name: /^Reading settings/u }).click();
		await level(page, 'Steps').click();
		if (width < 720) await page.keyboard.press('Escape');
		await expect(page.locator('main')).toHaveAttribute('data-level', 'steps');
		const sheet = page.locator('.sheet');
		await expect(sheet.locator(DETAIL)).toHaveCount(0);
		// the theorem's head keeps the guide's notes on what it says and how the proof goes
		await expect(page.locator('.pair[data-kind="statement"] [data-guide]').first()).toBeVisible();

		const f1 = page.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'have f1' })
		});
		const control = f1.locator('[data-more]');
		await expect(control).toHaveText('Why');
		await expect(control).toHaveAttribute('aria-expanded', 'false');
		await control.click();
		await expect(control).toHaveAttribute('aria-expanded', 'true');
		await expect(f1.locator('.why')).toBeVisible();
		// every piece of detail on the page is this row's
		const all = await sheet.locator(DETAIL).count();
		expect(all).toBeGreaterThan(0);
		const from = await f1.getAttribute('data-from');
		const rows = await sheet
			.locator(DETAIL)
			.evaluateAll((ns) => ns.map((n) => n.closest('section.pair')?.getAttribute('data-from')));
		expect(rows).toEqual(Array(all).fill(from));
		await control.click();
		await expect(sheet.locator(DETAIL)).toHaveCount(0);
	});
}

test('at “Steps” a row with nothing more to say has no control', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	const more = async () =>
		page.locator('section.pair[data-from]').evaluateAll((rows, sel) => {
			const out: Record<string, boolean> = {};
			for (const r of rows as HTMLElement[])
				out[r.dataset.from!] = !!r.querySelector('[data-more]') || !!r.querySelector(sel);
			return out;
		}, DETAIL);
	// at "Everything", which rows have detail
	const everything = await more();
	await level(page, 'Steps').click();
	// at "Steps", the rows with a control: the same rows
	const steps = await page.locator('section.pair[data-from]').evaluateAll((rows) => {
		const out: Record<string, boolean> = {};
		for (const r of rows as HTMLElement[]) out[r.dataset.from!] = !!r.querySelector('[data-more]');
		return out;
	});
	// a statement's "At the start …" lines are detail too, which `.changed` covers
	expect(steps).toEqual(everything);
	expect(Object.values(steps).filter(Boolean).length).toBeGreaterThan(3);
	expect(Object.values(steps).some((x) => !x)).toBe(true);
});

test('the level is kept from page to page and after a reload; the tutorial keeps its own', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	// a first visit: the shelf says everything
	await expect(level(page, 'Everything')).toHaveAttribute('aria-pressed', 'true');
	await level(page, 'Steps').click();
	await expect(level(page, 'Steps')).toHaveAttribute('aria-pressed', 'true');
	await open(page, '/side/cantor');
	await expect(level(page, 'Steps')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('main')).toHaveAttribute('data-level', 'steps');
	await page.reload();
	await expect(page.locator('main')).toBeVisible();
	await expect(level(page, 'Steps')).toHaveAttribute('aria-pressed', 'true');
	// the tutorial opens at steps and reasons, and a change there stays there
	await open(page, '/learn/a-first-theorem');
	await expect(level(page, 'Steps and reasons')).toHaveAttribute('aria-pressed', 'true');
	await level(page, 'Everything').click();
	await open(page, EUCLID);
	await expect(level(page, 'Steps')).toHaveAttribute('aria-pressed', 'true');
	await open(page, '/learn/a-first-theorem');
	await expect(level(page, 'Everything')).toHaveAttribute('aria-pressed', 'true');
});

test('a choice saved under “Explain Lean words” carries over: on is Everything, off is Steps and reasons', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	await page.evaluate(() =>
		localStorage.setItem('vlean.side', JSON.stringify({ explain: false, explainLearn: true }))
	);
	await open(page, EUCLID);
	await expect(level(page, 'Steps and reasons')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.sheet .why').first()).toBeVisible();
	await expect(page.locator('.sheet [data-more]')).toHaveCount(0);
	await open(page, '/learn/a-first-theorem');
	await expect(level(page, 'Everything')).toHaveAttribute('aria-pressed', 'true');
	await page.evaluate(() =>
		localStorage.setItem('vlean.side', JSON.stringify({ explain: true, explainLearn: false }))
	);
	await open(page, EUCLID);
	await expect(level(page, 'Everything')).toHaveAttribute('aria-pressed', 'true');
	await open(page, '/learn/a-first-theorem');
	await expect(level(page, 'Steps and reasons')).toHaveAttribute('aria-pressed', 'true');
});

test('at “Steps” the reading of Euclid’s proof, lines 35 to 44, is no taller than twice its Lean', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	await level(page, 'Steps').click();
	await page.waitForTimeout(300);
	const [lean, reading, notes] = await page
		.locator('section.pair[data-from]')
		.evaluateAll((rows) => {
			const inner = (el: Element | null) =>
				el ? [...el.children].reduce((h, c) => h + c.getBoundingClientRect().height, 0) : 0;
			let l = 0,
				r = 0,
				g = 0;
			for (const row of rows as HTMLElement[]) {
				const from = Number(row.dataset.from);
				if (from < 35 || from > 44) continue;
				l += inner(row.querySelector('.lean-cell'));
				r += inner(row.querySelector('.read-cell'));
				for (const n of row.querySelectorAll('[data-guide]')) g += n.getBoundingClientRect().height;
			}
			return [l, r, g];
		});
	expect(lean).toBeGreaterThan(100);
	// The guide's two notes at the theorem's head ("What the statement says", "The idea of
	// the proof") stand at every level, as the brief's table has it; they are counted apart.
	console.log(
		`Euclid at Steps: Lean ${lean}px, reading ${reading}px, of which the guide's head notes ${notes}px`
	);
	expect(reading - notes).toBeLessThanOrEqual(2 * lean);
});
