import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		if (!localStorage.getItem('vlean.lens'))
			localStorage.setItem('vlean.lens', JSON.stringify({ stage: true }));
	});
	await page.setViewportSize({ width: 1440, height: 900 });
});

test('the stage at the obtain row of real_main_inequality', async ({ page }) => {
	await page.goto('/read/bertrand/Bertrand.real_main_inequality#L101.4');
	// a band over the rows, not on the board
	await expect(page.locator('.board .stage')).toHaveCount(0);
	const stage = page.locator('.stage-band .stage');
	await expect(stage.locator('.line')).toBeVisible();

	// the main rail holds x1, x2, x in that order, and the claim is a ring
	const main = stage.locator('.mark[data-rail="0"]');
	await expect(main.and(page.locator('[data-mark="x1"]'))).toHaveCount(1);
	const xs = await main.evaluateAll((els) =>
		els.map((e) => ({ m: e.getAttribute('data-mark'), x: e.getBoundingClientRect().x }))
	);
	const at = (m: string) => xs.find((e) => e.m === m)!.x;
	expect(at('x1')).toBeLessThan(at('x2'));
	expect(at('x2')).toBeLessThan(at('x'));
	await expect(stage.locator('.dot.claim')).toHaveCount(1);
	await expect(stage.locator('.counts')).toContainText('claim drawn');

	// pointing at the sign between x1 and x2 lights h2 on the board
	// a granted line is li.fact: an outline round added lines is an li too (defect 91)
	const h2 = page.locator('.board .granted li.fact', { hasText: 'h2 : x1 < x2' });
	await expect(h2).not.toHaveClass(/pointed/);
	await stage.getByRole('button', { name: 'h2 : x1 < x2', exact: true }).hover();
	await expect(h2).toHaveClass(/pointed/);

	// 512 is not touched by the step: behind "1 more number", then on a bar from 0.5 to x
	await expect(stage.locator('[data-bar]')).toHaveCount(0);
	await stage.getByRole('button', { name: '1 more number' }).click();
	const bar = stage.locator('[data-bar="512"]');
	await expect(bar).toBeVisible();
	const box = await bar.boundingBox();
	const half = await stage.locator('.mark[data-mark="0.5"] .labels').boundingBox();
	const x = await stage.locator('.mark[data-mark="x"] .labels').boundingBox();
	expect(Math.abs(box!.x - (half!.x + half!.width / 2))).toBeLessThan(3);
	expect(Math.abs(box!.x + box!.width - (x!.x + x!.width / 2))).toBeLessThan(3);

	// and the Stage lens is a key away
	await page.mouse.move(0, 0);
	await page.keyboard.press('s');
	await expect(page.locator('.stage-band')).toHaveCount(0);
});

test('the band folds to its counts line, and stays folded', async ({ page }) => {
	await page.goto('/read/bertrand/Nat.exists_prime_lt_and_le_two_mul');
	const band = page.locator('.stage-band');
	// before any row is selected: the statement's picture, right under the statement
	await expect(band.locator('[data-mark="2 * n"]')).toBeVisible();
	await band.getByRole('button', { name: 'Fold the stage' }).click();
	await expect(band.locator('.line')).toHaveCount(0);
	await expect(band.locator('.counts')).toBeVisible();
	await page.reload();
	await expect(band.getByRole('button', { name: 'Unfold the stage' })).toBeVisible();
	await expect(band.locator('.line')).toHaveCount(0);
});

test('sets and maps: Schröder–Bernstein at hns', async ({ page }) => {
	await page.goto('/read/TacticHeavy/Function.Embedding.vlean_schroeder_bernstein_of_rel#L41.2');
	const band = page.locator('.stage-band');
	// two shapes, each split in two
	await expect(band.locator('.region.half')).toHaveCount(4);
	await expect(band.locator("[data-region=\"s = (g '' (f '' s)ᶜ)ᶜ\"]")).toBeVisible();
	await expect(band.locator('[data-region="f \'\' s"]')).toBeVisible();
	await expect(band.locator('[data-region="(f \'\' s)ᶜ"]')).toBeVisible();
	// pointing at the merged region lights hns on the board
	const hns = page.locator('.board li.fact', { hasText: "hns : g '' (f '' s)ᶜ = sᶜ" }).first();
	await expect(hns).not.toHaveClass(/pointed/);
	await band.locator("[data-region=\"sᶜ = g '' (f '' s)ᶜ\"]").hover();
	await expect(hns).toHaveClass(/pointed/);
});

