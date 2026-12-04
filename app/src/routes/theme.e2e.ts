import { expect, test } from '@playwright/test';

test('the theme: the choice survives a reload and is set before the page has a body', async ({
	page
}) => {
	// what `data-theme` says at the moment <body> appears, on every load
	await page.addInitScript(() => {
		const w = window as unknown as { __atBody?: string };
		new MutationObserver((_, obs) => {
			if (!document.body) return;
			w.__atBody = document.documentElement.dataset.theme ?? 'none';
			obs.disconnect();
		}).observe(document, { childList: true, subtree: true });
	});
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/read/sensitivity');
	const atBody = () => page.evaluate(() => (window as unknown as { __atBody?: string }).__atBody);
	const paper = () =>
		page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
	const button = page.locator('button.theme');
	await expect(button).toHaveAttribute('aria-label', 'Theme: System');
	expect(await atBody()).toBe('none');
	const light = await paper();

	// system → light → dark
	await button.click();
	await button.click();
	await expect(button).toHaveAttribute('aria-label', 'Theme: Dark');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	const dark = await paper();
	expect(dark).not.toBe(light);

	await page.reload();
	await expect(button).toHaveAttribute('aria-label', 'Theme: Dark');
	// set before the first paint: already there when <body> was parsed
	expect(await atBody()).toBe('dark');
	expect(await paper()).toBe(dark);

	// back to the system's choice: forgotten on reload
	await button.click();
	await expect(button).toHaveAttribute('aria-label', 'Theme: System');
	await page.reload();
	expect(await atBody()).toBe('none');
	expect(await paper()).toBe(light);
});
