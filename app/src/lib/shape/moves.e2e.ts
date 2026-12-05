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

/**
 * The picture never reaches past its own box, nor a lane past the picture, in
 * any engine: the property is held here in the engine this machine has.
 */
const PICTURES = [
	'/',
	'/side/infinitely-many-primes',
	'/side/sqrt-two-irrational',
	'/side/cantor',
	'/learn/why-lean',
	'/learn/known-and-left-to-prove',
	'/shape/infinitely-many-primes',
	'/shape/sqrt-two-irrational',
	'/shape/learn-known-and-left-to-prove'
];

async function within(page: Page) {
	return page.locator('section.moves').evaluateAll((list) =>
		list.flatMap((s) => {
			const out: string[] = [];
			const box = s.getBoundingClientRect();
			const holder = s.parentElement!.getBoundingClientRect();
			const name = (e: Element) =>
				`${e.className.toString().split(' ')[0]} "${(e.textContent ?? '')
					.replace(/\u200B/gu, '')
					.trim()
					.slice(0, 30)}"`;
			if (box.right > holder.right + 0.5)
				out.push(
					`the picture ${Math.round(box.right)} > its container ${Math.round(holder.right)}`
				);
			for (const e of s.querySelectorAll('.grid > .head, .known, .step, .lane, .box')) {
				const r = e.getBoundingClientRect().right;
				if (r > box.right + 0.5) out.push(`${name(e)} ${Math.round(r)} > ${Math.round(box.right)}`);
			}
			return out;
		})
	);
}

for (const url of PICTURES)
	test(`at 390 px the picture keeps inside its box: ${url}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(url);
		await expect(page.locator('section.moves').first()).toBeVisible();
		await page.waitForTimeout(600);
		expect(await within(page)).toEqual([]);
	});

test('squeezed past a phone, at 320 px, a box too narrow for its statement cuts it, and the picture still keeps inside', async ({
	page
}) => {
	const { list } = await boxes(page, '/side/sqrt-two-irrational', 320);
	expect(await within(page)).toEqual([]);
	const i = list.findIndex((b) => b.marked);
	expect(i, 'a box is cut short').toBeGreaterThanOrEqual(0);
	for (const b of list)
		if (!b.whole) {
			expect(b.marked, b.id).toBe(true);
			expect(b.mark, b.id).toBe('"…"');
			expect(b.said, b.id).toBe(true);
		}
	const box = page.locator('.moves .box[data-id]').nth(i);
	await box.click();
	await expect(box).toHaveAttribute('aria-expanded', 'true');
	await expect(box).not.toHaveClass(/\bcut\b/u);
});

test('copying a page of typeset formulas yields Lean’s text, with no zero-width space from their breaks', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/side/infinitely-many-primes');
	await expect(page.locator('section.moves').first()).toBeVisible();
	// the breaks are there to be copied past: typeset formulas hold them
	expect(await page.locator('.formula.typeset .wb').count()).toBeGreaterThan(0);
	const copied = await page.evaluate(() => {
		const range = document.createRange();
		range.selectNodeContents(document.querySelector('main')!);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);
		const dt = new DataTransfer();
		document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true }));
		return dt.getData('text/plain');
	});
	expect(copied).toContain('n ≤ p');
	expect(copied).not.toContain('\u200B');
});
