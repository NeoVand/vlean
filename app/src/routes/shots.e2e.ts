/**
 * Pictures of the pages in whatever engine runs the tests, for a person to look at.
 * Not a test of anything: it runs only when VLEAN_SHOTS is set (the workflow sets it), and
 * the pictures are saved with the run's other results. Where a page is wider than a phone,
 * the things that stick out are listed beside its picture.
 */
import { writeFileSync } from 'node:fs';
import { test } from '@playwright/test';

const PAGES: [name: string, url: string, row: number | null][] = [
	['welcome', '/old', null],
	['file', '/read/bertrand', null],
	['euclid', '/read/infinitely-many-primes/Nat.exists_infinite_primes', 3],
	['machine', '/read/AIGenerated/induction_sumkexp3eqsumksq', 6],
	['prime-lemma', '/read/four-squares/Nat.Prime.sum_four_squares', 8],
	['lists', '/read/mil-discrete-inductive-types-solutions/MyListSpace3.reverse_append', 2],
	['two-squares', '/read/two-squares/Nat.Prime.sq_add_sq', null],
	['bertrand-main', '/read/bertrand/Nat.exists_prime_lt_and_le_two_mul', null],
	['vitali', '/read/vitali/Vitali.exists_disjoint_covering_ae', null]
];

const FACES: [name: string, width: number, height: number, theme: string, typeset: boolean][] = [
	['1440-light', 1440, 900, 'light', false],
	['1440-dark-typeset', 1440, 900, 'dark', true],
	['390-light', 390, 844, 'light', false]
];

test.skip(!process.env.VLEAN_SHOTS, 'pictures are taken only when VLEAN_SHOTS is set');

for (const [face, width, height, theme, typeset] of FACES) {
	test(`pictures: ${face}`, async ({ browser }, testInfo) => {
		test.setTimeout(240_000);
		const context = await browser.newContext({ viewport: { width, height } });
		await context.addInitScript(
			([t, ts]) => {
				localStorage.setItem('vlean.theme', t);
				localStorage.setItem(
					'vlean.lens',
					JSON.stringify({ stage: true, typeset: ts, threads: true, stageFolded: false })
				);
			},
			[theme, typeset] as const
		);
		const page = await context.newPage();
		const wide: Record<string, unknown> = {};
		for (const [name, url, row] of PAGES) {
			await page.goto(url);
			await page.waitForLoadState('networkidle');
			await page.evaluate(() => document.fonts.ready);
			await page.screenshot({ path: testInfo.outputPath(`${name}-top.png`) });
			const unfold = page.getByRole('button', { name: 'Unfold all' });
			if ((await unfold.count()) && (await unfold.first().isEnabled())) {
				await unfold.first().click();
				await page.waitForTimeout(400);
			}
			if (row !== null) {
				const rows = page.locator('[role=treeitem]');
				const n = await rows.count();
				if (n) {
					await rows
						.nth(Math.min(row, n - 1))
						.click({ position: { x: 150, y: 8 }, timeout: 3000 })
						.catch(() => {});
					await page.waitForTimeout(400);
				}
				await page.screenshot({ path: testInfo.outputPath(`${name}-rows.png`) });
			}
			const out = await page.evaluate(() => {
				const cw = document.documentElement.clientWidth;
				const sw = document.documentElement.scrollWidth;
				if (sw <= cw) return null;
				const list: { el: string; right: number; width: number; text: string }[] = [];
				for (const el of document.querySelectorAll('body *')) {
					const r = el.getBoundingClientRect();
					if (r.width > 0 && r.right > cw + 1) {
						list.push({
							el: `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')}`,
							right: Math.round(r.right),
							width: Math.round(r.width),
							text: (el.textContent ?? '').trim().slice(0, 60)
						});
					}
				}
				list.sort((a, b) => b.right - a.right);
				return { scrollWidth: sw, clientWidth: cw, sticksOut: list.slice(0, 25) };
			});
			if (out) wide[name] = out;
		}
		writeFileSync(testInfo.outputPath('wider-than-the-screen.json'), JSON.stringify(wide, null, 1));
		await context.close();
	});
}
