import { describe, expect, it } from 'vitest';
import { unroot, unrootName } from './rootname';

const known = (n: string) => ['Prime', 'irreducible_iff_prime', 'Prime.two_le'].includes(n);

describe('_root_: drawn without the prefix', () => {
	it('cuts the prefix before a known constant and shifts the pieces', () => {
		const { f, rooted } = unroot(
			{ text: '¬_root_.Prime ↑p', terms: [{ s: 1, e: 16, k: 'app', head: 'Prime' }] as never },
			known
		);
		expect(f.text).toBe('¬Prime ↑p');
		expect(f.terms).toMatchObject([{ s: 1, e: 9 }]);
		expect([...rooted]).toEqual(['Prime']);
	});

	it('keeps a prefix before an unknown name, and a name that only ends in it', () => {
		expect(unroot({ text: '_root_.Foo x' }, known).f.text).toBe('_root_.Foo x');
		expect(unroot({ text: 'a_root_.Prime' }, known).f.text).toBe('a_root_.Prime');
	});

	it('names and rules as written', () => {
		expect(unrootName('_root_.irreducible_iff_prime', known)).toBe('irreducible_iff_prime');
		expect(unrootName('← _root_.Prime.two_le', known)).toBe('← Prime.two_le');
		expect(unrootName('Nat.Prime', known)).toBe('Nat.Prime');
	});
});
