/**
 * Where a formula in the reading ends a line, in every engine GitHub runs
 * (briefShape7.md; stretches.ts). On pages that hold roots, fractions, sums and
 * long names, on a wide screen, a phone and the narrowest phone:
 *
 * - a typeset formula wider than its column takes more than one line, and one
 *   that fits on its line takes one (unless it holds a fraction, a root or a big
 *   operator, whose parts stand on lines of their own);
 * - no piece of a formula passes its column;
 * - no unwanted break: two runs of a formula with no break mark between them,
 *   in the same block (the formula, a unit), never end on different lines (a
 *   line that begins with `)` or `,`, a sign parted from its word);
 * - no gap between two runs side by side on a line wider than a word space
 *   (`WORD_SPACE`): a box that keeps room it does not fill shows as one;
 * - no `↑`, `⇑` or `↥` that may stretch (every one is set `stretchy="false"`).
 *
 * When one fails, the formulas are named, with their widths and the runs parted.
 */
import { expect, test } from '@playwright/test';

const PAGES = [
	'/side/bertrand',
	'/side/four-squares',
	'/side/wilson',
	'/side/sensitivity',
	'/side/learn-rewriting-and-calculating',
	'/learn/why-lean'
];

/**
 * The widest gap the typesetter sets between two runs of a formula side by side on a
 * line, in em of the formula's size: a word space (Lean's space between words, 0.25 em
 * in the formula's face), with a little to spare.
 */
const WORD_SPACE = 0.3;

/** Typeset, at three widths; as Lean prints it (Typeset off), on a phone. */
const FACES = [
	...[1440, 390, 280].map((width) => ({ width, typeset: true })),
	{ width: 390, typeset: false }
];

