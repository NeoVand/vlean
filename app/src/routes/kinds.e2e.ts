/**
 * Lean that is not a proof (design/not-a-proof.md): the acceptance list of
 * the brief, the box audit on the new pages in all eight faces, and the
 * file pages' signs.
 */
import { expect, test, type Page } from '@playwright/test';
import { check, type Violation } from '../../audit/check.ts';
import { measurePage } from '../../audit/measure.ts';
import { prepare, visit, type AuditPage, type Face } from '../../audit/pages.ts';

const MIL = '/read/mil-discrete-inductive-types-solutions';

async function open(page: Page, url: string, width = 1440) {
	await page.addInitScript(() =>
		localStorage.setItem('vlean.lens', JSON.stringify({ stage: true, typeset: false }))
	);
	await page.setViewportSize({ width, height: 900 });
	await page.goto(url);
	await expect(page.locator('h1')).toBeVisible();
}

/** Words of a proof, which a page that is not one never says. */
const PROOF_WORDS = /\b(proof|proved|to show|step|steps|granted|theorem)\b/i;

test('reverse: the two-line table, the dot under `reverse as`, one given thing, no word of proof', async ({
	page
}) => {
	await open(page, `${MIL}/MyListSpace3.reverse`);
	const table = page.getByRole('region', { name: 'reverse, case by case' });
	await expect(table.locator('tbody tr')).toHaveCount(2);
	await expect(table.locator('tbody tr').nth(1).locator('.call')).toHaveText('reverse as');
	await expect(table.locator('.dot')).toHaveCount(1);
	await expect(page.locator('.given')).toHaveText(/given\s*α : Type u_1$/);
	const main = await page.locator('main').innerText();
	expect(main).not.toMatch(PROOF_WORDS);
	// the call's card says where the function calls itself, by keyboard too
	await table.locator('.call-at').focus();
	await expect(page.getByRole('tooltip')).toContainText('which is part of');
	// none of a proof's tools
	await expect(page.getByRole('button', { name: /Find/ })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Stage' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Lean', exact: true })).toBeVisible();
});

test('reverse_append: pointing at `reverse` shows its table; the cons rewrite lights the second rule', async ({
	page
}) => {
	await open(page, `${MIL}/MyListSpace3.reverse_append`);
	const chip = page
		.locator('[data-row] .name-card')
		.filter({ has: page.locator('code.chip', { hasText: /^\s*reverse\s*$/ }) })
		.last();
	await chip.locator('.anchor').focus();
	const card = page.getByRole('tooltip');
	await expect(card.locator('tbody tr')).toHaveCount(2);
	await expect(card.locator('tbody tr').nth(1)).toHaveAttribute('aria-current', 'true');
	await expect(card.locator('tbody tr').nth(0)).not.toHaveAttribute('aria-current', 'true');
});

const MIL_TEXT = '/read/mil-discrete-inductive-types';

test('a definition left with sorry is never drawn as done: marked an exercise, linked to its solution', async ({
	page
}) => {
	await open(page, `${MIL_TEXT}/MyListSpace3.reverse`);
	const head = page.locator('main header.statement');
	await expect(head).toContainText('left as an exercise');
	const sol = head.getByRole('link', { name: 'a solution from the book' });
	await expect(sol).toHaveAttribute('href', `${MIL}/MyListSpace3.reverse`);
	await open(page, `${MIL}/MyListSpace3.reverse`);
	await expect(page.locator('main header.statement')).not.toContainText('left as an exercise');
	await expect(page.getByRole('region', { name: 'reverse, case by case' })).toBeVisible();
	// its card says so, with no table (the exercise file's proofs of it are left with sorry too,
	// so the card is reached from the page of the type it is defined with)
	await open(page, `${MIL_TEXT}/BinTree`);
	const flip = page.locator('.in-file .name-card').filter({ hasText: /^\s*flip\s*$/ });
	await flip.locator('a.anchor').focus();
	const card = page.getByRole('tooltip');
	await expect(card).toContainText('left as an exercise');
	await expect(card.locator('table')).toHaveCount(0);
	await open(page, `${MIL}/BinTree`);
	await page
		.locator('.in-file .name-card')
		.filter({ hasText: /^\s*flip\s*$/ })
		.locator('a.anchor')
		.focus();
	await expect(page.getByRole('tooltip')).not.toContainText('exercise');
	// its row on the file page carries the exercise mark
	await open(page, MIL_TEXT);
	const row = page
		.locator('.decls > li.decl')
		.filter({ has: page.locator('a.name', { hasText: /reverse$/ }) });
	await expect(row.first().locator('.exercise')).toBeVisible();
});

