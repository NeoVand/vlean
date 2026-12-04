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
	/** Typeset mathematics in it: its pieces' rectangles do not count its lines. */
	math: boolean;
	/** Ink to border (px). */
	inkT: number;
	inkB: number;
}

export interface Measured {
	sig: string;
	/** The `data-box` attribute, `data-size`, and whether it is an outline of joined controls. */
	box: string | null;
	size: string | null;
	/** A control whose content is one picture (`data-icon`). */
	icon: boolean;
	joined: boolean;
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
	/** Inside a panel: its content edges (page px), and whether this box is a block in its flow. */
	panel: { left: number; right: number } | null;
	block: boolean;
	/** Block-level: as wide as its line, not as its text (its right inset is free). */
	wide: boolean;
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
	/** How formulas and sentences break (design/polish.md, "How a formula breaks"). */
	breaks: {
		/** (a) A sub-term's unit on more than one line though it fits one line of its container. */
		splitUnits: string[];
		/** (b) A line that ends with a sign joining it to the next. */
		signEnds: string[];
		/** (c) A connecting word (by, from, using, …) that ends a line. */
		connectEnds: string[];
		/**
		 * (a)–(c) found in a column narrower than NARROW px (a deep row on a phone):
		 * kept apart, as there the line is too short for any rule to hold.
		 */
		narrow: string[];
		/** Formulas drawn with no ranges from the data (the text-level fallback), by place. */
		noRanges: Record<string, number>;
	};
	/** What round 2's build still got wrong (design/polish.md, defects 42 to 51). */
	lines: {
		/** Rule 10, defect 42: an empty line inside a formula. */
		emptyLine: string[];
		/** Rule 10, defect 43: a closing bracket alone on a line. */
		bracketAlone: string[];
		/** Rule 8, defect 44: a formula standing as a block, broken, every line at one place. */
		noIndent: string[];
		/** Rule 7: a sign of a formula alone on a line (phase N). */
		signAlone: string[];
		/** Rule 9, defect 45: a label (`⊢`, `h :`, a case's name) alone on its line. */
		labelAlone: string[];
		/** Defect 77: a label below the first line of what it labels (beside its last line, or under it). */
		labelLate: string[];
		/** Rule 11, defect 47: the tick alone on its line. */
		tickAlone: string[];
		/** Defect 50: text drawn smaller than the smallest text (11 px). */
		tooSmall: string[];
		/** Defect 51: a mark on a box's border. */
		markOnBorder: string[];
	};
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
		// a fact's handle lit in gold where the fact is pointed at: the highlight, on a name
		(el.classList.contains('handle') && el.classList.contains('lit')) ||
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
		// a fill the colour of what lies behind it (`background: inherit`, to hide lines) draws no box
		let behind = 'rgba(0, 0, 0, 0)';
		for (let a = el.parentElement; a; a = a.parentElement) {
			const bg = getComputedStyle(a).backgroundColor;
			if (alpha(bg) > 0.03) {
				behind = bg;
				break;
			}
		}
		const fill =
			alpha(cs.backgroundColor) > 0.03 &&
			cs.backgroundColor !== behind &&
			(radius > 0 || rect.width < 500);
		const shadow = cs.boxShadow !== 'none';
		return { cs, bw, border, fill, shadow, radius, rect, any: border || fill || shadow };
	};
	/**
	 * A block in its panel's flow, which must start on the panel's edge: block-level,
	 * not a flex item in a row (a button among buttons, a switch on a heading
	 * line), and not placed by coordinates (a label on the stage's picture).
	 */
	const inFlow = (el: Element, cs: CSSStyleDeclaration, panelEl: Element | null) => {
		if (!['block', 'flex', 'grid', 'list-item', 'table'].includes(cs.display)) return false;
		for (let a: Element | null = el; a && a !== panelEl; a = a.parentElement) {
			const acs = getComputedStyle(a);
			if (['absolute', 'fixed'].includes(acs.position)) return false;
			const pcs = a.parentElement ? getComputedStyle(a.parentElement) : null;
			if (pcs && pcs.display.endsWith('flex') && !pcs.flexDirection.startsWith('column'))
				return false;
		}
		return true;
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
		// not boxes: a segment of joined controls (the outline is the box), a picture
		// (a book's spine, a swatch, a disc), a mask that hides lines behind words
		if (el.closest('[data-segment], [data-picture], [data-mask]')) continue;
		// a texture over a part of a row (automation's hatching): not a box, what it holds may be
		if (el.hasAttribute('data-texture')) continue;
		const empty = !(el.textContent ?? '').trim();
		if (
			empty &&
			(b.radius >= Math.min(rect.width, rect.height) / 2 - 0.5 ||
				(rect.width <= 16 && rect.height <= 16))
		)
			continue;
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
		// the text's rectangles, each cut to what a clipping box inside this one shows
		// (a long formula that fades out at its box's edge is measured as shown)
		const rects: DOMRect[] = [];
		const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode(); n; n = walk.nextNode()) {
			if (!(n.textContent ?? '').trim()) continue;
			const range = document.createRange();
			range.selectNodeContents(n);
			let clip = { left: -Infinity, right: Infinity };
			for (let a = n.parentElement; a && a !== el; a = a.parentElement) {
				if (getComputedStyle(a).overflowX === 'visible') continue;
				const q = a.getBoundingClientRect();
				clip = { left: Math.max(clip.left, q.left), right: Math.min(clip.right, q.right) };
			}
			for (const r of range.getClientRects()) {
				const left = Math.max(r.left, clip.left);
				const right = Math.min(r.right, clip.right);
				if (right - left > 0.5 && r.height > 0.5)
					rects.push(new DOMRect(left, r.top, right - left, r.height));
			}
		}
		// a joined outline's text is its segments', each placed by its own padding
		if (
			rects.length &&
			text &&
			rect.height < 60 &&
			!el.hasAttribute('data-joined') &&
			!el.querySelector('div, p, li, table, svg')
		) {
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
			let baseline = first.top + (first.height - (fa + fd)) / 2 + fa;
			let capH = mH.actualBoundingBoxAscent;
			// typeset mathematics: its pieces' rectangles are not lines of the text face;
			// the line's baseline is read off an empty inline box put on it for a moment
			const mathEl = el.querySelector('math');
			const flow =
				cs.display.startsWith('inline') ||
				cs.display === 'block' ||
				!cs.flexDirection.startsWith('column');
			if (mathEl && flow) {
				const mcs = getComputedStyle(mathEl);
				cv.font = `${mcs.fontStyle} ${mcs.fontWeight} ${mcs.fontSize} ${mcs.fontFamily}`;
				capH = cv.measureText('H').actualBoundingBoxAscent;
				const probe = document.createElement('span');
				probe.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0';
				el.prepend(probe);
				baseline = probe.getBoundingClientRect().bottom;
				probe.remove();
			}
			const capC = baseline - capH / 2;
			const inner = {
				top: rect.top + bw[0],
				bottom: rect.bottom - bw[2],
				left: rect.left + bw[3],
				right: rect.right - bw[1]
			};
			const lines = new Set(rects.map((r) => Math.round(r.top + r.height / 2))).size;
			// a box of several lines: its capitals are judged on the first line, in a box of one
			// line with the same padding (a multi-line fact's centre is not its first line's)
			const lh = parseFloat(cs.lineHeight) || first.height;
			const middle =
				lines > 1
					? inner.top + (parseFloat(cs.paddingTop) + lh + parseFloat(cs.paddingBottom)) / 2
					: (inner.top + inner.bottom) / 2;
			ti = {
				lines,
				math: !!mathEl,
				insL: r1(left - inner.left),
				insR: r1(inner.right - right),
				insT: r1(top - inner.top),
				insB: r1(inner.bottom - bottom),
				capOff: r1(capC - middle),
				inkT: r1(baseline - mt.actualBoundingBoxAscent - inner.top),
				inkB: r1(inner.bottom - (baseline + mt.actualBoundingBoxDescent))
			};
		}
		const he = el as HTMLElement;
		const clipping = ['hidden', 'clip', 'auto', 'scroll'].includes(cs.overflowX);
		const cut =
			(clipping && he.scrollWidth > he.clientWidth + 1 && cs.overflowX !== 'auto') ||
			(cs.textOverflow === 'ellipsis' && he.scrollWidth > he.clientWidth + 1) ||
			// a panel that scrolls sideways (the board): a line past its edge is cut (defect 92)
			(clipping && el.getAttribute('data-box') === 'panel' && he.scrollWidth > he.clientWidth + 1);
		const panelEl = el.parentElement?.closest('[data-box="panel"]') ?? null;
		// inside a scroller within the panel (the stage's line): the scroller's edges hold it
		let scrolled = false;
		for (let a = el.parentElement; a && a !== panelEl; a = a.parentElement)
			if (['auto', 'scroll'].includes(getComputedStyle(a).overflowX)) scrolled = true;
		let panel: Measured['panel'] = null;
		if (panelEl && !scrolled) {
			const pr = panelEl.getBoundingClientRect();
			const pcs = getComputedStyle(panelEl);
			panel = {
				left: r1(pr.left + scrollX + parseFloat(pcs.borderLeftWidth) + parseFloat(pcs.paddingLeft)),
				right: r1(
					pr.right + scrollX - parseFloat(pcs.borderRightWidth) - parseFloat(pcs.paddingRight)
				)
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
			icon: el.hasAttribute('data-icon'),
			joined: el.hasAttribute('data-joined'),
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
			block: inFlow(el, cs, panelEl),
			wide: ['block', 'flex', 'grid', 'list-item', 'table'].includes(cs.display),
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
			// joined (data-join): drawn as one shape, the meeting sides square and flush
			const joined =
				(marks[i].getAttribute('data-join') ?? '').includes('next') &&
				(marks[i + 1].getAttribute('data-join') ?? '').includes('prev');
			if (
				!joined &&
				between.toString() === '' &&
				!between.cloneContents().querySelector('math *, mi, mo, mn')
			)
				adjacent.push({ a: marks[i].textContent ?? '', b: marks[i + 1].textContent ?? '' });
		}
		for (const m of marks) {
			const cs = getComputedStyle(m);
			// padding moves the glyphs unless the margin takes it back
			const pl = parseFloat(cs.paddingLeft);
			const pr = parseFloat(cs.paddingRight);
			const padded =
				Math.abs(pl + parseFloat(cs.marginLeft)) > 0.1 ||
				Math.abs(pr + parseFloat(cs.marginRight)) > 0.1;
			const sh = cs.boxShadow;
			const spread = sh === 'none' ? 0 : parseFloat(sh.split(' ').slice(-1)[0]) || 0;
			const inset = /(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/.exec(sh);
			const join = m.getAttribute('data-join') ?? '';
			// a joined side does not reach: it meets its neighbour
			const sides = [join.includes('prev') ? null : pl, join.includes('next') ? null : pr].filter(
				(x): x is number => x !== null
			);
			const pad = sides.length ? Math.min(...sides) : 1;
			const reach = (inset ? Math.max(spread, Math.abs(parseFloat(inset[1]))) : spread) + pad;
			highlightReach.push({ text: (m.textContent ?? '').slice(0, 30), reach: r1(reach), padded });
		}
	}

	// names: one piece, never broken across lines (a name in a formula, in an
	// author's words or a shape's leaf only when it is wider than its whole line)
	const brokenNames: string[] = [];
	const lineWidth = (el: Element) => {
		let c = el.parentElement;
		while (c && getComputedStyle(c).display.startsWith('inline')) c = c.parentElement;
		if (!c) return Infinity;
		const cs = getComputedStyle(c);
		// to the fraction of a pixel (clientWidth rounds)
		const bw = parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
		return (
			c.getBoundingClientRect().width -
			bw -
			parseFloat(cs.paddingLeft) -
			parseFloat(cs.paddingRight)
		);
	};
	// the width on one line: a copy beside it, nothing inside allowed to wrap
	const nowrapStyle = document.createElement('style');
	nowrapStyle.textContent =
		'.audit-nowrap, .audit-nowrap * { white-space: nowrap !important; max-width: none !important; }';
	document.head.append(nowrapStyle);
	const nowrapWidth = (el: HTMLElement) => {
		const copy = el.cloneNode(true) as HTMLElement;
		copy.classList.add('audit-nowrap');
		// a <wbr> breaks even in nowrap
		for (const w of copy.querySelectorAll('wbr')) w.remove();
		copy.style.position = 'absolute';
		copy.style.visibility = 'hidden';
		el.after(copy);
		const w = copy.getBoundingClientRect().width;
		copy.remove();
		return w;
	};
	const lineCount = (el: Element) => {
		const r = document.createRange();
		r.selectNodeContents(el);
		// rects on one line overlap in height (a superscript, a smaller face); a new
		// line starts where a rect lies wholly below the band of the line before
		// the text's own rects (an inline block's box would span its lines)
		const rs: DOMRect[] = [];
		const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		for (let t = walk.nextNode(); t; t = walk.nextNode()) {
			// a typeset run is one box on one line: a limit under a sum lies below the sign,
			// on the same line
			if (t.parentElement?.closest('math')) continue;
			r.selectNodeContents(t);
			rs.push(...[...r.getClientRects()].filter((x) => x.width > 0.5));
		}
		for (const m of el.querySelectorAll('math')) {
			const box = m.getBoundingClientRect();
			if (box.width > 0.5) rs.push(box);
		}
		if (el.closest('math')) {
			const box = el.closest('math')!.getBoundingClientRect();
			if (box.width > 0.5) rs.push(box);
		}
		rs.sort((a, b) => a.top - b.top);
		let lines = 0;
		let bottom = -Infinity;
		for (const x of rs) {
			if (x.top >= bottom - 1) lines++;
			bottom = x.top >= bottom - 1 ? x.bottom : Math.max(bottom, x.bottom);
		}
		return lines;
	};
	for (const n of document.querySelectorAll(
		'[data-name], .chip, [data-box="chip"], .formula .nm, .words .nm'
	)) {
		if (lineCount(n) < 2) continue;
		// a phrase of Lean in an author's words breaks at its spaces; each name in it is measured
		if (n.querySelector('.nm')) continue;
		// a name wider than its whole line may break, after a dot or an underscore
		if (nowrapWidth(n as HTMLElement) > lineWidth(n) + 0.5) continue;
		// a name glued to the text before it (`IsClosed[Pseudo…`) breaks when the two are wider (defect 92)
		const glue = n.closest('.formula .gl');
		if (glue && nowrapWidth(glue as HTMLElement) > lineWidth(n) + 0.5) continue;
		brokenNames.push((n.textContent ?? '').trim().slice(0, 40));
	}

	// a column narrower than this (a deep row on a phone): findings kept apart
	const narrow: string[] = [];
	const NARROW = 120;

	// (a) units of the term tree: on one line when they fit one
	const splitUnits: string[] = [];
	for (const u of document.querySelectorAll<HTMLElement>('.formula .u')) {
		if (u.parentElement?.closest('.u') && lineCount(u.parentElement.closest('.u')!) < 2) continue;
		if (lineCount(u) < 2) continue;
		// a statement beside its `h :` has the line less the name (rule 9)
		const hd = u.parentElement?.matches('.headed')
			? u.parentElement.querySelector(':scope > .hd')
			: null;
		const room = lineWidth(u) - (hd ? hd.getBoundingClientRect().width + 4 : 0);
		if (nowrapWidth(u) <= room)
			(lineWidth(u) < NARROW ? narrow : splitUnits).push(
				`${(u.textContent ?? '').replace(/\s+/gu, ' ').trim().slice(0, 60)} @${Math.round(lineWidth(u))}px`
			);
	}

	// (b), (c): the words of each block in reading order, and where its lines end
	const JOIN = new Set(
		'= ≠ ≤ < ≥ > + - * / % ^ • ∘ ∧ ∨ → ↔ ∣ ∈ ∉ ⊆ ⊂ ⊇ ⊃ ∪ ∩ × ≡ ⊔ ⊓ ∆ ≃ ≅ ≈ ⊢'.split(' ')
	);
	const CONNECT = new Set(['by', 'By', 'from', 'From', 'using', 'Using', 'proves', 'that', 'and']);
	const signEnds: string[] = [];
	const connectEnds: string[] = [];
	const blocks = new Set<Element>();
	for (const f of document.querySelectorAll('.formula, [data-connect]')) {
		let c: Element | null = f;
		while (c && getComputedStyle(c).display.startsWith('inline')) c = c.parentElement;
		if (c) blocks.add(c);
	}
	for (const b of blocks) {
		const bw = Math.round(b.clientWidth);
		const words: {
			t: string;
			top: number;
			bottom: number;
			left: number;
			formula: boolean;
			/** The left edge of the phrase (a word and its formula) it is in. */
			phrase?: number;
		}[] = [];
		const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode(); n; n = walk.nextNode()) {
			const el = n.parentElement!;
			// typeset formulas count too (rule 7), their MathML text as words
			if (el.closest('.card, [role=tooltip], pre, .sr-only, [hidden]')) continue;
			const text = n.textContent ?? '';
			for (const m of text.matchAll(/\S+/gu)) {
				const r = document.createRange();
				r.setStart(n, m.index);
				r.setEnd(n, m.index + m[0].length);
				const rs = [...r.getClientRects()].filter((x) => x.width > 0);
				if (!rs.length) continue;
				const last = rs[rs.length - 1];
				const phrase = el.closest('.glue.phrase');
				words.push({
					t: m[0],
					top: Math.round(rs[0].top),
					bottom: last.bottom,
					left: rs[0].left,
					formula: !!el.closest('.formula'),
					phrase: phrase ? phrase.getBoundingClientRect().left : undefined
				});
			}
		}
		for (let i = 0; i + 1 < words.length; i++) {
			const [w, next] = [words[i], words[i + 1]];
			if (next.top < w.bottom - 2) continue; // same line
			const around = words
				.slice(Math.max(0, i - 3), i + 3)
				.map((x) => x.t)
				.join(' ')
				.concat(` @${bw}px`);
			if (w.formula && JOIN.has(w.t)) (bw < NARROW ? narrow : signEnds).push(around);
			// a formula on a line of its own, hung under its word, is not a word left at a line's
			// end (defect 112)
			const hung = w.phrase !== undefined && next.phrase === w.phrase && next.left > w.phrase + 4;
			if (!w.formula && CONNECT.has(w.t) && !hung)
				(bw < NARROW ? narrow : connectEnds).push(around);
		}
	}

	// formulas with no ranges from the data, by the place they are drawn in
	const noRanges: Record<string, number> = {};
	for (const f of document.querySelectorAll('[data-ranges="none"]')) {
		const place =
			f.closest('[data-place]')?.getAttribute('data-place') ??
			[...(f.parentElement?.classList ?? [])][0] ??
			f.parentElement?.tagName.toLowerCase() ??
			'?';
		noRanges[place] = (noRanges[place] ?? 0) + 1;
	}

	// the lines of a block of text, from its words: top, bottom, left edge and text of each
	type Band = { top: number; bottom: number; left: number; text: string };
	const bandsOf = (el: Element): Band[] => {
		const words: { t: string; r: DOMRect }[] = [];
		const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode(); n; n = walk.nextNode()) {
			if (n.parentElement?.closest('[role=tooltip]')) continue;
			for (const m of (n.textContent ?? '').matchAll(/[^\s\u2060]+/gu)) {
				const r = document.createRange();
				r.setStart(n, m.index);
				r.setEnd(n, m.index + m[0].length);
				for (const x of r.getClientRects()) if (x.width > 0.5) words.push({ t: m[0], r: x });
			}
		}
		words.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
		const out: Band[] = [];
		for (const w of words) {
			const b = out[out.length - 1];
			const mid = (w.r.top + w.r.bottom) / 2;
			if (b && mid > b.top && mid < b.bottom) {
				b.left = Math.min(b.left, w.r.left);
				b.text += ' ' + w.t;
				b.bottom = Math.max(b.bottom, w.r.bottom);
			} else out.push({ top: w.r.top, bottom: w.r.bottom, left: w.r.left, text: w.t });
		}
		return out;
	};
	const said = (el: Element, at = 50) =>
		`${(el.textContent ?? '').replace(/\s+/gu, ' ').trim().slice(0, at)} @${Math.round(window.innerWidth)}`;
	const emptyLine: string[] = [];
	const bracketAlone: string[] = [];
	const noIndent: string[] = [];
	const signAlone: string[] = [];
	for (const f of document.querySelectorAll<HTMLElement>('.formula.typeset')) {
		if (f.parentElement?.closest('.formula, .card, [role=tooltip]')) continue;
		// typeset, a line is the runs (each a MathML formula) whose middles share a band
		const lines: { top: number; bottom: number; text: string }[] = [];
		for (const m of f.querySelectorAll('math')) {
			const r = m.getBoundingClientRect();
			if (!r.width) continue;
			const line = lines.find((l) => r.top < l.bottom - 3 && r.bottom > l.top + 3);
			if (line) {
				line.text += m.textContent ?? '';
				line.top = Math.min(line.top, r.top);
				line.bottom = Math.max(line.bottom, r.bottom);
			} else lines.push({ top: r.top, bottom: r.bottom, text: m.textContent ?? '' });
		}
		if (lines.length > 1 && lines.some((l) => JOIN.has(l.text.trim())))
			(f.getBoundingClientRect().width < NARROW ? narrow : signAlone).push(said(f));
	}
	for (const f of document.querySelectorAll<HTMLElement>('.formula:not(.typeset, .clip)')) {
		if (f.parentElement?.closest('.formula, .card, [role=tooltip]')) continue;
		const bs = bandsOf(f);
		if (bs.length < 2) continue;
		const lh = parseFloat(getComputedStyle(f).lineHeight) || bs[0].bottom - bs[0].top;
		for (let i = 0; i + 1 < bs.length; i++)
			if (bs[i + 1].top - bs[i].bottom > 0.8 * lh) {
				emptyLine.push(said(f));
				break;
			}
		if (bs.some((b, i) => i > 0 && /^[)\]}⟩⌋⌉,;]+$/u.test(b.text.replace(/\s/gu, ''))))
			bracketAlone.push(said(f));
		// a sign of the formula alone on a line: it belongs with what it joins (rule 7)
		if (bs.some((b) => JOIN.has(b.text.trim())))
			(f.getBoundingClientRect().width < NARROW ? narrow : signAlone).push(said(f));
		if (
			f.hasAttribute('data-block') &&
			bs.length >= 3 &&
			bs.every((b) => Math.abs(b.left - bs[0].left) < 1)
		)
			noIndent.push(said(f));
	}
	// a label and what it labels share their first line
	const labelAlone: string[] = [];
	/**
	 * The width of the labelled formula's first piece: the innermost unit of the break
	 * structure that holds its first word (a binder's head is one), or that word.
	 */
	const firstWordAfter = (lab: Element, box: Element): number => {
		const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
		for (let n = walk.nextNode(); n; n = walk.nextNode()) {
			if (lab.contains(n) || !(lab.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING))
				continue;
			const m = /[^\s\u2060]+/u.exec(n.textContent ?? '');
			if (!m) continue;
			const unit = n.parentElement?.closest('.u');
			if (unit && box.contains(unit) && !unit.contains(lab))
				return nowrapWidth(unit as HTMLElement);
			const r = document.createRange();
			r.setStart(n, m.index);
			r.setEnd(n, m.index + m[0].length);
			return r.getBoundingClientRect().width;
		}
		return 0;
	};
	for (const lab of document.querySelectorAll<HTMLElement>(
		'.labelled > .turnstile, .stated > .turnstile, .formula .hd, .case-head > .case, .line.tagged > .case'
	)) {
		const box = lab.closest('.labelled, .stated, .headed, .case-head, .line')!;
		const r = lab.getBoundingClientRect();
		if (!r.width) continue;
		const mid = (r.top + r.bottom) / 2;
		const own = bandsOf(lab)
			.map((b) => b.text)
			.join(' ');
		const band = bandsOf(box).find((b) => mid > b.top - 2 && mid < b.bottom + 2);
		// rule 9 allows it where the formula's first piece cannot fit beside the label
		const room = (box.parentElement ?? box).getBoundingClientRect().right - r.right;
		if (firstWordAfter(lab, box) + 4 > room) continue;
		if (!band || band.text.trim() === own.trim())
			(box.getBoundingClientRect().width < NARROW ? narrow : labelAlone).push(
				`${own} | ${said(box, 40)}`
			);
	}
	// a label sits at the first line of what it labels, never below it (defect 77)
	const labelLate: string[] = [];
	for (const lab of document.querySelectorAll<HTMLElement>(
		'[data-connect] > .word, .labelled > .turnstile, .stated > .turnstile, .case-head > .case, .line.tagged > .case, .group > .w'
	)) {
		const next = lab.nextElementSibling;
		const r = lab.getBoundingClientRect();
		if (!next || !r.width || lab.closest('.card, [role=tooltip]')) continue;
		// typeset, a line is the runs (each a MathML formula) that share a band: a script is
		// not a line of its own
		const maths = [...next.querySelectorAll('math')].map((m) => m.getBoundingClientRect());
		const bs: { top: number; bottom: number }[] = maths.length ? [] : bandsOf(next);
		for (const m of maths.filter((m) => m.width > 0).sort((a, b) => a.top - b.top)) {
			const line = bs.find((l) => m.top < l.bottom - 3 && m.bottom > l.top + 3);
			if (line) {
				line.top = Math.min(line.top, m.top);
				line.bottom = Math.max(line.bottom, m.bottom);
			} else bs.push({ top: m.top, bottom: m.bottom });
		}
		if (bs.length < 2) continue;
		if ((r.top + r.bottom) / 2 > bs[0].bottom + 1)
			labelLate.push(`${(lab.textContent ?? '').trim()} | ${said(next, 40)}`);
	}
	// a sign alone on a line inside a chip: `←` above the name it reverses (rule 7, defect 79)
	for (const c of document.querySelectorAll<HTMLElement>('[data-box="chip"]')) {
		if (c.closest('.card, [role=tooltip]')) continue;
		const bs = bandsOf(c);
		if (bs.length > 1 && bs.some((b) => JOIN.has(b.text.trim()) || /^[←→]$/u.test(b.text.trim())))
			(c.getBoundingClientRect().width < NARROW ? narrow : signAlone).push(said(c));
	}
	// the tick shares its line with words
	const tickAlone: string[] = [];
	for (const t of document.querySelectorAll<HTMLElement>('.line .closed')) {
		const r = t.getBoundingClientRect();
		if (!r.width) continue;
		const mid = (r.top + r.bottom) / 2;
		const line = t.closest('.line')!;
		if (!bandsOf(line).some((b) => mid > b.top - 2 && mid < b.bottom + 2))
			(line.getBoundingClientRect().width < NARROW ? narrow : tickAlone).push(said(line));
	}
	// nothing drawn smaller than 11 px (a script inside typeset mathematics is the type's own)
	const tooSmall: string[] = [];
	const seen = new Set<string>();
	for (const el of document.querySelectorAll<Element>('body *')) {
		if (el.closest('math, .sr-only, [hidden], .card, [role=tooltip]')) continue;
		if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())) continue;
		const cs = getComputedStyle(el);
		const size = parseFloat(cs.fontSize);
		if (size >= 10.95 || cs.visibility === 'hidden' || cs.display === 'none') continue;
		const r = el.getBoundingClientRect();
		if (!r.width || !r.height) continue;
		const key = `${el.tagName.toLowerCase()}.${[...el.classList].filter((c) => !c.startsWith('svelte')).join('.')} ${size}px`;
		if (!seen.has(key)) {
			seen.add(key);
			tooSmall.push(`${key} "${(el.textContent ?? '').trim().slice(0, 20)}"`);
		}
	}
	// a mark (a fold triangle) beside a box or inside it, never on its border
	const markOnBorder: string[] = [];
	const bordered = out.filter((b) => b.border);
	for (const fold of document.querySelectorAll<HTMLElement>('.fold')) {
		const r = fold.querySelector('svg')?.getBoundingClientRect() ?? fold.getBoundingClientRect();
		if (!r.width) continue;
		// a fold partly under a panel that stays in view (the stage, sticky) is covered by it, not drawn on its border
		const covered = [r.top + 1, r.bottom - 1].some((y) => {
			if (y < 0 || y >= innerHeight) return false;
			const hit = document.elementFromPoint((r.left + r.right) / 2, y);
			return !!hit && !fold.contains(hit);
		});
		if (covered) continue;
		const [left, right] = [r.left + scrollX, r.right + scrollX];
		const [top, bottom] = [r.top + scrollY, r.bottom + scrollY];
		for (const b of bordered) {
			const x = b;
			const overlaps = right > x.x && left < x.x + x.w && bottom > x.y && top < x.y + x.h;
			const inside =
				left >= x.x + 2 && right <= x.x + x.w - 2 && top >= x.y + 2 && bottom <= x.y + x.h - 2;
			if (overlaps && !inside) markOnBorder.push(`fold on ${b.sig} "${b.text.slice(0, 30)}"`);
		}
	}

	nowrapStyle.remove();
	return {
		boxes: out,
		adjacent,
		highlightReach,
		brokenNames,
		breaks: { splitUnits, signEnds, connectEnds, narrow, noRanges },
		lines: {
			emptyLine,
			bracketAlone,
			noIndent,
			signAlone,
			labelAlone,
			labelLate,
			tickAlone,
			tooSmall,
			markOnBorder
		}
	};
}
