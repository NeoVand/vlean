/**
 * The side-by-side page (design/side-by-side.md) and the tutorial drawn with it:
 * each page renders with no error, nothing scrolls sideways at 390 px, the
 * guide's notes stand where they are written, and a "to read alone" reading
 * opens on a press without moving the Lean beside it.
 */
import { expect, test, type Page } from '@playwright/test';
import { pastTheEdge } from './past-edge';

const SIDE = ['infinitely-many-primes', 'cantor', 'sqrt-two-irrational'];
const LEARN = ['why-lean', 'a-first-theorem', 'known-and-left-to-prove'];
const PAGES = [...SIDE.map((f) => `/side/${f}`), '/learn', ...LEARN.map((c) => `/learn/${c}`)];

async function open(page: Page, url: string) {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	await page.goto(url);
	// a big page, on a slower machine (GitHub's, in WebKit and Firefox), takes longer than 5 s
	await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
	await expect(page.locator('h1, .kicker').first()).toBeVisible();
	// a level asked for in the address is set once the page wakes: wait for it, so nothing is measured before
	const asked = /[?&]detail=everything\b/u.test(url);
	if (asked) await expect(page.locator('main')).toHaveAttribute('data-level', 'all');
	return errors;
}

for (const url of PAGES) {
	test(`renders with no error: ${url}`, async ({ page }) => {
		const errors = await open(page, url);
		await page.waitForTimeout(300);
		expect(errors).toEqual([]);
		const unread = await page.locator('[data-unread]').count();
		console.log(
			`${url}: ${unread} block(s) say "No reading for this piece yet" or have a body not read`
		);
	});

	test(`nothing scrolls sideways at 390 px: ${url}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await open(page, url);
		await page.waitForTimeout(300);
		const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
		// Which pieces pass the right edge is said with the failure: an engine that is not on
		// this machine (Firefox, Safari's) can then be read from the log of its run.
		const past = sw <= w ? [] : await pastTheEdge(page);
		expect(past, `the page is ${sw} px wide in a window of ${w} px`).toEqual([]);
		expect(sw).toBeLessThanOrEqual(w);
	});
}

test("Euclid's page shows the guide's five notes, Cantor's its four; a file without notes shows none", async ({
	page
}) => {
	await open(page, '/side/infinitely-many-primes?detail=everything');
	await expect(page.locator('[data-guide]')).toHaveCount(5);
	await open(page, '/side/cantor?detail=everything');
	await expect(page.locator('[data-guide]')).toHaveCount(4);
	await open(page, '/side/Kinds');
	await expect(page.locator('h1')).toBeVisible();
	await expect(page.locator('[data-guide]')).toHaveCount(0);
});

test('a reading to read alone is closed, opens on a press, and the Lean beside it stays', async ({
	page
}) => {
	await open(page, '/learn/a-first-theorem');
	const button = page.locator('[data-alone="Learn.mul_comm_two"]');
	await expect(button).toHaveText('Show the reading');
	const pair = page.locator('section.pair', { has: button });
	const lean = pair.locator('.lean-cell');
	// where the Lean stands in the page (not in the window, which the press may scroll)
	const top = () => lean.evaluate((n) => n.getBoundingClientRect().top + window.scrollY);
	const height = (await lean.boundingBox())!.height;
	const before = await top();
	await expect(pair.locator('.reading')).toHaveCount(0);
	await button.click();
	await expect(button).toHaveText('Hide the reading');
	await expect(pair.locator('.reading')).toHaveCount(1);
	expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(height);
});

/** Where each shown Lean line of the page starts, in the page, with its number. */
async function leanLines(page: Page) {
	return page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('.lean-cell .line')]
			.filter((l) => !l.hidden)
			.map((l) => ({
				n: Number(l.querySelector('.no')!.textContent),
				y: l.getBoundingClientRect().top + window.scrollY,
				bottom: l.getBoundingClientRect().bottom + window.scrollY,
				text: l.textContent ?? '',
				guide: !!l.closest('section.pair')?.querySelector('[data-guide]')
			}))
	);
}

test('Euclid opens on the theorem, and its proof fits in two windows', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/infinitely-many-primes');
	const fold = page.locator('[data-fold="header"]');
	await expect(fold).toContainText('Lines 1 to 32');
	await expect(fold.getByRole('button')).toHaveText('Show these 32 lines');
	const lines = await leanLines(page);
	const first = lines.find((l) => l.n === 33)!;
	const last = lines.find((l) => l.text.includes('⟨p, np, pp⟩'))!;
	expect(last.bottom - first.y).toBeLessThanOrEqual(1800);
	// no line starts more than 110 px below the one before, unless a guide's note stands between
	for (let i = 1; i < lines.length; i++) {
		const [a, b] = [lines[i - 1], lines[i]];
		// Euclid's proof: from its statement to its last line (the file reads more after it)
		if (a.n < 33 || a.guide || a.n >= last.n) continue;
		// on a failure, the heights of the reading's parts beside line a, for an engine not here
		const parts =
			b.y - a.y > 110
				? await page.evaluate((n) => {
						const line = [...document.querySelectorAll('.lean-cell .line')].find(
							(l) => l.querySelector('.no')?.textContent?.trim() === String(n)
						);
						const reading = line?.closest('section.pair')?.querySelector('.reading');
						return [...(reading?.querySelectorAll('.head, p, li') ?? [])]
							.map(
								(e) => `${e.tagName.toLowerCase()} ${e.getBoundingClientRect().height.toFixed(1)}`
							)
							.join(', ');
					}, a.n)
				: '';
		// a fact's term is derived once, in the Why block (round 8, 2), not repeated in its sentence
		expect(b.y - a.y, `line ${a.n} to line ${b.n} (${parts})`).toBeLessThanOrEqual(110);
	}
});

test("Why names every library fact of Euclid's steps", async ({ page }) => {
	await open(page, '/side/infinitely-many-primes?detail=everything');
	const why = (h: string) =>
		page
			.locator('section.pair', { has: page.locator('.lean-cell', { hasText: `have ${h}` }) })
			.locator('.why code.name');
	await expect(why('f1')).toHaveText(['ne_of_gt', 'succ_lt_succ', 'factorial_pos']);
	await expect(why('h₁')).toHaveText(['dvd_factorial', 'minFac_pos']);
	await expect(why('h₂')).toHaveText(['Nat.dvd_add_iff_right', 'minFac_dvd']);
});

test('in the tutorial a step without a guide’s note reads in at most three lines more than its Lean', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	for (const c of ['a-first-theorem', 'known-and-left-to-prove']) {
		await open(page, `/learn/${c}`);
		const over = await page.evaluate(() => {
			const lh = document.querySelector('.lean-cell .line')!.getBoundingClientRect().height;
			return [...document.querySelectorAll('section.pair')]
				.filter((s) => !s.querySelector('[data-guide]') && s.querySelector('.reading'))
				.map((s) => [
					s.querySelector('.line:not([hidden]) .no')?.textContent,
					(s.querySelector('.reading')!.getBoundingClientRect().height -
						s.querySelector('.lean-cell')!.getBoundingClientRect().height) /
						lh
				])
				.filter(([, d]) => Number(d) > 3);
		});
		expect(over, c).toEqual([]);
	}
});

/** The contrast of two CSS colours (`rgb(…)`), as WCAG reckons it. */
function contrast(a: string, b: string): number {
	const lum = (c: string) => {
		const [r, g, bl] = (c.match(/[\d.]+/gu) ?? []).slice(0, 3).map((x) => {
			const v = Number(x) / 255;
			return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
	};
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

for (const scheme of ['light', 'dark'] as const) {
	test(`a pointed block keeps its reading and its Lean readable, and its cards stand out (${scheme})`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 1440, height: 900 });
		await open(page, '/side/infinitely-many-primes?detail=everything');
		const pair = page.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'have f1' })
		});
		await pair.hover();
		await page.waitForTimeout(250);
		const [ink, bg] = await pair.evaluate((n) => [
			getComputedStyle(n.querySelector('.reading .sentence')!).color,
			getComputedStyle(n).backgroundColor
		]);
		expect(contrast(ink, bg), `${ink} on ${bg}`).toBeGreaterThanOrEqual(7);
		// the quiet words (notes, the Why label, "Known here") hold 7 to 1 on the pointed block and on the page
		const quiet = await pair.evaluate((n) =>
			[...n.querySelectorAll('.note, .why .label, .known-toggle')].map(
				(x) => getComputedStyle(x).color
			)
		);
		expect(quiet.length).toBeGreaterThan(2);
		const paper = await page.evaluate(() => {
			const x = document.createElement('div');
			x.style.background = 'var(--paper)';
			document.body.append(x);
			const c = getComputedStyle(x).backgroundColor;
			x.remove();
			return c;
		});
		for (const q of quiet) {
			expect(contrast(q, bg), `${q} on ${bg}`).toBeGreaterThanOrEqual(7);
			expect(contrast(q, paper), `${q} on ${paper}`).toBeGreaterThanOrEqual(7);
		}
		// "Known here" open: the card is drawn with a hairline, so it does not melt into the tint
		await pair.getByRole('button', { name: 'Known here' }).click();
		const card = pair.locator('.known').last();
		await expect(card).toContainText('What we know');
		await expect(card).toContainText('f1: ');
		const border = await card.evaluate((n) => getComputedStyle(n).borderTopWidth);
		expect(border).toBe('1px');
		// a library name pressed in the Lean opens the same card
		await pair.locator('.p-library[role="button"]', { hasText: 'factorial_pos' }).click();
		const opened = pair.locator('.opened');
		await expect(opened).toContainText('Nat.factorial_pos');
		expect(await opened.evaluate((n) => getComputedStyle(n).borderTopWidth)).toBe('1px');
		// the card's "From Mathlib." holds 7 to 1 on the card
		const [from, cardBg] = await opened.evaluate((n) => [
			getComputedStyle(n.querySelector('.from')!).color,
			getComputedStyle(n).backgroundColor
		]);
		expect(contrast(from, cardBg), `${from} on ${cardBg}`).toBeGreaterThanOrEqual(7);
		// the Lean's comments hold 7 to 1 on the pointed block and on the page
		const doc = page.locator('section.pair', {
			has: page.locator('.lean-cell .p-doc', { hasText: "Euclid's theorem" })
		});
		await doc.hover();
		await page.waitForTimeout(250);
		const [docInk, docBg] = await doc.evaluate((n) => [
			getComputedStyle(n.querySelector('.p-doc')!).color,
			getComputedStyle(n).backgroundColor
		]);
		expect(contrast(docInk, docBg), `${docInk} on ${docBg}`).toBeGreaterThanOrEqual(7);
		expect(contrast(docInk, paper), `${docInk} on ${paper}`).toBeGreaterThanOrEqual(7);
	});
}

test('“Known here” says facts in words and names what the proof is talking about', async ({
	page
}) => {
	await open(page, '/side/infinitely-many-primes?detail=everything');
	const pair = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'have np' })
	});
	await pair.getByRole('button', { name: 'Known here' }).first().click();
	const card = pair.locator('.known').first();
	await expect(card).toContainText('What the proof is talking about');
	await expect(card).toContainText('pp: p is prime');
});

test('the header opens, and each of the three views shows what it says', async ({ page }) => {
	await open(page, '/side/infinitely-many-primes');
	await page.getByRole('button', { name: 'Show these 32 lines' }).click();
	await expect(
		page.locator('.lean-cell .line', { hasText: 'import Mathlib' }).first()
	).toBeVisible();
	for (const [name, lean, reading] of [
		['Reading only', 0, 1],
		['Lean only', 1, 0],
		['Side by side', 1, 1]
	] as const) {
		await page.getByRole('button', { name, exact: true }).click();
		const pair = page.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'have pp' })
		});
		await expect(pair.locator('.lean-cell')).toHaveCount(1);
		expect(await pair.locator('.lean-cell').isVisible()).toBe(!!lean);
		expect(await pair.locator('.reading').first().isVisible()).toBe(!!reading);
	}
});

test('a formula in a sentence is set as the same formula under “Left to prove”', async ({
	page
}) => {
	await open(page, '/side/bertrand?detail=everything');
	const pair = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'theorem real_main_inequality' })
	});
	// both the statement's sentence and "Left to prove" raise the powers
	const raised = pair.locator('.reading .formula.typeset', { has: page.locator('msup') });
	expect(await raised.count()).toBeGreaterThanOrEqual(2);
	const define = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'let f' })
	});
	await expect(define.locator('.reading').first()).toContainText('the function that sends');
});

test('a chapter’s title is the page’s h1 and the document’s title, said once', async ({ page }) => {
	await open(page, '/learn/a-first-theorem');
	await expect(page.locator('h1')).toHaveText('A first theorem');
	await expect(page).toHaveTitle('A first theorem · Learn to read Lean');
	await expect(page.getByText('A first theorem', { exact: true })).toHaveCount(1);
});

test('at 390 px “Known here” ends the head line, not a row of its own', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/side/infinitely-many-primes?detail=everything');
	const head = page
		.locator('section.pair', { has: page.locator('.lean-cell', { hasText: 'have f1' }) })
		.locator('.step-head')
		.first();
	const [b, s] = await Promise.all([
		head.locator('.known-toggle').boundingBox(),
		head.locator('.sentence').last().boundingBox()
	]);
	// the button stands on the sentence's last line
	expect(b!.y + b!.height).toBeLessThanOrEqual(s!.y + s!.height + 2);
});

test('the welcome page: what this is, a small proof side by side, two ways in, the shelf small to large', async ({
	page
}) => {
	const errors = await open(page, '/');
	await expect(page.locator('.lede').first()).toHaveText(/^Lean is a language/u);
	await expect(page.locator('.bar')).toHaveCount(0);
	const example = page.locator('.example');
	await expect(example.locator('.lean-cell', { hasText: 'theorem even_add_even' })).toBeVisible();
	await expect(example.locator('.reading .step-head')).toHaveCount(5);
	await expect(example.locator('[data-moves]')).toHaveCount(1);
	// an example, not a file: no line numbers
	await expect(example.locator('.lean-cell .no')).toHaveCount(0);
	// drawn as a page opens, at "Steps": the theorem's row says more when its "Explain" is pressed
	await expect(example.locator('[data-level]')).toHaveAttribute('data-level', 'steps');
	await expect(example.locator('.reading .note')).toHaveCount(0);
	const theorem = example.locator('.reading').nth(1);
	await expect(theorem).not.toContainText('Left to prove');
	await page.waitForLoadState('networkidle');
	await theorem.getByRole('button', { name: 'Explain this step' }).click();
	await expect(example.locator('.reading .note')).toHaveCount(1); // Even's description; no Lean-word notes
	// what is left to prove, in the theorem's words
	await expect(theorem).toContainText(/Left to prove: a ?\+ ?b is even\./u);
	// the caption says the picture is there, and the Lean is beside the reading
	expect(
		await page.locator('.example > .caption').evaluate((n) => (n as HTMLElement).innerText)
	).toBe(
		'A small proof, as this site shows it. On the left, Lean. On the right, its reading. Where a line has more to say, Explain beside it opens the rest. Under the proof, a picture of how it moves.'
	);
	await expect(page.getByRole('link', { name: /^Learn to read Lean/u })).toHaveAttribute(
		'href',
		/\/learn$/u
	);
	await expect(page.getByRole('link', { name: /^Read a famous proof/u })).toHaveAttribute(
		'href',
		'#proofs'
	);
	const sizes = await page
		.locator('#proofs .size')
		.evaluateAll((els) => els.map((e) => Number((e.textContent ?? '').replace(/\D/gu, ''))));
	expect(sizes.length).toBe(15);
	expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
	await expect(page.locator('#proofs li', { hasText: 'The Infinitude of Primes' })).toContainText(
		'There are infinitely many prime numbers'
	);
	await expect(page.locator('.more .attribution')).toContainText(
		'Jeremy Avigad and Patrick Massot'
	);
	await expect(page.locator('.foot a', { hasText: 'earlier version' })).toHaveAttribute(
		'href',
		/\/old$/u
	);
	expect(errors).toEqual([]);
});

test('the welcome example is drawn when the site is built, and works once the page wakes', async ({
	page
}) => {
	// in the page as sent, before any script runs
	const html = await (await page.request.get('/')).text();
	expect(html).toContain('even_add_even');
	expect(html).toContain('data-moves="Learn.even_add_even"');
	await page.setViewportSize({ width: 390, height: 844 });
	const errors = await open(page, '/');
	const example = page.locator('.example');
	// at 390 the reading is under each line, and the caption says so
	expect(await example.locator('> .caption').evaluate((n) => (n as HTMLElement).innerText)).toBe(
		'A small proof, as this site shows it: each line of Lean, and under it, its reading. Where a line has more to say, Explain under it opens the rest. Under the proof, a picture of how it moves.'
	);
	const pair = example.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'use k + m' })
	});
	await page.waitForLoadState('networkidle');
	await pair.getByRole('button', { name: 'Known here' }).click();
	await expect(pair.locator('.known').first()).toContainText('hk: ');
	expect(errors).toEqual([]);
});

test('at 390 px a sentence’s full stop stays on its last formula’s line, and “Known here” follows it', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/side/sqrt-two-irrational?detail=everything');
	const heads = page
		.locator('section.pair', { has: page.locator('.lean-cell', { hasText: 'rintro ⟨y, hy⟩' }) })
		.locator('.step-head');
	expect(await heads.count()).toBeGreaterThanOrEqual(2);
	for (const head of await heads.all()) {
		// the formula that holds the sentence's end, its stop set in its last stretch (a formula's
		// stop mid-sentence is held the same way), and "Known here" right after the formula
		const holder = head.locator('.math', { has: page.locator('.known-toggle') });
		await expect(holder).toHaveCount(1);
		const tail = holder.locator('.formula .stop');
		await expect(tail).toHaveCount(1);
		await expect(tail).toContainText('.');
		// the full stop does not begin a line of its own ("Known here" may: it moves whole)
		const x = await tail.evaluate((el) => {
			const r = document.createRange();
			const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent!.includes('.'))!;
			r.setStart(t, t.textContent!.indexOf('.'));
			r.setEnd(t, t.textContent!.indexOf('.') + 1);
			return r.getBoundingClientRect().x;
		});
		const s = await head.boundingBox();
		expect(x).toBeGreaterThan(s!.x + 40);
	}
});

test('the earlier site is at /old and says so', async ({ page }) => {
	await open(page, '/old');
	await expect(page.locator('.side-notice')).toContainText(
		'This is the earlier version of the site.'
	);
	await expect(page.locator('.side-notice a')).toHaveAttribute('href', /\/$/u);
});

test('a shelf link opens the page on the theorem it is about, below the bar', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/');
	await page.locator('#proofs a', { hasText: 'Irrationality of' }).first().click();
	const main = page.locator('[id="decl-irrational_sqrt_two"]');
	await expect(main).toBeVisible();
	await page.waitForTimeout(400);
	const [top, bar] = await Promise.all([
		main.evaluate((n) => n.getBoundingClientRect().top),
		page.locator('.bar').evaluate((n) => n.getBoundingClientRect().bottom)
	]);
	// below the bar, in view (the last theorem of a page may not reach the top: the page ends)
	expect(top).toBeGreaterThanOrEqual(bar - 1);
	await expect(main).toBeInViewport();
	expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
	// the page's theorem is marked in the contents list, not named again on a line of its own
	await expect(page.locator('.contents .about')).toHaveCount(0);
	await expect(page.locator('.contents li.main')).toHaveText(
		/^irrational_sqrt_two\s*, this page’s theorem$/u
	);
	await expect(page.locator('.contents li.main a')).toHaveCSS('font-weight', '600');
});

test('the picture of how a proof moves stands after the proof, where it is worth drawing', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/infinitely-many-primes');
	const moves = page.locator('[data-moves="Nat.exists_infinite_primes"]');
	await expect(moves).toHaveCount(1);
	// right after the block of line 44
	const before = await moves.evaluate(
		(n) => n.previousElementSibling?.querySelector('.lean-cell')?.textContent ?? ''
	);
	expect(before).toContain('⟨p, np, pp⟩');
	// pressing a step in the picture brings its block into view, tinted for a moment
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	await moves.getByText('Contradiction', { exact: true }).first().click();
	const block = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'pp.not_dvd_one h₂' })
	});
	await expect(block).toHaveClass(/picked/u);
	await expect(block).toBeInViewport();
	// "Lean only" leaves it out
	await page.getByRole('button', { name: 'Lean only', exact: true }).click();
	await expect(moves).toHaveCount(0);
	await page.getByRole('button', { name: 'Side by side', exact: true }).click();

	await open(page, '/side/bertrand');
	await expect(page.locator('[data-moves="Bertrand.real_main_inequality"]')).toHaveCount(0);
	await open(page, '/learn/known-and-left-to-prove');
	await expect(page.locator('[data-moves="Learn.le_three_steps"]')).toHaveCount(1);
});

test('at 390 px the picture keeps to two columns: Euclid has one, Bertrand’s main theorem none', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/side/infinitely-many-primes');
	await expect(page.locator('[data-moves="Nat.exists_infinite_primes"]')).toHaveCount(1);
	const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
	expect(sw).toBeLessThanOrEqual(w);
	await open(page, '/side/bertrand');
	await expect(page.locator('.lean-cell').first()).toBeVisible();
	await expect(page.locator('[data-moves="Nat.exists_prime_lt_and_le_two_mul"]')).toHaveCount(0);
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(page.locator('[data-moves="Nat.exists_prime_lt_and_le_two_mul"]')).toHaveCount(1);
});

test('at 390 px the bar is one row; its settings open under it and change the page', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/side/sqrt-two-irrational');
	await page.mouse.wheel(0, 1500);
	await page.waitForTimeout(300);
	const bar = page.locator('.bar');
	expect(await bar.evaluate((n) => n.getBoundingClientRect().height)).toBeLessThanOrEqual(56);
	expect(await bar.evaluate((n) => n.getBoundingClientRect().top)).toBe(0);
	await expect(page.getByRole('group', { name: 'View' })).toBeHidden();
	const button = page.getByRole('button', { name: /^Reading settings, hidden/u });
	await button.click();
	await expect(page.getByRole('button', { name: /^Reading settings, shown/u })).toHaveAttribute(
		'aria-expanded',
		'true'
	);
	for (const g of ['View', 'Detail', 'Symbols', 'Theme'])
		await expect(page.getByRole('group', { name: g })).toBeVisible();
	// a setting changed in it changes the page
	await page.getByRole('button', { name: 'Lean only', exact: true }).click();
	await expect(page.locator('.reading').first()).toBeHidden();
	// the bar keeps its height: the panel lies over the page
	expect(await bar.evaluate((n) => n.getBoundingClientRect().height)).toBeLessThanOrEqual(56);
	// closed by Escape, by a press outside it, and by the same button
	await page.keyboard.press('Escape');
	await expect(page.getByRole('group', { name: 'View' })).toBeHidden();
	await page.getByRole('button', { name: /^Reading settings/u }).click();
	await page.mouse.click(200, 700);
	await expect(page.getByRole('group', { name: 'View' })).toBeHidden();
	await page.getByRole('button', { name: /^Reading settings/u }).click();
	await page.getByRole('button', { name: 'Side by side', exact: true }).click();
	await expect(page.locator('.reading').first()).toBeVisible();
	await page.getByRole('button', { name: /^Reading settings/u }).click();
	await expect(page.getByRole('group', { name: 'View' })).toBeHidden();
	// a theorem's anchor still stops under the bar
	await open(page, '/side/sqrt-two-irrational#decl-irrational_sqrt_two');
	const main = page.locator('[id="decl-irrational_sqrt_two"]');
	await expect(main).toBeInViewport();
	await page.waitForTimeout(400);
	const [top, barBottom] = await Promise.all([
		main.evaluate((n) => n.getBoundingClientRect().top),
		bar.evaluate((n) => n.getBoundingClientRect().bottom)
	]);
	expect(top).toBeGreaterThanOrEqual(barBottom - 1);
});

test('a page’s second picture says only that it is the same kind as the first', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/bertrand');
	const moves = page.locator('[data-moves]');
	await expect(moves.first()).toBeVisible();
	const n = await moves.count();
	await expect(moves.first().locator('.caption')).toContainText('Read from top to bottom');
	for (let i = 1; i < n; i++)
		await expect(moves.nth(i).locator('.caption')).toHaveText(
			/^The same kind of picture as above/u
		);
});

test('a “not” is said in words when typeset and as Lean writes it as typed; one introduction per file', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/learn-facts-along-the-way');
	const st = page
		.locator('section.pair', {
			has: page.locator('.lean-cell', { hasText: 'theorem not_five_lt' })
		})
		.locator('.reading')
		.first();
	await expect(st).toContainText(/if a ?< ?3 \(h₁\), then 5 ?< ?a does not hold\./u);
	await page.getByRole('button', { name: 'As typed', exact: true }).click();
	await expect(st).toContainText('¬');
	await expect(st).not.toContainText('does not hold');
	await page.getByRole('button', { name: 'Typeset', exact: true }).click();
	// only the file's first module doc is its introduction (here in the folded header, not shown)
	const who = page.locator('.prose-row .who');
	expect(await who.count()).toBeGreaterThan(1);
	await expect(who.filter({ hasText: 'The author’s introduction to the file' })).toHaveCount(0);
	await expect(who.filter({ hasText: 'The author’s words' })).toHaveCount(await who.count());
});

test('“Known here” and the full stop come after the whole formula, never inside it', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	for (const url of [
		'/side/infinitely-many-primes',
		'/side/sqrt-two-irrational',
		'/side/learn-the-words-of-logic',
		'/side/learn-euclid-line-by-line',
		'/learn/known-and-left-to-prove'
	]) {
		await open(page, `${url}?detail=everything`);
		await page.waitForTimeout(300);
		const bad = await page.evaluate(() =>
			[...document.querySelectorAll('.formula .stop')].flatMap((t) => {
				const f = t.closest('.formula');
				const all = (f?.textContent ?? '').replace(/\s+/gu, '');
				const tail = (t.textContent ?? '').replace(/\s+/gu, '');
				return all.endsWith(tail) ? [] : [all];
			})
		);
		expect(bad, url).toEqual([]);
		// "Known here" is the sentence's: after the whole formula. Where the sentence ends in
		// the formula it stands in the formula's stop, beside the full stop, so that no line
		// begins with it (round 10), and the stop is the formula's end (above)
		await expect(page.locator('.formula .known-toggle:not(.stop .known-toggle)')).toHaveCount(0);
	}
	// (the address's level is for its page only: each page here asks for it)
	await open(page, '/side/infinitely-many-primes?detail=everything');
	const define = page
		.locator('section.pair', { has: page.locator('.lean-cell', { hasText: 'let p := minFac' }) })
		.locator('.step-head')
		.first();
	await expect(define).toContainText(/minFac ?\(n ?! ?\+ ?1\)\.\s*Known here/u);
	await open(page, '/side/learn-euclid-line-by-line?detail=everything');
	const ten = page
		.locator('section.pair', { has: page.locator('.lean-cell .no', { hasText: /^92$/u }) })
		.locator('.step-head')
		.first();
	await expect(ten).toContainText(/minFac ?\(n ?! ?\+ ?1\)\.\s*Known here/u);
});

test('round 6, part B: a guide’s “line 135” goes to the line; Why shows up to six; one typesetter', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/sqrt-two-irrational?detail=everything');
	const link = page.locator('[data-guide] a.line-link', { hasText: 'Line 135' }).first();
	await expect(link).toHaveAttribute('href', '#L135');
	await link.click();
	await expect(page.locator('#L135')).toBeInViewport();
	// a Why list of up to six facts shows them all
	const why = page.locator('section.pair', {
		has: page.locator('.lean-cell .no', { hasText: /^128$/u })
	});
	await expect(why.locator('.why button.more')).toHaveCount(0);
	// a product is drawn as · and a difference with − in the Why line as in the Theorem line
	await open(page, '/side/learn-the-library?detail=everything');
	const mul = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'guess_three' })
	});
	await expect(mul.locator('.why mo', { hasText: '·' })).toHaveCount(1);
	await expect(mul.locator('.why mo', { hasText: '*' })).toHaveCount(0);
	const sub = page.locator('section.pair', {
		has: page.locator('.lean-cell', { hasText: 'sub_self_use' })
	});
	await expect(sub.locator('mo', { hasText: '−' })).not.toHaveCount(0);
	// that it stops at 0 is said once a page, where a subtraction of natural numbers is first met
	await expect(page.locator('.note', { hasText: 'but it stops at 0' })).toHaveCount(1);
});

test('the picture names an “or”’s cases as the reading does, their facts in the cases’ order', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/side/learn-the-words-of-logic');
	const pic = page.locator('[data-moves$="le_of_lt_or_eq"]');
	await expect(pic).toContainText('First case');
	await expect(pic).toContainText('Second case');
	await expect(pic).not.toContainText('inl');
	const text = (await pic.innerText()).replace(/\s+/gu, '');
	expect(text.indexOf('h₁')).toBeLessThan(text.indexOf('h₂'));
});

test('a guide’s link to a line inside a folded part unfolds the part, then goes to the line', async ({
	page
}) => {
	for (const [url, n] of [
		['/side/vitali', 62],
		['/side/fermat-little', 543]
	] as const) {
		await open(page, url);
		const line = page.locator(`#L${n}`);
		await expect(line).toHaveCount(0);
		await page.locator(`a.line-link[href="#L${n}"]`).first().click();
		await expect(line).toBeVisible();
		await expect(line).toBeInViewport();
		expect(new URL(page.url()).hash).toBe(`#L${n}`);
	}
});
