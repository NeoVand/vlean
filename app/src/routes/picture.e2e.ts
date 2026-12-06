/**
 * "Lean and picture" (a trial, `?view=picture`): beside each block of a proof's Lean
 * stands its row of the picture, level with it. On Euclid, √2 and Bertrand at 1440 px:
 * every block of a proof with steps has a row of the picture beside it, beginning level
 * with the block's first line; the lines between rows are drawn; nothing passes the
 * window's edge.
 */
import { expect, test } from '@playwright/test';
import { settled } from './past-edge';

for (const f of ['infinitely-many-primes', 'sqrt-two-irrational', 'bertrand'])
	test(`/side/${f} in "Lean and picture": a row of the picture beside each step's Lean`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		await expect(page.getByRole('button', { name: 'Lean and picture' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		const found = await page.evaluate(() => {
			const out: string[] = [];
			let beside = 0;
			for (const pair of document.querySelectorAll<HTMLElement>('.pair:has(.pic-cell)')) {
				if (pair.dataset.kind === 'statement') continue;
				const lean = pair.querySelector('.lean-cell')!.getBoundingClientRect();
				const row = pair.querySelector('.prow');
				if (!row) {
					// a block with no step (a `·` alone, a closing line) has no row
					continue;
				}
				beside++;
				const r = row.getBoundingClientRect();
				if (Math.abs(r.top - lean.top) > 12)
					out.push(`line ${pair.dataset.from}: its row ${Math.round(r.top - lean.top)} px off`);
			}
			const wide = document.documentElement.scrollWidth > document.documentElement.clientWidth;
			return {
				out,
				beside,
				lines: document.querySelectorAll('.pic-lines path.use').length,
				heads: document.querySelectorAll('[data-pic-head]').length,
				wide
			};
		});
		expect(found.beside).toBeGreaterThan(5);
		expect(found.heads).toBeGreaterThan(0);
		expect(found.lines).toBeGreaterThan(0);
		expect(found.wide).toBe(false);
		expect(found.out, found.out.join('\n')).toEqual([]);
	});

test('in "Lean and picture" the first proof of a page has a key: one sentence, and a sample of each mark the page draws', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	// every picture ends in "Nothing left": its tick is always said, first
	const done =
		'Nothing is left to prove in this part: it is done. A tick in the corner of a box says the same Lean line that wrote the box proved it.';
	for (const [f, words] of [
		['infinitely-many-primes', [done, 'Fact used here', 'Claim proved', 'Goes next', 'Came here']],
		['sqrt-two-irrational', [done, 'Fact used here', 'Part waiting', 'Goes next', 'Came here']],
		['bertrand', [done, 'Fact used here', 'Claim proved', 'Part waiting', 'Goes next', 'Came here']]
	] as const) {
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		const key = page.locator('[data-pic-caption]');
		await expect(key).toHaveCount(1);
		await expect(key).toContainText('Beside each step');
		const said = await key.locator('li > span:last-child').allInnerTexts();
		expect(
			said.map((x) => x.trim()),
			f
		).toEqual(words);
		// the samples are drawn as the picture draws them: the whole sample under its mark
		// (in one run or in several, as a formula is cut for breaking)
		for (const [word, how] of [
			['Goes next', 'went'],
			['Came here', 'came']
		] as const)
			if ((words as readonly string[]).includes(word))
				expect(
					await key.locator('li', { hasText: word }).evaluate((li, how) => {
						const sample = li.querySelector('.formula')!;
						const marked = [...sample.querySelectorAll(`[data-how="${how}"]`)]
							.map((e) => e.textContent)
							.join('');
						return [sample.textContent.replace(/\s+/gu, ''), marked.replace(/\s+/gu, '')];
					}, how),
					`${f}: the sample of "${word}"`
				).toEqual(['x+1', 'x+1']);
	}
});

test('"Nothing left" is a mark on the step word’s line, as tall as it; a box closed on its own line has the tick instead: Bertrand, lines 96 to 99', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/bertrand?view=picture&detail=steps');
	await settled(page, 30_000);
	const found = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('section.pair')]
			.filter((sec) => +(sec.dataset.from ?? 0) >= 94 && +(sec.dataset.from ?? 0) <= 101)
			.flatMap((sec) => {
				const lean = sec.querySelector('.lean-cell')!.getBoundingClientRect();
				return [...sec.querySelectorAll('.prow')].map((row) => {
					const words = row.querySelector('.words')!.getBoundingClientRect();
					const mark = row.querySelector('.pl > .done > span')?.getBoundingClientRect();
					return {
						from: sec.dataset.from,
						ticks: row.querySelectorAll('.pl .pbox .tick[data-pid]').length,
						marks: row.querySelectorAll('.pl > .done').length,
						boxes: row.querySelectorAll('.pbox').length,
						// the mark's words level with the step's words
						off: mark ? Math.abs(mark.top - words.top) : null,
						row: row.getBoundingClientRect(),
						lean,
						oneLine: words.height < 20
					};
				});
			})
	);
	// line 96 (`rfl`): the mark alone; its row is no taller than its Lean line, and begins at its top
	const alone = found.filter((r) => r.marks && !r.boxes && r.oneLine);
	expect(alone.map((r) => r.from)).toContain('96');
	for (const r of alone) {
		expect(r.off, `line ${r.from}`).toBeLessThan(1);
		expect(Math.abs(r.row.top - r.lean.top), `line ${r.from}`).toBeLessThan(1);
		expect(r.row.height, `line ${r.from}`).toBeLessThanOrEqual(r.lean.height + 0.5);
	}
	// line 99: "Part 2 of 2" is drawn and closed by the same `exact`: a tick in its box, no second mark
	expect(found.some((r) => r.ticks === 1 && r.marks === 0)).toBe(true);
	// no box is drawn for "Nothing left" anywhere on the page
	expect(await page.locator('.pbox.done').count()).toBe(0);
});

