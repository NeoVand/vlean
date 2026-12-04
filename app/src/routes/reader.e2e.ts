import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

/** The gallery's books: the entries of its index whose file is there. */
const GALLERY = resolve(import.meta.dirname, '../../static/data/gallery');
const SHELF = (
	JSON.parse(readFileSync(resolve(GALLERY, 'index.json'), 'utf8')) as { slug: string }[]
).filter((e) => existsSync(resolve(GALLERY, `${e.slug}.json`))).length;

/** One proof per development file: it loads, shows rows, and a folded block unfolds. */
const PROOFS = [
	['Euclid', 'Nat.vlean_exists_infinite_primes'],
	['TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel'],
	['AIGenerated', 'induction_sumkexp3eqsumksq'],
	['bertrand', 'Bertrand.real_main_inequality'],
	['vitali', 'Vitali.exists_disjoint_covering_ae']
] as const;

test('the shelf holds every book of the gallery index, smallest first, and Read opens one', async ({
	page
}) => {
	const requests: string[] = [];
	page.on('request', (r) => requests.push(new URL(r.url()).pathname));
	await page.goto('/');
	await expect(page.locator('h1')).toHaveText('vlean');
	const books = page.locator('.book');
	await expect(books).toHaveCount(SHELF);
	const steps = await page
		.locator('.book .count')
		.evaluateAll((els) => els.map((e) => Number((e.textContent ?? '').replace(/\D/g, ''))));
	expect(steps).toEqual([...steps].sort((a, b) => a - b));
	// the welcome page does not download the proofs
	expect(requests.filter((p) => p.startsWith('/data/'))).toEqual([]);

	await books.nth(3).focus();
	const card = page.locator('.book-card');
	await expect(card).toBeVisible();
	await card.getByRole('link', { name: 'Read' }).click();
	await expect(page).toHaveURL(/\/read\/[a-z0-9-]+$/);
	await expect(page.locator('main h1')).toBeVisible();
});

for (const [file, decl] of PROOFS) {
	test(`${file}: ${decl} reads`, async ({ page, request }) => {
		const data = await request.get(
			file === 'Euclid' || file === 'TacticHeavy' || file === 'AIGenerated'
				? `/data/${file}.json`
				: `/data/gallery/${file}.json`
		);
		test.skip(!data.ok(), `${file}.json is not in static/data`);

		const errors: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text());
		});
		page.on('pageerror', (e) => errors.push(String(e)));

		await page.goto(`/read/${file}/${encodeURIComponent(decl)}`);
		const rows = page.locator('[role=treeitem]');
		await expect(rows.first()).toBeVisible();

		// fold all, unless the default folding already left everything folded
		const foldAll = page.getByRole('button', { name: 'Fold all', exact: true });
		if (await foldAll.isEnabled()) await foldAll.click();
		await expect(foldAll).toBeDisabled();
		const folded = await rows.count();
		await page.locator('.fold[aria-label=Unfold]').first().click();
		await expect.poll(() => rows.count()).toBeGreaterThan(folded);

		// keys: the selection moves, and the board follows it
		await page.locator('body').click({ position: { x: 5, y: 5 } });
		await page.keyboard.press('j');
		await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(1);
		await expect(page.getByRole('complementary', { name: 'Board' })).toContainText('After');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('complementary', { name: 'Board' })).toContainText(
			'At the start of the proof'
		);
		await page.keyboard.press('?');
		await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();

		expect(errors).toEqual([]);
	});
}

test('a proof of one row has no fold controls, only its count', async ({ page }) => {
	await page.goto('/read/sqrt-two-irrational/irrational_sqrt_two');
	const controls = page.getByRole('toolbar', { name: 'Folding' });
	await expect(controls).toHaveText('1 row shown');
	await expect(controls.getByRole('button')).toHaveCount(0);
});

test('the board becomes a sheet on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/Euclid/Nat.vlean_exists_infinite_primes');
	await page.locator('.row.contradiction .line').click({ position: { x: 3, y: 8 } });
	await page.locator('.sheet .handle').click();
	await expect(page.locator('.sheet')).toContainText('Closed');
});

const SB = '/read/TacticHeavy/Function.Embedding.vlean_schroeder_bernstein_of_rel';

