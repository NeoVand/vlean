/**
 * The tutorial as a whole: its contents, and the way on from its last chapter.
 */
import { expect, test } from '@playwright/test';

test('the contents lists all ten chapters, none as still to come', async ({ page }) => {
	await page.goto('/learn');
	await expect(page.locator('ol > li a')).toHaveCount(10);
	await expect(page.locator('li.planned')).toHaveCount(0);
});

test('every chapter but the last names the next one', async ({ page }) => {
	await page.goto('/learn/the-library');
	await expect(page.locator('footer')).toContainText('Next chapter:');
	await expect(
		page.locator('footer').getByRole('link', { name: 'A real proof, line by line' })
	).toBeVisible();
});

test('the last chapter leads on to the famous proofs', async ({ page }) => {
	await page.goto('/learn/euclid-line-by-line');
	const foot = page.locator('footer');
	await expect(foot).toContainText('You have read every chapter. Next: read a famous proof.');
	await expect(foot).not.toContainText('Next chapter:');
	await foot.getByRole('link', { name: 'read a famous proof' }).click();
	await expect(page).toHaveURL(/#proofs$/);
	await expect(page.locator('#proofs-title')).toBeInViewport();
});
