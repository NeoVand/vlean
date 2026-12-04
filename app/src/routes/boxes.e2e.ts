/**
 * The box system, pinned (design/polish.md, "Tests that pin it"): the audit's
 * measurement on the audit's pages, in both themes, with the Typeset lens off
 * and on, at 1440 and 390 px, fails on any violation of the rules. The kinds'
 * numbers (audit/kinds.ts) must be the design note's table.
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { check, type Violation } from '../../audit/check.ts';
import { KINDS } from '../../audit/kinds.ts';
import { measurePage } from '../../audit/measure.ts';
import { PAGES, prepare, visit, type Face } from '../../audit/pages.ts';

test('the kinds are the design note’s table', () => {
	const note = readFileSync(new URL('../../../design/polish.md', import.meta.url), 'utf8');
	const row = (name: string) => {
		const line = note.split('\n').find((l) => l.startsWith(`| **${name}**`));
		expect(line, `polish.md has a row for ${name}`).toBeTruthy();
		return line!.split('|')[3];
	};
	const num = (s: string, re: RegExp) => Number(re.exec(s)?.[1]);
	for (const [name, k] of [
		['Chip', KINDS.chip],
		['Tag', KINDS.tag]
	] as const) {
		const g = row(name);
		expect(num(g, /(\d+) px/), `${name} size`).toBe(k.size);
		expect(num(g, /Height (\d+)/), `${name} height`).toBe(k.height);
		expect(num(g, /Side padding (\d+)/), `${name} side padding`).toBe(k.padX);
		expect(num(g, /Radius (\d+)/), `${name} radius`).toBe(k.radius);
	}
	const formula = row('Formula box');
	expect(num(formula, /Padding (\d+) above/)).toBe(KINDS.formula.padY);
	expect(num(formula, /(\d+) at the sides/)).toBe(KINDS.formula.padX);
	expect(num(formula, /Radius (\d+)/)).toBe(KINDS.formula.radius);
	const control = row('Control');
	const [small, regular] = control.split('Regular');
	for (const [g, k] of [
		[small, KINDS['control-small']],
		[regular, KINDS.control]
	] as const) {
		expect(num(g, /height (\d+)/)).toBe(k.height);
		expect(num(g, /side padding (\d+)/)).toBe(k.padX);
		expect(num(g, /radius (\d+)/)).toBe(k.radius);
	}
	const icon = row('Icon control');
	const [iconSmall, iconRegular] = icon.split('Regular');
	for (const [g, k] of [
		[iconSmall, KINDS['icon-small']],
		[iconRegular, KINDS.icon]
	] as const) {
		expect(num(g, /side (\d+)/)).toBe(k.height);
		expect(num(g, /side (\d+)/)).toBe(k.width);
		expect(num(g, /radius (\d+)/)).toBe(k.radius);
	}
	const panel = row('Panel');
	expect(num(panel, /Padding (\d+)/)).toBe(KINDS.panel.padY);
	expect(num(panel, /Padding (\d+)/)).toBe(KINDS.panel.padX);
	expect(num(panel, /Radius (\d+)/)).toBe(KINDS.panel.radius);
	const fill = row('Row fill');
	expect(num(fill, /Padding (\d+) above/)).toBe(KINDS.row.padY);
	expect(num(fill, /(\d+) at the sides/)).toBe(KINDS.row.padX);
	expect(num(fill, /Radius (\d+)/)).toBe(KINDS.row.radius);
});

const FACES: Face[] = [];
for (const theme of ['light', 'dark'] as const)
	for (const typeset of [false, true])
		for (const width of [1440, 390]) FACES.push({ theme, typeset, width });

for (const face of FACES) {
	const name = `${face.theme}, Typeset ${face.typeset ? 'on' : 'off'}, ${face.width} px`;
	test(`every box obeys its kind: ${name}`, async ({ browser, baseURL }) => {
		test.setTimeout(240_000);
		const found: (Violation & { page: string })[] = [];
		for (const p of PAGES) {
			const ctx = await browser.newContext({
				viewport: { width: face.width, height: 900 },
				colorScheme: face.theme
			});
			const page = await ctx.newPage();
			await prepare(page, face);
			expect(await visit(page, baseURL!, p), `${p.name} opens`).toBe(true);
			const m = await page.evaluate(measurePage);
			for (const v of check(m)) found.push({ ...v, page: p.name });
			await ctx.close();
		}
		const said = found.map((v) => `${v.page}: ${v.rule}: ${v.sig} "${v.text}" (${v.detail})`);
		expect(said).toEqual([]);
	});
}
