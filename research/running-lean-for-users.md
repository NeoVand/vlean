# Running Lean 4 with Mathlib for anonymous web visitors: options, costs, latency, risks

Research report, written 2026-12-04. All web sources were accessed on 2026-12-04 unless a
different date is given. Marks used:

- **verified**: read at a primary source (official docs, pricing page, project source code or
  README, maintainer's own post).
- **reported**: a secondary source, a third-party benchmark, or a single author's own claims.
- **estimate**: my own reasoning, shown.

Some local measurements were taken by listing file sizes in this machine's existing Lean
install (`spike/`, Lean v4.36.0 and Mathlib tag v4.36.0). Lean was not run.

---

## Findings in one page

1. **Mathlib is about 10 GB on disk with the toolchain, and about 5 GB of it is mapped at
   `import Mathlib`.** Measured locally for Lean v4.36.0 and Mathlib v4.36.0: toolchain 3.1 GB;
   Mathlib's `build/lib` 6.2 GB (`.olean` 1.8 GB, `.olean.private` 3.6 GB, `.ilean` 0.3 GB,
   `.ir` 0.25 GB, the rest hashes and traces); all Mathlib dependencies together add about
   0.4 GB. **verified (local `du`)**. A runtime image can drop some of this (for example
   `.ilean`, `.trace`, `.hash`, the C sources and static libraries in the toolchain), but it
   stays in the 6–10 GB class. **estimate**
2. **One Lean process after `import Mathlib` is about 5.3–5.9 GB resident, but only about
   0.9 GB of that is private.** The rest is memory-mapped `.olean` data that the operating
   system holds once and shares between processes on the same machine. A third-party
   measurement (Lean/Mathlib v4.33.1, September 2026) reports 5.68 GB resident of which about
   4.9 GB is clean mapped library and 0.86 GB private; it also reports three editor workers
   costing about 4.9 GB shared plus about 0.9 GB each. **reported** ([lean-optimizations][romik]).
   So **N warm workers on one machine cost about 5 GB + N × (1–3) GB**, while **N separate VMs
   or containers cost N × (6–8) GB**. This one fact drives most of the cost comparison.
3. **A cold `import Mathlib` is slow; a warm one is seconds.** The same source reports, on an
   AWS t4g.large: cold import (files not in page cache) 104 s; warm import 5.7 s; on an M2 Pro
   Mac, 10.2 s warm; in a Linux arm64 container, 2.4 s warm. **reported** ([romik]). Any design
   that starts a fresh machine from a cold disk for each visitor pays tens of seconds before
   Lean reads the first line of their file.
4. **Forking a process that has already imported Mathlib is the fastest known way to get a
   fresh worker.** Reported: one check in a forked worker 0.25 s versus 5.9 s with a warm
   import, on the same t4g.large. **reported** ([romik]). Firecracker-style memory snapshots
   are the VM-level equivalent: a microVM restored from a snapshot taken after the import.
   AWS Lambda MicroVMs (launched June 2026) snapshot memory and disk after your application
   starts and launch new microVMs from that snapshot. **verified** ([AWS MicroVMs guide][awsmvm]).
