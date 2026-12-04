import { expect, test, type Page } from '@playwright/test';
import manifest from '../fonts/faces.json' with { type: 'json' };

/**
 * The cut faces (src/fonts, `npm run fonts`): a page fetches only the common
 * files, and a sign vlean has not seen before still arrives, from the rest
 * of its face, and is drawn in that face rather than a fallback.
 */

const inRange = (range: string, u: number) =>
	range.split(',').some((part) => {
		const [a, z = a] = part.trim().slice(2).split('-');
		return parseInt(a, 16) <= u && u <= parseInt(z, 16);
	});

const fileOf = (family: string, u: number) =>
	manifest.faces.find((f) => f.family === family)!.files.find((f) => inRange(f.unicodeRange, u))
		?.file;

/** The faces the browser really drew an element's text with. */
async function drawnWith(page: Page, selector: string) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('DOM.enable');
	await cdp.send('CSS.enable');
	const { root } = await cdp.send('DOM.getDocument');
	const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
	const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
	await cdp.detach();
	return fonts;
}

const rare = [
	// ⨌ quadruple integral: in the serif text, drawn by the mathematical face
	{ char: 0x2a0c, family: 'vlean STIX Two Math', font: 'STIX Two Math', css: 'var(--serif)' },
	// Ж in the Lean text: drawn by the mono face
	{ char: 0x0416, family: 'DejaVu Mono', font: 'DejaVu Sans Mono', css: 'var(--mono)' }
];

for (const r of rare) {
	test(`a sign only in the rest of ${r.family} is fetched and drawn in that face`, async ({
		page,
		browserName
	}) => {
		const rest = fileOf(r.family, r.char);
		expect(rest, 'the sign is in the rest file').toMatch(/-rest\.woff2$/);
		const fetched: string[] = [];
		page.on('requestfinished', (q) => {
			if (/\.woff2$/.test(q.url())) fetched.push(q.url().split('/').pop()!);
		});
		const got = (file: string) => fetched.some((f) => f.startsWith(file.replace(/\.woff2$/, '.')));

		await page.goto('/read/infinitely-many-primes/Nat.exists_infinite_primes');
		await page.locator('[role=treeitem]').first().waitFor();
		await page.evaluate(() => document.fonts.ready);
		// the page's own signs come from the common files alone
		expect(got('stix-two-math-common.woff2')).toBe(true);
		expect(fetched.filter((f) => f.includes('-rest.'))).toEqual([]);

		await page.evaluate(
			({ char, css }) => {
				const span = document.createElement('span');
				span.id = 'rare-sign';
				span.style.fontFamily = css;
				span.textContent = String.fromCodePoint(char);
				document.querySelector('main')!.append(span);
			},
			{ char: r.char, css: r.css }
		);
		await page.evaluate(() => document.fonts.ready);
		await expect.poll(() => got(rest!)).toBe(true);
		// that one rest file, and no other
		expect(fetched.filter((f) => f.includes('-rest.')).map((f) => f.split('.')[0])).toEqual([
			rest!.split('.')[0]
		]);

		// which face drew it can be asked only of Chromium; the other engines are held to the fetch
		if (browserName !== 'chromium') return;
		const fonts = await drawnWith(page, '#rare-sign');
		expect(fonts).toEqual([
			expect.objectContaining({ familyName: r.font, isCustomFont: true, glyphCount: 1 })
		]);
	});
}
