/**
 * How much the reading says (design/side-by-side.md, "Compress, measured"):
 * the bar's "Detail" sets three levels. At "Steps" a row shows its sentences,
 * and a row with more to say has one control, "Explain", that opens the rest
 * of that row, "Known here" with it. The shelf opens at "Steps", the tutorial
 * at "Steps and reasons"; a level is saved only when the reader chose it (a
 * press; `?detail=` in the address is for that page only), and an old saved value counts only
 * where it differs from what was then the default. The guide's notes about a
 * whole theorem stand above it, across the page.
 */
import { expect, test, type Page } from '@playwright/test';
import { settled } from './past-edge';

const EUCLID = '/side/infinitely-many-primes';
const CHAPTER = '/learn/a-first-theorem';

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
	await expect(page.locator('h1, .kicker').first()).toBeVisible();
}

const detail = (page: Page) => page.getByRole('group', { name: 'Detail' });
const level = (page: Page, word: string) =>
	detail(page).getByRole('button', { name: word, exact: true });
const pressed = (page: Page, word: string) =>
	expect(level(page, word)).toHaveAttribute('aria-pressed', 'true');

/** What only a row's detail shows: reasons, what changed, notes, a guide's note beside a single step. */
const DETAIL = '.read-cell :is(.why, .changed, .note, [data-guide])';

for (const width of [1440, 390]) {
	test(`at “Steps” a row has one control, “Explain”, that opens that row only, “Known here” with it (${width} px)`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await open(page, EUCLID);
		await expect(page.locator('main')).toHaveAttribute('data-level', 'steps');
		const sheet = page.locator('.sheet');
		await expect(sheet.locator(DETAIL)).toHaveCount(0);
		// never two controls on a row, and never two on a sentence
		const counts = await page
			.locator('section.pair')
			.evaluateAll((rows) =>
				rows.map((r) => [
					r.querySelectorAll('[data-more]').length,
					r.querySelector('[data-more]') ? r.querySelectorAll('.known-toggle').length : 0,
					...[...r.querySelectorAll('.reading p')].map(
						(p) => p.querySelectorAll('[data-more], .known-toggle').length
					)
				])
			);
		expect(Math.max(...counts.flat())).toBe(1);
		expect(counts.flat().some((n) => n === 1)).toBe(true);
		expect(counts.every(([explain, known]) => explain <= 1 && known === 0)).toBe(true);

		const f1 = page.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'have f1' })
		});
		const control = f1.locator('[data-more]');
		await expect(control).toHaveText('Explain');
		await expect(control).toHaveAccessibleName('Explain this step');
		await expect(control).toHaveAttribute('aria-expanded', 'false');
		await expect(f1.locator('.known-toggle')).toHaveCount(0);
		await control.click();
		await expect(control).toHaveAttribute('aria-expanded', 'true');
		await expect(f1.locator('.why')).toBeVisible();
		await expect(f1.locator('.known-toggle')).toBeVisible();
		// every piece of detail on the page is this row's
		const all = await sheet.locator(DETAIL).count();
		expect(all).toBeGreaterThan(0);
		const from = await f1.getAttribute('data-from');
		const rows = await sheet
			.locator(DETAIL)
			.evaluateAll((ns) => ns.map((n) => n.closest('section.pair')?.getAttribute('data-from')));
		expect(rows).toEqual(Array(all).fill(from));
		// the control keeps the sentence's last word with it, in one box: it never begins a line
		const [c, word] = await f1
			.locator('.step-head :is(.end, .stop):has([data-more])')
			.evaluate((k) => {
				const b = k.querySelector('[data-more]')!.getBoundingClientRect();
				const r = document.createRange();
				r.selectNodeContents(k);
				return [b, r.getClientRects()[0]].map((x) => ({ top: x.top, left: x.left }));
			});
		expect(c.left).toBeGreaterThan(word.left);
		await control.click();
		await expect(sheet.locator(DETAIL)).toHaveCount(0);
		await expect(f1.locator('.known-toggle')).toHaveCount(0);
	});
}