/** Nothing on the stage is clipped, and no two labels overlap: with the Typeset lens on and off. */
type Box = { x: number; y: number; w: number; h: number };
/** Top to bottom inside: the line may scroll sideways, never up and down. */
const within = (a: Box, b: Box) => a.y >= b.y - 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const apart = (a: Box, b: Box) =>
	a.x + a.w <= b.x + 0.5 ||
	b.x + b.w <= a.x + 0.5 ||
	a.y + a.h <= b.y + 0.5 ||
	b.y + b.h <= a.y + 0.5;

for (const typeset of [true, false]) {
	const face = typeset ? 'typeset' : 'plain';

	test(`sets, ${face}: the labels of hns's picture stay in their parts and apart`, async ({
		page
	}) => {
		await page.addInitScript(
			(t) => localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: t })),
			typeset
		);
		await page.goto(
			'/read/schroeder-bernstein/Function.Embedding.schroeder_bernstein_of_rel#L61.2'
		);
		const sets = page.locator('.stage-band .sets');
		await expect(sets.locator('.region').first()).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		await expect
			.poll(async () =>
				sets.evaluate((root) => {
					const band = root.closest('.stage-band')!.getBoundingClientRect();
					const bandBox = { x: band.x, y: band.y, w: band.width, h: band.height };
					const names = [...root.querySelectorAll('.region')].flatMap((reg) =>
						[...reg.querySelectorAll('.name')].map((n) => ({ reg, n }))
					);
					const bad: string[] = [];
					for (const { reg, n } of names) {
						const r = reg.getBoundingClientRect();
						const b = n.getBoundingClientRect();
						const nb = { x: b.x, y: b.y, w: b.width, h: b.height };
						const pad = parseFloat(getComputedStyle(reg).paddingRight);
						if (nb.x + nb.w > r.right - pad + 0.5) bad.push(`past its part: ${n.textContent}`);
						if (
							nb.y < bandBox.y - 0.5 ||
							nb.y + nb.h > bandBox.y + bandBox.h + 0.5 ||
							nb.y + nb.h > r.bottom + 0.5
						)
							bad.push(`clipped: ${n.textContent}`);
					}
					for (let i = 0; i < names.length; i++)
						for (let j = i + 1; j < names.length; j++) {
							if (names[i].reg === names[j].reg) continue;
							const a = names[i].n.getBoundingClientRect();
							const c = names[j].n.getBoundingClientRect();
							const sep =
								a.right <= c.left + 0.5 ||
								c.right <= a.left + 0.5 ||
								a.bottom <= c.top + 0.5 ||
								c.bottom <= a.top + 0.5;
							if (!sep) bad.push(`overlap: ${names[i].n.textContent} / ${names[j].n.textContent}`);
						}
					return bad.join('; ');
				})
			)
			.toBe('');
	});

	test(`line, ${face}: a tall claim on the number line is whole inside the band`, async ({
		page
	}) => {
		await page.addInitScript(
			(t) => localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: t })),
			typeset
		);
		await page.goto('/read/AIGenerated/induction_sumkexp3eqsumksq#L35.10');
		await page.locator('[role=treeitem][aria-selected=true] .chain-toggle').click();
		// press what a reader presses, a cell of the line (was a click on the line, which is
		// `display: contents`). With Typeset on the lines above are taller and this one starts
		// below the window, so the press first scrolls it into view, while the chain is still
		// opening: that scroll once moved the chain's clip and slid the line from under the press
		// (fixed in ProofRow.svelte, chains-clip)
		await page.locator('[data-chain-line="3"] > .cell').first().click();
		await expect(page.locator('[data-chain-line="3"]')).toHaveAttribute('aria-current', 'step');
		const band = page.locator('.stage-band');
		await expect(band.locator('.line .mark').first()).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		await expect
			.poll(async () => {
				const marks = await band.locator('.line .mark').evaluateAll((els) =>
					els.map((e) => {
						const r = e.getBoundingClientRect();
						// what may clip it: every box between it and the band that does not let it overflow
						let top = -Infinity;
						let bottom = Infinity;
						for (let a = e.parentElement; a; a = a.parentElement) {
							const cs = getComputedStyle(a);
							if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
								const c = a.getBoundingClientRect();
								top = Math.max(top, c.top);
								bottom = Math.min(bottom, c.bottom);
							}
							if (a.classList.contains('stage-band')) break;
						}
						return { x: r.x, y: r.y, w: r.width, h: r.height, clip: { top, bottom } };
					})
				);
				const bad: string[] = [];
				marks.forEach((m, i) => {
					const clip = { x: 0, y: m.clip.top, w: 0, h: m.clip.bottom - m.clip.top };
					if (!within(m, clip)) bad.push(`clipped: mark ${i}`);
					marks.slice(i + 1).forEach((o, j) => {
						if (!apart(m, o)) bad.push(`overlap: ${i} / ${i + j + 1}`);
					});
				});
				return bad.join('; ');
			})
			.toBe('');
	});
}