test('at "Steps" a small check inside a term is no row of the picture, and the reading still says it: Bertrand, line 98', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	const line = page.locator('section.pair[data-from="98"]');
	// the picture: one row, the `refine`, which says it holds two checks
	await page.goto('/side/bertrand?view=picture&detail=steps');
	await settled(page, 30_000);
	await expect(line.locator('.prow')).toHaveCount(1);
	await expect(line.locator('.prow .words')).toHaveText(
		/Conclusion\s*with two small checks by Lean/u
	);
	// at "Steps and reasons" each check has its row again
	await page.goto('/side/bertrand?view=picture&detail=reasons');
	await settled(page, 30_000);
	await expect(line.locator('.prow')).toHaveCount(3);
	await expect(line.locator('.checks')).toHaveCount(0);
	// "Side by side" at "Steps": the reading's sentence for the two checks stands as before
	await page.goto('/side/bertrand?view=side&detail=steps');
	await settled(page, 30_000);
	await expect(line).toContainText('Lean checks');
	await expect(line).toContainText('by calculation (norm_num1)');
});

test('a `suffices` supposes inside its claim what it leaves to prove, and proves nothing at the claim’s end: Bertrand, lines 100 to 103', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/bertrand?view=picture&detail=steps');
	await settled(page, 30_000);
	const line = (n: number) => page.locator(`section.pair[data-from="${n}"]`);
	const exists = /∃\s*x1\s*x2/u;
	// line 100: the ∃ is what is left; beside it the claim f x ≤ 0, under no name
	const suff = line(100);
	await expect(suff.locator('.pl .pbox.goal')).toContainText(exists);
	await expect(suff.locator('.pl .pbox.claim')).toHaveCount(1);
	await expect(suff.locator('.pl .pbox.claim')).not.toContainText('this');
	// the ∃ is known there, supposed, not proved
	const known = suff.locator('.pk .pbox', { hasText: exists });
	await expect(known).toHaveCount(1);
	await expect(known.locator('.note')).toHaveText('Supposed here, to prove the claim beside it.');
	// line 102 closes the claim and makes nothing known; nothing on the page says the ∃ is proved
	await expect(line(102).locator('.pk .pbox')).toHaveCount(0);
	await expect(
		page.locator('.pk .pbox', { hasText: exists }).filter({ hasText: 'Proved here' })
	).toHaveCount(0);
});

test('at "Steps" a step that changes only a piece of the statement is drawn by its word alone, and the key says so; "Steps and reasons" draws the statement after every step: Bertrand', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	const key = page.locator('[data-pic-caption]');
	await page.goto('/side/bertrand?view=picture&detail=steps');
	await settled(page, 30_000);
	await expect(key).toContainText(
		'At “Steps”, a step that changes only a piece of the statement, or leaves it as it was, is drawn by its word alone'
	);
	// line 94, `rw [← mul_lt_mul_iff_right₀ …]`, changes a piece of the statement: its word, no box
	const line = page.locator('section.pair[data-from="94"]');
	await expect(line.locator('.prow .words')).toHaveCount(1);
	await expect(line.locator('.pl .pbox')).toHaveCount(0);
	await page.goto('/side/bertrand?view=picture&detail=reasons');
	await settled(page, 30_000);
	await expect(key).not.toContainText('At “Steps”');
	await expect(line.locator('.pl .pbox.goal')).toHaveCount(1);
});

