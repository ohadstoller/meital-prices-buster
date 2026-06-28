# Tiv Taam Full Catalog Operational Import Plan - 2026-06-28

## Status

Planning artifact for importing Tiv Taam / `טיב טעם` into the same operational
catalog path used by Shufersal, Rami Levy, Carrefour, and Osher Ad. No local DB
write, Railway production DB write, or customer-facing savings promotion is
implied by this plan until the implementation phases below run and are
committed.

Target portal:

- URL: `https://url.publishedprices.co.il/login/`
- Username: `TivTaam`
- Password: empty
- Verified chain code: `7290873255550`
- Local chain key: `tiv_taam`
- Hebrew chain name: `טיב טעם`

## RALPLAN-DR

### Principles

1. Local operational proof comes before production promotion.
2. Raw official files and staging rows are evidence; runtime tables are curated
   truth.
3. Exact global barcodes may compare across approved chains.
4. Chain-private codes stay source-bound and require receipt chain context.
5. Cheaper price is never product-identity evidence.

### Decision Drivers

1. Preserve fail-closed product identity and savings claims.
2. Reuse the generic Rami Levy / Osher Ad published-prices pipeline.
3. Keep local, committed, and production states separately auditable.
4. Keep review artifacts compact enough for PR review.

### Options

**Option A - Extend the generic published-prices pipeline. Recommended.**

Add Tiv Taam config, local DB allowlists, Stores XML acquisition, duplicate
evidence handling, compact collision summaries, runtime chain-code allowlisting,
and focused tests to the existing generic scripts.

**Option B - Build a Tiv-specific importer. Rejected.**

This would duplicate staging, collision, promo, canonical-reuse, and store
metadata safety logic already hardened for Rami Levy and Osher Ad.

**Option C - Stage/import directly into production. Rejected.**

This violates local-first proof, backup/readback requirements, and production
promotion boundaries.

## Live Portal Facts

Live probe on 2026-06-28 Israel time found:

- `53` `PriceFull` files.
- `53` `PromoFull` files.
- `2` `Stores` XML files.
- Sample current names:
  - `PriceFull7290873255550-000-002-20260628-004004.gz`
  - `PromoFull7290873255550-000-002-20260628-004004.gz`
  - `Stores7290873255550-000-20260627-050502.xml`
- Filename grammar includes sub-chain and store:
  `PriceFull<chain>-<subChain>-<store>-<YYYYMMDD>-<HHMMSS>.gz`.

## Acceptance Criteria

- Tiv Taam can be selected as `--portal-chain tiv_taam` and `--chain tiv_taam`
  in the generic staging, collision, metadata, and import scripts.
- Write-capable scripts accept only the local Tiv DB
  `postgresql:///meital_combined_tiv_taam_local_20260628` and test DBs for this
  phase.
- The latest `PriceFull`, `PromoFull`, and latest `Stores` XML are downloaded,
  hashed, locally cached, and represented in compact committed evidence.
- The same store-id strategy and same `(subChainId, storeId)` coverage are
  reconciled across manifest, staging rows/raw JSON, store metadata reports, and
  import reports.
- Duplicate source rows cannot silently collapse before review. Same-identity
  duplicate rows may select the cheaper price inside one
  `(chain, subchain, store, item, snapshot, identity)` equivalence. Conflicting
  duplicate identity rows are blocked from runtime import.
- A global barcode with exactly one existing canonical product is reused so Tiv
  prices can compete cross-chain.
- A global barcode mapped to multiple existing canonical products is blocked.
- A single existing canonical is not blocked for source metadata drift. Name,
  manufacturer, quantity value, quantity unit, and pack-count differences are
  recorded as advisory evidence when both sides expose comparable values,
  because the global barcode is the cross-chain identity that lets Tiv prices
  compete with other chains. Weighted/internal status remains a source-code
  classification gate, not a canonical metadata drift field.
- Tiv private codes are source-bound and do not create `barcode_global` aliases.
- Tiv Taam is added to exact-source runtime chain-code allowlists and chain
  classifiers.
