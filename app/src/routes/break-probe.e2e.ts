/**
 * A measurement, not a guard: which form of line break inside a typeset formula
 * each engine honours. Firefox has never wrapped a typeset formula (GitHub's
 * first run already had the welcome page 391 px wide at 390), Safari's engine
 * needed a form of its own, and only Chromium runs on the machine the reader is
 * built on. So the forms are tried on a real formula of a real page, in every
 * engine GitHub runs, and the result is printed to the log.
 *
 * A copy of the formula is set in a box 200 px wide, and again in one 120 px
 * wide, where the breaks nested inside brackets are needed too. Each form
 * replaces every break mark of the copy, and some also change which of the
 * formula's boxes may wrap, or rebuild it to the structure where every stretch
 * between two marks is a no-wrap box of its own. For each form and box the log
 * gives the lines the formula takes, how far it reaches past its box, and the
 * unwanted breaks: two pieces of the formula with no mark between them that end
 * on different lines (a line that begins with `)`, a sign parted from its word).
 * A good form takes two lines or more and has no unwanted break, in every engine.
 *
 * Nothing is asserted beyond the copy being there: the reading of the table is
 * done by a person, and the form chosen from it gets a guard of its own.
 */
import { expect, test } from '@playwright/test';

test('measure: the forms of a break inside a typeset formula, in this engine', async ({
	page,
	browserName
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/learn/why-lean');
	await expect(page.locator('main .formula.typeset').first()).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(600);

	const table = await page.evaluate(() => {
		const ZW = '​';
		/**
		 * Which boxes of the copy may wrap:
		 * - `page`: as the page sets them (the formula, `.pc`, `.u` and `.gl` do not wrap);
		 * - `u`: only `.u` wraps; `pcu`: `.pc` and `.u` wrap, the formula does not;
		 * - `all`: the formula, `.pc` and `.u` wrap (a line may then end where no mark stands);
		 * - `target`: every box that holds a mark wraps, every box that holds none does not, and in
		 *   a box that wraps each stretch between two marks is put in a no-wrap span of its own;
		 * - `hoist`: as `target`, after each mark at the very start or end of a box is moved out of
		 *   it, to the level where it parts the two pieces beside it;
		 * - `control`: the page's boxes and marks, and a forced line break (`<br>`) between the first
		 *   two pieces with no mark between them: it must count one unwanted break, which shows that
		 *   such breaks are counted.
		 */
		type Wrap = 'page' | 'u' | 'pcu' | 'all' | 'target' | 'hoist' | 'control';
		/** Each form: what stands at a break mark, as markup (`null`: the page's own marks), and the wrap. */
		const forms: [string, string | null, Wrap][] = [
			['as the page has it: <wbr> + span.wb (two zero-width spaces, generated)', null, 'page'],
			['<wbr> alone, under nowrap', '<wbr>', 'page'],
			[
				'span.wb alone (two generated zero-width spaces, white-space normal)',
				'<span class="wb"></span>',
				'page'
			],
			['a zero-width space as text, under nowrap', ZW, 'page'],
			[
				'span normal > one zero-width space',
				`<span style="white-space:normal">${ZW}</span>`,
				'page'
			],
			[
				'span normal > two zero-width spaces',
				`<span style="white-space:normal">${ZW}${ZW}</span>`,
				'page'
			],
			['span normal > <wbr>', '<span style="white-space:normal"><wbr></span>', 'page'],
			[
				'span normal > a space (reference: it has width)',
				'<span style="white-space:normal"> </span>',
				'page'
			],
			['only .u wraps, <wbr>', '<wbr>', 'u'],
			['only .u wraps, page marks', null, 'u'],
			['.pc and .u wrap (the formula not), <wbr>', '<wbr>', 'pcu'],
			['.pc and .u wrap (the formula not), page marks', null, 'pcu'],
			['the formula, .pc and .u wrap, <wbr>', '<wbr>', 'all'],
			['the formula, .pc and .u wrap, zero-width space as text', ZW, 'all'],
			['the formula, .pc and .u wrap, page marks', null, 'all'],
			['TARGET: stretches in no-wrap spans, boxes with marks wrap, <wbr>', '<wbr>', 'target'],
			['TARGET, zero-width space as text', ZW, 'target'],
			['TARGET, page marks (<wbr> + span.wb)', null, 'target'],
			['TARGET, span.wb alone', '<span class="wb"></span>', 'target'],
			['HOIST: TARGET with marks moved out to where they part, <wbr>', '<wbr>', 'hoist'],
			['HOIST, zero-width space as text', ZW, 'hoist'],
			['HOIST, page marks (<wbr> + span.wb)', null, 'hoist'],
			[
				'CONTROL: a forced break where no mark stands (one unwanted break expected)',
				null,
				'control'
			],
			[
				'the formula, .pc and .u wrap, no mark at all (does the engine break between pieces?)',
				'',
				'all'
			]
		];

		const isMark = (n: Node) =>
			n instanceof Element && (n.localName === 'wbr' || n.classList.contains('wb'));
		/** A node that counts in the formula's order: a piece of it (`math`), a mark, or a box holding one. */
		const counts = (n: Node): boolean =>
			n instanceof Element
				? n.localName === 'math' || isMark(n) || [...n.childNodes].some(counts)
				: n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '';
		/** The first (or last) piece or mark inside a node, in the formula's order. */
		function edge(n: Node, last: boolean): Node | null {
			if (!(n instanceof Element) || n.localName === 'math' || isMark(n)) return n;
			const kids = [...n.childNodes].filter(counts);
			const k = last ? kids.at(-1) : kids[0];
			return k ? edge(k, last) : null;
		}
		const holdsMark = (e: Element) => !!e.querySelector('wbr, .wb');

		/** Moves each mark at the very start or end of a box out of it, as far as it goes. */
		function hoist(root: HTMLElement) {
			for (let moved = true; moved;) {
				moved = false;
				for (const m of [...root.querySelectorAll('wbr, .wb')]) {
					const box = m.parentElement!;
					if (box === root) continue;
					const kids = [...box.childNodes].filter(counts);
					if (kids[0] === m) box.before(m);
					else if (kids.at(-1) === m) box.after(m);
					else continue;
					moved = true;
				}
			}
			// two marks side by side are one place: the `<wbr>` and the span beside it stay as a pair
			for (const m of [...root.querySelectorAll('wbr')]) {
				let n = m.nextSibling;
				while (n && !counts(n)) n = n.nextSibling;
				if (n instanceof Element && n.localName === 'wbr') m.remove();
			}
		}

		/** The target structure: boxes with marks wrap, and each stretch between marks is a no-wrap span. */
		function rebuild(e: HTMLElement) {
			if (!holdsMark(e)) {
				e.style.whiteSpace = 'nowrap';
				return;
			}
			e.style.whiteSpace = 'normal';
			const kids = [...e.childNodes];
			const groups: Node[][] = [[]];
			for (let i = 0; i < kids.length; i++) {
				const k = kids[i];
				if (isMark(k)) {
					groups.push([k], []);
					continue;
				}
				const cur = groups.at(-1)!;
				const before = cur.filter(counts).at(-1);
				// a mark at the end of what comes before, or at the start of this, parts them
				if (
					before &&
					counts(k) &&
					(isMark(edge(before, true) ?? before) || isMark(edge(k, false) ?? k))
				)
					groups.push([k]);
				else cur.push(k);
			}
			for (const g of groups) {
				if (g.length === 1 && isMark(g[0])) continue;
				if (!g.some(counts)) continue;
				const span = document.createElement('span');
				span.style.whiteSpace = 'nowrap';
				g[0].parentNode!.insertBefore(span, g[0]);
				span.append(...g);
			}
			for (const k of kids) if (k instanceof HTMLElement && !isMark(k)) rebuild(k);
		}

		const all = [...document.querySelectorAll<HTMLElement>('main .formula.typeset[data-lean]')]
			.filter((f) => !f.closest('.moves') && f.querySelector('.wb'))
			.sort((a, b) => b.dataset.lean!.length - a.dataset.lean!.length);
		const seen = new Set<string>();
		const picked = all
			.filter((f) => !seen.has(f.dataset.lean!) && seen.add(f.dataset.lean!))
			.slice(0, 2);

		type Cell = { lines: number; past: number; unwanted: number; where: string };
		const out: { lean: string; one: number; rows: { form: string; cells: Cell[] }[] }[] = [];
		for (const f of picked) {
			const rows: { form: string; cells: Cell[] }[] = [];
			let one = 0;
			for (const [form, mark, wrap] of forms) {
				const cells: Cell[] = [];
				for (const width of [200, 120]) {
					const box = document.createElement('div');
					box.style.cssText = `width:${width}px;margin:8px 0;outline:1px solid`;
					const copy = f.cloneNode(true) as HTMLElement;
					copy.querySelector('.tail')?.remove();
					box.append(copy);
					f.closest('p, li, div')!.after(box);

					// the pieces in order, each with whether a mark stands between it and the one before
					const pieces: { el: Element; marked: boolean }[] = [];
					let marked = false;
					const walk = document.createTreeWalker(copy, NodeFilter.SHOW_ELEMENT);
					for (let n = walk.nextNode(); n; n = walk.nextNode()) {
						const el = n as Element;
						if (isMark(el)) marked = true;
						else if (el.localName === 'math') {
							pieces.push({ el, marked });
							marked = false;
						}
					}

					if (wrap === 'hoist') hoist(copy);
					if (wrap === 'target' || wrap === 'hoist') rebuild(copy);
					if (wrap === 'u' || wrap === 'pcu' || wrap === 'all') {
						if (wrap === 'all') copy.style.whiteSpace = 'normal';
						const sel = wrap === 'u' ? '.u' : '.pc, .u';
						for (const e of copy.querySelectorAll<HTMLElement>(sel)) e.style.whiteSpace = 'normal';
					}
					if (wrap === 'control') {
						// a forced line break between the first two pieces with no mark between them
						const i = pieces.findIndex((p, k) => k > 0 && !p.marked);
						if (i > 0) pieces[i - 1].el.after(document.createElement('br'));
					}
					if (mark !== null) {
						// one mark for each place the page breaks at: the <wbr> and the span beside it are one place
						for (const w of copy.querySelectorAll('.wb')) w.remove();
						for (const w of copy.querySelectorAll('wbr')) {
							const t = document.createElement('template');
							t.innerHTML = mark;
							w.replaceWith(t.content);
						}
					}

					const rects = pieces.map((p) => p.el.getBoundingClientRect());
					const tops: number[] = [];
					for (const r of rects) if (!tops.some((x) => Math.abs(x - r.top) < 6)) tops.push(r.top);
					const right = box.getBoundingClientRect().right;
					const past = Math.max(...rects.map((r) => r.right)) - right;
					// two pieces on different lines: neither reaches into the other's height
					const apart = (a: DOMRect, b: DOMRect) => b.top >= a.bottom - 2 || a.top >= b.bottom - 2;
					const bad: string[] = [];
					for (let i = 1; i < pieces.length; i++)
						if (!pieces[i].marked && apart(rects[i - 1], rects[i]))
							bad.push(
								`${pieces[i - 1].el.textContent}|${pieces[i].el.textContent}`.replace(/\s+/gu, '')
							);
					cells.push({
						lines: tops.length,
						past: Math.round(past),
						unwanted: bad.length,
						where: bad.slice(0, 3).join(' ')
					});
					if (!one) {
						// its width on one line
						const flat = f.cloneNode(true) as HTMLElement;
						flat.querySelector('.tail')?.remove();
						flat.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
						for (const w of flat.querySelectorAll('.wb, wbr')) w.remove();
						box.append(flat);
						one = Math.round(flat.getBoundingClientRect().width);
						flat.remove();
					}
					box.remove();
				}
				rows.push({ form, cells });
			}
			out.push({ lean: f.dataset.lean!, one, rows });
		}
		return out;
	});

	expect(table.length).toBeGreaterThan(0);
	const cell = (c: { lines: number; past: number; unwanted: number; where: string }) =>
		`lines=${c.lines} past=${c.past > 0 ? `${c.past}px` : 'no'} unwanted=${c.unwanted}${c.where ? ` (${c.where})` : ''}`;
	const lines = [`BREAK-PROBE engine=${browserName}`];
	for (const f of table) {
		lines.push(`BREAK-PROBE formula "${f.lean}" (${f.one} px on one line; boxes 200 and 120 px)`);
		for (const r of f.rows)
			lines.push(
				`BREAK-PROBE   ${r.form}\nBREAK-PROBE       200: ${cell(r.cells[0])}\nBREAK-PROBE       120: ${cell(r.cells[1])}`
			);
	}
	console.log(lines.join('\n'));
	test.info().annotations.push({ type: 'break-probe', description: lines.join(' | ') });
});
