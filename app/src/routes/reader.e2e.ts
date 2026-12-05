import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

/** The gallery's books: the entries of its index whose file is there. */
const GALLERY = resolve(import.meta.dirname, '../../static/data/gallery');
const SHELF = (
	JSON.parse(readFileSync(resolve(GALLERY, 'index.json'), 'utf8')) as { slug: string }[]
).filter((e) => existsSync(resolve(GALLERY, `${e.slug}.json`))).length;

/** One proof per development file: it loads, shows rows, and a folded block unfolds. */
const PROOFS = [
	['Euclid', 'Nat.vlean_exists_infinite_primes'],
	['TacticHeavy', 'Function.Embedding.vlean_schroeder_bernstein_of_rel'],
	['AIGenerated', 'induction_sumkexp3eqsumksq'],
	['bertrand', 'Bertrand.real_main_inequality'],
	['vitali', 'Vitali.exists_disjoint_covering_ae']
] as const;

test('the shelf holds every book of the gallery index, smallest first, and Read opens one', async ({
	page
}) => {
	const requests: string[] = [];
	page.on('request', (r) => requests.push(new URL(r.url()).pathname));
	await page.goto('/old');
	await expect(page.locator('h1')).toHaveText('vlean');
	const books = page.locator('.book');
	await expect(books).toHaveCount(SHELF);
	const steps = await page
		.locator('.book .count')
		.evaluateAll((els) => els.map((e) => Number((e.textContent ?? '').replace(/\D/g, ''))));
	expect(steps).toEqual([...steps].sort((a, b) => a - b));
	// the welcome page does not download the proofs
	expect(requests.filter((p) => p.startsWith('/data/'))).toEqual([]);

	await books.nth(3).focus();
	const card = page.locator('.book-card');
	await expect(card).toBeVisible();
	await card.getByRole('link', { name: 'Read' }).click();
	await expect(page).toHaveURL(/\/read\/[a-z0-9-]+$/);
	await expect(page.locator('main h1')).toBeVisible();
});

for (const [file, decl] of PROOFS) {
	test(`${file}: ${decl} reads`, async ({ page, request }) => {
		const data = await request.get(
			file === 'Euclid' || file === 'TacticHeavy' || file === 'AIGenerated'
				? `/data/${file}.json`
				: `/data/gallery/${file}.json`
		);
		test.skip(!data.ok(), `${file}.json is not in static/data`);

		const errors: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text());
		});
		page.on('pageerror', (e) => errors.push(String(e)));

		await page.goto(`/read/${file}/${encodeURIComponent(decl)}`);
		const rows = page.locator('[role=treeitem]');
		await expect(rows.first()).toBeVisible();

		// fold all, unless the default folding already left everything folded
		const foldAll = page.getByRole('button', { name: 'Fold all', exact: true });
		if (await foldAll.count()) await foldAll.click();
		// nothing left to fold: the control is not shown
		await expect(foldAll).toHaveCount(0);
		const folded = await rows.count();
		await page.locator('.fold[aria-label=Unfold]').first().click();
		await expect.poll(() => rows.count()).toBeGreaterThan(folded);

		// keys: the selection moves, and the board follows it
		await page.locator('body').click({ position: { x: 5, y: 5 } });
		await page.keyboard.press('j');
		await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(1);
		await expect(page.getByRole('complementary', { name: 'Board' })).toContainText('After');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('complementary', { name: 'Board' })).toContainText(
			'At the start of the proof'
		);
		await page.keyboard.press('?');
		await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();

		expect(errors).toEqual([]);
	});
}

test('a proof of one row has no fold controls, only its count', async ({ page }) => {
	await page.goto('/read/sqrt-two-irrational/irrational_sqrt_two');
	const controls = page.getByRole('toolbar', { name: 'Folding' });
	await expect(controls).toHaveText('1 row shown');
	await expect(controls.getByRole('button')).toHaveCount(0);
});

test('the board becomes a sheet on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/Euclid/Nat.vlean_exists_infinite_primes');
	await page.locator('.row.contradiction .line').click({ position: { x: 3, y: 8 } });
	await page.locator('.sheet .handle').click();
	await expect(page.locator('.sheet')).toContainText('Closed');
});