test('at “Steps” a row with nothing to explain has “Known here” alone; the other levels have no “Explain”', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	// which rows have detail, read at "Everything"
	await level(page, 'Everything').click();
	await expect(page.locator('[data-more]')).toHaveCount(0);
	const withDetail = await page.locator('section.pair[data-from]').evaluateAll((rows, sel) => {
		const out: Record<string, boolean> = {};
		for (const r of rows as HTMLElement[]) out[r.dataset.from!] = !!r.querySelector(sel);
		return out;
	}, DETAIL);
	await level(page, 'Steps and reasons').click();
	await expect(page.locator('[data-more]')).toHaveCount(0);
	await level(page, 'Steps').click();
	const steps = await page.locator('section.pair[data-from]').evaluateAll((rows) => {
		const out: Record<string, [boolean, boolean]> = {};
		for (const r of rows as HTMLElement[])
			out[r.dataset.from!] = [!!r.querySelector('[data-more]'), !!r.querySelector('.known-toggle')];
		return out;
	});
	for (const [from, [explain]] of Object.entries(steps))
		expect(explain, from).toBe(withDetail[from]);
	// a row with nothing to explain and a step: "Known here" alone (Euclid's "Suppose h" stands in a row
	// with "Claim np"; Bertrand has such rows)
	await open(page, '/side/bertrand');
	const alone = await page
		.locator('section.pair')
		.evaluateAll(
			(rows) =>
				rows.filter((r) => !r.querySelector('[data-more]') && r.querySelector('.known-toggle'))
					.length
		);
	expect(alone).toBeGreaterThan(0);
});

test('a page of the shelf opens at “Steps”, a chapter at “Steps and reasons”; a press is kept from page to page and after a reload', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	await pressed(page, 'Steps');
	// a press on another setting saves no level
	await page.getByRole('button', { name: 'Dark', exact: true }).click();
	await page.getByRole('button', { name: 'As typed', exact: true }).click();
	const saved = await page.evaluate(
		() =>
			JSON.parse(localStorage.getItem('vlean.side') ?? '{}') as {
				detail?: string;
				detailLearn?: string;
			}
	);
	expect(saved.detail).toBeUndefined();
	expect(saved.detailLearn).toBeUndefined();
	await open(page, CHAPTER);
	await pressed(page, 'Steps and reasons');
	await expect(page.locator('main')).toHaveAttribute('data-level', 'reasons');

	await open(page, EUCLID);
	await level(page, 'Everything').click();
	await open(page, '/side/cantor');
	await pressed(page, 'Everything');
	await page.reload();
	await expect(page.locator('main')).toBeVisible();
	await pressed(page, 'Everything');
	// the tutorial keeps its own
	await open(page, CHAPTER);
	await pressed(page, 'Steps and reasons');
	await level(page, 'Steps').click();
	await open(page, EUCLID);
	await pressed(page, 'Everything');
	await open(page, CHAPTER);
	await pressed(page, 'Steps');
});

const OLD: [string, Record<string, unknown>, string, string][] = [
	// [what, saved, the shelf opens at, a chapter opens at]
	[
		'old defaults say nothing',
		{ explain: true, explainLearn: false },
		'Steps',
		'Steps and reasons'
	],
	[
		'round 1 defaults say nothing',
		{ level: 'all', levelLearn: 'reasons' },
		'Steps',
		'Steps and reasons'
	],
	[
		'old choices are kept',
		{ explain: false, explainLearn: true },
		'Steps and reasons',
		'Everything'
	],
	[
		'round 1 choices are kept',
		{ level: 'reasons', levelLearn: 'all' },
		'Steps and reasons',
		'Everything'
	],
	['round 1 choices of Steps are kept', { level: 'steps', levelLearn: 'steps' }, 'Steps', 'Steps']
];
for (const [what, saved, shelf, chapter] of OLD)
	test(`an old saved value counts only where it was a choice: ${what}`, async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await open(page, EUCLID);
		await page.evaluate((s) => localStorage.setItem('vlean.side', JSON.stringify(s)), saved);
		await open(page, EUCLID);
		await pressed(page, shelf);
		await open(page, CHAPTER);
		await pressed(page, chapter);
	});

