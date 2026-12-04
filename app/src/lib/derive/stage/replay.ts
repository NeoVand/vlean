/**
 * Stability: the stage at a row is laid out with the rails of the row before
 * it (in reading order), which was laid out with the rails of the row before
 * that, back to the statement. Computed once per declaration, on demand.
 */
import { allRows } from '../folding';
import { boardAfter } from '../state';
import type { ProofModel, Row } from '../types';
import { memoryOf, stageOf, type Memory, type Stage } from './index';

interface Replay {
	order: Map<string, number>;
	rows: (Row | null)[];
	done: Map<number, Map<string, Stage>>;
}

const cache = new WeakMap<ProofModel, Replay>();

function replayOf(model: ProofModel): Replay {
	let r = cache.get(model);
	if (!r) {
		const rows: (Row | null)[] = [null, ...allRows(model)];
		r = {
			rows,
			order: new Map(rows.map((row, i) => [row?.id ?? 'start', i])),
			done: new Map()
		};
		cache.set(model, r);
	}
	return r;
}

/** The stage of each goal on the board after `row` (null: the start), by goal key. */
export function stagesAfter(model: ProofModel, row: Row | null): Map<string, Stage> {
	const r = replayOf(model);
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