test('in "Lean and picture" a definition is not drawn as a proof', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/learn-induction?view=picture');
	await settled(page, 30_000);
	// `def sumTo : ℕ → ℕ`: nothing is "left to prove" in it
	const def = page.locator('[id="decl-Learn.sumTo"]');
	await expect(def).toHaveCount(1);
	await expect(def.locator('[data-pic-head]')).toHaveCount(0);
	await expect(def).toContainText('Definition.');
	// the page's theorems are drawn
	expect(await page.locator('[data-pic-head]').count()).toBeGreaterThan(0);
});

test('in "Lean and picture" a step that changes part of a formula is drawn on it, and the key shows the marks only there', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	// √2: `rintro ⟨q', rfl⟩` turns `hq : 0 ≤ q` into `hq : 0 ≤ q' * q'`
	await page.goto('/side/sqrt-two-irrational?view=picture');
	await settled(page, 30_000);
	const found = await page.evaluate(() => {
		const boxes = [...document.querySelectorAll<HTMLElement>('.pbox')].filter((b) =>
			b.querySelector('[data-how]')
		);
		const at = () =>
			boxes.map((b) =>
				[...b.querySelectorAll('.text :is(mi, mo, mn)')].map((e) => e.getBoundingClientRect().left)
			);
		const texts = [...document.querySelectorAll('.pbox [data-how]')].map((e) =>
			(e.textContent ?? '').replace(/\s+/gu, '')
		);
		// a mark takes no room: with the marks taken off, no glyph moves
		const before = at();
		for (const e of document.querySelectorAll('.pbox [data-how]')) {
			e.removeAttribute('data-how');
			e.classList.remove('tint');
		}
		const moved = at().flatMap((xs, i) =>
			xs.flatMap((x, j) => (Math.abs(x - before[i][j]) > 0.3 ? [boxes[i].textContent] : []))
		);
		return { texts, moved };
	});
	expect(found.texts).toContain('q');
	expect(found.moved).toEqual([]);
	// `refine Iff.not` then `constructor`: of `A ↔ B`, only the sign went, and `A → B` came
	expect(found.texts).toContain('↔');
	await expect(page.locator('[data-pic-caption]')).toContainText('Goes next');
	// a page says what the marks are exactly when it draws one
	for (const f of ['infinitely-many-primes', 'learn-induction']) {
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		const drawn = await page.locator('.pbox [data-how]').count();
		const said = (await page.locator('[data-pic-caption]').first().textContent()) ?? '';
		expect(said.includes('Came here') || said.includes('Goes next'), f).toBe(drawn > 0);
	}
});

test('at "Steps and reasons" a row of the picture shows the step\'s reason, not its whole sentence; a long one runs under the right lane, clear of every box', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/infinitely-many-primes?view=picture&detail=reasons');
	await settled(page, 30_000);
	const said = await page.evaluate(() => {
		const rows = [...document.querySelectorAll('.prow')].slice(0, 12);
		const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/gu, ' ').trim();
		const boxes = [...document.querySelectorAll('.pbox')].map((b) => b.getBoundingClientRect());
		const hit = [...document.querySelectorAll('.prow .sentence.wide')].filter((s) => {
			const r = s.getBoundingClientRect();
			return boxes.some(
				(b) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top
			);
		});
		return {
			words: rows.map(
				(r) => `${text(r.querySelector('.words'))}: ${text(r.querySelector('.sentence'))}`
			),
			wide: document.querySelectorAll('.prow .sentence.wide').length,
			hit: hit.map(text)
		};
	});
	// Euclid's reasons, as the reader's builder pins them (reading/reason.spec.ts)
	expect(said.words).toContain('Fact: By ne_of_gt, succ_lt_succ and factorial_pos.');
	expect(said.words).toContain('Claim: By le_of_not_ge, it is enough to show that p≤n cannot be.');
	expect(said.words).toContain('Choose: p, with np and pp.');
	// where the boxes say all of it, nothing under the word
	expect(said.words.filter((w) => w.startsWith('Define') || w.startsWith('Suppose'))).toEqual([
		'Define: ',
		'Suppose: '
	]);
	expect(said.wide).toBeGreaterThan(0);
	expect(said.hit).toEqual([]);
});