test('the line under a table begins with the dot the calls carry, and says what it is', async ({
	page
}) => {
	await open(page, '/read/Kinds/Kinds.sumTo');
	const key = page.locator('.why .key');
	await expect(key.locator('.dot')).toBeVisible();
	await expect(key).toHaveText(
		/the definition used inside itself, each time on a smaller part of the argument/
	);
	await open(page, '/read/Kinds/Kinds.halve');
	await expect(page.locator('.why .key')).toHaveText(
		/Lean was told why this ends:\s*termination_by n/
	);
	await expect(page.locator('pre.src .call-at .dot')).toHaveCount(1);
	for (const n of ['double', 'sumSquares']) {
		await open(page, `/read/Kinds/Kinds.${n}`);
		await expect(page.locator('.why')).toHaveCount(0);
	}
});

test('a form in a table has a card: the constructor and its places by Lean’s names', async ({
	page
}) => {
	await open(page, `${MIL}/MyListSpace3.reverse`);
	const table = page.getByRole('region', { name: 'reverse, case by case' });
	await table.locator('tbody tr').nth(1).locator('.cell-peek').focus();
	await expect(page.getByRole('tooltip')).toHaveText(
		/a :: as\s*is the form\s*List\.cons\s*:\s*head\s*a\s*,\s*tail\s*as/
	);
	await open(page, `${MIL}/BinTree.flip`);
	const t2 = page.getByRole('region', { name: /flip, case by case/ });
	await t2.locator('tbody tr').nth(0).locator('.cell-peek').focus();
	const card = page.getByRole('tooltip');
	await expect(card).toContainText('is the form');
	await expect(card.getByRole('link')).toHaveAttribute('href', /\/BinTree$/);
	// round 9b: `node l r` has its card too; its places' names are Lean's, so only the values
	const node = t2.locator('tbody tr').nth(1).locator('.cell-peek');
	await node.focus();
	await expect(node.getByRole('tooltip')).toHaveText(
		/node l r\s*is the form\s*BinTree\.node\s*:\s*l\s*,\s*r\s*new here/
	);
	await open(page, `${MIL}/PropForm.eval`);
	const t3 = page.getByRole('region', { name: /eval, case by case/ });
	const conj = t3.locator('tbody tr').nth(2).locator('.cell-peek').first();
	await conj.focus();
	await expect(conj.getByRole('tooltip')).toHaveText(
		/^\s*conj A B\s*is the form\s*PropForm\.conj\s*:\s*A\s*,\s*B\s*new here\s*A\s*:\s*PropForm\s*B\s*:\s*PropForm\s*$/
	);
	// the second argument's `v` is in the card of its own cell
	const v = t3.locator('tbody tr').nth(2).locator('.cell-peek').nth(1);
	await v.focus();
	await expect(v.getByRole('tooltip')).toHaveText(/^\s*new here\s*v\s*:\s*ℕ\s*→\s*Bool\s*$/);
	await open(page, '/read/Kinds/Kinds.sumTo');
	const t4 = page.getByRole('region', { name: /sumTo, case by case/ });
	const succ = t4.locator('tbody tr').nth(1).locator('.cell-peek');
	await succ.focus();
	await expect(succ.getByRole('tooltip')).toHaveText(
		/^\s*n\s*\+\s*1\s*is the form\s*Nat\.succ\s*:\s*n\s*new here\s*n\s*:\s*ℕ\s*$/
	);
});

