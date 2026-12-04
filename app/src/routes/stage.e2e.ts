import { expect, test } from '@playwright/test';

test('the stage at the obtain row of real_main_inequality', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem('vlean.lens', JSON.stringify({ stage: true }))
	);
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/read/bertrand/Bertrand.real_main_inequality#L101.4');
	const stage = page.locator('.board .stage');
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

	// pointing at the sign between x1 and x2 lights h2 on the board
	const h2 = page.locator('.board .granted li', { hasText: 'h2 : x1 < x2' });
	await expect(h2).not.toHaveClass(/pointed/);
	await stage.getByRole('button', { name: 'h2 : x1 < x2', exact: true }).hover();
	await expect(h2).toHaveClass(/pointed/);

	// and the Stage lens is a key away
	await page.mouse.move(0, 0);
	await page.keyboard.press('s');
	await expect(page.locator('.board .stage')).toHaveCount(0);
});
