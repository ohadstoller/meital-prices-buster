# Meital 2.0 - Current Status

This file is the short operational dashboard. The previous long chronology is
preserved at [`archive/status-history-2026-06-23.md`](./archive/status-history-2026-06-23.md).
For evidence lookup, start with [`data/INDEX.md`](./data/INDEX.md). For active
planning context, start with [`PLAN_INDEX.md`](./PLAN_INDEX.md).

- **Last edited:** 2026-07-13
- **Current fact horizon:** cited local and Railway evidence through 2026-07-13;
  the frozen-fish semantic-v2 pilot is promoted and post-migration verified.
- **Plan source of truth:** [`architecture/00-overview.md`](./architecture/00-overview.md)
  plus the active plan index above.
- **Live URL:** https://fuckda.store
- **Railway fallback URL:** https://web-production-f564a.up.railway.app
- **Railway model:** client-owned `Meital` project, `web` service rooted at
  `/web`, source target `main`, managed Postgres, managed Redis.

## Current Planning Note

The `frozen_fish / דג קפוא` semantic-pointer-v2 pilot is complete in production.
It fixes the `דג` inside `דגנים` class by requiring field-aware canonical fish
identity plus frozen-state evidence, while source aliases can corroborate or veto
but cannot create category truth. Start at
[`data/insight-pointer-semantic-v2-2026-07-12/README.md`](./data/insight-pointer-semantic-v2-2026-07-12/README.md).
Production readback reports `0` active frozen-fish v1 rows, `106` active v2 rows,
`0` active v1/v2 overlap, and `0` unexpired affected sessions. Candidate rows match
the approved packet, unrelated active inventory is unchanged, and bound artifacts
remain stable. Backup table
`insights_semantic_v2_backup_20260713t111810791z_5ae64570` contains `1,187` rows;
the fresh verification was `--verify-only` and performed no write.

The current live app remains Railway deployment
`1e6c9931-0584-45b0-ac86-ca1d721cb015` at commit
`c60163df7299d6d8f97da0f9a8831e9337105306`. Fresh production scan, persisted
session, all chat pages, and PNG share proof passed for six products: only true
frozen fish and the unrelated chocolate control received insights; frozen chicken,
salmon cat food, fish seasoning, and three-grain cereal did not. The 430x932 browser
flow showed all six products, exactly two insight paragraphs, the final summary,
and zero console warnings/errors.

No other Inside Category pointer has been migrated. The remaining `51` pointers
are still v1: `29` are the current high-signal batch scope and `22` are
`medium_signal`, which is a prioritization label rather than a safety verdict. T0
of the generalized rollout is in progress and must not merge to `main` or deploy;
T1 will branch from the exact immutable non-`main` T0 closeout commit C only after
schemas, model calibration, follow-up review, the B-E-C push sequence, exact-C
evidence verification, and no-Railway-deploy proof close.

After the AI engineer consultation and review of the external
`product-matching-logic` repo, we captured a local-first Shufersal experiment
plan focused on broad official Shufersal data expansion, local Postgres proof,
tokenizer/match-key adoption, offline candidate analysis, and fail-closed
promotion rules. See
[`plans/shufersal-local-product-matching-poc-2026-06-24.md`](./plans/shufersal-local-product-matching-poc-2026-06-24.md).
This note is a pointer only and does not change the current blockers,
production readiness state, or Railway data scope.

The Rami Levy full-catalog local import plan was implemented locally on
2026-06-25 and then merged into a combined Shufersal plus Rami Levy local
operational-catalog candidate database:
`postgresql:///meital_combined_catalog_local_20260625`. Evidence starts at
[`data/combined-catalog-local-materialization-2026-06-25.md`](./data/combined-catalog-local-materialization-2026-06-25.md).
This is a local Postgres proof only; it does not change Railway production data
or customer-facing savings eligibility.

The Osher Ad operational import plan was implemented locally on 2026-06-27 in
`postgresql:///meital_combined_osher_ad_local_20260627`. Evidence starts at
[`data/osher-ad-local-operational-import-2026-06-27.md`](./data/osher-ad-local-operational-import-2026-06-27.md).
This is also local-only; it does not change Railway production data or
customer-facing savings eligibility.

The Tiv Taam operational import plan was implemented locally on 2026-06-28 in
`postgresql:///meital_combined_tiv_taam_local_20260628`. Evidence starts at
[`data/tiv-taam-local-operational-import-2026-06-28.md`](./data/tiv-taam-local-operational-import-2026-06-28.md).
This is local-only; it does not change Railway production data or
customer-facing savings eligibility.

