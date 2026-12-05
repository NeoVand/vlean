/**
 * The picture of how a proof moves never says something untrue when it cuts
 * (briefShape4.md, 1): every box, as drawn, shows its whole statement or ends
 * with the mark and says so; and no formula is clipped at the side.
 */
import { expect, test, type Page } from '@playwright/test';
import { copiedFrom } from '../../routes/copied';
import { settled } from '../../routes/past-edge';

async function boxes(page: Page, url: string, width: number) {
	await page.setViewportSize({ width, height: 900 });
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	await page.goto(url);
	await expect(page.locator('.moves .box').first()).toBeVisible();
	await page.waitForTimeout(600);
	const list = await page.locator('.moves .box[data-id]').evaluateAll((els) =>
		els.map((b) => {
			const t = b.querySelector<HTMLElement>('.text');
			return {
				id: (b as HTMLElement).dataset.id,
				// held at its four lines with more than a glyph's reach below, or wider than its box (a glyph reaching
				// below its line is not a cut)
				whole: t
					? !(
							(t.clientHeight >= parseFloat(getComputedStyle(t).maxHeight) - 1 &&
								t.scrollHeight > t.clientHeight + 8) ||
							t.scrollWidth > t.clientWidth + 2
						)
					: true,
				marked: b.classList.contains('cut'),
				mark: t ? getComputedStyle(t, '::after').content : 'none',
				said: (b.textContent ?? '').includes('cut short')
			};
		})
	);
	return { list, errors };
}

for (const url of ['/shape/infinitely-many-primes', '/side/infinitely-many-primes'])
	for (const width of [390, 1440])
		test(`Euclid on ${url} at ${width} px: every box is whole, or ends with the mark and says so`, async ({
			page
		}) => {
			const { list, errors } = await boxes(page, url, width);
			expect(list.length).toBeGreaterThan(5);
			for (const b of list) {
				if (b.whole) expect(b.marked, b.id).toBe(false);
				else {
					expect(b.marked, b.id).toBe(true);
					expect(b.mark, b.id).toBe('"…"');
					expect(b.said, b.id).toBe(true);
				}
			}
			const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
			expect(sw).toBeLessThanOrEqual(w);
			expect(errors).toEqual([]);
		});

test('a long statement is cut with the mark, and pressed shows the whole', async ({ page }) => {
	const { list } = await boxes(page, '/shape/bertrand', 1440);
	const i = list.findIndex((b) => b.marked);
	expect(i).toBeGreaterThanOrEqual(0);
	const box = page.locator('.moves .box[data-id]').nth(i);
	await box.click();
	await expect(box).toHaveAttribute('aria-expanded', 'true');
	await expect(box).not.toHaveClass(/\bcut\b/u);
});

/**
 * The picture never reaches past its own box, nor a lane past the picture, in
 * any engine: the property is held here in the engine this machine has. A
 * picture that would not fit is not drawn; a sentence says so in its place.
 */
const PICTURES = [
	'/',
	'/side/infinitely-many-primes',
	'/side/sqrt-two-irrational',
	'/side/cantor',
	'/learn/why-lean',
	'/learn/known-and-left-to-prove',
	'/shape/infinitely-many-primes',
	'/shape/sqrt-two-irrational',
	'/shape/learn-known-and-left-to-prove'
];
const NARROW = 'The picture does not fit a screen this narrow.';

async function within(page: Page) {
	return page.locator('section.moves[data-drawn]').evaluateAll((list) =>
		list.flatMap((s) => {
			const out: string[] = [];
			const box = s.getBoundingClientRect();
			const holder = s.parentElement!.getBoundingClientRect();
			const name = (e: Element) =>
				`${e.className.toString().split(' ')[0]} "${(e.textContent ?? '').trim().slice(0, 30)}"`;
			if (box.right > holder.right + 0.5)
				out.push(
					`the picture ${Math.round(box.right)} > its container ${Math.round(holder.right)}`
				);
			for (const e of s.querySelectorAll('.grid > .head, .known, .step, .lane, .box')) {
				const r = e.getBoundingClientRect().right;
				if (r > box.right + 0.5) out.push(`${name(e)} ${Math.round(r)} > ${Math.round(box.right)}`);
			}
			return out;
		})
	);
}

