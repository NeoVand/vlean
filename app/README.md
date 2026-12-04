# The reader

The web application of [vlean](../README.md): SvelteKit, TypeScript, static
output.

```bash
npm install
npm run dev        # the reader, with live reload
npm run build      # the static site, into build/
npm run preview    # serve the built site
```

Checks:

```bash
npm run check      # types
npm run lint       # formatting and lint
npx vitest run     # unit tests
npm run test:e2e   # browser tests (Playwright)
npm run audit:boxes   # measures every box on eight faces of the pages
npm run audit:sheet   # the same, as a sheet of pictures
```

The data the pages are drawn from is in `static/data/`. It is written by the
extractor in [`../spike`](../spike/README.md); nothing here edits it.

Design notes are in [`../design`](../design). The rules for boxes, spacing
and how a formula breaks are in [`../design/polish.md`](../design/polish.md).
