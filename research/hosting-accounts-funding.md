# Hosting, accounts, user files, payments, funding and obligations

Research report, written 2026-12-04. All pages were accessed on 2026-12-04 unless a
different date is given. Labels: **verified** = read on the provider's, funder's or
regulator's own page; **reported** = from a secondary source (law firm, news,
aggregator) or a primary page that did not show the full detail; **estimate** = my
own reasoning, shown.

Scope: the web application and its data. Running Lean for visitors and AI access are
covered by other reports and appear here only where they touch these topics.

This is a survey for a designer. It is not legal, tax or financial advice.

---

## Findings on one page

1. **Static delivery of large JSON is free on Cloudflare and nearly free elsewhere
   only up to a point.** Cloudflare serves Workers static assets with unlimited free
   requests and bandwidth on every plan, and R2 has no egress fee (**verified**,
   [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
   [R2 pricing](https://developers.cloudflare.com/r2/pricing/)). Vercel Hobby caps
   transfer at 100 GB/month with no way to buy more; Pro includes 1 TB then about
   $0.15/GB (**verified**, [Vercel pricing](https://vercel.com/pricing)). Netlify
   charges about $0.13/GB through credits and pauses free sites at the limit
   (**verified**, [Netlify pricing](https://www.netlify.com/pricing/),
   [paused projects](https://docs.netlify.com/manage/accounts-and-billing/billing/resume-paused-projects/)).
   With megabyte JSON files, egress is the cost that scales with readers.
2. **Vercel Hobby is non-commercial only.** Vercel's terms restrict Hobby to
   "personal or non-commercial use" (**reported** via search of the
   [Terms](https://vercel.com/terms); the fair-use page I fetched did not render the
   section). Taking any money, possibly including donations, means Pro ($20/month).
3. **Cloudflare's free Worker has a 10 ms CPU limit per request** (paid: up to
   5 minutes) and a 25 MiB limit per static file (**verified**,
   [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). Any
   JSON file over 25 MiB must go to R2. Password hashing will not fit in 10 ms; OAuth,
   magic links and passkeys fit better (**estimate**).
4. **SvelteKit's Cloudflare adapter now targets Workers with static assets, not
   Pages**; Durable Objects cannot be exported from a SvelteKit worker yet
   (**verified**, [adapter-cloudflare](https://svelte.dev/docs/kit/adapter-cloudflare)).
5. **The auth library landscape consolidated.** Lucia was deprecated in March 2025
   ([lucia-auth.com](https://lucia-auth.com/), **verified**); Auth.js is maintained
   by the Better Auth team (Sept 2025, **reported**); Vercel acquired Better Auth on
   2026-07-07 and says it stays MIT (**verified**,
   [Vercel blog](https://vercel.com/blog/vercel-acquires-better-auth)).
6. **School Google accounts block unknown apps for under-18 users by default**; an
   admin must allow the app, though admins can let "basic sign-in only" apps through
   (**verified**, [Google Admin help](https://support.google.com/a/answer/13288950)).
   "Sign in with Google" is therefore not a reliable path for school students.
   GitHub requires users to be 13 or older (**reported**).
7. **ORCID's free Public API is for non-commercial use only** and may not be used "in
   connection with any revenue-generating product or service" (**verified**,
   [ORCID](https://info.orcid.org/documentation/integration-guide/registering-a-public-api-client/)).
   Adding paid features could conflict with ORCID sign-in.
8. **Lemon Squeezy has stopped new sign-ups and shuts down on 2027-03-31**; its page
   points to Stripe Managed Payments (**verified**,
   [Lemon Squeezy pricing](https://www.lemonsqueezy.com/pricing)). Stripe's own
   merchant-of-record service costs 3.5% on top of normal card fees and is limited
   to sellers in the US, Canada, most of the EU/EEA, UK, Switzerland, Australia,
   Hong Kong, Japan and Singapore (**verified**,
   [Stripe eligibility](https://docs.stripe.com/payments/managed-payments/eligibility)).
9. **COPPA does not apply to genuine non-profit entities**, and applies to
   general-audience sites only with actual knowledge of under-13 users (**verified**,
   [FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)).
   The UK Children's Code does cover free and not-for-profit educational sites
   (**verified**, [ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/)).
   Public sharing of user content makes the site a "user-to-user service" under the
   UK Online Safety Act if it has UK links (**verified**,
   [OSA s.3](https://www.legislation.gov.uk/ukpga/2023/50/section/3)).
10. **Open funding right now:** NLnet (next deadline 2027-01-03), Astera residency
    (2027-01-07), Mozilla Fellowship letter of intent (2026-12-17), NSF PESOSE
    (2027-03-02, organisations), AI for Math Fund seed grants (rolling, up to
    $100k, status not confirmed), Emergent Ventures (rolling), GitHub Secure Open
    Source Fund (rolling, security work only), Sloan Technology programme (letters
    welcome). The main AI for Math Fund 2026 round is closed.
11. **Local-first storage is now solid in browsers, with one trap.** OPFS is Baseline
    since March 2023, but the File System Access directory picker is Chromium-only,
    and Safari deletes script-written storage of a site not interacted with for seven
    days of use when tracking prevention is on (**verified**,
    [MDN OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system),
    [MDN quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).
12. **Sync engines churned in 2026.** InstantDB stopped new cloud registrations;
    Electric joined Databricks; Replicache is in maintenance mode, Zero is 1.x;
    Triplit's team joined Supabase (2025). Automerge, Yjs, PowerSync and Jazz are
    active (sources in section 3).

---

## 1. Hosting the web application and its data

Workload assumed throughout: a SvelteKit static site plus a small dynamic API for
signed-in users; precomputed JSON files of 0.2–5 MB each, served to anonymous readers.

### Cloudflare (Workers static assets, Workers, D1, R2, KV, Durable Objects, Queues, Turnstile)

Free and paid limits, all **verified** at
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/):

| Item | Free | Paid ($5/month minimum) |
|---|---|---|
| Static asset requests | free, unlimited | free, unlimited |
| Worker requests | 100,000/day | 10M/month, then $0.30/M |
| CPU per request | 10 ms | up to 5 min (default 30 s); 30M CPU-ms/month included, then $0.02/M ms |
| Static file size / count | 25 MiB / 20,000 | 25 MiB / 100,000 |
| Request body | 100 MB (depends on zone plan) | same |
| D1 | 5M rows read/day, 100k written/day, 5 GB total, 500 MB per DB | 25B reads, 50M writes/month incl.; $0.75/GB-month over 5 GB; 10 GB per DB ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)) |
| KV | 100k reads/day, 1k writes/day, 1 GB | 10M reads, 1M writes/month, then $0.50/M reads, $5/M writes |
| R2 (Standard) | 10 GB-month, 1M Class A, 10M Class B per month | $0.015/GB-month, $4.50/M Class A, $0.36/M Class B, **egress free** |
| Durable Objects | 100k req/day, SQLite only, 5 GB | 1M req/month incl., $0.20/GB-month storage |
| Queues | 10,000 ops/day | 1M ops/month, then $0.40/M |
| Turnstile (bot check) | free, unlimited verifications, 20 widgets ([plans](https://developers.cloudflare.com/turnstile/plans/)) | — |

- **What first costs money:** the $5/month Workers Paid plan, needed in practice for
  CPU headroom beyond 10 ms, for D1 databases above 500 MB, or above 100k dynamic
  requests per day (**estimate**).
- **Egress:** none for static assets or R2 (**verified**).
- **Limits that bite:** 10 ms CPU on free; 25 MiB per static file (larger JSON goes
  to R2); 128 MB memory per isolate; Workers forbid connection pools shared across
  requests, so Postgres drivers must be HTTP-based (**verified**,
  [Better Auth Cloudflare guide](https://better-auth.com/docs/guides/cloudflare)).
  KV is eventually consistent and unsuitable for session state (same source).
- **Pages:** still exists (500 builds/month, 20,000 files on free), but Cloudflare's
  docs point new projects to Workers static assets (**reported**,
  [Pages limits](https://developers.cloudflare.com/pages/platform/limits)).
- **SvelteKit:** `adapter-cloudflare` builds for Workers static assets; bindings
  (D1, KV, R2) via `env` from `cloudflare:workers`; Durable Objects and Workflows not
  supported inside the SvelteKit worker; `adapter-static` still works for a pure
  static deploy (**verified**, [adapter-cloudflare](https://svelte.dev/docs/kit/adapter-cloudflare)).
- **Lock-in:** medium. R2 is S3-compatible; D1 is SQLite (exportable); Workers code
  using `cloudflare:workers` bindings and Durable Objects is Cloudflare-specific
  (**estimate**).

### Vercel (with Neon, Supabase, Upstash, Vercel Blob)

- **Hobby (free):** 100 GB Fast Data Transfer, 1M CDN requests, 1M function
  invocations, 4 active-CPU hours, 10 GB origin transfer per month. Hobby cannot buy
  more; over the cap a feature stops for up to 30 days (**verified**,
  [Hobby plan](https://vercel.com/docs/plans/hobby), [pricing](https://vercel.com/pricing)).
- **Pro:** $20/month per developer seat with $20 of usage credit; 1 TB transfer and
  10M CDN requests included; then from $0.15/GB, $0.60 per 1M invocations, from
  $0.128 per active-CPU hour (**verified**, [pricing](https://vercel.com/pricing),
  [fair use](https://vercel.com/docs/limits/fair-use-guidelines)).
- **Non-commercial terms:** Hobby is for "personal or non-commercial use"; commercial
  use requires Pro (**reported**, via search of [Terms](https://vercel.com/terms) and
  community threads; the fair-use page's "commercial usage" section did not render
  when fetched). Earlier versions of the guidelines counted "any method of requesting
  or processing payment from visitors" as commercial (**reported**, from memory of
  earlier text; not re-verified). So a donate button or paid tier on Hobby is a risk.
- **Vercel Blob:** Hobby includes 1 GB storage, 10 GB blob transfer, 10k simple and
  2k advanced operations; Pro example rates $0.023/GB-month storage, $0.05/GB
  transfer (iad1), $5/M advanced ops (**verified**,
  [Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing)).
- **Vercel KV and Postgres** were retired into Marketplace partners (Upstash, Neon)
  in late 2024 (**reported**, [Vercel docs](https://vercel.com/docs/marketplace-storage)).
- **Neon:** free 100 CU-hours/project, 0.5–1 GB storage per project (1 GB per
  project, 20 GB account), 5 GB egress; Launch $0.106/CU-hour, $0.35/GB-month,
  500 GB egress then $0.09/GB (**verified**, [Neon pricing](https://neon.com/pricing)).
  Neon is owned by Databricks (**reported**, via the Electric announcement below).
- **Upstash Redis:** free 500k commands, 250 MB, 10 GB bandwidth; then $0.20 per
  100k commands (**verified**, [Upstash](https://upstash.com/pricing/redis)).
- **SvelteKit:** `adapter-vercel` supports Node 22/24/26 and Bun runtimes, ISR per
  route; default max duration 10 s Hobby, 15 s Pro (**verified**,
  [adapter-vercel](https://svelte.dev/docs/kit/adapter-vercel)).
- **Limits that bite:** the Hobby transfer cap (100 GB is about 30,000 loads of a
  3 MB proof, **estimate**); no overage purchase on Hobby; functions in one region
  unless Enterprise.
- **Lock-in:** low for the app (SvelteKit moves easily); depends on chosen database.

### Netlify

- **Plans:** Free 300 credits; Personal $9 for 1,000; Pro $20 for 3,000. Bandwidth
  20 credits/GB (~$0.13), 2 credits per 10k web requests, 10 credits per GB-hour of
  compute, 15 credits per production deploy (**verified**,
  [Netlify pricing](https://www.netlify.com/pricing/)).
- **At the limit:** free teams are paused and visitors see "Site not available"
  (**verified**, [docs](https://docs.netlify.com/manage/accounts-and-billing/billing/resume-paused-projects/)).
  Forum users in mid-2026 report sites staying paused after credits reset
  (**reported**, [forum](https://answers.netlify.com/t/sites-still-paused-after-credits-reset/170115)).
- **Arithmetic:** 300 credits ≈ 15 GB of bandwidth if nothing else is used
  (**estimate**). Production deploys also consume credits.
- **SvelteKit:** official `adapter-netlify`, Node functions or Deno edge functions
  (**verified**, [Netlify SvelteKit guide](https://docs.netlify.com/build/frameworks/framework-setup-guides/sveltekit/)).
- **Storage:** no first-party relational database in scope here; pair with Neon or
  Supabase.

### Supabase alone (auth + Postgres + storage; no frontend hosting)

- **Free:** 50,000 auth MAU, 500 MB database, 1 GB file storage, 5 GB egress,
  projects paused after one week of inactivity (**verified**,
  [Supabase pricing](https://supabase.com/pricing)).
- **Pro:** from $25/month with $10 compute credit; 100,000 MAU then $0.00325/MAU;
  8 GB database then $0.125/GB; 100 GB storage then $0.0213/GB; 250 GB egress then
  $0.09/GB (cached egress $0.03/GB) (**verified**, same page).
- **SvelteKit:** official guide with `@supabase/ssr`; warns that `getSession()` is not
  revalidated and that CDN-cached responses can leak sessions (**verified**,
  [Supabase SvelteKit guide](https://supabase.com/docs/guides/auth/server-side/sveltekit)).
- **Lock-in:** low to medium. Postgres is portable; Supabase Auth and storage policies
  (row-level security) are portable to self-hosted Supabase (**estimate**).

### Fly.io

- **Free allowance:** $1 credit without a card; with a card, $5 of usage per month
  (**verified**, [Fly pricing](https://docs.fly.io/about/pricing)).
- **Prices:** shared-cpu-1x 256 MB $2.19, 512 MB $3.69, 1 GB $6.70 per month; volumes
  $0.15/GB-month; egress $0.02/GB (North America, Europe), $0.04 (Asia Pacific,
  South America), $0.12 (Africa, India) (**verified**, same page).
- **Fit:** good for a long-running Node or PocketBase server; you operate machines and
  volumes. SvelteKit via `adapter-node` (**estimate**).

### Railway

- Free: $5 usage credit per month, services sleep after 5–10 minutes idle. Hobby
  $5/month including $5 usage. RAM ~$10/GB-month, CPU ~$20/vCPU-month, volumes
  $0.15/GB-month, egress $0.05/GB; object storage $0.015/GB-month with free egress
  (**verified**, [Railway pricing](https://railway.com/pricing)).

### Render

- Hobby workspace $0 plus compute; free web service 512 MB (spins down; details on a
  linked page not read). Cheapest paid web service $7/month; Postgres free tier and
  $6/month; bandwidth 5 GB included on Hobby, then $0.15/GB; disks $0.25/GB-month
  (**verified**, [Render pricing](https://render.com/pricing)).

### Convex

- Free/Starter: 1M function calls, 0.5 GB database, 1 GB files, 1 GB egress; then
  $2.20/M calls, $0.22/GB database, $0.033/GB files, $0.132/GB egress.
  Professional $25 per developer/month (**verified**,
  [Convex pricing](https://www.convex.dev/pricing)).
- **SvelteKit:** official quickstart with `convex-svelte` (version 0.0.x)
  (**reported**, [Convex Svelte quickstart](https://docs.convex.dev/quickstart/svelte)).
- **Lock-in:** high: data model and functions are Convex-specific (**estimate**).
  The 1 GB egress on free makes it unsuitable for serving the JSON itself.

### A single VPS with PocketBase or SQLite

- **Hetzner Cloud (EU):** CX23 2 vCPU/4 GB/40 GB €5.99; CX33 4 vCPU/8 GB/80 GB
  €8.99; 20 TB traffic included, about €1 per extra TB (**verified**,
  [Hetzner cost-optimized](https://www.hetzner.com/cloud/cost-optimized/)); US and
  Singapore allowances not shown on that page.
- **PocketBase:** single Go binary with SQLite, email/password and OAuth2 (Google,
  GitHub and others), files local or on S3; version v0.43.0, still pre-1.0
  (**verified**, [pocketbase.io](https://pocketbase.io/)). Pre-1.0 means breaking
  changes between versions are possible (**estimate**).
- **Fit:** cheapest per byte of egress by far; you own patching, backups, TLS,
  monitoring and uptime. Putting Cloudflare's free CDN or static hosting in front for
  the JSON removes most traffic from the server (**estimate**).

### Comparison for this workload

| Provider | Free tier useful for JSON reading? | What first costs money | Egress beyond free | SvelteKit |
|---|---|---|---|---|
| Cloudflare | yes, unlimited static | $5 Workers Paid | $0 | official adapter |
| Vercel | to 100 GB/month, non-commercial | Pro $20 | ~$0.15/GB after 1 TB | official adapter |
| Netlify | ~15 GB/month | $9 Personal | ~$0.13/GB | official adapter |
| Supabase | 5 GB | Pro $25 | $0.09/GB ($0.03 cached) | guide, no hosting |
| Fly.io | within $5 credit | machines | $0.02–0.12/GB | adapter-node |
| Railway | within $5 credit | Hobby $5 | $0.05/GB | adapter-node |
| Render | 5 GB | $7 instance | $0.15/GB | adapter-node |
| Convex | 1 GB | usage | $0.132/GB | client library |
| Hetzner VPS | n/a | €5.99 | ~€0.001/GB | adapter-node |

---

## 2. Accounts

### Libraries and services

| Option | Price and limits | Notes |
|---|---|---|
| **Better Auth** | Free, MIT library, self-hosted in your app | SvelteKit integration (`svelteKitHandler`) (**verified**, [docs](https://www.better-auth.com/docs/integrations/svelte-kit)); passkey plugin (**verified**, [passkey](https://www.better-auth.com/docs/plugins/passkey)); generic OAuth/OIDC plugin, usable for ORCID (**verified**, [generic OAuth](https://www.better-auth.com/docs/plugins/generic-oauth)); runs on Workers with `nodejs_compat`, needs `cf-connecting-ip` for rate limiting (**verified**, [Cloudflare guide](https://better-auth.com/docs/guides/cloudflare)). Acquired by Vercel 2026-07-07, stays MIT (**verified**, [Vercel](https://vercel.com/blog/vercel-acquires-better-auth)). Magic-link plugin exists (**reported**, not opened). |
| **Auth.js** | Free, open source | Now maintained by the Better Auth team since 2025-09-22; security fixes continue, new projects steered to Better Auth (**reported**, [announcement](https://better-auth.com/blog/authjs-joins-better-auth)). |
| **Lucia** | — | Deprecated March 2025; the site offers a single-file session implementation to copy and an "Auth Book" (**verified**, [lucia-auth.com](https://lucia-auth.com/)). |
| **Supabase Auth** | Free to 50k MAU; Pro 100k then $0.00325/MAU | Bundled with Supabase DB (**verified**, [pricing](https://supabase.com/pricing)). |
| **Clerk** | Free to 50,000 monthly *retained* users per app; free tier has no passkeys, no MFA, 3 social connections, fixed 7-day sessions, Clerk branding. Pro $25/month ($20 annual), then $0.02/MRU | (**verified**, [Clerk pricing](https://clerk.com/pricing)). |
| **WorkOS AuthKit** | Free to 1M MAU, then $2,500 per extra 1M | (**verified**, [WorkOS pricing](https://workos.com/pricing)). |
| **Stytch** | Free to 10,000 MAU; price above not published | (**verified**, [Stytch pricing](https://stytch.com/pricing)). |
| **Firebase Auth** | 50k MAU free on Spark and Blaze; above that Identity Platform pricing; SMS billed per message, Blaze only | (**verified**, [Firebase pricing](https://firebase.google.com/pricing)). |
| **Cloudflare Access** | Zero-trust gate for staff tools | Not a consumer sign-in system (**estimate**). |
| **PocketBase** | Free, self-hosted | Email/password and OAuth2 built in (**verified**, [pocketbase.io](https://pocketbase.io/)). |

### Sign-in methods for this audience

- **GitHub:** natural for Lean users. GitHub's terms require users to be at least 13
  (**reported**). Many school students have no account (**estimate**).
- **Google:** most students have one, but school-managed Google Workspace for
  Education accounts block unconfigured third-party apps for users designated under
  18; the student sees a "request access" message, and the school admin must allow
  the app. Admins can opt to let "basic sign-in only" apps through without review.
  Google adds that the school is responsible for parental consent where law requires
  (**verified**, [Google Admin help](https://support.google.com/a/answer/13288950)).
  Personal Google accounts for under-13s are run through Family Link (**reported**).
- **Email magic link / one-time code:** works for everyone with an email address;
  needs a transactional email provider and protection from abuse (Turnstile is free)
  (**estimate**). Email provider prices were not researched (see "Could not find out").
- **Passkeys:** supported by Better Auth; not on Clerk's free tier (**verified**,
  links above). Device-bound recovery is the usual difficulty; pairing passkeys with
  email recovery is common (**estimate**).
- **ORCID:** free Public API allows sign-in, but only for non-commercial use, and not
  "in connection with any revenue-generating product or service"; credentials are tied
  to one person's ORCID record (**verified**,
  [ORCID](https://info.orcid.org/documentation/integration-guide/registering-a-public-api-client/)).
  If paid features appear, ORCID membership (Member API, paid) may be needed
  (**estimate**; membership fees not checked).

### Self-hosted versus managed: the smallest safe thing

- **Smallest self-hosted:** a maintained library (Better Auth) storing users and
  sessions in your own database (D1, SQLite, Postgres), OAuth-only or OAuth plus
  magic links, so no passwords are stored. You then own session security, rate
  limiting, account deletion and the email sender (**estimate**).
- **Smallest managed:** Supabase Auth if Supabase is also the database; WorkOS AuthKit
  or Clerk if you want the hosted UI. All three have free tiers far above the user
  counts in section 7 (**verified** prices above). Managed auth adds a processor to
  your privacy notice and a vendor that holds user identities (**estimate**).
- **Avoid rolling your own** password storage; the deprecation of Lucia moved people
  to copying audited code or using Better Auth (**estimate**).

---

## 3. Keeping a user's files

A user's unit: a small Lean project (several `.lean` files, `lean-toolchain`,
`lakefile`, Mathlib version, possibly computed JSON). Typically tens of kB of source;
the JSON is the large part (**estimate**).

### Model A: database rows plus object storage

- Metadata (project, owner, toolchain, sharing state) in D1/Postgres/SQLite; files in
  R2/S3/Supabase Storage/Vercel Blob. Costs in section 7.
- **Privacy:** you hold the data; you need deletion, export, backups, a privacy
  notice and processor terms (**estimate**).
- **Offline:** none without a client cache.
- **Sharing:** easy: a share row with an unguessable id; forking is a copy.
- **Saving JSON:** the computed JSON can be regenerated from source plus toolchain,
  so storing only source (kilobytes) and caching JSON by content hash would cut
  storage by orders of magnitude (**estimate**). The 50 MB/user figure in section 7
  is the brief's, kept as given.

### Model B: the user's own GitHub repository or gists

- **OAuth App vs GitHub App:** an OAuth App gets access to everything the user can
  reach, limited only by scopes; writing to repositories needs the broad `repo` or
  `public_repo` scope. A GitHub App is installed on chosen repositories with
  fine-grained permissions (for example Contents: write) and is notified when access
  changes (**verified**,
  [GitHub docs](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps)).
  Gists: OAuth scope `gist`; GitHub Apps have a "Gists" user permission for user
  tokens; installation tokens reportedly cannot use gist endpoints (**reported**).
- **Rate limits:** 5,000 requests/hour per user for OAuth and GitHub App user tokens;
  installation tokens 5,000 rising to 12,500; secondary limits of 80
  content-creating requests per minute and 500 per hour, 900 points/minute with
  writes costing 5 points (**verified**,
  [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)).
  Since limits are per user, they scale with users; a save that writes several files
  should use one commit via the Git Data API (tree + commit + ref update, about 4–5
  writes) rather than one Contents call per file (**estimate**).
- **Cost to owner:** near zero; a small server or Worker is still needed to exchange
  OAuth codes and keep the client secret (**estimate**).
- **Privacy:** files live in the user's account; private repos are free on GitHub;
  the user controls deletion (**estimate**).
- **Sharing:** public repo or gist URLs; forking uses GitHub's own fork. Moderation of
  content stored on GitHub falls partly on GitHub, but a public gallery on your site
  is still your content surface (**estimate**).
- **Gaps:** excludes students without GitHub; ties a core feature to one company's
  API; Lean projects fit Git naturally (Lake already uses Git) (**estimate**).

### Model C: local-first in the browser, optional sync after sign-in

- **IndexedDB / OPFS:** OPFS is Baseline (widely available since March 2023), secure
  context only; data shares the origin's quota and is deleted when site data is
  cleared (**verified**,
  [MDN OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)).
- **Quotas and eviction:** Chromium up to 60% of disk per origin; Firefox best-effort
  10% of disk or 10 GiB; Safari about 60% per origin. Safari, with cross-site tracking
  prevention on, deletes script-written data for an origin with no user interaction
  in the last seven days of browser use. `navigator.storage.persist()` asks for
  persistent storage (Firefox prompts; Chrome and Safari decide from engagement)
  (**verified**,
  [MDN quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).
  An installed web app on iOS/macOS is commonly said to be exempt from the seven-day
  rule (**reported**, not verified).
- **File System Access API (`showDirectoryPicker`):** experimental, not Baseline,
  works in Chromium browsers only (Chrome, Edge); fallback is
  `<input type="file" webkitdirectory>` (**verified** that it is not Baseline,
  [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker);
  per-browser table **reported**).
- **Cost:** zero server storage; **privacy:** strongest; **offline:** full;
  **sharing:** needs an upload or a URL-encoded/permalink scheme (**estimate**).
- **Risk:** silent data loss on Safari or when users clear site data, so export and
  sync matter (**estimate**).

### Sync engines, status in December 2026

| Engine | Status | Source |
|---|---|---|
| Automerge (CRDT) | Active; v3.5.0 (Sept 2026), automerge-repo 3.0 alpha (Nov 2026) | **verified**, [Automerge blog](https://automerge.org/blog/) |
| Yjs (CRDT) | Active; stable v13.6.33, v14 release candidates (Nov) | **verified**, [GitHub releases](https://github.com/yjs/yjs/releases) |
| Replicache | Maintenance mode, open-sourced, free | **reported**, [replicache.dev](https://replicache.dev/) |
| Zero (Rocicorp) | Stable since 1.0 (2026), now 1.12; self-host or Cloud Zero from $30/month | **verified** pricing, [zero.rocicorp.dev](https://zero.rocicorp.dev/); 1.0 **reported** |
| ElectricSQL | Joined Databricks (Neon team) on 2026-08-11; says open source stays open | **verified**, [Electric blog](https://electric.ax/blog) |
| PowerSync | Active; free tier (2 GB synced, deactivated after 1 week idle), Pro from $49; self-host Open Edition; Postgres/MongoDB/MySQL/SQL Server | **verified**, [PowerSync pricing](https://www.powersync.com/pricing) |
| Triplit | Team joined Supabase (Oct 2025), code mostly open; site returned 503 | **reported**, [Supabase blog](https://supabase.com/blog/triplit-joins-supabase) |
| Jazz | Jazz 2 in beta; MIT base, self-operated; "Scale" $200/month | **verified**, [jazz.tools](https://jazz.tools/) |
| InstantDB | Open source; no new Instant Cloud registrations, refunds for subscriptions after 2026-07-31, self-host guide | **verified**, [Instant pricing](https://www.instantdb.com/pricing) |

For a unit that is a handful of text files edited by one person, a sync engine may be
more than needed: content-addressed upload of the project plus a "last writer wins"
or "keep both" rule is a common simpler alternative (**estimate**).

### Model D: export and import as plain files or a zip

- Always available, no account, no cost; matches how Lean projects already live on
  disk (a folder with `lakefile` and `lean-toolchain`) (**estimate**). Works as the
  escape hatch for every other model.

### Public sharing, forking and abuse

- Public links turn the site into a host of user content. Abuse to expect: spam
  pages, links to malware, harassment or illegal content in comments or file text,
  very large uploads used as free storage (**estimate**).
- UK: any service where user content "may be encountered by another user" is a
  user-to-user service under the Online Safety Act if it has UK links (significant
  UK users, UK a target market, or material risk of significant harm)
  (**verified**, [s.3](https://www.legislation.gov.uk/ukpga/2023/50/section/3),
  [s.4](https://www.legislation.gov.uk/ukpga/2023/50/section/4)). See section 6.
- Designs that reduce burden: unlisted links only (no browse/search of user content),
  no comments or messaging, size limits, link expiry, a report button, ability to
  take down by id, rendering shared content as Lean only (no arbitrary HTML)
  (**estimate**).

---

## 4. Taking money

### Processors and merchants of record

| Option | Fees | Tax | Who can use it |
|---|---|---|---|
| **Stripe (you are the merchant)** | 2.9% + 30¢ US cards; +1.5% international; +1% FX | You register and file; Stripe Tax 0.5% per transaction (no-code) or $0.50 per API transaction | Individuals/sole proprietors in Stripe-supported countries (**verified** fees, [Stripe pricing](https://stripe.com/pricing)) |
| **Stripe Managed Payments (MoR)** | +3.5% on top of the above | Stripe handles sales tax/VAT/GST in 80+ countries | Sellers based in US, CA, EU/EEA countries listed, GB, CH, LI, NO, AU, HK, JP, SG; digital products only; subject to eligibility review (**verified**, [eligibility](https://docs.stripe.com/payments/managed-payments/eligibility)). Sole-proprietor eligibility not stated. |
| **Paddle (MoR)** | 5% + 50¢ | Paddle collects and files | Sole traders skip business verification but pass domain review and identity check (**verified** fee, [Paddle pricing](https://www.paddle.com/pricing); individuals **verified**, [Paddle help](https://www.paddle.com/help/start/account-verification/what-is-business-verification)) |
| **Lemon Squeezy (MoR)** | 5% + 50¢ | handled | **Closed to new sign-ups; shuts down 2027-03-31** (**verified**, [Lemon Squeezy](https://www.lemonsqueezy.com/pricing)) |
| **Polar (MoR)** | Starter free plan 5% + 50¢; Pro $20/month 3.8% + 40¢; +1.5% non-US cards; $15 per dispute; Stripe payout fees passed through | handled | Eligibility and countries on pages not read (**verified** fees, [Polar fees](https://polar.sh/docs/merchant-of-record/fees)) |

- **What depends on the owner's country:** whether Stripe or Managed Payments is
  available; whether a sole trader must register for VAT/GST themselves when selling
  digital services to consumers abroad (EU VAT on digital services applies from the
  first sale to EU consumers for non-EU sellers; for EU sellers a €10,000 cross-border
  threshold applies) (**reported**, not verified at EU source); income tax on
  revenue; which donation platforms pay out there (**estimate**).
- **Merchant of record vs not:** an MoR is the legal seller and handles VAT, US sales
  tax, chargebacks and refunds, at roughly 2 percentage points more than Stripe
  direct; for a person without a company it removes most tax filing outside their
  own country (**estimate**).

### Pricing models seen in comparable tools

- **Subscription for hosted convenience, core open:** Excalidraw (MIT editor; paid
  Excalidraw+ with cloud storage, sharing; the team says it found no volunteer model
  and built a company) (**reported**,
  [Introducing Excalidraw+](https://plus.excalidraw.com/blog/introducing-excalidraw-plus),
  [pricing](https://plus.excalidraw.com/pricing)). Typst (open compiler; proprietary
  web app; Free 200 MB storage, Pro $7.99/month 2 GB, no student discount, campus
  licences) (**verified**, [Typst pricing](https://typst.app/pricing/)).
- **Donations only, costs published:** Lichess (free, funded by donations; 2021
  accounts: donations €552,701, salaries €207,933, servers €68,364) (**reported**,
  [Lichess blog](https://lichess.org/@/lichess/blog/charity-non-profit-no-profit/YzRtfRAA);
  `lichess.org/costs` returned 403).
- **Prepaid credits:** common for compute and AI (Netlify itself sells credits)
  (**estimate**); fits Lean compute and AI better than storage.
- **Pay what you want / sponsors:** GitHub Sponsors, Open Collective (below).

### Donations

- **GitHub Sponsors:** 0% fee from personal sponsors; up to 6% for organisation
  sponsors; recipient must live in a supported region (~100 listed) (**verified**,
  [GitHub docs](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors)).
- **Open Source Collective (fiscal host on Open Collective):** 10% of funds raised;
  handles accounting, taxes, invoices, grant management; verification criteria apply
  (**verified**, [OSC apply](https://opencollective.com/opensource/apply/intro),
  [oscollective.org](https://oscollective.org/)). A fiscal host lets a project without
  a legal entity receive grants that require one (**estimate**).
- **NumFOCUS:** fiscal sponsorship for scientific open-source projects; criteria
  include public governance and roadmap; 15% overhead on grants (**reported**,
  [NumFOCUS](https://numfocus.org/projects-overview)).
- **Ko-fi:** 0% platform fee on one-off tips, 5% on memberships, monthly tips and shop
  on free tier; Gold price conflicting across sources (**reported**,
  [Ko-fi help](https://help.ko-fi.com/hc/en-us/articles/360002506494-Does-Ko-fi-take-a-fee)).
- **Liberapay:** takes no cut; processor fees averaged ~3% (Stripe) and ~5.1%
  (PayPal) (**verified**, [Liberapay FAQ](https://liberapay.com/about/faq)).

### How "not for profit, MIT, some paid features" is usually structured

Patterns seen (**estimate**, from the examples above): (1) individual or small company
sells a hosted convenience (storage, sync, private sharing) while the code stays open
(Excalidraw); (2) a non-profit association runs on donations and publishes costs
(Lichess); (3) a fiscal host (OSC, NumFOCUS) holds grant and donation money for the
open project, while any paid service is run separately. Keeping donations and sales
in separate channels avoids mixing tax treatment. Note that becoming commercial
changes obligations: Vercel Hobby terms, ORCID Public API terms, and possibly
COPPA (non-profit exemption) and US state laws keyed to "business" (section 6).

---

## 5. Grants and funding

Status as of 2026-12-04. "Open" means a confirmed future deadline or rolling intake on
the funder's own page.

| Funder | What it funds | Typical size | Eligibility | Status | Link |
|---|---|---|---|---|---|
| **Lean FRO** | Lean itself; funded by Alex Gerko, Sloan, Merkin Foundation, Simons Foundation International, Convergent Research; 2026 donations from Harmonic and Amazon | — | — | No external grant programme found (**verified** funders) | [lean-lang.org/fro/about](https://lean-lang.org/fro/about/) |
| **Mathlib Initiative** (Renaissance Philanthropy) | Mathlib reviews, coordination, newcomer docs, AI integration; $5M from Gerko (July 2025) | — | — | No open calls listed (**verified**) | [mathlib-initiative.org](https://mathlib-initiative.org) |
| **AI for Math Fund** (Renaissance Philanthropy, XTX Markets) | AI/ML for mathematics; seed categories include tools/proof-assistant integrations and educational field-building | Main: $100k–$1M for 12–24 months; seed: up to $100k | "Individuals and teams worldwide"; all outputs open | **Main 2026 round closed** (abstracts 2026-03-30; 22 awards, $17.1M announced Oct 2026). **Seed grants "rolling"**, current openness not confirmed. Next main round not announced (**verified** page; amounts **reported**) | [AI for Math Fund](https://www.renaissancephilanthropy.org/ai-for-math-fund) |
| **Simons Foundation** | Funded Lean development; Oct 2026: $15M with Anthropic and OpenAI for workshops and initiatives helping mathematicians use AI | — | Institutions (**estimate**) | Math+AI Institutes call **closed 2026-12-01** (**verified**) | [announcement](https://www.simonsfoundation.org/2026/10/15/simons-foundation-launches-15m-effort-to-help-mathematicians-navigate-ai/) |
| **Sloan Foundation** (Technology / Open Source in Science) | Research software infrastructure, institutions, sustainability models | $50k–$600k (**reported**) | Usually institutions (**estimate**) | Letters of inquiry welcome by email, rolling (**reported**) | [Sloan open source in science](https://sloan.org/programs/digital-technology/open-source-in-science) |
| **Schmidt Sciences** | Various science programmes; no maths-software call found | — | — | **Could not confirm** any open call | [schmidtsciences.org](https://www.schmidtsciences.org/) |
| **NSF PESOSE** (formerly POSE, NSF 26-506) | Building open-source ecosystems around existing projects | Track 1 ≤ $300k; Tracks 2–3 ≤ $1.5M | US organisations (solicitation not read) | **Open: next deadline 2027-03-02**, then 2027-09-07 (**verified**) | [NSF PESOSE](https://www.nsf.gov/funding/opportunities/pesose-pathways-enable-secure-open-source-ecosystems) |
| **NSF education (e.g. DRK-12)** | Math education research | — | US institutions | **Not checked** | — |
| **NLnet** | Open internet technology; open call is the fallback for proposals that fit no theme | Usually €5k–€50k (**reported**, not shown on page) | Must have a "European dimension" (page not read) | **Open: next deadline 2027-01-03** (Restack, CodeSupply funds open). NGI Zero Commons Fund's final call closed 2026-06-01 (**verified**) | [NLnet news](https://nlnet.nl/news/), [call](https://nlnet.nl/news/2026/20261103-call.html) |
| **Mozilla Foundation Fellowship 2027–28** | Builders of open, human-centred technology | Up to $125k over 12 months; 10 fellows | Individuals | **Open: letter of intent due 2026-12-17**, full application 2027-03-12 (**reported** from Mozilla page via search) | [Mozilla 2027 call](https://www.mozillafoundation.org/en/what-we-do/grantmaking/fellowship/2027-call-for-applications/) |
| **Sovereign Tech Agency – Fund** | Established open *base* technologies others depend on | > €50,000 | Must name dependent open-source projects; not prototypes | Applications open; an end-user web app likely does not fit (**verified**) | [sovereign.tech/programs/fund](https://sovereign.tech/programs/fund) |
| **Coefficient Giving** (formerly Open Philanthropy) | AI safety, biosecurity, global health, etc. | — | — | No relevant open call found; recent RFPs closed (**reported**) | [coefficientgiving.org](https://coefficientgiving.org/) |
| **Astera Institute Residency** | Public-goods projects, open outputs | Salary $125k–$250k/yr plus project budget $0–2M, 12–18 months, Emeryville CA | Individuals | **Open: Spring 2027 cohort, apply by 2027-01-07** (**verified**) | [astera.org/residency](https://astera.org/residency) |
| **Emergent Ventures** (Mercatus) | "Zero to one" ideas, worldwide | Not published | Age 13+; no AI-written applications | Open, no deadline stated (**verified**) | [Emergent Ventures](https://www.mercatus.org/emergentventures) |
| **Google Summer of Code** | Paid student contributors mentored by an org | Stipends paid by Google | Open-source organisations | 2027 dates not announced; 2026 org applications were in late Jan–early Feb (**reported**) | [GSoC timeline](https://developers.google.com/open-source/gsoc/timeline) |
| **Google.org** | — | — | — | **Could not confirm** a relevant open call | — |
| **GitHub Secure Open Source Fund** | Security improvement work | $10,000 per project in tranches | Maintainers 18+, GitHub Sponsors region, project with traction and governance | Rolling (**verified**); security-focused only | [GitHub SOSF](https://github.com/open-source/github-secure-open-source-fund) |
| **GitHub Accelerator** | Open-source AI projects (2024 cohort) | — | — | No 2026 call found (**reported**) | [accelerator.github.com](https://accelerator.github.com/) |
| **Gates Foundation / Digital Promise** | K-12 maths, AI tutoring | $8M open-source tutoring RFP | Organisations | Closed 2026-07-31 (**reported**) | [aggregator](https://www2.fundsforngos.org/construction/rfps-open-source-ai-model-for-tutoring-us/) |
| **Overdeck, Siegel and similar education foundations** | — | — | — | **Could not find** current calls | — |

Notes:
- Several funders require a legal entity or institution; a fiscal host such as Open
  Source Collective or NumFOCUS is the usual route for an individual-led project
  (**estimate**).
- NLnet adopted a stricter generative-AI policy in Oct 2026 (**verified** headline on
  [NLnet news](https://nlnet.nl/news/)); read it before applying.

---

## 6. Obligations with accounts and young users

Not legal advice. A survey of what a small free service with optional sign-in would
encounter.

### GDPR (EU) and UK GDPR

- **Lawful basis** for each purpose (Art. 6): for accounts, "contract" (providing the
  service the user asked for) is typical; consent is needed for optional extras
  (**reported**, [GDPR Art. 6](https://gdpr-info.eu/art-6-gdpr/)).
- **Principles:** data minimisation and storage limitation (Art. 5); right to erasure
  (Art. 17) and to data portability (Art. 20); a privacy notice at collection
  (Art. 13); written contracts with processors such as hosting and auth vendors
  (Art. 28) (**reported**, standard reading of the regulation text at
  [gdpr-info.eu](https://gdpr-info.eu/)).
- **Children:** where processing relies on consent for an online service offered
  directly to a child, a child under 16 needs parental consent; member states may set
  13–16; controllers must make "reasonable efforts" to verify (**verified**,
  [Art. 8](https://gdpr-info.eu/art-8-gdpr/)). Art. 8 bites when the basis is
  *consent*; services relying on "contract" still face the child's capacity to
  contract under national law (**reported**).
- **Age of digital consent by country** (**reported**,
  [gdprlocal table, updated 2026-10-15](https://gdprlocal.com/digital-age-of-consent-under-the-gdpr/)):
  13: Belgium, Denmark, Estonia, Finland, Latvia, Malta, Portugal, Sweden, UK.
  14: Austria, Bulgaria, Cyprus, Italy, Lithuania, Spain.
  15: Czechia, France, Greece.
  16: Croatia, Germany, Hungary, Ireland, Luxembourg, Netherlands, Poland, Romania,
  Slovakia, Slovenia (15 proposed).

### United States

- **COPPA:** applies to commercial operators of sites directed to under-13s, or
  general-audience sites with actual knowledge of an under-13 user. It does not apply
  to non-profit entities exempt from the FTC Act (but does to non-profits operating
  for commercial members). General-audience sites are not required to ask age; if
  they do, a neutral age screen is allowed (**verified**,
  [FTC FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)).
- **2025 amendments** (effective 2025-06-23, compliance by 2026-04-22): separate
  parental consent for disclosures to third parties; written information security
  programme; written data-retention policy, no indefinite retention; expanded notices;
  biometric identifiers added to "personal information"; a defined "mixed audience"
  category; no school-authorisation exception adopted (**reported**,
  [Latham & Watkins](https://www.lw.com/en/insights/2025/05/ftc-publishes-updates-to-coppa-rule);
  Federal Register page blocked automated access).
- **California:** the Age-Appropriate Design Code applies to a CCPA "business"
  (for-profit, with revenue above $26.625M or 100,000+ California consumers, etc.)
  likely accessed by under-18s; the Ninth Circuit in March 2026 let most of it
  proceed; one report says AB 2246 (Sept 2026) repealed and replaced it (**reported**,
  [Loeb & Loeb](https://www.loeb.com/en/insights/publications/2026/06/childrens-online-privacy-2026-state-app-store-design-code-and-social-media-laws);
  conflicting secondary sources). The Digital Age Assurance Act (AB 1043) from
  2027-01-01 puts age-signal duties on operating systems and app stores, with
  developers expected to request the signal (**reported**,
  [Kelley Drye FAQ](https://www.kelleydrye.com/viewpoints/blogs/ad-law-access/faq-digital-age-assurance-act-california-youth-safety-on-the-internet)).
- **Other states (2025–2026):** Maryland Kids Code (effective Oct 2024, not enjoined);
  Nebraska design code (2026, scope widened by LB 838 removing its data-sale revenue
  test); Vermont design code from 2027-01-01 with no minimum business threshold;
  Texas App Store Accountability Act in effect after a Fifth Circuit stay (May–June
  2026); Utah and Louisiana app-store laws delayed to 2027; many social-media laws
  enjoined or in litigation (Virginia, Georgia, Colorado, Arkansas, Louisiana) or in
  effect (Florida, Mississippi, Ohio) (**reported**, Loeb & Loeb above). Most target
  "social media" or app stores; coverage of a small educational reader turns on
  definitions (business, social media, "likely accessed by minors") not checked here.
- **Schools (US):** districts commonly require vendors to sign a student data privacy
  agreement, increasingly the SDPC National Data Privacy Agreement (v2, 2024),
  intended to be signed as-is; critics note it burdens small vendors (**reported**,
  [A4L NDPA v2 guide](https://files.a4l.org/privacy/NDPA/NDPAv2_Usage_Guide_and_Development_Process.pdf),
  [FPF, 2020](https://fpf.org/2020/09/18/the-first-national-model-student-data-privacy-agreement-launches/)).
  FERPA governs schools' disclosure of education records to vendors (**reported**).
  A tool used without accounts collects no student records, so these agreements
  usually do not arise (**estimate**).

### United Kingdom

- **Age Appropriate Design Code (Children's Code):** covers online services likely to
  be accessed by children in the UK, including free and not-for-profit educational
  sites when the service type is typically provided commercially; 15 standards
  including best interests, DPIA, high-privacy defaults, data minimisation, no
  nudge techniques, geolocation off, profiling off by default (**verified**,
  [ICO summary](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/executive-summary/),
  [services covered](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/)).
  A site for high-school students is plainly "likely to be accessed by children"
  (**estimate**).
- **Online Safety Act:** a service where user content can be encountered by other
  users is user-to-user (s.3) if it has UK links (s.4) (**verified**). Duties then
  include an illegal-content risk assessment, a children's access assessment (Ofcom
  expects most services without highly effective age assurance to be "likely to be
  accessed by children"), and if so a children's risk assessment and safety duties;
  exemptions for "limited functionality" are narrow (**reported**, Ofcom pages
  returned 403; [Ofcom children's access guidance](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/childrens-access-assessment-duties-under-the-online-safety-act),
  [Burges Salmon](https://www.burges-salmon.com/our-thinking/online-safety-act-who-does-it-apply-to/)).
  Whether a private, unlisted share link counts as content "encountered by another
  user" was not resolved (**estimate**: likely yes once anyone else can open it).

### Designs that avoid most of the burden (**estimate**, reasoning from the rules above)

- No account needed to read or learn; nothing personal collected for anonymous use
  (no analytics cookies or fingerprinting).
- Local-first storage by default; accounts only to sync or share.
- Sign-in methods that collect only an identifier (OAuth or email); no profile
  fields, no birthdays unless legally needed, no public profiles.
- No user-to-user messaging, comments or public galleries; if sharing exists, make it
  unlisted links, read-only, revocable, with a report path; this keeps OSA risk low
  but does not remove scope.
- High-privacy defaults and a plain-language privacy notice (Children's Code).
- Short retention, easy deletion and export; written retention and security policies
  (COPPA 2025 expects these if COPPA applies).
- Few processors; EU-region storage if EU users are the main audience.
- Staying genuinely non-profit keeps COPPA out of scope in the US; selling features
  brings it back if under-13 users are known.

---

## 7. Cost sketches (web application and storage only)

### Assumptions (**estimate**)

| Quantity | 1,000 visitors | 10,000 | 100,000 |
|---|---|---|---|
| Static transfer (10 MB per visitor per month: shell + a few compressed proof JSONs + repeats) | 10 GB | 100 GB | 1,000 GB |
| Static/CDN requests (200 per visitor) | 0.2M | 2M | 20M |
| Signed-in users (5%) | 50 | 500 | 5,000 |
| Stored data (50 MB each) | 2.5 GB | 25 GB | 250 GB |
| Dynamic API requests (1,000 per signed-in user) | 50k | 500k | 5M |
| Object writes (200 per user) | 10k | 100k | 1M |
| Object reads (1,000 per user) | 50k | 500k | 5M |
| User-file download (100 MB per user) | 5 GB | 50 GB | 500 GB |

Excludes domain name (~$10–15/year), email sending, Lean compute and AI.

### Stack 1: Cloudflare (static assets + Worker + D1 + R2)

- 1k: Free plan covers everything: 50k Worker requests ≪ 100k/day; R2 2.5 GB < 10 GB
  free; D1 tiny. **$0**, or **$5** to escape the 10 ms CPU limit.
- 10k: Workers Paid $5 (500k requests < 10M included). R2: (25 − 10) GB × $0.015 =
  $0.23; Class A 100k and Class B 500k within free 1M/10M. Egress $0.
  **≈ $5.23**.
- 100k: Workers Paid $5; 5M requests < 10M; CPU 5M × ~5 ms = 25M ms < 30M
  included. R2: (250 − 10) × $0.015 = $3.60; Class A 1M = free 1M (at the edge);
  Class B 5M < 10M. Static 1 TB and R2 egress $0. **≈ $8.60**.

### Stack 2: Vercel + Supabase (auth, Postgres, storage)

- 1k: Vercel Hobby $0 (only if non-commercial) or Pro $20. Supabase free has 1 GB
  storage < 2.5 GB needed, so Pro $25. **$25 (Hobby) – $45 (Pro)**.
- 10k: 100 GB static equals the Hobby cap exactly, so Pro $20 in practice. Supabase
  Pro: 25 GB < 100 GB storage; 50 GB < 250 GB egress; 500 MAU. **≈ $45**.
- 100k: Vercel Pro $20 with 1 TB included; 20M CDN requests vs 10M included; extra
  request price not read, so **estimate** $10–30 overage. Supabase: storage
  (250 − 100) × $0.0213 = $3.20; egress (500 − 250) × $0.09 = $22.50 (or $7.50 if
  cached at $0.03). Pro $25. **≈ $80–100**. Moving the proof JSON to Cloudflare R2
  or static hosting removes most of the Vercel transfer.

### Stack 3: one VPS (Hetzner) running PocketBase or SvelteKit + SQLite, Cloudflare free CDN/static in front

- 1k: CX23 €5.99 + backups (~20%, **reported** Hetzner add-on, not verified) ≈ €7.20
  **≈ $8**. 2.5 GB fits the 40 GB disk.
- 10k: 25 GB data plus OS and backups: CX33 (80 GB) €8.99 + backups ≈ €10.80
  **≈ $12**. Traffic 150 GB ≪ 20 TB.
- 100k: 250 GB exceeds local disk; keep user files on R2: CX33 ≈ €10.80 + R2 $3.60
  ≈ **$16**. Static JSON served by Cloudflare at $0; server traffic ≪ 20 TB.
- Add off-site backup (R2 or similar, a few dollars) (**estimate**).

### Stack 4: static site + local-first + user's GitHub as storage

- Static hosting on Cloudflare (free) and a tiny Worker for the OAuth code exchange
  (≪ 100k requests/day). Files live in users' browsers and GitHub repositories.
  **$0 at all three sizes**; $5 if Workers Paid is wanted.
- Rate limits are per user (5,000/hour, 80 writes/minute), so they do not aggregate
  across users (**verified** limits; scaling **estimate**).

### Summary

| Stack | 1k | 10k | 100k |
|---|---|---|---|
| 1. Cloudflare | $0–5 | ~$5 | ~$9 |
| 2. Vercel + Supabase | $25–45 | ~$45 | ~$80–100 |
| 3. Hetzner VPS (+ CF static) | ~$8 | ~$12 | ~$16 |
| 4. Local-first + GitHub | $0 | $0 | $0 |

The biggest sensitivity is the per-visitor transfer: if visitors load 50 MB instead
of 10 MB, stack 2 rises by roughly $0.15 per extra GB beyond 1 TB, while stacks 1, 3
and 4 barely change (**estimate**).

---

## Whole-stack options, end to end

### Option A: All on Cloudflare, Better Auth, rows + R2

- **Hosting:** SvelteKit on Workers static assets with `adapter-cloudflare`; proof
  JSON as static assets (≤ 25 MiB each) or R2.
- **Auth:** Better Auth in the Worker, sessions in D1; GitHub + Google + email magic
  link + passkeys; Turnstile on the email form.
- **Storage:** D1 for metadata; R2 for project files; local cache in IndexedDB/OPFS.
- **Payments if ever:** Stripe Managed Payments or Polar (MoR); donations via GitHub
  Sponsors or Open Collective.
- **Visitor:** reads everything, no account, fast global static delivery.
  **Signed-in user:** projects saved on the server, available on any device; share
  link.
- **Cost:** $0–5 / ~$5 / ~$9 per month.
- **Owner operates:** one Worker, D1 migrations, an email sender, backups (D1 export,
  R2 lifecycle), account deletion.
- **Lock-in:** medium (Workers bindings); data portable (SQLite, S3 API).
- **Breaks first:** 10 ms CPU on free plan for auth routes; 500 MB D1 limit on free;
  if the Lean compute backend lives elsewhere, sessions must be verifiable there
  (shared JWT or token introspection) (**estimate**).

### Option B: Vercel + Supabase

- **Hosting:** SvelteKit on Vercel (`adapter-vercel`); proof JSON on Vercel CDN or
  Supabase Storage.
- **Auth:** Supabase Auth (GitHub, Google, magic links).
- **Storage:** Supabase Postgres with row-level security; Supabase Storage for files.
- **Payments:** Stripe (direct with Stripe Tax, or Managed Payments).
- **Visitor/user experience:** same as A; Supabase gives a dashboard and SQL access.
- **Cost:** $25–45 / ~$45 / ~$80–100.
- **Owner operates:** two vendor dashboards, RLS policies, schema migrations.
- **Lock-in:** low for the app, low–medium for data (Postgres).
- **Breaks first:** Hobby's non-commercial clause when money arrives; Hobby's 100 GB
  transfer cap; Supabase free project pausing after a week idle; egress pricing on
  large JSON.

### Option C: One VPS with PocketBase (or SvelteKit + SQLite), Cloudflare in front

- **Hosting:** static site and JSON on Cloudflare (free); API on a Hetzner VPS.
- **Auth:** PocketBase built-in OAuth2 and email, or Better Auth with SQLite.
- **Storage:** SQLite on the server; files on disk or R2.
- **Payments:** Polar or Paddle (MoR) webhooks into the server.
- **Experience:** as A; single region for the API (EU) adds latency for distant users.
- **Cost:** ~$8 / ~$12 / ~$16.
- **Owner operates:** OS updates, TLS, backups and restore tests, monitoring, PocketBase
  upgrades (pre-1.0).
- **Lock-in:** lowest.
- **Breaks first:** a single machine is a single point of failure; operator time;
  disk size for user files (mitigated by R2).

### Option D: Local-first with export, optional GitHub sync, no server-side user data

- **Hosting:** static site on Cloudflare; one small Worker for GitHub OAuth.
- **Auth:** "Sign in with GitHub" only for sync (GitHub App limited to chosen repos);
  everyone else uses the app without an account.
- **Storage:** OPFS/IndexedDB in the browser; zip/folder export and import; commits to
  the user's repo when signed in; sharing = public repo or gist URL.
- **Payments:** none needed for storage; donations only. Paid AI/compute would still
  need an account system (another option's auth).
- **Experience:** works offline; no data held by the project; students without GitHub
  rely on browser storage and export, exposed to Safari's seven-day eviction unless
  the app is installed or persistent storage is granted.
- **Cost:** $0 / $0 / $0.
- **Owner operates:** almost nothing; the GitHub App registration and the Worker.
- **Lock-in:** to GitHub for sync; none for local data.
- **Breaks first:** users losing browser data; GitHub-only sync excluding newcomers;
  adding paid AI later forces a second identity system.

---

## Could not find out

- **Vercel's current definition of "commercial usage"** (whether donations count).
  The fair-use page's section did not render. Answer: read
  `vercel.com/docs/limits/fair-use-guidelines#commercial-usage` in a browser or ask
  Vercel support.
- **Vercel's price per extra million CDN requests on Pro** (regional). Answer: the
  regional pricing page.
- **Netlify behaviour for free plans at the credit limit beyond "paused"** and the
  status of the 2026 credit-flag bug. Answer: Netlify support.
- **Stripe Managed Payments for sole proprietors without a company**, and Polar's
  supported countries and individual eligibility. Answer: Stripe eligibility review;
  `polar.sh/docs/merchant-of-record/supported-countries` and "Account reviews".
- **Ko-fi Gold's current price.** Answer: ko-fi.com pricing in a browser (403 here).
- **Transactional email prices** for magic links (Resend, Postmark, AWS SES,
  Cloudflare Email). Not researched.
- **Hetzner backup and volume prices and US traffic allowances.** Answer: Hetzner
  docs or console.
- **Lichess's current costs page** (403). Answer: open `lichess.org/costs`.
- **AI for Math Fund seed grants: open today or not**, and whether a 2027 main round is
  planned. Answer: email the fund (address on its page) or read its RFP document.
- **NSF PESOSE eligibility for individuals or non-US entities.** Answer: solicitation
  NSF 26-506 text.
- **NLnet grant sizes and the "European dimension" criterion** for a non-EU applicant.
  Answer: NLnet's eligibility pages.
- **Schmidt Sciences, Google.org, Overdeck, Siegel, NSF DRK-12:** no current relevant
  call found; not exhaustively checked.
- **California AADC's operative status after AB 2246** (sources conflict). Answer:
  the enacted text and the NetChoice v. Bonta docket.
- **Whether US state minors' laws reach a non-profit, ad-free educational reader.**
  Needs a lawyer reading each statute's definitions.
- **Ofcom's own wording on exemptions and small services** (pages returned 403).
  Answer: Ofcom's online "regulation checker" and the "Overview of regulated services"
  PDF, read in a browser.
- **GitHub's minimum age wording and gist access for GitHub App user tokens** were not
  read at the primary source. Answer: GitHub Terms of Service and "Permissions
  required for GitHub Apps".
- **EU VAT rules for a non-EU or EU individual selling digital services** were stated
  from general knowledge, not verified at an EU source. Answer: the EU's VAT
  e-commerce (OSS/IOSS) guidance pages.
- **Safari's exemption of installed web apps from seven-day eviction** was not
  verified at WebKit. Answer: WebKit blog posts on storage policy.
- **The owner's country**, which decides payment availability, VAT duties and which
  grants are open (NLnet's European dimension, NSF's US requirement).
