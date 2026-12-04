"""Cut the heavy type faces in two: the signs vlean shows, and the rest.

Run by hand from app/ as `npm run fonts` after the data under static/data or
the app's own text gains a sign; the browser test and `faces.spec.ts` say when.
Not part of `npm run build`: the files it writes are committed.

For every face below it reads the original file from node_modules and writes,
into src/fonts/:

  <name>-common.woff2  every character of the face that the app's own text
                       (src/) or any file under static/data uses, plus basic
                       Latin, Latin-1, general punctuation and a few signs
                       ordinary text uses, so plain text never needs the rest;
  <name>-rest.woff2    every other character of the face, which the browser
                       fetches only when a page shows one of them;

and faces.css (the @font-face rules, each with the unicode-range of exactly
the characters its file maps) and faces.json (the same ranges, for the tests).

A subset keeps every table and feature the original has (kerning, marks, the
MATH table, hinting, the name table), so it draws the characters it keeps
exactly as the whole face does.
"""

import html
import json
import os
import re
import shutil
import subprocess
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(APP, 'src', 'fonts')
FONTSOURCE = os.path.join(APP, 'node_modules', '@fontsource')

# Characters every common file keeps, used or not: ordinary text in any
# Western language, its punctuation and spaces, and the replacement sign.
BASE = [
    (0x0020, 0x007E),  # basic Latin: letters, digits, punctuation
    (0x00A0, 0x00FF),  # Latin-1: no-break space, accented letters, signs
    (0x2000, 0x206F),  # general punctuation: spaces, dashes, quotes, joiners
    (0x20AC, 0x20AC),  # euro sign
    (0x2122, 0x2122),  # trade mark sign
    (0x2212, 0x2212),  # minus sign
    (0xFFFD, 0xFFFD),  # replacement character
]

# The faces. `range` limits a face to the characters its family is declared
# for (the faces carried for a handful of signs); None means the whole face.
# `split` False writes one file: the face's characters within its range.
FACES = [
    {
        'name': 'stix-two-math',
        'family': 'vlean STIX Two Math',
        'source': 'stix-two-math/files/stix-two-math-latin-400-normal.woff2',
        'licence': 'stix-two-math/LICENSE',
        'range': None,
        'split': True,
        'size_adjust': None,
    },
    {
        'name': 'dejavu-mono',
        'family': 'DejaVu Mono',
        'source': 'dejavu-mono/files/dejavu-mono-latin-400-normal.woff2',
        'licence': 'dejavu-mono/LICENSE',
        'range': None,
        'split': True,
        'size_adjust': None,
    },
    {
        'name': 'dejavu-serif-modifiers',
        'family': 'vlean modifier letters',
        'source': 'dejavu-serif/files/dejavu-serif-latin-400-normal.woff2',
        'licence': 'dejavu-serif/LICENSE',
        'range': [(0x1D2C, 0x1DBF)],
        'split': True,
        'size_adjust': '91%',
    },
    {
        'name': 'dejavu-mono-dagger',
        'family': 'vlean dagger',
        'source': 'dejavu-mono/files/dejavu-mono-latin-400-normal.woff2',
        'licence': 'dejavu-mono/LICENSE',
        'range': [(0x271D, 0x271D)],
        'split': False,
        'size_adjust': '87%',
    },
]

# The licence texts that must accompany the files (OFL 1.1 condition 2; the
# Bitstream Vera and Arev permission notices), copied beside them.
LICENCES = {
    'stix-two-math/LICENSE': 'LICENSE-STIX-Two-Math.txt',
    'dejavu-mono/LICENSE': 'LICENSE-DejaVu.txt',
    'dejavu-serif/LICENSE': 'LICENSE-DejaVu.txt',
}

SOURCE_EXT = ('.svelte', '.ts', '.js', '.css', '.html')
TEST_FILE = re.compile(r'\.(spec|test|e2e)\.(ts|js)$')


