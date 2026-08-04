# Meital Prices Buster: project, operations, and continuity guide

Last live/repository verification: **2026-08-04**

Primary audience: a new developer or Codex agent taking over the project on a new computer.

This is the durable entry point for the project. It explains the intent, actual product boundary, scanning and matching architecture, Railway operation, logging and incident review, local setup, and the machine-migration work that Git alone cannot perform.

Quick navigation:

- Product and truth model: sections 1–4.
- Scanning, matching, and repository architecture: sections 5–8.
- Local development: section 9.
- Railway releases and log review: sections 10–11.
- Old-computer/new-computer migration: section 12.
- Known gaps and a ready-to-paste Codex prompt: sections 13–14.

## 1. The project in one minute

Meital is a sharp, funny Hebrew supermarket assistant. A shopper uploads a receipt. The app reads conservative evidence from it, identifies products against trusted catalog data, compares eligible official prices, and reveals only defensible savings. It can then attach a reviewed explanation and create a shareable image.

The central trust contract is:

> Prefer no match and no savings claim over a plausible-looking but unsupported claim.

That contract controls the architecture:

- OCR extracts evidence; it does not establish product identity.
- Product identity is resolved from exact or explicitly approved catalog evidence.
- Comparison prices come from scoped, official, eligible store-price records.
- An LLM may help with diagnostics or wording, but cannot decide identity or price truth.
- Editorial insights attach only after a safe product match and cannot alter the calculation.
- Ambiguity at any stage fails closed.

