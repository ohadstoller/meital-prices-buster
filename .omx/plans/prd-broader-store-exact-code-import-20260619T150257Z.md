# PRD: Broader Store Exact-Code Import Slice

## Decision

Implement a controlled broader-store exact-code import/evaluator slice for the two candidates surfaced by `docs/data/current-receipt-runtime-gap-report-2026-06-19.json`.

This is a strict MVP proof expansion, not a broad catalog import and not alias/fuzzy matching activation.

## Scope

- Accept exactly the report rows whose decision status is `candidate_for_broader_store_exact_code_import`.
- Use only each candidate's `source_evidence.cheapest_official_source_row`.
- Require official source price to be strictly lower than receipt unit price.
- Resolve or create only the broader proof store rows needed for those official source rows.
- Write controlled `canonical_products`, inactive barcode `product_aliases`, `source_products`, `store_prices`, and an import snapshot only if dry-run validation passes.
- Extend evaluator controlled-count expectations so broader proof-store rows are explicit and cannot look like drift.
- Rerun DB source-of-truth evaluator with the import report.
- Run local OCR/API/browser smoke only after evaluator proof is clean.

## Exclusions

- No runtime fuzzy matching.
- No active alias activation.
- No manual production truth from receipt codes.
- No broad Shufersal/Rami Levy full-catalog import.
- No broad arbitrary Hebrew receipt support claim.
- No deletion or reset of existing DB data.
- No unrelated docs/architecture edits.

## Safety Rules

- The import report must expose fail-closed capability flags:
  - `activeAliasesWritten=false`
  - `aliasActivationAllowed=false`
  - `fuzzyMatchingAllowed=false`
  - `liveProofPromoted=false`
- The import report must include counts for broader proof stores, canonical rows, source rows, inactive aliases, and store prices.
- Existing conflicting source products or active barcode aliases must block the write.
- The evaluator must accept the import report only when policy flags and counts are consistent.
- Runtime and docs may claim only controlled exact-code broader-store proof.

## Implementation Slices

1. Add report-driven import support for broader-store exact-code candidates.
2. Add evaluator support for broader proof-store counts.
3. Add tests for dry-run planning, evaluator acceptance, and policy rejection.
4. Run dry-run, write/verify if DB access works, then evaluator.
5. Run local OCR/API/browser smoke if evaluator is clean.
6. Update docs/status/evidence and commit/push.

## Acceptance Criteria

- Dry-run report accepts exactly `8410376061772` and `8410376064353`.
- Write/verify report records exactly two accepted candidates, two source rows, two store prices, two inactive aliases, and explicit broader proof-store count.
- Evaluator exits valid with zero false positives and zero wrong-canonical matches.
- Local OCR/API/browser smoke either shows improved controlled exact-code matches or documents the remaining blocker.
- Docs/status explain the proof scope without claiming fuzzy or arbitrary receipt support.
