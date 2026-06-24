# Meital 2.0 - Current Status

This file is the short operational dashboard. The previous long chronology is
preserved at [`archive/status-history-2026-06-23.md`](./archive/status-history-2026-06-23.md).
For evidence lookup, start with [`data/INDEX.md`](./data/INDEX.md). For active
planning context, start with [`PLAN_INDEX.md`](./PLAN_INDEX.md).

- **Last edited:** 2026-06-23
- **Current fact horizon:** cited evidence through 2026-06-22; no new deploy or
  DB write is implied by this cleanup.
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

The latest Rami Levy coverage uplift is documented in
[`data/rami-levy-coverage-uplift-audit-2026-06-22.md`](./data/rami-levy-coverage-uplift-audit-2026-06-22.md).
It did not move customer-facing readiness: accepted store-price refresh rows
remain `0` from the committed row-bearing staging artifact, and guarded
name/package matching remains evaluator-only with `evaluator_ready_rows=0`.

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
5. **Rami Levy refresh evidence:** real refresh/import for the latest Rami Levy
   rows needs a regenerated full row-bearing selected-store official staging
   artifact or authenticated DB/Railway access to the materialized staging rows.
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
4. If continuing Rami Levy coverage, regenerate full row-bearing official staging
   or regain authenticated DB/Railway access, then rerun guarded source/price
   decisions before any write.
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