test('Le3: also written with ≼, from line 35 on; the notation one press away', async ({ page }) => {
	await open(page, '/read/Kinds/Kinds.Le3');
	const line = page.locator('header .also-written');
	await expect(line).toHaveText(/^\s*also written with\s*≼\s*, from line\s35 on\s*$/);
	// said once: not again under "Also used in"
	await expect(page.getByRole('region', { name: 'Also used in' })).toHaveCount(0);
	const a = line.getByRole('link', { name: '≼' });
	await expect(a).toHaveAttribute('title', 'infix:50 " ≼ " => Le3');
	await a.focus();
	await expect(a).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.locator('h1')).toContainText('infix:50 " ≼ " => Le3');
	// a type with no notation of its own says nothing of the kind
	await open(page, '/read/Kinds/Kinds.Tree');
	await expect(page.locator('.also-written')).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Also used in' })).toContainText('‖');
});

test('Point: how one is written, where a type’s forms show theirs', async ({ page }) => {
	await open(page, '/read/Kinds/Kinds.Point');
	await expect(page.locator('.written.line')).toHaveText(
		/^\s*written\s*\{\s*x\s*:=\s*x,\s*y\s*:=\s*y\s*\}\s*$/
	);
});

const PAGES: [string, RegExp, RegExp][] = [
	['Kinds.Tree', /a type and its forms/i, /2\sforms/i],
	[
		'Kinds.Le3',
		/a statement and its rules/i,
		/^(?![\s\S]*given)[\s\S]*takes\s*ℕ,\s*ℕ[\s\S]*2\srules[\s\S]*Le3\s*n\s*\(m\s*\+\s*1\)/
	],
	['Kinds.Colour', /a type and its forms/i, /Lean also derives/],
	['Kinds.sumTo', /definition/i, /the definition used inside itself, each time on a smaller part/],
	['Kinds.halve', /definition/i, /which Lean checks by/],
	['Kinds.double', /definition/i, /as written/i],
	['Kinds.Pair', /definition\s*abbrev/i, /as written/i],
	['Kinds.isEven', /definition/i, /defined together with\s*isOdd/],
	['Kinds.isOdd', /definition/i, /defined together with\s*isEven/],
	['Kinds.sumSquares', /definition/i, /as written/i],
	['Kinds.sumSquares.go', /definition/i, /k \+ 1/],
	['Kinds.Point', /a record/i, /by default/],
	['Kinds.PosPoint', /a record/i, /Laws[\s\S]*pos\s*:\s*0\s*<\s*self\.x/],
	['Kinds.Size', /a structure a type can have\s*class/i, /size\s*:\s*α\s*→\s*ℕ/],
	['Kinds.instSizeNat', /gives a type a structure/i, /Gives\s*ℕ\s*the structure\s*Size/],
	[
		'Kinds.listSize',
		/gives a type a structure/i,
		/given\s*α : Type,\s*\[Size α\][\s\S]*\(List α\)\s*the structure\s*Size/
	],
	['Kinds.«term_≼_»', /notation/i, /infix/],
	['Kinds.Tree', /a type and its forms/i, /right : Tree α(?![\s\S]*written)/],
	['Kinds.Tree.node', /part of a type/i, /a form of\s*Tree/]
];

for (const [name, head, body] of PAGES)
	test(`Kinds: ${name} ${body.source.slice(0, 24)}`, async ({ page }) => {
		await open(page, `/read/Kinds/${encodeURIComponent(name)}`);
		await expect(page.locator('main .kind')).toHaveText(head);
		await expect(page.locator('main')).toContainText(body);
	});

test('shelf: BinTree, Verts, a Sensitivity definition and instance', async ({ page }) => {
	await open(page, `${MIL}/BinTree`);
	await expect(page.locator('main .slot .dot')).toHaveCount(2);
	await open(page, '/read/konigsberg/Konigsberg.Verts');
	await expect(page.getByRole('list', { name: 'The forms of Verts' }).locator('li')).toHaveCount(
		11
	);
	await open(page, '/read/sensitivity/Sensitivity.V');
	await expect(page.locator('main tbody tr')).toHaveCount(2);
	await open(page, '/read/sensitivity/Sensitivity.Q.instUniqueOfNatNat');
	await expect(page.locator('main')).toContainText('as the structure asks it');
	// a declaration without `info` (round 9a) still draws, as a theorem
	await open(page, '/read/sensitivity/Sensitivity.Q.ext');
	await expect(page.locator('main .kind').first()).toHaveText(/theorem/i);
});