test('`?detail=` in the address sets the level for that page only, and is not saved; another value is ignored', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, `${EUCLID}?detail=everything`);
	await expect(page.locator('main')).toHaveAttribute('data-level', 'all');
	await pressed(page, 'Everything');
	await expect(page.locator('.read-cell .note').first()).toBeVisible();
	// another page of the shelf, without it, in the same window: at the default
	await open(page, '/side/cantor');
	await pressed(page, 'Steps');
	expect(
		await page.evaluate(
			() => (JSON.parse(localStorage.getItem('vlean.side') ?? '{}') as { detail?: string }).detail
		)
	).toBeUndefined();
	await open(page, `${EUCLID}?detail=reasons`);
	await expect(page.locator('main')).toHaveAttribute('data-level', 'reasons');
	await pressed(page, 'Steps and reasons');
	await open(page, `${EUCLID}?detail=nonsense`);
	await pressed(page, 'Steps');
	await open(page, `${CHAPTER}?detail=steps`);
	await expect(page.locator('main')).toHaveAttribute('data-level', 'steps');
	await pressed(page, 'Steps');
	await open(page, CHAPTER);
	await pressed(page, 'Steps and reasons');
	// a press saves: on a page opened with the address's level too
	await open(page, `${EUCLID}?detail=everything`);
	await expect(page.locator('main')).toHaveAttribute('data-level', 'all');
	await level(page, 'Steps and reasons').click();
	await open(page, '/side/cantor');
	await pressed(page, 'Steps and reasons');
	// and the address still sets the level over a saved choice, for that page
	await open(page, `${EUCLID}?detail=everything`);
	await expect(page.locator('main')).toHaveAttribute('data-level', 'all');
	await open(page, EUCLID);
	await pressed(page, 'Steps and reasons');
});

test('the guide’s notes about a whole theorem stand above it, across the page, at every level but “Lean only”', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	const intro = page.locator('[data-intro]');
	await expect(intro).toHaveCount(1);
	await expect(intro.locator('[data-guide]')).toHaveCount(2);
	await expect(intro).toContainText('What the statement says');
	await expect(intro).toContainText('The idea of the proof');
	// above the theorem's doc comment (line 33), outside the two columns, the two notes side by side
	const [band, doc, a, b] = await Promise.all([
		intro.boundingBox(),
		page.locator('section.pair[data-from="33"]').boundingBox(),
		intro.locator('[data-guide]').nth(0).boundingBox(),
		intro.locator('[data-guide]').nth(1).boundingBox()
	]);
	expect(band!.y + band!.height).toBeLessThanOrEqual(doc!.y + 1);
	expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
	expect(a!.width).toBeLessThanOrEqual(34 * 16 + 1);
	// on the page's two columns: the first note from the Lean's left edge, the second from the reading's
	const [lean, read] = await Promise.all([
		page.locator('section.pair[data-from="33"] .lean-cell').boundingBox(),
		page.locator('section.pair[data-from="33"] .read-cell').boundingBox()
	]);
	expect(Math.abs(a!.x - lean!.x)).toBeLessThan(1);
	expect(Math.abs(b!.x - read!.x)).toBeLessThan(1);
	await expect(page.locator('.read-cell [data-guide]')).toHaveCount(0);
	for (const l of ['Steps and reasons', 'Everything']) {
		await level(page, l).click();
		await expect(intro.locator('[data-guide]')).toHaveCount(2);
	}
	// at "Everything" the notes beside single steps are in the reading
	await expect(page.locator('.read-cell [data-guide]')).toHaveCount(3);
	// one under the other in "Reading only"
	await page.getByRole('button', { name: 'Reading only', exact: true }).click();
	const [c, d] = await Promise.all([
		intro.locator('[data-guide]').nth(0).boundingBox(),
		intro.locator('[data-guide]').nth(1).boundingBox()
	]);
	expect(d!.y).toBeGreaterThan(c!.y + c!.height - 1);
	await page.getByRole('button', { name: 'Lean only', exact: true }).click();
	await expect(intro).toHaveCount(0);
});

test('one note about a theorem stands on the reading’s column; three fill the two columns row by row', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/sqrt-two-irrational');
	const one = page.locator('[data-intro]').filter({ has: page.locator('[data-guide]') });
	const first = one.first();
	await expect(first.locator('[data-guide]')).toHaveCount(1);
	const [note, read] = await Promise.all([
		first.locator('[data-guide]').boundingBox(),
		page.locator('section.pair[data-from] .read-cell').first().boundingBox()
	]);
	expect(Math.abs(note!.x - read!.x)).toBeLessThan(1);
	await open(page, '/side/imo-1988-q6');
	const three = page.locator('[data-intro]').first().locator('[data-guide]');
	await expect(three).toHaveCount(3);
	const [x, y, z] = await Promise.all([0, 1, 2].map((i) => three.nth(i).boundingBox()));
	expect(Math.abs(x!.y - y!.y)).toBeLessThan(2);
	expect(Math.abs(z!.x - x!.x)).toBeLessThan(1);
	expect(z!.y).toBeGreaterThan(Math.max(x!.y + x!.height, y!.y + y!.height) - 1);
});