test('sets: Cantor, before and after the obtain row', async ({ page }) => {
	await page.goto('/read/cantor/Function.cantor_surjective#L374.65');
	const band = page.locator('.stage-band');
	// before: no set picture (a shape with nothing in it is not one)
	await expect(band.locator('.counts')).toBeVisible();
	await expect(band.locator('.sets')).toHaveCount(0);

	// after: one region with both names, a hollow, pointing lights ha
	await page.goto('/read/cantor/Function.cantor_surjective#L375.2');
	await page.reload();
	const region = band.locator('[data-region="f a = {a | ¬a ∈ f a}"]');
	await expect(region).toBeVisible();
	await expect(band.locator('[data-region]')).toHaveCount(1);
	await expect(band.locator('.sets .dot.hollow')).toHaveCount(1);
	await expect(band.locator('.sets .dot.hollow')).toHaveText('a');
	const ha = page.locator('.board li.fact', { hasText: 'ha : f a = {a | ¬a ∈ f a}' }).first();
	await expect(ha).not.toHaveClass(/pointed/);
	await region.hover();
	await expect(ha).toHaveClass(/pointed/);
	// the dot sits inside the shape, not on the region's label
	const dot = await band.locator('.sets .dot.hollow').boundingBox();
	const pic = await band.locator('.sets .picture').boundingBox();
	expect(dot!.x).toBeGreaterThan(pic!.x);
	expect(dot!.x + dot!.width).toBeLessThan(pic!.x + pic!.width);
});

test('sets: Vitali, a point granted in two regions is drawn in both', async ({ page }) => {
	await page.goto('/read/vitali/Vitali.exists_disjoint_covering_ae#L409');
	const band = page.locator('.stage-band');
	const e = band.locator('.sets .dot[data-dot="e"] .disc');
	const box = async (sel: string) => (await band.locator(sel).first().boundingBox())!;
	const d = (await e.boundingBox())!;
	const c = { x: d.x + d.width / 2, y: d.y + d.height / 2 };
	const within = (b: { x: number; y: number; width: number; height: number }) =>
		c.x > b.x && c.x < b.x + b.width && c.y > b.y && c.y < b.y + b.height;
	expect(within(await box('[data-region="B a"]'))).toBe(true);
	expect(within(await box('[data-region="B b"]'))).toBe(true);
});

