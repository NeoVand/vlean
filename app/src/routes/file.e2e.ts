import { expect, test } from '@playwright/test';

test('a file from far away: Sensitivity in outline, its results as threads, its cast', async ({
	page
}) => {
	await page.goto('/read/sensitivity');
	// 38 declarations after folding: more than 12, so the outline is the default
	await expect(page.locator('.decl')).toHaveCount(38);
	await expect(page.getByRole('radio', { name: 'Outline' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await expect(page.locator('.gutter .strand')).toHaveCount(25);
	await expect(page.locator('.cast .chip')).toHaveCount(13);

	// f_zero: named in f_squared's text, not in the proof Lean built
	await page
		.locator('.decl', { has: page.locator('a.name[href$="f_zero"]') })
		.locator('.uses')
		.click();
	const bar = page.getByRole('group', { name: 'Sensitivity.f_zero' });
	await expect(bar).toContainText('named, not in the proof Lean built, in');
	await bar.getByRole('link', { name: 'f_squared' }).click();
	await expect(page).toHaveURL(/f_squared\?uses=Sensitivity\.f_zero#L286\./);
	await expect(page.getByRole('group', { name: /^Uses of/ })).toContainText('286');
	await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(1);
});

test('a result nothing in the file uses, and the density remembered', async ({ page }) => {
	await page.goto('/read/bertrand');
	// 8 declarations: shown in full
	await expect(page.getByRole('radio', { name: 'Full' })).toHaveAttribute('aria-checked', 'true');
	await expect(page.locator('.decl .uses', { hasText: 'Not used in this file' })).toHaveCount(1);
	await page.getByRole('radio', { name: 'Outline' }).click();
	await page.reload();
	await expect(page.getByRole('radio', { name: 'Outline' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	// a definition's link reads as a definition's
	await page.getByRole('radio', { name: 'Full' }).click();
	await page.goto('/read/konigsberg');
	await expect(page.locator('.decl')).toHaveCount(11);
	await expect(page.locator('.proof', { hasText: /^definition, / }).first()).toBeVisible();
});

test('the keys panel lists the marks the welcome page lists', async ({ page }) => {
	await page.goto('/');
	const welcome = await page.locator('.marks li').allTextContents();
	expect(welcome).toContain('named, not in the proof Lean built');
	expect(welcome).toContain('Dashed gold is still to show.');
	await page.goto('/read/bertrand/Bertrand.real_main_inequality');
	await page.locator('[role=treeitem]').first().waitFor();
	await page.keyboard.press('?');
	await expect(page.locator('.keys .marks li')).toHaveCount(welcome.length);
	// the same marks; in a proof's panel a move's mark also lists the tactics read as it (phase J)
	const keys = await page.locator('.keys .marks li').evaluateAll((els) =>
		els.map((li) => {
			const c = li.cloneNode(true) as HTMLElement;
			c.querySelector('.tactics')?.remove();
			return c.textContent ?? '';
		})
	);
	expect(keys.map((t) => t.trim())).toEqual(welcome.map((t) => t.trim()));
	expect(await page.locator('.keys .marks .tactics code').count()).toBeGreaterThan(0);
});
