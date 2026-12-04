import {
	asLeanFile,
	buildFile,
	type LeanFile,
	type ProofModel,
	type Skeleton
} from '#lib/derive/index.js';
import { dataPath } from './files.js';

type Fetch = typeof fetch;

const cache = new Map<string, Promise<LeanFile>>();
const models = new WeakMap<LeanFile, ProofModel[]>();

/** Fetch and validate one extractor file; cached for the session. */
export function loadFile(fetch: Fetch, file: string): Promise<LeanFile> {
	let p = cache.get(file);
	if (!p) {
		p = fetch(dataPath(file)).then(async (res) => {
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
	hypotheses: { name: string; type: { text: string } }[];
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
}

export interface FileSummary {
	file: string;
	path: string;
	leanVersion: string;
	steps: number;
	/** The first module doc of the file: the author's opening of the chapter. */
	moduleDoc: string | null;
	decls: DeclSummary[];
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
	const ms = modelsOf(data);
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
		decls
	};
}

function summarizeDecl(data: LeanFile, m: ProofModel, sections: string[]): DeclSummary {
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
		sorry: m.decl.sorry === true
	};
}
