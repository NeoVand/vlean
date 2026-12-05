/**
 * A measurement, not a guard: which form of line break inside a typeset formula
 * each engine honours. Firefox has never wrapped a typeset formula (GitHub's
 * first run already had the welcome page 391 px wide at 390), Safari's engine
 * needed a form of its own, and only Chromium runs on the machine the reader is
 * built on. So the forms are tried on a real formula of a real page, in every
 * engine GitHub runs, and the result is printed to the log.
 *
 * A copy of the formula is set in a box 200 px wide, where it needs three lines
 * or more. Each form replaces every break mark of the copy; the lines it then
 * takes and how far it reaches past its box are printed. Nothing is asserted
 * beyond the copy being there: the reading of the table is done by a person,
 * and the form chosen from it gets a guard of its own.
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
		/** Each form: what stands at a break mark, as markup. `keep`: the page's own marks are left as they are. */
		const forms: [string, string | null, boolean?][] = [
			['as the page has it: <wbr> + span.wb (two zero-width spaces, generated)', null],
			['<wbr> alone, under nowrap', '<wbr>'],
			[
				'span.wb alone (two generated zero-width spaces, white-space normal)',
				'<span class="wb"></span>'
			],
			['a zero-width space as text, under nowrap', ZW],
			['span normal > one zero-width space', `<span style="white-space:normal">${ZW}</span>`],
			['span normal > two zero-width spaces', `<span style="white-space:normal">${ZW}${ZW}</span>`],
			['span normal > <wbr>', '<span style="white-space:normal"><wbr></span>'],
			[
				'span normal > <wbr> + zero-width space',
				`<span style="white-space:normal"><wbr>${ZW}</span>`
			],
			[
				'span normal > zero-width space + <wbr> + zero-width space',
				`<span style="white-space:normal">${ZW}<wbr>${ZW}</span>`
			],
			['span normal > a space of no size', '<span style="white-space:normal;font-size:0"> </span>'],
			[
				'span normal > a space (reference: it has width)',
				'<span style="white-space:normal"> </span>'
			],
			[
				'span normal > an empty inline-block',
				'<span style="white-space:normal"><i style="display:inline-block;width:0;height:0"></i></span>'
			],
			[
				'span normal > two empty inline-blocks',
				'<span style="white-space:normal"><i style="display:inline-block;width:0;height:0"></i><i style="display:inline-block;width:0;height:0"></i></span>'
			],
			[
				'<wbr> + span normal > <wbr> + two zero-width spaces',
				`<wbr><span style="white-space:normal"><wbr>${ZW}${ZW}</span>`
			],
			// not a form to use (a line may then end where no mark stands): it shows whether the engine
			// breaks at all once the formula and its nested boxes are allowed to wrap
			['the formula and its boxes allowed to wrap (white-space normal), <wbr>', '<wbr>', true],
			['the formula and its boxes allowed to wrap, zero-width space as text', ZW, true]
		];

		const all = [...document.querySelectorAll<HTMLElement>('main .formula.typeset[data-lean]')]
			.filter((f) => !f.closest('.moves') && f.querySelector('.wb'))
			.sort((a, b) => b.dataset.lean!.length - a.dataset.lean!.length);
		const seen = new Set<string>();
		const picked = all
			.filter((f) => !seen.has(f.dataset.lean!) && seen.add(f.dataset.lean!))
			.slice(0, 2);

		const out: {
			lean: string;
			one: number;
			rows: { form: string; lines: number; past: number }[];
		}[] = [];
		for (const f of picked) {
			const rows: { form: string; lines: number; past: number }[] = [];
			let one = 0;
			for (const [form, mark, loose] of forms) {
				const box = document.createElement('div');
				box.style.cssText = 'width:200px;margin:8px 0;outline:1px solid';
				const copy = f.cloneNode(true) as HTMLElement;
				copy.querySelector('.tail')?.remove();
				box.append(copy);
				f.closest('p, li, div')!.after(box);
				if (mark !== null) {
					// one mark for each place the page breaks at: the <wbr> and the span beside it are one place
					for (const w of copy.querySelectorAll('.wb')) w.remove();
					for (const w of copy.querySelectorAll('wbr')) {
						const t = document.createElement('template');
						t.innerHTML = mark;
						w.replaceWith(t.content);
					}
				}
				if (loose) {
					copy.style.whiteSpace = 'normal';
					for (const e of copy.querySelectorAll<HTMLElement>('.pc, .u'))
						e.style.whiteSpace = 'normal';
				}
				const maths = [...copy.querySelectorAll('math')];
				const tops: number[] = [];
				for (const m of maths) {
					const t = m.getBoundingClientRect().top;
					if (!tops.some((x) => Math.abs(x - t) < 6)) tops.push(t);
				}
				const right = box.getBoundingClientRect().right;
				const past = Math.max(...maths.map((m) => m.getBoundingClientRect().right)) - right;
				rows.push({ form, lines: tops.length, past: Math.round(past) });
				if (!one) {
					// its width on one line
					const flat = copy.cloneNode(true) as HTMLElement;
					flat.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
					for (const w of flat.querySelectorAll('.wb, wbr')) w.remove();
					box.append(flat);
					one = Math.round(flat.getBoundingClientRect().width);
					flat.remove();
				}
				box.remove();
			}
			out.push({ lean: f.dataset.lean!, one, rows });
		}
		return out;
	});

	expect(table.length).toBeGreaterThan(0);
	const lines = [`BREAK-PROBE engine=${browserName}`];
	for (const f of table) {
		lines.push(`BREAK-PROBE formula "${f.lean}" (${f.one} px on one line, box 200 px)`);
		for (const r of f.rows)
			lines.push(
				`BREAK-PROBE   lines=${r.lines} past=${r.past > 0 ? `${r.past}px` : 'no'}  ${r.form}`
			);
	}
	console.log(lines.join('\n'));
	test.info().annotations.push({ type: 'break-probe', description: lines.join(' | ') });
});
