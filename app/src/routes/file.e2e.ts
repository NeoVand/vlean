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
	// the rows are the cast: no chips under the title (polish 103)
	await expect(page.locator('.cast')).toHaveCount(0);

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
	// one result is used by nothing in the file: its line says nothing of uses (defect 55)
	await expect(page.locator('.decl .uses').first()).toBeVisible();
	await expect(page.locator('.decl').getByText('Not used in this file')).toHaveCount(0);
	await page.getByRole('radio', { name: 'Outline' }).click();
	await page.reload();
	await expect(page.getByRole('radio', { name: 'Outline' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	// a definition's row has no link of a proof's (its name is its link): design/not-a-proof.md
	await page.getByRole('radio', { name: 'Full' }).click();
	await page.goto('/read/konigsberg');
	await expect(page.locator('.decl')).toHaveCount(11);
	await expect(
		page.locator('.decl:has(svg.sign.cases) .proof, .decl:has(svg.sign.expression) .proof')
	).toHaveCount(0);
});

test('the keys panel lists the marks the welcome page lists', async ({ page }) => {
	await page.goto('/old');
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

test('a file’s map: none under three declarations, never taller than the file (defect 73)', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	for (const url of ['/read/four-squares', '/read/fermat-little']) {
		await page.goto(url);
		await expect(page.locator('h1')).toBeVisible();
		await expect(page.locator('.strip-box .strip'), url).toHaveCount(0);
	}
	await page.goto('/read/bertrand');
	const strip = page.locator('.strip-box .strip');
	await expect(strip).toBeVisible();
	await expect(strip.locator('rect').first()).toBeVisible();
	const [h, col] = await page.evaluate(() => [
		document.querySelector('.strip-box')!.getBoundingClientRect().height,
		document.querySelector('.strip-col')!.getBoundingClientRect().height
	]);
	expect(h).toBeGreaterThan(600);
	expect(h).toBeLessThanOrEqual(col);
});