5. **The extractor is a custom Lean program, so the service must run your own code.** Hosted
   "verify this proof" APIs (for example Axiom's AXLE, free with rate limits) cannot produce the
   JSON the reader needs. They could at most serve as a compile check. **estimate** (from what
   these APIs expose: [AXLE paper][axle], [AXLE site][axlesite]).
6. **Lean elaboration runs arbitrary code, and the Lean projects that serve the public isolate it
   with bubblewrap.** The live editor (lean4web) and the game server (lean4game) both start Lean
   under `bwrap` with no network, read-only mounts and fresh namespaces. **verified**
   ([lean4web bubblewrap.sh][bwrapsh], [lean4game README][l4g]). Since Lean v4.36.0, Lake's own
   `lake check` and `lake comparator` sandbox untrusted projects with `bwrap` too.
   **verified (local toolchain source)**. lean4web's script sets **no memory limit**: its comment
   says `ulimit -m` "is not supported by modern linux". The public server was OOM-killed in
   December 2025 at a 113 GB memory peak. **verified** ([Zulip, Dec 2025][oom]). Memory caps
   (cgroups), wall-clock limits and output limits are a must, not an extra.
7. **Full Mathlib does not run in a browser tab today.** Official Lean WebAssembly builds ended
   after v4.15.0. **reported** ([Zulip][wasmzulip]). Community wasm64 builds run core Lean and
   load *curated subsets* of Mathlib. One claims about 460 MB download and about 2.5 GB tab
   memory for its curated subset. **reported** ([QED64][qed64], [lean-init-ide][initide]).
   Memory64 ships in Chrome (133+) and Firefox (134+). Safari support is unclear as of this
   writing. **reported** ([caniuse][caniuse64]).
8. **Scale-to-zero platforms charge little at small volume but punish cold starts; an always-on
   server charges a flat amount and shares the 5 GB of mapped Mathlib among all workers.** At
   100–1,000 runs a day, everything plausible costs between about $0 and $100 a month. At
   10,000 runs a day:
   - one rented dedicated server (about €99–259/month) is cheapest;
   - per-request serverless containers cost about $300–450/month;
   - a fresh microVM per run costs about $1,500–3,900/month.

   All **estimate**; see section 7.

---

## 1. How others do it

### lean4web (live.lean-lang.org, lean.math.hhu.de)

- **Architecture.** A Node.js server (`server/index.mjs`) accepts a WebSocket per browser tab
  and starts one `lake serve` (the Lean language server) per connection, inside a Lake project
  chosen from a `Projects/` directory (for example a Mathlib-latest project). The browser speaks
  LSP to it over `vscode-ws-jsonrpc`. **verified** ([index.mjs][l4wsrc]). The README says Lean
  runs "on a web server, and not in the browser", and that "serious Lean code development and
  larger projects are considered out-of-scope". **verified** ([lean4web README][l4w]).
- **Isolation.** `server/bubblewrap.sh` runs `lake serve` under `bwrap`. It sets:
  - read-only binds of the project, the toolchain and `/usr`;
  - a tmpfs `/tmp`;
  - `--unshare-user --unshare-pid --unshare-net --unshare-uts --unshare-ipc --unshare-cgroup`;
  - `--clearenv` and `--die-with-parent`;
  - `ulimit -t 3600` (one hour of CPU time per process).

  There is no memory limit. The script's comment reads "The RSS limit (ulimit -m) is not
  supported by modern linux!". **verified** ([bubblewrap.sh][bwrapsh]). The server refuses to
  start without working `bwrap` unless `NO_BWRAP=true`. **verified** ([index.mjs][l4wsrc]).
  Installation docs: "Running a Lean instance on a server is always a potential security risk."
  **verified** ([Installation.md][l4winst]).
- **Operations.** nginx and pm2, plus a cron job every 6 hours that rebuilds the projects
  (updating Mathlib) and deletes the Mathlib cache nightly. **verified** ([Maintenance.md][l4wmaint]).
- **Who runs and pays.** The playground at live.lean-lang.org "is maintained by the Lean FRO".
  **verified** ([SECURITY.md][l4wsec]). The machine type and its cost are not published (see
  "Could not find out").
- **Load.** In September 2024 a Lean FRO developer reported "about 50 concurrent users" hitting
  resource limits, and said "some sessions may error out and restart when memory is sparse".
  A teacher reports classes of up to 50 students without Mathlib working well. **verified**
  ([Zulip, Sep–Oct 2024][usage]). In December 2025 the server's service was OOM-killed with
  "113.1G memory peak, 31.9G memory swap peak". **verified** ([Zulip, Dec 2025][oom]). That
  implies a machine with roughly 128 GB of RAM or more. **estimate**
- **Lesson.** One `lake serve` per visitor is the LSP model: interactive, but each open file holds
  a worker with Mathlib loaded for as long as the tab is open.

### lean4game (Natural Number Game, adam.math.hhu.de)

- Hosted at adam.math.hhu.de (Heinrich Heine University Düsseldorf). It also runs Lean under
  bubblewrap. **verified** ([lean4game README][l4g]).
- The current server API is HTTP request/response, not LSP over WebSocket. It has
  `POST /api/lean/start/:owner/:game` to start an instance, `.../check` to "submit a proof",
  `.../preload`, keepalive and stop. **verified** ([api.md][l4gapi]).
- Resource controls **verified** ([server.md][l4gsrv]):
  - `MAX_MEMORY_USAGE` (default 0.9): above this share of RAM, new games are refused with 503.
  - `PRIORITY_MAX_MEMORY_USAGE` (0.97): a higher cap for trusted networks.
  - `LEAN_MAX_OPEN_DOCS` (default 2): "each open document is a separate Lean worker process with
    the game's imports loaded".
  - `LEAN_CHECK_TIMEOUT_MS` (default 120,000): a check past this gets 504 and its worker is
    stopped.
  - `LEAN_IDLE_MINUTES` (default 5): idle instances are stopped.
- Setup: on Ubuntu 24.04+, `bwrap` needs an AppArmor profile, or it fails with "setting up uid
  map: Permission denied". **verified** ([setup.md][l4gsetup]).
- No hardware or capacity figures are published. A 2023 Zulip post after an outage said "we
  clearly need at least a second server". **reported** (old, September 2023).

### Batch and REPL servers built for AI work

- **Lean REPL (`leanprover-community/repl`).** JSON commands on stdin, run with `lake env`.
  It can pickle an environment or proof state to an `.olean` file and unpickle it later
  ("as long as the same imports are available"). Pickles store only the difference from the
  imports, are "generally small", and unpickling "uses memory mapping". **verified**
  ([repl README][repl]). There is no sandbox.
- **Kimina Lean Server.** FastAPI around a pool of REPLs, with these settings **verified**
  ([kimina README][kimina]):
  - max REPLs defaults to CPU count − 1;
  - per-REPL memory limit (Linux) defaults to 8 GB;
  - `LEAN_SERVER_INIT_REPLS` pre-starts REPLs per import header;
  - REPL reuse can be unlimited;
  - commands run with `"gc": true` to drop environments.

  The technical report says workers are kept in an LRU cache keyed by the header (for example
  `import Mathlib`), and only the body is elaborated. It verified 9,419 proofs in 7 min 56 s on
  64 cores. **reported** ([arXiv 2504.21230v3][kiminapaper]). That is about 20 proofs/s, or
  about 3 core-seconds per (small, competition-style) proof. **estimate** (arithmetic). No
  sandbox is described.
- **LeanInteract.** Python wrapper around the REPL. Supports Lean v4.8.0-rc1 to v4.36.0-rc1,
  caches built REPLs per dependency set, and supports pickling. **verified**
  ([LeanInteract README][leaninteract]). No sandbox or memory numbers.
- **PyPantograph.** Machine-to-machine interface for tactics. The landing page gives no
  resource numbers. **verified** ([PyPantograph][pantograph]).
- **AXLE (Axiom Lean Engine).** Hosted, multi-tenant, free API for checking and manipulating
  Lean. **verified** ([AXLE paper, June 2026][axle]):
  - "each request runs in its own sandboxed process", which "blocks network access and prevents
    the candidate from writing to the filesystem";
  - it keeps Mathlib preloaded;
  - benchmarked at 2.09 requests/s on an r7a.2xlarge (8 vCPU, 64 GiB) at concurrency 8, median
    latency 1.05 s.

  Its site lists limits of 10 active requests for anonymous users and 20 with an API key, with a
  15-minute maximum timeout. **verified** ([axle.axiommath.ai][axlesite]). It runs its own tools,
  not arbitrary metaprograms such as an extractor.
- **lean-eval (Lean FRO benchmark).** User-submitted Lean "is elaborated in exactly one place",
  inside bubblewrap via `lake comparator`. "Failure to create a sandbox is an error; there is no
  unsandboxed fallback." It previously used Landrun. **verified** ([lean-eval SECURITY.md][leaneval]).
- **PandaStack (third-party microVM service), November 2026.** **reported** ([PandaStack blog][panda]):
  - Firecracker microVMs restored from a snapshot in 179 ms p50;
  - a copy-on-write root filesystem so the multi-GB Mathlib tree is not copied;
  - an example template with 8,192 MB RAM;
  - its own note that the default 1 GiB "is too small for importing Mathlib";
  - outbound internet open by default, so the checker adds `unshare --net` inside the guest.

### Hosted notebooks or playgrounds

- Beyond lean4web instances and the browser builds in section 3, I found no hosted Lean notebook
  service that accepts anonymous Mathlib code.
- The lean4web README itself points users with larger projects to GitHub Codespaces or Gitpod.
  **verified** ([lean4web README][l4w]).

---

## 2. Resource facts

| Quantity | Value | Status | Source |
|---|---|---|---|
| Toolchain v4.36.0 on disk | 3.1 GB (`lib/lean` 2.8 GB, `bin` 91 MB) | verified (local) | `du` on `~/.elan/toolchains` |
| Mathlib v4.36.0 `build/lib` | 6.2 GB total: `.olean` 1.8 GB, `.olean.private` 3.6 GB, `.olean.server` 0.12 GB, `.ilean` 0.3 GB, `.ir` 0.25 GB, `.hash`+`.trace` 0.24 GB; 8,731 modules | verified (local) | `du` on `spike/.lake/packages/mathlib` |
| Mathlib package dir incl. sources and git | 7.0 GB | verified (local) | same |
| Other dependencies (Batteries, Aesop, Qq, ProofWidgets, Plausible…) | about 0.4 GB | verified (local) | same |
| Mathlib cache download (`lake exe cache get`) | about 5.1 GB full (2025 figure) | reported | [Zulip][cachezulip] |
| Resident memory after `import Mathlib` | 5.26–5.9 GB depending on machine; shrinks on machines with less RAM (within 2% when re-run in an 8 GB cgroup) | reported | [romik] |
| Private vs shared after import | ~0.86 GB private, ~4.9 GB clean mapped | reported | [romik] |
| Several workers | ~4.9 GB shared + ~0.9 GB each (idle editor workers) | reported | [romik] |
| Peak during a beginner's editor session | 8.0 GB resident per worker (one `exact?` adds ~2 GB) | reported | [romik] |
| Warm `import Mathlib` | 2.4 s (arm64 container), 5.7 s (t4g.large), 10.2 s (M2 Pro) | reported | [romik] |
| Cold `import Mathlib` | 104 s (t4g.large, files not cached) | reported | [romik] |
| One check in a worker forked after import | 0.25 s vs 5.9 s warm import + check | reported | [romik] |
| Lake start-up per invocation | 11.2 s (reported before a patch) | reported | [romik] |
| Typical 400-line file (your extractor) | ~13 s on one core, oleans on disk | given in the brief | — |

Notes:

- **Which oleans are mapped.** Whether a non-`module` file that says `import Mathlib` maps the
  `.olean.private` files as well as `.olean` is not stated in what I read. The ~4.9 GB of mapped
  data reported for v4.33.1 fits "public plus private", so plan for about 5–5.5 GB mapped.
  **estimate**
- **The third-party numbers.** The [lean-optimizations][romik] numbers come from one author
  (repository dated 2026, Lean/Mathlib v4.33.1) who also proposes patches. Use the "before"
  columns as unmodified Lean.
- **Ways to keep a worker warm and feed it many files.**
  - **`lake serve` (LSP), as lean4web does.** One file worker per open document, and Mathlib
    stays loaded while the document is open. Good for interactive editing; each document holds
    about 1–3 GB private.
  - **Lean REPL with a header cache, as Kimina does.** One process per header; each new command
    is elaborated in the imported environment, and pickles snapshot intermediate states. Fast,
    but all requests in one process share global state (IO refs, environment extensions,
    caches). One visitor's `#eval` could affect the next visitor's run, and a crash kills the
    pool member. **estimate**
  - **A long-lived Lean program using `Lean.Elab.Frontend`, which is what an extractor already
    is.** It imports once, then elaborates each new input against the imported environment. It
    has the same sharing problem as the REPL. **estimate**
  - **Fork after import.** A parent process imports Mathlib and then `fork()`s per request.
    The child elaborates and exits. Copy-on-write keeps the child's cost at its own private
    allocations, and each run starts from a clean state. The child can drop into new namespaces
    and resource limits before it reads user input. Reported to work (0.25 s per check,
    Linux-only). **reported** ([romik]). Caveat: Lean is multi-threaded, and only the forking
    thread survives a `fork()`, so the parent must fork from a quiescent state. **estimate**
  - **VM memory snapshot after import** (Lambda MicroVMs, Firecracker, possibly Modal memory
    snapshots). This is the same idea one level down, and it gives a VM boundary per run.
- **Pickled environments** help reuse *a user's own* prefix (for example "the file up to line
  200"). They do not help with Mathlib itself, which is already memory-mapped. **estimate**

---

## 3. Lean in the browser

- **Official builds.** Lean shipped a wasm32 build up to v4.15.0 and dropped it. The reason
  given on Zulip is that Emscripten's `EXPORT_ALL` hit a 10,000-exported-symbol limit.
  **reported** ([Zulip][wasmzulip]). I found no official plan to bring it back.
- **Community builds that run core Lean in a tab today:**
  - **lean-init-ide** (Qedium) **reported** ([README][initide]):
    - Lean 4.36.0 compiled to wasm32, with the language server in a Web Worker;
    - loads Init (~102 MiB), Std (~68 MiB) and Batteries (~4.8 MiB) on demand;
    - an experimental wasm64 runtime loads a "curated Mathlib subset" of 189 modules;
    - needs cross-origin isolation (COOP/COEP) and SharedArrayBuffer, and works best in
      Chromium;
    - return visits start in about 4–7 s.
  - **QED64** **reported** ([QED64][qed64]):
    - a wasm64 Lean fork;
    - "not all of Mathlib is here" (curated);
    - first visit downloads about 460 MB;
    - about 2.5 GB tab memory with its Mathlib environment;
    - later visits start in "a few seconds".
  - **lean4-wasm-in-browser** (cauli) runs a Lean fork in a Web Worker for game courses without
    Mathlib, served from Cloudflare Pages and R2. **reported** ([repo][cauli])
  - **lean4bricks** and **leanui** are other wasm Lean projects; Lean4Bricks needs Chromium 133+
    and about 48 MiB. **reported** (search results only).
- **Limits that matter for full Mathlib** (**estimate**):
  - 32-bit wasm caps memory at 4 GB, which is less than what `import Mathlib` maps on native
    Linux (~5 GB). Full Mathlib therefore needs Memory64.
  - Memory64 is in Chrome from 133 and Firefox from 134. Safari is unclear: caniuse lists it as
    unsupported through 27.2, while a WebKit Technology Preview note says support was added.
    **reported** ([caniuse][caniuse64], [Chrome intent][chrome64]).
  - Even then the download would be 1.8–5.4 GB of oleans (compressed maybe a third of that;
    **estimate**), unless oleans are fetched lazily over HTTP. No project I found demonstrates
    lazy per-module loading of all Mathlib.
  - The extractor is itself a Lean program and would need to run inside the wasm Lean too.
- **What works today:** core Lean (Init/Std/Batteries) and curated Mathlib subsets, in Chromium
  and probably Firefox, after a download of 100–500 MB. **What does not:** `import Mathlib`
  with all of Mathlib, in any browser, on a phone, or reliably in Safari. **reported/estimate**

---

## 4. Sandboxing arbitrary Lean code

**What the code can do.** Elaborating a file runs user code:

- `#eval`, `run_cmd`, `run_tac`, macros and elaborators;
- `initialize` in imported modules (but you control imports if only Mathlib is allowed);
- full `IO`: files, processes, network, environment variables.

Lean users on Zulip call running untrusted Lean "a major security risk that needs sandboxing".
**reported** ([Zulip, search results][zulipsec]). Separately, a crafted `.olean` file was
reported as an arbitrary-code-execution vector, since fixed by hardening the loader.
**reported** (third-party post; the Lake help text below confirms the loader is treated as
untrusted). Visitors can only submit source text, not `.olean` files, if uploads are limited to
`.lean`. **estimate**

**What the public Lean services use:**

- **lean4web and lean4game:** bubblewrap with user, PID, net, IPC, UTS and cgroup namespaces,
  read-only binds, a cleared environment and a CPU-time ulimit. lean4game adds memory-share
  refusal, two open documents per instance, a 120 s check timeout and a 5-minute idle stop.
  **verified** ([bwrapsh], [l4gsrv]).
- **Lake itself (v4.36.0):** `lake check` and `lake comparator` treat the project as "untrusted
  input" and build it "inside a `bwrap` sandbox". They promise that "none of its `.olean` files
  is ever loaded into Lake's own address space". `/` is bound read-only, home directories are
  covered, only `.lake` is writable, and "the build, the export and any external kernels run in
  an empty network namespace". **verified** (local toolchain source,
  `src/lean/lake/Lake/CLI/Help.lean`).