test('at “Steps” the reading of Euclid’s proof, lines 35 to 44, is no taller than twice its Lean', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EUCLID);
	await pressed(page, 'Steps');
	await page.waitForTimeout(300);
	const [lean, reading] = await page.locator('section.pair[data-from]').evaluateAll((rows) => {
		const inner = (el: Element | null) =>
			el ? [...el.children].reduce((h, c) => h + c.getBoundingClientRect().height, 0) : 0;
		let l = 0,
			r = 0;
		for (const row of rows as HTMLElement[]) {
			const from = Number(row.dataset.from);
			if (from < 35 || from > 44) continue;
			l += inner(row.querySelector('.lean-cell'));
			r += inner(row.querySelector('.read-cell'));
		}
		return [l, r];
	});
	expect(lean).toBeGreaterThan(100);
	expect(reading).toBeLessThanOrEqual(2 * lean);
});

/** The shelf's pages, all fifteen. */
const SHELF = [
	'infinitely-many-primes',
	'cantor',
	'sqrt-two-irrational',
	'wilson',
	'two-squares',
	'four-squares',
	'bertrand',
	'schroeder-bernstein',
	'konigsberg',
	'birthday',
	'imo-1988-q6',
	'fermat-little',
	'sensitivity',
	'vitali',
	'learn-induction'
];

for (const width of [1440, 390])
	test(`at “Steps” no “Explain” and no “Known here” begins a line, on the shelf’s ${SHELF.length} pages (${width} px)`, async ({
		page
	}) => {
		test.setTimeout(240_000);
		await page.setViewportSize({ width, height: 900 });
		// every page looked at, then all that were found said at once
		const found: string[] = [];
		const held: string[] = [];
		for (const f of SHELF) {
			await open(page, `/side/${f}`);
			await expect(page.locator('main')).toHaveAttribute('data-level', 'steps');
			await settled(page);
			// a control begins a line when nothing of its sentence stands before it on its line
			// (a row with no sentence, whose control has a line of its own by design, aside).
			// After a formula, the control is in its tail, beside its stop: never alone either.
			// And what holds it there is a box that does not wrap, holding words before it: an
			// engine may end a line before an inline box whatever character precedes it, so a
			// control held only by this engine's choice is counted too ("held by no box")
			const [alone, loose] = await page.locator('.read-cell').evaluateAll((cells) => {
				const out: string[] = [];
				const unheld: string[] = [];
				for (const c of cells.flatMap((x) => [
					...x.querySelectorAll<HTMLElement>('[data-more], .known-toggle')
				])) {
					const p = c.closest('p')!;
					if ((p.textContent ?? '').trim() === (c.textContent ?? '').trim()) continue;
					const b = c.getBoundingClientRect();
					const r = document.createRange();
					r.setStart(p, 0);
					r.setEndBefore(c.previousElementSibling ?? c);
					const before = [...r.getClientRects()].some(
						(x) =>
							x.width > 0 &&
							x.right <= b.left + 2 &&
							Math.min(x.bottom, b.bottom) - Math.max(x.top, b.top) >= b.height / 2
					);
					if (!before) out.push((p.textContent ?? '').trim().slice(0, 80));
					let held = false;
					for (let a = c.parentElement; a && a !== p && !held; a = a.parentElement) {
						if (getComputedStyle(a).textWrapMode !== 'nowrap') continue;
						const r = document.createRange();
						r.setStart(a, 0);
						r.setEndBefore(c);
						held = r.toString().trim() !== '';
					}
					if (!held) unheld.push((p.textContent ?? '').trim().slice(0, 80));
				}
				return [out, unheld];
			});
			found.push(...alone.map((a) => `${f}: ${a}`));
			held.push(...loose.map((a) => `${f}: ${a}`));
		}
		expect(found, 'a control begins a line').toEqual([]);
		expect(held, 'a control held to its sentence by no box that does not wrap').toEqual([]);
	});

