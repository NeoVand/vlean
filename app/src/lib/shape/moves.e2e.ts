/**
 * The picture of how a proof moves never says something untrue when it cuts
 * (briefShape4.md, 1): every box, as drawn, shows its whole statement or ends
 * with the mark and says so; and no formula is clipped at the side.
 */
import { expect, test, type Page } from '@playwright/test';

async function boxes(page: Page, url: string, width: number) {
	await page.setViewportSize({ width, height: 900 });
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	await page.goto(url);
	await expect(page.locator('.moves .box').first()).toBeVisible();
	await page.waitForTimeout(600);
	const list = await page.locator('.moves .box[data-id]').evaluateAll((els) =>
		els.map((b) => {
			const t = b.querySelector<HTMLElement>('.text');
			return {
				id: (b as HTMLElement).dataset.id,
				// held at its four lines with more than a glyph's reach below, or wider than its box (a glyph reaching
				// below its line is not a cut)
				whole: t
					? !(
							(t.clientHeight >= parseFloat(getComputedStyle(t).maxHeight) - 1 &&
								t.scrollHeight > t.clientHeight + 8) ||
							t.scrollWidth > t.clientWidth + 2
						)
					: true,
				marked: b.classList.contains('cut'),
				mark: t ? getComputedStyle(t, '::after').content : 'none',
				said: (b.textContent ?? '').includes('cut short')
			};
		})
	);
	return { list, errors };
}

for (const url of ['/shape/infinitely-many-primes', '/side/infinitely-many-primes'])
	for (const width of [390, 1440])
		test(`Euclid on ${url} at ${width} px: every box is whole, or ends with the mark and says so`, async ({
			page
		}) => {
			const { list, errors } = await boxes(page, url, width);
			expect(list.length).toBeGreaterThan(5);
			for (const b of list) {
				if (b.whole) expect(b.marked, b.id).toBe(false);
				else {
					expect(b.marked, b.id).toBe(true);
					expect(b.mark, b.id).toBe('"…"');
					expect(b.said, b.id).toBe(true);
				}
			}
			const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
			expect(sw).toBeLessThanOrEqual(w);
			expect(errors).toEqual([]);
		});

test('a long statement is cut with the mark, and pressed shows the whole', async ({ page }) => {
	const { list } = await boxes(page, '/shape/bertrand', 1440);
	const i = list.findIndex((b) => b.marked);
	expect(i).toBeGreaterThanOrEqual(0);
	const box = page.locator('.moves .box[data-id]').nth(i);
	await box.click();
	await expect(box).toHaveAttribute('aria-expanded', 'true');
	await expect(box).not.toHaveClass(/\bcut\b/u);
});