- **lean-eval:** bubblewrap through Lake, pinned and checksum-verified, with an AppArmor profile
  and no unsandboxed fallback. **verified** ([leaneval]).
- **AXLE:** "its own sandboxed process", with no network and no filesystem writes. The
  technology is not stated. **verified** ([axle]).

**Layers to choose from (strongest last):**

1. **Linux namespaces with bubblewrap or nsjail.** Cheap (milliseconds), shares the host kernel,
   no extra memory. It needs unprivileged user namespaces, or setuid `bwrap`, plus an AppArmor
   profile on newer Ubuntu. nsjail adds built-in cgroup and seccomp settings; bwrap needs
   `systemd-run`/cgroups or `prlimit` alongside. A kernel bug reachable from inside escapes it.
   **estimate**
2. **gVisor** (user-space kernel). Used by Cloud Run gen1, which is "based on gVisor" and
   emulates "most, but not all" system calls. **verified** ([Cloud Run environments][crenv]).
   Modal also uses it. **reported** (not checked on Modal's site). It costs some speed on
   syscall- and mmap-heavy work. Its effect on Lean's mmap of 5 GB of oleans is not measured.
   **estimate**
3. **Firecracker or other microVMs** (own guest kernel). Used by:
   - Cloudflare Containers: "each container instance runs in a microVM with its own kernel";
     **verified** ([CF architecture][cfarch])
   - Fly.io Machines and Lambda MicroVMs; **verified** ([Fly suspend][flysuspend], [awsmvm])
   - Cloud Run gen2; **verified** ([crenv])
   - Vercel Sandbox and E2B. **reported**

   A platform's microVM isolates you from *other customers*. If one warm container serves many
   visitors, isolation *between your visitors* still needs layer 1 or a fresh VM per run.
   **estimate**
4. **Fresh VM per run, restored from a snapshot** (Lambda MicroVMs, PandaStack-style
   Firecracker). This is the strongest separation between visitors, and the most expensive per
   run. **estimate**

**Limits any design needs** (**estimate**, informed by the incidents above):

- a memory cap per run via cgroups, for example `MemoryMax=4G` (lean4web's lack of one is what
  allowed the 113 GB OOM);
- a wall-clock timeout, for example 60–120 s (lean4game uses 120 s). Do not rely only on Lean's
  `maxHeartbeats`, which user code can raise with `set_option`;
- a CPU-time limit;
- a cap on the size of output JSON and messages;
- a process count limit;
- no network namespace;
- a read-only toolchain and Mathlib;
- a private tmpfs with a size cap;
- `--die-with-parent`;
- killing the whole process group on timeout.

**Known incidents and warnings:**

- the live server OOM in December 2025 (above);
- sessions erroring out "when memory is sparse" (2024);
- lean4game outages during classes (2023, older than a year);
- no reported sandbox escapes found.

---

## 5. Where to run it

Workload: a 6–10 GB read-only image, about 3 GB private RAM per worker plus about 5 GB of shared
mapped oleans per machine, 5–60 s CPU bursts, near-zero cost when idle, short cold start.
Prices below are list prices read 2026-12-04.

### Cloudflare

- **Workers (alone): cannot.** 128 MB memory per isolate, 64 MiB script size. **verified**
  ([Workers limits][cfwl])
- **Containers.** Generally available since 2026-04-13. **verified** ([CF changelog][cfcl])
  - **Instance types:** up to `standard-4` (4 vCPU, 12 GiB, 20 GB disk). Custom types have a
    1 vCPU minimum.
  - **Image size limit:** "same as the instance disk space", so a 10 GB image needs a type with
    at least 12–16 GB of disk.
  - **Prices (Workers Paid, $5/month):**
    - memory $0.0000025 per GiB-s, provisioned;
    - CPU $0.000020 per vCPU-s, *active use only*;
    - disk $0.00000007 per GB-s, provisioned;
    - included each month: 25 GiB-h, 375 vCPU-min and 200 GB-h;
    - billed per 10 ms while running;
    - egress $0.025/GB after 1 TB in North America and Europe.

    **verified** ([CF pricing][cfprice], [CF limits][cflimits])
  - **Cold start:** "Container cold starts can often be in the 1-3 second range", depending on
    image size and entrypoint. **verified** ([cfarch]). Lean's cold import adds to this (see
    section 2).
  - **Snapshots** (public beta since 2026-09-30) capture the *filesystem* only, not memory or
    processes. **verified** ([cfcl])
  - **Idle:** `setInactivityTimeout()` stops the container after inactivity. **verified** ([cfarch])
  - **Isolation:** a microVM per instance. **verified**

