import {
	addressOf,
	asLeanFile,
	buildFile,
	casesOf,
	constantUses,
	fileWeave,
	formsOf,
	infoOf,
	namesOf,
	notationText,
	signOf,
	type CasesTable,
	type DeclSign,
	type FileWeave,
	type Forms,
	type LeanFile,
	type ProofModel,
	type Skeleton
} from '#lib/derive/index.js';
import { dataPath } from './files.js';
import { served } from './served.js';

type Fetch = typeof fetch;

const cache = new Map<string, Promise<LeanFile>>();
const models = new WeakMap<LeanFile, ProofModel[]>();

/** Fetch and validate one extractor file; cached for the session. */
export function loadFile(fetch: Fetch, file: string): Promise<LeanFile> {
	let p = cache.get(file);
	if (!p) {
		p = fetch(served(dataPath(file))).then(async (res) => {
			if (!res.ok) throw new Error(`Could not load ${file} (${res.status}).`);
			return asLeanFile(await res.json());
		});
		p.catch(() => cache.delete(file));
		cache.set(file, p);
	}
	return p;
}

/** Derived models of every declaration in a file; cached per file. */
export function modelsOf(data: LeanFile): ProofModel[] {
	let m = models.get(data);
	if (!m) {
		m = buildFile(data);
		models.set(data, m);
	}
	return m;
}

export interface DeclSummary {
	name: string;
	kind: string;
	statement: string;
	/** The target of the initial goal; null when there is no proof to read it from. */
	conclusion: string | null;
	/** Objects of the initial goal's context, as `name : type`. */
	objects: { name: string; type: { text: string } }[];
	/** Hypotheses of the initial goal's context. */
	hypotheses: { name: string; type: { text: string }; inst?: boolean }[];
	instances: number;
	steps: number;
	mode: ProofModel['mode'];
	sourceLines: number;
	firstLine: number;
	/** The author's docstring, as written. */
	docstring: string | null;
	/** The statement's logical shape, as the extractor read it; null for a single leaf. */
	skeleton: Skeleton | null;
	/** Module docs (`/-! -/`) that stand between the previous declaration and this one. */
	sections: string[];
	/** The value contains `sorry`: in a book's text file, an exercise. */
	sorry: boolean;
	/** What it is, by the data (`signOf`): its sign in the outline's margin. */
	sign: DeclSign;
	/** A definition by cases: its table; a type: its forms. Drawn small in the full view. */
	cases: CasesTable | null;
	forms: Forms | null;
	/** How many declarations Lean adds for it (a type's `info.generated`). */
	adds: number;
}

export interface FileSummary {
	file: string;
	path: string;
	leanVersion: string;
	steps: number;
	/** The first module doc of the file: the author's opening of the chapter. */
	moduleDoc: string | null;
	/** The notations the file declares (each has a page: the Lean text), in source order. */
	notations: { name: string; text: string }[];
	/** Declarations in source order, each with its parts folded in (constructors, `ext_iff`, …). */
	decls: DeclSummary[];
	/** Results as threads and the file's cast; indexes are into `decls`. */
	weave: FileWeave;
	/**
	 * Where each use of a result starts in the using proof, keyed
	 * `<result index>:<user index>`: the address of the first row that uses it
	 * (`#L<line>.<column>`) and its line. Absent when no row records the use.
	 */
	links: Record<string, { address: string; line: number }>;
}

/** The doc comment written above a declaration, as written in the source. */
function docstringOf(data: LeanFile, m: ProofModel): string | null {
	if (typeof m.decl.doc === 'string') return m.decl.doc.trim() || null;
	const lines = data.source.split('\n');
	const text = lines
		.slice(m.decl.range[0] - 1, m.firstLine - 1)
		.join('\n')
		.trim();
	const doc = /^\/--([\s\S]*?)-\/$/.exec(text);
	return doc ? doc[1].trim() : null;
}

export function summarize(file: string, data: LeanFile): FileSummary {
	const weave = fileWeave(data);
	const byName = new Map(modelsOf(data).map((m) => [m.decl.name, m]));
	const ms = weave.decls.flatMap((d) => byName.get(d.name) ?? []);
	const links: FileSummary['links'] = {};
	for (const r of weave.results) {
		const names = namesOf(weave, r.at);
		for (const u of r.uses) {
			const m = ms[u.at];
			const first = m ? constantUses(m, names)[0] : undefined;
			const row = first ? m.byId.get(first.row) : undefined;
			const address = row ? addressOf(row) : null;
			if (row?.range && address) links[`${r.at}:${u.at}`] = { address, line: row.range[0] };
		}
	}
	const docs = (data.comments ?? [])
		.filter((c) => c.kind === 'moduleDoc')
		.sort((a, b) => a.range[2] - b.range[2]);
	const moduleDoc = docs[0] ?? null;
	let prevEnd = moduleDoc ? moduleDoc.range[5] : -1;
	const decls = ms.map((m) => {
		const sections = docs
			.filter((c) => c !== moduleDoc && c.range[2] >= prevEnd && c.range[5] <= m.decl.range[2])
			.map((c) => c.text.trim());
		prevEnd = Math.max(prevEnd, m.decl.range[5]);
		return summarizeDecl(data, m, sections);
	});

	return {
		file,
		path: data.file,
		leanVersion: data.leanVersion,
		steps: decls.reduce((n, d) => n + d.steps, 0),
		moduleDoc: moduleDoc ? moduleDoc.text.trim() : null,
		notations: data.declarations.flatMap((d) => {
			const text = notationText(data, d);
			return text === null ? [] : [{ name: d.name, text }];
		}),
		decls,
		weave,
		links
	};
}

function summarizeDecl(data: LeanFile, m: ProofModel, sections: string[]): DeclSummary {
	const sign = signOf(data, m.decl);
	return {
		name: m.decl.name,
		kind: m.decl.kind,
		statement: m.statement,
		conclusion: m.conclusion,
		objects: m.given?.objects ?? [],
		hypotheses: m.given?.facts ?? [],
		instances: m.given?.instances ?? 0,
		steps: m.steps,
		mode: m.mode,
		sourceLines: m.sourceLines,
		firstLine: m.firstLine,
		docstring: docstringOf(data, m),
		skeleton: m.decl.skeleton ?? null,
		sections,
		sorry: m.decl.sorry === true,
		sign,
		cases: sign === 'cases' ? casesOf(data, m.decl) : null,
		forms: sign === 'type' || sign === 'record' || sign === 'class' ? formsOf(data, m.decl) : null,
		adds: infoOf(m.decl).generated?.count ?? 0
	};
}
