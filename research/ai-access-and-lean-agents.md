# AI access for a web app, and the state of AI for Lean (December 2026)

Research report, written 2026-12-04. Evidence, not instructions (see `CLAUDE.md`, "How research is handled").

Conventions. Every source link was read on **2026-12-04** unless another date is given, so each citation below carries "(2026-12-04)" only where it differs. **verified** = read at a primary source (official docs, terms, repository, paper, or a test I ran myself). **reported** = secondary source (press, blogs, forums, third-party docs). **estimate** = my own reasoning, stated as such. Where a page carries its own publication date and it is older than six months, the date is given.

A note on method: on 2026-12-04 I sent CORS preflight requests (`OPTIONS` with `Origin: https://example.org`) to each provider's chat endpoint from a script. The results are marked **verified (preflight test)**. A preflight passing means a browser *may* call the endpoint; it does not prove that every response carries the CORS headers, but in practice they go together.

---

## 1. Findings that most constrain the design (one page)

1. **Anthropic: no "sign in with Claude" for third parties, and subscription credentials are off limits.** Claude Code's legal page says: "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users. Moreover, developers may not collect, store, or intermediate Claude.ai credentials or session tokens." It adds that Anthropic "may [enforce] without prior notice". **verified** ([Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)). Enforcement in 2026 is real: blocking of spoofed Claude Code clients in January, a terms clarification on 2026-02-19/20, OpenCode removing Claude subscription support after "anthropic legal requests" **reported** ([The Register, 2026-02-20](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access/)). The Agent SDK overview repeats the rule, with the qualifier "Unless previously approved" **verified** ([Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)).
   *The legal route for Claude subscribers*: since 2026-10-07, Max ($100/month), Ultra ($200) and Team (up to $500 pooled) plans include monthly **API credits** in a linked Console organisation. A subscriber can create an ordinary API key there and paste it into any BYOK app; usage draws on those credits. Pro and Free get none. **verified** ([API credits for Max, Ultra, and Team plans](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)).

