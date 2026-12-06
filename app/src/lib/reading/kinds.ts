/**
 * Lean that is not a proof, read in sentences: a definition, a short name, a definition by
 * cases, a type and its forms, a record and its fields, a structure a type can have, an
 * instance, a notation, a command that asks Lean something. Read from the model in
 * `derive/defn.ts` (Lean's record of each declaration), never with a proof's words.
 */
import {
	casesOf,
	casesStep,
	derivedOf,
	formsOf,
	givenLineOf,
	infoOf,
	instanceOf,
	notationText,
	ownerOf,
	recordOf,
	recursionOf,
	signOf,
	toBuildOf,
	type GivenThing
} from '#lib/derive/defn.js';
import { indexOf } from '#lib/derive/model.js';
import type { Declaration, LeanFile } from '#lib/derive/index.js';
import type { Formula } from '#lib/derive/types.js';
import {
	code,
	factSay,
	list,
	math,
	objectsOf,
	propWords,
	text,
	TYPE_WORDS,
	type ReadKind,
	type Say
} from './sentences';

/** What a declaration's head row says. */
export interface DeclReading {
	kind: ReadKind;
	lead: Say;
	say: Say;
	/** Lines under the head (the arms of a definition by cases on its own lines, how it ends). */
	start?: Say[];
	/** Notes on the Lean words of its line, said once a page where first met (`local`, `:50`). */
	words?: { word: string; plain: string }[];
}

const short = (n: string) => n.split('.').pop() ?? n;
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n: number) => COUNT[n] ?? String(n);
const capital = (say: Say): Say => {
	const [first, ...rest] = say;
	return first?.t === 'text' && first.s
		? [text(first.s[0].toUpperCase() + first.s.slice(1)), ...rest]
		: say;
};

/** "a natural number", "a type", "a statement", or "of type T": what a thing is, by its type. */
export function isA(type: string): Say {
	const t = type.trim();
	if (/^(?:Type|Sort)\b/u.test(t)) return [text('a type')];
	const w = TYPE_WORDS[t];
	if (w) return [text(`${/^[aeiou]/u.test(w[0]) ? 'an' : 'a'} ${w[0]}`)];
	const ts = arrows(t);
	if (ts.length > 1)
		return [
			text('a function that takes '),
			...takesWords(ts.slice(0, -1)),
			text(' and gives '),
			...thing(ts[ts.length - 1])
		];
	return [text('of type '), math(t)];
}

/** One thing of a type, as what a function takes or gives: "a natural number", "a value of type T". */
export function thing(type: string): Say {
	const t = type.trim();
	if (/^(?:Type|Sort)\b/u.test(t) || TYPE_WORDS[t]) return isA(t);
	return [text('a value of type '), math(t)];
}

/** "It is a natural number." for what a definition gives. */
function itIs(type: string): Say {
	return [text(' It is '), ...isA(type), text('.')];
}

/**
 * The givens of a declaration as the theorem sentence says them: "For every natural number
 * n, ", "For all natural numbers a and b, ", "For every type α that has a Size, ". Implicit
 * givens and instance arguments are said only through what they qualify.
 */
export function givensSay(gs: GivenThing[]): Say {
	const shown = gs.filter((g) => !g.implicit && !g.inst && g.name);
	// a type's instance arguments, said of the type: "that has a Size"
	const has = new Map<string, string[]>();
	for (const g of gs)
		if (g.inst) {
			const m = /^(\S+)\s+(\S+)$/u.exec(g.type.text.trim());
			if (m) has.set(m[2], [...(has.get(m[2]) ?? []), short(m[1])]);
		}
	const typesShown = gs.filter((g) => g.implicit && has.has(g.name));
	const all = [...typesShown, ...shown];
	if (!all.length) return [];
	// runs of one type: "natural numbers a and b"
	const runs: GivenThing[][] = [];
	for (const g of all) {
		const last = runs.at(-1);
		if (last && last[0].type.text === g.type.text && !has.has(g.name)) last.push(g);
		else runs.push([g]);
	}
	const items: Say[] = runs.map((run) => {
		const what = objectsOf(
			run.map((g) => g.name),
			run[0].type.text
		);
		const quals = run.length === 1 ? has.get(run[0].name) : undefined;
		return [
			text(run.length > 1 ? 'all ' : 'every '),
			...what,
			...(quals
				? [
						text(' that has '),
						...list(quals.map((q) => [text(`${/^[AEIOU]/u.test(q) ? 'an' : 'a'} ${q}`)]))
					]
				: [])
		];
	});
	return [text('For '), ...list(items), text(', ')];
}

/** The declaration applied to its explicit givens, as written: `double n`. */
function applied(d: Declaration, gs: GivenThing[], extra: string[] = []): string {
	const names = gs.filter((g) => !g.implicit && !g.inst && g.name).map((g) => g.name);
	return [short(d.name), ...names, ...extra].join(' ');
}

