import { expect, test } from '@playwright/test';

/** One proof per development file: it loads, shows rows, and a folded block unfolds. */
const PROOFS = [
	['Euclid', 'Nat.vlean_exists_infinite_primes'],
	['TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel'],
	['AIGenerated', 'induction_sumkexp3eqsumksq'],
	['Bertrand', 'Bertrand.real_main_inequality'],
	['Vitali', 'Vitali.exists_disjoint_covering_ae']
] as const;

test('welcome lists the development files', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('h1')).toHaveText('vlean');
	await expect(page.locator('.card').first()).toBeVisible();
});

for (const [file, decl] of PROOFS) {
	test(`${file}: ${decl} reads`, async ({ page, request }) => {
		const data = await request.get(`/data/${file}.json`);
		test.skip(!data.ok(), `${file}.json is not in static/data`);

		const errors: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text());
		});
		page.on('pageerror', (e) => errors.push(String(e)));

		await page.goto(`/read/${file}/${encodeURIComponent(decl)}`);
		const rows = page.locator('[role=treeitem]');
		await expect(rows.first()).toBeVisible();

		// fold all, unless the default folding already left everything folded
		const foldAll = page.getByRole('button', { name: 'Fold all', exact: true });
		if (await foldAll.isEnabled()) await foldAll.click();
		await expect(foldAll).toBeDisabled();
		const folded = await rows.count();
		await page.locator('.fold[aria-label=Unfold]').first().click();
		await expect.poll(() => rows.count()).toBeGreaterThan(folded);

		// keys: the selection moves, and the board follows it
		await page.locator('body').click({ position: { x: 5, y: 5 } });
		await page.keyboard.press('j');
		await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(1);
		await expect(page.getByRole('complementary', { name: 'Board' })).toContainText('After');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('complementary', { name: 'Board' })).toContainText(
			'At the start of the proof'
		);
		await page.keyboard.press('?');
		await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();

		expect(errors).toEqual([]);
	});
}

test('the board becomes a sheet on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/Euclid/Nat.vlean_exists_infinite_primes');
	await page.locator('.row.contradiction .line').click({ position: { x: 3, y: 8 } });
	await page.locator('.sheet .handle').click();
	await expect(page.locator('.sheet')).toContainText('Closed');
});

const SB = '/read/TacticHeavy/Function.Embedding.vlean_schroeder_bernstein_of_rel';

test('threads: the thread of hns lights when its row line is hovered', async ({ page }) => {
	await page.goto(SB);
	await page.getByRole('button', { name: 'Threads' }).click();
	await page.getByRole('button', { name: 'Unfold all', exact: true }).click();
	const handle = page.locator('[data-row] [data-fact]', { hasText: /^hns : / }).first();
	await handle.scrollIntoViewIfNeeded();
	await handle.hover();
	await expect(page.locator('.gutter .strand.lit')).toHaveCount(1);
	await expect(page.locator('.gutter .strand.faded').first()).toBeAttached();
	await page.mouse.move(2, 2);
	await expect(page.locator('.gutter .strand.lit')).toHaveCount(0);
});

test('find: / then hns then Enter selects line 41', async ({ page }) => {
	await page.goto(SB);
	await page.locator('body').click({ position: { x: 5, y: 5 } });
	await page.keyboard.press('/');
	await page.keyboard.type('hns');
	await expect(page.getByRole('option').first()).toContainText('FACT');
	await page.keyboard.press('Enter');
	const sel = page.locator('[role=treeitem][aria-selected=true]');
	await expect(sel).toHaveCount(1);
	await expect(sel).toContainText('hns');
	await expect(page).toHaveURL(/#L41\.\d+$/);
	await expect(page.getByRole('group', { name: 'Selected fact' })).toContainText('made at line');
});

test('a URL with #L… opens on that row', async ({ page }) => {
	await page.goto(`${SB}#L41.2`);
	const sel = page.locator('[role=treeitem][aria-selected=true]');
	await expect(sel).toHaveCount(1);
	await expect(sel).toContainText('hns');
	await expect(sel).toBeInViewport();
});
