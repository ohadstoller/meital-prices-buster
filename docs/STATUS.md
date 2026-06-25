# Meital 2.0 - Current Status

This file is the short operational dashboard. The previous long chronology is
preserved at [`archive/status-history-2026-06-23.md`](./archive/status-history-2026-06-23.md).
For evidence lookup, start with [`data/INDEX.md`](./data/INDEX.md). For active
planning context, start with [`PLAN_INDEX.md`](./PLAN_INDEX.md).

- **Last edited:** 2026-06-25
- **Current fact horizon:** cited local evidence through 2026-06-25; no new
  Railway deploy or production DB write is implied by this update.
- **Plan source of truth:** [`architecture/00-overview.md`](./architecture/00-overview.md)
  plus the active plan index above.
- **Live URL:** https://web-production-f564a.up.railway.app
- **Railway model:** client-owned `Meital` project, `web` service rooted at
  `/web`, source target `main`, managed Postgres.

## Current Planning Note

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
6. **Launch hardening:** UAT, production smoke, custom domain, Umami/Sentry,
   spend caps, CSP report-only, and HEIC fallback remain launch-readiness work.
7. **Destructive test DB:** configure a separate non-production
   `TEST_DATABASE_URL` before reset-style DB tests or importer reset tests.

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
5. For launch readiness, keep infrastructure/docs updates tied to verified
   deployment, DB, and smoke evidence.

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
