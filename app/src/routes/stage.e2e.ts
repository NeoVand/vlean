import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		if (!localStorage.getItem('vlean.lens'))
			localStorage.setItem('vlean.lens', JSON.stringify({ stage: true }));
	});
	await page.setViewportSize({ width: 1440, height: 900 });
});

test('the stage at the obtain row of real_main_inequality', async ({ page }) => {
	await page.goto('/read/bertrand/Bertrand.real_main_inequality#L101.4');
	// a band over the rows, not on the board
	await expect(page.locator('.board .stage')).toHaveCount(0);
	const stage = page.locator('.stage-band .stage');
	await expect(stage.locator('.line')).toBeVisible();

	// the main rail holds x1, x2, x in that order, and the claim is a ring
	const main = stage.locator('.mark[data-rail="0"]');
	await expect(main.and(page.locator('[data-mark="x1"]'))).toHaveCount(1);
	const xs = await main.evaluateAll((els) =>
		els.map((e) => ({ m: e.getAttribute('data-mark'), x: e.getBoundingClientRect().x }))
	);
	const at = (m: string) => xs.find((e) => e.m === m)!.x;
	expect(at('x1')).toBeLessThan(at('x2'));
	expect(at('x2')).toBeLessThan(at('x'));
	await expect(stage.locator('.dot.claim')).toHaveCount(1);
	await expect(stage.locator('.counts')).toContainText('claim drawn');

	// pointing at the sign between x1 and x2 lights h2 on the board
	const h2 = page.locator('.board .granted li', { hasText: 'h2 : x1 < x2' });
	await expect(h2).not.toHaveClass(/pointed/);
	await stage.getByRole('button', { name: 'h2 : x1 < x2', exact: true }).hover();
	await expect(h2).toHaveClass(/pointed/);

	// 512 is not touched by the step: behind "1 more number", then on a bar from 0.5 to x
	await expect(stage.locator('[data-bar]')).toHaveCount(0);
	await stage.getByRole('button', { name: '1 more number' }).click();
	const bar = stage.locator('[data-bar="512"]');
	await expect(bar).toBeVisible();
	const box = await bar.boundingBox();
	const half = await stage.locator('.mark[data-mark="0.5"] .labels').boundingBox();
	const x = await stage.locator('.mark[data-mark="x"] .labels').boundingBox();
	expect(Math.abs(box!.x - (half!.x + half!.width / 2))).toBeLessThan(3);
	expect(Math.abs(box!.x + box!.width - (x!.x + x!.width / 2))).toBeLessThan(3);

	// and the Stage lens is a key away
	await page.mouse.move(0, 0);
	await page.keyboard.press('s');
	await expect(page.locator('.stage-band')).toHaveCount(0);
});

test('the band folds to its counts line, and stays folded', async ({ page }) => {
	await page.goto('/read/bertrand/Nat.exists_prime_lt_and_le_two_mul');
	const band = page.locator('.stage-band');
	// before any row is selected: the statement's picture, right under the statement
	await expect(band.locator('[data-mark="2 * n"]')).toBeVisible();
	await band.getByRole('button', { name: 'Fold the stage' }).click();
	await expect(band.locator('.line')).toHaveCount(0);
	await expect(band.locator('.counts')).toBeVisible();
	await page.reload();
	await expect(band.getByRole('button', { name: 'Unfold the stage' })).toBeVisible();
	await expect(band.locator('.line')).toHaveCount(0);
});

test('sets and maps: Schröder–Bernstein at hns', async ({ page }) => {
	await page.goto('/read/TacticHeavy/Function.Embedding.vlean_schroeder_bernstein_of_rel#L41.2');
	const band = page.locator('.stage-band');
	// two shapes, each split in two
	await expect(band.locator('.region.half')).toHaveCount(4);
	await expect(band.locator("[data-region=\"s = (g '' (f '' s)ᶜ)ᶜ\"]")).toBeVisible();
	await expect(band.locator('[data-region="f \'\' s"]')).toBeVisible();
	await expect(band.locator('[data-region="(f \'\' s)ᶜ"]')).toBeVisible();
	// pointing at the merged region lights hns on the board
	const hns = page.locator('.board li', { hasText: "hns : g '' (f '' s)ᶜ = sᶜ" }).first();
	await expect(hns).not.toHaveClass(/pointed/);
	await band.locator("[data-region=\"sᶜ = g '' (f '' s)ᶜ\"]").hover();
	await expect(hns).toHaveClass(/pointed/);
});
