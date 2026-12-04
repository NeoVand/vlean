import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const MIL = resolve(import.meta.dirname, '../../static/data/books/mil');
const index = JSON.parse(readFileSync(resolve(MIL, 'index.json'), 'utf8')) as {
	repository: string;
	commit: string;
	entries: {
		slug: string;
		section: string;
		title: string;
		exerciseSolutions: Record<string, string>;
	}[];
};
const byNumber = (a: string, b: string) => {
	const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
	return x[0] - y[0] || x[1] - y[1];
};

test('the book’s shelf: sections in the book’s order, with its attribution', async ({
	page,
	request
}) => {
	await page.goto('/old');
	const shelf = page.locator('.book-shelf');
	await expect(shelf.getByRole('heading', { level: 2 })).toContainText('Mathematics in Lean');
	const nums = await shelf.locator('.num').allTextContents();
	expect(nums).toEqual(index.entries.map((e) => e.section).sort(byNumber));
	await expect(shelf.locator('.attribution')).toContainText('Jeremy Avigad and Patrick Massot');
	await expect(shelf.locator('.attribution')).toContainText('Apache-2.0');
	const repo = shelf.getByRole('link', { name: /repository at commit/ });
	await expect(repo).toHaveAttribute('href', `${index.repository}/tree/${index.commit}`);
	const notice = await shelf.getByRole('link', { name: 'NOTICE' }).getAttribute('href');
	expect((await request.get(new URL(notice!, page.url()).href)).ok()).toBe(true);

	// a section's text and solutions each open in the reader
	await shelf.locator('.vol').first().click();
	await expect(page).toHaveURL(/\/read\/mil-[a-z-]+$/);
	await expect(page.locator('main h1')).toBeVisible();
	await page.goBack();
	await shelf.getByRole('link', { name: 'solutions' }).first().click();
	await expect(page).toHaveURL(/\/read\/mil-[a-z-]+-solutions$/);
	await expect(page.locator('main h1')).toContainText('solutions');
});

test('exercises: counted, marked, left as an exercise, and paired both ways from the index', async ({
	page
}) => {
	const slug = 'logic-sequences-and-convergence';
	const pairs = index.entries.find((e) => e.slug === slug)!.exerciseSolutions;
	const [ex, sol] = Object.entries(pairs)[0];

	await page.goto(`/read/mil-${slug}`);
	const file = JSON.parse(readFileSync(resolve(MIL, `${slug}.json`), 'utf8')) as {
		declarations: { sorry?: boolean }[];
	};
	const sorry = file.declarations.filter((d) => d.sorry).length;
	await expect(page.locator('.path .exercises')).toHaveText(`${sorry} exercises`);
	await expect(page.locator('.decl .exercise')).toHaveCount(sorry);

	await page.goto(`/read/mil-${slug}/${ex}`);
	const row = page.locator('[role=treeitem]', { hasText: 'left as an exercise' });
	await expect(row.first()).toBeVisible();
	await row.first().getByRole('link', { name: 'a solution from the book' }).click();
	await expect(page).toHaveURL(
		new RegExp(`/read/mil-${slug}-solutions/${sol.replace(/\./g, '\\.')}$`)
	);
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	// and the solution links back to the exercise
	const back = page.locator('header.statement').getByRole('link', { name: ex.split('.').at(-1) });
	await expect(back).toBeVisible();
	await back.click();
	await expect(page).toHaveURL(new RegExp(`/read/mil-${slug}/${ex.replace(/\./g, '\\.')}$`));
});

test('unnamed examples open, link and read', async ({ page }) => {
	await page.goto('/read/mil-sets-and-functions-sets');
	const link = page.getByRole('link', { name: 'example, line 46' }).first();
	await expect(link).toBeVisible();
	await link.click();
	await expect(page).toHaveURL(/\/read\/mil-sets-and-functions-sets\/example@46$/);
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	await expect(page.locator('header.statement .note')).toContainText('left as an exercise');
});