The Kaggle full-supermarket top-10 import work was implemented locally on
2026-06-30 in `postgresql:///meital_combined_top10_local_20260629`, after
cleaning superseded local Postgres DBs and generated `tmp/` artifacts. Evidence
starts at
[`data/kaggle-top10-local-operational-import-2026-06-30.md`](./data/kaggle-top10-local-operational-import-2026-06-30.md).
This adds Yohananof, Mahsanei Hashuk, Victory, and Zol VeGadol to the local
operational DB. It is local-only; it does not change Railway production data or
customer-facing savings eligibility.

The insight pointer expansion was implemented locally on 2026-07-08 in
`postgresql:///meital_combined_top10_local_20260629`. Evidence starts at
[`data/insight-pointer-expanded-2026-07-08/README.md`](./data/insight-pointer-expanded-2026-07-08/README.md).
The local DB now has `19,205` active generated exact-canonical pointer insight
rows across the five proof families plus 30 pasted categories, with `54` stale
generated pointer rows deactivated. This is local-only; it does not change
Railway production data or product/price matching gates.

The same 35-category pointer packet was then regenerated against Railway
production Postgres and imported on 2026-07-09. Production now has `19,205`
active generated exact-canonical pointer insight rows with `0` missing, stale,
or mismatched rows in the post-write verifier. Evidence:
[`data/insight-pointer-railway-production-import-2026-07-09.md`](./data/insight-pointer-railway-production-import-2026-07-09.md).

## Current State

The frontend and full-stack Next.js app are live on Railway. The deployed app
has verified DB-backed manual seed-demo/API behavior with `NEXT_PUBLIC_ENABLE_MOCKS=false`
for the controlled path; this is not a general arbitrary-receipt launch claim.

The latest cited live guarded unknown-market smoke is
[`data/live-guarded-unknown-market-main-merge-smoke-2026-06-21.md`](./data/live-guarded-unknown-market-main-merge-smoke-2026-06-21.md):
`17` OCR rows, `0` customer-facing cheaper cards, `2` located-but-not-cheaper
rows, and `15` true unmatched rows on `main` commit
`6bf1525ab89d5d9252541dbbdf424106c8b09d8e`.

Production Railway Postgres has the expanded selected-store catalog-search
runtime rows materialized, documented in
[`data/selected-store-catalog-search-production-materialization-2026-06-21.md`](./data/selected-store-catalog-search-production-materialization-2026-06-21.md).
Railway authenticated readback was repaired on 2026-06-20 in
[`data/railway-auth-deploy-readback-current-2026-06-20.md`](./data/railway-auth-deploy-readback-current-2026-06-20.md).

The current bounded MVP readiness decision is
`not_ready_blocked_by_identity_alias`, recorded in
[`data/mvp-readiness-decision-2026-06-21.json`](./data/mvp-readiness-decision-2026-06-21.json).
VLM structured intake and canonical identity work are diagnostic-only unless a
future slice explicitly promotes them behind evaluator evidence and feature
flags.

The latest Rami Levy coverage uplift audit remains
[`data/rami-levy-coverage-uplift-audit-2026-06-22.md`](./data/rami-levy-coverage-uplift-audit-2026-06-22.md)
for production-readiness context. A newer local combined-catalog candidate
database, `meital_combined_catalog_local_20260625`, contains both broad
Shufersal and full accepted Rami Levy runtime data: Shufersal has `421` stores,
`36,792` source products, and `2,281,929` store-price rows; Rami Levy has `34`
stores, `4,205` accepted source products, `8,214` store-price rows, and `8,214`
regular effective-price rows. The derived short-code table now has both chain
keys (`97,483` active Shufersal candidates and `11,629` active Rami Levy
candidates). Rami private source codes remain out of `barcode_global` aliases
(`0` private barcode-global aliases). The Rami collision gate blocked `14,122`
codes from runtime truth and kept them staging-only.

The Osher Ad local operational-catalog candidate database,
`meital_combined_osher_ad_local_20260627`, contains the existing combined local
catalog plus Osher Ad runtime rows: `24` Osher stores, `3,142` accepted source
products, `44,631` store-price rows, and `44,631` regular effective-price rows.
The Osher collision gate blocked `7,071` codes from runtime truth, `427` Osher
private source codes remain source-bound, and Osher private codes have `0`
`barcode_global` aliases. PromoFull rows were staged (`69,679` rows) but none
were materialized as safe effective prices.

