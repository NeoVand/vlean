import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const DATA = resolve(import.meta.dirname, '../../static/data');

interface TowerRecord {
	all: { total: number; axioms: string[]; profile: { rows: number[][] } };
	statement: { total: number };
}

/** The numbers come from the data, never from the test. */
function towerOf(path: string, decl: string): TowerRecord {
	const d = JSON.parse(readFileSync(resolve(DATA, path), 'utf8')) as {
		declarations: { name: string; tower: TowerRecord }[];
	};
	return d.declarations.find((x) => x.name === decl)!.tower;
}

const fmt = (n: number) => n.toLocaleString('en');

async function openTower(page: Page) {
	const head = page.locator('.tower .head');
	await expect(head).toBeVisible();
	await head.click();
	await expect(head).toHaveAttribute('aria-expanded', 'true');
	return page.locator('.tower').getByRole('slider');
}

test('Cantor: the tower in small says the counts, opens in place, and reads each layer', async ({
	page
}) => {
	const t = towerOf('gallery/cantor.json', 'Function.cantor_surjective');
	await page.goto('/read/cantor/Function.cantor_surjective');
	await expect(page.locator('.tower .counts')).toHaveText(
		`to say it: ${fmt(t.statement.total)} · to prove it: ${fmt(t.all.total)} · on no axioms`
	);
	const slider = await openTower(page);
	const layers = t.all.profile.rows.length;
	await expect(slider).toHaveAttribute('aria-valuemax', String(layers));
	await expect(page.locator('.tower .axioms')).toContainText('no axioms');
	await expect(page.locator('.tower .note').first()).toHaveText(
		'A thing sits one layer above the highest thing it refers to. The theorem is alone at the top.'
	);

	// the keys move through the layers; the reading follows
	await slider.focus();
	await expect(page.locator('.tower .reading')).toContainText(
		`layer ${layers} of ${layers} · 1 thing`
	);
	await page.keyboard.press('Home');
	const foot = t.all.profile.rows[0].reduce((a, b) => a + b, 0);
	await expect(page.locator('.tower .reading')).toContainText(
		`layer 1 of ${layers} · ${foot} things`
	);
	await page.keyboard.press('ArrowUp');
	await expect(slider).toHaveAttribute('aria-valuenow', '2');
	// the page's own arrow keys (moving between proof steps) are not triggered from the tower
	expect(await page.evaluate(() => location.hash)).toBe('');

	// a band per non-empty layer, none narrower than 1 px
	const widths = await page
		.locator('.tower .figure rect:not(.mark)')
		.evaluateAll((els) => els.map((e) => Number(e.getAttribute('width'))));
	expect(widths.every((w) => w >= 1)).toBe(true);
});

test('Bertrand: 186 layers fit, the axioms are named under the ground', async ({ page }) => {
	const t = towerOf('gallery/bertrand.json', 'Nat.exists_prime_lt_and_le_two_mul');
	await page.goto('/read/bertrand/Nat.exists_prime_lt_and_le_two_mul');
	await expect(page.locator('.tower .counts')).toHaveText(
		`to say it: ${fmt(t.statement.total)} · to prove it: ${fmt(t.all.total)} · on ${t.all.axioms.length} axioms`
	);
	const slider = await openTower(page);
	await expect(slider).toHaveAttribute('aria-valuemax', String(t.all.profile.rows.length));
	for (const a of t.all.axioms) await expect(page.locator('.tower .axioms')).toContainText(a);
	const box = await slider.boundingBox();
	expect(box!.height).toBeLessThan(t.all.profile.rows.length * 12 + 60);
	// the small tower is no taller than 64 px
	const small = await page.locator('.tower svg.small').boundingBox();
	expect(small!.height).toBeLessThanOrEqual(65);
});

test('a definition: to state its type, to define it', async ({ page }) => {
	const t = towerOf('books/mil/logic-sequences-and-convergence.json', 'C03S06.ConvergesTo');
	await page.goto('/read/mil-logic-sequences-and-convergence/C03S06.ConvergesTo');
	await expect(page.locator('.tower .counts')).toHaveText(
		`to state its type: ${fmt(t.statement.total)} · to define it: ${fmt(t.all.total)}`
	);
});

test('the skyline: one tower per book, each a link that lights its book', async ({ page }) => {
	await page.goto('/old');
	const books = page.locator('.shelf .book');
	const towers = page.locator('.skyline a.tower');
	await expect(
		page.getByRole('heading', { name: 'What each one stands on, at one scale' })
	).toBeVisible();
	await expect(page.locator('.apart')).toHaveText(
		'Drawn apart, but not separate: they all stand on the same library.'
	);
	const n = await books.count();
	await expect(towers).toHaveCount(n);
	// in the shelf's order, to the same places
	const bookHrefs = await books.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
	const towerHrefs = await towers.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
	expect(towerHrefs).toEqual(bookHrefs);

	await towers.nth(2).focus();
	await expect(page.locator('.shelf .slot').nth(2)).toHaveClass(/\blit\b/);
	await expect(towers.nth(2)).toHaveClass(/\blit\b/);
	await books.nth(4).focus();
	await expect(towers.nth(4)).toHaveClass(/\blit\b/);
});

test('the skyline at 390 wide scrolls sideways and keeps its scale', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/old');
	const strip = page.locator('.skyline .strip');
	await expect(strip).toHaveAttribute('role', 'region');
	const [sw, cw] = await strip.evaluate((e) => [e.scrollWidth, e.clientWidth]);
	expect(sw).toBeGreaterThan(cw);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
