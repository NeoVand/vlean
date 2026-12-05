import { describe, expect, it } from 'vitest';
import { sameDrawing } from './settle';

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
