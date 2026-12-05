/**
 * What the page puts on the clipboard when the reader selects an element's
 * contents and copies, the way a reader does it: a real key press, which every
 * engine answers with a real `copy` event. A `copy` event a script makes with
 * its own `DataTransfer` is honoured by Blink only (Gecko hands the page
 * another one, and the test then reads the empty string). The page's text is
 * read where the page writes it, at `DataTransfer.setData`, so the test needs
 * no access to the system clipboard. Shared by the browser tests.
 */
import type { Locator } from '@playwright/test';

export async function copiedFrom(el: Locator): Promise<string> {
	await el.evaluate((node) => {
		const w = window as unknown as { __copied: string };
		w.__copied = '';
		const set = Object.getOwnPropertyDescriptor(DataTransfer.prototype, 'setData')!.value as (
			this: DataTransfer,
			format: string,
			data: string
		) => void;
		DataTransfer.prototype.setData = function (format: string, data: string) {
			if (format === 'text/plain') w.__copied = data;
			set.call(this, format, data);
		};
		const range = document.createRange();
		range.selectNodeContents(node);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);
	});
	await el.page().keyboard.press('ControlOrMeta+C');
	return el.page().evaluate(() => (window as unknown as { __copied: string }).__copied);
}