const SB = '/read/TacticHeavy/Function.Embedding.vlean_schroeder_bernstein_of_rel';

test('threads: the thread of hns lights when its row line is hovered', async ({ page }) => {
	await page.goto(SB);
	await page.getByRole('button', { name: 'Threads' }).click();
	await page.getByRole('button', { name: 'Unfold all', exact: true }).click();
	const handle = page.locator('[data-row] [data-fact]', { hasText: /^hns : / }).first();
	await handle.scrollIntoViewIfNeeded();
	await handle.hover();
	await expect(page.locator('.gutter .strand.lit')).toHaveCount(1);
	await expect(page.locator('.gutter .strand.faded').first()).toBeAttached();
	await page.mouse.move(2, 2);
	await expect(page.locator('.gutter .strand.lit')).toHaveCount(0);
});

test('find: / then hns then Enter selects line 41', async ({ page }) => {
	await page.goto(SB);
	// The proof is read in the browser after the page loads; the keys are listened for only once
	// it is drawn. Pressing `/` before that was the race: the key went nowhere.
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	await page.locator('body').click({ position: { x: 5, y: 5 } });
	await page.keyboard.press('/');
	const query = page.getByRole('dialog').locator('input');
	await expect(query).toBeFocused();
	await page.keyboard.type('hns');
	await expect(page.getByRole('option').first()).toContainText('FACT');
	await page.keyboard.press('Enter');
	const sel = page.locator('[role=treeitem][aria-selected=true]');
	await expect(sel).toHaveCount(1);
	await expect(sel).toContainText('hns');
	await expect(page).toHaveURL(/#L41\.\d+$/);
	await expect(page.getByRole('group', { name: 'Selected fact' })).toContainText('made at line');
});

test('a URL with #L… opens on that row', async ({ page }) => {
	await page.goto(`${SB}#L41.2`);
	const sel = page.locator('[role=treeitem][aria-selected=true]');
	await expect(sel).toHaveCount(1);
	await expect(sel).toContainText('hns');
	await expect(sel).toBeInViewport();
});

test('Typeset: the Bertrand inequality has a fraction and a radical, and copies as Lean', async ({
	page
}) => {
	const lean = 'x * (2 * x) ^ √(2 * x) * 4 ^ (2 * x / 3) ≤ 4 ^ x';
	await page.goto('/read/bertrand/Bertrand.real_main_inequality');
	await expect(page.locator('[role=treeitem]').first()).toBeVisible();
	await page.getByRole('button', { name: 'Typeset', exact: true }).click();
	const board = page.getByRole('complementary', { name: 'Board' });
	// a wrap of one-line chunks, broken at its relation first (the sign starts the second chunk)
	const math = board.locator(`[data-lean-root][data-lean="${lean}"]`);
	await expect(math).toBeVisible();
	// was: the last of the root's own chunks starts with `≤`. Typeset now breaks by the term
	// tree as plain text does (polish.md, 0b): the relation leads a run of its own
	const leads = await math.evaluate((r) =>
		[...r.querySelectorAll('math')].some((m) => {
			const x = m.querySelector('mi, mo, mn');
			return x?.tagName === 'mo' && x.textContent === '≤';
		})
	);
	expect(leads).toBe(true);
	await expect(math.locator('mfrac')).toHaveCount(1);
	await expect(math.locator('msqrt')).toHaveCount(1);

	const copied = await math.evaluate((m) => {
		const range = document.createRange();
		range.selectNodeContents(m.closest('section') ?? m);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);
		const dt = new DataTransfer();
		document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true }));
		return dt.getData('text/plain');
	});
	expect(copied).toContain(lean);
	expect(copied).not.toContain('·');
	// a typeset formula's break is two zero-width spaces: never copied
	expect(copied).not.toContain('\u200B');
});