test('a notation is named by its command as written, never by its generated name', async ({
	page
}) => {
	await open(page, '/read/Kinds/Kinds.«term_≼_»');
	await expect(page.locator('h1')).toHaveText(/infix.*≼.*Le3/);
	await expect(page).toHaveTitle(/infix/);
	await expect(page.locator('body')).not.toContainText('term_');
	await open(page, '/read/Kinds/Kinds.Le3');
	await expect(page.locator('.neighbours')).toContainText('≼');
	await expect(page.locator('.neighbours')).not.toContainText('term_');
	await open(page, '/read/Kinds');
	await expect(page.locator('.notations')).toContainText('≼');
	await expect(page.locator('.notations')).not.toContainText('term_');
});

test('Kinds is not on the welcome page, and opens by address', async ({ page }) => {
	await page.goto('/old');
	await expect(page.locator('a[href$="/read/Kinds"]')).toHaveCount(0);
	await open(page, '/read/Kinds');
	await expect(page.locator('h1')).toHaveText('Kinds');
});

test('file pages: a sign per kind, Lean’s additions behind one line, used in N proofs', async ({
	page
}) => {
	await open(page, '/read/Kinds');
	const decls = page.locator('.decls > li.decl');
	await expect(decls.first().locator('svg.sign')).toBeVisible();
	expect(await decls.locator('svg.sign').count()).toBe(await decls.count());
	await expect(page.locator('.decls')).toContainText(/used by 2\sbelow/);
	await page.getByRole('radio', { name: 'Full' }).click();
	await expect(page.locator('.parts summary').first()).toHaveText(/Lean adds \d+\sthings/);
	await open(page, '/read/sensitivity');
	await expect(page.locator('.decls > li.decl')).toHaveCount(38);
	await open(page, MIL);
	await expect(page.locator('.decls svg.sign.cases').first()).toBeAttached();
});

test('a file page says each row’s use in one family, lights a definition’s mentions from its row, and says its namespace once', async ({
	page
}) => {
	await open(page, '/read/Kinds');
	await expect(page.locator('.cast')).toHaveCount(0);
	await expect(page.locator('header .path')).toContainText('namespace Kinds');
	const row = (name: string) =>
		page
			.locator('.decls > li.decl')
			.filter({ has: page.locator(`a.name[href$="/Kinds.${name}"]`) });
	// 104: one family, the split on pointing
	const sumTo = row('sumTo').locator('button.uses');
	await expect(sumTo).toHaveText(/^used by 2\sbelow$/);
	await expect(sumTo).toHaveAttribute('title', '2 in its statement');
	// used by nothing: its line says nothing of uses (main's defect 55)
	await expect(row('halve').locator('button.uses')).toHaveCount(0);
	await expect(row('isOdd').locator('button.uses')).toHaveAttribute('title', '1 only in its proof');
	for (const b of await row('sumTo_eq').locator('button.uses').all())
		await expect(b).toHaveText(/^used by \d+\sbelow$/);
	// 103: pointing at a definition's row lights the rows that mention it, told apart
	await row('sumTo').hover();
	await expect(row('sumTo')).toHaveClass(/\bself\b/);
	await expect(row('sumTo_eq')).toHaveClass(/\babout\b/);
	await expect(row('sumTo_two')).toHaveClass(/\babout\b/);
	await page.mouse.move(0, 0);
	await expect(row('sumTo_eq')).not.toHaveClass(/\babout\b/);
	// by keyboard too: focus in the row
	await row('isOdd').locator('a.name').focus();
	await expect(row('isEven_two_mul')).toHaveClass(/\bproof\b/);
	// 105: short names at every width
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 });
		const names = await page.locator('.decls a.name').allInnerTexts();
		expect(names.filter((n) => n.includes('Kinds.'))).toEqual([]);
		expect(names).toContain('Tree');
	}
	// a file without one namespace keeps its rows' namespaces
	await open(page, MIL);
	await expect(page.locator('header .path')).not.toContainText('namespace');
	await expect(
		page.locator('.decls a.name').filter({ hasText: 'MyListSpace3.reverse' }).first()
	).toBeVisible();
});