Production is [https://fuckda.store](https://fuckda.store). The application is a Next.js full-stack service on Railway with Railway Postgres and Redis.

The current product is a bounded, evidence-first implementation. It is **not yet proven as a general arbitrary-receipt product across every Israeli chain and product**.

## 2. How to decide what is true

This repository contains current implementation, dated operational status, product history, experiments, review artifacts, and future plans. Do not flatten them into one truth.

Use this evidence order:

1. **Current checked-out code and freshly run tests** for local behavior.
2. **Git identity plus live readback** — `origin/main`, Railway deployment metadata, `/api/version`, `/api/health`, and a real browser flow — for production claims.
3. **This guide** for stable project boundaries and operating rules.
4. **`docs/STATUS.md`, `docs/PLAN_INDEX.md`, and `docs/data/INDEX.md`** for dated workstream state. Check their dates.
5. **Architecture and project specs** for intent and design constraints.
6. **Plans, generated reports, local `.omx` state, archived docs, and the founding PDF** for proposals or history only, unless current code/live evidence promotes them.

Always name the state you are reporting:

| State | Meaning |
| --- | --- |
| Local | Exists only in a working tree, local database, or local artifact. |
| Review-only | Candidate evidence; not authorized for runtime use. |
| Committed | Stored in a local Git commit. It may still be unpushed. |
| Pushed | Reachable from a remote branch. It is not necessarily in `main`. |
| Merged | Reachable from `origin/main`. It is not necessarily deployed. |
| Deployed | Railway reports a successful deployment for the exact commit. |
| Live-verified | Version, health, browser behavior, and relevant logs were checked against that exact deployment. |

Never call a generated artifact “live,” a local commit “released,” a successful Railway build “healthy,” or an HTTP 200 “database-ready.”

## 3. Product intent: three layers

### 3.1 Founding vision

The original Hebrew specification describes a bold, satirical assistant that makes supermarket overpayment emotionally legible. The persona calls out the “מס פראיירים,” explains structural causes such as import barriers, regulation, concentration, and bureaucracy, avoids blaming the shopper, and gives the user a funny result worth sharing. It also imagined WhatsApp, buying links, and small civic actions.

That document is product-history input, not current runtime truth. The source PDF is deliberately ignored by Git and will not appear in a fresh clone. Its durable intent is summarized here; transfer the original separately only if it is still needed.

### 3.2 Agreed MVP

The tracked MVP specification narrows the experience to:

- anonymous mobile web use, with no account required;
- receipt photo or gallery upload;
- a Meital-style conversational reveal;
- safely matched cheaper products and a current-receipt summary;
- curated editorial explanations;
- a shareable PNG.

The MVP excludes the original WhatsApp bot, account/history features, broad activism mechanics, scheduled live catalog updates, and location-based comparison. Backend details in the older product spec are superseded by current architecture and code.

### 3.3 Current verified product

The current application supports the bounded receipt-to-chat-to-share journey, backed by a PostgreSQL catalog and strict runtime matching. Its safety and proof surface are substantially more mature than its broad identity coverage. A supported receipt may still produce few or no cards because the system refuses to infer unsupported identity or comparison truth.

Keep customer promise and verified capability separate. The product may aspire to a quick universal receipt experience while operational status still says broader arbitrary-receipt readiness is blocked by identity/alias coverage.

### Tone and editorial rules

- Hebrew-first, mobile-first, and RTL.
- Bold and funny, but never contemptuous of the shopper.
- Explain the system behind the price when the evidence has been reviewed.
- Avoid unsupported causal or political claims.
- Do not turn uncertain evidence into confident copy.
- Keep commercial calculation and editorial explanation independently auditable.

## 4. Implemented user journey

1. `/` introduces Meital and the no-registration experience.
2. `/scan` accepts camera or gallery input.
3. `/scan/preview` lets the user confirm the selected image.
4. `/scan/processing` sends multipart field `receiptImage` to `/api/scan`.
5. `/chat` reveals matched evidence progressively, one product at a time, with an optional reviewed insight.
6. The summary covers the current receipt and emphasizes the strongest items. A no-savings result says plainly that Meital did not find a safe cheaper option.
7. `/share` renders a 1080×1350 browser-side image and offers native share, download, or copy. The visible page does not currently call `/api/share`; that server endpoint is a separate API/smoke surface.

Related APIs are `/api/scan`, `/api/scan-session`, `/api/chat-step`, `/api/share`, `/api/version`, and `/api/health`.

## 5. System architecture

```mermaid
flowchart TD
    A["Mobile browser"] --> B["Upload validation"]
    B --> C["Google Vision OCR gate"]
    C --> D["Conservative Hebrew receipt parser"]
    D --> E["Receipt rows and store context"]
    E --> F["Targeted catalog retrieval"]
    F --> G["Fail-closed identity matcher"]
    G --> H["Eligible official price selection"]
    H --> I["Quantity and savings validation"]
    I --> J["Optional reviewed insight attachment"]
    J --> K["Short-lived text-only scan session"]
    K --> L["Chat reveal and share image"]

    M["PostgreSQL catalog and prices"] --> F
    M --> H
    N["PostgreSQL active insights"] --> J
    O["Redis rate limiting"] --> B
```

### Technology

- Next.js 16 App Router, React 19, TypeScript.
- Tailwind CSS 4, Motion, Zustand.
- PostgreSQL through `pg` for catalog, prices, insights, and short-lived scan sessions.
- Redis for shared production rate limiting; an in-memory fallback is for local/test use.
- Google Vision for controlled OCR execution.
- Vitest for unit/integration tests and Playwright for browser tests.
- Railway Railpack for build and runtime.
- pnpm `10.33.4`, pinned in `web/package.json`; Node 22 is the current local/production family.

The deployable application lives under `web/`. Run its commands from that directory because aliases and package resolution assume it.

## 6. Receipt scanning

### Accepted intake

`/api/scan` accepts controlled JSON/manual-line requests for tests and demos, or multipart image upload for the real path. Images are limited to 10 MB, with a small multipart allowance. The accepted families are JPEG, PNG, HEIC, and HEIF, and server validation checks both declared MIME type and file magic bytes.

Manual lines are not proof that live OCR works. A real production claim requires an actual image through the browser path.

### OCR execution gates

Google Vision execution requires a configured `GOOGLE_CLOUD_VISION_API_KEY` and an explicit OCR enable flag. Production tests require an additional production opt-in. Name-only OCR rows are even more restricted: they require the name-only feed flag and both guarded runtime-candidate flags.

These gates intentionally allow UI/API work without silently broadening customer-facing identity claims.

### Parsing and store context

Google Vision returns text and layout information. The parser forms conservative receipt rows with codes, names, quantities, prices, and diagnostic evidence. Sanitized receipt-header tokens may establish supported chain context. The current code recognizes selected chains including Shufersal, Rami Levy, Carrefour, Osher Ad, and Tiv Taam; otherwise submitted store context remains authoritative.

Store context matters because a short or private code is not globally trustworthy.

### Privacy and debug boundary

- Receipt images are not intentionally persisted.
- Scan sessions store response text/data and expire after roughly 30 minutes.
- Application reads reject expired sessions, but no repository-proven scheduler calls the global purge function. Until external maintenance is verified, expired unrequested rows may remain physically stored after they become unreadable.
- The browser keeps the selected `File` in in-memory Zustand state through chat/share until reset, replacement, or reload.
- Never log images, raw OCR payloads, raw receipt text, prompts, secrets, or complete request bodies.
- Production blocks response `debugTrace` at the server boundary and disables client debug logging.
- Local diagnostics may be enabled deliberately, but diagnostic output is still sensitive.
- Stable server error markers remain useful in Railway: `[api/scan]`, `[api/chat-step]`, and `[api/share]`.

### Known upload gap

The security design calls for rotation and metadata stripping before OCR. Current code validates bytes but sends the original buffer to Google Vision; no verified `sharp`/EXIF-stripping step exists. Treat metadata stripping as an unresolved implementation gap, not as a current privacy guarantee.

### Request protection boundary

The scan/chat/share APIs are intentionally anonymous. They use endpoint-specific
rate limits; production should use Redis-backed shared buckets, while local/test
may use process memory. Redis backend errors fail closed with 429.

`web/src/proxy.ts` enforces the configured public-host set and can require an
`EDGE_REQUEST_SECRET`; when that secret is absent, that extra gate is absent.
There is no separately implemented login, Origin check, or CSRF token on these
routes. Security headers and an enforcing CSP are configured in Next.js, but CSP
still permits selected external/inline behavior. Treat host, edge-secret,
forwarded-IP, and Meta Pixel behavior as environment-dependent and verify the
real browser/network path when it matters.

### VLM boundary

OpenAI/VLM receipt extraction exists only under `web/experiments/` and replay/validation tooling. It is not connected to `/api/scan`, cannot establish customer-facing identity, and does not write runtime catalog truth. `OPENAI_API_KEY` is not required for the normal application path.

## 7. Product identity and matching

### Data layers

Do not collapse these tables or concepts:

| Layer | Purpose |
| --- | --- |
| `import_snapshots` / staging tables | Provenance and raw import evidence. |
| `source_products` | A chain/source-specific item code and name. |
| `canonical_products` | Cross-source product identity. |
| `product_aliases` | Explicitly reviewed source/name-to-canonical evidence. |
| `store_prices` / effective prices | Store-specific official price evidence. |
| `store_comparison_exclusions` | Rows that cannot support customer-facing comparison, including scoped Eilat exclusions. |
| `product_match_candidates` | Review queue; not customer-facing runtime truth. |
| `insights` | Editorial explanations, separate from identity and price. |
| `scan_sessions` | Short-lived response/session state, not receipt-image storage. |

Receipt-source coverage may be broad while comparison-price sources stay narrow and approved. Finding a product on a receipt does not authorize comparing it against every observed catalog price.

### Runtime decision ladder

The matcher uses the following precedence:

1. Reject an invalid barcode-shaped code.
2. Exact global source code/barcode, including safe UPC-A/EAN-13 equivalence.
3. For a chain-private miss, an already materialized, chain-scoped short-code candidate.
4. Reject composite/slash-option receipt rows that cannot identify one product.
5. Exact active alias compatible with receipt code and chain context.
6. Guarded runtime candidate scoring only when both explicit runtime flags are enabled.
7. Canonical-identity lookup for diagnostics only.
8. Otherwise return unmatched with a specific reason.

Ambiguous codes, aliases, short-code candidates, candidate scores, and canonical results all fail closed. Generic name matching is not a broad database search, and name fallback is normally denied when a receipt code is present.

The guarded scorer evaluates token overlap, package, percentage, brand/manufacturer, score threshold, and ambiguity margin. It cannot persist an alias or change the database. Broad fuzzy matching remains off.

The separately named canonical identity index is easy to misunderstand: the catalog's canonical layer is real runtime architecture, but the index-based matcher is diagnostic-only. Even a result labeled `active_runtime` by that diagnostic does not become a customer-facing card.

### Price and savings eligibility

A safely identified product is still not enough. A savings card requires:

- an eligible comparison row;
- a non-null official price and snapshot date;
- no active comparison exclusion;
- acceptable promotion state;
- trustworthy positive quantity/unit-price evidence;
- line-total agreement within the matcher tolerance;
- a comparison unit price that is strictly lower than the receipt unit price.

Explicit multiplier or column ambiguity blocks the claim. Safe promotions apply only when the receipt quantity meets the promotion minimum. “Located but not cheaper” remains distinct from “unmatched.”

For accepted rows:

```text
fair line price = selected comparison unit price × receipt quantity
savings = max(0, receipt line total − fair line price)
```

The summary totals cover safely matched cheaper products. `receiptPaidTotal` separately preserves broader receipt-spend context. Current runtime selection uses the latest row per store/source but has no maximum-age cutoff; stale-price health is therefore an unresolved operational concern.

### Editorial insight attachment

Insights run after product and price matching. Current precedence is:

1. exact global barcode;
2. exact canonical product;
3. broad product-family match.

Equal-priority ambiguity produces no insight. `exact_only` insights cannot broad-match, and brand/family conflicts are rejected. A failure to load an insight should leave the safe price result intact with no editorial attachment.

Generated insight CSV/JSONL, candidate reports, audit packets, and `product_match_candidates` are review-only. They become runtime truth only after the relevant human/evaluator gate and explicit database activation. Repository artifacts do not prove production database state.

### Import and mutation safety

- Official files move through provenance/staging and collision reports before accepted writes.
- Many commands named `db:import:*` write by default; inspect the script and flags first.
- Full-chain import defaults to dry-run and requires an explicit write flag, but do not assume every importer behaves that way.
- Active alias promotion is an explicit, evaluator-gated operation.
- The legacy chain-short-code materializer truncates its candidate table and does not cover every chain. Do not run it blindly on a combined database.
- Semantic-pointer promotion is a real operator mutation with hashes, quarantine, human attestation, live-session, backup, and transaction gates. Candidate generation/review is not promotion.

## 8. Repository map

| Path | Role |
| --- | --- |
| `web/src/app/` | UI routes and API handlers. |
| `web/src/app/api/scan/route.ts` | End-to-end scan orchestration. |
| `web/src/lib/server/scan-request.ts` | Request and upload validation. |
| `web/src/lib/server/ocr/` | Google Vision adapter and Hebrew receipt parsing. |
| `web/src/lib/server/mvp-catalog-repository.ts` | Targeted catalog, price, alias, and insight queries. |
| `web/src/lib/backend/runtime-matcher.ts` | Fail-closed match, eligibility, and savings logic. |
| `web/src/lib/product-identity/` | Code classification, guarded candidates, and diagnostic identity tooling. |
| `web/src/lib/product-insights/` | Insight matching and review contracts. |
| `web/db/migrations/` | Tracked schema migrations `001` through `009`. |
| `web/scripts/db/` | Import, report, migration, and verification operators. Read before running. |
| `web/scripts/product-insights/` | Insight generation, review, smoke, and promotion operators. |
| `docs/architecture/` | Normative design and historical implementation guidance. |
| `docs/data/` | Dated evidence, import reports, and review artifacts. |
| `docs/plans/` and `.omx/plans/` | Plans; many are historical or local-only. |
| `docs/STATUS.md` | Dated dashboard, not self-updating truth. |

## 9. Local development

### Prerequisites

The old machine was verified with Node `22.21.1`, pnpm `10.33.4`, Corepack `0.34.0`, PostgreSQL `14.19`, and Railway CLI `5.15.0`. Railway currently builds with Node 22 and the pinned pnpm version. Use Node 22 unless the repository deliberately introduces a stronger pin.

There is no Docker/Compose or containerized local database contract. Local catalog work uses Homebrew PostgreSQL.

### Install and run

```bash
git clone git@github.com:ohadstoller/meital-prices-buster.git
cd meital-prices-buster/web

corepack enable
corepack prepare pnpm@10.33.4 --activate
pnpm install --frozen-lockfile
cp .env.example .env.local
NEXT_PUBLIC_ENABLE_MOCKS=true pnpm dev
```

Open `http://localhost:3000`.

That command starts a usable UI/mock scan flow. It does not exercise OCR,
PostgreSQL, or real matching. For DB-backed work, stop the server, set mocks to
false, configure an explicit local `DATABASE_URL`, and start it again.

`web/.env.example` documents common variables but is not a complete production inventory. The handoff branch deliberately leaves `DATABASE_URL` blank because there is no portable full-catalog default. The local E2E helper still contains a historical fallback database name, so pass an explicit local URL; never copy a production URL into a reset-capable workflow.

Useful modes:

- `NEXT_PUBLIC_ENABLE_MOCKS=true`: UI/local mock flow.
- `NEXT_PUBLIC_ENABLE_MOCKS=false` plus `DATABASE_URL`: DB-backed API flow.
- Google Vision and runtime-candidate gates: controlled diagnostics only unless the production path was explicitly reviewed.

Keep `.env.local` and `.secrets/` out of Git. Verify presence, not values, when reporting configuration.

#### Configuration inventory (names only)

The active runtime reads more than the minimal `.env.example`. Treat current
source plus a presence-only Railway inventory as the configuration contract.
Never print the raw Railway variable payload.

- Database/TLS: `DATABASE_URL`, `TEST_DATABASE_URL`, `DATABASE_SSL`,
  `DATABASE_SSL_CA`, `DATABASE_SSL_INSECURE`, `PGSSLMODE`.
- OCR: `GOOGLE_CLOUD_VISION_API_KEY`, `ENABLE_TEST_ONLY_GOOGLE_VISION_OCR`,
  `GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS`.
- Matching/diagnostics: `ENABLE_CHAIN_SHORT_CODE_MATCHING`,
  `RUNTIME_CANDIDATE_MATCHING_ENABLED`,
  `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED`,
  `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED`,
  `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED`, and
  `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED`.
- Rate limiting: `REDIS_URL`, `RATE_LIMIT_BACKEND`,
  `RATE_LIMIT_BUCKET_TTL_MS`, `RATE_LIMIT_MAX_BUCKETS`, and the
  `RATE_LIMIT_SCAN_*`, `RATE_LIMIT_CHAT_*`, and `RATE_LIMIT_SHARE_*` controls.
- Edge/browser: `ALLOWED_PUBLIC_HOSTS`, `EDGE_REQUEST_SECRET`,
  `NEXT_PUBLIC_ENABLE_MOCKS`, and `NEXT_PUBLIC_META_PIXEL_ID`.
- Experiment/future-only: `OPENAI_API_KEY`, `OPENAI_VLM_MODEL`,
  `ANTHROPIC_API_KEY`, and `NEXT_PUBLIC_SENTRY_DSN`. Do not infer a live
  integration merely because a placeholder exists.

### Standard checks

Run from `web/`:

```bash
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

For browser tests:

```bash
pnpm exec playwright install chromium
pnpm exec playwright test --config=playwright.config.ts
```

Start with tests nearest the changed code, then widen. Test counts change; do not copy an old count into a completion claim.

### Local database setup and safety

A schema-only test database can be built with:

```bash
createdb meital_portability_test
export TEST_DATABASE_URL=postgresql:///meital_portability_test
pnpm db:migrate
pnpm db:status
pnpm db:verify
pnpm db:seed:mvp-proof-scope -- --dry-run
```

Important caveats:

- `db:reset:test` drops/recreates the public schema. It requires `TEST_DATABASE_URL` and a test/explicit reset gate. Never point it at production.
- The migration runner prefers `TEST_DATABASE_URL` when present. Always print/check the target identity without exposing credentials.
- `db:status` may create the migration ledger if it is missing, so it is not strictly read-only on a new database.
- `db:verify` uses temporary inserts and rolls them back; it is non-persistent but not literally read-only.
- A schema/seed database is enough for tests, not for the full local catalog/insight workflow.

## 10. Railway production

### Topology verified on 2026-08-04

| Resource | Value |
| --- | --- |
| Project | `Meital` — `428884af-5dee-475e-ad1b-a258aa3add80` |
| Environment | `production` — `fafab17d-556b-4e30-9fae-2afccc140c1a` |
| Web service | `ba0564ce-d5dd-4055-9fa6-b746003fabe5` |
| Postgres | `dc03b052-9a18-4865-ae96-71a15e528029` |
| Redis | `9e7d097c-56bd-4ef9-ad2d-ff7dd45f299c` |
| Public domain | `https://fuckda.store` |
| Source | GitHub `ohadstoller/meital-prices-buster`, branch `main`, root `/web` |
| Build/runtime | Railpack, Node 22, pnpm `10.33.4`, one `sfo` replica |

The old generated `web-production-f564a.up.railway.app` URL returned 404 at this audit. Use the custom domain.

No tracked `railway.toml`, Dockerfile, Procfile, or Nixpacks file defines the live service. Source binding, root directory, region, replica count, and several runtime settings live in Railway and must be rechecked there.

The latest verified deployment at the snapshot was:

- commit `0e39499075155bdd8aae227b2ef982dd4353a304` on `main`;
- deployment `1960afa8-372d-4cbf-84eb-560a5308eba0`;
- Railway state `SUCCESS`, instance `RUNNING`;
- `/api/version` matched both identifiers exactly;
- `/api/health` reported database configured/reachable/schema-ready/required-tables-ready/seed-ready, with no missing tables.

Counts at that moment were 2 chains, 455 stores, 77,960 canonical products, 40,997 source products, and 2,290,143 store prices. These are dated observations, not constants.

All tracked migrations `001`–`009` were present in production with matching checksums. Production also retained one legacy ledger entry not present in the current repository. Do not rewrite migration history to make the ledger look cleaner.

### First-time Railway setup on a new computer

```bash
brew install railway
railway login
railway link \
  --project 428884af-5dee-475e-ad1b-a258aa3add80 \
  --environment production \
  --service web
railway status --json
```

Authentication may expire with `invalid_grant`; run `railway login` again. Keep tokens in a password manager or environment manager, never in Git or chat output.

### Normal release ladder

The normal release is a reviewed commit merged/pushed to `main`; Railway deploys from that source. `railway up` is an explicit fallback, not the default path.

1. Work in a clean, correctly based worktree.
2. Run targeted tests, typecheck, lint, wider tests, and build as appropriate.
3. Review the exact diff and Git ancestry.
4. Commit and push the intended branch; merge the reviewed result to `main`.
5. Record `git rev-parse origin/main`.
6. Poll Railway until the deployment for that exact SHA is `SUCCESS` and running.
7. Read `/api/version` and require the exact commit and deployment ID.
8. Read `/api/health` and inspect every nested database readiness field.
9. Exercise the real mobile flow: landing → image scan → results/chat → share.
10. Inspect browser console and bounded Railway application/HTTP logs for that flow.

Public identity/readiness checks:

```bash
curl -fsS https://fuckda.store/api/version | jq
curl -fsS https://fuckda.store/api/health | jq
```

`/api/health` currently returns HTTP 200 and top-level `status: "ok"` even when nested readiness could fail. Require:

- `database.configured`
- `database.reachable`
- `database.schemaReady`
- `database.requiredTablesReady`
- `database.seedReady`
- an empty missing-table list

A successful Railway deployment is not enough: no Railway healthcheck path was configured at the snapshot, and Railway source deployment was not proven to wait for CI checks.

After an authorized deployment, the live smoke can be run explicitly:

```bash
MEITAL_EXPECTED_DEPLOY_COMMIT_SHA="$(git rev-parse origin/main)" \
  pnpm --dir web smoke:live -- \
  --base-url https://fuckda.store
```

Add browser and controlled receipt arguments only when appropriate. This smoke performs POST requests and creates ephemeral production scan/chat/share data; it is not a read-only check.

For rollback, use the Railway dashboard or a currently verified API/CLI path. The installed CLI's `railway redeploy` redeploys the latest service deployment; it does not accept an arbitrary historical deployment ID.

## 11. Logs and incident review

### Safety first

- Keep every log query bounded with `--since` or `--lines`.
- Never paste raw environment-variable output into Codex, an issue, or a report.
- Never log or share receipt images, raw OCR content, request bodies, prompts, database URLs, API keys, cookies, or tokens.
- Filter secrets by preventing collection, not by hoping to redact later.
- Client console cleanliness must be checked after the scan/results/chat/share path, not only on the landing page.

### Operator setup and bounded commands

When the repository-local Railway skill is installed, keep its caller tag:

```bash
export RAILWAY_CALLER='skill:use-railway@1.2.1'

railway status --json

railway deployment list \
  --service web \
  --environment production \
  --limit 10 \
  --json

railway logs \
  --service web \
  --environment production \
  --latest \
  --lines 200 \
  --json

railway logs \
  --service web \
  --environment production \
  --build \
  --latest \
  --lines 400 \
  --json

railway logs \
  --service web \
  --environment production \
  --since 1h \
  --lines 400 \
  --filter '(@level:error OR @level:warn)' \
  --json

railway logs \
  --service web \
  --environment production \
  --http \
  --status '>=400' \
  --since 1h \
  --lines 200 \
  --json

railway metrics \
  --service web \
  --environment production \
  --since 1h \
  --json
```

If variable inventory is necessary, return names/presence only. Do not print raw `railway variable list --json`; it can expose values.

The actual current observability surface is Railway build/deploy logs, server console markers, HTTP logs, metrics, `/api/version`, `/api/health`, and browser-console inspection. Older docs mentioning pino, Umami, or Sentry describe target/future state unless current dependencies and live configuration prove otherwise.

### Scan investigation sequence

When a receipt yields no or few results, follow the funnel instead of jumping straight to fuzzy matching:

1. Did the browser send `receiptImage` and receive the expected response shape?
2. Was OCR execution configured and allowed?
3. Did Vision return usable tokens/layout?
4. Did the parser produce plausible conservative rows?
5. Was trusted chain context detected or supplied?
6. Did exact source-code/barcode lookup retrieve a unique canonical?
7. Did a private/short code have sufficient chain evidence?
8. Was an alias active, exact, compatible, and unambiguous?
9. Was the identity matched but comparison evidence missing/ineligible/not cheaper?
10. Did quantity or unit-price ambiguity block the claim?
11. Did insight loading fail independently after a safe price match?

Preserve reason codes and stage counts. Do not “fix” a funnel bottleneck by enabling broad name/fuzzy matching. Expand reviewed identity coverage or comparison evidence at the correct boundary.

## 12. Switching computers

### The important answer

**A Git pull is necessary, but it is not sufficient for the current machine.** GitHub preserves only pushed Git objects. It does not preserve dirty worktrees, untracked files, stashes unless bundled, ignored receipts/datasets, local PostgreSQL databases, secret files, browser sessions, Railway/Cloudflare authentication, Codex memory, or local `.omx` plans.

Treat the move as four transfers:

1. tracked and unpushed Git history;
2. reviewed local files and artifacts;
3. database/data state;
4. credentials and tool context.

### Migration snapshot captured on 2026-08-04

Refresh this before the actual move; it will drift.

- Active checkout `codex/semantic-pointer-v2-fish` at `de19d939…` was 4 commits ahead of its remote and 7 ahead/3 behind `origin/main`.
- It had 3 modified tracked files and 108 untracked files totaling more than 250 MB. One modified package script depended on an untracked exporter.
- Four branch tips contained commits not reachable from any remote:
  - `codex/semantic-pointer-v2-fish` — 4 commits;
  - `codex/openisraeli-product-matching-poc` — 10 commits;
  - `codex/small-ui-fixes` — 2 commits;
  - `scan-fix-not-finding-prices` — 3 commits.
- There were 8 dirty worktrees, 3 stashes, and one stale/prunable temporary worktree entry.
- Clean `main` and `origin/main` both matched the deployed `0e394990…` commit.
- Local PostgreSQL included roughly 30 GB `meital_combined_top10_local_20260629`, 25 GB `meital_combined_tiv_taam_local_20260628`, and 498 MB `prices_buster`.
- Ignored local assets included a 2.7 GB Kaggle archive, substantial generated/audit outputs, raw receipts, official-source caches, local reports/dumps, `.env.local`, `.secrets/`, the founding PDF, and local `.omx` context.
- The large databases contain historical ledger state and source data that cannot currently be reproduced byte-for-byte from the tracked repository alone.

The July semantic-pointer artifacts also need chronology labels: the narrow change merged to `main` suppressed 70 reviewed pointer pairs. Local/untracked artifacts discussing 178 suppressions are experimental/earlier evidence and do not prove production state.

### Before leaving the old computer

#### 1. Inventory and preserve Git

```bash
git fetch --all --prune
git status --short --branch
git branch -vv
git worktree list --porcelain
git stash list
git fsck --unreachable --no-reflogs
```

Create a secure all-refs bundle so local branches and stashes survive independently of GitHub:

```bash
git bundle create /absolute/secure-transfer/meital-all-refs.bundle --all
git bundle verify /absolute/secure-transfer/meital-all-refs.bundle
git bundle list-heads /absolute/secure-transfer/meital-all-refs.bundle
```

A bundle does **not** include dirty or untracked working-tree files. For every dirty worktree:

- classify the changes;
- commit safe source/evidence to an appropriately named temporary branch, or make a patch;
- archive only reviewed untracked files needed for continuity;
- record which branch and base each worktree used;
- do not blanket-copy `node_modules`, `.next`, `.secrets`, raw receipts, or databases into Git.

Push deliberate preservation branches when safe. The bundle remains the fallback for refs that should not be published.

#### 2. Preserve the important databases

Create custom-format dumps on encrypted external storage:

```bash
pg_dump -Fc \
  -d meital_combined_top10_local_20260629 \
  -f /absolute/secure-transfer/meital_combined_top10_local_20260629.dump

pg_dump -Fc \
  -d meital_combined_tiv_taam_local_20260628 \
  -f /absolute/secure-transfer/meital_combined_tiv_taam_local_20260628.dump

pg_restore --list \
  /absolute/secure-transfer/meital_combined_top10_local_20260629.dump >/dev/null

pg_restore --list \
  /absolute/secure-transfer/meital_combined_tiv_taam_local_20260628.dump >/dev/null
```

Also decide whether the smaller `prices_buster` DB is still needed. Record PostgreSQL major version, database sizes, migration ledgers, relevant row-count/readiness reports, and dump checksums.

#### 3. Select ignored assets

Transfer only what is still needed:

- approved raw receipt fixtures, under controlled private storage;
- official catalog source archives/caches that cannot be reacquired reliably;
- the Kaggle archive if the local catalog lineage still depends on it;
- reviewed/generated audit artifacts that cannot be regenerated without the local DB;
- the founding PDF if historical product work still needs it;
- any local `.omx` plan/context needed for unfinished work.

Use encrypted storage and verify every large file:

```bash
shasum -a 256 /absolute/secure-transfer/<file>
```

Do not copy build caches. `node_modules`, `.next`, general `tmp/`, and reproducible outputs should be rebuilt.

#### 4. Transfer credentials and access separately

Use a password manager or encrypted secret manager for values. The likely access inventory is:

- GitHub private-repository access and SSH key;
- Railway login/token and project membership;
- Cloudflare account access for DNS/WAF work;
- database URLs/TLS material for each authorized environment;
- Google Vision key for real OCR;
- Redis URL for shared rate limiting;
- OpenAI key only for local VLM experiments;
- optional/future Sentry, Anthropic, and related credentials.

Transfer values outside Git and outside this document. A presence-only configuration report is enough for handoff.

### On the new computer

#### 1. Clone and verify source

```bash
git clone git@github.com:ohadstoller/meital-prices-buster.git
cd meital-prices-buster
git fetch --all --prune
git switch main
git status --short --branch
git log -1 --decorate --oneline
```

If preservation refs were not pushed, fetch them from the verified bundle into deliberately named local refs. Do not overwrite new-clone branches blindly.

For example, inspect first, then import old local branches into a non-overwriting
namespace:

```bash
git bundle verify /absolute/secure-transfer/meital-all-refs.bundle
git bundle list-heads /absolute/secure-transfer/meital-all-refs.bundle

git fetch /absolute/secure-transfer/meital-all-refs.bundle \
  'refs/heads/*:refs/remotes/old-machine/*'

# Only if `git bundle list-heads` showed refs/stash:
git fetch /absolute/secure-transfer/meital-all-refs.bundle \
  'refs/stash:refs/old-machine/stash'
```

Inspect `refs/remotes/old-machine/*` and create a normal local branch only for
work that should be resumed.

#### 2. Install the toolchain

```bash
brew install node@22 postgresql@14 railway
export PATH="$(brew --prefix node@22)/bin:$PATH"
node --version  # require v22.x before continuing
corepack enable
corepack prepare pnpm@10.33.4 --activate

cd web
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

Install/update any optional Codex/Railway skills on the new machine; `.agents/`, `.codex/`, and `skills-lock.json` are intentionally not part of the repository clone.

#### 3. Restore secrets without displaying them

Create `web/.env.local` from `.env.example`, fill only the authorized lanes, and confirm it remains ignored:

```bash
git check-ignore -v web/.env.local
```

Do not paste the file or its values into Codex. Report only which required keys are present or missing.

#### 4. Restore or rebuild local databases

For a restored dump:

```bash
createdb meital_combined_top10_local_20260629
pg_restore \
  --no-owner \
  --dbname meital_combined_top10_local_20260629 \
  /absolute/secure-transfer/meital_combined_top10_local_20260629.dump
```

Then, from `web/`, point `DATABASE_URL` at the explicit local database and run the appropriate status/verification/smoke checks. Remember that some checks are not strictly read-only; inspect them first.

A fresh schema-only database can support development/tests, but it does not recreate the full 25–30 GB catalog/insight environment.

#### 5. Verify the new environment

```bash
cd web
node --version
pnpm --version
psql --version

pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
pnpm exec playwright test --config=playwright.config.ts
```

Then verify Railway login/link, production identity, nested health, and a controlled browser flow. Keep local bootstrap evidence separate from production evidence.

### What must never be committed

- `.env.local`, `.secrets/`, API keys, OAuth client secrets, tokens, database URLs with credentials.
- Raw customer receipts or OCR payloads.
- Database dumps.
- Large licensed/private source archives unless their storage and license were explicitly approved.
- Browser profiles/sessions.
- Local Codex memory or transcripts containing sensitive data.

## 13. Known gaps and documentation drift

Recheck these rather than inheriting optimistic prose:

- The live custom domain is `fuckda.store`; the old Railway-generated URL is dead.
- Several architecture files predate Next.js 16, the one-product reveal, and current share rendering.
- Some docs name multipart field `image`; runtime expects `receiptImage`.
- EXIF stripping is designed but not implemented.
- Expired scan sessions become unreadable after their TTL, but a scheduled global physical purge is not proven in the repository.
- pino, Umami, and Sentry are not the verified current production observability stack.
- `/api/health` has no stale-price age gate and returns top-level/HTTP success regardless of nested readiness.
- Railway had no configured healthcheck path and no proven CI check-suite gate at the latest audit.
- Backups, point-in-time recovery, and restore readiness were not confirmed from current Railway evidence.
- The local E2E helper retains a historical fallback database name; always pass an explicit target. The environment example is intentionally blank.
- Production settings are partly Railway-side and cannot be reconstructed from Git alone.
- The founding PDF, local `.omx` plans, agent skills, generated audits, and several important data sources are ignored.
- Current production database state cannot be inferred from generated pointer artifacts.
- Current source selection has no runtime maximum price-age cutoff.
- Customer-facing broad receipt support remains an identity-coverage problem; enabling broad fuzzy matching is not the solution.

Repair a stale doc when it is clearly in scope. Otherwise state the conflict and cite the stronger evidence.

## 14. Prompt for the first Codex task on the new computer

Use this as a starting message after cloning and restoring the intended local state:

> Read `AGENTS.md` and `INSTRUCTIONS.md` completely, then inspect `git status --short --branch`, `git worktree list`, `git branch -vv`, `docs/STATUS.md`, and `docs/PLAN_INDEX.md`. Do not modify or deploy anything yet. Report (1) which Git/local-data state is present versus missing, (2) the current source-of-truth hierarchy for the requested work, (3) the relevant fail-closed safety boundaries, and (4) the smallest verification plan. For any production claim, verify the exact Railway deployment through `/api/version`, all nested `/api/health` fields, and bounded logs. Never display secret values or raw receipt data.

After that orientation, give the new agent the specific task and explicitly say whether it is read-only, local implementation, release preparation, or an authorized production operation.

## 15. Keeping this guide trustworthy

Update the stable sections when product or architecture contracts change. Refresh dated snapshots only after direct verification. At minimum, recheck after a production release or computer migration:

- production URL, project/service IDs, source branch/root, and build/runtime;
- deployed commit and `/api/version` identity;
- every nested `/api/health` field;
- migrations and important data counts;
- logging/debug boundaries;
- active local branches, worktrees, stashes, databases, and ignored assets;
- known implementation-vs-documentation gaps.

Do not turn this guide into a changelog. Put detailed dated evidence under `docs/data/` or the relevant plan/status file, then keep a concise pointer and verified boundary here.

## 16. Further reading

- [`docs/meital-2.0-project-spec.md`](./docs/meital-2.0-project-spec.md) — agreed product scope and history.
- [`docs/architecture/00-overview.md`](./docs/architecture/00-overview.md) — architectural principles.
- [`docs/architecture/02-data-model.md`](./docs/architecture/02-data-model.md) — data model.
- [`docs/architecture/07-data-pipeline.md`](./docs/architecture/07-data-pipeline.md) — import and trust boundaries.
- [`docs/backend-ocr-matching-consultant-short-brief-he-2026-06-22.md`](./docs/backend-ocr-matching-consultant-short-brief-he-2026-06-22.md) — concise Hebrew OCR/matching explanation.
- [`docs/meital-mvp-consultant-summary-2026-06-21.md`](./docs/meital-mvp-consultant-summary-2026-06-21.md) — concise MVP architecture summary.
- [`docs/architecture/04-infra-railway.md`](./docs/architecture/04-infra-railway.md) — detailed but partly dated Railway runbook; reconcile with this guide and live state.
- [`docs/STATUS.md`](./docs/STATUS.md) — dated status.
- [`docs/PLAN_INDEX.md`](./docs/PLAN_INDEX.md) — plan taxonomy.
- [`docs/data/INDEX.md`](./docs/data/INDEX.md) — evidence index.
