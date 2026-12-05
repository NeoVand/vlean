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
 *   line that begins with `)` or `,`, a sign parted from its word).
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
			await page.goto(url);
			await expect(page.locator('main .formula').first()).toBeVisible({ timeout: 20_000 });
			await page.evaluate(() => document.fonts.ready);
			await page.waitForTimeout(800);
			const found = await page.evaluate(() => {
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
				/** Two boxes on different lines: neither reaches into the other's height. */
				const apart = (a: DOMRect, b: DOMRect) => b.top >= a.bottom - 2 || a.top >= b.bottom - 2;
				const linesOf = (rects: DOMRect[]) => {
					const tops: DOMRect[] = [];
					for (const r of rects) if (!tops.some((t) => !apart(t, r))) tops.push(r);
					return tops.length;
				};
				const wide: string[] = [];
				const past: string[] = [];
				const unwanted: string[] = [];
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
					const lines = linesOf(maths.map((m) => m.getBoundingClientRect()));
					const tall = !!f.querySelector('mfrac, msqrt, mroot, munderover, munder, mover');
					// (measured from where the formula starts: it fits if it fits the rest of its line)
					const rest = col.right - maths[0].getBoundingClientRect().left;
					if (one <= rest - 1 && lines > 1 && !tall)
						wide.push(
							`${lean}: ${Math.round(one)} px on one line, ${Math.round(rest)} px left on its line, ${lines} lines`
						);
					if (one > col.right - col.left + 1 && lines < 2)
						wide.push(
							`${lean}: ${Math.round(one)} px on one line, ${Math.round(col.right - col.left)} px of room, one line`
						);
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
				return { wide, past, unwanted };
			});
			expect(
				found.wide,
				'a formula on one line that does not fit it, or on more that fits one'
			).toEqual([]);
			expect(found.past, 'a formula past its column').toEqual([]);
			expect(found.unwanted, 'a break where no mark stands').toEqual([]);
		});
