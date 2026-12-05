/**
 * Every page of the side-by-side reader opens: each proof on the shelf, each
 * chapter of the tutorial, each file of the book, and the benchmark files,
 * `Kinds` among them, which no other page links. A page that fails while it is
 * drawn shows "500" in place of the file; that happened to `Kinds` (a step
 * listed twice in one block) and no test opened it.
 */
import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const json = (dir: string) =>
	readdirSync(`static/data/${dir}`).filter((f) => f.endsWith('.json') && f !== 'index.json');
const FILES = [
	'Euclid',
	'TacticHeavy',
	'AIGenerated',
	'Kinds',
	...json('gallery').map((f) => f.slice(0, -5)),
	...json('books/mil').map(
		(f) => `mil-${f.endsWith('.solutions.json') ? `${f.slice(0, -15)}-solutions` : f.slice(0, -5)}`
	),
	...json('learn').map((f) => `learn-${f.slice(0, -5)}`)
];

test('the list of pages holds the shelf, the tutorial, the book and the benchmarks', () => {
	expect(FILES.length).toBeGreaterThan(40);
	expect(FILES).toContain('Kinds');
});

for (const file of FILES)
	test(`opens with its Lean and its reading: /side/${file}`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
		await page.goto(`/side/${file}`);
		// the largest files take some seconds to draw
		await expect(
			page.locator('.read-cell, h1:text-matches("^\\s*(500|404)")').first()
		).toBeAttached({
			timeout: 25_000
		});
		await expect(page.locator('.read-cell').first()).toBeAttached();
		await expect(page.locator('.lean-cell').first()).toBeAttached();
		await expect(page.locator('h1')).not.toHaveText(/^\s*(500|404)/);
		expect(errors).toEqual([]);
	});
