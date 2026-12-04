/**
 * The faces cut by `npm run fonts` (scripts/fonts.py): nothing vlean shows can
 * go missing, and nothing of a face is lost.
 *
 * The characters are read again here, independently of the script: from the
 * woff2 files themselves (their cmap) and from the app's text and data.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import manifest from './faces.json';

const here = import.meta.dirname;
const app = join(here, '..', '..');
const fontsource = join(app, 'node_modules', '@fontsource');

/** The characters a woff2 file maps to glyphs: its cmap (formats 4 and 12). */
function cmapOf(path: string): Set<number> {
	const b = readFileSync(path);
	if (b.toString('latin1', 0, 4) !== 'wOF2') throw new Error(`${path}: not woff2`);
	const numTables = b.readUInt16BE(12);
	const compressed = b.readUInt32BE(20);
	let at = 48;
	const base128 = () => {
		let v = 0;
		for (let i = 0; i < 5; i++) {
			const byte = b[at++];
			v = v * 128 + (byte & 0x7f);
			if (!(byte & 0x80)) return v;
		}
		throw new Error('bad UIntBase128');
	};
	let offset = 0;
	let cmap: [number, number] | undefined;
	for (let t = 0; t < numTables; t++) {
		const flags = b[at++];
		let tag: string;
		if ((flags & 0x3f) === 0x3f) {
			tag = b.toString('latin1', at, at + 4);
			at += 4;
		} else {
			tag = (flags & 0x3f) === 0 ? 'cmap' : '?';
		}
		const version = flags >> 6;
		const orig = base128();
		const glyfOrLoca = (flags & 0x3f) === 10 || (flags & 0x3f) === 11;
		const transformed = glyfOrLoca ? version === 0 : version !== 0;
		const length = transformed ? base128() : orig;
		if (tag === 'cmap') cmap = [offset, length];
		offset += length;
	}
	if (!cmap) throw new Error(`${path}: no cmap`);
	const data = brotliDecompressSync(b.subarray(at, at + compressed));
	const c = data.subarray(cmap[0], cmap[0] + cmap[1]);
	const out = new Set<number>();
	const n = c.readUInt16BE(2);
	for (let i = 0; i < n; i++) {
		const platform = c.readUInt16BE(4 + i * 8);
		const encoding = c.readUInt16BE(6 + i * 8);
		if (platform !== 3 && platform !== 0) continue;
		if (platform === 3 && encoding !== 1 && encoding !== 10) continue;
		const s = c.readUInt32BE(8 + i * 8);
		const format = c.readUInt16BE(s);
		if (format === 4) {
			const segs = c.readUInt16BE(s + 6) / 2;
			const ends = s + 14;
			const starts = ends + segs * 2 + 2;
			const deltas = starts + segs * 2;
			const ranges = deltas + segs * 2;
			for (let k = 0; k < segs; k++) {
				const end = c.readUInt16BE(ends + k * 2);
				const start = c.readUInt16BE(starts + k * 2);
				const delta = c.readUInt16BE(deltas + k * 2);
				const ro = c.readUInt16BE(ranges + k * 2);
				for (let u = start; u <= end && u !== 0xffff; u++) {
					let g: number;
					if (ro === 0) g = (u + delta) & 0xffff;
					else {
						const gi = c.readUInt16BE(ranges + k * 2 + ro + (u - start) * 2);
						g = gi === 0 ? 0 : (gi + delta) & 0xffff;
					}
					if (g !== 0) out.add(u);
				}
			}
		} else if (format === 12) {
			const groups = c.readUInt32BE(s + 12);
			for (let k = 0; k < groups; k++) {
				const start = c.readUInt32BE(s + 16 + k * 12);
				const end = c.readUInt32BE(s + 20 + k * 12);
				const glyph = c.readUInt32BE(s + 24 + k * 12);
				for (let u = start; u <= end; u++) if (glyph + (u - start) !== 0) out.add(u);
			}
		}
	}
	return out;
}

/** The code points a CSS unicode-range names. */
function parseRange(range: string): Set<number> {
	const out = new Set<number>();
	for (const part of range.split(',')) {
		const m = /^\s*U\+([0-9A-F]+)(?:-([0-9A-F]+))?\s*$/i.exec(part);
		if (!m) throw new Error(`bad unicode-range part ${part}`);
		const a = parseInt(m[1], 16);
		const z = m[2] ? parseInt(m[2], 16) : a;
		for (let u = a; u <= z; u++) out.add(u);
	}
	return out;
}

const visible = (u: number) => u >= 0x20 && !(u >= 0x7f && u <= 0x9f);

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? files(p) : [p];
	});
}

