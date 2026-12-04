import { asLeanFile, buildFile, type LeanFile, type ProofModel } from '#lib/derive/index.js';

type Fetch = typeof fetch;

const cache = new Map<string, Promise<LeanFile>>();
const models = new WeakMap<LeanFile, ProofModel[]>();

/** Fetch and validate one extractor file; cached for the session. */
export function loadFile(fetch: Fetch, file: string): Promise<LeanFile> {
	let p = cache.get(file);
	if (!p) {
		p = fetch(`/data/${encodeURIComponent(file)}.json`).then(async (res) => {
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
	docstring: string | null;
}

export interface FileSummary {
	file: string;
	path: string;
	leanVersion: string;
	steps: number;
	decls: DeclSummary[];
}

/** The doc comment written above a declaration, as written in the source. */
function docstringOf(data: LeanFile, m: ProofModel): string | null {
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
	const decls = ms.map((m) => ({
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
		docstring: docstringOf(data, m)
	}));
	return {
		file,
		path: data.file,
		leanVersion: data.leanVersion,
		steps: decls.reduce((n, d) => n + d.steps, 0),
		decls
	};
}