for (const url of PICTURES)
	test(`at 390 px a picture drawn keeps inside its box: ${url}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(url);
		await expect(page.locator('section.moves .caption').first()).toBeVisible();
		await page.waitForTimeout(600);
		expect(await within(page)).toEqual([]);
	});

test(`at 300 px √2's picture does not fit: a sentence in its place, nothing of it seen`, async ({
	page
}) => {
	{
		// (at 320 px it fits since round 10: a root's box is as wide as its sign and what it holds)
		const width = 300;
		await page.setViewportSize({ width, height: 844 });
		await page.goto('/side/sqrt-two-irrational');
		const moves = page.locator('section.moves');
		await expect(moves.locator('.caption')).toHaveText(new RegExp(`^${NARROW}`, 'u'));
		await expect(moves).not.toHaveAttribute('data-drawn');
		await expect(moves.locator('.grid')).toBeHidden();
		expect(await moves.locator('.grid').evaluate((g) => g.closest('.frame')!.clientHeight)).toBe(0);
		// nothing of the picture passes the page's edge: what is laid out to be measured is held in
		// a box of no height that clips it
		const frame = await moves.locator('.frame').evaluate((f) => {
			const r = f.getBoundingClientRect();
			return { right: r.right, overflow: getComputedStyle(f).overflowX, w: innerWidth };
		});
		expect(frame.right).toBeLessThanOrEqual(frame.w + 0.5);
		expect(frame.overflow).toBe('hidden');
	}
});

// with the narrow layout's own gaps √2's picture fits at 390 px, each lane as wide as its longest
// piece; a statement of more than four lines is cut there with the mark, which is not a cut
// through a line
test('at 390 px √2’s picture fits and is drawn: every box whole, or held at four lines and marked', async ({
	page
}) => {
	const { list } = await boxes(page, '/side/sqrt-two-irrational', 390);
	await expect(page.locator('section.moves')).toHaveAttribute('data-drawn', '');
	for (const b of list.filter((b) => !b.whole)) {
		expect(b.marked, b.id).toBe(true);
		expect(b.said, b.id).toBe(true);
	}
	// each box cut sideways by its id, its widths and its text, so that an engine's failure says which
	const sideways = await page
		.locator('section.moves .box[data-id] .text')
		.evaluateAll((ts) =>
			ts
				.filter((t) => t.scrollWidth > t.clientWidth + 2)
				.map(
					(t) =>
						`${t.closest<HTMLElement>('.box[data-id]')!.dataset.id}: ${t.scrollWidth} px in ${t.clientWidth} px: ${(t.textContent ?? '').replace(/\s+/gu, ' ').trim()}`
				)
		);
	expect(sideways, 'no box cut sideways').toEqual([]);
	expect(await within(page)).toEqual([]);
});

test('from 300 px to a phone on its side, 844 px wide: √2’s picture comes back when the window widens', async ({
	page
}) => {
	await page.setViewportSize({ width: 300, height: 844 });
	await page.goto('/side/sqrt-two-irrational');
	const moves = page.locator('section.moves');
	await expect(moves.locator('.caption')).toHaveText(new RegExp(`^${NARROW}`, 'u'));
	await settled(page);
	await expect(moves).not.toHaveAttribute('data-drawn');
	await page.setViewportSize({ width: 844, height: 390 });
	await expect(moves).toHaveAttribute('data-drawn', '');
	await expect(moves.locator('.grid')).toBeVisible();
	await expect(moves.locator('.caption')).toHaveText(/^Read from top to bottom/u);
	expect(await within(page)).toEqual([]);
});

/** The lines a typeset formula is drawn on: the distinct tops of its MathML runs. */
const linesOf = (root: Element) => {
	const tops: number[] = [];
	for (const m of root.querySelectorAll('math')) {
		const t = m.getBoundingClientRect().top;
		if (!tops.some((x) => Math.abs(x - t) < 6)) tops.push(t);
	}
	return tops.length;
};

/** The welcome page's picture at 390 px: its frame is the window less the page's margins. */
const FRAME_390 = 332;

test('at 390 px the welcome page’s picture is drawn within its frame, and its formula a + b = k + m + (k + m) takes more than one line exactly when it does not fit its box on one', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	const moves = page.locator('.example section.moves');
	await expect(moves).toHaveAttribute('data-drawn', '');
	const f = moves.locator('.box [data-lean="a + b = k + m + (k + m)"]').first();
	await expect(f).toBeVisible();
	// the frame, the box's lane and the box; the room the box gives the formula, and the
	// formula's width on one line (a copy, nothing allowed to wrap). The lanes share the
	// frame by what their boxes hold, so the box's width is not fixed: it is the engine's
	// faces that decide whether the formula needs a second line
	const m = await f.evaluate((f) => {
		const text = f.closest('.text')!;
		const box = f.closest('.box')!;
		const cs = getComputedStyle(text);
		const copy = f.cloneNode(true) as HTMLElement;
		copy.style.cssText = 'position:absolute;visibility:hidden;width:max-content';
		for (const e of copy.querySelectorAll<HTMLElement>('*')) e.style.whiteSpace = 'nowrap';
		for (const w of copy.querySelectorAll('wbr')) w.remove();
		f.after(copy);
		const one = copy.getBoundingClientRect().width;
		copy.remove();
		return {
			frame: box.closest('.frame')!.getBoundingClientRect().width,
			lane: box.parentElement!.getBoundingClientRect().width,
			box: box.getBoundingClientRect().width,
			room: text.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
			one,
			past: text.scrollWidth - text.clientWidth
		};
	});
	const lines = await f.evaluate(linesOf);
	const said = `frame ${Math.round(m.frame)} px, lane ${Math.round(m.lane)} px, box ${Math.round(m.box)} px; ${Math.round(m.one)} px on one line, ${Math.round(m.room)} px of room in its box, ${lines} lines, ${m.past} px past the box`;
	expect(m.frame, said).toBeLessThanOrEqual(FRAME_390 + 0.5);
	expect(m.box, said).toBeLessThanOrEqual(m.lane + 0.5);
	expect(m.past, said).toBeLessThanOrEqual(0);
	expect(lines > 1, said).toBe(m.one > m.room + 0.5);
});

