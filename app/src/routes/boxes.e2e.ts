/**
 * The box system, pinned (design/polish.md, "Tests that pin it"): the audit's
 * measurement on the audit's pages, in both themes, with the Typeset lens off
 * and on, at 1440 and 390 px. The kinds' numbers (audit/kinds.ts) must be the
 * design note's table.
 *
 * The measurement is a gate (polish.md, after defect 69): it fails on any
 * finding that is not in the list of known ones (audit/known.txt), and on any
 * known one that is no longer found, so the list can only shrink. The list is
 * this machine's Chromium's.
 */
import { appendFileSync, readFileSync } from 'node:fs';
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

/** A face as the known list names it: `light plain 390`, `dark typeset 1440`. */
const faceKey = (f: Face) => `${f.theme} ${f.typeset ? 'typeset' : 'plain'} ${f.width}`;

/**
 * The known findings: `face | page | rule | finding #defect`, one per line, as
 * many lines as times found; `#` lines and empty lines are comments.
 */
const KNOWN = readFileSync(new URL('../../audit/known.txt', import.meta.url), 'utf8')
	.split('\n')
	.filter((l) => l.trim() && !l.startsWith('#'))
	.map((l) => {
		const [face, page, rule, ...rest] = l.split(' | ');
		const finding = rest.join(' | ').replace(/\s+#\d+\s*$/u, '');
		return { face, finding: `${page} | ${rule} | ${finding}` };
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
		const said = found.map((v) => `${v.page} | ${v.rule} | ${v.sig} "${v.text}"`);
		// VLEAN_KNOWN_OUT=<file>: write what is found in the list's form, to compare with it by hand
		const out = process.env.VLEAN_KNOWN_OUT;
		if (out) appendFileSync(out, said.map((f) => `${faceKey(face)} | ${f}\n`).join(''));
		// The list holds widths in pixels as this list's own machine measured them. Another
		// machine sets type a hair differently (479 px here is 482 px there), so, like the
		// reference pictures, the list is compared only where it was made. Elsewhere
		// (VLEAN_AUDIT_LIST=off) the pages are still opened and measured, and the count is noted.
		if (process.env.VLEAN_AUDIT_LIST === 'off') {
			test.info().annotations.push({
				type: 'audit',
				description: `${said.length} findings measured; not compared with audit/known.txt on this machine`
			});
			return;
		}
		const known = KNOWN.filter((k) => k.face === faceKey(face)).map((k) => k.finding);
		// as many times as each is found: the same finding on two lines is two
		const left = [...known];
		const unexpected = said.filter((f) => {
			const i = left.indexOf(f);
			if (i < 0) return true;
			left.splice(i, 1);
			return false;
		});
		expect(unexpected, 'findings not in audit/known.txt').toEqual([]);
		expect(left, 'known findings no longer found: take them out of audit/known.txt').toEqual([]);
	});
}