test('In this file: beside the declaration at 1440, two columns that do not overlap', async ({
	page
}) => {
	await open(page, '/read/Kinds/Kinds.sumTo');
	const aside = page.getByRole('complementary', { name: 'In this file' });
	await expect(aside).toBeVisible();
	await expect(page.locator('main .in-file')).toHaveCount(0);
	const a = (await page.locator('main').boundingBox())!;
	const b = (await aside.boundingBox())!;
	expect(a.x + a.width).toBeLessThanOrEqual(b.x);
	expect(b.x + b.width).toBeLessThanOrEqual(1440);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
	await expect(aside.getByRole('heading', { name: 'Facts about it' })).toBeVisible();
	// each fact: its sign, its name as a link with its card, its statement
	const link = aside.getByRole('link', { name: 'sumTo_eq' });
	await expect(link).toHaveAttribute('href', /\/read\/Kinds\/Kinds\.sumTo_eq$/);
	await link.focus();
	await expect(page.getByRole('tooltip')).toContainText('sumTo_eq');
	await expect(aside.locator('li.fact').first()).toContainText(/2\s*\*\s*sumTo n/);
	// a long list shows five, its count in the heading, and the rest on asking
	await open(page, '/read/sensitivity/Sensitivity.V');
	const facts = page.getByRole('region', { name: /Facts about it/ });
	await expect(facts.locator('li.fact')).toHaveCount(5);
	const more = facts.getByRole('button', { name: /^show \d+ more$/ });
	const n = Number((await more.innerText()).match(/\d+/)![0]);
	await expect(facts.locator('h3 .count')).toHaveText(String(n + 5));
	await more.click();
	await expect(facts.locator('li.fact')).toHaveCount(n + 5);
	await expect(facts.locator('button.more')).toHaveAttribute('aria-expanded', 'true');
	await expect(facts.locator('button.more')).toHaveText('show fewer');
	// nothing later mentions it: one line
	await open(page, '/read/Kinds/Kinds.halve');
	await expect(page.getByRole('complementary', { name: 'In this file' })).toContainText(
		'Nothing later in this file mentions it'
	);
});

test('In this file: its heading stands on the line of the declaration’s kind, on every page', async ({
	page
}) => {
	for (const width of [1440, 1100])
		for (const url of [
			'/read/mil-discrete-inductive-types/MyListSpace3.reverse',
			'/read/Kinds/Kinds.sumTo',
			'/read/Kinds/Kinds.Size'
		]) {
			await open(page, url, width);
			const kind = (await page.locator('main header .kind').boundingBox())!;
			const head = (await page.locator('.in-file h2').boundingBox())!;
			expect(Math.abs(kind.y - head.y), `${url} at ${width}`).toBeLessThanOrEqual(1);
		}
});

