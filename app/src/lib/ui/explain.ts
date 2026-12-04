/**
 * A sign of ours answers for itself where it stands (polish.md, round 3):
 * pointing at it, or reaching it by keyboard, shows its one sentence (SIGNS in
 * the phrasebook, the same the "?" panel lists) in a small tip under it,
 * inside the window and off the line pointed at. An attachment:
 * `{@attach explain(SIGNS.turnstile)}`.
 */
let tip: HTMLElement | null = null;
let owner: Element | null = null;
let n = 0;

function show(el: Element, sentence: string) {
	hide();
	owner = el;
	tip = document.createElement('div');
	tip.className = 'sign-tip';
	tip.id = `sign-tip-${++n}`;
	tip.setAttribute('role', 'tooltip');
	tip.textContent = sentence;
	document.body.append(tip);
	el.setAttribute('aria-describedby', tip.id);
	const r = el.getBoundingClientRect();
	const t = tip.getBoundingClientRect();
	const w = document.documentElement.clientWidth;
	const x = Math.max(8, Math.min(r.left, w - t.width - 8));
	const below = r.bottom + 6;
	const y =
		below + t.height > window.innerHeight - 8 && r.top - 6 - t.height >= 8
			? r.top - 6 - t.height
			: below;
	tip.style.left = `${x}px`;
	tip.style.top = `${y}px`;
}

function hide() {
	owner?.removeAttribute('aria-describedby');
	tip?.remove();
	tip = null;
	owner = null;
}

export function explain(sentence: string) {
	return (el: HTMLElement | SVGElement) => {
		const on = () => show(el, sentence);
		const off = () => {
			if (owner === el) hide();
		};
		el.addEventListener('pointerenter', on);
		el.addEventListener('pointerleave', off);
		el.addEventListener('focusin', on);
		el.addEventListener('focusout', off);
		return () => {
			off();
			el.removeEventListener('pointerenter', on);
			el.removeEventListener('pointerleave', off);
			el.removeEventListener('focusin', on);
			el.removeEventListener('focusout', off);
		};
	};
}