/** The source of a declaration, from its first line to its end. */
function sourceOf(data: LeanFile, d: Declaration): string {
	return indexOf(data).text(d.range);
}

/** Split at a separator outside brackets. */
function splitTop(s: string, sep: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if ('([{⟨'.includes(c)) depth++;
		else if (')]}⟩'.includes(c)) depth--;
		else if (depth === 0 && s.startsWith(sep, i)) {
			out.push(s.slice(from, i));
			from = i + sep.length;
			i += sep.length - 1;
		}
	}
	out.push(s.slice(from));
	return out;
}

/** The value of a definition by one expression, as written after its `:=`. */
function valueOf(src: string): string | null {
	const parts = splitTop(src, ':=');
	if (parts.length < 2) return null;
	return parts
		.slice(1)
		.join(':=')
		.replace(/\n\s*(?:termination_by|decreasing_by|where)\b[\s\S]*$/u, '')
		.trim();
}

/** Lean's printed type cut at its top-level arrows. */
const arrows = (t: string) =>
	splitTop(t, ' → ')
		.map((x) => x.trim())
		// an implicit or instance binder (`{n : ℕ} →`) is not something the function is handed
		.filter((x, i, all) => i === all.length - 1 || !/^[{[⦃]/u.test(x));

/** The longest value quoted in a sentence. */
const QUOTE = 60;

/** The reading of a declaration that is not a proof; null: not one this reads. */
export function declReading(data: LeanFile, d: Declaration): DeclReading | null {
	if (d.isProof === true && !d.generatedBy && d.kind !== 'constructor') return null;
	const info = infoOf(d);
	const sign = signOf(data, d);
	const name = short(d.name);

	// a field of a record or a structure, or a law it asks for
	if (typeof d.generatedBy === 'string') {
		const owner = data.declarations.find((x) => x.name === d.generatedBy);
		const field = owner && infoOf(owner).structure?.fields.find((f) => f.name === name);
		if (owner && field) {
			if (field.law)
				return {
					kind: 'law',
					lead: [text('Law '), code(name), text(':')],
					say: [
						text(' '),
						math(field.type.text.replace(/\bself\./gu, '')),
						text(`. Whoever builds a ${short(owner.name)} has to prove it.`)
					]
				};
			return {
				kind: 'field',
				lead: [text('Field '), code(name), text(':')],
				say: [
					text(' '),
					...isA(field.type.text),
					...(field.default
						? [text('; '), math(field.default.text), text(' unless another is given.')]
						: [text('.')])
				]
			};
		}
	}

	// a form of a type, or a rule of a statement
	if (d.kind === 'constructor') {
		const ownerName = ownerOf(data, d);
		const owner = ownerName ? data.declarations.find((x) => x.name === ownerName) : undefined;
		const forms = owner ? formsOf(data, owner) : null;
		if (!owner || !forms || infoOf(owner).structure) return null;
		// the forms written on the same line
		const line = d.range[0];
		const here = forms.forms.filter(
			(f) => data.declarations.find((x) => x.name === f.name)?.range[0] === line
		);
		const form = forms.forms.find((f) => f.name === d.name)!;
		if (forms.prop) {
			const own = data.declarations.find((x) => x.name === d.name);
			return {
				kind: 'type',
				lead: [text('Rule '), code(form.short), text('.')],
				say: [
					text(' '),
					...(own?.skeleton
						? capital(propWords(own.skeleton, own.type))
						: [math(own?.type ?? form.short)]),
					text('.')
				]
			};
		}
		if (here.length > 1)
			return {
				kind: 'type',
				lead: [text('Forms.')],
				say: [text(' '), ...list(here.map((f) => [code(f.short)])), text('.')]
			};
		const slots = form.slots.filter((s) => !s.implicit && s.name);
		if (!slots.length)
			return { kind: 'type', lead: [text('Form.')], say: [text(' '), code(form.short), text('.')] };
		return {
			kind: 'type',
			lead: [text('Form.')],
			say: [
				text(' '),
				code([form.short, ...slots.map((s) => s.name!)].join(' ')),
				text(', built from '),
				...list(slots.map((s) => objectsOf([s.name!], s.type.text))),
				text('.')
			]
		};
	}

	// instances a `deriving` clause had Lean write
	if (info.instanceGiven === 'deriving' && typeof d.generatedBy === 'string') {
		const owner = data.declarations.find((x) => x.name === d.generatedBy);
		const made = owner ? derivedOf(data, owner) : [];
		if (!owner || !made.length) return null;
		return {
			kind: 'instance',
			lead: [text('Made by Lean.')],
			say: [
				text(
					` Lean writes ${made.length === 1 ? 'an instance' : `${count(made.length)} instances`} for `
				),
				code(short(owner.name)),
				text(' by itself: '),
				...list(made.map((m) => [math(m.for)])),
				text('.')
			]
		};
	}

	const given = givenLineOf(data, d);
	const gs = givensSay(given);
	const build = toBuildOf(d, given.filter((g) => !g.inst).length);

	switch (sign) {
		case 'type': {
			const forms = formsOf(data, d)!;
			const n = forms.forms.length;
			const params = given.filter((g) => !g.inst && g.name);
			const it = applied(
				d,
				params.map((g) => ({ ...g, implicit: false }))
			);
			if (forms.prop) {
				const idx = arrows(d.type).slice(params.length, -1);
				return {
					kind: 'type',
					lead: [text('New statement.')],
					say: [
						text(' '),
						...(params.length ? capital(gs) : []),
						code(it),
						...(idx.length
							? [
									text(' is a new statement about '),
									...(idx.every((x) => x === idx[0])
										? objectsWords(idx.length, idx[0])
										: list(idx.map((x) => isA(x))))
								]
							: [text(' is a new statement')]),
						text('. It holds exactly when the rules below make it hold.')
					]
				};
			}
			return {
				kind: 'type',
				lead: [text('New type.')],
				say: [
					text(' '),
					...(params.length ? capital(gs) : []),
					code(it),
					text(
						` is a new type with ${n === 1 ? 'one form' : `${n} forms`}, listed below. Every value of it is exactly one of them.`
					)
				]
			};
		}
		case 'record':
		case 'class': {
			const rec = recordOf(d);
			const params = given.filter((g) => !g.inst && g.name);
			const it = applied(
				d,
				params.map((g) => ({ ...g, implicit: false }))
			);
			const parent = rec?.parents[0];
			if (sign === 'class')
				return {
					kind: 'type',
					lead: [text('New structure a type can have.')],
					say: [
						text(' '),
						...capital(gs),
						text(params.length ? 'a ' : 'A '),
						code(it),
						text(
							' is a record with the fields below. Where one is needed, Lean finds it by itself.'
						)
					]
				};
			return {
				kind: 'type',
				lead: [text('New type.')],
				say: [
					text(' '),
					...capital(gs),
					text(params.length ? 'a ' : 'A '),
					code(it),
					...(parent
						? [text(' is a '), code(short(parent)), text(' with the fields below added.')]
						: [text(' is a record with the fields below.')])
				]
			};
		}
		case 'instance': {
			const inst = instanceOf(data, d);
			const what = inst?.for ?? (build ? build.f : { text: d.type });
			return {
				kind: 'instance',
				lead: [text('Instance.')],
				say: [
					text(' '),
					...(gs.length ? capital(gs) : []),
					text(gs.length ? 'this gives ' : 'This gives '),
					math(what),
					text('. Lean finds it on its own wherever it is needed.')
				]
			};
		}
		case 'notation':
			return notationReading(data, d);
		case 'cases': {
			const out = definitionHead(data, d, given, gs);
			const rec = recursionOf(data, d);
			const start: Say[] = [];
			if (rec && info.recursiveCalls?.length)
				start.push(...[recursionSay(d, rec, given)].filter((x) => x.length));
			return { ...out, start };
		}
		case 'expression': {
			const src = sourceOf(data, d);
			const value = valueOf(src);
			const rec = recursionOf(data, d);
			const start: Say[] = rec ? [recursionSay(d, rec, given)].filter((x) => x.length) : [];
			const helperOf = helperParent(data, d);
			if (helperOf) return { ...definitionHead(data, d, given, gs), start };
			if (!value || !build) return { ...definitionHead(data, d, given, gs), start };
			// `fun p => …` at the head of the value: its names join the givens
			const lam = /^fun\s+((?:[\p{L}_][\p{L}\p{N}_'₀-₉]*\s*)+)=>\s*([\s\S]+)$/u.exec(value);
			let body = value;
			let res = build.whole ? d.type : build.f.text;
			let more: Say = [];
			let names: string[] = [];
			if (lam) {
				names = lam[1].trim().split(/\s+/u);
				const ts = arrows(res);
				if (ts.length > names.length) {
					more = [
						text(gs.length ? '' : 'For '),
						...list(names.map((n, i) => [text('every '), ...objectsOf([n], ts[i])])),
						text(', ')
					];
					res = ts.slice(names.length).join(' → ');
					body = lam[2].trim();
				} else names = [];
			}
			const lead = info.abbrev ? 'Short name.' : 'Definition.';
			const head: Say = [
				text(' '),
				...(gs.length ? [...gs.slice(0, -1), text(more.length ? ', and ' : ', ')] : []),
				...(gs.length && more.length ? more.slice(1) : more),
				code(applied(d, given, names))
			];
			if (gs.length || more.length) head.splice(1, 1, ...capitalHead(head.slice(1, 2)));
			const quoted = body.length <= QUOTE && !body.includes('\n');
			return {
				kind: 'definition',
				lead: [text(lead)],
				say: [
					...head,
					...(info.abbrev
						? [text(' is a short name for '), math(body), text('.')]
						: quoted
							? [text(' is defined as '), math(body), text('.')]
							: [text(' is defined by the Lean on these lines.')]),
					...itIs(res)
				],
				start
			};
		}
		default:
			return null;
	}
}

const capitalHead = (x: Say): Say => capital(x);

/** "two natural numbers", "a natural number". */
function objectsWords(n: number, type: string): Say {
	const w = TYPE_WORDS[type.trim()];
	if (w)
		return [
			text(n === 1 ? `${/^[aeiou]/u.test(w[0]) ? 'an' : 'a'} ${w[0]}` : `${count(n)} ${w[1]}`)
		];
	return [text(`${count(n)} values of type `), math(type)];
}

/** The definition a `where` helper belongs to (`sumSquares.go` → `sumSquares`). */
function helperParent(data: LeanFile, d: Declaration): Declaration | undefined {
	const parent = d.name.split('.').slice(0, -1).join('.');
	const p = data.declarations.find((x) => x.name === parent);
	return p &&
		p.range[2] <= d.range[2] &&
		d.range[5] <= p.range[5] &&
		signOf(data, p) !== 'type' &&
		signOf(data, p) !== 'record' &&
		signOf(data, p) !== 'class'
		? p
		: undefined;
}

/**
 * The head of a definition whose value is not one expression to quote: "`sumTo` takes a natural
 * number and gives a natural number." A helper under `where` says whose it is.
 */
function definitionHead(data: LeanFile, d: Declaration, given: GivenThing[], gs: Say): DeclReading {
	const helper = helperParent(data, d);
	const ts = arrows(d.type);
	const takes =
		ts.length >= 2 && !given.length
			? [
					text(' takes '),
					...takesWords(ts.slice(0, -1)),
					text(' and gives '),
					...thing(ts[ts.length - 1]),
					text('.')
				]
			: [];
	if (helper)
		return {
			kind: 'definition',
			lead: [text('Helper.')],
			say: [
				text(' '),
				code(short(d.name)),
				text(' is defined for '),
				code(short(helper.name)),
				text(' alone.'),
				...(takes.length ? [text(' It'), ...takes] : itIs(d.type))
			]
		};
	if (takes.length)
		return {
			kind: 'definition',
			lead: [text('Definition.')],
			say: [text(' '), code(short(d.name)), ...takes]
		};
	const build = toBuildOf(d, given.filter((g) => !g.inst).length);
	const cases = !!casesStep(indexOf(data), d) || !!infoOf(d).equations?.length;
	return {
		kind: 'definition',
		lead: [text('Definition.')],
		say: [
			text(' '),
			...(gs.length ? capital(gs) : []),
			code(applied(d, given)),
			text(cases ? ' is defined by cases, below.' : ' is built from the fields below.'),
			...itIs(build && !build.whole ? build.f.text : d.type)
		]
	};
}

/** "two natural numbers", "a natural number and a list": what a function takes. */
function takesWords(ts: string[]): Say {
	if (ts.every((t) => t === ts[0]) && ts.length > 1) return objectsWords(ts.length, ts[0]);
	return list(ts.map((t) => thing(t)));
}

/** How a definition that uses itself is known to end. */
function recursionSay(
	d: Declaration,
	rec: NonNullable<ReturnType<typeof recursionOf>>,
	given: GivenThing[]
): Say {
	const name = short(d.name);
	if (rec.measure)
		return [
			text('The author tells Lean what gets smaller at each use of '),
			code(name),
			text(' inside itself: '),
			math(rec.measure.replace(/^termination_by\s+/u, '')),
			text('.')
		];
	if (rec.kind === 'structural') {
		const arg = (given[0]?.type.text ?? arrows(d.type)[0] ?? '').trim();
		const smaller = arg === 'ℕ' ? 'number' : 'part of what it is given';
		// said once, at the first of the definitions that use one another
		if (rec.together.length && infoOf(d).recursion?.block[0] !== d.name) return [];
		if (rec.together.length)
			return [
				code(name),
				text(' and '),
				...list(rec.together.map((x) => [code(short(x))])),
				text(
					` are used inside one another's definitions, each time on a smaller ${smaller}, so working them out always ends.`
				)
			];
		return [
			code(name),
			text(
				` is used inside its own definition, each time on a smaller ${smaller}, so working it out always ends.`
			)
		];
	}
	return [];
}

/** One line of arms of a definition by cases. */
export interface ArmLine {
	line: number;
	lead: Say;
	say: Say;
}

/**
 * The arms of a definition by cases written on the lines `from` to `to`: "For 0, the value is 0."
 * or, several on one line, "The value is 5 for V1, and 3 for V2, V3 and V4."
 */
export function armsSay(data: LeanFile, d: Declaration, from: number, to: number): ArmLine[] {
	const table = casesOf(data, d);
	const step = casesStep(indexOf(data), d);
	if (!table || !step?.destructure) return [];
	const alts = step.destructure.alternatives;
	const byLine = new Map<number, { cells: Formula[]; result: Formula }[]>();
	table.rows.forEach((row, k) => {
		if (row.byTactic) return;
		const line = alts[k]?.patterns[0]?.[0];
		if (line === undefined || line < from || line > to) return;
		byLine.set(line, [...(byLine.get(line) ?? []), { cells: row.cells, result: row.result }]);
	});
	const out: ArmLine[] = [];
	for (const [line, arms] of [...byLine].sort((a, b) => a[0] - b[0])) {
		const pat = (a: { cells: Formula[] }) => list(a.cells.map(cellSay));
		if (arms.length === 1) {
			out.push({
				line,
				lead: [text('For '), ...pat(arms[0])],
				say: [text(', the value is '), math(arms[0].result), text('.')]
			});
			continue;
		}
		// equal values together, in the order they first come
		const groups: { result: Formula; arms: typeof arms }[] = [];
		for (const a of arms) {
			const g = groups.find((x) => x.result.text === a.result.text);
			if (g) g.arms.push(a);
			else groups.push({ result: a.result, arms: [a] });
		}
		const said = groups.map((g) => [
			math(g.result),
			text(' for '),
			...list(g.arms.map((a) => pat(a)))
		]);
		out.push({
			line,
			lead: [text('The value is')],
			say: [
				text(' '),
				...said.flatMap((x, i) => [
					...(i ? [text(i === said.length - 1 ? ', and ' : ', ')] : []),
					...x
				]),
				text('.')
			]
		});
	}
	return out;
}

/**
 * A pattern of an arm in words where Lean's spelling is no mathematics: a blank `_` is
 * "anything"; `Nat.succ _`, "any number other than 0"; `Nat.succ n` and `n.succ`, n + 1.
 */
function cellSay(c: Formula): Say {
	const t = c.text.trim();
	if (t === '_') return [text('anything')];
	if (/^(?:Nat\.succ\s+_|_\s*\+\s*1|\(?_\)?\.succ)$/u.test(t))
		return [text('any number other than 0')];
	const m =
		/^Nat\.succ\s+([\p{L}_][\p{L}\p{N}_'₀-₉]*)$/u.exec(t) ??
		/^([\p{L}_][\p{L}\p{N}_'₀-₉]*)\.succ$/u.exec(t);
	if (m) return [math(`${m[1]} + 1`)];
	return [math(c)];
}

/** The head of a helper defined under `where`, with how it is known to end. */
export function helperHead(data: LeanFile, d: Declaration): DeclReading | null {
	const r = declReading(data, d);
	if (!r) return null;
	return { ...r, say: [...r.say, ...(r.start ?? []).flatMap((x) => [text(' '), ...x])], start: [] };
}

/** A field of an instance, or of a value built field by field (`def g : SimpleGraph V where`). */
export interface FieldLine {
	name: string;
	/** The line that gives it, where only the text says (a value built field by field). */
	line?: number;
	reading: { kind: ReadKind; lead: Say; say: Say };
}

/** "for every natural number n, the value is n": a function's value, its arguments in words. */
function valueWords(v: Formula): Say {
	const m = /^fun\s+((?:[\p{L}_][\p{L}\p{N}_'₀-₉]*\s*)+)=>\s*([\s\S]+)$/u.exec(v.text);
	if (!m) return [text('the value is '), math(v.text), text('.')];
	const names = m[1].trim().split(/\s+/u);
	const typeOf = (n: string) =>
		v.terms?.find((t) => t.k === 'bound' && t.ref === n && t.type)?.type ?? null;
	const ts = names.map(typeOf);
	const runs: { names: string[]; type: string | null }[] = [];
	names.forEach((n, i) => {
		const last = runs.at(-1);
		if (last && last.type === ts[i]) last.names.push(n);
		else runs.push({ names: [n], type: ts[i] });
	});
	return [
		text('for '),
		...list(
			runs.map((r) => [
				text(r.names.length > 1 ? 'all ' : 'every '),
				...(r.type ? objectsOf(r.names, r.type) : list(r.names.map((x) => [math(x)])))
			])
		),
		text(', the value is '),
		math(m[2].trim()),
		text('.')
	];
}

/** What a law asks, its variables said: "for all a and b of type V, if …, then …." */
function lawSay(statement: string): Say {
	const m = forallHead(statement.trim());
	if (!m) return factSay(statement, 'theorem');
	const rest = factSay(m.rest, 'theorem');
	return [
		text(m.names.length > 1 ? 'for all ' : 'for every '),
		...objectsOf(m.names, m.type),
		text(', '),
		...rest
	];
}

/** Whether a text is one bracketed group: `(Q 0)`, not `(A) × (B)`. */
function wrapped(t: string): boolean {
	if (!t.startsWith('(') || !t.endsWith(')')) return false;
	let depth = 0;
	for (let i = 0; i < t.length; i++) {
		if (t[i] === '(') depth++;
		else if (t[i] === ')' && --depth === 0 && i < t.length - 1) return false;
	}
	return true;
}

/** `∀ (a b : T), P` or `∀ a : T, P`, its type in brackets of its own (`(Q 0)`) or not. */
function forallHead(t: string): { names: string[]; type: string; rest: string } | null {
	if (!t.startsWith('∀')) return null;
	let i = 1;
	while (t[i] === ' ') i++;
	let binder: string;
	if (t[i] === '(') {
		let depth = 0;
		let j = i;
		for (; j < t.length; j++) {
			if ('([{⟨'.includes(t[j])) depth++;
			else if (')]}⟩'.includes(t[j]) && --depth === 0) break;
		}
		binder = t.slice(i + 1, j);
		i = j + 1;
		if (t[i] !== ',') return null;
	} else {
		const comma = t.indexOf(',', i);
		if (comma < 0) return null;
		binder = t.slice(i, comma);
		i = comma;
	}
	const colon = binder.indexOf(' : ');
	if (colon < 0) return null;
	const names = binder.slice(0, colon).trim().split(/\s+/u);
	let type = binder.slice(colon + 3).trim();
	while (wrapped(type)) type = type.slice(1, -1);
	if (names.some((n) => !/^[\p{L}_][\p{L}\p{N}_'₀-₉]*$/u.test(n))) return null;
	return { names, type, rest: t.slice(i + 1).trim() };
}

/** The fields of an instance, from Lean's record; of a value built field by field, from its lines. */
export function fieldSay(data: LeanFile, d: Declaration): FieldLine[] {
	const info = infoOf(d);
	if (info.instance && info.instanceGiven !== 'deriving') {
		const inst = instanceOf(data, d);
		// the class's type, as the law states it (`α`), is the type this instance is for
		const param = data.constants[inst?.class ?? '']?.binders?.at(-1)?.[0];
		const target = inst?.target?.text;
		const forType = (t: string) =>
			param && target
				? t.replace(
						new RegExp(`(?<![\\p{L}\\p{N}_])${param}(?![\\p{L}\\p{N}_'])`, 'gu'),
						/\s/u.test(target) && !wrapped(target) ? `(${target})` : target
					)
				: t;
		return (inst?.fields ?? []).map((f) => ({
			name: f.name,
			reading: f.proof
				? {
						kind: 'law',
						lead: [text('Law '), code(f.name), text(':')],
						say: [
							text(' '),
							...(f.statement ? lawSay(forType(f.statement)) : [text('proved here.')])
						]
					}
				: {
						kind: 'field',
						lead: [text('Field '), code(f.name), text(':')],
						say: [text(' '), ...valueWords(f.value)]
					}
		}));
	}
	// a value built field by field: `def graph : SimpleGraph Verts where` and a line per field
	if (signOf(data, d) !== 'expression' && signOf(data, d) !== 'cases') return [];
	const f = indexOf(data);
	const lines = f.text(d.range).split('\n');
	const head = lines.findIndex((l) => /\bwhere\s*$/u.test(l));
	if (head < 0) return [];
	const out: FieldLine[] = [];
	for (let i = head + 1; i < lines.length; i++) {
		const m = /^\s*([\p{L}_][\p{L}\p{N}_'.]*)((?:\s+[\p{L}_][\p{L}\p{N}_']*)*)\s*:=\s*(.*)$/u.exec(
			lines[i]
		);
		if (!m) continue;
		const line = d.range[0] + i;
		const name = m[1].split('.')[0];
		const args = m[2].trim().split(/\s+/u).filter(Boolean);
		if (/^by\b/u.test(m[3].trim())) {
			// a law proved here: what it asks, as Lean had it to prove
			const step = data.tacticSteps.find((t) => t.range?.[0] === line && t.goalsBefore.length);
			const g = step ? data.goals[step.goalsBefore[0]] : undefined;
			out.push({
				name,
				line,
				reading: {
					kind: 'law',
					lead: [text('Law '), code(name), text(':')],
					say: [
						text(' '),
						...(g ? lawSay(g.type).slice(0, -1) : [text('it')]),
						text('. Its proof follows.')
					]
				}
			});
			continue;
		}
		out.push({
			name,
			line,
			reading: {
				kind: 'field',
				lead: [text('Field '), code(name), text(':')],
				say: [
					text(' '),
					...(args.length ? [text('for '), ...list(args.map((a) => [math(a)])), text(', ')] : []),
					text('the value is '),
					math(m[3].trim()),
					text('.')
				]
			}
		});
	}
	return out;
}

/** A notation, read from its command as written. */
function notationReading(data: LeanFile, d: Declaration): DeclReading | null {
	const src = notationText(data, d) ?? '';
	const info = infoOf(d);
	const local = /^(?:@\[[^\]]*\]\s*)?(?:scoped\s+|local\s+)/u.test(src);
	const prec =
		/^(?:@\[[^\]]*\]\s*)?(?:scoped\s+|local\s+)?\w+:(\d+)/u.test(src) ||
		/[\p{L}_]:\d+[\s=]/u.test(src.split('=>')[0]);
	const words = [
		...(local
			? [
					{
						word: 'local',
						plain: 'local: what this line sets up ends with the section or file it stands in.'
					}
				]
			: []),
		...(prec
			? [
					{
						word: ':50',
						plain:
							'A number after a colon in a notation (`:50`) says how tightly it holds its neighbours; a reader can pass over it.'
					}
				]
			: [])
	];
	const macro =
		/^(?:local\s+|scoped\s+)?macro\s+"([^"]+)"\s*:\s*tactic\s*=>\s*`\(tactic\|\s*([\s\S]+)\)\s*$/u.exec(
			src
		);
	if (
		info.syntaxCommand === 'Lean.Parser.Command.macro' ||
		/^(?:local\s+|scoped\s+)?macro\b/u.test(src)
	) {
		if (macro)
			return {
				kind: 'definition',
				lead: [text('New word.')],
				say: [
					text(' From here on, '),
					code(macro[1]),
					text(' in a proof stands for '),
					code(macro[2].replace(/\s+/gu, ' ').trim()),
					text('.')
				],
				words
			};
		return {
			kind: 'definition',
			lead: [text('New word.')],
			say: [
				text(
					' This line teaches Lean a new way of writing. The reading does not take it apart yet.'
				)
			]
		};
	}
	const m =
		/^(?:@\[[^\]]*\]\s*)?(?:scoped\s+|local\s+)?(notation|infixl|infixr|infix|prefix|postfix)(?::\d+)?\s+([\s\S]*?)\s*=>\s*([\s\S]+)$/u.exec(
			src
		);
	if (!m) return null;
	const [, kind, lhs, rhsRaw] = m;
	const rhs = rhsRaw.replace(/\s+/gu, ' ').trim();
	let written: string;
	let stands: string;
	const sym = (s: string) => /^"([^"]*)"/u.exec(s.trim())?.[1].trim() ?? s.trim();
	if (kind === 'notation') {
		// its pieces: symbols in quotes, places by name (`X:70` is X)
		const toks = [...lhs.matchAll(/"([^"]*)"|([\p{L}_][\p{L}\p{N}_'₀-₉]*)(?::\d+)?/gu)].map((t) =>
			t[1] !== undefined ? { sym: t[1] } : { place: t[2] }
		);
		written = toks
			.map((t, i) => {
				const s = 'sym' in t ? t.sym! : t.place;
				const prev = toks[i - 1];
				const glue =
					i > 0 &&
					('sym' in t
						? /^\s/u.test(t.sym!) || /\s$/u.test((prev as { sym?: string }).sym ?? '')
						: /\s$/u.test((prev as { sym?: string }).sym ?? ''));
				return (glue ? ' ' : '') + s.trim();
			})
			.join('');
		stands = rhs;
	} else if (kind.startsWith('infix')) {
		written = `a ${sym(lhs)} b`;
		stands = `${rhs} a b`;
	} else if (kind === 'prefix') {
		written = `${sym(lhs)}a`;
		stands = `${rhs} a`;
	} else {
		written = `a${sym(lhs)}`;
		stands = `${rhs} a`;
	}
	return {
		kind: 'definition',
		lead: [text('Notation.')],
		say: [
			text(' From here on, '),
			code(written),
			text(' is written for '),
			math(stands),
			text('.')
		],
		words
	};
}

/** A command that asks Lean something, with Lean's answer from the file's messages. */
export function askSay(data: LeanFile, line: number, first: string): Say | null {
	const m = /^#(eval|reduce|check|print)\s+([\s\S]+)$/u.exec(first.trim());
	if (!m) return null;
	// a long expression asked about is not repeated: it stands on the Lean side
	const asked = m[2].trim();
	const what = asked.length > 80 || asked.includes('\n') ? null : asked;
	const answer = (data.messages ?? []).find(
		(x) =>
			(x as { pos?: number[] }).pos?.[0] === line &&
			(x as { severity?: string }).severity === 'info'
	) as { text?: string } | undefined;
	// `#check x` answers `x : T`: the type is what was asked
	const brief = (x: string) => !x.includes('\n') && x.length <= 160;
	const ans = answer?.text
		?.trim()
		.replace(
			m[1] === 'check'
				? new RegExp(`^${asked.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\s*:\\s*`, 'u')
				: /^$/u,
			''
		);
	switch (m[1]) {
		case 'eval':
		case 'reduce':
			return [
				text('Lean is asked to work out '),
				...(what ? [math(what)] : [text('what is written here')]),
				text('.'),
				...(ans && brief(ans) ? [text(' Its answer: '), math(ans), text('.')] : [])
			];
		case 'check':
			return [
				text('Lean is asked for the type of '),
				...(what ? [math(what)] : [text('what is written here')]),
				text('.'),
				...(ans && brief(ans) ? [text(' Its answer: '), math(ans), text('.')] : [])
			];
		default:
			return [
				text('Lean is asked to show how '),
				...(what ? [code(what)] : [text('what is named here')]),
				text(' is defined.')
			];
	}
}

/** Whether the reading of a declaration says it has no proof to read: never for one that is not a proof. */
export const isNotProof = (data: LeanFile, d: Declaration) =>
	d.isProof !== true || (typeof d.generatedBy === 'string' && d.kind !== 'theorem')
		? signOf(data, d) !== 'theorem'
		: false;

export { factSay };

/**
 * How a declaration is named in the page's list of contents: by its name, a notation by its
 * symbols ("notation √"), a macro by its word ("new word triv"), an instance the author gave no
 * name by what it gives ("DecidableEq (V n)"); null for a part of another (a form, a field, an
 * instance Lean wrote), which is read under it.
 */
export function contentsName(data: LeanFile, d: Declaration): string | null {
	if (typeof d.generatedBy === 'string' || d.kind === 'constructor' || d.kind === 'recursor')
		return null;
	const info = infoOf(d);
	if (info.syntaxCommand) {
		const syms = info.notation?.symbols.map((s) => s.trim()).filter(Boolean);
		if (syms?.length) return `notation ${syms.join(' ')}`;
		const word = /"([^"]+)"/u.exec(notationText(data, d) ?? '')?.[1]?.trim();
		return word ? `new word ${word}` : 'notation';
	}
	if (info.instanceGiven === 'deriving') return null;
	const head = writtenHead(sourceOf(data, d));
	// an instance the author gave no name: by what it gives, not by the name Lean made up
	if (info.instance && head && !head.name) return info.instance.for?.text ?? null;
	return /[«»]/u.test(d.name) ? null : d.name;
}

const MODIFIERS =
	/^(?:(?:private|protected|noncomputable|nonrec|partial|unsafe|scoped|local)\s+|@\[(?:[^\]"]|"[^"]*")*\]\s*|\/--[\s\S]*?-\/\s*|--[^\n]*\n\s*)*/u;
const KEYWORD =
	/^(?:theorem|lemma|def|abbrev|instance|structure|class(?:\s+inductive)?|inductive|example|opaque|axiom)\b\s*(?:\(priority\s*:=[^)]*\)\s*)?/u;

/** A declaration's keyword and the name its author wrote after it (empty for `instance :`). */
function writtenHead(src: string): { name: string } | null {
	const rest = src.trimStart().replace(MODIFIERS, '');
	const k = KEYWORD.exec(rest);
	if (!k) return null;
	const after = rest.slice(k[0].length);
	const m = /^[^\s:({[⦃⟨]+/u.exec(after);
	return { name: m && !/^(?:where|extends)$/u.test(m[0]) ? m[0] : '' };
}

/**
 * The namespace the file's listed names all stand in (`Sensitivity.`), when the file opens it
 * with `namespace`: the list leaves it off, as the file does inside it. A namespace opened
 * inside that one (`namespace Q`) is kept, so that `Q.ext` and `V.ext` stay apart.
 */
export function sharedNamespace(data: LeanFile, names: string[]): string {
	const opened = [...data.source.matchAll(/^\s*namespace\s+(\S+)/gmu)].map((m) => `${m[1]}.`);
	// (an `example` has no name of its own)
	const own = names.filter((n) => !n.includes('@'));
	const fits = opened.filter((p) => own.length > 0 && own.every((n) => n.startsWith(p)));
	return fits.sort((x, y) => x.length - y.length)[0] ?? '';
}

/** A tactic word the file makes (`macro "triv" : tactic => `(tactic| first | rfl | simp)`). */
export function madeWord(
	data: LeanFile,
	d: Declaration
): { word: string; means: string; line: number } | null {
	if (!infoOf(d).syntaxCommand) return null;
	const m =
		/^(?:local\s+|scoped\s+)?macro\s+"([^"]+)"\s*:\s*tactic\s*=>\s*`\(tactic\|\s*([\s\S]+)\)\s*$/u.exec(
			notationText(data, d) ?? ''
		);
	return m
		? { word: m[1].trim(), means: m[2].replace(/\s+/gu, ' ').trim(), line: d.range[0] }
		: null;
}