test('the dot and its words are one row at 390, and Lean as written wraps hung, its dot under its call', async ({
	page
}) => {
	for (const url of [
		'/read/Kinds/Kinds.sumTo',
		`${MIL}/MyListSpace3.reverse`,
		'/read/Kinds/Kinds.halve'
	]) {
		await open(page, url, 390);
		const key = page.locator('.why .key');
		const dot = (await key.locator('.dot').boundingBox())!;
		const words = key.locator('.words');
		const first = await words.evaluate((el) => {
			const r = document.createRange();
			r.selectNodeContents(el);
			const rects = [...r.getClientRects()].filter((x) => x.width > 0);
			return {
				top: rects[0].top,
				bottom: rects[0].bottom,
				left: Math.min(...rects.map((x) => x.left))
			};
		});
		expect(dot.y, url).toBeGreaterThanOrEqual(first.top);
		expect(dot.y + dot.height, url).toBeLessThanOrEqual(first.bottom);
		expect(dot.x + dot.width, url).toBeLessThan(first.left);
	}
	// halve as written: no sideways scroll in the box; the dot still under its call
	const pre = page.locator('pre.src');
	expect(await pre.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	const call = (await pre.locator('.call-at mark').boundingBox())!;
	const d = (await pre.locator('.call-at .dot').boundingBox())!;
	expect(d.x + d.width / 2).toBeGreaterThan(call.x);
	expect(d.x + d.width / 2).toBeLessThan(call.x + call.width);
	expect(d.y).toBeGreaterThanOrEqual(call.y + call.height - 2);
});

test('Sensitivity: facts that name it, instances by what they give, neighbours as the rows, the one control to show more', async ({
	page
}) => {
	await open(page, '/read/sensitivity/Sensitivity.V');
	const facts = page.getByRole('region', { name: /Facts about it/ });
	await facts.locator('button.more').click();
	await expect(facts).not.toContainText('e_zero_apply');
	await expect(
		page
			.getByRole('region', { name: /Also used in/ })
			.locator('button.more, li')
			.first()
	).toBeVisible();
	await expect(page.locator('.neighbours')).toContainText('Q.adjacent.symm');
	await expect(page.locator('.neighbours')).not.toContainText('Sensitivity.');
	// the board's control: underlined words, no box
	const more = facts.locator('button.more');
	const look = await more.evaluate((el) => {
		const c = getComputedStyle(el);
		return [c.backgroundColor, c.borderTopWidth, c.textDecorationLine];
	});
	expect(look).toEqual(['rgba(0, 0, 0, 0)', '0px', 'underline']);
	await open(page, '/read/sensitivity/Sensitivity.e');
	await expect(page.getByRole('region', { name: /Built from/ })).toContainText(
		'AddCommGroup (V n)'
	);
	await expect(page.getByRole('region', { name: /Built from/ })).not.toContainText(
		'instAddCommGroup'
	);
});

test('a wrapped result keeps room under each line for its dots', async ({ page }) => {
	for (const width of [1440, 390]) {
		await open(page, '/read/sensitivity/Sensitivity.f', width);
		const hits = await page.locator('main .cases td.result').evaluateAll((cells) =>
			cells.flatMap((cell) => {
				const ink: DOMRect[] = [];
				const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
				for (let n = walk.nextNode(); n; n = walk.nextNode()) {
					if (!n.textContent?.trim()) continue;
					const r = document.createRange();
					r.selectNodeContents(n);
					ink.push(...[...r.getClientRects()].filter((x) => x.width > 0));
				}
				return [...cell.querySelectorAll('.dot')].flatMap((d) => {
					const b = d.getBoundingClientRect();
					return ink
						.filter(
							(t) => t.left < b.right && t.right > b.left && t.top < b.bottom && t.bottom > b.top
						)
						.map(() => cell.textContent);
				});
			})
		);
		expect(hits, `at ${width}`).toEqual([]);
	}
});

test('a closing bracket never begins a line of a result: it goes with the call before it', async ({
	page
}) => {
	for (const theme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: theme });
		await open(page, '/read/sensitivity/Sensitivity.f', 390);
		const starts = await page.locator('main .cases td.result .formula').evaluateAll((cells) =>
			cells.flatMap((cell) => {
				const chars: { top: number; left: number; c: string }[] = [];
				const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
				for (let n = walk.nextNode(); n; n = walk.nextNode()) {
					const t = n.textContent ?? '';
					for (let i = 0; i < t.length; i++) {
						if (!t[i].trim()) continue;
						const r = document.createRange();
						r.setStart(n, i);
						r.setEnd(n, i + 1);
						const b = r.getBoundingClientRect();
						if (b.width > 0) chars.push({ top: Math.round(b.top), left: b.left, c: t[i] });
					}
				}
				const lines = new Map<number, { left: number; c: string }>();
				for (const ch of chars) {
					const key = [...lines.keys()].find((k) => Math.abs(k - ch.top) < 6) ?? ch.top;
					const cur = lines.get(key);
					if (!cur || ch.left < cur.left) lines.set(key, ch);
				}
				return [...lines.values()].map((l) => l.c);
			})
		);
		expect(starts.length).toBeGreaterThan(2);
		expect(
			starts.filter((c) => c === ')' || c === ','),
			theme
		).toEqual([]);
	}
});

