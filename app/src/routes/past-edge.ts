/**
 * The innermost pieces of a page that pass its right edge, named for a test's
 * failure message: an engine that is not on this machine (Firefox, Safari's)
 * can then be read from the log of its run. Shared by the browser tests.
 */
import type { Page } from '@playwright/test';

export async function pastTheEdge(page: Page, most = 8): Promise<string[]> {
	return page.evaluate((most) => {
		const out: string[] = [];
		for (const el of document.querySelectorAll('body *')) {
			const r = el.getBoundingClientRect();
			if (r.width === 0 || r.right <= innerWidth + 0.5) continue;
			// the innermost pieces only: one that holds another piece past the edge is left out
			const inner = [...el.children].some(
				(c) => c.getBoundingClientRect().right > innerWidth + 0.5
			);
			if (inner) continue;
			const cls = typeof el.className === 'string' ? el.className : '';
			// a typeset formula's break is two zero-width spaces: left out of the text named
			const text = (el.textContent ?? '')
				.replace(/\u200B/gu, '')
				.replace(/\s+/gu, ' ')
				.trim()
				.slice(0, 50);
			out.push(
				`<${el.tagName.toLowerCase()} class="${cls}"> ${Math.round(r.left)}–${Math.round(r.right)} px "${text}"`
			);
			if (out.length === most) break;
		}
		return out;
	}, most);
}

/**
 * Until the page's formulas have settled (settle.ts): each formula too wide for its
 * column has been measured and drawn again in the form that fits, and the faces are in.
 */
export async function settled(page: Page, timeout = 15_000): Promise<void> {
	await page.locator('html[data-settled]').waitFor({ state: 'attached', timeout });
}
