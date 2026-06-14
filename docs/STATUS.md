# Meital 2.0 — Master Status & TODO

**Single source of truth for what is done, what is open, and what is deployed.**

- **Plan source of truth:** [`architecture/00-overview.md`](./architecture/00-overview.md) and companion docs `01`-`09`
- **Archived pre-replan docs:** [`archive/backend-replan-2026-06-05/`](./archive/backend-replan-2026-06-05/)
- **Live URL:** https://meital.up.railway.app
- **Branch model:** feature/infra branches -> PR -> merge to `main` -> Railway auto-deploys
- **Deploy mechanism:** GitHub push to `main` -> Railway webhook -> Railpack build from `/web`
- **Last updated:** 2026-06-14

---

## Where We Are

The frontend prototype is shipped and live on Railway with MSW mock data. The deployment approach remains stable and should stay intact.

The backend database, scraping/import, and product matching plan was replanned on 2026-06-05. The active backend plan now uses:

- `source_products` for chain/source rows,
- `canonical_products` for trusted comparable products,
- `product_aliases` for accepted aliases,
- `store_prices` tied to source products and optionally canonical products,
- conservative offline matching with unmatched as the safe fallback.

The old backend assumptions are archived for reference only. Do not implement the old global `products.item_code` model.

The active backend implementation target is now a constrained proof-of-concept MVP: 2 selected chains, selected stores/products, real OCR, real imported prices, conservative matching, and a queryable canonical product truth set. Broader scraping/import coverage comes after the MVP proof works end to end.

Current next active lane: record real human/source-review decisions and accepted receipt inputs against the now-hardened static readiness contracts and empty review-decision input scaffold. Static report drift hardening, static readiness verification v2, the empty review-decision input contract, and the empty review-decision input artifact scaffold are complete; do not start DB import, runtime matching, OCR provider integration, API/frontend migration, or live proof until the human/source-review, receipt-input, barcode-scope, import-policy, and false-positive gates move. The mocked browser smoke remains a local mock-only frontend wiring gate and does not prove real OCR, backend matching, DB import, evaluator readiness, or live proof.

## Done

### Architecture & Planning

- [x] Frontend plan remains active: [`architecture/01-frontend-plan.md`](./architecture/01-frontend-plan.md)
- [x] Railway deployment plan remains active: [`architecture/04-infra-railway.md`](./architecture/04-infra-railway.md)
- [x] Backend replan completed and captured in [`architecture/00-overview.md`](./architecture/00-overview.md)
- [x] Data model replanned around source/canonical/alias identity: [`architecture/02-data-model.md`](./architecture/02-data-model.md)
- [x] API surface updated with deterministic match semantics: [`architecture/03-api-surface.md`](./architecture/03-api-surface.md)
- [x] Security/privacy updated for receipt text, matching logs, and import data: [`architecture/05-security-privacy.md`](./architecture/05-security-privacy.md)
- [x] Observability updated for import and match quality metrics: [`architecture/06-observability.md`](./architecture/06-observability.md)
- [x] Data pipeline replanned for Kaggle/OpenIsraeli ingestion plus offline matching: [`architecture/07-data-pipeline.md`](./architecture/07-data-pipeline.md)
- [x] Roadmap reset around actual current state: [`architecture/08-development-roadmap.md`](./architecture/08-development-roadmap.md)
- [x] Previous docs archived under [`archive/backend-replan-2026-06-05/`](./archive/backend-replan-2026-06-05/)
- [x] Backend plan review findings applied: 2-chain MVP scope, matched-only summary math, scan-session retention rules, OCR thresholds, and schema constraints
- [x] Wireframes in [`wireframes/`](./wireframes/)
- [x] Final-screens design source in [`final-screens/`](./final-screens/)

### Frontend

- [x] Next.js + React + Tailwind + Motion + Zustand + MSW app scaffold
- [x] RTL Hebrew UI
- [x] Full receipt/chat/share/error flow in mock mode
- [x] Zustand scan session state
- [x] MSW handlers and fixtures
- [x] Local Playwright mocked browser flow smoke added in [`../web/e2e/mock-receipt-flow.spec.ts`](../web/e2e/mock-receipt-flow.spec.ts) with evidence in [`data/mocked-browser-flow-smoke-2026-06-13.md`](./data/mocked-browser-flow-smoke-2026-06-13.md): one ignored local receipt image can drive the existing mock upload -> preview -> processing -> chat flow, while real OCR/backend matching/source-of-truth/DB/API readiness remains unproven
- [x] Existing frontend tests/build were green when the frontend slice shipped

### Deployment

- [x] Railway project created (`meital-prices-buster`)
- [x] `web` service running in production
- [x] Public URL live at `meital.up.railway.app`
- [x] HTTPS via Railway
- [x] GitHub auto-deploy on `main` wired
- [x] Region moved to Railway EU West (`europe-west4-drams3a`)
- [x] Latest active Railway deployment verified: `5e66e8a8-5c68-430a-8042-22c64f37edc6`, status SUCCESS / RUNNING

### Backend Foundation

