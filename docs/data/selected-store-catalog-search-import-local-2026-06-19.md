# Selected-Store Catalog Search Import - Local Verification - 2026-06-19

## Outcome

The controlled selected-store catalog-search import path is implemented and
verified against the disposable local Postgres database
`meital_runtime_candidate_e2e_20260619_2008`.

This slice makes planner-approved official selected-store rows searchable in
database truth tables, but it does not activate aliases, enable fuzzy matching,
or promote broad live proof.

## Input

- Planner artifact:
  [`selected-store-catalog-search-import-plan-2026-06-19.json`](./selected-store-catalog-search-import-plan-2026-06-19.json)
- Staging snapshot: `11`
- Selected stores:
  - Shufersal `179`
  - Rami Levy `055`

The dry-run inspected `12,959` selected-store staging rows and classified:

- `10,312` accepted new import candidates;
- `11,320` accepted source rows;
- `1,045` blocked rows or groups;
- `312` chain-private source-code rows;
- `594` ambiguous global-code groups;
- `139` unsupported barcode-kind rows.

## Local Write / Verify Evidence

Artifacts:

- Dry-run:
  [`selected-store-catalog-search-import-dry-run-2026-06-19.json`](./selected-store-catalog-search-import-dry-run-2026-06-19.json)
- Local write:
  [`selected-store-catalog-search-import-local-write-2026-06-19.json`](./selected-store-catalog-search-import-local-write-2026-06-19.json)
- Local verify:
  [`selected-store-catalog-search-import-local-verify-2026-06-19.json`](./selected-store-catalog-search-import-local-verify-2026-06-19.json)
- Read-only evaluator rerun:
  [`selected-store-catalog-search-import-evaluator-2026-06-19.json`](./selected-store-catalog-search-import-evaluator-2026-06-19.json)

Verified local DB counts:

- `10,303` inactive imported barcode aliases;
- `11,304` imported source products;
- `11,304` imported store-price rows;
- `10,303` content-bound alias rows;
- `11,304` content-bound source-product rows;
- `11,304` content-bound store-price rows;
- `9` candidates skipped because existing source rows had incompatible or
  missing source-policy evidence.

The verify command checks content-bound alias/source/price fields, including
import policy, barcode kind, identity rule, source evidence refs, selected
store refs, source row metadata, price, unit price, snapshot date, and canonical
price cache consistency.

Existing source rows are reusable only when the prior row has a compatible
policy and the same canonical key, identity rule, store ref, and barcode kind.
The write and verify artifacts include a bounded
`skipped_conflicting_candidates_sample` so skipped rows remain auditable.

## Capability Flags

The write artifact has truth-table write flags true only for the controlled
local import:

- `canonicalProductsWritten=true`
- `sourceProductsWritten=true`
- `storePricesWritten=true`

The following remain false:

- `activeAliasesWritten=false`
- `aliasActivationAllowed=false`
- `fuzzyMatchingAllowed=false`
- `liveProofPromoted=false`

The verify-only artifact keeps all write flags false because it is read-only.

## Evaluator Status

The existing MVP DB source-of-truth evaluator exits invalid after this broader
local catalog import. That is expected for this slice and is not treated as a
row-write failure.

Why it invalidates:

- the evaluator still expects the older 11-product proof-scope counts;
- local DB now contains `10,908` canonical products, `12,511` source products,
  and `10,908` inactive aliases;
- old 52-case exact-code expectations produce `3` wrong-canonical /
  false-positive rows against the expanded search catalog;
- the active-alias proof needs the current manifest/evaluator semantics rather
  than the older proof-scope constants.

The next strict task is to add expanded-catalog evaluator/readiness semantics
before any local/live release smoke can claim the broader import as an MVP
proof gate.

## Review Follow-Up

Code review found the write artifact was temporarily zero bytes while it was
being regenerated. The artifact has since been refreshed and validates with
`jq`.

Architectural review raised a WATCH about existing-row compatibility being too
policy-only before future live writes. The importer now checks compatible
existing rows against canonical key, identity rule, store ref, and barcode kind
before updating; mismatches are skipped and surfaced in the evidence sample.

## Verification Commands

```bash
pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-catalog-search-import-cli.test.ts --pool=forks --maxWorkers=1
node --check web/scripts/db/import-selected-store-catalog-search.mjs
DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web db:import:selected-store-catalog-search -- --write
DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web db:verify:selected-store-catalog-search
DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --dir web db:verify
DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web db:evaluate:mvp-source-of-truth
```

The evaluator command is expected to exit non-zero until the expanded-catalog
evaluator/readiness gate is implemented.

## Next Gate

The expanded-catalog evaluator/readiness report is now implemented in
[`expanded-catalog-readiness-2026-06-19.md`](./expanded-catalog-readiness-2026-06-19.md)
and [`expanded-catalog-readiness-2026-06-19.json`](./expanded-catalog-readiness-2026-06-19.json).

The next gate is local mocks-off OCR/API/browser E2E against the expanded local
DB. That smoke should distinguish:

- safe searchable exact-code source truth;
- inactive import aliases;
- active approved receipt-name aliases;
- single-source searchable canonicals that do not prove cross-store equivalence;
- customer-facing strictly-cheaper evidence;
- blocked ambiguous global-code groups;
- disabled fuzzy/runtime candidate gates.

Only after that local gate passes should Railway live smoke be rerun as release
evidence.
