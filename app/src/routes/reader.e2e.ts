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

		await page.getByRole('button', { name: 'Fold all', exact: true }).click();
		const folded = await rows.count();
		await page.locator('.fold[aria-label=Unfold]').first().click();
		await expect.poll(() => rows.count()).toBeGreaterThan(folded);

		expect(errors).toEqual([]);
	});
}
