import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const DATA = resolve(import.meta.dirname, '../../static/data');

test('Gauss: the calc is a block of rows, open, its signs in one column; a link puts the board at its relation', async ({
	page
}) => {
	await page.goto('/read/gauss-sum/Finset.sum_range_id_mul_two');
	const block = page.locator('[role=treeitem]').first();
	await expect(block).toHaveAttribute('aria-expanded', 'true');
	await expect(block.locator('.line')).toContainText('Chain');
	await expect(block.locator('.line')).toContainText('4 links');
	await expect(block.locator('.mark')).toHaveAttribute('data-move', 'chain');

	const links = page.locator('[role=treeitem]:has(.line.linked)');
	await expect(links).toHaveCount(4);
	// the first line is the first relation's left side, alone
	await expect(links.first().locator('.link-start')).toHaveText(/\(∑ i ∈ range n, i\) \* 2/);
	// every sign at the same x: one column
	const xs = await links
		.locator('.sign')
		.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
	expect(xs).toHaveLength(4);
	expect(new Set(xs).size).toBe(1);
	// each link keeps its justification's mark: two rewrites, a lemma, and the nested lemmas
	await expect(links.locator('.node .mark')).toHaveCount(4);
	await expect(links.nth(0).locator('.chain-toggle')).toHaveText(/2 rewrites/);
	await expect(links.nth(2).locator('.chain-toggle')).toHaveText(/lemmas/);

	// selecting a link: to show, that one relation
	await links.nth(1).locator('.link-rhs').click();
	await expect(links.nth(1)).toHaveAttribute('aria-selected', 'true');
	await expect(page.locator('.board')).toContainText(
		'∑ i ∈ range n, i + ∑ i ∈ range n, (n - 1 - i) = ∑ i ∈ range n, (i + (n - 1 - i))'
	);
});

test('Gauss at 390: the sign still leads each right side', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/read/gauss-sum/Finset.sum_range_id_mul_two');
	const links = page.locator('[role=treeitem]:has(.line.linked)');
	await expect(links).toHaveCount(4);
	for (let i = 0; i < 4; i++) {
		const sign = await links.nth(i).locator('.sign').boundingBox();
		const rhs = await links.nth(i).locator('.link-rhs').boundingBox();
		expect(sign!.x + sign!.width).toBeLessThanOrEqual(rhs!.x + 1);
	}
});

test('Cantor reads as a proof: Suppose, Obtain, and the chain from the inside out', async ({
	page
}) => {
	await page.goto('/read/cantor/Function.cantor_surjective');
	const rows = page.locator('[role=treeitem]');
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText('Suppose');
	await expect(rows.nth(1)).toContainText('Obtain');
	await expect(rows.nth(1)).toContainText('from');
	await expect(rows.nth(1)).toContainText('hf {a | a ∉ f a}');
	await expect(rows.nth(1)).toContainText('ha : f a = {a | ¬a ∈ f a}');
	const toggle = rows.nth(2).locator('.chain-toggle');
	await expect(toggle).toHaveText(/3 lemmas/);
	await toggle.click();
	const chain = rows.nth(2).locator('.nested');
	await expect(chain).toContainText('written inline; read here from the inside out');
	await expect(chain.locator('.line')).toHaveText([
		/^\s*ha\s+f a = \{a \| ¬a ∈ f a\}\s*$/,
		/^\s*\(a ∈ f a\) = \(a ∈ \{a \| ¬a ∈ f a\}\)\s*$/,
		/^\s*a ∈ f a ↔ ¬a ∈ f a\s*$/,
		/^\s*False\s*$/
	]);
	await expect(chain.locator('.accepted')).toHaveText(
		/accepted by Lean as\s*\(a ∈ f a\) = ¬a ∈ f a/
	);
	// the hypothesis fed in is a handle on its thread
	await expect(chain.locator('.line').first().locator('.handle')).toHaveCount(1);
});