for (const { width, typeset } of FACES)
	for (const url of PAGES)
		test(`at ${width} px${typeset ? '' : ', Typeset off,'} every formula in the reading breaks only where it may, and keeps to its column: ${url}`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 844 });
			if (!typeset)
				await page.addInitScript(() =>
					localStorage.setItem('vlean.side', JSON.stringify({ typeset: false }))
				);
			// with everything the page can say on it: the reasons and what changed hold most of the formulas
			await page.goto(`${url}?detail=everything`);
			await expect(page.locator('main .formula').first()).toBeVisible({ timeout: 20_000 });
			await page.evaluate(() => document.fonts.ready);
			await page.waitForTimeout(800);
			const found = await page.evaluate((WORD_SPACE) => {
				/** The nearest box around an element that is not inline: the column it is laid out in. */
				const columnOf = (el: Element) => {
					let c = el.parentElement!;
					while (getComputedStyle(c).display.startsWith('inline') && c.parentElement)
						c = c.parentElement;
					const r = c.getBoundingClientRect();
					const s = getComputedStyle(c);
					return {
						left: r.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth),
						right: r.right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth)
					};
				};
				/**
				 * Of two runs in reading order, the later starts a new line: it lies back to
				 * the left of the earlier one's end, and its middle lower than the earlier
				 * one's. (Not "their heights do not overlap": a run's box is its glyphs'
				 * height in some engines, and a comma's, small and low, need not reach into
				 * the box of what precedes it on its line.)
				 */
				const mid = (r: DOMRect) => (r.top + r.bottom) / 2;
				// (or it lies clear below the earlier one, wherever it starts: a short run alone
				// on its line, the next line beginning further right at the hanging indent)
				const apart = (a: DOMRect, b: DOMRect) =>
					(b.left < a.right - 2 && mid(b) > mid(a) + 2) || b.top > a.bottom + 4;
				const shown = (m: Element) => m.getBoundingClientRect().width > 0.5;
				const linesOf = (runs: Element[]) => {
					const rs = runs.filter(shown).map((m) => m.getBoundingClientRect());
					return 1 + rs.slice(1).filter((r, i) => apart(rs[i], r)).length;
				};
				/** Where a formula's first new line starts: the block it breaks in, its width, and its width on one line. */
				const whereBroken = (runs: Element[]) => {
					const ms = runs.filter(shown);
					const at = ms.findIndex(
						(m, i) => i > 0 && apart(ms[i - 1].getBoundingClientRect(), m.getBoundingClientRect())
					);
					if (at < 0) return '';
					const blk = ms[at].closest('.blk, .formula') as HTMLElement;
					const copy = blk.cloneNode(true) as HTMLElement;
					copy.style.cssText =
						'position:absolute;visibility:hidden;white-space:nowrap;width:max-content;max-width:none';
					for (const e of copy.querySelectorAll<HTMLElement>('*')) e.style.whiteSpace = 'nowrap';
					for (const w of copy.querySelectorAll('wbr')) w.remove();
					blk.after(copy);
					const one = copy.getBoundingClientRect().width;
					copy.remove();
					const r = (x: number) => Math.round(x * 100) / 100;
					const a = ms[at - 1].getBoundingClientRect();
					const b = ms[at].getBoundingClientRect();
					return ` (breaks before "${ms[at].textContent}" in ${blk.className.replace(/svelte-\w+/u, '').trim()} ${r(blk.getBoundingClientRect().width)} px wide, ${r(one)} px on one line; "${ms[at - 1].textContent}" ${r(a.left)}–${r(a.right)} at ${r(a.top)}–${r(a.bottom)}, the next ${r(b.left)}–${r(b.right)} at ${r(b.top)}–${r(b.bottom)})`;
				};
				const wide: string[] = [];
				const past: string[] = [];
				const unwanted: string[] = [];
				const gaps: string[] = [];
				// an arrow for a value moved to another type, never stretched: each says so to the
				// engine (its box is no measure of it: an engine sizes an operator's box to its row)
				const arrows: string[] = [];
				for (const mo of document.querySelectorAll<HTMLElement>('main .formula.typeset mo'))
					if (/^[↑⇑↥]$/u.test(mo.textContent ?? '') && mo.getAttribute('stretchy') !== 'false')
						arrows.push(`${mo.closest<HTMLElement>('.formula')!.dataset.lean}: ${mo.textContent}`);
				for (const f of document.querySelectorAll<HTMLElement>('main .formula[data-lean]')) {
					if (f.parentElement!.closest('.formula') || f.closest('.moves, .clip')) continue;
					const lean = f.dataset.lean!;
					const col = columnOf(f);
					const maths = [...f.querySelectorAll('math')];
					// no piece past its column (as Lean prints it too: the text's own boxes)
					const range = document.createRange();
					range.selectNodeContents(f);
					const right = Math.max(...[...range.getClientRects()].map((r) => r.right));
					if (right > col.right + 1)
						past.push(`${lean}: ${Math.round(right - col.right)} px past its column`);
					if (!f.classList.contains('typeset') || !maths.length) continue;
					// wider than its column on one line: more than one line
					// (with its stop: on its line too)
					const copy = f.cloneNode(true) as HTMLElement;
					copy.style.cssText =
						'position:absolute;visibility:hidden;white-space:nowrap;width:max-content;max-width:none';
					f.after(copy);
					const one = copy.getBoundingClientRect().width;
					copy.remove();
					const lines = linesOf(maths);
					const tall = !!f.querySelector('mfrac, msqrt, mroot, munderover, munder, mover');
					// (measured from where the formula starts: it fits if it fits the rest of its line)
					const rest = col.right - maths[0].getBoundingClientRect().left;
					if (one <= rest - 1 && lines > 1 && !tall)
						wide.push(
							`${lean}: ${Math.round(one)} px on one line, ${Math.round(rest)} px left on its line, ${lines} lines${whereBroken(maths)}`
						);
					if (one > col.right - col.left + 1 && lines < 2)
						wide.push(
							`${lean}: ${Math.round(one)} px on one line, ${Math.round(col.right - col.left)} px of room, one line`
						);
					// no gap between two runs side by side on a line wider than a word space: the
					// widest the typesetter sets between runs (an operator's own spaces are inside its run)
					const shownRuns = maths.filter(shown);
					const size = parseFloat(getComputedStyle(f).fontSize);
					for (let i = 1; i < shownRuns.length; i++) {
						const a = shownRuns[i - 1].getBoundingClientRect();
						const b = shownRuns[i].getBoundingClientRect();
						if (apart(a, b)) continue;
						const gap = b.left - a.right;
						if (gap > WORD_SPACE * size + 0.5)
							gaps.push(
								`${lean}: ${gap.toFixed(1)} px between "${shownRuns[i - 1].textContent}" and "${shownRuns[i].textContent}"`
							);
					}
					// unwanted breaks: adjacent runs in one block with no mark between them, on different lines
					let prev: Element | null = null;
					let marked = false;
					const walk = document.createTreeWalker(f, NodeFilter.SHOW_ELEMENT);
					for (let n = walk.nextNode(); n; n = walk.nextNode()) {
						const el = n as Element;
						if (el.localName === 'wbr') marked = true;
						else if (el.localName === 'math') {
							const block = (e: Element) => e.closest('.blk, .formula');
							if (
								prev &&
								!marked &&
								block(prev) === block(el) &&
								apart(prev.getBoundingClientRect(), el.getBoundingClientRect())
							)
								unwanted.push(`${lean}: "${prev.textContent}" | "${el.textContent}"`);
							prev = el;
							marked = false;
						}
					}
				}
				return { wide, past, unwanted, gaps, arrows };
			}, WORD_SPACE);
			expect(
				found.wide,
				'a formula on one line that does not fit it, or on more that fits one'
			).toEqual([]);
			expect(found.past, 'a formula past its column').toEqual([]);
			expect(found.unwanted, 'a break where no mark stands').toEqual([]);
			expect(found.gaps, 'a gap between two runs wider than a word space').toEqual([]);
			expect(found.arrows, 'an arrow for a type stretched').toEqual([]);
		});
