/**
 * "Lean and picture" (a trial, `?view=picture`): beside each block of a proof's Lean
 * stands its row of the picture, level with it. On Euclid, √2 and Bertrand at 1440 px:
 * every block of a proof with steps has a row of the picture beside it, beginning level
 * with the block's first line; the lines between rows are drawn; nothing passes the
 * window's edge.
 */
import { expect, test } from '@playwright/test';
import { settled } from './past-edge';

for (const f of ['infinitely-many-primes', 'sqrt-two-irrational', 'bertrand'])
	test(`/side/${f} in "Lean and picture": a row of the picture beside each step's Lean`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		await expect(page.getByRole('button', { name: 'Lean and picture' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		const found = await page.evaluate(() => {
			const out: string[] = [];
			let beside = 0;
			for (const pair of document.querySelectorAll<HTMLElement>('.pair:has(.pic-cell)')) {
				if (pair.dataset.kind === 'statement') continue;
				const lean = pair.querySelector('.lean-cell')!.getBoundingClientRect();
				const row = pair.querySelector('.prow');
				if (!row) {
					// a block with no step (a `·` alone, a closing line) has no row
					continue;
				}
				beside++;
				const r = row.getBoundingClientRect();
				if (Math.abs(r.top - lean.top) > 12)
					out.push(`line ${pair.dataset.from}: its row ${Math.round(r.top - lean.top)} px off`);
			}
			const wide = document.documentElement.scrollWidth > document.documentElement.clientWidth;
			return {
				out,
				beside,
				lines: document.querySelectorAll('.pic-lines path.use').length,
				heads: document.querySelectorAll('[data-pic-head]').length,
				wide
			};
		});
		expect(found.beside).toBeGreaterThan(5);
		expect(found.heads).toBeGreaterThan(0);
		expect(found.lines).toBeGreaterThan(0);
		expect(found.wide).toBe(false);
		expect(found.out, found.out.join('\n')).toEqual([]);
	});