- Tiv Taam is not added to short-code SQL, short-code candidate materialization,
  or `isChainShortCodeMatchingChain`.
- Existing Shufersal, Rami Levy, Carrefour, and Osher Ad exact-code behavior
  does not regress.
- A PR to `main` is opened only after phase reviews, GitHub review-comment
  checks when a PR exists, focused tests, local import evidence, regression
  tests, and real-receipt e2e smoke.

## Required Plan Edits Incorporated

The architect and critic passes rejected the first draft until these execution
gaps were closed:

- Runtime Tiv chain-code allowlisting is mandatory, not optional.
- Stores XML acquisition is a separate explicit step unless the staging script
  is extended to download it.
- Store ID strategy must be reconciled across all artifacts.
- Duplicate evidence must be preserved or blocked before collision/import.
- Canonical reuse must keep exactly-one global barcode reuse separate from
  advisory source metadata drift.
- Committed evidence must be compact by contract; full dumps stay local.

## Implementation Plan

### Phase 0 - Plan, Branch, And Baseline

- Work on branch `codex/tiv-taam-operational-import`.
- Keep the RALPLAN context under `.omx/context/`.
- Commit this durable plan under `docs/plans/` and index it in
  `docs/PLAN_INDEX.md`.
- Clone the local candidate DB:

```bash
createdb meital_combined_tiv_taam_local_20260628 \
  --template meital_combined_osher_ad_local_20260627
```

- Capture baseline counts for `chains`, `stores`, `import_snapshots`,
  `staging_price_rows`, `staging_promo_rows`, `canonical_products`,
  `source_products`, `product_aliases`, `store_prices`,
  `effective_store_prices`, and `chain_short_code_candidates`.

### Phase 1 - Config, Safety Gates, And Tests

Add Tiv config and allowlists to:

- `web/scripts/db/stage-official-catalog.mjs`
- `web/scripts/db/report-full-chain-source-code-collisions.mjs`
- `web/scripts/db/import-full-chain-catalog.mjs`
- `web/scripts/db/backfill-published-prices-store-metadata.mjs`
- `web/package.json` convenience aliases.

Add implementation support and tests for:

- `PriceFull7290873255550-000-002-20260628-004004.gz` parsing and sub-chain
  preservation.
- `PromoFull7290873255550-000-002-20260628-004004.gz` parsing.
- `Stores7290873255550-000-20260627-050502.xml` metadata parsing.
- Latest `Stores` XML download/manifest support, or a separate reusable helper
  with manifest evidence.
- Duplicate staging groups:
  - safe same-identity duplicate selects the cheaper row and emits evidence;
  - conflicting duplicate identity is blocked, not silently collapsed.
- Existing-canonical reuse:
  - name/manufacturer drift remains accepted with advisory differences;
  - quantity/unit/pack differences on exactly-one existing global canonical are
    accepted as advisory source metadata drift when both sides expose
    comparable values;
  - multiple existing canonicals for one global barcode still block reuse.
- Compact collision report mode with sample limits.
- Negative DB-write tests for non-allowlisted database URLs.

Run focused Vitest suites, then code review, GitHub-comment check if a PR exists,
fix findings, and commit.

### Phase 2 - Download And Stage Tiv Files Locally

Run the staging flow against:

- `--portal-chain tiv_taam`
- `--portal-username TivTaam`
- `--all-latest-stores`
- `--include-promos`
- `--database-url postgresql:///meital_combined_tiv_taam_local_20260628`
- raw dirs under `data/official-catalogs/tiv-taam/`.

Download the latest `Stores7290873255550...xml` explicitly and write its path,
hash, source file name, and timestamp into committed evidence.

Committed evidence should be compact:

- `docs/data/tiv-taam-full-catalog-manifest-2026-06-28.json`
- `docs/data/tiv-taam-full-catalog-staging-summary-2026-06-28.json`

Full staging rows, full duplicate groups, and full raw downloads stay under
ignored local paths unless separately justified.