test('a proof written as one term has its step in the picture: √2, line 136', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/sqrt-two-irrational?view=picture&detail=reasons');
	await settled(page, 30_000);
	const pair = page.locator('#decl-Nat\\.Prime\\.irrational_sqrt');
	const rows = pair.locator('.prow');
	await expect(rows).toHaveCount(2);
	const step = rows.nth(1);
	await expect(step.locator('.words')).toHaveText('Conclusion');
	await expect(step.locator('.pl')).toContainText('Nothing left');
	await expect(step.locator('.sentence')).toContainText('irrational_sqrt_natCast_iff');
	// the fact it uses, `hp`, has its line to the step: a line that turns off at the step's icon
	const reached = await page.evaluate(() => {
		const icon = document
			.querySelector('[data-pstep="Nat.Prime.irrational_sqrt|0"]')!
			.getBoundingClientRect();
		const y = (icon.top + icon.bottom) / 2;
		return [...document.querySelectorAll<SVGPathElement>('.pic-lines path.use')].some((p) => {
			const svg = p.ownerSVGElement!.getBoundingClientRect();
			const b = p.getBBox();
			const bottom = svg.top + b.y + b.height;
			const right = svg.left + b.x + b.width;
			return Math.abs(bottom - y) < 8 && Math.abs(right - icon.left) < 30;
		});
	});
	expect(reached, 'a line from hp to the step').toBe(true);
	// and the sentence is not said again above the lanes
	await expect(pair.locator('.read-cell > .reading .head', { hasText: 'Conclusion.' })).toHaveCount(
		0
	);
});

for (const f of ['infinitely-many-primes', 'sqrt-two-irrational', 'bertrand', 'konigsberg'])
	test(`/side/${f} in "Lean and picture": no picture is a start with no step under it`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/side/${f}?view=picture`);
		await settled(page, 30_000);
		const empty = await page.evaluate(() =>
			[
				...document.querySelectorAll<HTMLElement>(
					'section.pair[data-kind="statement"]:has(.pic-cell)'
				)
			]
				.map((s) => s.id.replace(/^decl-/u, ''))
				.filter((d) => !document.querySelector(`[data-pstep^="${CSS.escape(d)}|"]`))
		);
		expect(empty).toEqual([]);
	});

for (const width of [1440, 1024]) {
	for (const f of ['bertrand', 'sensitivity']) {
		test(`the lanes’ headings stand over their lanes, and the lane of what is left to prove is the widest: ${f} at ${width}`, async ({
			page
		}) => {
			// One heavy page per test: its time-out is its own settling wait and the
			// measuring after it, not four pages' sum under the default 30 s.
			test.setTimeout(90_000);
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/side/${f}?view=picture&detail=steps`);
			await settled(page, 60_000);
			const found = await page.evaluate(() =>
				[...document.querySelectorAll('[data-pic-head]')].map((head) => {
					const decl = head.closest('[id^="decl-"]')!;
					const row = decl.querySelector('.prow:not(.start)') ?? decl.querySelector('.prow')!;
					const lanes = ['.pk', '.ps', '.pl'].map((s) =>
						row.querySelector(s)!.getBoundingClientRect()
					);
					const heads = [...head.children].map((h) => h.getBoundingClientRect());
					return {
						decl: decl.id,
						off: Math.max(...lanes.map((l, i) => Math.abs(l.left - heads[i].left))),
						known: lanes[0].width,
						left: lanes[2].width
					};
				})
			);
			expect(found.length, `${f} at ${width}`).toBeGreaterThan(0);
			for (const x of found) {
				expect(x.off, `${x.decl} at ${width}`).toBeLessThan(1);
				expect(x.left, `${x.decl} at ${width}`).toBeGreaterThan(x.known);
			}
		});
	}
}