/** Every character in the data under static/data and in the app's own source. */
function usedCharacters(): Map<number, string> {
	const used = new Map<number, string>();
	const add = (s: string, where: string) => {
		for (const ch of s) {
			const u = ch.codePointAt(0)!;
			if (visible(u) && !used.has(u)) used.set(u, where);
		}
	};
	const walk = (v: unknown, where: string) => {
		if (typeof v === 'string') add(v, where);
		else if (Array.isArray(v)) for (const x of v) walk(x, where);
		else if (v && typeof v === 'object')
			for (const [k, x] of Object.entries(v)) {
				add(k, where);
				walk(x, where);
			}
	};
	for (const f of files(join(app, 'static', 'data'))) {
		const text = readFileSync(f, 'utf8');
		const where = relative(app, f);
		if (f.endsWith('.json')) walk(JSON.parse(text), where);
		else add(text, where);
	}
	for (const f of files(join(app, 'src'))) {
		if (!/\.(svelte|ts|js|css|html)$/.test(f) || /\.(spec|test|e2e)\.(ts|js)$/.test(f)) continue;
		if (f.startsWith(here)) continue;
		const text = readFileSync(f, 'utf8');
		const where = relative(app, f);
		add(text, where);
		// escapes: JS \u{…} \uXXXX, HTML &#x…; &#…;, CSS \hex
		const escapes = [
			/\\u\{([0-9a-f]{1,6})\}/gi,
			/\\u([0-9a-f]{4})/gi,
			/&#x([0-9a-f]+);/gi,
			/\\([0-9a-f]{1,6})(?![0-9a-f])/gi
		];
		for (const re of escapes)
			for (const m of text.matchAll(re)) add(String.fromCodePoint(parseInt(m[1], 16)), where);
		for (const m of text.matchAll(/&#([0-9]+);/g))
			add(String.fromCodePoint(parseInt(m[1], 10)), where);
	}
	return used;
}

const show = (u: number) => `U+${u.toString(16).toUpperCase()} ${String.fromCodePoint(u)}`;

describe('the cut faces', () => {
	const css = readFileSync(join(here, 'faces.css'), 'utf8');

	for (const face of manifest.faces) {
		describe(face.family, () => {
			const original = cmapOf(join(fontsource, face.source));
			const declared = face.range ? parseRange(face.range) : undefined;
			const whole = declared ? new Set([...original].filter((u) => declared.has(u))) : original;

			it('its files together map exactly the characters of the original face, each once', () => {
				const seen = new Set<number>();
				for (const f of face.files) {
					const range = parseRange(f.unicodeRange);
					const cmap = cmapOf(join(here, f.file));
					for (const u of range) {
						expect(cmap.has(u), `${f.file} lacks ${show(u)} of its own range`).toBe(true);
						expect(seen.has(u), `${show(u)} is in two files`).toBe(false);
						seen.add(u);
					}
				}
				const missing = [...whole].filter((u) => !seen.has(u)).map(show);
				const extra = [...seen].filter((u) => !whole.has(u)).map(show);
				expect(missing).toEqual([]);
				expect(extra).toEqual([]);
			});

			it('faces.css declares each file with its range', () => {
				for (const f of face.files) {
					const rule = css
						.split('@font-face')
						.find((r) => r.includes(`url('./${f.file}')`) && r.includes(`'${face.family}'`));
					expect(rule, `no rule for ${f.file}`).toBeDefined();
					const range = /unicode-range:([^;]+);/.exec(rule!)![1].replace(/\s+/g, '');
					expect(parseRange(range)).toEqual(parseRange(f.unicodeRange));
				}
			});
		});
	}

	it('every character vlean shows is in a common file of each face that has it', () => {
		const used = usedCharacters();
		expect(used.size).toBeGreaterThan(200);
		const missing: string[] = [];
		for (const face of manifest.faces) {
			const common = face.files.find((f) => f.part === 'common')!;
			const kept = parseRange(common.unicodeRange);
			const declared = face.range ? parseRange(face.range) : undefined;
			const original = cmapOf(join(fontsource, face.source));
			for (const [u, where] of used) {
				if (declared && !declared.has(u)) continue;
				if (original.has(u) && !kept.has(u))
					missing.push(`${show(u)} (${where}) is in the rest of ${face.family}`);
			}
		}
		expect(missing, 'run `npm run fonts`').toEqual([]);
	});

	it('ordinary text is in every whole face’s common file', () => {
		const base = parseRange(manifest.base);
		for (const face of manifest.faces.filter((f) => !f.range)) {
			const kept = parseRange(face.files.find((f) => f.part === 'common')!.unicodeRange);
			const original = cmapOf(join(fontsource, face.source));
			const lost = [...base].filter((u) => original.has(u) && !kept.has(u)).map(show);
			expect(lost).toEqual([]);
		}
	});
});
