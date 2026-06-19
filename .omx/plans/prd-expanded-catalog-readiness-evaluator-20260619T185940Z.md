# PRD: Expanded Catalog Readiness Evaluator

## Decision

Add a separate expanded-catalog readiness report for the selected-store catalog-search import. Keep the older MVP DB source-of-truth evaluator unchanged so it continues to guard the small proof-scope contract.

## Drivers

- The local catalog-search import now contains broad searchable official rows, so the old proof-scope count assertions are intentionally obsolete for this lane.
- The product must stay fail-closed: searchable catalog evidence is not the same as active alias, fuzzy matching, live proof, or arbitrary receipt support.
- The next slices need machine-readable evidence that future runtime/API/browser smoke can inspect before claiming broader readiness.

## Scope

- Add a read-only DB/report CLI for expanded selected-store catalog-search readiness.
- Support fixture mode for deterministic tests.
- Validate import report policy/capability flags before trusting it.
- Validate DB/readiness counts:
  - imported inactive barcode aliases,
  - source rows,
  - store-price rows,
  - content-bound counts when provided by import verify evidence,
  - active aliases for imported barcode rows must remain `0`,
  - skipped conflicting candidates remain blocked.
- Emit capability flags that make future consumers fail closed.
- Add docs/evidence/status updates.

## Exclusions

- No canonical/source/store-price writes.
- No active alias writes.
- No fuzzy/name runtime matching changes.
- No API/frontend changes.
- No OCR/parser changes.
- No Railway write/deploy/live smoke.
- No clearing of broad live-proof gates.

## Acceptance Criteria

- A package script exists for the expanded-catalog readiness report.
- The report exits valid/blocked when imported rows are content-bound and fail-closed capability flags are preserved.
- The report exits invalid when active aliases for imported barcode rows are present or content-bound counts drift.
- Tests cover success and invalid cases without a live DB.
- `docs/STATUS.md` and `docs/data/` document the new gate honestly.

## Verification

- Targeted Vitest for the new CLI.
- `node --check` for touched DB scripts.
- `jq empty` for generated JSON evidence.
- Typecheck and lint.
- Local DB report smoke against the disposable import DB if available.
