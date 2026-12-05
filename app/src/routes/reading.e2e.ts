/**
 * The reading column, measured: no gap before a stop that follows a lead or a
 * word (`For 0, the value is 0.`, not `For 0 , …`). Text content alone does not
 * show it: the gap is a box's margin. Inside a typeset formula the spacing is
 * the typesetter's (a bracket's side, a root's bar), and is left to it.
 */
import { expect, test } from '@playwright/test';

const CHAPTERS = [
	'why-lean',
	'a-first-theorem',
	'known-and-left-to-prove',
	'rewriting-and-calculating',
	'the-words-of-logic',
	'facts-along-the-way',
	'induction',
	'one-expression',
	'the-library',
	'euclid-line-by-line'
];
const PAGES = [
	...CHAPTERS.map((c) => `/side/learn-${c}`),
	'/side/Euclid',
	'/side/bertrand',
	'/side/sqrt-two-irrational'
];

for (const url of PAGES)
	test(`no gap before a comma, a stop, a semicolon or a colon: ${url}`, async ({ page }) => {
		test.slow();
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(url);
		await expect(page.locator('main')).toBeVisible({ timeout: 30000 });
		await page.waitForLoadState('networkidle');
		const gaps = await page.evaluate(() => {
			const out: string[] = [];
			const r = document.createRange();
			for (const cell of document.querySelectorAll('.read-cell')) {
				const chars: { n: Text; i: number; ch: string }[] = [];
				const w = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
				for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
					if (n.parentElement!.closest('button, .known')) continue;
					for (let i = 0; i < n.data.length; i++) chars.push({ n, i, ch: n.data[i] });
				}
				const rect = (c: { n: Text; i: number }) => {
					r.setStart(c.n, c.i);
					r.setEnd(c.n, c.i + 1);
					return r.getBoundingClientRect();
				};
				for (let k = 1; k < chars.length; k++) {
					if (!/[,.;:]/u.test(chars[k].ch)) continue;
					// the character before it; a space written there is meant (Lean's `x : ℕ`)
					let j = k - 1;
					let spaced = false;
					for (; j >= 0 && /[\s\u200B]/u.test(chars[j].ch); j--)
						if (/\s/u.test(chars[j].ch)) spaced = true;
					if (j < 0 || spaced) continue;
					const before = chars[j].n.parentElement!;
					if (before.closest('math') && !before.closest('strong')) continue;
					const a = rect(chars[j]);
					const b = rect(chars[k]);
					if (!a.width || !b.width || Math.abs(a.bottom - b.bottom) > 8) continue;
					if (b.left - a.right > 2.5)
						out.push(
							`${Math.round(b.left - a.right)} px: "${chars
								.slice(Math.max(0, k - 25), k + 8)
								.map((c) => c.ch)
								.join('')
								.replace(/\s+/gu, ' ')}"`
						);
				}
			}
			return out;
		});
		expect(gaps).toEqual([]);
	});