test("pointing at '' in Schröder–Bernstein opens the Set.image card", async ({ page }) => {
	await page.goto('/read/schroeder-bernstein/Function.Embedding.schroeder_bernstein_of_rel');
	await page.getByRole('button', { name: 'Unfold all', exact: true }).click();
	const formula = page.locator('.pieces').filter({ hasText: "''" }).first();
	await formula.scrollIntoViewIfNeeded();
	const at = await formula.evaluate((root) => {
		const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
			const i = n.data.indexOf("''");
			if (i < 0) continue;
			const r = document.createRange();
			r.setStart(n, i);
			r.setEnd(n, i + 2);
			const b = r.getBoundingClientRect();
			return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
		}
		return null;
	});
	expect(at).not.toBeNull();
	await page.mouse.move(at!.x, at!.y);
	const card = page.getByRole('tooltip');
	await expect(card).toContainText('Set.image');
	await expect(card).toContainText('definition');
});

test("the author's plan heads the rows, as written, its names as chips (polish.md, part 2)", async ({
	page
}) => {
	await page.goto('/read/four-squares/Nat.sum_four_squares');
	const plan = page.locator('.plan');
	await expect(plan).toContainText("the author's plan");
	await expect(plan).toContainText('The proof is by induction on prime factorization.');
	await expect(plan.locator('code.name')).toHaveText('Nat.euler_four_squares');
	// above the first row
	const first = page.locator('[role=treeitem]').first();
	expect((await plan.boundingBox())!.y).toBeLessThan((await first.boundingBox())!.y);
	// a long plan folds after four lines
	await page.goto('/read/vitali/Vitali.exists_disjoint_covering_ae');
	await expect(page.locator('.plan .whole')).toBeVisible();
});

test('a bound in a statement’s shape stands apart from its formulas (defect 75)', async ({
	page
}) => {
	for (const [url, text] of [
		['/read/bertrand/Nat.exists_prime_lt_and_le_two_mul', 'ℕ with'],
		['/read/sensitivity/Sensitivity.huang_degree_theorem', 'm.succ with']
	]) {
		await page.goto(url);
		const line = page.locator('.shape-statement .line', { hasText: text }).first();
		await expect(line).toBeVisible();
		// the gap before the word is the line's own, as before "such that"
		const gap = await line
			.locator('.group', { has: page.locator('.w') })
			.first()
			.evaluate((g) => {
				const [f, w] = [g.children[0], g.querySelector('.w')!];
				return w.getBoundingClientRect().left - f.getBoundingClientRect().right;
			});
		const em = await line.evaluate((l) => parseFloat(getComputedStyle(l).fontSize));
		expect(gap, url).toBeGreaterThan(0.4 * em);
	}
});

/** The first line of an element's text: its top and bottom, and the text on it. */
async function firstLine(el: import('@playwright/test').Locator) {
	return el.evaluate((e) => {
		const rects: { t: string; r: DOMRect }[] = [];
		const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode(); n; n = walk.nextNode())
			for (const m of (n.textContent ?? '').matchAll(/[^\s\u2060]+/gu)) {
				const r = document.createRange();
				r.setStart(n, m.index);
				r.setEnd(n, m.index + m[0].length);
				for (const x of r.getClientRects()) if (x.width > 0.5) rects.push({ t: m[0], r: x });
			}
		const top = Math.min(...rects.map((x) => x.r.top));
		const on = rects.filter((x) => x.r.top < top + 4);
		return {
			top,
			bottom: Math.max(...on.map((x) => x.r.bottom)),
			text: on.map((x) => x.t).join(' '),
			lines: new Set(rects.map((x) => Math.round(x.r.top / 8))).size
		};
	});
}

