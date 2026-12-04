/**
 * Syntax kinds, grouped. The key is the last segment of the Lean syntax kind
 * (`Lean.Parser.Tactic.rwSeq` → `rwSeq`), with guillemets removed. These
 * tables only refine a move that the measured effect already constrains;
 * see `classify` in `tactic.ts`.
 */

export function kindKey(kind: string): string {
	const k = kind.replace(/[«»]/g, '');
	// Keep combinator names like `tactic_<;>_` whole; otherwise take the last segment.
	if (k.includes('<;>')) return 'tactic_<;>_';
	const i = k.lastIndexOf('.');
	return i >= 0 ? k.slice(i + 1) : k;
}

const set = (...xs: string[]) => new Set(xs);

/** Bullets and case headers: not moves, the headers of the blocks they open. */
export const BULLETS = set('cdot', 'case', "case'", 'next', 'nextTactic');

/** Combinators that run other tactics; shown as the header of their block. */
export const COMBINATORS = set(
	'tactic_<;>_',
	'allGoals',
	'anyGoals',
	'tacticOn_goal_=>_',
	'focus',
	'first',
	'tacticTry_',
	'tacticRepeat_',
	'tacticIterate____',
	'paren',
	'calcTactic'
);

/** Tactics that only change the scope for the tactics after them. Their block is flattened. */
export const WRAPPERS = set('classical', 'open', 'set_option', 'tacticClassical_');

/** The separator token of a tactic sequence: never a row. */
export const SEPARATORS = set(';');

export const MACHINE = set(
	'simp',
	'simpa',
	'simpAll',
	'dsimp',
	'normNum',
	'normNum1',
	'omega',
	'linarith',
	'nlinarith',
	'ring',
	'ring1',
	'ringNF',
	'ring_nf',
	'positivity',
	'gcongr',
	'grind',
	'decide',
	'aesop',
	'field',
	'fieldSimp',
	'funPropTacStx',
	'tacticNorm_cast__',
	'pushCast',
	'tacticRfl',
	'tauto',
	'trivial',
	'bound',
	'polyrith',
	'abel',
	'linearCombination',
	'nativeDecide',
	'tacticSimp_arith_',
	'exact?',
	'continuity',
	'measurability'
);

export const REWRITE = set(
	'rwSeq',
	'rwa',
	'rewriteSeq',
	'grwSeq',
	'conv',
	'convLHS',
	'convRHS',
	'nthRewriteSeq',
	'simpRw',
	'rwaAt',
	'tacticSimp_rw___',
	'unfold',
	'specialize',
	'contrapose',
	'contrapose!',
	'pushNeg',
	'rwMod_cast'
);

export const DEFINE = set('setTactic', 'tacticLet__', 'tacticSet_', 'let', 'letTactic');
export const HAVE = set('tacticHave__', 'tacticHave_', 'have', 'replace', 'tacticHaveI_', 'haveI');
export const SUFFICES = set('tacticSuffices_', 'suffices');
export const INTRO = set('intro', 'intros', 'rintro', 'ext', 'introMatch');
export const BY_CONTRA = set('byContra', 'byContra!', 'by_contra', 'byContra_');
export const DESTRUCT = set('obtain', 'rcases', 'choose', 'cases', 'casesM', 'rcases?');
export const INDUCTION = set('induction', "induction'", 'inductionAlts');
export const SPLIT = set(
	'cases',
	'induction',
	"induction'",
	'byCases',
	'byCases!',
	'split',
	'splitIfs',
	'constructor',
	'intervalCases',
	'finCases',
	'refineLift'
);
export const BY_CASES = set('byCases', 'byCases!', 'by_cases');
export const TERM_GIVING = set(
	'exact',
	'apply',
	'refine',
	"refine'",
	'exacts',
	'convert',
	'convert!',
	'assumption',
	'useSyntax',
	'exists',
	'existsIntro',
	'applyRules',
	'exactModCast'
);
export const WITNESS_TACTICS = set('useSyntax', 'exists', 'existsIntro', 'use!');
export const RESTATE = set('show', 'change', 'changeAt', 'tacticShow_', 'exfalso');

/** Constructors whose first explicit argument is a witness the author supplies. */
export const WITNESS_HEADS: Record<string, number> = {
	'Exists.intro': 2,
	'Subtype.mk': 2,
	'Sigma.mk': 2,
	'PSigma.mk': 2
};

/** Constructors that pair two proofs: a step with this head proves two things. */
export const PAIR_HEADS = set('And.intro', 'Iff.intro', 'Prod.mk', 'PProd.mk');

/** Term kinds that carry the structure of a term-mode proof. */
export const TERM_STRUCTURAL = set(
	'fun',
	'have',
	'let',
	'show',
	'suffices',
	'anonymousCtor',
	'byTactic',
	'calc',
	'match',
	'haveI',
	'letI'
);