Final local e2e evidence for that DB is split intentionally. The real Osher
receipt smoke
[`data/osher-ad-real-receipt-ocr-no-match-local-e2e-2026-06-27.json`](./data/osher-ad-real-receipt-ocr-no-match-local-e2e-2026-06-27.json)
passed OCR/browser no-match handling with `7` true unmatched rows and `0`
runtime catalog rows loaded. The combined DB regression smoke
[`data/osher-ad-combined-db-rami-real-receipt-local-e2e-2026-06-27.json`](./data/osher-ad-combined-db-rami-real-receipt-local-e2e-2026-06-27.json)
passed the real receipt upload/chat/share path with `2` customer-facing cheaper
rows, `1` located-not-cheaper row, and browser final path `/share`.

The Tiv Taam local operational-catalog candidate database,
`meital_combined_tiv_taam_local_20260628`, contains the existing combined local
catalog plus Tiv runtime rows: `53` Tiv stores with official metadata, `24,499`
accepted source products, `428,315` store-price rows, and `428,315` regular
effective-price rows. The Tiv collision gate blocked `6,693` codes from runtime
truth, including `4,749` existing-global structured-identity conflicts; `1,240`
Tiv private source codes remain source-bound, and Tiv private codes have `0`
`barcode_global` aliases. `7,667` Tiv global barcodes reuse an existing
cross-chain canonical product. PromoFull rows were staged (`1,298,023` rows)
but none were materialized as safe effective prices.

The Tiv local runtime replay
[`data/tiv-taam-real-receipt-runtime-replay-local-e2e-2026-06-28.json`](./data/tiv-taam-real-receipt-runtime-replay-local-e2e-2026-06-28.json)
passed three real-receipt-derived scan/chat/share replays against the Tiv
combined local DB: `23` input rows, `21` customer-facing cheaper products, `2`
located-not-cheaper rows, and `0` true unmatched rows. No Tiv cheapest products
were found in those receipts. A follow-up fresh Google Vision OCR/browser smoke
of the attached Carrefour receipt
[`data/tiv-taam-carrefour-fresh-ocr-local-e2e-2026-06-28.json`](./data/tiv-taam-carrefour-fresh-ocr-local-e2e-2026-06-28.json)
also passed against the Tiv combined local DB: OCR mode
`google_vision_ocr_code_name_price_lines`, detected total `174.58`, `14`
parsed rows, `11` customer-facing cheaper products, `0` located-not-cheaper
rows, and `3` true unmatched rows. The exact global barcode peer readback
[`data/tiv-taam-carrefour-fresh-ocr-global-peer-readback-2026-06-28.json`](./data/tiv-taam-carrefour-fresh-ocr-global-peer-readback-2026-06-28.json)
found Tiv candidates for `2` of the `5` exact global barcode rows, but Tiv was
cheapest for `0` rows. No Tiv receipt sample was available.

## Active Blockers

1. **Identity/alias safety:** the bounded readiness decision is blocked on
   identity/alias, not on UI wiring alone. The canonical identity diagnostic
   found useful candidates, but most rows remain blocked or review-only.
2. **Intake integration:** structured VLM intake is still diagnostic replay
   tooling. Live `/api/scan` integration must stay behind explicit flags and
   validation.
3. **Source/price coverage:** approved comparison-store prices remain the only
   customer-facing price surface. Broader official identity evidence can help
   lookup diagnostics but does not expand savings claims.
4. **Corpus majority gate:** after the source-backed located-not-cheaper import,
   the corpus still recorded `11` located rows, `35.48%` diagnostic match rate,
   and `8` more located rows needed for the `60%` target.
5. **Rami Levy production promotion:** Rami Levy now exists in a combined local
   Shufersal plus Rami Levy candidate DB, but production promotion is still not
   approved. Store metadata remains placeholder-only (`34` stores with official
   metadata missing), the collision gate blocked `14,122` codes, and
   customer-facing cheaper claims still require evaluator/smoke evidence.
6. **Osher Ad production promotion:** Osher Ad now exists in a local combined
   catalog candidate DB with official store metadata, but production promotion
   is still not approved. All live PromoFull rows stayed unsafe/ambiguous, and
   the available real Osher receipt currently proves fail-closed OCR/no-match
   behavior, not Osher customer-facing savings. Osher short-code or name-based
   candidate retrieval remains disabled until evaluator and receipt evidence
   proves it safe.