Stop before import if:

- latest file selection cannot explain represented stores;
- filename identity disagrees with XML `ChainID` / `SubChainID` / `StoreID`;
- duplicate groups contain unresolved conflicting identity;
- store coverage cannot be reconciled with the latest Stores XML.

Run review, GitHub-comment check if applicable, fix findings, and commit.

### Phase 3 - Store Metadata Backfill

Run `backfill-published-prices-store-metadata.mjs --chain tiv_taam` with the
downloaded Stores XML and manifest.

Required outputs:

- `docs/data/tiv-taam-store-metadata-backfill-2026-06-28.json`
- `docs/data/tiv-taam-store-metadata-backfill-verify-2026-06-28.json`

Required gates:

- Preserve official store names and addresses.
- Keep numeric/opaque city fields as raw codes unless textual city evidence is
  present.
- Require one consistent `store_id_strategy` across manifest, metadata write,
  metadata verify, staging summary, and later import reports.
- Stop if metadata rows and PriceFull store coverage require unexplained
  placeholders.

Run review, GitHub-comment check if applicable, fix findings, and commit.

### Phase 4 - Collision, Duplicates, And Canonical Reuse

Run the full-chain collision report for `--chain tiv_taam` against the staged
summary/full local fixture and the local DB.

Required classifications:

- `accepted_global`
- `accepted_existing_global_canonical`
- `accepted_chain_private`
- `blocked_global_barcode_canonical_conflict`
- advisory structured metadata differences on accepted existing canonicals
- `blocked_conflicting_identity`
- `blocked_weighted_internal`
- `blocked_unsupported_code`

Required outputs:

- committed compact summary:
  `docs/data/tiv-taam-source-code-collision-summary-2026-06-28.json`
- ignored local full report if needed for debugging.

Stop before runtime import if:

- an item code maps to conflicting Tiv identities;
- one global barcode maps to multiple existing canonical products;
- duplicate groups were collapsed without enough evidence.

Run review, GitHub-comment check if applicable, fix findings, and commit.

### Phase 5 - Local Runtime Import

Run import dry-run, write, and verify-only for `--chain tiv_taam`.

Required outputs:

- `docs/data/tiv-taam-full-catalog-import-dry-run-2026-06-28.json`
- `docs/data/tiv-taam-full-catalog-import-db-state-2026-06-28.json`
- `docs/data/tiv-taam-full-catalog-import-verify-2026-06-28.json`

The DB-state artifact is the durable post-write evidence: it must be generated
from direct local SQL counts after the write and must prove store prices,
effective prices, promo audit rows, inactive new global aliases, and zero
private `barcode_global` aliases.

Required behavior:

- Upsert Tiv chain and accepted stores.
- Write accepted global and private source products, store prices, and regular
  `effective_store_prices`.
- Reuse exactly-one existing global canonical product IDs.
- Do not activate aliases.
- Do not write private codes as `barcode_global` aliases.
- Apply only existing `safe_effective_price` promo rows.

Run review, GitHub-comment check if applicable, fix findings, and commit.

### Phase 6 - Runtime Exact-Source Integration

Mandatory runtime changes:

- Add `7290873255550` to the runtime exact-source chain-code allowlist.
- Add `tiv_taam` to supported chain key types/classifiers in:
  - `web/src/lib/server/mvp-catalog-repository.ts`
  - `web/src/lib/backend/runtime-matcher.ts`
  - `web/src/app/api/scan/route.ts`
- Recognize `tiv_taam`, `Tiv Taam`, `טיב טעם`, and chain code
  `7290873255550`.

Mandatory non-changes:

- Do not add `tiv_taam` to short-code SQL allowlists.
- Do not add `tiv_taam` to short-code candidate materialization.
- Do not make Tiv eligible in `isChainShortCodeMatchingChain`.

Required tests:

- Tiv exact global/source lookup returns operational rows from the local DB.
- Tiv private rows require Tiv receipt context.
- Tiv short-code candidates remain disabled.
- Existing Shufersal/Rami/Carrefour/Osher runtime smokes still pass.