test('the facts one step makes known stand in one card, a line each, objects of one type on one line, and each line reaches the card’s edge, where its track leaves: Bertrand, line 101', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/side/bertrand?view=picture&detail=steps');
	await settled(page, 30_000);
	// `obtain ⟨x1, x2, h1, h2, h0, h3, h4⟩ := this`: x1 and x2 are reals no step names
	const known = page.locator('section.pair[data-from="101"] .pk');
	await expect(known.locator('.pbox')).toHaveCount(1);
	const card = known.locator('.pbox.card');
	await expect(card.locator('.fline.object')).toHaveCount(1);
	await expect(card.locator('.fline.object .name')).toHaveText('x1 x2');
	await expect(card.locator('.fline.fact')).toHaveCount(5);
	await expect(card.locator('.fline').first()).toHaveClass(/object/u);
	// on the whole page: every line of a card ends at the card's right edge, and nothing
	// stands to the right of a card. A line ends where the card's border begins, so it is
	// measured against the border's inner edge: against the outer one it is a whole border
	// away, and an engine that rounds otherwise (Firefox) calls that a hair more than one.
	const off = await page.evaluate(() => {
		const out: string[] = [];
		for (const c of document.querySelectorAll('.pk > .pbox.card')) {
			const r = c.getBoundingClientRect();
			const inner = r.right - parseFloat(getComputedStyle(c).borderRightWidth);
			for (const l of c.querySelectorAll('.fline')) {
				const by = l.getBoundingClientRect().right - inner;
				if (Math.abs(by) > 0.5)
					out.push(`line ${l.getAttribute('data-pid')}: ${by.toFixed(3)} px past the border`);
			}
			for (const o of c.parentElement!.querySelectorAll(':scope > .pbox'))
				if (o !== c && o.getBoundingClientRect().left >= r.right - 1)
					out.push(`beside ${o.getAttribute('data-pid')}`);
		}
		return out;
	});
	expect(off).toEqual([]);
});

for (const width of [1440, 1024]) {
	test(`a Lean name in a step's word is not broken inside when it fits the lane on its own, and a longer one breaks at a dot before an underscore: Bertrand at ${width}`, async ({
		page
	}) => {
		test.setTimeout(90_000);
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/side/bertrand?view=picture&detail=steps');
		await settled(page, 60_000);
		const found = await page.evaluate(() =>
			[...document.querySelectorAll('[data-pwords] code.name')].map((code) => {
				const words = code.closest('[data-pwords]')!;
				const room =
					words.parentElement!.getBoundingClientRect().right - words.getBoundingClientRect().left;
				/** Each character of the name, with the line it stands on. */
				const chars: { c: string; line: number; part: number; w: number }[] = [];
				const r = document.createRange();
				[...code.querySelectorAll('.part')].forEach((part, p) => {
					const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
					for (let t; (t = walk.nextNode() as Text | null);)
						for (let i = 0; i < t.data.length; i++) {
							r.setStart(t, i);
							r.setEnd(t, i + 1);
							const box = r.getBoundingClientRect();
							chars.push({ c: t.data[i], line: Math.round(box.bottom), part: p, w: box.width });
						}
				});
				const width = (el: Element) => {
					r.selectNodeContents(el);
					return [...r.getClientRects()].reduce((w, x) => w + x.width, 0);
				};
				const parts = [...code.querySelectorAll('.part')].map(width);
				/** The width of the piece a break falls in, between `.` and `_` marks: only a piece longer than the lane breaks anywhere. */
				const piece = (at: number) => {
					let a = at;
					while (a > 0 && !'._'.includes(chars[a - 1].c)) a--;
					let b = at;
					while (b < chars.length - 1 && !'._'.includes(chars[b].c)) b++;
					return chars.slice(a, b + 1).reduce((w, x) => w + x.w, 0);
				};
				const all = parts.reduce((a, b) => a + b, 0);
				const breaks = chars.flatMap((x, i) =>
					i && chars[i - 1].line !== x.line ? [{ after: chars[i - 1], at: i }] : []
				);
				return {
					name: code.textContent,
					fits: all <= room + 0.5,
					bad: breaks
						.filter(
							(b) =>
								!(
									b.after.c === '.' ||
									(b.after.c === '_' && parts[b.after.part] > room + 0.5) ||
									piece(b.at) > room + 0.5
								)
						)
						.map((b) => code.textContent.slice(0, b.at) + ' / ' + code.textContent.slice(b.at)),
					broken: breaks.length
				};
			})
		);
		expect(found.length).toBeGreaterThan(10);
		for (const x of found) {
			if (x.fits) expect(x.broken, `${x.name} fits the lane`).toBe(0);
			expect(x.bad, x.name).toEqual([]);
		}
		// what the owner saw: "By Finset.prod_ / subset" (line 149), "Lean checks (norm_ / num1)"
		const name = (t: string) => found.filter((x) => x.name === t);
		expect(name('Finset.prod_subset').length).toBeGreaterThan(0);
		expect(name('norm_num1').every((x) => x.broken === 0)).toBe(true);
	});
}
