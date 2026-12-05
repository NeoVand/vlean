import { describe, expect, it } from 'vitest';
import { inRanks, PAST, RANK, ROOM, sameDrawing, together, trimFor, WOBBLE } from './settle';

describe('two drawings are the same when no number moved by a reader’s pixel', () => {
	it('takes a number that moved by a hair, on a rounding edge, as the same', () => {
		expect(
			sameDrawing('{"d":"M 412.45001220703125 314.87"}', '{"d":"M 412.4499816894531 314.87"}')
		).toBe(true);
		expect(sameDrawing('{"w":1200,"h":541.5}', '{"w":1200,"h":542}')).toBe(true);
	});
	it('takes a move of a pixel, or another shape, as a change', () => {
		expect(sameDrawing('{"h":541}', '{"h":542}')).toBe(false);
		expect(sameDrawing('{"cut":["k10"]}', '{"cut":["g4","k10"]}')).toBe(false);
		expect(sameDrawing('M 1 2 H 3', 'M 1 2 V 3')).toBe(false);
	});
});

/** The trims a unit gets over passes that measure these rooms in turn, and how often it moved. */
function passes(rooms: number[], start = 0) {
	let trim = start;
	let moves = 0;
	const seen: number[] = [];
	for (const room of rooms) {
		const next = trimFor(trim, room);
		if (next !== trim) moves++;
		trim = next;
		seen.push(trim);
	}
	return { trim, moves, seen };
}
const turns = (a: number, b: number, n = 12) =>
	Array.from({ length: n }, (_, i) => (i % 2 ? b : a));

describe('the trim at a unit’s end', () => {
	it('begins for a room of 2 px and no smaller', () => {
		expect(trimFor(0, 1.99)).toBe(0);
		expect(trimFor(0, ROOM)).toBe(ROOM);
		expect(trimFor(0, 7.12)).toBe(7.12);
	});
	it('rests when a room measures now one value and now another, less than the wobble apart', () => {
		// Firefox: about 1.15 px on one pass and none on the next
		expect(passes(turns(1.15, 0)).moves).toBe(0);
		// about the edge of what counts as room, either value first
		expect(passes(turns(2.1, 1.9)).moves).toBe(1);
		expect(passes(turns(1.9, 2.1)).moves).toBe(1);
		// one value over the edge and one well under: set, brought down, then left
		for (const [a, b] of [
			[2.15, 1.0],
			[1.0, 2.15],
			[3.1, 1.95],
			[2.4, 0.95]
		]) {
			const p = passes(turns(a, b));
			expect(p.moves, `${a} and ${b}`).toBeLessThanOrEqual(2);
			expect(new Set(p.seen.slice(2)).size, `${a} and ${b}`).toBe(1);
		}
	});
	it('never stands more than half a pixel past the room measured', () => {
		for (let before = 0; before <= 8; before += 0.37)
			for (let room = 0; room <= 8; room += 0.29)
				expect(trimFor(before, room) - room, `${before} then ${room}`).toBeLessThanOrEqual(
					PAST + 1e-9
				);
		// a face loads and the room shrinks under a trim that is set
		expect(trimFor(2, 0.5)).toBe(0.5);
		expect(trimFor(2, 0.1)).toBe(0);
		expect(trimFor(2, 1.6)).toBe(2);
	});
	it('follows a room that grew by more than the wobble', () => {
		expect(trimFor(2, 2 + WOBBLE)).toBe(2);
		expect(trimFor(2, 5.6)).toBe(5.6);
		// a small trim left from a wobble is not made into one under 2 px
		expect(trimFor(0.4, 1.95)).toBe(0.4);
	});
});

describe('looks run together, turn by turn', () => {
	it('runs every look’s reads, then every look’s writes', () => {
		const log: string[] = [];
		const look = (name: string) =>
			(function* () {
				log.push(`${name} reads`);
				yield;
				log.push(`${name} writes`);
				yield;
				log.push(`${name} reads again`);
			})();
		together([look('a'), undefined, look('b')]);
		expect(log).toEqual([
			'a reads',
			'b reads',
			'a writes',
			'b writes',
			'a reads again',
			'b reads again'
		]);
	});
	it('ends the other looks when one throws, so that each ends its wait, and tells the error', () => {
		const ended: string[] = [];
		const throws = (function* () {
			try {
				yield;
				throw new Error('a look that fails');
			} finally {
				ended.push('first');
			}
		})();
		const waits = (function* () {
			try {
				yield;
				yield;
				yield;
			} finally {
				ended.push('second');
			}
		})();
		expect(() => together([throws, waits])).toThrow('a look that fails');
		expect(ended).toEqual(['first', 'second']);
	});
});

describe('the looks of a pass run in ranks', () => {
	it('begins no look of a rank before every look of the ranks before it has ended', () => {
		const log: string[] = [];
		const turns = (name: string, n: number) =>
			function* () {
				for (let i = 0; i < n; i++) {
					log.push(`${name} ${i % 2 ? 'writes' : 'reads'}`);
					yield;
				}
				log.push(`${name} ends`);
			};
		const page = () => void log.push('page reads');
		inRanks([
			[page, RANK.page],
			[turns('fit', 2), RANK.fit],
			[turns('hug A', 6), RANK.drawing],
			[turns('hug B', 2), RANK.drawing]
		]);
		const at = (s: string) => log.indexOf(s);
		expect(at('page reads')).toBeGreaterThan(at('fit ends'));
		expect(at('fit reads')).toBeGreaterThan(at('hug A ends'));
		expect(at('fit reads')).toBeGreaterThan(at('hug B ends'));
		// within a rank, still turn by turn
		expect(log.slice(0, 4)).toEqual(['hug A reads', 'hug B reads', 'hug A writes', 'hug B writes']);
	});
});
