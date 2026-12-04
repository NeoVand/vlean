# Options for stage 2: hosting, running Lean, keeping files

For the user, 2026-12-04. Sources: three research reports in `research/`,
read in `research/notes.md`; our own measurements there; our own directions
in `platform.md`. Prices were read on 2026-12-04 and are the providers';
costs at given sizes are estimates with the arithmetic in the reports.
Nothing here is built until you choose.

## What we measured

One run of our extractor on this machine (4 cores, warm disk):

| File | Seconds | Memory of its own |
|---|---|---|
| a three-line file that imports all of Mathlib | 6 | 0.3 GB |
| the machine-written benchmark (627 steps) | 17 | 0.35 GB |
| Bertrand's postulate (1,383 steps) | 22 | 3 GB |
| Euclid | 3 | 0.1 GB |

On top of that, about 5.7 GB of Mathlib is held in memory once, however many
runs share the machine. So the natural shape is one machine with Mathlib
loaded and many short runs on it, not a machine per visitor.

## The same in every option

- **Reading costs nothing.** The site is static files. A file that has been
  run before is shown from a store keyed by its fingerprint; the famous
  proofs are computed ahead.
- **No account to read, learn or run.** Files are kept in the visitor's own
  browser, with an honest note that a browser can lose them and a one-click
  export. This is also the design with the least legal duty towards
  school-age users.
- **Signing in adds** the same files on another device, a kept copy, and
  sharing by an unlisted link. Sign-in by email link, passkey or GitHub.
  Not relying on Google: school accounts block unknown apps for under-18s.
- **The machine that runs Lean knows nothing**: no accounts, no keys, no
  files. Lean can execute anything while checking, so each run is shut in
  (no network, nothing to write to, limits on memory, time and output), the
  way the Lean community's own public editor does it, plus the memory limit
  that editor lacks.
- **One pinned Lean and Mathlib**, renewed on a calendar. Every reading says
  which it was checked with.
- **Your own machine as a second route.** A mathematician's project has its
  own versions and dependencies; a small helper on their computer, or a step
  in their repository's automation, produces the reader's data there. Free
  for us, private for them.
- **AI, later, costs us nothing at first**: a person's own key used from
  their browser works with every large provider, and OpenRouter offers a
  real "sign in with your account" billed to the person. A subscription of
  ours can come after. ("Sign in with Claude" and "with Gemini" are not
  permitted to third parties today; "Sign in with ChatGPT" exists for
  admitted apps.)

## Where the options differ

| | 1. Cloudflare + one rented server | 2. All on Cloudflare | 3. Vercel + Supabase + Cloud Run | 4. No server of ours |
|---|---|---|---|---|
| Site, store, accounts, files | Cloudflare | Cloudflare | Vercel and Supabase | Cloudflare, static only |
| Where Lean runs | One server with Mathlib kept loaded, a queue in front | Containers that sleep when idle (largest: 4 cores, 12 GB) | Containers that sleep when idle | The person's own computer or repository |
| A newcomer's first run | 3 to 22 s | A wake-up first, estimated 30 to 100 s and not yet measured, then 3 to 22 s | The same wake-up | Not possible without installing Lean (about 10 GB) |
| Per month at 100 runs a day | about $70 to 115 | about $5 to 15 | about $25 to 60 | $0 |
| at 1,000 runs a day | about $70 to 115 | about $50 to 60 | about $95 to 100 | $0 |
| at 10,000 runs a day | about $115 to 300 | about $300 to 430 | about $375 to 530 | $0 |
| You look after | One Linux server | Settings only | Settings only, three suppliers | Nothing |
| What gives first | A burst longer than the queue | The first impression; the bill at volume | The same, and traffic charges on megabyte files | It does not "run Lean for you" |

Notes on the figures: the server is Hetzner's (a cloud machine with 16 GB at
€59 to 70 a month, or a dedicated one at €99 plus €49 once); the site on
Cloudflare is $0 to 9 a month up to 100,000 visitors because Cloudflare does
not charge for traffic; Vercel's free plan is non-commercial, so option 3
starts at $20 once any money is taken.

## What I recommend

**Option 1, built in slices, the first of which is option 4.**

- The moment that must delight is a newcomer's first run. A platform that
  sleeps makes exactly that moment wait a minute. About a hundred dollars a
  month buys instant runs from the first visitor to roughly ten thousand
  runs a day, at a flat price.
- The server holds nothing. If it is down, reading and saved files still
  work and only "run" waits. Looking after it is small work.
- Moving between 1 and 2 later is cheap: the Lean machine is one address
  that takes text and returns data.

If a hundred dollars a month from the first day is not wanted, option 2 is
the one to take, after one measurement I cannot make from here: how long a
sleeping Cloudflare container takes to load Mathlib. The wait can also be
softened by waking Lean when a visitor opens the editor instead of when they
press run.

Slices, each useful alone:

1. The reader as it is, on Cloudflare, under its own address.
2. The lens for unfinished work (an open goal, an error, a `sorry`) and an
   editing pane; files kept in the browser.
3. The run service: queue, limits, the fingerprint store.
4. Accounts: sync, unlisted share links.
5. AI with a person's own key or OpenRouter account.

## What I need from you

1. **Option 1 or 2**, or "measure the wake-up first".
2. **The country this is run from, and whether there is or should be a legal
   body.** How payment can be taken and which grants are open both turn on
   it.
3. **"Not for profit"** in the charter: does it stay as written, with
   payments covering what files and AI cost to run?
4. **A name and an address** for the site, when you are ready.
5. Three funders have dates close by, by the report's reading (not
   re-checked by me): the Mozilla Fellowship (letter of intent by
   2026-12-17, up to $125k), NLnet's open call (2027-01-03), Astera's
   residency (2027-01-07). Say if you want any of them looked at properly.

## Not yet known

- The wake-up time of a sleeping container with Mathlib (decides option 2).
- Whether starting each run from an already-loaded Lean (reported to cut a
  small run to under a second) works with our extractor.
- Whether a page on our address can reach a helper on the person's computer
  in Safari. Chrome asks permission.
- This is a designer's survey of the rules for young users, not legal
  advice.
