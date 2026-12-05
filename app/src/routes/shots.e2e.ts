/**
 * Pictures of the reader in whatever engine runs the tests, for a person to look at.
 * Not a test of anything: it runs only when VLEAN_SHOTS is set (the workflow sets it), and
 * the pictures are saved with the run's other results. Firefox and Safari's engine run only
 * there, so these pictures are the one way to see the pages as those engines draw them.
 *
 * Each entry is a page and, where the page is long, the line of Lean to bring to the top.
 * The rows named are ones a measuring test has found fault with in some engine: a control
 * that begins a line, a gap after a square root, a long statement at "Everything".
 */
import { writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { settled } from './past-edge';

const PAGES: [name: string, url: string, line: number | null][] = [
	['welcome', '/', null],
	['euclid', '/side/infinitely-many-primes', 35],
	['euclid-everything', '/side/infinitely-many-primes?detail=everything', 35],
	['sqrt-two-61', '/side/sqrt-two-irrational', 61],
	['sqrt-two-124', '/side/sqrt-two-irrational', 124],
	['bertrand-57', '/side/bertrand', 57],
	['bertrand-57-everything', '/side/bertrand?detail=everything', 57],
	['bertrand-64-everything', '/side/bertrand?detail=everything', 64],
	['bertrand-104-everything', '/side/bertrand?detail=everything', 104],
	['wilson-52-everything', '/side/wilson?detail=everything', 52],
	['sensitivity-top', '/side/sensitivity', null],
	// the view "Lean and picture": the lines are laid over the sheet from measured places
	['euclid-picture', '/side/infinitely-many-primes?view=picture', 35],
	['sqrt-two-picture', '/side/sqrt-two-irrational?view=picture', 100],
	['bertrand-picture', '/side/bertrand?view=picture', 57],
	['bertrand-picture-parts', '/side/bertrand?view=picture', 135],
	['learn', '/learn/a-first-theorem', null]
];

const FACES: [name: string, width: number, height: number][] = [
	['1440', 1440, 1000],
	['390', 390, 844]
];

test.skip(!process.env.VLEAN_SHOTS, 'pictures are taken only when VLEAN_SHOTS is set');

for (const [face, width, height] of FACES) {
	test(`pictures: ${face}`, async ({ browser }, testInfo) => {
		test.setTimeout(300_000);
		const notes: Record<string, unknown> = {};
		for (const [name, url, line] of PAGES) {
			// a window of its own for each page: a level asked for in one address is remembered,
			// and would be the level of every page after it
			const context = await browser.newContext({ viewport: { width, height } });
			const page = await context.newPage();
			// what the formulas' looks said, should they not come to rest (settle.ts)
			const said: string[] = [];
			page.on('console', (m) => {
				if (m.type() === 'warning' && m.text().startsWith('vlean:')) said.push(m.text());
			});
			await page.goto(url);
			// a page that never settles is itself something to see: note it and take the picture
			const quiet = await settled(page).then(
				() => true,
				() => false
			);
			if (line !== null) {
				await page.evaluate((line) => {
					const cell = [...document.querySelectorAll<HTMLElement>('.lean-cell')].find((c) =>
						new RegExp(`^\\s*${line}\\b`).test(c.innerText)
					);
					if (cell) window.scrollTo(0, cell.getBoundingClientRect().top + window.scrollY - 70);
				}, line);
				await page.waitForTimeout(300);
			}
			await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
			const wide = await page.evaluate(() => {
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
			// passes of the looks that changed something, in a second with the window untouched
			type Counts = { changingPasses: number; boundReached: number };
			const counts = () =>
				(window as unknown as { __vleanLooksForTests?: Counts }).__vleanLooksForTests ?? {
					changingPasses: 0,
					boundReached: 0
				};
			const before = await page.evaluate(counts);
			await page.waitForTimeout(1000);
			const after = await page.evaluate(counts);
			const restless = after.changingPasses - before.changingPasses;
			if (!quiet || wide || said.length || restless || after.boundReached)
				notes[name] = {
					settled: quiet,
					changingPassesInASecond: restless,
					changingPasses: after.changingPasses,
					boundReached: after.boundReached,
					warnings: said,
					...(wide ?? {})
				};
			await context.close();
		}
		writeFileSync(testInfo.outputPath('notes.json'), JSON.stringify(notes, null, 1));
	});
}