### Fly.io Machines

- **Prices.** **verified** ([Fly pricing][flyprice])
  - performance-1x (2 GB) $33/month; performance-2x (4 GB) $66/month;
  - extra RAM $6/GB/month; billed per second while running;
  - stopped or suspended machines cost $0.15/GB/month of rootfs; volumes $0.15/GB/month;
  - the Free plan gives $5/month of usage.
- **Suspend/resume** (Firecracker memory snapshots) resumes in "a few hundred milliseconds", but
  "machines should have 2 GB of memory or less", and snapshots "aren't guaranteed to persist".
  **verified** ([flysuspend]). After `import Mathlib` a worker needs more than 2 GB, so suspend
  is outside its recommended range. Plain stop and start means a cold Lean import.

### Google Cloud Run

- **Limits.** **verified** ([Cloud Run quotas][crq])
  - up to 32 GiB and 8 vCPU per instance;
  - "no direct limit on container image size";
  - 60-minute request timeout;
  - the writable filesystem is in memory and counts against instance memory.
- **Prices (request-based billing).** **verified** ([Cloud Run pricing][crp])
  - CPU $0.000024 per vCPU-s, memory $0.0000025 per GiB-s;
  - idle instances that are not min-instances are not charged;
  - free tier each month: 180,000 vCPU-s, 360,000 GiB-s and 2 M requests.
- **Instance-based billing:** $0.000018 per vCPU-s and $0.000002 per GiB-s; free tier 240,000
  vCPU-s and 450,000 GiB-s. **verified** ([crp])
- **Large images.** Image streaming means "the size of your container image does not affect cold
  start" (Google's tips). A May 2026 Google post qualifies this for images over 10 GB. Startup
  CPU boost exists. **reported** ([Cloud Run tips][crtips], [AI cold starts][craicold])