test('threads: the thread of hns lights when its row line is hovered', async ({ page }) => {
	await page.goto(SB);
	await page.getByRole('button', { name: 'Threads' }).click();
	await page.getByRole('button', { name: 'Unfold all', exact: true }).click();
	const handle = page.locator('[data-row] [data-fact]', { hasText: /^hns : / }).first();
	await handle.scrollIntoViewIfNeeded();
	await handle.hover();
	await expect(page.locator('.gutter .strand.lit')).toHaveCount(1);
	await expect(page.locator('.gutter .strand.faded').first()).toBeAttached();
	await page.mouse.move(2, 2);
	await expect(page.locator('.gutter .strand.lit')).toHaveCount(0);
});

test('find: / then hns then Enter selects line 41', async ({ page }) => {
	await page.goto(SB);
	// The proof is read in the browser after the page loads; the keys are listened for only once
	// it is drawn. Pressing `/` before that was the race: the key went nowhere.
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	await page.locator('body').click({ position: { x: 5, y: 5 } });
	await page.keyboard.press('/');
	const query = page.getByRole('dialog').locator('input');
	await expect(query).toBeFocused();
	await page.keyboard.type('hns');
	await expect(page.getByRole('option').first()).toContainText('FACT');
	await page.keyboard.press('Enter');
	const sel = page.locator('[role=treeitem][aria-selected=true]');
	await expect(sel).toHaveCount(1);
	await expect(sel).toContainText('hns');
	await expect(page).toHaveURL(/#L41\.\d+$/);
	await expect(page.getByRole('group', { name: 'Selected fact' })).toContainText('made at line');
});

test('a URL with #L… opens on that row', async ({ page }) => {
	await page.goto(`${SB}#L41.2`);
	const sel = page.locator('[role=treeitem][aria-selected=true]');
	await expect(sel).toHaveCount(1);
	await expect(sel).toContainText('hns');
	await expect(sel).toBeInViewport();
});

test('Typeset: the Bertrand inequality has a fraction and a radical, and copies as Lean', async ({
	page
}) => {
	const lean = 'x * (2 * x) ^ √(2 * x) * 4 ^ (2 * x / 3) ≤ 4 ^ x';
	await page.goto('/read/bertrand/Bertrand.real_main_inequality');
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	await page.getByRole('button', { name: 'Typeset', exact: true }).click();
	const board = page.getByRole('complementary', { name: 'Board' });
	// a wrap of one-line chunks, broken at its relation first (the sign starts the second chunk)
	const math = board.locator(`[data-lean-root][data-lean="${lean}"]`);
	await expect(math).toBeVisible();
	await expect(math.locator(':scope > math').last().locator('mo').first()).toHaveText('≤');
	await expect(math.locator('mfrac')).toHaveCount(1);
	await expect(math.locator('msqrt')).toHaveCount(1);

	const copied = await math.evaluate((m) => {
		const range = document.createRange();
		range.selectNodeContents(m.closest('section') ?? m);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);
		const dt = new DataTransfer();
		document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true }));
		return dt.getData('text/plain');
	});
	expect(copied).toContain(lean);
	expect(copied).not.toContain('·');
});

test("pointing at '' in Schröder–Bernstein opens the Set.image card", async ({ page }) => {
	await page.goto('/read/schroeder-bernstein/Function.Embedding.schroeder_bernstein_of_rel');
	await page.getByRole('button', { name: 'Unfold all', exact: true }).click();
	const formula = page.locator('.pieces').filter({ hasText: "''" }).first();
	await formula.scrollIntoViewIfNeeded();
	const at = await formula.evaluate((root) => {
		const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
			const i = n.data.indexOf("''");
			if (i < 0) continue;
			const r = document.createRange();
			r.setStart(n, i);
			r.setEnd(n, i + 2);
			const b = r.getBoundingClientRect();
			return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
		}
		return null;
	});
	expect(at).not.toBeNull();
	await page.mouse.move(at!.x, at!.y);
	const card = page.getByRole('tooltip');
	await expect(card).toContainText('Set.image');
	await expect(card).toContainText('definition');
});

test("the author's plan heads the rows, as written, its names as chips (polish.md, part 2)", async ({
	page
}) => {
	await page.goto('/read/four-squares/Nat.sum_four_squares');
	const plan = page.locator('.plan');
	await expect(plan).toContainText("the author's plan");
	await expect(plan).toContainText('The proof is by induction on prime factorization.');
	await expect(plan.locator('code.name')).toHaveText('Nat.euler_four_squares');
	// above the first row
	const first = page.locator('[role=treeitem]').first();
	expect((await plan.boundingBox())!.y).toBeLessThan((await first.boundingBox())!.y);
	// a long plan folds after four lines
	await page.goto('/read/vitali/Vitali.exists_disjoint_covering_ae');
	await expect(page.locator('.plan .whole')).toBeVisible();
});
