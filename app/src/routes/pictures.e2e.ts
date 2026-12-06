/**
 * Reference pictures (design/polish.md, "Tests that pin it"): a few components
 * cut out, and whole pages (four proofs' and five that are not proofs), in both themes, so that an unintended change
 * to how anything looks shows. After an intended change:
 * `npm run test:e2e -- pictures --update-snapshots`.
 */
import { expect, test } from '@playwright/test';
import { PAGES, prepare, visit, type AuditPage } from '../../audit/pages.ts';

const MIL = '/read/mil-discrete-inductive-types-solutions';
/** Pages of Lean that is not a proof (design/not-a-proof.md): pictured here, not in the audit's list. */
const NOT_PROOFS: AuditPage[] = [
	{ name: 'reverse', url: `${MIL}/MyListSpace3.reverse`, pick: null },
	{ name: 'bintree', url: `${MIL}/BinTree`, pick: null },
	{ name: 'halve', url: '/read/Kinds/Kinds.halve', pick: null },
	{ name: 'pospoint', url: '/read/Kinds/Kinds.PosPoint', pick: null },
	{ name: 'instance', url: '/read/sensitivity/Sensitivity.Q.instUniqueOfNatNat', pick: null }
];
const page = (name: string) => [...PAGES, ...NOT_PROOFS].find((p) => p.name === name)!;

/** Components: the page, the state, the element. */
const CUTS = [
	{ name: 'board', at: 'cantor', sel: '.board-box' },
	{ name: 'stage-line', at: 'bertrand', sel: '.stage-band' },
	{ name: 'stage-sets', at: 'cantor', sel: '.stage-band' },
	{ name: 'chain', at: 'gauss', sel: '.chains' },
	{ name: 'row', at: 'euclid', sel: '[role=treeitem][aria-selected=true]' },
	{ name: 'header', at: 'euclid', sel: 'header.site' }
];
const WHOLE = ['welcome', 'file', 'euclid', 'gauss', ...NOT_PROOFS.map((p) => p.name)];

for (const theme of ['light', 'dark'] as const) {
	test.describe(theme, () => {
		test.use({ viewport: { width: 1440, height: 900 }, colorScheme: theme });
		for (const c of CUTS)
			test(`${c.name}`, async ({ page: p, baseURL }) => {
				await prepare(p, { theme, typeset: false, width: 1440 });
				await visit(p, baseURL!, page(c.at));
				await expect(p.locator(c.sel).first()).toHaveScreenshot(`${c.name}-${theme}.png`, {
					maxDiffPixelRatio: 0.002
				});
			});
		for (const w of WHOLE)
			test(`page ${w}`, async ({ page: p, baseURL }) => {
				await prepare(p, { theme, typeset: false, width: 1440 });
				await visit(p, baseURL!, page(w));
				// The clicks that bring a page to its state scroll it, by an amount that depends
				// on timing, and a bar that sticks to the window's top is then pictured wherever
				// that left it. A whole page is pictured from its top.
				await p.evaluate(() => window.scrollTo(0, 0));
				await expect.poll(() => p.evaluate(() => window.scrollY)).toBe(0);
				await expect(p).toHaveScreenshot(`page-${w}-${theme}.png`, {
					fullPage: true,
					maxDiffPixelRatio: 0.002
				});
			});
	});
}
