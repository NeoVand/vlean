/**
 * Stability: the stage at a row is laid out with the rails of the row before
 * it (in reading order), which was laid out with the rails of the row before
 * that, back to the statement. Computed once per declaration, on demand.
 */
import { allRows } from '../folding';
import type { StepState } from '../chain';
import { boardAfter, boardAtStep } from '../state';
import type { ProofModel, Row } from '../types';
import { memoryOf, stageOf, type Memory, type Stage } from './index';

interface Replay {
	order: Map<string, number>;
	rows: (Row | null)[];
	done: Map<number, Map<string, Stage>>;
	/** States inside a row (a line of its chain), by `row@step:side`. */
	inside: Map<string, Map<string, Stage>>;
}

const cache = new WeakMap<ProofModel, Replay>();

function replayOf(model: ProofModel): Replay {
	let r = cache.get(model);
	if (!r) {
		const rows: (Row | null)[] = [null, ...allRows(model)];
		r = {
			rows,
			order: new Map(rows.map((row, i) => [row?.id ?? 'start', i])),
			done: new Map(),
			inside: new Map()
		};
		cache.set(model, r);
	}
	return r;
}

/**
 * The stage of each goal on the board after `row` (null: the start), by goal
 * key. With `inside`, at a state inside the row (a line of its chain): laid out
 * with the rails of the row before it, as the row itself is, so that marks do
 * not jump between the lines of a chain and the row.
 */
export function stagesAfter(
	model: ProofModel,
	row: Row | null,
	inside?: StepState | null
): Map<string, Stage> {
	const r = replayOf(model);
	if (row && inside) {
		const key = `${row.id}@${inside.step}:${inside.side}`;
		const hit = r.inside.get(key);
		if (hit) return hit;
		const i = r.order.get(row.id) ?? 0;
		const prev = i > 0 ? stagesAfter(model, r.rows[i - 1]) : undefined;
		const memory = prev ? memoryOf([...prev.values()]) : undefined;
		const stages = new Map<string, Stage>();
		for (const g of boardAtStep(model, row, inside).goals)
			stages.set(g.key, stageOf(g, memory, false));
		r.inside.set(key, stages);
		return stages;
	}
	const at = r.order.get(row?.id ?? 'start') ?? 0;
	let from = at;
	while (from > 0 && !r.done.has(from - 1)) from--;
	let memory: Memory | undefined =
		from > 0 ? memoryOf([...r.done.get(from - 1)!.values()]) : undefined;
	for (let i = from; i <= at; i++) {
		let stages = r.done.get(i);
		if (!stages) {
			stages = new Map();
			for (const g of boardAfter(model, r.rows[i]).goals)
				stages.set(g.key, stageOf(g, memory, i === 0));
			r.done.set(i, stages);
		}
		memory = memoryOf([...stages.values()]);
	}
	return r.done.get(at)!;
}

/** A stage with nothing in it: nothing drawn, tagged or listed, no line and no set picture. */
export function stageIsEmpty(s: Stage): boolean {
	return (
		!s.counts.drawn.length &&
		!s.counts.tagged.length &&
		!s.counts.listed.length &&
		!s.axes.length &&
		!s.sets
	);
}

const everEmpty = new WeakMap<ProofModel, boolean>();

/** Whether the stage has nothing at any state of the proof (its rows, not the lines inside them). */
export function stageNeverDraws(model: ProofModel): boolean {
	let v = everEmpty.get(model);
	if (v === undefined) {
		const r = replayOf(model);
		stagesAfter(model, r.rows[r.rows.length - 1]);
		v = [...r.done.values()].every((m) => [...m.values()].every(stageIsEmpty));
		everEmpty.set(model, v);
	}
	return v;
}
