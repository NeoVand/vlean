/**
 * The Lean under a row prints the step's source as it is: every line from its
 * own start, no blank line after the last, the numbers in one column
 * (design/polish.md, defects 22 and 23).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const DATA = resolve(import.meta.dirname, '../../static/data/gallery/infinitely-many-primes.json');
const source = (JSON.parse(readFileSync(DATA, 'utf8')) as { source: string }).source.split('\n');

async function openNp(page: Page) {
	await page.goto('/read/infinitely-many-primes/Nat.exists_infinite_primes');
	const row = page
		.locator('[role=treeitem]')
		.filter({ hasText: 'np' })
		.filter({ hasText: 'Claim' });
	await row.first().locator('button.tag').click();
	const pre = page.locator('.lean pre');
	await expect(pre).toBeVisible();
	return pre;
}

for (const width of [1440, 390]) {
	test(`the Lean under a row is the step's source, line for line (${width} px)`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 900 });
		const pre = await openNp(page);
		const numbers = (await pre.locator('.ln').allInnerTexts()).map(Number);
		expect(numbers[0]).toBe(39);
		expect(numbers).toEqual(numbers.map((_, i) => 39 + i));
		// the step's lines, each from its own start, less the step's own indentation
		const lines0 = source.slice(38, 38 + numbers.length);
		const cut = lines0[0].length - lines0[0].trimStart().length;
		const want = lines0.map((l) => l.slice(cut));
		const lines = await pre
			.locator('.l')
			.evaluateAll((ls) => ls.map((l) => l.querySelector('.t')?.textContent ?? ''));
		expect(lines).toEqual(want);
		// nothing printed between the lines: the block's text is the lines and their numbers
		const text = await pre.evaluate((p) => p.textContent ?? '');
		expect(text).toBe(numbers.map((n, i) => `${n}${want[i]}`).join(''));
		// one left edge for the numbers
		const lefts = await pre
			.locator('.ln')
			.evaluateAll((ns) => ns.map((n) => Math.round(n.getBoundingClientRect().left)));
		expect(new Set(lefts).size).toBe(1);
	});
}

test('on a phone a long Lean line wraps under no number, hanging past its own start', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const pre = await openNp(page);
	expect(await pre.evaluate((p) => p.scrollWidth <= p.clientWidth + 1)).toBe(true);
	const hangs = await pre.locator('.l').evaluateAll((ls) =>
		ls.map((l) => {
			const t = l.querySelector('.t')!;
			const range = document.createRange();
			range.selectNodeContents(t);
			const rows = [...range.getClientRects()].filter((r) => r.width > 0);
			const tops = [...new Set(rows.map((r) => Math.round(r.top)))];
			if (tops.length < 2) return null;
			const text = t.textContent ?? '';
			const ch = parseFloat(getComputedStyle(t).fontSize) * 0.602;
			const ind = text.length - text.trimStart().length;
			const first = Math.min(
				...rows.filter((r) => Math.round(r.top) === tops[0]).map((r) => r.left)
			);
			const next = Math.min(
				...rows.filter((r) => Math.round(r.top) === tops[1]).map((r) => r.left)
			);
			return { want: (ind + 2) * ch, got: next - first };
		})
	);
	const wrapped = hangs.filter((h) => h !== null);
	expect(wrapped.length).toBeGreaterThan(0);
	for (const h of wrapped as { want: number; got: number }[])
		expect(Math.abs(h.got - h.want)).toBeLessThan(2);
});
