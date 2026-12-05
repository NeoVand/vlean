import { describe, expect, it } from 'vitest';
import { cutQuote, cutQuotes, QUOTE_MAX } from './long';

describe('Lean quoted in a sentence', () => {
	it('is left as it is up to sixty characters', () => {
		const s = 'Nat.le_trans (Nat.le_add_right a b) (Nat.le_of_lt h)';
		expect(s.length).toBeLessThanOrEqual(QUOTE_MAX);
		expect(cutQuote(s)).toBe(s);
	});

	it('is cut at a space and ends in "…" when it is longer', () => {
		const s =
			'show ∃ s, Maximal (· ∈ sets β) s by refine zorn_subset _ fun c hc hcc ↦ ⟨⋃₀ c, fun i x ⟨p, hpc, hxp⟩ y ⟨q, hqc, hyq⟩ hi ↦ ?_, fun _ ↦ subset_sUnion_of_mem⟩';
		expect(cutQuote(s)).toBe('show ∃ s, Maximal (· ∈ sets β) s by refine …');
	});

	it('is cut inside a name only when there is no space to cut at', () => {
		const s = 'a'.repeat(80);
		expect(cutQuote(s)).toBe(`${'a'.repeat(44)} …`);
	});

	it('touches only quoted Lean: words and mathematics stay whole', () => {
		const long = 'x '.repeat(50).trim();
		const say = cutQuotes([
			{ t: 'text', s: long },
			{ t: 'math', f: { text: long } },
			{ t: 'code', s: long }
		]);
		expect(say[0]).toEqual({ t: 'text', s: long });
		expect(say[1]).toEqual({ t: 'math', f: { text: long } });
		expect(say[2].t === 'code' && say[2].s.endsWith(' …') && say[2].s.length < 50).toBe(true);
	});
});