Run review, GitHub-comment check if applicable, fix findings, and commit.

### Phase 7 - Regression, Real-Receipt E2E, And PR

Run targeted and broad checks:

- focused Vitest suites for changed CLIs/runtime code;
- `pnpm --dir web test` or the broadest practical Vitest regression;
- `pnpm --dir web lint`;
- local runtime exact-code SQL/readback against
  `meital_combined_tiv_taam_local_20260628`;
- real-receipt e2e with available Shufersal, Rami Levy, and Carrefour receipt
  images, reporting parsed-row survival, cheaper rows,
  matched-but-not-cheaper rows, and true unmatched rows.

Do not claim Tiv receipt/private-code e2e coverage until a real Tiv receipt is
available.

Update:

- `docs/data/tiv-taam-local-operational-import-2026-06-28.md`
- `docs/data/INDEX.md`
- `docs/STATUS.md` if the local operational status changes.

Open a PR to `main` only after the final review and verification pass.

## Evidence Size Contract

- Raw official files stay ignored under `data/official-catalogs/tiv-taam/`.
- Full staging, collision, duplicate, and import dumps stay under ignored local
  scratch paths by default.
- Committed JSON artifacts should be summaries with counts, sample rows,
  sample conflicts, hashes, and input refs.
- Any committed evidence artifact over roughly 1 MB needs an explicit note in
  the phase commit explaining why a sampled version was insufficient.

## Review And Commit Gates

After each phase:

1. Run the focused verification for that phase.
2. Run `$code-review` with code-reviewer and architect perspectives.
3. Run `$github:gh-address-comments`; before a PR exists this should record
   that there are no PR review comments to address.
4. Fix actionable findings.
5. Commit with the Lore commit protocol.

## Stop Rules

- Stop before staging if portal login/listing cannot be reproduced with
  `TivTaam` and a blank password.
- Stop before metadata/import if Stores coverage and selected PriceFull coverage
  cannot be reconciled.
- Stop before import if duplicate or canonical conflict gates cannot prove
  identity safety.
- Stop before PR if existing-chain receipt e2e regresses.
- Stop before production. Production promotion requires merge to `main` plus a
  separate reviewed production import/deploy plan.

## ADR

### Decision

Import Tiv Taam by extending the generic published-prices staging, collision,
metadata, import, and runtime exact-source paths. Keep all execution local until
after PR merge and a separate production-promotion plan.

### Drivers

- Preserve exact-code-first, fail-closed behavior.
- Let Tiv global barcodes compete cross-chain.
- Keep private and short-code behavior conservative without Tiv receipt proof.
- Avoid divergent chain-specific importer forks.

### Consequences

- More test and evidence work is required before the first data write.
- Tiv private-code receipt behavior cannot be fully proven without a Tiv
  receipt.
- Production remains intentionally behind local evidence.

### Follow-Ups

- Add Tiv receipt fixtures when available.
- Evaluate Tiv short-code rules only if real receipts show short-code printing.
- After merge to `main`, prepare a production-promotion plan with backup,
  compact runtime import, readback, live health, and real receipt smoke.

## Agent Roster And Launch Hints

Useful agent roles:

- `executor`: own implementation phases and commits.
- `test-engineer`: harden duplicate, canonical, runtime, and CLI tests.
- `code-reviewer`: phase review.
- `architect`: boundary review for local/prod, identity, and runtime safety.
- `verifier`: final regression/e2e evidence.
- `git-master`: PR/commit history hygiene if needed.

Suggested execution shape: a single executor can complete this safely because
the scripts share code paths; use subagents for bounded review/test tasks after
each phase.

Team launch hint if parallel execution is needed:

```bash
omx team --plan docs/plans/tiv-taam-full-catalog-operational-import-2026-06-28.md
```

Verification path: every phase must return test output, code-review findings,
GitHub-comment status, commit hash, and any known verification gap before the
next phase starts.