test('sets: nothing sits on a caption (Vitali, line 368)', async ({ page }) => {
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/read/vitali/Vitali.exists_disjoint_covering_ae#L368');
		await page.reload();
		const sets = page.locator('.stage-band .sets');
		await expect(page.locator('.stage-band .counts')).toBeVisible();
		const u = page.getByRole('button', { name: 'Unfold the stage' });
		if (await u.count()) await u.click();
		await expect(sets.locator('.dot.hollow')).toHaveCount(1);
		const overlaps = await sets.evaluate((root) => {
			const boxes = (sel: string) =>
				[...root.querySelectorAll(sel)].map((e) => e.getBoundingClientRect());
			const meet = (a: DOMRect, b: DOMRect) =>
				a.left < b.right - 0.5 &&
				b.left < a.right - 0.5 &&
				a.top < b.bottom - 0.5 &&
				b.top < a.bottom - 0.5;
			const words = boxes('.foot > *');
			const dots = boxes('.dot');
			return dots.flatMap((d) => words.filter((w) => meet(d, w))).length;
		});
		expect(overlaps).toBe(0);
	}
});

test('a region’s label sits inside its region, the caption’s patch is the colour under it, one border (defects 27–29)', async ({
	page
}) => {
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/read/cantor/Function.cantor_surjective#L375.2');
		await page.reload();
		// the band drawn first (on a phone it opens folded): asked at once, the fold could be missed
		await expect(page.locator('.stage-band .counts')).toBeVisible();
		const u = page.getByRole('button', { name: 'Unfold the stage' });
		if (await u.count()) await u.click();
		const band = page.locator('.stage-band');
		const region = band.locator('[data-region="f a = {a | ¬a ∈ f a}"]');
		await expect(region).toBeVisible();
		const r = (await region.boundingBox())!;
		const l = (await region.locator('.names').boundingBox())!;
		// 8 px from the shape's border and from the dividing line (the region is the left half)
		expect(l.x - r.x).toBeGreaterThan(7.5);
		expect(l.y - r.y).toBeGreaterThan(7.5);
		expect(r.x + r.width - (l.x + l.width)).toBeGreaterThan(7.5);
		expect(r.y + r.height - (l.y + l.height)).toBeGreaterThan(7.5);
		// the patch behind the caption is the colour of the panel
		const [patch, under] = await band
			.locator('.foot > *')
			.first()
			.evaluate((p) => {
				let a = p.parentElement;
				while (a && getComputedStyle(a).backgroundColor === 'rgba(0, 0, 0, 0)') a = a.parentElement;
				return [getComputedStyle(p).backgroundColor, a ? getComputedStyle(a).backgroundColor : ''];
			});
		expect(patch).toBe(under);
		// no rule inside the panel, none under it: the panel's border is the one line
		expect(
			await band.locator('.stage').evaluate((s) => getComputedStyle(s).borderBottomWidth)
		).toBe('0px');
		const next = await band.evaluate((b) => {
			const n = b.nextElementSibling;
			return n ? getComputedStyle(n).borderTopColor : 'none';
		});
		expect(next === 'none' || next === 'rgba(0, 0, 0, 0)').toBe(true);
	}
});

test('a stage with nothing to draw: one plain line, or nothing at all (defect 30)', async ({
	page
}) => {
	// Four squares, the obtain row: nothing drawn, nothing tagged, one fact listed
	await page.goto('/read/four-squares/Nat.sum_four_squares#L210.4');
	await page.reload();
	const band = page.locator('.stage-band');
	await expect(band).toHaveClass(/line/);
	await expect(band).not.toHaveAttribute('data-box');
	await expect(band).toContainText('nothing to draw here');
	await expect(band.getByRole('button', { name: /listed/ })).toBeVisible();
	expect((await band.boundingBox())!.height).toBeLessThan(33);
	// the first row there: all three counts zero, no band at all, at either width
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/read/four-squares/Nat.sum_four_squares#L205.2');
		await page.reload();
		await expect(page.locator('[role=treeitem]').first()).toBeVisible();
		await expect(band).toHaveCount(0);
	}
	// on a phone, before a step is chosen: nothing
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/infinitely-many-primes/Nat.exists_infinite_primes');
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	await expect(band).toHaveCount(0);
	// a folded stage with content: one line of 32 px that scrolls with the page
	await page.goto('/read/infinitely-many-primes/Nat.exists_infinite_primes#L40.17');
	await page.reload();
	await expect(band).toHaveClass(/line/);
	expect((await band.boundingBox())!.height).toBeLessThan(33);
	expect(await band.evaluate((b) => getComputedStyle(b).position)).toBe('static');
});
