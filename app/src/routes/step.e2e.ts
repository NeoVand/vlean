import { expect, test, type Page } from '@playwright/test';

const AI = '/read/AIGenerated/induction_sumkexp3eqsumksq';
/** The chain has finished opening: until then its lines are clipped and the rows under it move. */
async function opened(page: Page) {
	await page.waitForFunction(() => {
		const c = document.querySelector('.chains');
		return !!c && c.getAnimations({ subtree: true }).length === 0;
	});
}
const AFTER_SECOND = '∑ x ∈ Finset.range n, x ^ 3 + n ^ 3 = (∑ x ∈ Finset.range n, x + n) ^ 2';

test('selection by step: the keys walk the chain of line 36, and the board follows', async ({
	page
}) => {
	await page.goto(`${AI}#L35.10`);
	const row = page.locator('[role=treeitem][aria-selected=true]');
	await expect(row).toHaveCount(1);
	await row.locator('.chain-toggle').click();
	// down enters the chain at its first line, then moves along it
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
	const line = page.locator('[data-chain-line][aria-current=step]');
	await expect(line).toHaveAttribute('data-chain-line', '2');
	await expect(page.locator('.board .move')).toContainText('After');
	await expect(page.locator('.board .move')).toContainText('Finset.sum_range_succ');
	// the rule is written twice in the row: the head says which one
	await expect(page.locator('.board .move')).toContainText('rewrite 2 of 3');
	await expect(page.getByRole('navigation', { name: 'Still to show' })).toContainText(AFTER_SECOND);
	// the row stays the selected row; the address names the line inside the brackets
	await expect(row).toHaveCount(1);
	await expect(page).toHaveURL(/#L35\.(?!10$)\d+$/);
	const address = new URL(page.url()).hash;

	// up from the first line returns to the row; Esc too
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
	await expect(line).toHaveCount(0);
	await expect(page).toHaveURL(/#L35\.10$/);

	// the address opens on the same line
	await page.goto(`${AI}${address}`);
	await page.reload();
	await expect(page.locator('[data-chain-line][aria-current=step]')).toHaveAttribute(
		'data-chain-line',
		'2'
	);
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-chain-line][aria-current=step]')).toHaveCount(0);
	await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(1);
});

test('a line picked with the pointer; down from the last line goes to the next row', async ({
	page
}) => {
	await page.goto(`${AI}#L35.10`);
	const row = page.locator('[role=treeitem][aria-selected=true]');
	await row.locator('.chain-toggle').click();
	// the chain opens by growing: its lines take the pointer once it has finished (still
	// needed in phase J: without it, 1 run in 45 clicked a line still clipped)
	await opened(page);
	await page.locator('[data-chain-line="3"]').click();
	await expect(page.locator('[data-chain-line="3"]')).toHaveAttribute('aria-current', 'step');
	// the address follows the line before the next key
	await expect(page).not.toHaveURL(/#L35\.10$/);
	await page.keyboard.press('ArrowDown');
	await expect(page.locator('[data-chain-line][aria-current=step]')).toHaveCount(0);
	await expect(page).not.toHaveURL(/#L35\./);
});

test('in an open chain, a reason selects the state after its rule; the space between does nothing', async ({
	page
}) => {
	await page.goto(`${AI}#L35.10`);
	const row = page.locator('[role=treeitem][aria-selected=true]');
	await row.locator('.chain-toggle').click();
	await opened(page);
	// the arrow of the second rule: the state after it, line 2
	await page.locator('[data-chain] .reason .arrow').nth(1).click();
	await expect(page.locator('[data-chain-line][aria-current=step]')).toHaveAttribute(
		'data-chain-line',
		'2'
	);
	// the chain's own space (its margin, by the rule down its side): nothing changes, the row stays selected
	const box = (await page.locator('[data-chain]').boundingBox())!;
	await page.mouse.click(box.x + 5, box.y + box.height / 2);
	await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(1);
	await expect(page.locator('[data-chain-line][aria-current=step]')).toHaveAttribute(
		'data-chain-line',
		'2'
	);
});

test('a step is a difference: what it took away, and what a changed part was (what-a-step-does.md)', async ({
	page
}) => {
	// four squares, `rcases hm with ⟨a, b, c, d, rfl⟩`: m and hm are gone; the row opens hm
	await page.goto('/read/four-squares/Nat.sum_four_squares#L210.4');
	const gone = page.locator('.board .gone');
	await expect(gone).toContainText('Gone with this step');
	await expect(gone.locator('.gone-chip')).toHaveText(['m', 'hm']);
	await expect(page.locator('[role=treeitem][aria-selected=true] .using .word')).toHaveText('from');
	// the goal is drawn as a shape: a note says it changed
	await expect(page.locator('.board .show .changed')).toBeVisible();
	// the next step: hm₀ … changed, `2 * m` where `m` was; pointing at it says so
	await page.goto('/read/four-squares/Nat.Prime.sum_four_squares#L139');
	await expect(page.locator('.board .fact.changed')).toHaveCount(6);
	await expect(page.locator('.board .gone .gone-chip')).toHaveText(['hm']);
	await page.locator('.board .fact.changed mark').first().hover();
	const card = page.locator('[role=tooltip]:visible');
	await expect(card.locator('.was')).toContainText('before this step');
	await expect(card.locator('.was-text')).toHaveText('m');
	// the marks belong to the chosen step: no other row carries them
	await expect(page.locator('[role=treeitem]:not([aria-selected=true]) .formula mark')).toHaveCount(
		0
	);
});

/** Select the row whose line holds this text, at 1440 px. */
async function selectAt(page: import('@playwright/test').Page, url: string, text: string) {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto(url);
	const line = page.locator('.spine .line', { hasText: text }).first();
	await line.scrollIntoViewIfNeeded();
	await line.click({ position: { x: 4, y: 8 } });
	await page.waitForTimeout(400);
	await page.mouse.move(0, 0);
}

test('what one step adds, in rows next to each other, is one outline (defects 91, 93)', async ({
	page
}) => {
	await selectAt(page, '/read/sensitivity/Sensitivity.huang_degree_theorem', 'Obtain y');
	const board = page.locator('.board-box');
	const outlines = board.locator('.added-outline');
	await expect(outlines).toHaveCount(2);
	await expect(outlines.nth(0)).toContainText('y : V m.succ');
	await expect(outlines.nth(0)).toContainText('y_ne');
	await expect(outlines.nth(1)).toContainText('y_mem_H');
	await expect(outlines.nth(1)).toContainText('y_mem_g');
	// no line inside an outline draws a box of its own, and no outline touches another box
	const touching = await board.evaluate((b) => {
		const boxes = [...b.querySelectorAll<HTMLElement>('.cast [data-box]')].filter((e) => {
			const cs = getComputedStyle(e);
			return parseFloat(cs.borderTopWidth) > 0 && cs.borderTopColor !== 'rgba(0, 0, 0, 0)';
		});
		const out: string[] = [];
		for (const o of b.querySelectorAll<HTMLElement>('.added-outline')) {
			const r = o.getBoundingClientRect();
			for (const x of boxes) {
				if (x === o || o.contains(x) || x.contains(o)) {
					if (x !== o && o.contains(x)) out.push(`inside: ${x.textContent?.trim()}`);
					continue;
				}
				const q = x.getBoundingClientRect();
				const gap = Math.max(q.top - r.bottom, r.top - q.bottom);
				const side = Math.max(q.left - r.right, r.left - q.right);
				if (gap < 3 && side < 3) out.push(`${o.textContent?.trim()} / ${x.textContent?.trim()}`);
			}
		}
		return out;
	});
	expect(touching).toEqual([]);

	// a fact made from another under a new name is added, the other gone (93)
	await selectAt(page, '/read/vitali/Vitali.exists_disjoint_covering_ae', 'Obtain R');
	await expect(board.locator('.fact.changed')).toHaveCount(0);
	await expect(board.locator('.added-outline', { hasText: 'hR0' })).toContainText('hRμ');
	await expect(board.locator('.gone')).toContainText('this');
});

test('a group’s name on a line of its own stands outside its first member’s box (defect 90)', async ({
	page
}) => {
	for (const text of ['Obtain q', 'Contrapose']) {
		await selectAt(page, '/read/sensitivity/Sensitivity.huang_degree_theorem', text);
		const group = page.locator('.board-box section.group[data-apart]').first();
		await expect(group, text).toBeVisible();
		const [note, member] = await group.evaluate((g) => [
			g.querySelector('h4')!.getBoundingClientRect().bottom,
			g.querySelector('li')!.getBoundingClientRect().top
		]);
		expect(member, text).toBeGreaterThanOrEqual(note - 0.5);
	}
});