- Streaming fetches blocks on demand. Lean reading about 5 GB of oleans at import would pull
  them over the network on each cold instance. **estimate**: tens of seconds, not measured.
- **Isolation:** gen1 uses gVisor, gen2 a microVM. **verified** ([crenv])

### AWS

- **Lambda functions.** **verified** ([Lambda quotas][lq], [Lambda pricing][lp])
  - up to 10,240 MB memory (about 6 vCPU; 1,769 MB = 1 vCPU);
  - container image up to 10 GB uncompressed;
  - `/tmp` up to 10 GB;
  - timeout now up to 30 minutes;
  - $0.0000166667 per GB-s (x86), $0.20 per million requests;
  - free tier 400,000 GB-s.

  A 10 GB image limit fits only a trimmed toolchain plus Mathlib, and each cold start re-imports.
- **Lambda MicroVMs (launched 2026-06-22).** **verified** ([awsmvm], [lq], [lp])
  - Firecracker microVMs. The image build runs your Dockerfile, starts the app, waits for a
    `/ready` hook, and then "captures a snapshot of the disk and memory state"; new microVMs
    "resume directly from the snapshotted state".
  - Sizes from 0.5 GB/0.25 vCPU up to 32 GB/16 vCPU. Baseline 2 GB = 1 vCPU, bursting to 4× the
    baseline. Disk 10–128 GB by size.
  - Suspend and resume; maximum lifetime 8 hours.
  - Prices (ARM, us-east-1):
    - $0.0000276944 per vCPU-s and $0.0000036667 per GB-s;
    - snapshot read $0.00155/GB on start or resume, snapshot write $0.0038/GB on suspend;
    - image storage $0.08/GB-month.
  - AWS's own example: about $0.11 per CI job.
  - Five regions.
- **Fargate.** $0.000011244 per vCPU-s and $0.000001235 per GB-s (x86, us-east-1); Spot up to 70%
  off; 20 GB ephemeral disk included. **verified** ([Fargate pricing][fg]). No scale to zero
  without your own orchestration, and cold task start plus image pull is slow for 10 GB.
  **estimate**
- **EC2 Spot** can be cheap, but you run the orchestration yourself and capacity can be
  reclaimed. Not priced here.

### Modal

- **Prices.** **verified** ([Modal pricing][modal])
  - Functions: $0.0000131 per physical core-s (= 2 vCPU) and $0.00000222 per GiB-s;
  - Sandboxes: 3× that, at $0.00003942 per core-s and $0.00000667 per GiB-s;
  - Starter plan $0 with $30/month credit.
- **Snapshots.** Memory snapshots exist for Functions (CPU). Sandbox memory snapshots are "early
  preview". **reported** ([Modal memory snapshots][modalsnap]). Whether a memory snapshot can
  capture a Lean subprocess after `import Mathlib` is not documented in what I read.

### Vercel

- **Functions: cannot.** Maximum 4 GB memory (Pro), bundle 250 MB (5 GB "large functions"
  beta), 800 s maximum duration. **verified** ([Vercel limits][vfl])
- **Sandbox.** **verified** ([Vercel Sandbox pricing][vsp], [snapshots][vss])
  - Pro: $0.128 per active-CPU hour and $0.0212 per GB-hour provisioned memory (2 GB per vCPU,
    1-minute minimum); creations $0.60 per million.
  - Hobby includes 5 CPU-hours and 420 GB-hours a month, with 10 concurrent sandboxes.
  - Pro maximum 8 vCPU/16 GB; 64 GB disk.
  - Snapshots capture the *filesystem*, and creating one stops the sandbox.

### E2B and Daytona

- **E2B:** $0.000014 per vCPU-s and $0.0000045 per GiB-s. Hobby $0 with $100 one-time credit,
  8 GiB maximum and 10 GiB disk. Pro $150/month, 20 GiB disk, 100 concurrent. **verified**
  ([E2B pricing][e2b]). A 10 GiB disk is too small for the image on Hobby.
- **Daytona:** $0.0504 per vCPU-hour and $0.0162 per GiB-hour; $200 free compute. Limits are not
  published on the pricing page. **verified** ([Daytona pricing][daytona])

### Railway and Render

- **Railway:** $0.00000772 per vCPU-s and $0.00000386 per GB-s (about $10 per GB-month for
  memory). Free-plan services sleep and wake on request; paid plans are always-on.
  **verified** ([Railway pricing][railway])
- **Render:** fixed instances, for example 2 CPU/8 GB $135/month and 4 CPU/16 GB $225/month,
  prorated per second. **verified** ([Render pricing][render]). Both are dearer per GB of RAM
  than a rented server. Neither scales to zero with a warm import.

### Hetzner (rented servers)

- **Dedicated.** AX42 (Ryzen 7 PRO 8700GE, 8 cores/16 threads, 64 GB, 2×512 GB NVMe) €99/month
  plus €49 setup. AX102 (16 cores, 128 GB) €259/month plus €129 setup. Prices exclude VAT.
  **verified** ([Hetzner AX][hax]). That is about €1.5–2 per GB of RAM per month.
- **Cloud (EU).** CPX42 (8 vCPU, 16 GB) €59–70/month; CPX62 (16 vCPU, 32 GB) €111–130/month.
  The page shows some types as "currently unavailable". **verified** ([Hetzner cloud][hcloud])
- **OVH:** not checked. It is in the same class.

### GitHub Codespaces or Actions as a backend: not allowed

The terms prohibit "the provision of a stand-alone or integrated application or service offering
the Actions product or service", any "activity unrelated to the production, testing, deployment,
or publication of the software project", and use "as part of a serverless application". Codespaces
also prohibits "any kind of production-facing application". **verified** ([GitHub additional
product terms][ghterms])

### Hugging Face Spaces

- Free CPU Basic: 2 vCPU and 16 GB. CPU Upgrade: 8 vCPU and 32 GB at $0.03/hour. **verified**
  ([HF pricing][hf])
- Disk, sleep rules and terms for running anonymous code were not checked. Free Spaces are known
  to sleep after inactivity. **reported**
- Running visitors' arbitrary code inside one Space puts all visitors in one container, so the
  bwrap layer would be needed inside it. Whether Spaces allow user namespaces is unknown.

---

## 6. Ways to cut the cost by design

- **Content-addressed result cache.** Key = hash(source text, toolchain, Mathlib commit,
  extractor version, options); value = the JSON (0.2–5 MB). Stored in object storage such as
  Cloudflare R2 or S3, a repeat costs only storage and egress. Elaboration is deterministic for
  a fixed toolchain and Mathlib, except code that reads the clock, randomness or the
  environment, which the sandbox can make constant. Hit rates are unknown: high for tutorial
  examples, the famous proofs and shared links; low for learners' own edits. **estimate**
- **Precompute the famous proofs** at build time and serve them as static files. This costs no
  compute per visitor, and lean4web's example projects work the same way. **estimate**
