/**
 * The hug's trims (Formula.svelte) are real in Firefox and WebKit and mostly nothing in
 * Chromium, so a look that measures the page with the trims half written (taken off, not
 * yet set again) shows only there: Firefox once drew the picture under the proof of
 * infinitely-many-primes anew on every pass at 390 px, its lines creeping by a pixel,
 * until the looks reached their bound (`rest.e2e.ts`). Here every unit on one line is said
 * to have 3 px of room (`__vleanRoomForTests`), so that Chromium sets trims too, and the
 * pages Firefox failed on must still come to rest: within the bound, and nothing changed
 * in the second after they settled. How often the picture's lines were drawn is printed.
 */
import { expect, test } from '@playwright/test';
import { settled } from './past-edge';

type Counts = { changingPasses: number; boundReached: number };

for (const file of ['Euclid', 'infinitely-many-primes'])
	for (const width of [390, 1440])
		test(`with a trim at every unit, ${file} at ${width} px comes to rest within the bound`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.addInitScript(() => {
				const w = window as unknown as { __vleanRoomForTests: number; redrawn: number };
				w.__vleanRoomForTests = 3;
				// how often the picture's lines are drawn: each batch of changes to them (a path's
				// line moved, paths added or taken away) is one drawing
				w.redrawn = 0;
				new MutationObserver((records) => {
					if (records.some((r) => (r.target as Element).closest?.('.moves svg.lines'))) w.redrawn++;
				}).observe(document, {
					subtree: true,
					childList: true,
					attributes: true,
					attributeFilter: ['d']
				});
			});
			const warnings: string[] = [];
			page.on('console', (m) => {
				if (m.type() === 'warning' && m.text().startsWith('vlean:')) warnings.push(m.text());
			});
			await page.goto(`/side/${file}`);
			await settled(page, 30_000);
			const counts = () =>
				page.evaluate(
					() =>
						(window as unknown as { __vleanLooksForTests: Counts }).__vleanLooksForTests ?? {
							changingPasses: 0,
							boundReached: 0
						}
				);
			const before = await counts();
			await page.waitForTimeout(1000);
			const after = await counts();
			const trimmed = await page.evaluate(
				() =>
					[...document.querySelectorAll<HTMLElement>('.formula .u')].filter(
						(u) => parseFloat(u.style.marginInlineEnd) < 0
					).length
			);
			expect(trimmed, 'units with a trim: the test hook took').toBeGreaterThan(10);
			const redrawn = await page.evaluate(() => (window as unknown as { redrawn: number }).redrawn);
			console.log(`${file} at ${width} px: the picture's lines drawn ${redrawn} times`);
			expect(warnings, warnings.join('\n')).toEqual([]);
			expect(after.boundReached, 'the looks reached their bound').toBe(0);
			expect(
				after.changingPasses - before.changingPasses,
				'passes that changed something in the second after the page settled'
			).toBe(0);
		});
