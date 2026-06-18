# One-Store Exact-Code Cheaper Import Batch

## Objective

Promote the review-only exact-code cheaper candidate `8410376037883` into the controlled DB proof path, using official selected-store source evidence only. This slice must make the receipt line match by exact code and show a strictly cheaper official comparison price when OCR parses the code.

## Scope

- Add a DB import path for one-store exact-code cheaper candidates.
- Import only candidates backed by:
  - a parsed receipt line with global barcode shape,
  - official selected-store staging source row evidence,
  - a source price strictly lower than the parsed receipt line total,
  - no existing DB truth rows for the code, or content-bound existing rows owned by this policy.
- Import for `8410376037883`:
  - one canonical product,
  - one source product,
  - one inactive barcode alias,
  - one selected-store `store_prices` row,
  - one import snapshot with policy metadata.
- Extend the DB source-of-truth evaluator CLI so this one-store report is an additive controlled-count input.
- Rerun local and live OCR/API/browser smoke after the import.
- Build an offline fuzzy candidate report over the imported catalog as review-only planning/tooling.

## Constraints

- Do not manually enter receipt codes as production truth; the code must be derived from the existing receipt-overlap review artifact and official staging row.
- Do not activate aliases.
- Do not enable runtime fuzzy matching.
- Do not claim arbitrary Hebrew receipt support.
- Do not clear broad live-proof gates.
- Preserve unrelated dirty files.

## Acceptance

- Dry-run report for `8410376037883` is fail-closed and shows one accepted candidate.
- Write mode inserts or verifies exactly one canonical/source/inactive-alias/store-price row for the candidate.
- Verify-only mode proves the imported rows are content-bound to the official source row.
- Evaluator accepts the additive one-store import counts and still reports zero false positives.
- OCR/API/browser smoke shows the controlled receipt match count improves for the candidate when OCR parses the code.
- Offline fuzzy candidate report is generated as review-only evidence with runtime fuzzy capability false.
