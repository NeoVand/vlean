# vlean — Visual Lean

A visual lens over [Lean 4](https://lean-lang.org). Give it Lean code and it
shows the mathematics in it: what a theorem claims, how its proof goes, and
what is known and what is still to show at every step.

**Read with it now: <https://neovand.github.io/vlean/>**

![Euclid's theorem on the infinitude of primes, as the reader shows it](design/pictures/reader-euclid.png)

It is for two readers. The mathematician who wants to look at a proof in a
nice way. And the newcomer, a student who heard about Lean, tried to read it
and felt defeated: this is where they come to understand it.

## What it does

- **Lean stays the source of truth.** Nothing is redrawn by guesswork. Every
  formula, goal and hypothesis on the page is what Lean itself reports when
  it checks the file. The Lean text is always one button away.
- **It shows what the code leaves out.** The state of the proof after each
  step, where each fact is used, what a theorem stands on, the shape of the
  argument.
- **It works at several scales.** A whole file, one theorem, the outline of
  its proof, a single step.

On the shelf today: fifteen well-known proofs from
[Mathlib](https://github.com/leanprover-community/mathlib4) and its Archive
(from Cantor's theorem to Bertrand's postulate), and nine sections of
[Mathematics in Lean](https://github.com/leanprover-community/mathematics_in_lean)
with their solutions.

## Where it stands

This is work in progress, in three stages.

1. **The reader** (now): the read-only visual page for Lean code. It runs
   and is being polished and tested. What "finished" means, and what is
   still open, is listed in [`design/done.md`](design/done.md).
2. **A place to work**: hosted, with Lean running for you and your own
   files. Not built. The options are in
   [`design/platform-options.md`](design/platform-options.md).
3. **Help from AI** with writing proofs and learning Lean. Not started.

It is not hosted anywhere yet. To see it, run it on your own machine.

## Run it

You need [Node.js](https://nodejs.org) 22.

```bash
cd app
npm install
npm run dev
```

Then open the address it prints (usually <http://localhost:5173>).

## Read a file of your own

The page is drawn from data that Lean produces. To make that data for your
own file you need Lean, which the setup script installs (it downloads
Mathlib's prebuilt files; a few gigabytes, once).

```bash
cd spike
./setup.sh
export PATH="$HOME/.elan/bin:$PATH"
lake exe extract /path/to/YourFile.lean ../app/static/data/gallery/your-file.json
```

With `npm run dev` running, open `/read/your-file`. The name after
`gallery/` is the page's address: letters, digits and hyphens.

Your file must compile with the versions pinned in `spike/` (Lean 4.36.0,
Mathlib 4.36.0). It may import Mathlib. If Lean reports errors in it, the
command exits with code 2.

## What is where

| Folder | What |
|---|---|
| `app/` | The reader: a web application (SvelteKit, TypeScript, static output) |
| `spike/` | The extractor: a Lean program that writes what Lean knows about a file as JSON. [`spike/README.md`](spike/README.md) documents the data |
| `design/` | Design notes: what is built, why, and how it is judged |
| `research/` | Reports on prior work. Evidence, not instructions |

The project's goal, scope and principles are in [`CLAUDE.md`](CLAUDE.md).

## Tests

```bash
cd app
npm run check      # types
npm run lint       # formatting and lint
npx vitest run     # unit tests
npm run test:e2e   # browser tests
```

The same checks run on GitHub in three browser engines
(`.github/workflows/tests.yml`).

## Credits

- The proofs on the shelf are from Mathlib and its Archive, by the Mathlib
  community, under the Apache License 2.0, unmodified. The authors of each
  file are listed in
  [`app/static/data/gallery/NOTICE`](app/static/data/gallery/NOTICE).
- The second shelf holds the Lean source files of *Mathematics in Lean* by
  Jeremy Avigad and Patrick Massot, under the Apache License 2.0, unmodified,
  with data computed from them. See
  [`app/static/data/books/mil/NOTICE`](app/static/data/books/mil/NOTICE).
  The book's text is not included.
- The machine-written proofs are DeepSeek-Prover-V2's published solutions of
  two miniF2F problems. Each file's header says where it is from and the one
  mechanical change made to it.
- Most titles on the first shelf are those of Freek Wiedijk's list,
  [Formalizing 100 Theorems](https://www.cs.ru.nl/~freek/100/).

None of them endorses this project.

## Licence

MIT. See [`LICENSE`](LICENSE). A public good, not for profit.