def visible(cp):
    """A character that is drawn: not a C0 or C1 control."""
    return cp >= 0x20 and not 0x7F <= cp <= 0x9F


def walk(value, into):
    if isinstance(value, str):
        into.update(ord(c) for c in value)
    elif isinstance(value, dict):
        for k, v in value.items():
            into.update(ord(c) for c in k)
            walk(v, into)
    elif isinstance(value, list):
        for v in value:
            walk(v, into)


def decode_escapes(text):
    """The characters a source file writes as escapes: JS, HTML and CSS."""
    found = set()
    for m in re.finditer(r'\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})', text):
        found.add(int(next(g for g in m.groups() if g), 16))
    for m in re.finditer(r'&#[xX]([0-9a-fA-F]+);?|&#([0-9]+);?', text):
        hexa, dec = m.groups()
        found.add(int(hexa, 16) if hexa else int(dec))
    found.update(ord(c) for c in html.unescape(text))
    for m in re.finditer(r'\\([0-9a-fA-F]{1,6})(?![0-9a-fA-F])', text):
        found.add(int(m.group(1), 16))
    return found


def used_characters():
    used = set()
    data = os.path.join(APP, 'static', 'data')
    for root, _, files in os.walk(data):
        for f in files:
            path = os.path.join(root, f)
            with open(path, encoding='utf-8') as fh:
                text = fh.read()
            if f.endswith('.json'):
                walk(json.loads(text), used)
            else:
                used.update(ord(c) for c in text)
    src = os.path.join(APP, 'src')
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if not d.endswith('-snapshots')]
        for f in files:
            if not f.endswith(SOURCE_EXT) or TEST_FILE.search(f):
                continue
            path = os.path.join(root, f)
            if os.path.dirname(path) == OUT:
                continue  # the generated rules list every character of every face
            with open(path, encoding='utf-8') as fh:
                text = fh.read()
            used.update(ord(c) for c in text)
            used.update(decode_escapes(text))
    return {cp for cp in used if visible(cp) and cp <= 0x10FFFF}


def in_ranges(cp, ranges):
    return any(a <= cp <= b for a, b in ranges)


def to_ranges(cps):
    out = []
    for cp in sorted(cps):
        if out and cp == out[-1][1] + 1:
            out[-1][1] = cp
        else:
            out.append([cp, cp])
    return out


def css_range(cps):
    return ','.join(
        f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in to_ranges(cps)
    )


def options():
    o = subset.Options()
    o.flavor = 'woff2'
    o.layout_features = ['*']
    o.layout_scripts = ['*']
    o.name_IDs = ['*']
    o.name_languages = ['*']
    o.name_legacy = True
    o.legacy_kern = True
    o.hinting = True
    o.notdef_glyph = True
    o.notdef_outline = True
    o.glyph_names = True
    o.symbol_cmap = True
    o.legacy_cmap = True
    o.prune_unicode_ranges = False
    o.prune_codepages = False
    o.recalc_bounds = False
    o.recalc_timestamp = False
    o.recalc_average_width = False
    o.recalc_max_context = False
    o.drop_tables = []
    o.passthrough_tables = True
    o.ignore_missing_unicodes = True
    return o


def write_subset(source, cps, path):
    font = TTFont(source, recalcTimestamp=False)
    sub = subset.Subsetter(options())
    sub.populate(unicodes=sorted(cps))
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(path)
    got = set(TTFont(path).getBestCmap())
    if not set(cps) <= got:
        sys.exit(f'{path}: lost {len(set(cps) - got)} of the characters asked for')
    return got


def face_rule(face, file, cps):
    lines = [
        '@font-face {',
        f"\tfont-family: '{face['family']}';",
        '\tfont-style: normal;',
        '\tfont-weight: 400;',
        '\tfont-display: swap;',
        f"\tsrc: url('./{file}') format('woff2');",
        f'\tunicode-range: {css_range(cps)};',
    ]
    if face['size_adjust']:
        lines.append(f"\tsize-adjust: {face['size_adjust']};")
    lines.append('}')
    return '\n'.join(lines)