2. **OpenAI: "Sign in with ChatGPT" exists and can bill a ChatGPT plan, but it is gated.** Identity sign-in is "available to selected commercial partners through a limited trial". *Plan usage* (requests drawing on the user's ChatGPT/Codex allowance via the Responses API) has a self-serve, dynamically registered flow documented for "open-source and locally hosted apps"; "paid or remotely hosted apps" are sent to an interest form. **verified** ([SIWC quickstart](https://developers.openai.com/siwc/quickstart), [plan usage overview](https://developers.openai.com/siwc/token-sharing-open-source)). Eligible plans per the user-facing page: Go, Plus, Pro, Business; users set a weekly per-app cap as a percentage of their plan. **verified** ([learn.chatgpt.com](https://learn.chatgpt.com/docs/sign-in-with-chatgpt.md)). A hosted static web app is not clearly covered by the self-serve path (the documented flow uses a system browser and a loopback callback). Separately, Pro ($100/$200/$500) and Business plans now include monthly **API credits** usable with an ordinary API key; Plus does not. **verified** ([OpenAI help 20001626](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)).

3. **Officially supported, self-serve "the user pays" OAuth flows that a hosted web app can use today:** OpenRouter (PKCE, user-billed key with an optional USD cap), Hugging Face (`inference-api` scope, public PKCE clients), Poe (PKCE, user key), GitHub Copilot SDK (user's Copilot subscription, server-side). **verified** (sources in A.2). Google has **no** documented way for a third-party app to bill Gemini usage to the user's own quota or Google AI subscription; reuse of Gemini CLI / Antigravity OAuth tokens in other tools has led to account suspensions **reported**. xAI lets SuperGrok/X Premium subscribers sign in from several third-party agents (OpenClaw announced by xAI) but I found no public developer registration program **partly verified**.

4. **Pasted keys work from the browser for almost every provider.** OpenAI, Anthropic (with the `anthropic-dangerous-direct-browser-access` header), Gemini, xAI, Mistral, OpenRouter, Groq, Together, Fireworks, DeepSeek, Cerebras and Hugging Face's router all pass a CORS preflight; GitHub Models does not. **verified (preflight test)**. Every provider's own docs still say secret keys do not belong in browser code; OpenAI support said in September 2026 that project restrictions and spend limits "don't make secret keys safe for browser code" **verified** ([OpenAI community, 2026-09-08 reply](https://community.openai.com/t/feature-request-restricted-byok-api-keys-for-client-side-applications/1392506)).

5. **Local models from a hosted HTTPS page now require a browser permission.** Chrome 142 shipped the Local Network Access prompt: a public HTTPS site calling `localhost` must get the user's "loopback-network" permission; Firefox is rolling out its own prompt; Safari has long blocked `http://localhost` from HTTPS pages **verified/reported** (A.3). Ollama by default only accepts browser origins from `127.0.0.1`/`0.0.0.0`; the user must set `OLLAMA_ORIGINS` **verified**.

6. **Lean automation and AI provers have moved fast.** PutnamBench (672 Lean problems) is saturated: five systems report 672/672, including a run with the open DeepSeek V4 Flash model at a mean of $0.17 per problem, and runs with Claude Opus 5 and GPT-5.6 in general-purpose harnesses **verified** ([PutnamBench results.json](https://trishullab.github.io/PutnamBench/results.json)). Mistral's Leanstral 1.5 is open weights (Apache-2.0) with a free API **verified**. The Lean FRO now treats agent tooling as core: `lean-beam` (agent interface, preview), `lake check` and `lake comparator` in Lean itself since v4.35.0 (2026-10-12), `leanchecker` since v4.28.0 **verified**.

7. **Trust problems that Lean does not catch remain the AI-specific risk**: a statement that does not say what was meant, extra hypotheses, changed definitions, nonstandard axioms. Tooling now covers the mechanical part (`lake check`, `lake comparator`, `#print axioms`, SafeVerify); faithfulness of the statement remains a human (or AI-assisted) judgement. Autoformalisation faithfulness measured in one 2026 study: 89.5% compile, 60.5% judged faithful **reported** (B.5).

---

## Part A. How users can bring their own model access

### A.1 Keys the user pastes (BYOK)

**Direct browser calls (CORS).** Preflight results on 2026-12-04, request headers `authorization, content-type` (plus provider-specific ones) from origin `https://example.org`:

| Provider | Endpoint tested | Browser call possible | Notes |
|---|---|---|---|
| OpenAI | `api.openai.com/v1/chat/completions` | yes | Origin reflected. SDK needs `dangerouslyAllowBrowser: true` **verified** ([openai-node README](https://github.com/openai/openai-node)). |
| Anthropic | `api.anthropic.com/v1/messages` | yes, only with `anthropic-dangerous-direct-browser-access: true` | Preflight without that header returned 400; with it, 200 and `*`. Docs: the API accepts a CORS request "only when it includes" the header; orgs with Zero Data Retention or a customer-managed key reject browser requests with 401 **verified** ([Authentication: browser-based applications](https://platform.claude.com/docs/en/manage-claude/authentication)). |
| Google Gemini | `generativelanguage.googleapis.com` (native and `/v1beta/openai/`) | yes | Fails if unknown headers are requested. Docs: "Never expose keys client-side in production" **verified** ([AI Studio API key docs](https://aistudio.google.com/docs/api-key)). |
| xAI | `api.x.ai/v1/chat/completions` | yes | `*` for origin, headers, methods. |
| Mistral | `api.mistral.ai/v1/chat/completions` | yes | |
| OpenRouter | `openrouter.ai/api/v1/...` incl. `/auth/keys` | yes | The PKCE code exchange can also run in the browser. |
| Groq | `api.groq.com/openai/v1/...` | yes | |
| Together | `api.together.xyz/v1/...` | yes | |
| Fireworks | `api.fireworks.ai/inference/v1/...` | yes | |
| DeepSeek, Cerebras | | yes | Tested in passing. |
| Hugging Face router | `router.huggingface.co/v1/...` | yes | |
| GitHub Models | `models.github.ai/inference/...` | **no** (no CORS headers) | Needs a server. |

All rows **verified (preflight test)**.

**Risks of keys in the browser.** A key in a page is readable by any script running in that origin: an XSS bug, a compromised npm dependency, a malicious browser extension. `localStorage`/IndexedDB persist the key across sessions and are readable by any such script. The key is a full credential for the user's provider account (spend, and on some providers access to files, fine-tunes, batch jobs). **estimate** (standard web-security reasoning; OpenRouter's own docs say not to keep its OAuth keys in `localStorage`, `sessionStorage`, IndexedDB or JS-readable cookies and to store them encrypted server-side or in the OS keychain **verified** ([OpenRouter OAuth PKCE](https://openrouter.ai/docs/use-cases/oauth-pkce))).

**Mitigations in use.**
- *Browser-only, straight to provider*: the key never reaches the app's server; risk concentrates on XSS and supply chain. Mitigations: strict Content-Security-Policy with `connect-src` limited to provider hosts, no third-party scripts, Subresource Integrity, keeping the key in memory only (re-entered each session) or encrypted with a user passphrase or passkey. TanStack AI's BYOK helper offers passkey encryption or memory-only **reported** ([TanStack AI BYOK](https://tanstack.com/ai/v0/docs/advanced/byok)).
- *Thin stateless proxy*: browser sends the key with each request to the app's server, which forwards it. Adds a server and a trust question (the operator could log keys) but allows server-side rate limiting and hides provider differences. Note that Anthropic treats a forwarded request that keeps the browser's `Origin` header as a browser request **verified** (Anthropic authentication page above).
- *Encrypted at rest on the server*: needed for background agents that run while the user is away; the app then holds secrets and needs accounts. **estimate**.
- *Scoped keys from the provider*: OpenRouter keys can carry a credit limit and expiry; OpenAI project keys can be restricted to a project with a monthly spend limit, but OpenAI says this does not make them safe for browser code **verified** (links above).
- *A key wallet extension*: Byoky (open source, Chrome/Firefox/iOS/Android) keeps keys encrypted locally and gives the site a session token; requests go through the wallet; per-app spend caps **reported** ([Help Net Security, 2026-11-02](https://www.helpnetsecurity.com/2026/11/02/byoky-open-source-ai-api-key-wallet/)). The same article says its CLI bridge disguises traffic so Claude Pro/Max tokens pass Anthropic's first-party detection, which is the use Anthropic's terms forbid (A.2).

**What well-regarded BYOK web apps say.**
- TypingMind: key "stored locally in your browser's local storage and is never sent to TypingMind's servers"; "All API calls go directly from your browser to the AI provider"; optional password encryption of the stored key **reported** (search snippet of [TypingMind FAQ](https://docs.typingmind.com/general-faqs); the page did not load fully for me). Its privacy policy also lists API keys under account data, which applies to optional cloud features.
- Open WebUI and LibreChat are self-hosted servers that hold keys server-side (my knowledge, not re-verified this session).
- OpenAI's own forum has an open request (2026-08-25) for restricted client-side BYOK keys and an "use my OpenAI account" button; OpenAI support passed it on with no timeline **verified** (link in finding 4).

### A.2 "Sign in with your AI account"

| Provider | Mechanism | Officially supported for a third-party hosted web app | Who pays | Limits | Source |
|---|---|---|---|---|---|
| OpenRouter | OAuth PKCE; returns a user API key | **yes**, self-serve | User's OpenRouter credits | Optional prefilled USD `limit` (user may change; default none) and `expiration` (1 hour to 1 year, or never); code valid 10 min, single use | [docs](https://openrouter.ai/docs/use-cases/oauth-pkce) **verified** |
| OpenAI | Sign in with ChatGPT: identity (OIDC), plus separate "plan usage" scopes for the Responses API | **partly**: identity only for selected partners (limited trial); plan usage self-serve for "open-source and locally hosted apps", interest form for "paid or remotely hosted apps" | User's ChatGPT plan allowance (Go/Plus/Pro/Business), capped weekly per app by the user | Responses API only, `store:false`, `stream:true`; many fields and hosted tools unsupported; models = whatever the account can list | [quickstart](https://developers.openai.com/siwc/quickstart), [website](https://developers.openai.com/siwc/website), [plan usage](https://developers.openai.com/siwc/token-sharing-open-source), [models](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference), [user page](https://learn.chatgpt.com/docs/sign-in-with-chatgpt.md) **verified** |
| OpenAI (alt.) | User pastes an API key from an org that receives Pro/Business monthly API credits | yes (it is ordinary BYOK) | Subscription-included API credits, then the user's API billing | Plus not eligible; credits expire monthly | [help 20001626](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) **verified** |
| Anthropic | None for third parties. Claude.ai OAuth is "exclusively" for Anthropic's own apps | **no**. Offering Claude.ai login or routing through subscription credentials is prohibited "unless previously approved" | n/a | Enforcement without notice | [legal](https://code.claude.com/docs/en/legal-and-compliance), [Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview) **verified** |
| Anthropic (alt.) | User pastes an API key from a Console org linked to Max/Ultra/Team | yes (ordinary BYOK) | Monthly API credits ($100 Max, $200 Ultra, ≤$500 Team), then purchased credits | Pro/Free/Enterprise not eligible; requests stop when credits run out unless purchased credits exist | [API credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) **verified** |
| Google Gemini | OAuth for the Gemini API exists (desktop client, `x-goog-user-project`) but is documented for the developer's own project; no user-quota or subscription delegation | **no** documented route | The app's project | Third-party reuse of Gemini CLI / Antigravity OAuth led to suspensions | [AI Studio OAuth](https://aistudio.google.com/docs/oauth) **verified**; [forum request, unanswered, closed 2026-11-05](https://discuss.ai.google.dev/t/gemini-subscription-access-for-third-party-apps-is-a-sanctioned-program-planned/175577) **verified**; suspensions **reported** ([forum](https://discuss.ai.google.dev/t/account-restricted-without-warning-google-ai-ultra-oauth-via-openclaw/122778)) |
| xAI / Grok | Browser PKCE or device-code sign-in at accounts.x.ai with SuperGrok / X Premium | **partly**: xAI announced it for OpenClaw ("more open-source agents and integrations are coming soon"); Warp, Kilo Code, Hermes Agent, LobeHub use it; no public registration program found | User's subscription weekly pool (shared with Grok chat and Grok Build) | Some tiers get 403 per third-party reports | [xAI news, 2026-05-19](https://grok.com/news/grok-openclaw) **verified**; [Warp docs](https://docs.warp.dev/agents/inference/grok-subscription/) **reported** |
| GitHub Copilot | Copilot SDK with a GitHub OAuth App / GitHub App user token | **yes** (server-side SDK) | "Copilot usage is billed to each user's subscription" | User's Copilot rate limits; SDK described as public preview by third parties | [Copilot SDK OAuth](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/github-oauth) **verified** |
| GitHub Models | PAT / GitHub App with `models:read` | partly (no browser CORS) | Free quota, then paid per token unit ($0.00001) where billing enabled | Who is billed for an OAuth app call is not documented | [changelog 2025-05-15](https://github.blog/changelog/2025-05-15-modelsread-now-required-for-github-models-access/), [billing](https://docs.github.com/en/billing/concepts/product-billing/github-models) **reported/verified** |
| Hugging Face | "Sign in with HF" OAuth/OIDC, `inference-api` scope ("Make inference requests to Inference Providers on behalf of the user"); public PKCE clients; client ID metadata documents | **yes**, self-serve | User's HF account (Inference Providers billing) | Free monthly inference credit is small (not re-verified) | [HF OAuth](https://huggingface.co/docs/hub/oauth) **verified** |
| Poe | "Sign in with Poe": OAuth PKCE, scope `apikey:create`, returns a user key for Poe's OpenAI-compatible API | **yes**, any developer can register | Not stated on the page; Poe's API draws on the user's points **reported** | User-chosen key expiry | [Poe docs](https://creator.poe.com/docs/external-applications/sign-in-with-poe) **verified** |
| Chrome built-in AI | Prompt API (`LanguageModel`), Gemini Nano on device | **yes** on desktop Chrome 148+ | Nobody (local) | Desktop only (Win/macOS/Linux/Chromebook Plus), 22 GB free disk, >4 GB VRAM or 16 GB RAM; small model; EN/JA/ES/DE/FR | [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) **verified** |
| WebLLM / in-browser | WebGPU inference of open models in the page | yes (no account) | Nobody (user's GPU) | Model download size; small models; v0.2.8x in 2026 **reported** | [WebLLM paper](https://arxiv.org/abs/2412.15803) |
| MCP sampling | Server asks the host's model | **no longer a route**: sampling deprecated as of MCP 2026-07-28 (SEP-2577) | Host | Servers told to call providers directly | [MCP draft spec](https://modelcontextprotocol.io/specification/draft/client/sampling) **reported** (search snippets of the spec page) |
| WebMCP | Page exposes tools via `navigator.modelContext` to the browser's own agent (the browser supplies the model) | experimental: Chrome origin trial M149–156, ship target M157 | The user's browser agent | Reverse direction: the page provides tools, not prompts | [blink-dev intent, 2026-05](https://groups.google.com/a/chromium.org/g/blink-dev/c/gmYffo5WOE8) **reported** |

Further notes.
- **OpenAI terms on Codex/ChatGPT tokens in other apps.** OpenAI's position in 2026 has been permissive in direction (an OpenAI Codex lead publicly endorsed using Codex subscriptions in third-party harnesses **reported**, The Register above), and SIWC plan usage is the sanctioned mechanism. The docs tell apps not to call ChatGPT's `backend-api` endpoints **verified** ([models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)). Sixteen partner integrations are listed, e.g. Amp Code, Devin, Notion, Vercel, Warp (plan usage), OpenClaw, OpenCode, Pi, T3 (open source) **verified** (learn.chatgpt.com above).
- **Anthropic's 2026 history**, for context. January: blocking of clients spoofing Claude Code. February: legal page clarified. April 4: subscription limits stopped covering third-party harnesses such as OpenClaw, with a one-time credit **reported** ([TechCrunch, 2026-04-04](https://techcrunch.com/2026/04/04/anthropic-says-claude-code-subscribers-will-need-to-pay-extra-for-openclaw-support/)). May 13: a planned "Agent SDK credit" was announced **reported** ([VentureBeat, 2026-05-13](https://venturebeat.com/ai/anthropic-reinstates-openclaw-and-third-party-agent-usage-on-claude-subscriptions-with-a-catch/)); June 15: paused; October 7: replaced by monthly API credits for Max/Ultra/Team **verified** ([support article](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)). The current legal page still forbids third-party Claude.ai login. The rules changed four times in 2026; any design that depends on them should expect further change **estimate**.
- **Anthropic allows hosting the unmodified Claude Code binary** in a product if each end user authenticates with their own key or subscription and the host does not pay for, resell or intermediate usage **verified** (legal page). This is for products that run Claude Code itself (e.g. hosted sandboxes), not for a custom harness.
- **Consumer terms** (effective 2025-10-08) forbid automated access "except when you are accessing our Services via an Anthropic API Key or where we otherwise explicitly permit it" and forbid sharing account credentials **verified** ([consumer terms](https://www.anthropic.com/legal/consumer-terms)).

### A.3 Local models (Ollama, LM Studio, llama.cpp)

- **Chrome.** Since Chrome 142, a request from a public origin to the loopback address space (`127.0.0.0/8`, `::1`, `localhost`) needs the "loopback-network" permission, granted through a prompt; permissions are "denied automatically in insecure (`http://`) top-level contexts", so the page must be HTTPS. `fetch(url, {targetAddressSpace: 'loopback'})` exempts an `http://127.0.0.1` URL from mixed-content blocking and checks the resolved address **verified** ([Chrome LNA blog, update 2025-09-29](https://developer.chrome.com/blog/local-network-access); [LNA guide](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)).
- **Firefox.** Asks permission when a site reaches the device or local network; `network.lna.enabled` defaults to true; gradual rollout "beginning with Firefox 151" **reported** (Mozilla support page via search snippet; the page did not load for me: [SUMO](https://support.mozilla.org/en-US/kb/control-personal-device-local-network-permissions-firefox)).
- **Safari.** WebKit has long blocked `fetch('http://127.0.0.1…')` from HTTPS pages as mixed content (bug 171934, opened 2017), with regressions and partial fixes since (bugs 279249, 281149, a linked pull request in March 2026) **reported** ([WebKit 171934](https://bugs.webkit.org/show_bug.cgi?id=171934)). Current Safari behaviour not confirmed; test on the target version.
- **Ollama** allows cross-origin requests from `127.0.0.1` and `0.0.0.0` by default; other origins need `OLLAMA_ORIGINS` (e.g. the site's origin) **verified** ([Ollama FAQ](https://docs.ollama.com/faq)). So a hosted site needs the user to set an environment variable *and* accept the browser prompt.
- **LM Studio**: CORS off by default; enabled with a toggle or `lms server start --cors`; docs recommend enabling authentication when CORS is on **reported** ([LM Studio CLI docs](https://lmstudio.ai/docs/cli/server-start)).
- **llama.cpp `llama-server`**: reflects the request Origin in current source; `--cors-origins` options exist per third-party guides **reported**; current default not confirmed.
- Practical reading **estimate**: in Chrome and Firefox a hosted HTTPS page can reach a local model after (a) the user configures the server's allowed origins and (b) accepts a permission prompt. Safari is unreliable. A browser extension or a desktop helper avoids both, at the cost of an install.

### A.4 The app pays and resells

**List prices, December 2026 (USD per million tokens, input / output, standard tier, short context).**

| Provider | Strongest (generally available) | Mid | Cheapest suitable | Source |
|---|---|---|---|---|
| Anthropic | Claude Fable 5.2: $8 / $40 (Mythos 5.2 same price, limited access) | Opus 5.5: $4 / $20; Sonnet 5.5: $2 / $10 | Haiku 5.5: $0.10 / $0.50 (prompts ≤100k tokens; $0.50 / $2.50 above) | [pricing](https://platform.claude.com/docs/en/about-claude/pricing) **verified** |
| OpenAI | gpt-6.2-astra: $8 / $40 | gpt-6.2-sol: $2 / $10; gpt-6.1-terra: $1 / $5 | gpt-6-luna: $0.10 / $0.50; gpt-5-nano: $0.05 / $0.40 | [pricing](https://developers.openai.com/api/docs/pricing) **verified** |
| Google | Gemini 4 Carbon: $4 / $20 | Gemini 4 Hydrogen: $1.50 / $7.50 (free tier exists) | Gemini 3.5 Flash-Lite: $0.30 / $2.50; Gemini 2.5 Flash-Lite: $0.10 / $0.40 | [pricing](https://aistudio.google.com/docs/pricing) **verified** |
| DeepSeek | deepseek-v4-pro: $1.32 / $3.96 peak ($0.66 / $1.98 off-peak) | | deepseek-flash: $0.30 / $1.20 peak ($0.15 / $0.60 off-peak) | [pricing](https://api-docs.deepseek.com/quick_start/pricing) **verified** |
| Mistral | Leanstral 1.5: free API endpoint (Lean-specialised) | | | [Mistral, 2026-07-02](https://mistral.ai/news/leanstral-1-5/) **verified** |

Cache reads cost 0.025× to 0.1× of input on Anthropic, about 0.05× on OpenAI; batch is 50% off on Anthropic **verified**. Claude 4.7+ tokenizer produces about 30% more tokens for the same text **verified** (Anthropic pricing). Anthropic's API has no free tier; minimum purchase $5 **verified**.

What Lean proving costs in practice (from PutnamBench submissions, self-reported): DeepSeek V4 Flash harness mean $0.17 / median $0.04 per competition problem; Claude Opus 5 harness mean $3.52; Leanstral about $4; GPT-5.6 harness $44.5; Aleph Prover $74 average **verified** (results file, see B.2). An explain-this-step request is far smaller (a few thousand tokens), i.e. well under a cent on a cheap model and a few cents on a frontier one **estimate**.

**Gateways for metering and per-user budgets.**
- *OpenRouter*: 5.5% fee on credit purchases ($0.80 minimum); BYOK free up to $25,000/month of list-price usage on pay-as-you-go, then 5% **verified** ([FAQ](https://openrouter.ai/docs/faq)). Management API creates per-customer keys with `limit` and `limit_reset` (daily shown; weekly/monthly implied) **verified** ([management keys](https://openrouter.ai/docs/guides/overview/auth/management-api-keys)). Lets an app give each user a capped key without building metering.
- *Vercel AI Gateway*: "no markup and no platform fee on tokens"; free tier with a model subset; budgets per team, project, API key or member; BYOK with optional surcharges; notes that API credits from ChatGPT and Claude subscriptions can be used via BYOK of the linked organisation's key **verified** ([pricing, updated 2026-11-13](https://vercel.com/docs/ai-gateway/pricing)).
- *Cloudflare AI Gateway*: caching, rate limiting, analytics, retries/fallback **verified** ([docs](https://developers.cloudflare.com/ai-gateway/)); pricing and per-user limits not stated on that page.
- *LiteLLM, Portkey, Helicone*: not re-verified this session. From my knowledge (mid-2026, unverified now): LiteLLM is an open-source proxy with virtual keys and per-key budgets; Portkey and Helicone are hosted gateways/observability with budgets and caching.

**Margins and abuse controls of comparable small tools.** I found no primary source giving margins of small AI tools. Common controls seen in docs above: per-user capped keys (OpenRouter), spend budgets (Vercel), rate limits per user, caching, small free quotas on cheap models, sign-in required for any model call **estimate** based on those features. OpenRouter's own 5.5% and Vercel's 0% show the range for pass-through.

---

## Part B. AI for Lean, late 2026

### B.1 Interfaces between a model and Lean

| Tool | What it gives an agent | Maturity, maintenance | Licence | Source |
|---|---|---|---|---|
| Lean language server (LSP) | Diagnostics, goals at a position, hover types, term info; what every other tool wraps | Core of Lean | Apache-2.0 | Lean repo |
| **lean-beam** (Lean FRO) | LSP extensions plus a broker, exposed as a CLI and an MCP server; commands hover, goals, run-at, sync, save; installer targets Codex and Claude | "experimental beta"; FRO roadmap Sept 2026–Feb 2027: "turn it into a product… distribute it with Lean" | (not checked) | [FRO roadmap Y4-1](https://lean-lang.org/fro/roadmap/y4-1) **verified**; [repo docs](https://raw.githubusercontent.com/ejgallego/lean-beam/main/docs/STATUS.md) **reported** |
| **lean-lsp-mcp** | MCP server: diagnostics, goal states, term info, hover, local search, build, run code, multi-attempt tries, `lean_verify`; integrates LeanSearch, Loogle, Lean Finder, LeanHammer; stdio or streamable HTTP | "beta"; ~740 commits, ~575 stars; used by Mistral Vibe's Lean agent | MIT | [repo](https://github.com/oOo0oOo/lean-lsp-mcp) **verified** |
| Lean REPL (`leanprover-community/repl`) | JSON over stdin/stdout; environments and proof states by number; tactic mode (experimental); pickling to `.olean` | Active (26 open issues, 22 PRs) | Apache-2.0 | [repo](https://github.com/leanprover-community/repl) **verified** |
| Kimina Lean Server | FastAPI around the REPL with a REPL pool; `POST /verify` batch checking; Python clients | 220 stars; Lean v4.26 default | MIT | [repo](https://github.com/project-numina/kimina-lean-server) **verified** |
| LeanInteract | Python wrapper over the REPL for Lean v4.8.0-rc1 to v4.36.0-rc1 | Active | MIT | [repo](https://github.com/augustepoiroux/LeanInteract) **verified** |
| Pantograph / PyPantograph | Machine-to-machine goal/tactic interface, metavariable coupling, tactic data extraction | Research origin (2024 paper), active | Apache-2.0 | [repo](https://github.com/stanford-centaur/PyPantograph) **verified** |
| AXLE (Axiom) | Hosted Lean: 14 tools (strict verification, metadata, proof repair/simplification, lemma extraction); Python SDK, CLI, web UI, MCP, HTTP; multiple Lean/Mathlib versions; "publicly available and free to use" | 500M+ requests served | (service) | [arXiv 2606.26442, 2026-06-24](https://arxiv.org/abs/2606.26442) **verified** (abstract) |
| LeanDojo, Lean Copilot, LLMLean, LeanTool | Data extraction / in-editor LLM suggestions / LLM tactics / tool-calling wrapper | Not re-checked this session (GitHub API blocked); earlier releases 2023–2025 | varied | could not verify |
| `grind`, `bv_decide`, `exact?`, Aesop | Lean's own automation; `grind` released in Lean v4.22; FRO: "AI-generated proofs are becoming a major source of `grind` and `bv_decide` usage", work on "fail fast and tell the user why" | Core | Apache-2.0 | [Lean releases](https://lean-lang.org/doc/reference/latest/releases/), [roadmap](https://lean-lang.org/fro/roadmap/y4-1) **verified** |
| LeanHammer | Neural premise selection + Aesop + Lean-auto + Duper; 21% more goals than other premise selectors | ICLR 2026 paper; Mathlib integration status not found | | [arXiv 2506.07477](https://arxiv.org/abs/2506.07477) **reported** |
| Loogle | Type-pattern search over Mathlib; JSON endpoint `loogle.lean-lang.org/json?q=` answers with `Access-Control-Allow-Origin: *` (usable from a browser); hosted by the Lean FRO under its Terms of Use | Maintained | (code on GitHub) | [Loogle](https://loogle.lean-lang.org/) **verified**; JSON/CORS **verified (test)** |
| LeanSearch, LeanExplore, Lean Finder | Natural-language semantic search; LeanExplore has an API key service and a local backend | LeanSearch API status unclear; LeanExplore v0.4.x | | [LeanExplore paper](https://arxiv.org/abs/2506.11085) **reported** |
| Lean Workbench (FRO) | Zero-install web environment, "in beta testing with external users" | Beta | | [roadmap](https://lean-lang.org/fro/roadmap/y4-1) **verified** |

Current Lean: v4.36.0 (2026-11-16), v4.37.0-rc2 (2026-12-02) **verified** ([releases](https://lean-lang.org/doc/reference/latest/releases/)).

### B.2 Agents and provers

**General coding agents with Lean.**
- Official **leanprover/skills** (Apache-2.0): nine Agent Skills (`lean-proof`, `lean-setup`, `mathlib-build`, `mathlib-review`…) for Claude Code (plugin `lean`), Gemini CLI, Codex CLI; each skill validated by tests **verified** ([repo](https://github.com/leanprover/skills)).
- Community **cameronfreer/lean4-skills**: prove/review/golf loop, Mathlib search, axiom checks; host-agnostic **reported** ([README](https://cdn.jsdelivr.net/gh/cameronfreer/lean4-skills@main/README.md)).
- Mistral Vibe ships a Lean agent (`vibe --agent lean`) on Leanstral, optionally with lean-lsp-mcp **verified** (Mistral post).
- Published workflows: a 500+ page graduate textbook formalised (~130K lines, 5,900 declarations) by about 30K parallel Claude 4.5 Opus agents in one week, open source **verified** ([arXiv 2604.03071, 2026-04-03](https://arxiv.org/abs/2604.03071)); Galois on Claude Code needing a "project manager" **reported** ([Galois](https://www.galois.com/articles/claude-can-sometimes-prove-it)); a mathematician using Codex to prove and Claude Code to audit for added hypotheses and leftover `sorry`s **reported** (LinkedIn post, undated). The FRO's Tau Ceti project has AI agents write proofs with AI reviewers judging PRs against rubrics **verified** (roadmap).

**PutnamBench (Lean, 672 problems), top entries from the leaderboard data file** **verified** ([results.json](https://trishullab.github.io/PutnamBench/results.json); figures self-reported by submitters):

| System | Solved | Open | Cost reported | Date |
|---|---|---|---|---|
| NEAR AI harness with DeepSeek V4 Flash | 672 | full | mean $0.17, median $0.04, max $11.18 | 2026-09-04 |
| Midas Prover (no-answer mode) | 672 | partial | $6.17, 31 min avg | 2026-09-12 |
| Humanfia harness, GPT-5.6 sol | 672 | partial | $44.5 avg | 2026-08-27 |
| Forall (Astrio), Claude Opus 5 | 672 | none | $3.52 mean | 2026-09-24 |
| Aleph Prover (Logical Intelligence) | 672 | none | $74 avg, max $1,468 | 2026-08-26 |
| Mistral Prover (DeepSeek V4 Pro + Leanstral) | 658 | full | 5.38M tokens/problem | 2026-09-04 |
| Goedel-Architect (Gemini 3.1 Pro + DeepSeek) | 642 | partial | $5.8 | 2026-07-02 |
| Leanstral 1.5 | 588 | full (Apache-2.0 weights) | ~4M tokens | 2026-07-19 |
| Seed-Prover 1.5 (ByteDance) | 581 | none | 10 H20-days/problem | 2025-12-27 |
| Hilbert | 462 | partial | | 2025-10-06 |
| AxProverBase (Axiomatic AI), Opus 4.5 minimal agent | 365 | harness open | $12.60 | 2026-04-14 |
| Goedel-Prover-V2 | 86 | full | pass@184 | 2025-07-22 |
| DeepSeek-Prover-V2 | 47 | full | pass@1024 | 2025-06-03 |

Reading **estimate**: competition-style Lean proving is now cheap and solved by general models in thin harnesses; specialised provers matter less for that task. Research-level formalisation (textbooks, open problems) is where the frontier is.

**Specialised systems.**
- *Leanstral 1.5* (Mistral, 2026-07-02): 119B total / 6B active, Apache-2.0, weights on Hugging Face, free API (`leanstral-1-5`); miniF2F 100%, PutnamBench 587/672 at pass@8 **verified** ([Mistral](https://mistral.ai/news/leanstral-1-5/)). The most practical self-hostable prover found **estimate** (6B active parameters).
- *Aristotle* (Harmonic): terms (modified 2026-10-26) cover web, CLI and API; prepaid credits; customer data may train models unless the user opts out; outputs must be independently validated **verified** ([terms](https://www.harmonic.fun/legal/terms/)). `aristotlelib` 3.5.0 (2026-12-02) now describes Aristotle as verifying *code* (Rust, C, Verilog) and says "a project with only Lean files runs and verifies nothing" **verified** ([PyPI](https://pypi.org/project/aristotlelib/)). Whether the earlier maths mode (filling `sorry`s, informal problems) is still offered is unclear (see "Could not find out").
- *AlphaProof* (DeepMind): no public access found; AlphaProof Nexus (arXiv, May 2026) publishes generated Lean proofs; Formal Conjectures repo is public **reported**.
- *Gauss* (Math Inc.): strong PNT, sphere packing in dimensions 8 and 24 (2026); early-access registration only **reported** ([strong PNT page](https://math-inc.github.io/strongpnt)).
- *AxiomProver* (Axiom Math): 12/12 on Putnam 2025 (8 during the contest, 4 after); no public prover API found; AXLE infrastructure is public and free **reported/verified** ([AXLE](https://arxiv.org/abs/2606.26442)).
- *Seed-Prover 1.5*: not open **reported**. *DeepSeek-Prover-V2*, *Goedel-Prover-V2*, *Kimina-Prover*: open weights from 2025 (older than six months), now far behind general models on PutnamBench **verified** (leaderboard). *Pythagoras-Prover-32B* (2026): 93.0% miniF2F-test, 93/672 PutnamBench, open **reported** ([HF papers 2606.12594](https://huggingface.co/papers/2606.12594.md)). *Numina-Lean-Agent* (Jan 2026, open) **reported** ([arXiv 2601.14027](https://arxiv.org/abs/2601.14027)).
- Morph, Principia, BFS-Prover: not checked this session.

miniF2F is saturated (100% claimed by Leanstral) **verified**; a perturbed variant (MiniF2F-ALF) was proposed **reported**.

### B.3 AI for learning Lean

- **LeanTutor** (UC Berkeley; ICML 2025 workshop, AAAI-26): student writes natural-language proofs; system autoformalises them, checks in Lean, generates next steps and hints, and hides Lean entirely. 2025 preprint: 57% of tactics in correct proofs formalised correctly; incorrect step identified in 30% of incorrect proofs; dataset PeanoBench (371 proofs from the Natural Numbers Game) **reported** ([arXiv 2506.08321](https://arxiv.org/abs/2506.08321), [2601.17473](https://arxiv.org/abs/2601.17473)).
- **Classroom evidence (not Lean)**: CMU/HKU discrete-maths course, 148 students: an LLM proof-review tutor improved homework and, for low self-efficacy students, final exam scores; interviews raised over-reliance; follow-up found chat alone "may not reliably support transfer to independent assessment", while structured feedback anchored in the student's own work showed no negative association **reported** ([arXiv 2602.18807](https://arxiv.org/abs/2602.18807), [2509.16778](https://arxiv.org/abs/2509.16778)). Pilot interview study of generative AI in proof-based courses, spring 2025 **reported** ([arXiv 2509.13570](https://arxiv.org/abs/2509.13570)).
- **Courses**: EPFL CS-643 "Formal mathematics with Lean and AI"; MIT 6.S057 (Fall 2026) restricts AI because "your learning is the desired outcome"; UCL MATH0109 and Cambridge L81 teach Lean **reported** (course pages via search). No Lean-specific outcome study with AI found.
- **Lean → informal**: step-wise informalisation plus recursive summarisation (INLG 2025) **reported** ([arXiv 2509.09726](https://arxiv.org/abs/2509.09726)); no 2026 faithfulness evaluation of Lean-to-English explanations found.
- **Informal → Lean**: "Beyond Compilation" (June 2026): a tool-augmented agent reaches 89.5% compilation but 60.5% consensus faithfulness **reported**. "Do LLMs Game Formalization?" studies models exploiting the gap between valid proof and faithful statement **reported** ([arXiv 2604.19459](https://arxiv.org/abs/2604.19459)).

### B.4 Harness building blocks

- **Claude Agent SDK** (Python, TypeScript): a library that runs the Claude Code binary in a process you operate; built-in tools, hooks, subagents, MCP, permissions, sessions; governed by Commercial Terms; must use API-key auth (Console, Bedrock, Vertex, Foundry), not claude.ai login **verified** ([overview](https://code.claude.com/docs/en/agent-sdk/overview)). Server-side only (needs a process and filesystem) **estimate**. Anthropic also offers *Managed Agents* (hosted loop and sandbox, $0.08 per session-hour plus tokens) **verified** (pricing page).
- **OpenAI Agents SDK** (Python, JS): tools marked `needsApproval` pause the run and return interruptions that can be resumed from saved state; built-in tracing; JS officially lists Node 22+, Deno, Bun; browser support "experimental" (truncated in README snippet) **reported**.
- **Vercel AI SDK** (TypeScript; v6 added `Agent`/`ToolLoopAgent` and tool approval via `needsApproval`, surfacing `approval-requested` tool parts in chat UIs; v7 is current on npm): runs in browser and server, multi-provider **reported** ([AI SDK 6 blog](https://vercel.com/blog/ai-sdk-6), [tool approvals](https://ai-sdk.dev/docs/agents/tool-approvals.md)).
- **Google ADK, LangGraph, Pydantic AI, Mastra**: not re-verified this session; from mid-2026 knowledge: ADK (Python/Java/Go/TS), LangGraph (graph-structured agents, checkpointing, human-in-the-loop interrupts), Pydantic AI (typed Python agents), Mastra (TypeScript agents and workflows). All are server-side frameworks.
- **Browser vs server loop** **estimate**: a browser loop fits BYOK (keys stay client-side, no server cost) but Lean checking cannot run in the browser for Mathlib-sized work, so tool calls to a Lean server are needed anyway; a server loop fits subscription/credit models and long-running jobs. MCP in the browser: MCP clients can run in JS against remote streamable-HTTP servers; lean-lsp-mcp and AXLE both offer HTTP transports **verified** (their docs).
- **MCP protocol changes**: version 2026-07-28 deprecates sampling and removes the server-to-client request channel that carried it **reported** (spec snippets).

### B.5 Trust: what an AI can get wrong that Lean will not flag

| Risk | Tool or practice | Status |
|---|---|---|
| Statement does not say what was meant (wrong quantifier, extra hypotheses, vacuous premises, wrong definition of a term) | Human review of statements; side-by-side informal statement; `lake comparator` against a trusted challenge statement; AI reviewers as in Tau Ceti | No tool decides faithfulness. 2026 measurement: 60.5% faithful among compiling autoformalisations **reported** |
| `sorry` left in | Compiler warning; `#print axioms` shows `sorryAx`; `lake check` fails on non-standard axioms | **verified** (Lean v4.35.0 notes) |
| New `axiom` declarations | `#print axioms`; `lake check` ("fails if anything uses an axiom other than the standard ones"); `lake comparator` permitted-axiom list; SafeVerify allowlist (`propext`, `Quot.sound`, `Classical.choice`) | **verified** ([v4.35.0 notes](https://lean-lang.org/doc/reference/latest/releases/v4.35.0/), [SafeVerify](https://github.com/GasStationManager/SafeVerify)) |
| `native_decide` (trusts the compiler) | Shows as an extra axiom; v4.35.0 removed `Lean.reduceBool`/`trustCompiler` so native evaluation is asserted with explicit axioms; SafeVerify rejects it | **verified** |
| Changed definitions or statement between challenge and solution | `lake comparator` checks names, types, universe levels, axioms; definition holes "must always be checked with an additional (potentially human) verifier" | **verified** ([comparator README](https://github.com/leanprover/comparator), archived, merged into Lean v4.35.0) |
| Environment hacking via metaprogramming | `leanchecker` (in Lean since v4.28.0) and `lake check` replay into the kernel in a separate process; `--paranoid` runs all bundled external kernels; build in a bubblewrap sandbox (Linux) | **verified** ([lean4checker README](https://github.com/leanprover/lean4checker)) |
| `implemented_by`, `extern`, `partial`/`unsafe` | SafeVerify rejects `partial`/`unsafe`; does not catch `implemented_by`/`extern` | **verified** |
| Misleading comments, docstrings, names | None automatic; rendering should not present comments as checked content **estimate** | |
| Proof verified against a different Lean/Mathlib version | Pin toolchain; record version with result | **estimate** |
| Registry of what is verified | FRO "Palomar" registry records claims and dependencies | **verified** (roadmap) |

---

## Could not find out

- **OpenAI SIWC for a hosted static web app**: whether an open-source, MIT, hosted web app qualifies for self-serve plan usage, or must use the interest form; whether the OAuth token exchange works from browser JavaScript (CORS on the token endpoint). Would answer: the "Registration and sign-in" and "preview limitations" sub-pages in full, or OpenAI's reply to an interest-form submission.
- **Anthropic "previously approved" exceptions**: what the approval process is and whether any third-party web app has one. Would answer: Anthropic sales.
- **Google**: any planned programme for third-party apps to use a user's Gemini quota or Google AI subscription. Would answer: a Google statement; the forum request went unanswered.
- **xAI**: whether third-party developers can register OAuth clients for SuperGrok sign-in, and the terms. Would answer: docs.x.ai/docs.grok.com authentication pages (not found) or xAI developer relations.
- **Hugging Face free inference credit amounts and Poe's billing for OAuth keys**: not on the pages read.
- **GitHub Models billing for OAuth app calls**, and Copilot SDK preview/terms status.
- **Firefox LNA version and current Safari behaviour** for `http://localhost` from HTTPS. Would answer: a direct test in current browsers.
- **llama.cpp server current CORS default**. Would answer: current `llama-server` README.
- **Cloudflare AI Gateway pricing, LiteLLM/Portkey/Helicone current features**; margins of comparable small tools (no primary data).
- **Aristotle's maths mode**: whether Lean-only `sorry` filling or informal maths is still offered now that the CLI describes code verification; prices of credits. Would answer: Harmonic's current docs or support.
- **Repository metadata** (last commit, release dates) for LeanDojo, Lean Copilot, LLMLean, LeanTool, LeanHammer, Loogle, Goedel/Kimina/DeepSeek provers: GitHub API access was blocked in this session.
- **LeanSearch and Lean Finder API terms**; **lean-beam licence**.
- **Lean-specific evidence on learners**: no study of students using AI with Lean in a course, with outcomes.
- **OpenAI Agents SDK browser support** status (README section truncated) and current Google ADK/LangGraph/Pydantic AI/Mastra facts (not checked).
- **TypingMind full privacy text** (page did not load); I relied on a search snippet.