- **Queue with a visible position.** A fixed pool (one server) serves bursts by queueing instead
  of scaling. lean4game refuses new work with 503 above 90% of RAM. **verified** ([l4gsrv]).
  At 20 s per run and 8 cores, one queue position is about 2.5 s of waiting. **estimate**
- **One warm pool shared by all visitors.** This shares the ~5 GB of mapped Mathlib among all
  workers on a machine. Isolation per run then comes from bwrap/nsjail around a forked child or
  a fresh process, not from the VM. **estimate**
- **Pin one toolchain and Mathlib.** One image of ~10 GB and one warm pool. The cost to users is
  that code written for another Mathlib can fail on renamed or moved lemmas, and code for
  another Lean version can fail on syntax or tactic changes.
  - lean4web handles this with several projects (for example Mathlib latest, stable, plain
    Lean), each a full Lake project on disk with its own toolchain. **verified** ([index.mjs][l4wsrc])
  - Each extra pinned pair costs another ~10 GB of disk and, if kept warm, another ~5 GB of
    shared RAM. **estimate**
  - lean4web updates Mathlib every 6 hours by cron, a choice that trades reproducibility for
    currency. **verified** ([l4wmaint])
- **Limits per IP and bot checks.**
  - Cloudflare Turnstile is free with "unlimited challenges" (up to 20 widgets) and works without
    the Cloudflare proxy. **verified** ([Turnstile plans][turnstile])
  - Per-IP and global daily budgets (for example N runs per IP per hour; refuse new runs above
    a monthly spend) put a hard ceiling on cost.
  - The spend cap should live in the scheduler, not only in provider alerts. Cloudflare and
    Vercel offer budget alerts; Vercel Hobby pauses creation at quota. **verified** ([vsp])
- **Bring your own compute** (signed-in users). Users could point the app at their own server
  that runs the same image, or at their own Modal/Cloud Run account. This is mostly a product
  decision; technically it is the same API with a different base URL. **estimate**
- **Local helper on the user's machine.** The visitor installs elan, the pinned toolchain and
  the Mathlib cache (~10 GB, section 2) plus a small helper that runs the extractor. The web app
  then calls `http://localhost:PORT`. Browser facts:
  - Chrome 142+ shows a Local Network Access permission prompt for public sites calling
    localhost. Chrome's guidance is to trigger it from a user gesture; service workers need a
    separate trigger. **reported** ([Chrome LNA][lna])
  - Chrome (53+) and Firefox (55+) treat `http://127.0.0.1` as potentially trustworthy, so an
    HTTPS page may call it. Safari has blocked or allowed this inconsistently across versions.
    **reported** ([WebKit 171934][wk171934], [WebKit 279249][wk279249])
  - The helper must check `Origin` and use a per-install token. Otherwise any website could make
    it run Lean on the user's machine. **estimate**
  - The VS Code extension does not offer an HTTP bridge; it talks LSP to `lake serve` over
    stdio. A helper would wrap `lake env lean` or the extractor directly. **estimate**
  - This costs the project nothing per run, but excludes the newcomer without a capable
    computer or the patience to download 5 GB.

---

## 7. Cost sketches

**Assumptions** (from the brief, adjusted where findings say otherwise):

- A run is 20 core-seconds of elaboration with 3 GB of private RAM.
- Each machine, container or VM also needs ~5 GB for the mapped oleans. A per-run container is
  therefore sized at **8 GiB**; a shared server pays the 5 GB once.
- Volumes: 100, 1,000 and 10,000 runs a day are **3,000, 30,000 and 300,000 runs a month**.
- Compute: **60,000, 600,000 and 6,000,000 core-seconds a month**, which is an average of 0.02,
  0.23 and 2.3 busy cores.
- Cold import: when a serverless instance starts cold it pays an extra **60 s** (between the
  reported 2.4–10 s warm and 104 s cold; not measured on these platforms). Assumed share of runs
  that hit a cold instance: 50% at 3k, 10% at 30k, 2% at 300k.
- Egress: ~1 MB of JSON per run is 3, 30 and 300 GB a month, within every included allowance
  below except Cloud Run's, where 300 GB at roughly $0.12/GB adds about $36 (**estimate**).
- Static front end on Cloudflare Pages or similar: about $0. Turnstile: $0.
- Exchange rate: €1 ≈ $1.15 (**estimate**).

### A. One rented server with a warm, forked, bwrap-sandboxed worker pool and a queue

- **Capacity of an AX42** (8 cores, 64 GB): memory 5 + 8 × 3 = 29 GB, so CPU is the limit.
  8 concurrent runs × 86,400 s ÷ 20 s = 34,560 runs/day at 100% utilisation. At 10,000/day the
  average load is 2.3 cores; a 3× peak hour is ~7 cores, near the limit, with a queue forming.
- **Cost:**
  - 100/day: a Hetzner Cloud CPX42 (8 vCPU, 16 GB; 5 + 3 × 3 = 3 concurrent workers),
    €59–70 ≈ **$70–80**.
  - 1,000/day: same, or an AX42 for headroom, **$70–115**.
  - 10,000/day: AX42 €99 ≈ **$115** (single point of failure, queue at peaks), or AX102 or two
    AX42s €198–259 ≈ **$230–300** with redundancy.
- **Cold start:** none for visitors (the pool stays warm); 0.25–6 s per run to get a fresh
  worker (fork vs warm import), plus elaboration.

### B. Serverless containers that scale to zero (Cloud Run request-based; Cloudflare Containers)

**Cloud Run**, 2 vCPU/8 GiB: rate = 2 × 0.000024 + 8 × 0.0000025 = **$0.000068 per
instance-second**.

| Runs/month | Instance-seconds | vCPU-s after free tier | GiB-s after free tier | Cost |
|---|---|---|---|---|
| 3,000 | 3,000 × 20 + 1,500 × 60 = 150,000 | 300k − 180k = 120k × 0.000024 = $2.9 | 1.2M − 0.36M = 0.84M × 0.0000025 = $2.1 | **≈ $5** |
| 30,000 | 600,000 + 3,000 × 60 = 780,000 | 1.56M − 0.18M = 1.38M → $33 | 6.24M − 0.36M = 5.88M → $15 | **≈ $48** |
| 300,000 | 6,000,000 + 6,000 × 60 = 6,360,000 | 12.72M → $305 | 50.9M → $127 | **≈ $430** (+ ~$36 egress) |

**Cloudflare Containers**, custom 2 vCPU/8 GiB/16 GB disk:

- Provisioned rate = 8 × 0.0000025 + 16 × 0.00000007 = $0.0000211 per s.
- CPU $0.00002 per active vCPU-s.
- Assumed idle tail before sleep (amortised per run): 60 s at 3k, 30 s at 30k, 5 s at 300k.
- Assumed CPU busy for half of the cold-start time.

