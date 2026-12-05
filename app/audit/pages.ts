/**
 * The pages and states the audit measures, and how to bring a page to its
 * state: the same for the audit script and the pinning test.
 */
import type { Page } from '@playwright/test';

export interface AuditPage {
	name: string;
	url: string;
	/** The row to select (index among the visible rows), after everything is unfolded. */
	pick: number | null;
	/** Or the row whose line holds this text: the board at a step with long facts (defect 92). */
	pickText?: string;
}

export const PAGES: AuditPage[] = [
	{ name: 'welcome', url: '/old', pick: null },
	{ name: 'file', url: '/read/bertrand', pick: null },
	{ name: 'euclid', url: '/read/infinitely-many-primes/Nat.exists_infinite_primes', pick: 3 },
	{ name: 'gauss', url: '/read/gauss-sum/Finset.sum_range_id_mul_two', pick: 2 },
	{ name: 'cantor', url: '/read/cantor/Function.cantor_surjective', pick: 1 },
	{ name: 'ai', url: '/read/AIGenerated/induction_sumkexp3eqsumksq#L35.10', pick: null },
	{
		name: 'sb',
		url: '/read/schroeder-bernstein/Function.Embedding.schroeder_bernstein_of_rel',
		pick: 6
	},
	{ name: 'bertrand', url: '/read/bertrand/Bertrand.real_main_inequality', pick: 5 },
	{ name: 'foursq', url: '/read/four-squares/Nat.sum_four_squares', pick: 5 },
	{ name: 'fermat', url: '/read/fermat-little/ZMod.pow_card_sub_one_eq_one', pick: 2 },
	// a label beside a name that wraps, and a rule used backwards (defects 77, 79; phase N)
	{ name: 'twosq', url: '/read/two-squares/Nat.Prime.sq_add_sq', pick: 1 },
	{ name: 'wilson', url: '/read/wilson/ZMod.wilsons_lemma', pick: 1 },
	// the board at steps that add several things, with long facts (defects 91 to 93)
	{
		name: 'vitali',
		url: '/read/vitali/Vitali.exists_disjoint_covering_ae',
		pick: null,
		pickText: 'Obtain R'
	},
	{
		name: 'sens',
		url: '/read/sensitivity/Sensitivity.huang_degree_theorem',
		pick: null,
		pickText: 'Obtain y'
	},
	{
		name: 'mil',
		url: '/read/mil-discrete-inductive-types-solutions/MyListSpace3.reverse_append',
		pick: 2
	}
];

export interface Face {
	theme: 'light' | 'dark';
	typeset: boolean;
	width: number;
}

/** Settings before the first paint: theme, lenses, the stage unfolded. */
export async function prepare(page: Page, face: Face) {
	await page.addInitScript(
		([theme, typeset]) => {
			localStorage.setItem('vlean.theme', theme);
			localStorage.setItem(
				'vlean.lens',
				JSON.stringify({ stage: true, typeset, threads: true, stageFolded: false })
			);
		},
		[face.theme, face.typeset] as const
	);
}

/** Open a page and bring it to its state: all unfolded, a row selected, the first chains open. */
export async function visit(page: Page, base: string, p: AuditPage): Promise<boolean> {
	const res = await page.goto(base + p.url, { waitUntil: 'networkidle' });
	if (!res || !res.ok()) return false;
	await page.waitForTimeout(400);
	const unfold = page.getByRole('button', { name: 'Unfold the stage' });
	if (await unfold.count()) await unfold.first().click();
	const all = page.getByRole('button', { name: 'Unfold all', exact: true });
	if ((await all.count()) && (await all.first().isEnabled())) {
		await all.first().click();
		await page.waitForTimeout(300);
	}
	if (p.pickText) {
		const line = page.locator('.spine .line', { hasText: p.pickText }).first();
		if (await line.count()) {
			await line.scrollIntoViewIfNeeded();
			await line.click({ position: { x: 4, y: 8 }, timeout: 2000 }).catch(() => {});
		}
		await page.waitForTimeout(250);
		if (await unfold.count()) await unfold.first().click();
	} else if (p.pick !== null) {
		const rows = page.locator('[role=treeitem]');
		const n = await rows.count();
		if (n) {
			const row = rows.nth(Math.min(p.pick, n - 1));
			const box = await row.boundingBox();
			if (box)
				await row
					.click({ position: { x: Math.min(300, box.width / 2), y: 8 }, timeout: 2000 })
					.catch(() => {});
		}
		await page.waitForTimeout(250);
		// on a phone the band starts folded, and a stage may first appear with the step
		if (await unfold.count()) await unfold.first().click();
	}
	const toggles = page.locator('.chain-toggle');
	const nt = await toggles.count();
	for (let i = 0; i < Math.min(nt, 4); i++)
		await toggles
			.nth(i)
			.click({ timeout: 1200 })
			.catch(() => {});
	await page.mouse.move(0, 0);
	await page.waitForTimeout(500);
	await page.evaluate(() => document.fonts.ready.then(() => true));
	// and until the page's formulas have settled (settle.ts)
	await page.locator('html[data-settled]').waitFor({ state: 'attached', timeout: 15_000 });
	return true;
}