test('a tactic card: Lean’s words on rwa … at h, by keyboard, under its row', async ({ page }) => {
	await page.goto('/read/fermat-little/ZMod.pow_card_sub_one_eq_one');
	const row = page.locator('[role=treeitem]:has(.tag:text-is("rwa"))');
	const tag = row.locator('.tag');
	await tag.focus();
	const card = row.locator('.tactic-card .card');
	await expect(card).toBeVisible();
	await expect(card).toContainText('Lean’s documentation');
	await expect(card).toContainText('a variant of');
	await expect(card).toContainText('rwa [rules]');
	await expect(card).toContainText('how this page reads it');
	await expect(card.locator('.mark')).toHaveAttribute('data-move', 'rewrite');
	// it hangs under its row, never over it
	const r = await row.locator('.body > .line').boundingBox();
	const c = await card.boundingBox();
	expect(c!.y).toBeGreaterThanOrEqual(r!.y + r!.height - 1);
	// the rest of the doc opens; the count lights the rows on the page and the strip
	await page.keyboard.press('Tab');
	await expect(card.locator('.more')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(card.locator('.more')).toHaveAttribute('aria-expanded', 'true');
	await page.keyboard.press('Tab');
	await expect(card.locator('.count')).toBeFocused();
	await expect(card.locator('.count')).toHaveText('1 step');
	await page.keyboard.press('Enter');
	await expect(row).toHaveClass(/kind-lit/);
	await expect(page.locator('.strip .marked')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(card).toHaveCount(0);
});

test('a row whose kind is not a tactic has no card', async ({ page }) => {
	await page.goto('/read/cantor/Function.cantor_surjective');
	await page.locator('[role=treeitem]').first().locator('.tag').hover();
	await page.waitForTimeout(400);
	await expect(page.locator('.tactic-card')).toHaveCount(0);
});

test('Bertrand: the statement’s part, in gold, row by row inside the tower', async ({ page }) => {
	const d = JSON.parse(readFileSync(resolve(DATA, 'gallery/bertrand.json'), 'utf8')) as {
		declarations: {
			name: string;
			tower: { all: { total: number }; statement: { total: number; inAll: { rows: number[][] } } };
		}[];
	};
	const t = d.declarations.find((x) => x.name === 'Nat.bertrand')!.tower;
	expect([t.statement.total, t.all.total]).toEqual([120, 21414]);
	await page.goto('/read/bertrand/Nat.bertrand');
	const head = page.locator('.tower .head');
	await head.click();
	await expect(head).toHaveAttribute('aria-expanded', 'true');
	const gold = page.locator('.tower .figure rect[data-gold]');
	const layers = t.statement.inAll.rows.filter((r) => r.some((n) => n > 0)).length;
	await expect(gold).toHaveCount(layers);
	// each gold band inside its layer's band
	const inside = await page.locator('.tower .figure').evaluate((fig) => {
		const all = [...fig.querySelectorAll('rect:not(.mark)')] as SVGRectElement[];
		return all
			.filter((g) => g.hasAttribute('data-gold'))
			.every((g) => {
				const y = Number(g.getAttribute('y'));
				const x = Number(g.getAttribute('x'));
				const w = Number(g.getAttribute('width'));
				const band = all.filter(
					(b) => !b.hasAttribute('data-gold') && Number(b.getAttribute('y')) === y
				);
				const lo = Math.min(...band.map((b) => Number(b.getAttribute('x'))));
				const hi = Math.max(
					...band.map((b) => Number(b.getAttribute('x')) + Number(b.getAttribute('width')))
				);
				return band.length > 0 && x >= lo - 0.01 && x + w <= hi + 0.01;
			});
	});
	expect(inside).toBe(true);
});

test('the skyline: birthday’s tower is its main declaration’s', async ({ page }) => {
	const idx = JSON.parse(readFileSync(resolve(DATA, 'gallery/index.json'), 'utf8')) as {
		slug: string;
		main: string;
	}[];
	expect(idx.find((e) => e.slug === 'birthday')?.main).toBe('Theorems100.birthday');
	const d = JSON.parse(readFileSync(resolve(DATA, 'gallery/birthday.json'), 'utf8')) as {
		declarations: { name: string; tower?: { all: { total: number } } }[];
	};
	const total = d.declarations.find((x) => x.name === 'Theorems100.birthday')!.tower!.all.total;
	await page.goto('/');
	await expect(page.locator(`.skyline a[href*="birthday"]`).first()).toHaveAttribute(
		'aria-label',
		new RegExp(`stands on ${total.toLocaleString('en')} results`)
	);
});