test('a row’s notes stand in three groups, the library’s words, Lean words and Symbols, each under its label once', async ({
	page
}) => {
	await open(page, '/side/wilson?detail=everything');
	const row = page.locator('section.pair[data-from="52"] .read-cell');
	const groups = row.locator('.notes > .group');
	await expect(groups).toHaveCount(3);
	await expect(groups.locator('> .label')).toHaveText(['Mathlib says', 'Lean words', 'Symbols']);
	for (const g of await groups.all()) {
		await expect(g.locator('.label')).toHaveCount(1);
		expect(await g.locator('.note').count()).toBeGreaterThan(0);
	}
	await expect(
		row.locator('.group[data-notes="symbols"] .note', { hasText: 'factorial' })
	).toHaveCount(1);
	await expect(row.locator('.group[data-notes="words"] .note', { hasText: 'theorem' })).toHaveCount(
		1
	);
	// across the page: no note outside a group, no empty group, and a row with no symbol note has no "Symbols"
	const page_ = await page.evaluate(() => {
		const cells = [...document.querySelectorAll('.read-cell')];
		return {
			loose: cells
				.flatMap((c) => [...c.querySelectorAll('.note')])
				.filter((n) => !n.closest('.notes > .group > ul')).length,
			empty: cells
				.flatMap((c) => [...c.querySelectorAll('.group:not([data-notes="guide"])')])
				.filter((g) => !g.querySelector('.note')).length,
			// each label names its own group: "Symbols" stands only over symbol notes
			labels: cells.flatMap((c) =>
				[...c.querySelectorAll<HTMLElement>('.group')].map(
					(g) =>
						`${g.dataset.notes}:${g
							.querySelector('.label')
							?.textContent?.trim()
							.replace(/^.* says$/u, '… says')}`
				)
			),
			noSymbols: cells.filter(
				(c) => c.querySelector('.group') && !c.querySelector('[data-notes="symbols"]')
			).length
		};
	});
	expect(page_.loose).toBe(0);
	expect(page_.empty).toBe(0);
	expect(new Set(page_.labels)).toEqual(
		new Set(['library:… says', 'words:Lean words', 'symbols:Symbols', 'guide:Guide’s note'])
	);
	expect(page_.noSymbols, 'a row with notes but no symbol note').toBeGreaterThan(0);
});

test('the library’s descriptions are headed by the library they come from, once, not marked one by one', async ({
	page
}) => {
	await open(page, '/side/vitali?detail=everything');
	const row = page.locator('section.pair[data-from="240"] .read-cell');
	const libs = row.locator('.group[data-notes="library"]');
	await expect(libs.first().locator('> .label')).toHaveText('Mathlib says');
	expect(await libs.first().locator('.note').count()).toBeGreaterThan(5);
	// one group for each library, and no description says where it is from again
	const labels = await libs.locator('> .label').allTextContents();
	expect(new Set(labels).size).toBe(labels.length);
	await expect(page.locator('.read-cell .note', { hasText: '(from ' })).toHaveCount(0);
});

for (const width of [1440, 390])
	test(`the guide’s note beside a step and “Why” stand in the label column, stacked under 24rem (${width} px)`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await open(page, `${EUCLID}?detail=everything`);
		const row = page.locator('section.pair[data-from="37"] .read-cell');
		const guide = row.locator('.notes > .group[data-notes="guide"]');
		await expect(guide).toHaveCount(1);
		await expect(guide.locator('.label')).toHaveText('Guide’s note');
		// "Guide's note" is said once, by the label
		await expect(row.getByText('Guide’s note')).toHaveCount(1);
		const groups = row.locator(':is(.why, .notes > .group)');
		expect(await groups.count()).toBeGreaterThan(2);
		const stacked = await groups.evaluateAll((gs) =>
			gs.map((g) => {
				const l = g.querySelector('.label')!.getBoundingClientRect();
				const t = g.querySelector('.label ~ *')!.getBoundingClientRect();
				return { beside: t.left >= l.right - 1, below: t.top >= l.bottom - 1, left: t.left };
			})
		);
		// one rule for every group: beside its label on a wide reading, under it on a narrow one
		for (const g of stacked)
			if (width === 1440) expect(g.beside).toBe(true);
			else expect(g.below).toBe(true);
		// and their lines begin at one edge
		expect(new Set(stacked.map((g) => Math.round(g.left))).size).toBe(1);
	});
