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

test('in "Lean and picture" the first proof of a page says what the picture shows, once', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	for (const f of ['infinitely-many-primes', 'sqrt-two-irrational', 'bertrand']) {
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		const caption = page.locator('[data-pic-caption]');
		await expect(caption).toHaveCount(1);
		await expect(caption).toContainText('A line runs from a fact to the step that uses it.');
	}
});

test('in "Lean and picture" a definition is not drawn as a proof', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/learn-induction?view=picture');
	await settled(page, 30_000);
	// `def sumTo : ℕ → ℕ`: nothing is "left to prove" in it
	const def = page.locator('[id="decl-Learn.sumTo"]');
	await expect(def).toHaveCount(1);
	await expect(def.locator('[data-pic-head]')).toHaveCount(0);
	await expect(def).toContainText('Definition.');
	// the page's theorems are drawn
	expect(await page.locator('[data-pic-head]').count()).toBeGreaterThan(0);
});

test('in "Lean and picture" a step that changes part of a formula is drawn on it, and the caption says so only there', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	// √2: `rintro ⟨q', rfl⟩` turns `hq : 0 ≤ q` into `hq : 0 ≤ q' * q'`
	await page.goto('/side/sqrt-two-irrational?view=picture');
	await settled(page, 30_000);
	const found = await page.evaluate(() => {
		const boxes = [...document.querySelectorAll<HTMLElement>('.pbox')].filter((b) =>
			b.querySelector('[data-how]')
		);
		const at = () =>
			boxes.map((b) =>
				[...b.querySelectorAll('.text :is(mi, mo, mn)')].map((e) => e.getBoundingClientRect().left)
			);
		const texts = [...document.querySelectorAll('.pbox [data-how]')].map((e) =>
			(e.textContent ?? '').replace(/\s+/gu, '')
		);
		// a mark takes no room: with the marks taken off, no glyph moves
		const before = at();
		for (const e of document.querySelectorAll('.pbox [data-how]')) {
			e.removeAttribute('data-how');
			e.classList.remove('tint');
		}
		const moved = at().flatMap((xs, i) =>
			xs.flatMap((x, j) => (Math.abs(x - before[i][j]) > 0.3 ? [boxes[i].textContent] : []))
		);
		return { texts, moved };
	});
	expect(found.texts).toContain('q');
	expect(found.moved).toEqual([]);
	// `refine Iff.not` then `constructor`: of `A ↔ B`, only the sign went, and `A → B` came
	expect(found.texts).toContain('↔');
	await expect(page.locator('[data-pic-caption]')).toContainText('the part that goes');
	// a page says what the marks are exactly when it draws one
	for (const f of ['infinitely-many-primes', 'learn-induction']) {
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		const drawn = await page.locator('.pbox [data-how]').count();
		const said = (await page.locator('[data-pic-caption]').first().textContent()) ?? '';
		expect(said.includes('the part that goes'), f).toBe(drawn > 0);
	}
});
