import { describe, expect, it } from 'vitest';
import { creditOf } from './credit';

describe('a file’s credit, from its header comment (polish.md, 3e)', () => {
	it('reads the authors and the licence', () => {
		const src = `/-
Copyright (c) 2020 Patrick Stevens. All rights reserved.
Released under Apache 2.0 license as described in the file LICENSE.
Authors: Patrick Stevens, Bolton Bailey
-/
module`;
		expect(creditOf(src)).toEqual({
			authors: ['Patrick Stevens', 'Bolton Bailey'],
			licence: 'Apache 2.0'
		});
	});
	it('follows an authors’ line onto the next', () => {
		const src = `/-
Released under Apache 2.0 license as described in the file LICENSE.
Authors: Reid Barton, Johan Commelin,
  Patrick Massot
-/`;
		expect(creditOf(src)?.authors).toEqual(['Reid Barton', 'Johan Commelin', 'Patrick Massot']);
	});
	it('credits nobody without the header', () => {
		expect(creditOf('/-- A docstring -/\ntheorem t : True := trivial')).toBeNull();
		expect(creditOf('theorem t : True := trivial')).toBeNull();
	});
});