def show(cps):
    return ''.join(chr(cp) if cp > 0x20 else ' ' for cp in sorted(cps))


def main():
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        if old.endswith('.woff2'):
            os.remove(os.path.join(OUT, old))
    used = used_characters()
    print(f'characters used by src/ and static/data: {len(used)}')
    print(show(used))
    print()

    rules = []
    manifest = []
    for face in FACES:
        source = os.path.join(FONTSOURCE, face['source'])
        cmap = set(TTFont(source).getBestCmap())
        if face['range']:
            cmap = {cp for cp in cmap if in_ranges(cp, face['range'])}
        # A face carried for a handful of signs has no ordinary text in its
        # range: its common file holds the signs used, nothing more.
        wanted = used if face['range'] else used | {cp for a, b in BASE for cp in range(a, b + 1)}
        parts = ['common', 'rest'] if face['split'] else ['common']
        before = os.path.getsize(source)
        print(f"{face['family']} ({face['source']}, {before / 1024:.0f} KB, {len(cmap)} characters)")
        entry = {
            'name': face['name'],
            'family': face['family'],
            'source': face['source'],
            'range': css_range({cp for a, b in face['range'] for cp in range(a, b + 1)}) if face['range'] else None,
            'files': [],
        }
        declared = set()
        for part in parts:
            cps = (cmap & wanted if part == 'common' else cmap) - declared
            if not cps:
                continue
            file = f"{face['name']}-{part}.woff2" if face['split'] else f"{face['name']}.woff2"
            path = os.path.join(OUT, file)
            # The subset can map a few more characters than asked: a sign that
            # another becomes through a feature (∈ mirrored is ∋). They are
            # drawn from this file and left out of the next one.
            cps = (write_subset(source, cps, path) & cmap) - declared
            declared |= cps
            size = os.path.getsize(path)
            print(f'  {file:36s} {len(cps):5d} characters {size / 1024:7.1f} KB')
            if part == 'common' or len(cps) <= 300:
                print('   ', show(cps - {cp for a, b in BASE for cp in range(a, b + 1)}) or '(base only)')
            rules.append(face_rule(face, file, cps))
            entry['files'].append({'file': file, 'part': part, 'bytes': size, 'unicodeRange': css_range(cps)})
        manifest.append(entry)
        print()

    for src, dst in LICENCES.items():
        shutil.copyfile(os.path.join(FONTSOURCE, src), os.path.join(OUT, dst))

    header = (
        '/*\n'
        ' * Generated by `npm run fonts` (scripts/fonts.py): do not edit by hand.\n'
        ' *\n'
        ' * Each heavy face is cut in two: the common file holds every character\n'
        ' * vlean shows today plus ordinary text, the rest file every other\n'
        ' * character of the face. The browser fetches a file only when the page\n'
        ' * shows a character in its unicode-range, so the rest is fetched only\n'
        ' * for Lean that brings a sign vlean has not seen. Licences: the\n'
        ' * LICENSE-*.txt files beside this one.\n'
        ' */\n'
    )
    with open(os.path.join(OUT, 'faces.css'), 'w', encoding='utf-8') as fh:
        fh.write(header + '\n' + '\n\n'.join(rules) + '\n')
    with open(os.path.join(OUT, 'faces.json'), 'w', encoding='utf-8') as fh:
        json.dump({'base': css_range({cp for a, b in BASE for cp in range(a, b + 1)}), 'faces': manifest}, fh, indent='\t')
        fh.write('\n')
    subprocess.run(['npx', 'prettier', '--write', '--log-level', 'warn', OUT], cwd=APP, check=True)


if __name__ == '__main__':
    main()
