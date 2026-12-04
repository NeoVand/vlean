/**
 * Reference pictures (design/polish.md, "Tests that pin it"): a few components
 * cut out, and four whole pages, in both themes, so that an unintended change
 * to how anything looks shows. After an intended change:
 * `npm run test:e2e -- pictures --update-snapshots`.
 */
import { expect, test } from '@playwright/test';
import { PAGES, prepare, visit } from '../../audit/pages.ts';

const page = (name: string) => PAGES.find((p) => p.name === name)!;

/** Components: the page, the state, the element. */
const CUTS = [
	{ name: 'board', at: 'cantor', sel: '.board-box' },
	{ name: 'stage-line', at: 'bertrand', sel: '.stage-band' },
	{ name: 'stage-sets', at: 'cantor', sel: '.stage-band' },
	{ name: 'chain', at: 'gauss', sel: '.chains' },
	{ name: 'row', at: 'euclid', sel: '[role=treeitem][aria-selected=true]' },
	{ name: 'header', at: 'euclid', sel: 'header.site' }
];
const WHOLE = ['welcome', 'file', 'euclid', 'gauss'];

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
				await expect(p).toHaveScreenshot(`page-${w}-${theme}.png`, {
					fullPage: true,
					maxDiffPixelRatio: 0.002
				});
			});
	});
}
