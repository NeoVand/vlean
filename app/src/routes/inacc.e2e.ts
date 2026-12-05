/**
 * The mark of a name Lean made up (`n✝`) stands after its name, always. The mark is
 * a small box of its own (Inacc.svelte); inside a hanging unit of a formula (rule 8,
 * a negative first-line indent) a box that does not set its own indent takes the
 * unit's, and its dagger was drawn a step to the left, over the name (`V†n`), while
 * the same formula with no hang was right. Here every mark in a formula is a box with
 * width, and its dagger begins where the text before it ends.
 *
 * On the trial page of the picture of how a proof moves, on Sensitivity, whose instances
 * name `n✝`. The reading page typesets its formulas (the mark is then MathML's, in no
 * box of its own), but shows one too wide for its column as Lean prints it: there, at
 * 280 px, no box in a formula but a unit takes a unit's indent.
 */
import { expect, test, type Page } from '@playwright/test';
import { settled } from './past-edge';

async function misplaced(page: Page): Promise<[number, string[]]> {
	return page.evaluate(() => {
		const out: string[] = [];
		const marks = [...document.querySelectorAll<HTMLElement>('.formula span.inacc')];
		for (const m of marks) {
			if (!m.getClientRects().length) continue;
			const box = m.getBoundingClientRect();
			const range = document.createRange();
			range.selectNodeContents(m);
			const glyph = range.getBoundingClientRect();
			// the text just before the mark, in the same line of text
			const before = m.previousSibling;
			let end = -Infinity;
			if (before) {
				range.selectNodeContents(before);
				const rs = [...range.getClientRects()].filter((r) => r.width > 0);
				if (rs.length) end = rs[rs.length - 1].right;
			}
			const unit = m.closest('.u, .formula');
			const text = (unit?.textContent ?? '').replace(/\s+/gu, ' ').trim().slice(0, 50);
			if (box.width < 1 || glyph.left < end - 0.5)
				out.push(
					`"${text}": the mark's box ${box.width.toFixed(1)} px wide, its dagger at ` +
						`${glyph.left.toFixed(1)} px, the text before it ending at ${end.toFixed(1)} px`
				);
		}
		return [marks.length, out] as [number, string[]];
	});
}

/** Boxes inside a formula that are not its units, and do not set their own indent. */
async function indented(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const out = new Set<string>();
		for (const el of document.querySelectorAll('.formula *')) {
			const cs = getComputedStyle(el);
			if (!/^inline-(?:block|flex|grid)$/u.test(cs.display) || el.matches('.u')) continue;
			if (parseFloat(cs.textIndent) !== 0)
				out.add(`<${el.localName} class="${String(el.className)}">: indent ${cs.textIndent}`);
		}
		return [...out];
	});
}

test('no box inside a formula but its units takes a hanging indent, on the reading pages', async ({
	page
}) => {
	test.setTimeout(240_000);
	// at 280 px, where a sentence's formula too wide for its column is shown as Lean prints it
	await page.setViewportSize({ width: 280, height: 900 });
	const found: string[] = [];
	for (const f of ['sensitivity', 'bertrand', 'sqrt-two-irrational', 'four-squares']) {
		await page.goto(`/side/${f}?detail=everything`);
		// (Sensitivity at everything is the longest page: on a loaded machine it settles in 20 s)
		await settled(page, 45_000);
		for (const x of await indented(page)) found.push(`${f}: ${x}`);
		const [, odd] = await misplaced(page);
		found.push(...odd.map((x) => `${f}: ${x}`));
	}
	expect(found, found.join('\n')).toEqual([]);
});

test('a made-up name’s mark stands after its name, in the picture of how a proof moves', async ({
	page
}) => {
	await page.setViewportSize({ width: 1100, height: 900 });
	// (prerendered for six files only: reached from one of them, as a link would)
	await page.goto('/shape/bertrand');
	await expect(page.locator('section.moves').first()).toBeVisible({ timeout: 20_000 });
	await page.evaluate(() => {
		const a = document.createElement('a');
		a.href = '/shape/sensitivity';
		document.body.append(a);
		a.click();
	});
	await page.waitForURL('**/shape/sensitivity');
	await expect(page.locator('article[id="decl-Sensitivity.f_squared"] section.moves')).toBeVisible({
		timeout: 20_000
	});
	await settled(page);
	const [n, odd] = await misplaced(page);
	expect(n).toBeGreaterThan(0);
	expect([...odd, ...(await indented(page))], odd.join('\n')).toEqual([]);
});
