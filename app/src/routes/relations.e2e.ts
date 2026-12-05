/**
 * A relation's two sides carry the same space (the rule typeset.e2e.ts states for the
 * old pages, here over every formula of the new reader's shelf, with everything the
 * page can say shown): between a relation (`=`, `≤`, `∈`, …) and what stands beside it
 * on its line, the gap on its left and the gap on its right differ by less than a
 * twelfth of an em (1.5 px in the reader's face).
 *
 * What stands beside a sign is measured by its boxes: the letter, numeral or sign next
 * to it, or the fraction or big operator that holds that one (its bar or its sign may
 * reach past it). A root begins with its sign, and ends where what it holds ends, as
 * its bar does: the room an engine gives a root's sign past its bar is a gap a reader
 * sees. A sign written with a subscript in Lean's own text (`→ₗ[ℝ]`, a linear map) is
 * one sign with it, and is not measured.
 *
 * Every page is looked at, and then all that were found are said at once.
 */
import { expect, test } from '@playwright/test';
import { settled } from './past-edge';

const SHELF = [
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
	'learn-induction'
];

/** How far apart a relation's two gaps may be, in em of its face. */
const SAME = 1 / 12;

test(`a relation has the same space on both sides, in every formula of the shelf’s ${SHELF.length} pages`, async ({
	page
}) => {
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1440, height: 900 });
	const found: string[] = [];
	let signs = 0;
	for (const f of SHELF) {
		await page.goto(`/side/${f}?detail=everything`);
		await expect(page.locator('main .formula').first()).toBeVisible({ timeout: 20_000 });
		await settled(page);
		const [n, odd] = await page.evaluate((SAME) => {
			const RELATIONS = new Set([
				'=',
				'≠',
				'<',
				'>',
				'≤',
				'≥',
				'∈',
				'∉',
				'⊆',
				'⊂',
				'↔',
				'→',
				'∣',
				'≡',
				'≃',
				'≈'
			]);
			const out: string[] = [];
			let count = 0;
			for (const f of document.querySelectorAll<HTMLElement>('main .formula.typeset[data-lean]')) {
				if (f.parentElement!.closest('.formula')) continue;
				const leaves = [...f.querySelectorAll('mi, mn, mo, mtext')].filter(
					(e) => (e.textContent ?? '').trim() && e.getBoundingClientRect().width > 0.5
				);
				/** A leaf's box, widened to the fraction or big operator around it that does not hold `sign`. */
				const reach = (leaf: Element, sign: Element) => {
					const r = leaf.getBoundingClientRect();
					let left = r.left;
					let right = r.right;
					for (let a = leaf.parentElement; a && a !== f && !a.contains(sign); a = a.parentElement)
						if (a.localName === 'mfrac' || a.localName === 'munder') {
							const b = a.getBoundingClientRect();
							left = Math.min(left, b.left);
							right = Math.max(right, b.right);
						} else if (a.localName === 'msqrt')
							left = Math.min(left, a.getBoundingClientRect().left);
					return { left, right, top: r.top, bottom: r.bottom };
				};
				leaves.forEach((e, i) => {
					if (e.localName !== 'mo' || !RELATIONS.has((e.textContent ?? '').trim())) return;
					if (i === 0 || i === leaves.length - 1) return;
					if (/^[\u2080-\u209c\u1d62-\u1d6a]/u.test(leaves[i + 1].textContent ?? '')) return;
					const r = e.getBoundingClientRect();
					const a = reach(leaves[i - 1], e);
					const b = reach(leaves[i + 1], e);
					// only where the three stand on one line
					const mid = (x: { top: number; bottom: number }) => (x.top + x.bottom) / 2;
					const line = (x: { top: number; bottom: number }) =>
						x.top < r.bottom && x.bottom > r.top && Math.abs(mid(x) - mid(r)) < r.height;
					if (!line(a) || !line(b) || a.right > r.left + 1 || b.left < r.right - 1) return;
					count++;
					const em = parseFloat(getComputedStyle(e).fontSize);
					const left = r.left - a.right;
					const right = b.left - r.right;
					if (Math.abs(left - right) >= SAME * em)
						out.push(
							`${f.dataset.lean}: "${leaves[i - 1].textContent}" ${left.toFixed(1)} px "${e.textContent}" ${right.toFixed(1)} px "${leaves[i + 1].textContent}"`
						);
				});
			}
			return [count, out] as const;
		}, SAME);
		signs += n;
		found.push(...odd.map((o) => `${f}: ${o}`));
	}
	expect(signs).toBeGreaterThan(500);
	expect(found, `of ${signs} relations, those with unequal space on their two sides`).toEqual([]);
});
