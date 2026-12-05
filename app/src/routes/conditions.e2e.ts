/**
 * An instance argument that is a proposition is a condition (design/
 * reading-test-results.md, finding 24): in a statement's shape it is an "if"
 * line in Lean's text, one list with the premises, and on the board a granted
 * fact; only instances that are data are counted.
 */
import { expect, test, type Page } from '@playwright/test';

/** The shape's lines, as a reader reads them: the lead word and its formula. */
async function shapeLines(page: Page): Promise<string[]> {
	const tree = page.locator('.shape-statement .tree');
	await expect(tree).toBeVisible();
	return tree
		.locator('.item, .line')
		.evaluateAll((els) =>
			els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).filter(Boolean)
		);
}

async function open(page: Page, url: string) {
	await page.addInitScript(() =>
		localStorage.setItem('vlean.lens', JSON.stringify({ stage: false, typeset: false }))
	);
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto(url);
}

test('Wilson: `p` is prime is a condition in the statement and on the board', async ({ page }) => {
	await open(page, '/read/wilson/ZMod.wilsons_lemma');
	const lines = await shapeLines(page);
	expect(lines[0]).toBe('for every p : ℕ');
	expect(lines).toContain('if Fact (Nat.Prime p)');
	expect(lines.some((l) => l.startsWith('then'))).toBe(true);
	await expect(page.locator('.shape-statement')).not.toContainText('instance');
	const board = page.locator('.board-box');
	await expect(board).toContainText('Fact (Nat.Prime p)');
	await expect(board).not.toContainText('instance');
	await expect(board).not.toContainText('inst✝');
});

test('Fermat: the condition, then `a ≠ 0`, one list', async ({ page }) => {
	await open(page, '/read/fermat-little/ZMod.pow_card_sub_one_eq_one');
	const lines = await shapeLines(page);
	const i = lines.indexOf('if Fact (Nat.Prime p)');
	expect(i).toBeGreaterThan(0);
	expect(lines[i + 1]).toBe('and a ≠ 0');
	expect(lines[i + 2]).toMatch(/^then a \^ \(p - 1\) = 1/);
});

test('two squares: "if Fact (Prime p) and p % 4 ≠ 3 then …", as the data of round 10 prints it', async ({
	page
}) => {
	await open(page, '/read/two-squares/Nat.Prime.sq_add_sq');
	const lines = await shapeLines(page);
	expect(lines[0]).toBe('for every p : ℕ');
	expect(lines[1]).toBe('if Fact (Prime p)');
	expect(lines[2]).toBe('and p % 4 ≠ 3');
	expect(lines[3]).toMatch(/^then there is a b : ℕ such that/);
	// no "then" nested in a "then", no name Lean does not print
	expect(lines.filter((l) => l.startsWith('then'))).toHaveLength(1);
	await expect(page.locator('.shape-statement')).not.toContainText('inst');
});

test('Vitali: three conditions among its instances, in Lean’s order, before the premises', async ({
	page
}) => {
	await open(page, '/read/vitali/Vitali.exists_disjoint_covering_ae');
	const lines = await shapeLines(page);
	expect(lines[0]).toMatch(/2 instances$/);
	const conds = lines.filter((l) => /^(if|and) /.test(l));
	expect(conds.slice(0, 3)).toEqual([
		'if OpensMeasurableSpace α',
		'and SecondCountableTopology α',
		'and IsLocallyFiniteMeasure μ'
	]);
	expect(conds[3]).toMatch(/^and for every a : ι with a ∈ t/);
	await expect(page.locator('.board-box')).toContainText('2 instances');
});

/**
 * A wrapped list of objects hangs under its first object, never under the
 * label; an object "name : type" is never split across the wrap; the count of
 * instances stays on the line of the last object. Checked for every list of
 * objects on the page, the statement's and the board's alike.
 */
async function objectLists(page: Page) {
	return page.locator('.objline .objs').evaluateAll((lists) =>
		lists.map((l) => {
			const first = (l.firstElementChild as HTMLElement).getBoundingClientRect();
			const objs = [...l.children].map((o) => {
				const r = o.getBoundingClientRect();
				const lh = parseFloat(getComputedStyle(o).lineHeight);
				return {
					left: r.left,
					top: r.top,
					lines: Math.round(r.height / lh),
					text: (o as HTMLElement).innerText
				};
			});
			const count = l.querySelector('.count');
			const last = l.lastElementChild as HTMLElement;
			return {
				first: first.left,
				tops: new Set(objs.map((o) => Math.round(o.top))).size,
				lefts: objs.map((o) => o.left),
				rows: objs.map((o) => Math.round(o.top)),
				split: objs.filter((o) => o.lines > 1).map((o) => o.text),
				countInLast: !count || last.contains(count),
				label:
					(l.previousElementSibling as HTMLElement | null)?.getBoundingClientRect().left ?? null
			};
		})
	);
}

for (const width of [1440, 390]) {
	test(`Vitali at ${width} px: the nine objects wrap under the first object`, async ({ page }) => {
		await open(page, '/read/vitali/Vitali.exists_disjoint_covering_ae');
		await page.setViewportSize({ width, height: 900 });
		await expect(page.locator('.shape-statement .objline').first()).toBeVisible();
		const lists = await objectLists(page);
		expect(lists.length).toBeGreaterThan(0);
		const statement = lists[0];
		if (width === 390) expect(statement.tops).toBeGreaterThan(1);
		for (const l of lists) {
			expect(l.split).toEqual([]);
			expect(l.countInLast).toBe(true);
			// every line's first object starts where the first object starts
			// a row is the objects whose tops are within a few pixels (baselines align, boxes may not)
			const firstOfRow = new Map<number, number>();
			let row = -Infinity;
			l.rows.forEach((top, i) => {
				if (top - row > 8) {
					row = top;
					firstOfRow.set(top, l.lefts[i]);
				}
			});
			for (const left of firstOfRow.values()) expect(Math.abs(left - l.first)).toBeLessThan(1);
			if (l.label !== null) expect(l.first).toBeGreaterThan(l.label);
		}
	});
}
