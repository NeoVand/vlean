/**
 * The measurement, run inside the page (`page.evaluate(measurePage)`): every
 * element that draws a box (a border on three sides or more, a fill, or a
 * shadow), with its geometry and where its text sits; the highlights inside
 * formulas; and the names that break across lines. Self-contained: Playwright
 * sends the function's text to the page, so it uses nothing from outside.
 */

export interface TextMetrics {
	lines: number;
	/** Text to border, after the padding: left, right, top, bottom (px). */
	insL: number;
	insR: number;
	insT: number;
	insB: number;
	/** The capitals' centre minus the box's (px): negative when the text sits high. */
	capOff: number;
	/** Ink to border (px). */
	inkT: number;
	inkB: number;
}

export interface Measured {
	sig: string;
	/** The `data-box` attribute, and `data-size`. */
	box: string | null;
	size: string | null;
	text: string;
	x: number;
	y: number;
	w: number;
	h: number;
	pad: [number, number, number, number];
	bw: [number, number, number, number];
	radius: number;
	fs: number;
	ff: string;
	display: string;
	/** Text clipped by its box (overflow hidden, an ellipsis). */
	cut: boolean;
	ti: TextMetrics | null;
	/** Inside a panel: its content edges (px), and whether this box is a block in its flow. */
	panel: { left: number; right: number } | null;
	block: boolean;
	/** Nested inside another box (its edges are that box's business). */
	nested: boolean;
	/** Within the viewport's width: a bar from edge to edge is page chrome, not a box. */
	edgeToEdge: boolean;
	fill: boolean;
	border: boolean;
	shadow: boolean;
	/** Index into the page's boxes, for the crop. */
	i: number;
}

export interface PageMeasure {
	boxes: Measured[];
	/** Pairs of highlights with nothing between them: they should be one shape. */
	adjacent: { a: string; b: string }[];
	/** Highlights whose fill does not reach 1 px past the glyphs, or reaches by padding (moving them). */
	highlightReach: { text: string; reach: number; padded: boolean }[];
	/** Names broken across lines. */
	brokenNames: string[];
}

