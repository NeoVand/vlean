/**
 * The rules of `design/polish.md` ("Tests that pin it"), read off one page's
 * measurement. Each violation names its rule, the box and what was found.
 */
import { KINDS, TOLERANCE, kindOf, type Geometry, type Kind } from './kinds.ts';
import type { PageMeasure, Measured } from './measure.ts';

export type Rule =
	| 'no kind'
	| 'padding'
	| 'radius'
	| 'height'
	| 'type'
	| 'capitals'
	| 'insets'
	| 'panel edge'
	| 'room'
	| 'cut'
	| 'adjacent highlights'
	| 'highlight reach'
	| 'broken name'
	| 'split unit'
	| 'sign ends line'
	| 'connecting word ends line'
	| 'empty line'
	| 'bracket alone'
	| 'no indent'
	| 'sign alone'
	| 'label alone'
	| 'label late'
	| 'tick alone'
	| 'too small'
	| 'mark on border';

export interface Violation {
	rule: Rule;
	sig: string;
	text: string;
	detail: string;
}

const near = (a: number, b: number, t = TOLERANCE.geometry) => Math.abs(a - b) <= t;

/** The boxes the rules apply to: not page chrome running edge to edge. */
export function counted(b: Measured): boolean {
	return !b.edgeToEdge;
}

function geometry(b: Measured, kind: Kind, out: Violation[]) {
	const g: Geometry = KINDS[kind];
	const v = (rule: Rule, detail: string) => out.push({ rule, sig: b.sig, text: b.text, detail });
	const [pt, pr, pb, pl] = b.pad;
	const [bt, , bb] = b.bw;
	// joined controls: the segments carry the padding, the outline holds them
	if (g.width !== undefined && !near(b.w, g.width)) v('height', `width ${b.w}, want ${g.width}`);
	if (g.padX !== null && !b.joined && (!near(pl, g.padX) || !near(pr, g.padX)))
		v('padding', `sides ${pl}/${pr}, want ${g.padX}`);
	if (g.padY !== null && !b.joined && !near(pt + pb, 2 * g.padY))
		v(
			'padding',
			`above+below ${pt}+${pb}, want ${g.padY}+${g.padY} (a face's correction may move it between them)`
		);
	if (!near(b.radius, g.radius)) v('radius', `${b.radius}, want ${g.radius}`);
	if (g.height !== null && b.ti && b.ti.lines === 1 && !near(b.h, g.height))
		v('height', `${b.h}, want ${g.height}`);
	if (g.size !== null && !near(b.fs, g.size)) v('type', `size ${b.fs}, want ${g.size}`);
	void bt;
	void bb;
}

export function check(m: PageMeasure): Violation[] {
	const out: Violation[] = [];
	for (const b of m.boxes) {
		if (!counted(b)) continue;
		const v = (rule: Rule, detail: string) => out.push({ rule, sig: b.sig, text: b.text, detail });
		const kind = kindOf(b.box, b.size, b.icon);
		if (!kind) v('no kind', b.box ? `data-box="${b.box}" is not a kind` : 'no data-box');
		else geometry(b, kind, out);
		const t = b.ti;
		// the capitals: of the first line in a fact of several lines (measure.ts); a chip or a
		// control of several lines is a fault of its own (a broken name, a cut), not judged here,
		// nor a typeset box, whose pieces' rectangles do not count its lines
		const judged = t && (t.lines === 1 || (!t.math && (b.box === 'formula' || b.box === 'tag')));
		if (t && judged && Math.abs(t.capOff) > TOLERANCE.capitals)
			v('capitals', `off centre by ${t.capOff}${t.lines > 1 ? ' (first line)' : ''}`);
		if (t && t.lines === 1) {
			// side insets: equal where the box is as wide as its text needs
			if (!b.wide && Math.abs(t.insL - t.insR) > TOLERANCE.capitals)
				v('insets', `left ${t.insL}, right ${t.insR}`);
		}
		if (t && (t.insL < TOLERANCE.room || (!b.wide && t.insR < TOLERANCE.room)))
			v('room', `text ${t.insL} / ${t.insR} px from the sides`);
		if (t && (t.inkT < TOLERANCE.room - 1 || t.inkB < TOLERANCE.room - 1))
			v('room', `ink ${t.inkT} / ${t.inkB} px from top and bottom`);
		if (b.cut) v('cut', 'text clipped');
		if (b.panel && !b.nested && kind !== 'panel' && (b.border || b.fill)) {
			const left = b.x;
			if (
				left < b.panel.left - TOLERANCE.geometry ||
				b.x + b.w > b.panel.right + TOLERANCE.geometry
			)
				v('panel edge', `box ${left}–${left + b.w}, panel ${b.panel.left}–${b.panel.right}`);
			else if (b.block && !near(left, b.panel.left))
				v('panel edge', `block starts at ${left}, the panel's edge is ${b.panel.left}`);
		}
	}
	for (const a of m.adjacent)
		out.push({
			rule: 'adjacent highlights',
			sig: 'mark',
			text: `${a.a}|${a.b}`,
			detail: 'two shapes, one run'
		});
	for (const h of m.highlightReach)
		if (h.padded || !near(h.reach, 1, 0.25))
			out.push({
				rule: 'highlight reach',
				sig: 'mark',
				text: h.text,
				detail: h.padded
					? 'padded (moves the glyphs)'
					: `reaches ${h.reach} px past the glyphs, want 1`
			});
	for (const n of m.brokenNames)
		out.push({ rule: 'broken name', sig: 'name', text: n, detail: 'broken across lines' });
	for (const u of m.breaks.splitUnits)
		out.push({ rule: 'split unit', sig: 'unit', text: u, detail: 'fits one line, lies on two' });
	for (const u of m.breaks.signEnds)
		out.push({ rule: 'sign ends line', sig: 'line', text: u, detail: 'the sign should lead' });
	for (const u of m.breaks.connectEnds)
		out.push({
			rule: 'connecting word ends line',
			sig: 'line',
			text: u,
			detail: 'goes with what it introduces'
		});
	const lines: [Rule, string[], string][] = [
		['empty line', m.lines.emptyLine, 'no empty line inside a formula (rule 10)'],
		['bracket alone', m.lines.bracketAlone, 'ends the last line of what it closes (rule 10)'],
		['no indent', m.lines.noIndent, 'a continued line steps in by its level (rule 8)'],
		['sign alone', m.lines.signAlone, 'a sign stays with what it joins (rule 7)'],
		['label alone', m.lines.labelAlone, 'the formula starts beside its label (rule 9)'],
		[
			'label late',
			m.lines.labelLate,
			'a label sits at the first line of what it labels (defect 77)'
		],
		['tick alone', m.lines.tickAlone, 'takes the last word with it (rule 11)'],
		['too small', m.lines.tooSmall, 'nothing smaller than 11 px'],
		['mark on border', m.lines.markOnBorder, 'a mark is beside a box or inside it']
	];
	for (const [rule, list, detail] of lines)
		for (const t of list) out.push({ rule, sig: 'line', text: t, detail });
	return out;
}

/** Violations counted by rule. */
export function tally(vs: Violation[]): Record<string, number> {
	const t: Record<string, number> = {};
	for (const v of vs) t[v.rule] = (t[v.rule] ?? 0) + 1;
	return t;
}
