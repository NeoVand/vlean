/**
 * A page comes to rest: once its formulas have settled (`data-settled`, settle.ts), with
 * the window left as it is, no look changes anything for a second; and on the way there
 * the looks never reach the bound on passes that changed something (where the page is
 * settled as it stands, and a warning names what was still changing).
 *
 * The count is the page's own (`__vleanLooksForTests`, settle.ts): each pass of the
 * formulas' looks that changed something. A look that changes something on every pass
 * would keep the page at work for as long as it is open; it is found here in whatever
 * engine does it, and the warning it brings is the failure's message.
 *
 * Every page is looked at, as it opens and with everything shown, and then all that were
 * found are said at once.
 */
import { expect, test } from '@playwright/test';
import { settled } from './past-edge';

const PAGES = [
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
	'learn-induction',
	'AIGenerated'
];

type Counts = { changingPasses: number; boundReached: number };
const counts = () =>
	(window as unknown as { __vleanLooksForTests?: Counts }).__vleanLooksForTests ?? {
		changingPasses: 0,
		boundReached: 0
	};

for (const width of [1440, 390, 280]) {
	test(`at ${width} px every page comes to rest once settled, and its looks stay within their bound`, async ({
		page
	}) => {
		test.setTimeout(300_000);
		await page.setViewportSize({ width, height: 900 });
		let warnings: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'warning' && m.text().startsWith('vlean:')) warnings.push(m.text());
		});
		const found: string[] = [];
		for (const f of PAGES)
			for (const level of ['', '?detail=everything']) {
				const url = `/side/${f}${level}`;
				warnings = [];
				await page.goto(url);
				await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 });
				const quiet = await settled(page).then(
					() => true,
					() => false
				);
				const before = await page.evaluate(counts);
				await page.waitForTimeout(1000);
				const after = await page.evaluate(counts);
				const passes = after.changingPasses - before.changingPasses;
				const said = warnings.length ? `\n    ${warnings.join('\n    ')}` : '';
				if (!quiet) found.push(`${url}: never settled${said}`);
				else if (after.boundReached) found.push(`${url}: the looks reached their bound${said}`);
				else if (passes)
					found.push(`${url}: ${passes} passes changed something in the second after it settled`);
			}
		expect(found, found.join('\n')).toEqual([]);
	});
}
