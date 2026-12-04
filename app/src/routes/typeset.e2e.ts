import { expect, test } from '@playwright/test';

/**
 * Typeset spacing on a page (polish.md, 3c; the rules in mathml.ts, unit-tested
 * in mathml.spec.ts): measured on Gauss's sum, its statement and its board.
 * A relation or a binary operator has the same space on both sides, a medium
 * space (4/18 em); a bracket hugs what it holds.
 */
test('Typeset: the gaps around signs on the Gauss page', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: true }))
	);
	await page.goto('/read/gauss-sum/Finset.sum_range_id_mul_two');
	await expect(page.locator('.formula.typeset').first()).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	const gaps = await page.evaluate(() => {
		const out: { sign: string; left: number; right: number; em: number }[] = [];
		const leaves = (f: Element) =>
			[...f.querySelectorAll('mi, mn, mo')].filter((e) => (e.textContent ?? '').trim());
		for (const f of document.querySelectorAll('.formula.typeset')) {
			if (f.parentElement?.closest('.formula')) continue;
			const ls = leaves(f);
			ls.forEach((e, i) => {
				if (e.tagName.toLowerCase() !== 'mo' || i === 0 || i === ls.length - 1) return;
				const r = e.getBoundingClientRect();
				const a = ls[i - 1].getBoundingClientRect();
				const b = ls[i + 1].getBoundingClientRect();
				// only where the three sit on one line
				if (Math.abs(a.bottom - r.bottom) > 6 || Math.abs(b.bottom - r.bottom) > 6) return;
				const em = parseFloat(getComputedStyle(e).fontSize);
				out.push({
					sign: e.textContent.trim(),
					left: r.left - a.right,
					right: b.left - r.right,
					em
				});
			});
		}
		return out;
	});
	const of = (s: string) => gaps.filter((g) => g.sign === s);
	expect(of('=').length).toBeGreaterThan(0);
	for (const sign of ['=', '·', '+', '<', '∈'])
		for (const g of of(sign)) {
			// the same on both sides, and about a medium space (the glyphs' own side bearings aside)
			const say = `${sign} ${JSON.stringify(g)}`;
			expect(Math.abs(g.left - g.right), say).toBeLessThan(1.5);
			expect(g.left, say).toBeGreaterThan(0.15 * g.em);
			expect(g.left, say).toBeLessThan(0.4 * g.em);
		}
	// a bracket hugs what it holds
	for (const g of of('(')) expect(g.right, JSON.stringify(g)).toBeLessThan(0.12 * g.em);
	for (const g of of(')')) expect(g.left, JSON.stringify(g)).toBeLessThan(0.12 * g.em);
});