7. **Tiv Taam production promotion:** Tiv Taam now exists in a local combined
   catalog candidate DB with official store metadata, but production promotion
   is still not approved. Fresh Carrefour image OCR passed locally against the
   Tiv combined DB, but no Tiv receipt sample was available, all live PromoFull
   rows stayed unsafe/ambiguous, and Tiv short-code matching remains disabled
   until evaluator and receipt evidence proves it safe.
8. **Kaggle top-10 production promotion:** Yohananof, Mahsanei Hashuk, Victory,
   and Zol VeGadol now exist in a local combined top-10 candidate DB, but
   production promotion is still not approved. The four new chains have no
   short-code candidates and no private barcode-global aliases. Mahsanei
   Hashuk Eilat stores `098` and `274` are excluded locally; `096` remains
   review-only.
9. **Launch hardening:** Redis app-level rate limiting and baseline security
   headers are implemented. `fuckda.store` is registered in Cloudflare,
   routed through the proxied apex CNAME/TXT Railway verification records, and
   verified with `https://fuckda.store/api/version` returning the Railway
   production deployment. Cloudflare DDoS protection is active, and a free
   rate-limit rule blocks `/api/scan`, `/api/chat-step`, and `/api/share` after
   `10` requests per `10` seconds per IP. Google Cloud Vision budget evidence
   is captured for the Gmail-owned Meital project. ICANN email verification,
   optional `www` handling, UAT, Umami/Sentry, CSP enforcement, and HEIC
   fallback remain launch-readiness work.
10. **Destructive test DB:** configure a separate non-production
   `TEST_DATABASE_URL` before reset-style DB tests or importer reset tests.
11. **Inside Category semantic-v2 rollout:** the fish pilot is complete, but the
   generalized rollout is not. T0 still needs all eight schemas/validators and
   provenance foundation finalized, fast-model calibration, clear follow-up review,
   a pushed immutable non-`main` baseline, and proof that the append-only evidence
   ref does not deploy Railway. All 51 remaining pointers stay on v1 until their
   applicable reviewed batch and approval gates complete.

## Next Work Queue

1. Decide the product lane after `not_ready_blocked_by_identity_alias`: either a
   constrained diagnostic demo with explicit limitations, or an evaluator-backed
   ambiguity-resolution slice targeting top identity blockers.
2. If continuing VLM intake, integrate diagnostic structured intake behind a
   disabled-by-default flag with cached replay tests and stage counters.
3. If continuing identity work, target ambiguity, quantity/package, variant, and
   percent conflicts. Do not start another broad source-expansion pass from the
   failed identity-only experiment.
4. If continuing Rami Levy coverage, review the blocked collision groups,
   identify an official store metadata source, and run guarded source/price
   decisions against the local full-catalog DB before any production promotion.
5. If continuing Osher Ad promotion, run real Osher receipt examples through the
   scan path, decide whether Osher short-code matching is necessary, and prepare
   production import/rollback evidence before any Railway DB write.
6. If continuing Tiv Taam promotion, run a fresh Tiv receipt through image OCR,
   decide whether Tiv short-code matching is necessary, and prepare production
   import/rollback evidence before any Railway DB write.
7. If continuing the Kaggle top-10 work, run real-receipt/browser smokes
   against `meital_combined_top10_local_20260629`, then prepare a separate
   production-promotion plan with backup, rollback, Railway readback, and live
   smoke. Do not promote directly from the local proof.
8. For launch readiness, keep infrastructure/docs updates tied to verified
   deployment, DB, and smoke evidence.
9. Finish T0 on non-`main` refs without deploying it. Start T1 only from the exact
   pushed closeout commit C after the B-E-C verifier and no-deploy proof pass; after
   the 29 high-signal terms complete, rerun the full audit and obtain explicit human
   risk acceptance or reprioritization for all 22 medium-signal terms.

## Guardrails

- Prefer missing matches over false product or price claims.
- Do not enable broad/default fuzzy matching from diagnostic evidence.
- Do not turn VLM, identity-only source rows, or guarded-name candidates into
  customer-facing savings without evaluator and smoke evidence.
- Do not manually operate product matching one row at a time; human input is for
  policy/examples and calibration.
- Keep approved stores as comparison/source-price stores, not as a restriction
  on which supermarket receipt may be accepted for intake diagnostics.
- Do not run reset/destructive DB commands against client Railway Postgres.

## Maintenance Protocol

When implementation reality changes, update this file with only the current
state, blocker, and next-action delta. Put detailed run logs under `docs/data/`
and add/update the evidence index instead of appending chronology here.