// Euclid's reading has no formula wider than its column at 390 px (the widest, `(n ! + 1).minFac`,
// is 208 px of 338): the chapter of the welcome page's proof has them at 280 px (a phone's
// nested step steps in by half a step a level), Bertrand's page at 390 px
for (const [url, width] of [
	['/learn/why-lean', 280],
	['/side/bertrand', 390]
] as const)
	test(`at ${width} px a typeset formula in the reading wider than its column takes more than one line: ${url}`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto(url);
		// Bertrand's page, on a slower machine (GitHub's, in Firefox), takes longer than 5 s
		await expect(page.locator('main .formula.typeset').first()).toBeVisible({ timeout: 20_000 });
		await page.waitForTimeout(600);
		const found = await page.evaluate(() => {
			// as `linesOf` above, written out here: the page cannot see this file's functions
			const count = (root: Element) => {
				const tops: number[] = [];
				for (const m of root.querySelectorAll('math')) {
					const t = m.getBoundingClientRect().top;
					if (!tops.some((x) => Math.abs(x - t) < 6)) tops.push(t);
				}
				return tops.length;
			};
			const out: { lean: string; one: number; room: number; lines: number }[] = [];
			for (const f of document.querySelectorAll<HTMLElement>('main .formula.typeset[data-lean]')) {
				if (f.closest('.moves')) continue;
				// its width on one line: a copy that may not break
				const copy = f.cloneNode(true) as HTMLElement;
				// the formula alone: not the sentence's stop set in its last stretch
				for (const w of copy.querySelectorAll('.stop')) w.remove();
				copy.style.cssText =
					'position:absolute;visibility:hidden;white-space:nowrap;width:max-content;max-width:none';
				f.after(copy);
				const one = copy.getBoundingClientRect().width;
				copy.remove();
				// the room: the nearest box that is not inline (the formula's own column)
				let holder = f.parentElement!;
				while (getComputedStyle(holder).display.startsWith('inline') && holder.parentElement)
					holder = holder.parentElement;
				const room = holder.getBoundingClientRect().width;
				if (one > room + 1)
					out.push({
						lean: f.dataset.lean!,
						one: Math.round(one),
						room: Math.round(room),
						lines: count(f)
					});
			}
			return out;
		});
		expect(found.length, 'a formula wider than its column').toBeGreaterThan(0);
		for (const x of found)
			expect(x.lines, `${x.lean}: ${x.one} px on one line, ${x.room} px of room`).toBeGreaterThan(
				1
			);
	});

test('copying a page of typeset formulas yields Lean’s text, with no zero-width space from their breaks', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/side/infinitely-many-primes');
	await expect(page.locator('section.moves').first()).toBeVisible();
	// the breaks are there to be copied past: typeset formulas hold them
	expect(await page.locator('.formula.typeset wbr').count()).toBeGreaterThan(0);
	const copied = await copiedFrom(page.locator('main'));
	expect(copied).toContain('n ≤ p');
	expect(copied).not.toContain('\u200B');
});

test('the welcome page as first served keeps the picture’s room: nothing below it moves when the script draws it', async ({
	browser
}) => {
	// where the first thing after the picture stands, in the page as served and once drawn
	const below = async (js: boolean) => {
		const ctx = await browser.newContext({
			javaScriptEnabled: js,
			viewport: { width: 1440, height: 900 }
		});
		const page = await ctx.newPage();
		await page.goto('/');
		const moves = page.locator('section.moves').first();
		await expect(moves).toBeAttached();
		if (js) await expect(moves).toHaveAttribute('data-drawn', '');
		// the faces in (a value read, not a promise awaited: in a page without scripts Firefox
		// never settles one)
		await page.waitForLoadState('networkidle');
		await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loaded');
		const y = await moves.evaluate((s) => {
			let n: Element | null = s;
			while (n && !n.nextElementSibling) n = n.parentElement;
			return n!.nextElementSibling!.getBoundingClientRect().top + window.scrollY;
		});
		await ctx.close();
		return y;
	};
	const served = await below(false);
	const drawn = await below(true);
	expect(Math.abs(drawn - served), `${served} px as served, ${drawn} px drawn`).toBeLessThanOrEqual(
		1
	);
});