test('a label sits at the first line of what it labels, on a phone (defect 77)', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	for (const [url, label, text] of [
		['/read/two-squares/Nat.Prime.sq_add_sq', 'By', 'sq_add_sq_of'],
		['/read/fermat-little/ZMod.pow_card_sub_one_eq_one', 'by', 'pow_card_sub_one']
		// was also Cantor's "which proves ∃ a, f a = …": since defect 112 that formula fits a line
		// of its own and takes it, hung under its words, so it no longer wraps beside them
	]) {
		await page.goto(url);
		const row = page.locator('[data-row]', { hasText: text }).first();
		const lab = row
			.locator('[data-connect] > .word', { hasText: new RegExp(`^${label}$`) })
			.first();
		await expect(lab).toBeVisible();
		const next = lab.locator('xpath=following-sibling::*[1]');
		const first = await firstLine(next);
		// what it labels does wrap here: the test is about a label beside several lines
		expect(first.lines, url).toBeGreaterThan(1);
		const r = (await lab.boundingBox())!;
		const mid = r.y + r.height / 2;
		expect(mid, `${url}: "${label}" beside "${first.text}"`).toBeGreaterThan(first.top);
		expect(mid, `${url}: "${label}" beside "${first.text}"`).toBeLessThan(first.bottom);
	}
});

test('a count keeps its noun, and a reversed rule its arrow, on a phone (defects 78, 79)', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/wilson/ZMod.wilsons_lemma');
	const links = page.locator('.line .word', { hasText: /links$/ }).first();
	await expect(links).toBeVisible();
	expect((await firstLine(links)).lines).toBe(1);
	const chip = page.locator('.chip.hint', { hasText: 'prod_Ico_id_eq_factorial' }).first();
	await expect(chip).toBeVisible();
	expect((await firstLine(chip)).text).toMatch(/^←\s*Finset/u);
});

test('the proof’s own map only when the proof is longer than the window (defect 82)', async ({
	page
}) => {
	for (const width of [390, 1440]) {
		await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
		await page.goto('/read/sqrt-two-irrational/irrational_sqrt_two');
		await expect(page.locator('.spine [data-row]').first()).toBeVisible();
		await page.waitForTimeout(200);
		await expect(page.locator('.strip-box .strip'), `short @${width}`).toHaveCount(0);
		// Wilson's lemma: 27 steps, longer than the window at both widths
		await page.goto('/read/wilson/ZMod.wilsons_lemma');
		await expect(page.locator('.strip-box .strip'), `long @${width}`).toBeVisible();
	}
});

test('a list of names breaks after a comma, never before one (defect 87)', async ({ page }) => {
	for (const width of [390, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/read/vitali/Vitali.exists_disjoint_covering_ae');
		const using = page.locator('.line', { hasText: 'u_count' }).locator('.using').first();
		await expect(using).toBeVisible();
		// each comma on the line of the name before it
		const parted = await using.evaluate(
			(u) =>
				[...u.querySelectorAll('.sep')].filter((c) => {
					const name = c.parentElement!.querySelector('.handle') ?? c.parentElement!;
					const a = name.getBoundingClientRect();
					const b = c.getBoundingClientRect();
					return b.top > a.bottom - 2 || Math.abs(b.bottom - a.bottom) > 6;
				}).length
		);
		expect(parted, `@${width}`).toBe(0);
	}
});

test('a comma after a name ends its last line; a short list and a short name move whole (defects 87, 111)', async ({
	page
}) => {
	for (const width of [390, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/read/vitali/Vitali.exists_disjoint_covering_ae');
		// the word after a "By" name's comma never begins a line with the comma
		const by = page.locator('.spine .line', { hasText: 'measure_null_of_locally_null' }).first();
		await expect(by).toBeVisible();
		const comma = await by.evaluate((l) => {
			const t = l.querySelector('.trail');
			const anchor = t?.closest('.name')?.getBoundingClientRect();
			const r = t?.getBoundingClientRect();
			// the comma sits on the name's last line, right after it
			return !!(r && anchor && Math.abs(r.bottom - anchor.bottom) < 6);
		});
		expect(comma, `@${width}`).toBe(true);
		// a using list that fits a line is on one line; no name is in two lines
		for (const u of await page.locator('.spine .using').all()) {
			const split = await u.evaluate((e) => {
				const one = (x: Element) => {
					const rs = [...x.getClientRects()];
					return rs.length < 2 || rs.every((r) => Math.abs(r.top - rs[0].top) < 4);
				};
				const lineW = e.closest('.line')!.getBoundingClientRect().width;
				const whole = e.scrollWidth <= lineW;
				const names = [...e.querySelectorAll('.name')].filter((n) => {
					const r = n.getBoundingClientRect();
					return r.height > 30 && n.scrollWidth <= lineW;
				}).length;
				return { names, parted: whole && !one(e) };
			});
			expect(split.names, `@${width}`).toBe(0);
		}
	}
});

test('a formula that fits a line of its own is not cut into slivers beside its word (defect 112)', async ({
	page
}) => {
	await page.addInitScript(() =>
		localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: true }))
	);
	await page.setViewportSize({ width: 390, height: 900 });
	await page.goto('/read/sensitivity/Sensitivity.huang_degree_theorem');
	for (const tail of await page.locator('.spine .glue.phrase > .tail').all()) {
		const bad = await tail.evaluate((t) => {
			const glue = t.parentElement!;
			const f = t.querySelector<HTMLElement>('.formula');
			if (!f) return false;
			const lines = new Set(
				[...f.querySelectorAll('math')].map((m) => Math.round(m.getBoundingClientRect().top))
			);
			f.style.width = 'max-content';
			const whole = f.getBoundingClientRect().width;
			f.style.width = '';
			// broken beside its word though a line of its own holds it whole
			return lines.size > 1 && whole <= glue.getBoundingClientRect().width - 1;
		});
		expect(bad, await tail.innerText()).toBe(false);
	}
});

