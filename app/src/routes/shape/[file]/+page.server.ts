import type { EntryGenerator } from './$types';

/** A trial (briefShape.md): prerendered for the six proofs it is judged on, linked from nowhere. */
export const entries: EntryGenerator = () =>
	[
		'infinitely-many-primes',
		'cantor',
		'sqrt-two-irrational',
		'bertrand',
		'imo-1988-q6',
		'learn-known-and-left-to-prove'
	].map((file) => ({ file }));