test('the file page’s notations: a wrapped entry hangs under the first', async ({ page }) => {
	await open(page, '/read/Kinds', 390);
	const chips = page.locator('.notations .nt-list a');
	const first = (await chips.first().boundingBox())!;
	const last = (await chips.last().boundingBox())!;
	expect(last.y).toBeGreaterThan(first.y);
	expect(Math.abs(last.x - first.x)).toBeLessThanOrEqual(1);
});

test('a class’s page: given to the types of its instances', async ({ page }) => {
	await open(page, '/read/Kinds/Kinds.Size');
	const list = page.getByRole('region', { name: 'Given to' });
	await expect(list.locator('li code.chip')).toHaveText([/^\s*ℕ\s*$/, /^\s*List α\s*$/]);
	await expect(page.getByRole('heading', { name: 'Its structures' })).toHaveCount(0);
});

test('In this file: under the declaration at 390, no sideways scroll', async ({ page }) => {
	for (const name of ['Kinds.sumTo', 'Kinds.Size', 'Kinds.Tree']) {
		await open(page, `/read/Kinds/${name}`, 390);
		const aside = page.locator('main .in-file');
		await expect(aside).toBeVisible();
		const head = (await page.locator('main header.statement').boundingBox())!;
		const box = (await aside.boundingBox())!;
		expect(box.y).toBeGreaterThan(head.y + head.height);
		expect(box.x + box.width).toBeLessThanOrEqual(390);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
	}
	await open(page, `${MIL}/MyListSpace3.reverse`, 390);
	await expect(page.locator('main .in-file')).toContainText('reverse_append');
});

const NEW: AuditPage[] = [
	{ name: 'reverse', url: `${MIL}/MyListSpace3.reverse`, pick: null },
	{ name: 'tree', url: '/read/Kinds/Kinds.Tree', pick: null },
	{ name: 'le3', url: '/read/Kinds/Kinds.Le3', pick: null },
	{ name: 'halve', url: '/read/Kinds/Kinds.halve', pick: null },
	{ name: 'pospoint', url: '/read/Kinds/Kinds.PosPoint', pick: null },
	{ name: 'instance', url: '/read/sensitivity/Sensitivity.Q.instUniqueOfNatNat', pick: null },
	{ name: 'eps', url: '/read/sensitivity/Sensitivity.%CE%B5', pick: null },
	{ name: 'kinds-file', url: '/read/Kinds', pick: null },
	// the longest "In this file" lists of the shelf
	{ name: 'V', url: '/read/sensitivity/Sensitivity.V', pick: null }
];

const FACES: Face[] = [];
for (const theme of ['light', 'dark'] as const)
	for (const typeset of [false, true])
		for (const width of [1440, 390]) FACES.push({ theme, typeset, width });

for (const face of FACES) {
	const name = `${face.theme}, Typeset ${face.typeset ? 'on' : 'off'}, ${face.width} px`;
	test(`pages that are not proofs: every box obeys its kind, nothing wider than the screen: ${name}`, async ({
		browser,
		baseURL
	}) => {
		test.setTimeout(120_000);
		const found: (Violation & { page: string })[] = [];
		const wide: string[] = [];
		for (const p of NEW) {
			const ctx = await browser.newContext({
				viewport: { width: face.width, height: 900 },
				colorScheme: face.theme
			});
			const page = await ctx.newPage();
			await prepare(page, face);
			expect(await visit(page, baseURL!, p), `${p.name} opens`).toBe(true);
			const m = await page.evaluate(measurePage);
			for (const v of check(m)) found.push({ ...v, page: p.name });
			const w = await page.evaluate(() => document.documentElement.scrollWidth);
			if (w > face.width) wide.push(`${p.name}: ${w}`);
			await ctx.close();
		}
		expect(found.map((v) => `${v.page}: ${v.rule}: ${v.sig} "${v.text}" (${v.detail})`)).toEqual(
			[]
		);
		expect(wide).toEqual([]);
	});
}