test('a cut typeset formula is typeset whole and ends in an ellipsis (defect 113)', async ({
	page
}) => {
	await page.addInitScript(() =>
		localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: true }))
	);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/four-squares/Nat.sum_four_squares');
	// a step inside the proof: its goal is longer than the sheet's line
	await page.locator('.spine [data-row]').nth(5).click();
	const peek = page.locator('.peek .formula.clip');
	await expect(peek).toBeVisible();
	// its powers raised, as everywhere else
	await expect(peek.locator('msup').first()).toBeAttached();
	// cut at the edge with an ellipsis
	await expect(peek).toHaveAttribute('data-cut', '');
	const after = await peek.evaluate((e) => getComputedStyle(e, '::after').content);
	expect(after).toBe('"…"');
});

test('a cut formula ends at a term’s end, in both prints, in the strip and the sheet (defect 113)', async ({
	page
}) => {
	for (const typeset of [false, true]) {
		for (const [width, sel] of [
			[1440, 'nav.bar .formula.clip'],
			[390, '.peek .formula.clip']
		] as const) {
			await page.addInitScript(
				(t) => localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: t })),
				typeset
			);
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/read/sensitivity/Sensitivity.huang_degree_theorem');
			const row = page.locator('.spine .line', { hasText: 'H_q_pos' }).first();
			await row.scrollIntoViewIfNeeded();
			await row.click({ position: { x: 4, y: 8 } });
			await page.evaluate(() => document.fonts.ready);
			const cut = page.locator(`${sel}[data-cut]`).first();
			await expect(cut).toBeVisible();
			// no letter is cut in two at the edge, and what the cut hides begins with a sign
			const at = await cut.evaluate((f) => {
				const box = f.querySelector('.cut')!;
				const edge = box.getBoundingClientRect().right;
				const chars: { c: string; l: number; r: number }[] = [];
				const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
				for (let t = walk.nextNode(); t; t = walk.nextNode()) {
					const s = t.textContent ?? '';
					for (let i = 0; i < s.length; i++) {
						const r = document.createRange();
						r.setStart(t, i);
						r.setEnd(t, i + 1);
						const b = r.getBoundingClientRect();
						if (b.width > 0) chars.push({ c: s[i], l: b.left, r: b.right });
					}
				}
				const split = chars.filter((x) => x.c.trim() && x.l < edge - 0.5 && x.r > edge + 0.5);
				const next = chars.find((x) => x.c.trim() && x.l >= edge - 0.5);
				return { split: split.map((x) => x.c).join(''), next: next?.c ?? '' };
			});
			const face = `${typeset ? 'typeset' : 'plain'} @${width}`;
			expect(at.split, face).toBe('');
			expect(at.next, face).toMatch(/^[=≠≤<≥>+\-*/•∘∧∨→↔∣∈∉⊆⊂∪∩×,]$/u);
		}
	}
});