export function measurePage(): PageMeasure {
	const r1 = (x: number) => Math.round(x * 10) / 10;
	const alpha = (c: string) => {
		if (!c || c === 'transparent') return 0;
		const m = c.match(/rgba?\(([^)]+)\)/);
		if (!m) return c.startsWith('color(') || c.startsWith('oklch') ? 1 : 0;
		const a = m[1].split(/[,/ ]+/).filter(Boolean);
		return a.length > 3 ? parseFloat(a[3]) : 1;
	};
	const cv = document.createElement('canvas').getContext('2d')!;
	const isHighlight = (el: Element) =>
		el.tagName === 'MARK' ||
		el.classList.contains('tint') ||
		(el.classList.contains('pc') && (el.classList.contains('on') || el.classList.contains('same')));
	const boxed = (el: Element) => {
		const cs = getComputedStyle(el);
		const bw = (['Top', 'Right', 'Bottom', 'Left'] as const).map((s) =>
			cs.getPropertyValue(`border-${s.toLowerCase()}-style`) !== 'none' &&
			alpha(cs.getPropertyValue(`border-${s.toLowerCase()}-color`)) > 0.05
				? parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`))
				: 0
		) as [number, number, number, number];
		const border = bw.filter((x) => x > 0).length >= 3;
		const radius = parseFloat(cs.borderTopLeftRadius) || 0;
		const rect = el.getBoundingClientRect();
		const fill = alpha(cs.backgroundColor) > 0.03 && (radius > 0 || rect.width < 500);
		const shadow = cs.boxShadow !== 'none';
		return { cs, bw, border, fill, shadow, radius, rect, any: border || fill || shadow };
	};
	const out: Measured[] = [];
	const all = [...document.querySelectorAll('body *')];
	const isBox = new Map<Element, boolean>();
	for (const el of all) {
		if (el.closest('svg, math') && el.tagName !== 'math') continue;
		if (isHighlight(el)) continue;
		const b = boxed(el);
		const { cs, rect } = b;
		if (cs.display === 'none' || cs.visibility === 'hidden' || cs.display === 'contents') continue;
		if (rect.width < 6 || rect.height < 6) continue;
		if (!b.any) continue;
		isBox.set(el, true);
	}
	for (const el of all) {
		if (!isBox.get(el)) continue;
		const b = boxed(el);
		const { cs, rect, bw } = b;
		const cls = [...el.classList]
			.filter((c) => !/^svelte-/.test(c) && !/^s-/.test(c))
			.sort()
			.join('.');
		const parent = el.parentElement;
		const pcls = parent
			? [...parent.classList]
					.filter((c) => !/^svelte-/.test(c) && !/^s-/.test(c))
					.sort()
					.join('.')
			: '';
		const sig = `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}  <  ${parent ? parent.tagName.toLowerCase() + (pcls ? '.' + pcls : '') : ''}`;
		const text = ((el as HTMLElement).innerText || '').trim().replace(/\s+/g, ' ');
		let ti: TextMetrics | null = null;
		const range = document.createRange();
		range.selectNodeContents(el);
		const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
		if (rects.length && text && rect.height < 60 && !el.querySelector('div, p, li, table, svg')) {
			const top = Math.min(...rects.map((r) => r.top));
			const bottom = Math.max(...rects.map((r) => r.bottom));
			const left = Math.min(...rects.map((r) => r.left));
			const right = Math.max(...rects.map((r) => r.right));
			cv.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
			const mH = cv.measureText('H');
			const mt = cv.measureText(text.slice(0, 40));
			const fa = mH.fontBoundingBoxAscent;
			const fd = mH.fontBoundingBoxDescent;
			const first = rects[0];
			const baseline = first.top + (first.height - (fa + fd)) / 2 + fa;
			const capC = baseline - mH.actualBoundingBoxAscent / 2;
			const inner = {
				top: rect.top + bw[0],
				bottom: rect.bottom - bw[2],
				left: rect.left + bw[3],
				right: rect.right - bw[1]
			};
			ti = {
				lines: new Set(rects.map((r) => Math.round(r.top + r.height / 2))).size,
				insL: r1(left - inner.left),
				insR: r1(inner.right - right),
				insT: r1(top - inner.top),
				insB: r1(inner.bottom - bottom),
				capOff: r1(capC - (inner.top + inner.bottom) / 2),
				inkT: r1(baseline - mt.actualBoundingBoxAscent - inner.top),
				inkB: r1(inner.bottom - (baseline + mt.actualBoundingBoxDescent))
			};
		}
		const he = el as HTMLElement;
		const clipping = ['hidden', 'clip', 'auto', 'scroll'].includes(cs.overflowX);
		const cut =
			(clipping && he.scrollWidth > he.clientWidth + 1 && cs.overflowX !== 'auto') ||
			(cs.textOverflow === 'ellipsis' && he.scrollWidth > he.clientWidth + 1);
		const panelEl = el.parentElement?.closest('[data-box="panel"]') ?? null;
		let panel: Measured['panel'] = null;
		if (panelEl) {
			const pr = panelEl.getBoundingClientRect();
			const pcs = getComputedStyle(panelEl);
			panel = {
				left: r1(pr.left + parseFloat(pcs.borderLeftWidth) + parseFloat(pcs.paddingLeft)),
				right: r1(pr.right - parseFloat(pcs.borderRightWidth) - parseFloat(pcs.paddingRight))
			};
		}
		let nested = false;
		for (let a = el.parentElement; a && a !== panelEl; a = a.parentElement)
			if (isBox.get(a)) {
				nested = true;
				break;
			}
		out.push({
			sig,
			box: el.getAttribute('data-box'),
			size: el.getAttribute('data-size'),
			text: text.slice(0, 60),
			x: r1(rect.left + scrollX),
			y: r1(rect.top + scrollY),
			w: r1(rect.width),
			h: r1(rect.height),
			pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map((v) =>
				r1(parseFloat(v))
			) as Measured['pad'],
			bw,
			radius: r1(b.radius),
			fs: r1(parseFloat(cs.fontSize)),
			ff: cs.fontFamily.split(',')[0].replace(/['"]/g, ''),
			display: cs.display,
			cut,
			ti,
			panel,
			block: ['block', 'flex', 'grid', 'list-item', 'table'].includes(cs.display),
			nested,
			edgeToEdge: rect.width >= document.documentElement.clientWidth - 1,
			fill: b.fill,
			border: b.border,
			shadow: b.shadow,
			i: out.length
		});
		el.setAttribute('data-audit', String(out.length - 1));
	}

	// highlights: adjacent ones should be one shape
	const adjacent: PageMeasure['adjacent'] = [];
	const highlightReach: PageMeasure['highlightReach'] = [];
	for (const root of document.querySelectorAll('.formula, math')) {
		if (root.parentElement?.closest('.formula, math')) continue;
		const marks = [...root.querySelectorAll('mark, .tint')].filter(
			(m) => !m.parentElement?.closest('mark, .tint')
		);
		for (let i = 0; i + 1 < marks.length; i++) {
			const between = document.createRange();
			between.setStartAfter(marks[i]);
			between.setEndBefore(marks[i + 1]);
			if (between.toString() === '' && !between.cloneContents().querySelector('math *, mi, mo, mn'))
				adjacent.push({ a: marks[i].textContent ?? '', b: marks[i + 1].textContent ?? '' });
		}
		for (const m of marks) {
			const cs = getComputedStyle(m);
			const padded = parseFloat(cs.paddingLeft) > 0 || parseFloat(cs.paddingRight) > 0;
			const sh = cs.boxShadow;
			const spread = sh === 'none' ? 0 : parseFloat(sh.split(' ').slice(-1)[0]) || 0;
			const inset = /(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/.exec(sh);
			const reach = inset ? Math.max(spread, Math.abs(parseFloat(inset[1]))) : spread;
			highlightReach.push({ text: (m.textContent ?? '').slice(0, 30), reach: r1(reach), padded });
		}
	}

	// names: one piece, never broken across lines
	const brokenNames: string[] = [];
	for (const n of document.querySelectorAll('[data-name], .chip, [data-box="chip"]')) {
		const rs = [...n.getClientRects()].filter((r) => r.width > 0.5);
		const lines = new Set(rs.map((r) => Math.round(r.top)));
		if (lines.size > 1) brokenNames.push((n.textContent ?? '').trim().slice(0, 40));
	}
	return { boxes: out, adjacent, highlightReach, brokenNames };
}