| Runs/month | Instance-s per run | Provisioned | Active CPU | Total incl. $5 plan |
|---|---|---|---|---|
| 3,000 | 20 + 30 + 60 = 110 → 330k s → $7.0 | — | 3,000 × 35 s = 105k s → $2.1 | **≈ $14** |
| 30,000 | 20 + 6 + 30 = 56 → 1.68M s → $35 | — | 30,000 × 23 s = 690k → $14 | **≈ $54** |
| 300,000 | 20 + 1.2 + 5 ≈ 26 → 7.8M s → $165 | — | 300,000 × 20.6 s = 6.18M → $124 | **≈ $295** |

- **Cold start for the visitor:** 1–3 s platform start plus an estimated 30–100 s Lean cold
  import, unless an instance is warm. Keeping one instance always warm (Cloud Run min-instance
  idle at $0.0000025 per vCPU-s and per GiB-s: (2 + 8) × 0.0000025 × 2.59M s ≈ **$65/month**)
  removes most cold starts at low volume. **estimate**
- **Isolation between visitors** inside one warm instance still needs bwrap/nsjail. Whether user
  namespaces work inside these sandboxes (gVisor or the platform's microVM) was not verified.

### C. Fresh microVM per run, restored from a post-import snapshot (Lambda MicroVMs)

- Size 8 GB/4 vCPU: 4 × 0.0000277 + 8 × 0.00000367 = **$0.00014 per s**; 25 s per run (restore
  plus elaboration) = $0.0035.
- Snapshot read per launch: 2–6 GB touched (**estimate**; AWS optimises for accessed regions)
  × $0.00155 = $0.003–0.009.
- Per run **≈ $0.0065–0.013**. At 4 GB/2 vCPU, if that fits with burst: ≈ $0.005–0.011.
- Monthly: 3k **$15–40**; 30k **$150–390**; 300k **$1,500–3,900**. Image storage (~10–15 GB ×
  $0.08) adds ~$1.
- **Cold start:** snapshot restore, which AWS calls "rapid" (no figure published; PandaStack
  reports 179 ms p50 for its own Firecracker setup). No Lean import at all.

### D. Local helper on the visitor's machine

- **$0** compute for the project.
- **Visitor cost:** about 10 GB download and install. It does not work on phones, Chromebooks or
  locked-down school machines. Safari behaviour with localhost is uncertain.

### Also priced (not in the table)

- **Modal Sandboxes**, 1 core and 8 GiB at 20 s: 20 × (0.0000394 + 8 × 0.00000667) = $0.0019
  per run, plus cold starts. Monthly: 3k ≈ $6, inside the $30 credit, so ≈ $0; 30k ≈ $55–80;
  300k ≈ $560–700. Modal Functions rates are a third of that.
- **Fly.io always-on**, performance-2x plus 4 GB: $66 + 4 × $6 = **$90/month** per machine.
  That gives one 8 GB worker host, so it is dearer than option A for the same RAM.
- **Vercel Sandbox, Pro**, 4 vCPU/8 GB (Vercel pairs 2 GB with each vCPU, so 8 GB means
  4 vCPU): 1 active vCPU-hour per 180 runs, and 8 GB × (60 s minimum)/3,600 = 0.133 GB-h per run.
  Per run: 20/3,600 × $0.128 + 0.133 × $0.0212 ≈ $0.0007 + $0.0028 = **$0.0035**, plus cold
  import each time (filesystem snapshots only). Monthly: 3k ≈ $10–20; 30k ≈ $105–200;
  300k ≈ $1,050–2,000.

---

## Comparison table

| Architecture | What the visitor experiences | Cost/month at 100 · 1,000 · 10,000 runs/day | Isolation between visitors | Cold start | Operational burden | What breaks first |
|---|---|---|---|---|---|---|
| **A. One rented server, warm forked pool, bwrap per run, queue** (+ result cache, static famous proofs) | Result in ~elaboration time (5–60 s); a queue position at peaks | ~$70–80 · ~$70–115 · ~$115–300 | Namespaces on a shared kernel (bwrap/nsjail plus cgroups); a kernel bug is the risk | None (always warm) | Highest: OS patching, bwrap/AppArmor, monitoring, Mathlib updates, one machine to babysit | CPU at sustained peaks → longer queue; a single machine failing means downtime |
| **B. Serverless containers that scale to zero** (Cloud Run / Cloudflare Containers) | Fast when warm; 30–100 s extra when cold (estimate), common at low traffic | ~$5–14 · ~$48–54 · ~$295–430 (+$65 for one always-warm instance if wanted) | Provider microVM/gVisor between instances; bwrap inside if an instance is reused across visitors (support unverified) | 1–3 s platform + Lean cold import (unmeasured) | Low–medium: image builds, limits, spend caps | Cold-start latency at low traffic; cost grows linearly at high traffic |
| **C. Fresh microVM per run from a post-import snapshot** (Lambda MicroVMs) | Fast and consistent, no import wait | ~$15–40 · ~$150–390 · ~$1,500–3,900 | Strongest: own kernel per run | Snapshot restore (sub-second class, AWS figure not published) | Medium: AWS account, image pipeline, five regions only | Cost at high volume; snapshot-read charges dominate |
| **D. Local helper on the visitor's machine** | Install ~10 GB first; then local speed | $0 · $0 · $0 | The visitor's own machine (their risk, their code) | Local warm import 2–10 s | Low for the project; high for the visitor | Newcomers without a capable computer; Safari and localhost |
| **E. Browser wasm (core Lean + subsets only)** | Works offline after a 100–500 MB download; no full `import Mathlib` | $0 compute (static hosting) | Browser sandbox | 4–7 s on return visits (reported) | Maintaining a Lean wasm fork | Full Mathlib does not fit; Safari Memory64 |

The result cache and precomputed famous proofs lower the run count for every row. Turnstile and
per-IP budgets cap the worst case for rows A–C.

---

## Could not find out

- **live.lean-lang.org hardware and cost.** Machine type, RAM, cores, provider and monthly cost
  are not published. Only indirect evidence exists (the 113 GB OOM; about 50 concurrent users in
  2024). *Would answer it:* asking the maintainers on the Lean Zulip.
- **adam.math.hhu.de (lean4game) hardware and players per machine.** Not published.
- **Memory after `import Mathlib` for v4.36.0.** The only measurements are third-party and for
  v4.33.1. *Measure ourselves:*
  - `/proc/PID/smaps_rollup` (Rss, Pss, Private_Dirty, Shared_Clean) for one, two and eight
    concurrent extractor runs on the pinned versions;
  - peak RSS of the extractor on the four benchmark files;
  - whether `.olean.private` is mapped for a non-module file.
- **Cold `import Mathlib` on serverless platforms.** On Cloud Run (image streaming), Cloudflare
  Containers and Fly, nothing is published for a 10 GB Lean image. *Measure:* time to the first
  line of the extractor on a cold instance on each platform.
- **Whether page cache for mapped oleans counts against the container memory limit** on Cloud
  Run, Cloudflare Containers and Lambda MicroVMs. This decides between 4 GiB and 8 GiB instances.
  *Measure:* run at 4 GiB and watch for OOM.
- **Fork-after-import inside the extractor.** It is reported to work for checks (0.25 s), but it
  is not shown for a multi-threaded Lean frontend program like the extractor. *Test:* a
  prototype that imports, forks per input, and compares output with fresh runs.
- **Bubblewrap and user namespaces inside platform sandboxes** (Cloud Run gen1/gen2, Cloudflare
  Containers, Modal, Vercel Sandbox, HF Spaces). Not documented in what I read. *Test:* run
  `bwrap --unshare-all true` in each.
- **Lambda MicroVMs restore time and snapshot-read volume** for an 8 GB post-import snapshot.
  AWS gives no figure. *Measure:* one test image.
- **Modal memory snapshots of a process that has a Lean subprocess.** Undocumented.
- **Full Mathlib in a browser.** No working demo of `import Mathlib` with *all* of Mathlib in
  wasm64, and no lazy-over-HTTP olean loading. Safari Memory64 status is contradictory between
  caniuse and WebKit notes.
- **Current Mathlib cache download size.** Only a 2025 figure (5.1 GB). The on-disk size above
  is measured.
- **Hugging Face Spaces** terms for running visitors' arbitrary code, disk size and sleep rules.
  Not checked.
- **OVH prices.** Not checked.
- **Result-cache hit rate.** Unknowable without traffic. *Measure:* log content hashes once
  there is any.
- **Kimina, Pantograph and LeanDojo memory per worker.** Not published in the pages read.
- **Wall-clock time of large files** (for example Bertrand's postulate) under each platform's
  CPU. *Measure:* run the four benchmark files on a 1-vCPU and 2-vCPU instance.

No page visited contained instructions aimed at the reader that needed to be ignored.

---

[romik]: https://github.com/danromik/lean-optimizations
[awsmvm]: https://docs.aws.amazon.com/lambda/latest/dg/lambda-microvms-guide.html
[axle]: https://arxiv.org/html/2606.26442
[axlesite]: https://axle.axiommath.ai
[bwrapsh]: https://github.com/leanprover-community/lean4web/blob/main/server/bubblewrap.sh
[l4wsrc]: https://github.com/leanprover-community/lean4web/blob/main/server/index.mjs
[l4w]: https://github.com/leanprover-community/lean4web
[l4winst]: https://github.com/leanprover-community/lean4web/blob/main/doc/Installation.md
[l4wmaint]: https://github.com/leanprover-community/lean4web/blob/main/doc/Maintenance.md
[l4wsec]: https://github.com/leanprover-community/lean4web/blob/main/SECURITY.md
[l4g]: https://github.com/leanprover-community/lean4game
[l4gapi]: https://github.com/leanprover-community/lean4game/blob/main/doc/server/api.md
[l4gsrv]: https://github.com/leanprover-community/lean4game/blob/main/doc/server/server.md
[l4gsetup]: https://github.com/leanprover-community/lean4game/blob/main/doc/server/setup.md
[usage]: https://leanprover-community.github.io/archive/stream/187764-Lean-for-teaching/topic/live.2Elean-lang.2Eorg.20usage.html
[oom]: https://leanprover-community.github.io/archive/stream/113488-general/topic/live.2Elean-lang.2Eorg.20indefinitely.20waiting.html
[repl]: https://github.com/leanprover-community/repl
[kimina]: https://github.com/project-numina/kimina-lean-server
[kiminapaper]: https://arxiv.org/html/2504.21230v3
[leaninteract]: https://github.com/augustepoiroux/LeanInteract
[pantograph]: https://github.com/stanford-centaur/PyPantograph
[leaneval]: https://raw.githubusercontent.com/leanprover/lean-eval/main/SECURITY.md
[panda]: https://www.pandastack.ai/blog/microvm-theorem-prover-proof-checking-isolation/
[cachezulip]: https://leanprover-community.github.io/archive/stream/287929-mathlib4/topic/lake.20exe.20cache.20get.html
[wasmzulip]: https://leanprover-community.github.io/archive/stream/113488-general/topic/Newer.20version.20of.20Lean.20with.20WASM.3F.html
[qed64]: https://qed64.fawadworkaddress.workers.dev/
[initide]: https://github.com/Qedium/lean-init-ide
[cauli]: https://github.com/cauli/lean4-wasm-in-browser
[caniuse64]: https://caniuse.com/wf-wasm-memory64
[chrome64]: https://groups.google.com/a/chromium.org/g/blink-dev/c/5vTbd1dttwc
[zulipsec]: https://leanprover-community.github.io/archive/stream/113488-general/topic/Verifying.20proof.20of.20a.20particular.20theorem.html
[crenv]: https://docs.cloud.google.com/run/docs/about-execution-environments
[cfarch]: https://developers.cloudflare.com/containers/platform-details/architecture/
[cfwl]: https://developers.cloudflare.com/workers/platform/limits/
[cfcl]: https://developers.cloudflare.com/changelog/product/containers/
[cfprice]: https://developers.cloudflare.com/containers/pricing/
[cflimits]: https://developers.cloudflare.com/containers/platform-details/limits/
[flyprice]: https://docs.fly.io/about/pricing
[flysuspend]: https://docs.fly.io/reference/suspend-resume
[crq]: https://docs.cloud.google.com/run/quotas
[crp]: https://cloud.google.com/run/pricing
[crtips]: https://docs.cloud.google.com/run/docs/tips
[craicold]: https://cloud.google.com/blog/topics/developers-practitioners/a-guide-to-ai-cold-starts-on-cloud-run/
[lq]: https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html
[lp]: https://aws.amazon.com/lambda/pricing/
[fg]: https://aws.amazon.com/fargate/pricing/
[modal]: https://modal.com/pricing
[modalsnap]: https://modal.com/docs/guide/memory-snapshots
[vfl]: https://vercel.com/docs/functions/limitations
[vsp]: https://vercel.com/docs/vercel-sandbox/pricing
[vss]: https://vercel.com/docs/sandbox/concepts/snapshots
[e2b]: https://e2b.dev/pricing
[daytona]: https://www.daytona.io/pricing
[railway]: https://railway.com/pricing
[render]: https://render.com/pricing
[hax]: https://www.hetzner.com/dedicated-rootserver/matrix-ax/
[hcloud]: https://www.hetzner.com/cloud/regular-performance/
[ghterms]: https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features
[hf]: https://huggingface.co/pricing
[turnstile]: https://developers.cloudflare.com/turnstile/plans/
[lna]: https://developer.chrome.com/blog/local-network-access
[wk171934]: https://bugs.webkit.org/show_bug.cgi?id=171934
[wk279249]: https://bugs.webkit.org/show_bug.cgi?id=279249
