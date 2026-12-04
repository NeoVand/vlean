import { expect, test } from '@playwright/test';

const AI = '/read/AIGenerated/induction_sumkexp3eqsumksq';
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
	await page.evaluate(() => {
		const log: string[] = ((window as unknown as { __log: string[] }).__log = []);
		const d = (e: Event) => {
			const t = e.target as HTMLElement;
			const s = getSelection();
			log.push(`${e.type} ${t.tagName}.${String(t.className).slice(0, 40)} line=${t.closest?.('[data-chain-line]')?.getAttribute('data-chain-line')} collapsed=${s?.isCollapsed} sel="${String(s).slice(0, 30)}" fonts=${document.fonts.status} t=${Math.round(performance.now())}`);
		};
		for (const k of ['pointerdown', 'mousedown', 'mouseup', 'click']) addEventListener(k, d, true);
		document.fonts.addEventListener('loadingdone', () => log.push('fontsdone ' + Math.round(performance.now())));
	});
	const l3 = page.locator('[data-chain-line="3"]');
	const box1 = await l3.evaluate((e) => JSON.stringify([...e.children].map((c) => c.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height].map(Math.round))));
	await l3.click();
	try {
		await expect(l3).toHaveAttribute('aria-current', 'step', { timeout: 3000 });
	} catch (e) {
		const box2 = await l3.evaluate((e) => JSON.stringify([...e.children].map((c) => c.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height].map(Math.round))));
		console.log('FAIL\n', box1, '\n', box2, '\n', await page.evaluate(() => (window as unknown as { __log: string[] }).__log.join('\n')), await page.evaluate(() => [location.hash, document.querySelector('[role=treeitem][aria-selected=true]')?.getAttribute('data-row'), document.querySelector('.lines')?.className, document.fonts.status]));
		throw e;
	}
	// the address follows the line before the next key
	await expect(page).not.toHaveURL(/#L35\.10$/);
	await page.keyboard.press('ArrowDown');
	await expect(page.locator('[data-chain-line][aria-current=step]')).toHaveCount(0);
	await expect(page).not.toHaveURL(/#L35\./);
});