- [x] Phase 1a schema/migration foundation implemented: SQL migration runner/status/reset scripts, `schema_migrations` ledger, first Postgres migration with `pg_trgm`/`pgcrypto`, 13 active app tables, required constraints/indexes, static migration test, and DB verification tooling
- [x] Phase 1a review fixes applied: `db:reset:test` requires `TEST_DATABASE_URL` only, reset never falls back to `DATABASE_URL`, migration runs are serialized with a Postgres advisory lock, and DB TLS verifies certificates by default unless explicitly marked insecure
- [x] Product identity pure-code foundation implemented: DB-independent source/canonical/alias TypeScript domain types, Hebrew product-name normalizer, barcode/source-code classifier, barrel export, and Vitest coverage under `web/src/lib/product-identity/**`
- [x] Backend MVP proof-scope plan locked as a candidate plan: Shufersal + Rami Levy, one primary locked-candidate store per chain, fallback-only store registry, 4 matching-demo receipt requirements, 20-24 canonical seed product shape, and 52-case MVP gold-set structure captured in [`../.omx/plans/backend-mvp-proof-scope-20260608T213653Z.md`](../.omx/plans/backend-mvp-proof-scope-20260608T213653Z.md)
- [x] DB-independent MVP proof-scope artifact materialized in [`data/mvp-proof-scope.md`](./data/mvp-proof-scope.md): locked-candidate stores, fallback-only store registry, 4 matching-demo receipt placeholders, 24 canonical seed product definitions, 52-case MVP gold-set schema/matrix, concrete pairwise store refs, proof-only valid-checksum barcode placeholders, and review/auto-accept overlay rules
- [x] Backend MVP source-resolution evidence contract/scaffold plan approved: contract-only, DB-independent source candidates, store/source ID fields, product coverage slots, barcode replacement evidence slots, receipt-input placeholders, 52-case evidence ledger, fallback promotion array, and validation/handoff gates captured in [`../.omx/plans/backend-mvp-source-resolution-evidence-slice-20260609T020645Z.md`](../.omx/plans/backend-mvp-source-resolution-evidence-slice-20260609T020645Z.md)
- [x] Backend MVP source-resolution evidence partially collected in [`data/mvp-source-resolution-evidence.md`](./data/mvp-source-resolution-evidence.md) and [`data/mvp-source-resolution-inspection-log.md`](./data/mvp-source-resolution-inspection-log.md): OpenIsraeli references inspected, Shufersal locked store resolved to chain `7290027600007` / StoreID `179`, Shufersal fallback `הירדן 90` observed as StoreID `32` but not promoted, and product/receipt evidence remains blocked before seed/import/evaluator work
- [x] Backend MVP source-resolution continuation completed: Rami Levy public unauthenticated source access was not accepted, Kaggle metadata is current but row proof was not accepted, and a Shufersal StoreID `179` PriceFull candidate probe found 20/24 token hits while proving naive product-name matching still creates false/near-miss candidates
- [x] Backend MVP Rami Levy access/fallback decision completed: official verified-TLS Cerberus access using the published `RamiLevi` no-password flow resolved the locked Rami Levy primary store to chain `7290058140886`, StoreID `055`, BikoretNo `7`, `רמת החייל`, address `דבורה הנביאה 127`; selected-store `PriceFull7290058140886-055-202606091800.gz` was confirmed with 9943 item rows as source-file availability only, and no fallback was promoted
- [x] Backend MVP selected-product row evidence v1.3 continuation recorded in [`data/mvp-source-resolution-evidence.md`](./data/mvp-source-resolution-evidence.md): selected-store PriceFull files were reviewed for all 24 canonical products, the 2026-06-11 Shufersal continuation accepted the L-size 12-egg row, 11/24 Shufersal rows and 12/24 Rami Levy rows are accepted, 9 products are accepted in both stores, and the handoff blocker still covers product, barcode, receipt, and gold-set evidence
- [x] Backend MVP barcode replacement evidence v1.3 partially recorded in [`data/mvp-source-resolution-evidence.md`](./data/mvp-source-resolution-evidence.md): 6 proof-only placeholders now have non-live source item-code replacements from accepted evidence, `GC-B04` and `GC-B06` remain unresolved, and `live_proof_allowed=false` for all 8 barcode cases
- [x] Backend MVP draft gold set materialized in [`data/mvp-gold-set.json`](./data/mvp-gold-set.json) and [`data/mvp-gold-set.schema.json`](./data/mvp-gold-set.schema.json): all 52 cases are machine-readable with strict draft/review-required gates, barcode v1.3 evidence is represented as non-live evidence only, and every row remains `ready_for_evaluator=false` / `ready_for_live_proof=false`
- [x] Backend MVP gold-set evaluator scaffold implemented under `web/src/lib/product-identity/**`: the draft artifact now loads through a Node-only tooling boundary and reports 52 blocked draft cases, 0 evaluator-ready rows, 0 live-proof-ready rows, and 0 auto-acceptable rows without runtime matching
- [x] Backend testing checkpoint plan added in [`architecture/09-backend-testing-checkpoints.md`](./architecture/09-backend-testing-checkpoints.md): source-resolution evidence first, backend source-of-truth evaluator before API smoke, frontend staging E2E only after API behavior is proven
- [x] Backend MVP receipt-input collection contract added in [`data/mvp-receipt-input-collection-contract.md`](./data/mvp-receipt-input-collection-contract.md): four receipt placeholders now have privacy/redaction, real-receipt vs manual-demo, OCR eligibility, canonical-overlap, near-miss, and validation criteria; this is collection criteria only, not accepted receipt evidence
- [x] Backend MVP OCR evaluation and receipt-intake decision plan added in [`data/mvp-ocr-evaluation-and-receipt-intake-plan.md`](./data/mvp-ocr-evaluation-and-receipt-intake-plan.md): OCR remains required before image-based `/api/scan` MVP readiness, manual-demo lines remain matching-proof only, and provider selection stays blocked until a real redacted Hebrew receipt benchmark passes
- [x] Backend receipt test-only surrogate artifact added in [`data/mvp-receipt-test-surrogates.json`](./data/mvp-receipt-test-surrogates.json) with schema/static validation: five ignored local receipt images are represented as quarantined, non-evidence surrogates for receipt-shaped/OCR-smoke testing only and remain outside MVP receipt evidence, OCR benchmark evidence, matching-demo evidence, evaluator input, and live proof
- [x] Backend receipt line surrogate fixture added in [`data/mvp-receipt-line-surrogate-fixtures.json`](./data/mvp-receipt-line-surrogate-fixtures.json) with schema/static validation: selected visually legible rows from the ignored local receipt corpus are now available for parser-shape/local OCR smoke comparison only, while official receipt inputs, source-resolution evidence, OCR benchmark readiness, evaluator readiness, and live proof remain blocked
- [x] Backend receipt-input intake manifest added in [`data/mvp-receipt-input-intake-manifest.json`](./data/mvp-receipt-input-intake-manifest.json) with schema/static validation: all four locked proof receipt placeholders are machine-readable collection readiness only, no receipt input data is collected, and source-resolution evidence/schema remain unchanged
- [x] Backend local OCR smoke readiness harness added with static validation: the ignored local receipt folder can now be inventoried, deduped, and checked for aggregate preprocessing-readiness only; output stays sanitized with corpus-mode provenance, OCR is not attempted, and the current local blocker is missing Hebrew traineddata
- [x] Backend canonical seed fixture added in [`data/mvp-canonical-seed-fixture.json`](./data/mvp-canonical-seed-fixture.json) with schema/static validation: this is a manually re-derived, draft/non-import-ready handoff from source-resolution evidence only, now covering 9 accepted both-store products, 18 accepted source rows, and 9 inactive barcode alias candidates; DB seed/import/runtime/evaluator/live-proof readiness remains blocked
- [x] Backend canonical seed import mapping contract added in [`data/mvp-canonical-seed-import-mapping-contract.json`](./data/mvp-canonical-seed-import-mapping-contract.json) with schema/static validation: this is a draft/non-seed-ready table/column handoff for chains, stores, canonical products, source products, inactive barcode aliases, and blocked store prices; store_prices stay zero-row blocked and DB seed/import/runtime/evaluator/live-proof readiness remains blocked
- [x] Backend static source-of-truth lookup scaffold added under `web/src/lib/product-identity/source-of-truth-evaluator.ts` with Node-only artifact loading and tests: exact canonical/source-row/barcode-candidate inspection now fails closed for unknown, source-code-only, and conflicting queries while DB seed/import/runtime/evaluator/live-proof readiness remains blocked
- [x] Backend static source-of-truth report CLI added via `pnpm --silent --dir web identity:source-of-truth:report` for JSON-consuming checks: the committed fixture and mapping contract now produce deterministic blocked-valid JSON, and the command exits non-zero for artifact drift or accidental readiness promotion while DB seed/import/runtime/evaluator/live-proof readiness remains blocked
- [x] Backend seed/import dry-run report added via `pnpm --silent --dir web exec tsx scripts/product-identity/seed-import-dry-run-report.ts`: the static fixture and mapping contract now project into a deterministic policy/resolution artifact for chains, stores, canonical products, source products, inactive aliases, and blocked zero-row store prices; all rows are non-executable, `stores.name`/`stores.address`/`stores.city` stay explicit unresolved policies, and real DB seed/import remains blocked
- [x] Backend import readiness preflight added via `pnpm --silent --dir web exec tsx scripts/backend-readiness/import-readiness-preflight-report.ts`: future seed/import work now has a focused DB-independent blocked-valid gate over the dry-run policy-resolution artifact, with all database/import/alias/runtime/OCR/evaluator/live-proof permissions false
- [x] Backend gold-set static coverage report CLI added via `pnpm --silent --dir web identity:gold-set:coverage-report`: the 52-case draft gold set is now cross-checked against the current static source-of-truth fixture, reporting 13 covered positive aliases, 3 covered-but-live-proof-blocked barcode positives, 22 missing static canonical positive/barcode cases, and 14 safe negative/ambiguous cases while evaluator/runtime/live-proof readiness remains blocked
- [x] Backend receipt-line fixture diagnostic evaluator added under `web/src/lib/receipt-intake/**`: sanitized local receipt-line fixtures can now be checked for shape, arithmetic, and fail-closed non-evidence gates while matching, OCR benchmark, source-resolution updates, evaluator readiness, and live proof remain blocked
- [x] Backend static MVP readiness report added via `pnpm --silent --dir web backend:static-mvp-readiness-report`: source-of-truth, seed/import dry-run blockers, receipt-input contract readiness, gold-set coverage, receipt-line fixture diagnostics, and false-positive target contract evidence now aggregate into one fail-closed JSON report while DB seed/import, alias activation, runtime matching, evaluator readiness, receipt evidence, OCR benchmark, API/frontend, and live proof remain blocked
- [x] Backend gold-set review triage report added via `pnpm --silent --dir web identity:gold-set:review-triage`: the 52 draft cases are now grouped into six review queues as a lossless static-coverage projection (13 static-evidence reviewable, 22 source-evidence missing, 3 barcode/live-proof blocked, 12 negative safety, 2 ambiguous manual-review, 0 invalid) while label approval, evaluator readiness, alias activation, runtime matching, DB import, API/frontend integration, and live proof remain blocked
- [x] Backend receipt-input contract readiness report added via `pnpm --silent --dir web backend:receipt-input-contract-report`: the four official receipt placeholders, five local receipt surrogates, derived receipt-line fixtures, and source-resolution receipt rows/schema are now cross-checked as blocked-valid/non-evidence while receipt acceptance, OCR benchmark, evaluator/live-proof readiness, source-resolution promotion, DB/import, API/frontend, and Railway changes remain blocked
- [x] Backend offline matcher scoring scaffold added under `web/src/lib/product-identity/offline-match-scorer.ts`: candidate pairs now get deterministic score components, conservative hard gates, ambiguity markers, and literal false capability flags for later evaluator/import-review handoff only; runtime matching, alias activation, Hungarian assignment, gold-set promotion, DB/import, API/frontend, OCR, and Railway work remain blocked
- [x] Backend static evaluator-readiness report added via `pnpm --silent --dir web exec tsx scripts/product-identity/gold-set-evaluator-readiness-report.ts`: the 52 draft cases now have an explicit blocked-valid evaluator-readiness ledger (13 static-evidence reviewable, 22 source-evidence missing, 3 barcode/live-proof blocked, 12 negative safety, 2 ambiguous manual-review, 0 invalid), with all evaluator/runtime/alias/DB/import/API/frontend/OCR/Railway permissions false and offline scorer metadata kept non-decisional
- [x] Backend CLI report test harness stabilized: report CLI Vitest coverage now uses a shared direct-`tsx` runner with centralized env override handling and bounded child-process timeouts; targeted report CLI tests, full `pnpm --dir web test`, typecheck, and lint all pass as the reliable suite gate for the next backend slices
- [x] Backend static readiness verification pass completed in [`data/backend-static-readiness-verification-2026-06-13.md`](./data/backend-static-readiness-verification-2026-06-13.md): all eight static report smokes exited 0 with parseable JSON and empty stderr, aggregate readiness remains `blocked_static_backend_mvp_readiness`, and all DB/import/alias/runtime/OCR/evaluator/live-proof promotion flags remain false
- [x] Backend gold-set source-review packet added in [`data/mvp-gold-set-source-review-packet.md`](./data/mvp-gold-set-source-review-packet.md) with CLI support via `pnpm --dir web exec tsx scripts/product-identity/gold-set-source-review-packet-report.ts`: queue truth stays triage-owned, static source-row evidence is enriched from the fixture/index for manual review, 16 cases have static source evidence, 22 remain source-evidence missing, 14 do not require static source evidence, and evaluator/runtime/alias/DB/import/API/frontend/OCR/Railway permissions remain false
- [x] Backend evaluator-ready gate contract added in [`data/mvp-gold-set-evaluator-ready-gate-contract.md`](./data/mvp-gold-set-evaluator-ready-gate-contract.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-evaluator-ready-gate-contract.ts`: evaluator readiness, source review, and receipt-input state now compose into a blocked-valid promotion contract with 52 cases, 7 blocked gates, 0 promotion-allowed rows, literal false capability flags, and fail-closed invalidation for valid-but-inconsistent upstream drift
- [x] Backend barcode blocker resolution handoff added in [`data/mvp-barcode-blocker-resolution.md`](./data/mvp-barcode-blocker-resolution.md) with CLI support via `pnpm --dir web exec tsx scripts/product-identity/barcode-blocker-resolution-report.ts`: all 8 barcode-positive cases now have a machine-readable blocker ledger, 3 accepted two-store non-live replacements, 3 partial one-chain non-live replacements, 2 unresolved placeholders, and literal false alias/runtime/evaluator/live-proof/DB/import/OCR/API/frontend/Railway capability flags
- [x] Backend barcode scope finalization handoff added in [`data/mvp-barcode-scope-finalization-handoff.md`](./data/mvp-barcode-scope-finalization-handoff.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts`: all 8 barcode-positive cases now have an explicit evaluator-preflight scope ledger, 3 two-store non-live candidates, 3 partial one-chain cases, unresolved `GC-B04`/`GC-B06`, 0 gate-clearable cases, and all alias/runtime/evaluator/live-proof/DB/import/OCR/API/frontend/Railway capability flags false
- [x] Backend receipt-input gap handoff added in [`data/mvp-receipt-input-gap-handoff.md`](./data/mvp-receipt-input-gap-handoff.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/receipt-input-gap-handoff-report.ts`: the four official Shufersal/Rami Levy receipt placeholders remain machine-readable missing-input gaps, local surrogates stay quarantined, user-provided manual-demo lines remain unavailable, and all OCR/runtime/evaluator/live-proof/DB/import/API/frontend/Railway capability flags remain false
- [x] Backend gold-set review-decision contract added in [`data/mvp-gold-set-review-decision-contract.md`](./data/mvp-gold-set-review-decision-contract.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-review-decision-contract-report.ts`: the 52-case review handoff now has a machine-readable decision-intake contract with 52 required human-label decisions, 52 required source-review decisions, 0 recorded decisions, queue totals 13/22/3/12/2/0, and all evaluator/runtime/alias/DB/import/OCR/API/frontend/Railway/live-proof capability flags false
- [x] Backend gold-set decision-intake artifact added in [`data/mvp-gold-set-decision-intake-artifact.md`](./data/mvp-gold-set-decision-intake-artifact.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts`: the 52-case future intake ledger now has explicit missing human-label and source-review decision rows, 0 recorded/accepted decisions, queue totals 13/22/3/12/2/0, and all evaluator/runtime/alias/DB/import/OCR/API/frontend/Railway/live-proof capability flags false
- [x] Backend false-positive evaluator target contract added in [`data/mvp-false-positive-evaluator-target-contract.md`](./data/mvp-false-positive-evaluator-target-contract.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts`: the future evaluator target is now machine-readable as zero allowed false positives across 52 cases, 12 negative no-match cases, 2 ambiguous manual-review cases, and 8 barcode-positive cases, while the evaluator-ready gate remains blocked and all runtime/alias/DB/import/OCR/API/frontend/Railway/live-proof capability flags stay false
- [x] Backend static readiness false-positive aggregation added: `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` now includes the false-positive target contract as blocked-valid static policy evidence with 52 target cases, 0 allowed false positives, 0 evaluator runs, 0 accepted auto-matches, and the evaluator-ready gate still blocked
- [x] Backend static readiness decision-intake aggregation added: `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` now includes the gold-set decision-intake artifact as a blocked-valid component with 52 missing human-label decisions, 52 missing source-review decisions, 0 recorded/accepted decisions, and all runtime/evaluator/alias/DB/import/OCR/API/frontend/Railway/live-proof capability flags false
- [x] Backend static readiness barcode-scope aggregation added: `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` now includes the barcode scope finalization handoff as blocked-valid evidence with 8 barcode cases, 3 two-store non-live candidates, 3 partial one-chain cases, unresolved `GC-B04`/`GC-B06`, 0 gate-clearable rows, and all runtime/evaluator/alias/DB/import/OCR/API/frontend/Railway/live-proof capability flags false

## Open — Backend Foundation

- [ ] Provision or point to a test/staging Postgres, set `TEST_DATABASE_URL`, then run `pnpm db:migrate` and `pnpm db:verify`; use `DATABASE_URL` only for non-reset migrate/status/verify flows
- [ ] Configure DB TLS for migration/verification: prefer verified TLS with system roots or `DATABASE_SSL_CA`; use `DATABASE_SSL_INSECURE=true` only for local/private test DBs, never staging/production
- [ ] Resolve proof-scope external source and receipt inputs for [`data/mvp-proof-scope.md`](./data/mvp-proof-scope.md)
  - Locked-candidate chains/stores: Shufersal Express Ramat Gan, HaRa'ah 152; Rami Levy Ramat HaHayal, Dvora HaNevi'ah 127
  - Completed source evidence: Shufersal chain/source row resolved from the official current Stores file as chain `7290027600007`, StoreID `179`, `שופרסל אקספרס הרוא"ה רמת גן`, address `רח' הרוא"ה 152`; Rami Levy chain/source row resolved from the official current Stores file as chain `7290058140886`, StoreID `055`, `רמת החייל`, address `דבורה הנביאה 127`; Shufersal fallback `הירדן 90` observed as StoreID `32` and kept fallback-only
  - Completed selected-product evidence: Shufersal baseline `PriceFull7290027600007-007-179-20260610-030000.gz` and continuation `PriceFull7290027600007-007-179-20260611-030000.gz` were inspected for StoreID `179`; Rami Levy baseline `PriceFull7290058140886-055-202606100010.gz` and continuation `PriceFull7290058140886-055-202606111200.gz` were inspected for StoreID `055`; accepted row coverage is 11/24 Shufersal rows, 12/24 Rami Levy rows, and 9/24 products accepted in both stores, with ambiguous variant/pack/quantity evidence deliberately left as `missing`, `conflict`, or `insufficient`
  - Completed barcode evidence: 6 proof-only placeholders have non-live source item-code replacements from accepted evidence, 2 placeholders remain unresolved, conflict/insufficient rows are preserved as non-resolving evidence, and all 8 cases keep `live_proof_allowed=false`
  - Completed receipt/OCR planning: [`data/mvp-receipt-input-collection-contract.md`](./data/mvp-receipt-input-collection-contract.md) defines collection criteria for the 4 matching-demo receipt placeholders, including privacy/redaction, real-receipt vs manual-demo, OCR eligibility, 12-20 line counts, >=8 canonical overlaps, near-miss pressure, and validation gates; [`data/mvp-ocr-evaluation-and-receipt-intake-plan.md`](./data/mvp-ocr-evaluation-and-receipt-intake-plan.md) defines OCR as an image-intake gate, not a canonical truth source
  - Completed receipt-input intake manifest: [`data/mvp-receipt-input-intake-manifest.json`](./data/mvp-receipt-input-intake-manifest.json) enumerates the four locked proof receipt placeholders, accepted input kinds, redaction/manual-demo provenance rules, and collection blockers as no-input readiness only
  - Completed test-only surrogate receipt intake: [`data/mvp-receipt-test-surrogates.json`](./data/mvp-receipt-test-surrogates.json) records five ignored local receipt images as quarantined non-evidence fixtures only; four are total-only, source-resolution `receipt_inputs` remain unchanged, and the 4 real/approved manual matching-demo receipts remain pending
  - Completed receipt line surrogate fixture: [`data/mvp-receipt-line-surrogate-fixtures.json`](./data/mvp-receipt-line-surrogate-fixtures.json) records sanitized derived test-only line rows for parser-shape/local OCR smoke comparison, keeps the original surrogate artifact classified as one line-level plus four total-only receipts, and still leaves official receipt inputs/source-resolution receipt state missing
  - Completed draft gold-set materialization: [`data/mvp-gold-set.json`](./data/mvp-gold-set.json) preserves all 52 draft labels, expands comparison/barcode/readiness gates, and keeps every case blocked from evaluator/live-proof use until a later review/approval slice changes that state
  - Completed canonical seed fixture handoff: [`data/mvp-canonical-seed-fixture.json`](./data/mvp-canonical-seed-fixture.json) preserves only the 9 products with accepted Shufersal + Rami Levy global EAN-13 rows and keeps source rows plus barcode alias candidates inactive/non-import-ready until a later seed/import slice promotes them
  - Completed canonical seed import mapping contract: [`data/mvp-canonical-seed-import-mapping-contract.json`](./data/mvp-canonical-seed-import-mapping-contract.json) maps the static fixture to existing DB target tables/columns without DB writes, requires source-resolution/proof-scope prerequisites for chains/stores, forces future barcode alias writes to override the DB default with `active=false`, and keeps `store_prices` blocked until import/alias/evaluator gates are promoted
  - Completed static source-of-truth lookup scaffold: exact fixture lookups now resolve canonical keys, source row refs, full chain/store/code tuples, and inactive barcode alias candidates without DB reads or runtime matching; `source_item_code` alone is invalid because source codes are chain/store-scoped, and conflicting source-row inputs fail closed
  - Completed static source-of-truth report CLI: `pnpm --silent --dir web identity:source-of-truth:report` now validates the fixture/mapping contract through the same loader/evaluator and reports blocked-valid readiness without requiring Postgres, imports, runtime matching, or API/frontend integration
  - Completed seed/import dry-run report CLI: `pnpm --silent --dir web exec tsx scripts/product-identity/seed-import-dry-run-report.ts` now validates the deeper mapping sections and emits a non-executable policy/resolution handoff with exact 9 canonical, 18 source-row, 9 inactive alias, and 0 store-price counts; unresolved store display columns remain blocked policies, not projected values
  - Completed import readiness preflight CLI: `pnpm --silent --dir web exec tsx scripts/backend-readiness/import-readiness-preflight-report.ts` checks that the dry-run artifact is safe to inspect but not safe to execute, keeps `mayReadSeedPayload` and `mayUseDryRunAsSeedPayload` false, and blocks DB/import/alias/runtime/OCR/evaluator/live-proof promotion until separate gates are approved
  - Completed gold-set static coverage report CLI: `pnpm --silent --dir web identity:gold-set:coverage-report` now reports static fixture coverage for the draft 52-case gold set without approving labels, activating aliases, running runtime matching, or promoting evaluator/live-proof readiness
  - Completed receipt-line fixture diagnostic evaluator: `web/src/lib/receipt-intake/**` evaluates only structured fixture rows, invalidates any matching/evidence/readiness/official-manual-demo gate, and keeps all runtime/source-resolution/evaluator/live-proof use disabled
  - Completed static MVP readiness report: `pnpm --silent --dir web backend:static-mvp-readiness-report` aggregates the source-of-truth scaffold, seed/import dry-run blockers, receipt-input contract readiness, gold-set static coverage, receipt-line fixture diagnostics, and false-positive target policy evidence into a deterministic blocked-valid report with all promotion/use flags false
  - Completed gold-set review triage report: `pnpm --silent --dir web identity:gold-set:review-triage` groups all 52 draft gold-set cases into static review queues for human/source-review handoff only; it does not approve labels, promote evaluator readiness, activate aliases, or enable runtime/live proof
  - Completed gold-set source-review packet: `pnpm --dir web exec tsx scripts/product-identity/gold-set-source-review-packet-report.ts` enriches the triage queues with static source-row refs for manual review only, keeps missing-source cases explicit, and does not approve labels or promote evaluator/live-proof readiness
  - Completed evaluator-ready gate contract: `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-evaluator-ready-gate-contract.ts` composes evaluator readiness, source-review, and receipt-input state into a blocked-valid promotion contract; all 52 cases remain `promotionAllowed=false` until human label review, source-review decisions, receipt inputs, barcode blocker resolution, import policy, and false-positive target gates are approved
  - Completed barcode blocker resolution handoff: `pnpm --dir web exec tsx scripts/product-identity/barcode-blocker-resolution-report.ts` cross-checks source-resolution barcode replacements against the draft gold set and static source-of-truth index; it keeps all 8 barcode-positive cases blocked, preserves `GC-B04`/`GC-B06` as unresolved, and does not activate aliases or promote evaluator/live-proof readiness
  - Completed barcode scope finalization handoff: `pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts` projects the barcode blocker ledger into evaluator-preflight scope buckets; `GC-B01`/`GC-B03`/`GC-B08` are two-store non-live candidates, `GC-B02`/`GC-B05`/`GC-B07` need second-chain evidence or explicit scope decisions, `GC-B04`/`GC-B06` stay unresolved placeholders, and the barcode gate remains uncleared
  - Completed receipt-input gap handoff: `pnpm --dir web exec tsx scripts/backend-readiness/receipt-input-gap-handoff-report.ts` projects the receipt-input contract into a blocked-valid gap ledger; all four official receipt inputs remain missing, local receipt surrogates cannot satisfy evidence, source-resolution receipt rows/schema stay missing-only, and manual-demo lines must come from future user-provided inputs before matching-demo or evaluator gates can move
  - Completed gold-set review-decision contract: `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-review-decision-contract-report.ts` projects the source-review packet and evaluator-ready gate contract into a missing-decision ledger; it records no human decisions, approves no labels, keeps all cases `currentDecisionState=missing`, and fails closed if outcomes, queues, case IDs, totals, decisions, or capability flags drift
  - Completed gold-set decision-intake artifact: `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts` materializes the future human/source decision intake rows from the review-decision contract; all 52 cases stay missing, 0 decisions are recorded or accepted, and the artifact remains an empty intake ledger rather than approval evidence
  - Completed false-positive evaluator target contract: `pnpm --dir web exec tsx scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts` defines the future zero-false-positive target without satisfying the evaluator-ready gate; it keeps evaluator execution at 0, accepted auto-matches at 0, the `false_positive_evaluator_target_defined` gate blocked, and all runtime/alias/DB/import/OCR/API/frontend/Railway/live-proof permissions false
  - Completed static readiness false-positive aggregation: `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` includes the false-positive target component as blocked policy evidence only; it does not run an evaluator, clear the false-positive gate, accept auto-matches, activate aliases, or enable runtime/API/DB/import/OCR/Railway/live-proof use
  - Completed static readiness decision-intake aggregation: `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` surfaces the decision-intake artifact in aggregate readiness so missing human/source decisions are first-class blockers before evaluator preflight work
  - Completed static readiness barcode-scope aggregation: `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` surfaces the barcode scope finalization handoff in aggregate readiness so unresolved/partial barcode cases are first-class blockers before evaluator preflight work; it does not clear `barcode_placeholders_resolved_or_scoped`
  - Completed static report drift hardening: backend-readiness reports now consume a shared static-MVP proof-scope contract for review queue IDs/counts, evaluator-ready gate IDs, barcode scope counts, and unresolved barcode IDs; this keeps the report layer fail-closed without changing DB/import/OCR/API/frontend/Railway/runtime behavior
  - Completed static readiness verification v2 in [`data/backend-static-readiness-verification-2026-06-14.md`](./data/backend-static-readiness-verification-2026-06-14.md): all 16 current static report CLIs exited 0 with parseable JSON and empty stderr, aggregate readiness remains `blocked_static_backend_mvp_readiness`, and all DB/import/alias/runtime/OCR/evaluator/live-proof promotion flags remain false
  - Completed review-decision input contract in [`data/mvp-review-decision-input-contract.md`](./data/mvp-review-decision-input-contract.md) with CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts`: all 52 human/source-review input rows stay pending and empty, 0 decisions are recorded or accepted, and the contract remains a future human-editable input shape rather than approval evidence
  - Completed review-decision input artifact scaffold in [`data/mvp-review-decision-inputs.json`](./data/mvp-review-decision-inputs.json) with schema/static validation and CLI support via `pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-artifact-report.ts`: all 52 rows stay pending/empty, 0 decisions are recorded or accepted, and no DB/import/OCR/runtime/API/frontend/Railway/evaluator/live-proof readiness is promoted
  - Completed receipt-input contract readiness report: `pnpm --silent --dir web backend:receipt-input-contract-report` separates official missing placeholders, surrogate quarantine counts, derived line-fixture diagnostics, and source-resolution receipt/schema checks into one fail-closed blocker report; it does not accept receipt evidence or enable OCR/runtime/evaluator/live proof
  - Completed offline matcher scoring scaffold: `web/src/lib/product-identity/offline-match-scorer.ts` scores in-memory candidate pairs only, records hard gates/ambiguity/soft blockers, and cannot accept matches, activate aliases, promote gold labels, persist rows, or serve runtime matching
  - Completed static evaluator-readiness report: `pnpm --silent --dir web exec tsx scripts/product-identity/gold-set-evaluator-readiness-report.ts` projects static coverage, review triage, source-of-truth readiness, and offline-scorer metadata into a case-level blocked-valid evaluator handoff without scoring candidates, approving labels, activating aliases, persisting rows, or enabling runtime/live proof
  - Still pending: complete accepted selected-product row coverage where the MVP needs it, resolve or explicitly scope the 2 unresolved barcode placeholders and 3 partial one-chain barcode cases, accept 4 real matching-demo receipts or explicitly labeled manual-demo lines against the collection contract, and record human/source-review decisions against the decision-intake/input artifacts before auto-accept rules use them
  - Mocked browser flow smoke is complete as a local frontend wiring gate only; the next data-bearing backend slice remains receipt-input collection/gold-label source-review decision recording against the contract for the now-stable Shufersal + Rami Levy proof stores when accepted inputs are available
  - Source-row presence may be verified by read-only source inspection before import; actual DB import remains out of scope until the later import phase
- [ ] Implement DB seed/import scripts from [`data/mvp-canonical-seed-import-mapping-contract.json`](./data/mvp-canonical-seed-import-mapping-contract.json) only after `TEST_DATABASE_URL`, review-status policy, import snapshot/date policy, alias promotion gates, and the import readiness preflight are approved; use the seed/import dry-run report as a non-executable handoff only, explicitly reject its `policy_resolution_artifact_not_seed_payload` role in any future importer, keep quantity/unit/pack fields copied evidence only, and keep aliases inactive until promotion
- [ ] Require any fallback-store promotion to record the selected source row, deterministic distance/tie-break rule, freshness, and selected-product coverage before use
- [ ] Before adding another gold-set report or changing review queues, centralize shared queue descriptors or add generated freshness checks to avoid drift across triage, source-review packet, evaluator-readiness, tests, and docs
- [ ] Feed the barcode scope finalization handoff, or a promoted successor artifact, into the evaluator-ready `barcode_placeholders_resolved_or_scoped` gate in a later aggregation slice; the current handoff is blocked evidence only and does not clear the gate
- [ ] Apply frontend compatibility migration before disabling mocks:
  `web/src/types/api.ts`, `web/src/store/scan-session.ts`, `web/src/components/ProductCard.tsx`, `web/src/app/chat/page.tsx` if chat-step shape changes, MSW fixtures, unmatched fixture/tests, frontend typecheck/tests/build

## Open — OCR & Runtime API

- [ ] Benchmark Hebrew OCR providers on at least 10 receipts from the selected 2-chain MVP scope
- [ ] Install or provide a Hebrew OCR-capable local/provider candidate before running receipt text extraction; the local smoke harness currently reports missing Hebrew traineddata and does not attempt OCR
- [ ] Use [`data/mvp-ocr-evaluation-and-receipt-intake-plan.md`](./data/mvp-ocr-evaluation-and-receipt-intake-plan.md) as the OCR decision gate: manual-demo lines may support matching proof only; real redacted receipt images are required for OCR benchmark evidence and image-based `/api/scan` readiness
- [ ] Benchmark active Hebrew OCR candidates on at least 10 real redacted receipts from the selected 2-chain MVP scope: Tesseract Hebrew as local baseline and Google Cloud Vision as cloud candidate; screen Azure AI Vision Read for exact Hebrew OCR support before inclusion; keep Amazon Textract and local Apple Vision excluded unless support changes
- [ ] Require OCR benchmark thresholds: product-line precision >=90%, product-line recall >=80%, exact price extraction >=95%, receipt total detection >=95% or exact on at least 9 of 10 primary benchmark receipts, chain/store extraction good enough for MVP receipts, barcode extraction validated when present, and parser row-pairing false positives = 0 for lines allowed to feed matching
- [ ] Decide OCR provider and privacy posture only after benchmark evidence exists
- [ ] Implement `POST /api/scan` with image validation, EXIF strip, OCR parsing, deterministic matching
- [ ] Implement runtime matcher against active `product_aliases`; duplicate active `normalized_alias` candidates must resolve to unmatched unless source/chain/review gates disambiguate safely
- [ ] Implement `POST /api/chat-step` with LLM wording only
- [ ] Implement `POST /api/share` from matched facts only
- [ ] Validate summary math uses `matchedPaidTotal`, `unmatchedPaidTotal`, `receiptPaidTotal`, and matched-only `frayerTax`
- [ ] Validate expired `scan_sessions` return `SESSION_LOST` and are purged
- [ ] Flip `NEXT_PUBLIC_ENABLE_MOCKS=false` only in staging after backend flow works

## Open — Price Import & Matching

- [ ] Verify Kaggle dataset freshness and coverage for the selected 2 MVP chains
- [ ] Review OpenIsraeliSupermarkets scraper/parser code for import adapters
- [ ] Build import staging into `staging_price_rows` for the selected 2-chain proof slice
- [ ] Upsert `chains`, `stores`, `source_products`, and `store_prices` for the MVP slice
- [ ] Create `import_snapshots` audit/freshness reporting
- [ ] Create first canonical seed set for selected MVP products
- [ ] Treat `store_prices.canonical_product_id` as derived/cache data: recompute or clear it from active aliases after imports/reviews, and add consistency verification before runtime price reads depend on it
- [x] Build offline candidate scorer and hard gates scaffold for in-memory review evidence only
- [ ] Extend the offline scorer into a reviewed evaluator/import-review candidate-generation flow only after source evidence, gold-label review, and alias-promotion gates are approved
- [ ] Extend the static source-of-truth lookup scaffold into the backend source-of-truth evaluator before API/frontend integration: the DB-independent exact scaffold exists, but live proof still must prove the selected MVP gold set has 0 false positives, aliases/barcodes resolve to the intended canonical products, near misses stay unmatched, and canonical matches fetch the correct Shufersal/Rami Levy `source_products` and `store_prices` rows
- [ ] Use Hungarian assignment only as a bounded offline helper if it proves useful
- [ ] Review/approve the 52-case MVP gold set in [`data/mvp-proof-scope.md`](./data/mvp-proof-scope.md) and [`data/mvp-gold-set.json`](./data/mvp-gold-set.json), resolve or explicitly scope proof-only barcode placeholders before live proof, promote reviewed cases into evaluator-ready state in a separate slice, and require 0 false positives before live proof
- [ ] Expand to 100-200 item gold set before top-3/top-6 chain expansion
- [ ] Auto-accept aliases only after false-positive target is met

## Open — Infrastructure & Observability

- [ ] Provision Railway Postgres when backend work starts
- [ ] Provision Umami service after DB is available
- [ ] Configure Sentry project, DSN, source maps, and scrubbing
- [ ] Add pino logs with request/import IDs and redaction
- [ ] Add `/api/health` DB check and latest snapshot date
- [ ] Set provider spend caps for OCR and LLM
- [ ] Validate HEIC support on Railway Railpack or implement client-side fallback
- [ ] Configure CSP report-only before production backend launch

## Open — Launch

- [ ] Staging scan works with real receipts and seed data
- [ ] Staging scan works with imported real price data for the selected 2-chain MVP
- [ ] Gold-set false-positive rate is at or below target
- [ ] Client UAT with real receipts
- [ ] Production env flip from mocks to real backend
- [ ] Production smoke test
- [ ] Custom domain if client provides one
- [ ] Handoff documentation

## Deferred

- [ ] Redis rate limiting
- [ ] Scheduled ETL worker
- [ ] pgvector/embeddings
- [ ] Manual review UI
- [ ] Top-3/top-6/broader chain coverage beyond first launch set
- [ ] Receipt history
- [ ] WhatsApp bot
- [ ] Activism/community features

## Maintenance Protocol

1. When implementation reality changes, update this status file and the relevant `architecture/*.md`.
2. Backend work must follow the source/canonical/alias model unless a new ADR replaces it.
3. Archived docs are reference-only; do not use them as active implementation instructions.
4. Keep [`architecture/01-frontend-plan.md`](./architecture/01-frontend-plan.md) and [`architecture/04-infra-railway.md`](./architecture/04-infra-railway.md) intact unless a concrete integration/deployment issue requires a targeted update.
