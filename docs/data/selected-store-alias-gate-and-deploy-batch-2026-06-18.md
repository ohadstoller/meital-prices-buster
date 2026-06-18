# Selected-Store Alias Gate And Deploy Batch

Date: 2026-06-18

## Scope

This batch follows the selected-store catalog expansion and covers:

- selected-store source-backed alias review packet,
- alias promotion/evaluator decision,
- OCR/API/browser smoke rerun,
- selected-store import performance hardening,
- Railway GitHub source-binding verification.

## Guardrails

- Do not manually enter receipt codes as production truth.
- Do not activate fuzzy matching.
- Do not activate new aliases unless the promotion gate proves zero false positives, zero wrong-canonical matches, zero ambiguous aliases, and source-reviewed true-positive coverage.
- Do not promote broad arbitrary Hebrew receipt support from this evidence.

## Starting Evidence

- Selected-store catalog expansion imported and verified 1,581 official same-global-barcode candidates across Shufersal store `179` and Rami Levy store `055`.
- The DB has 1,592 canonical products, 3,184 source products, 1,592 inactive barcode aliases, 2 active Cocoa Pebbles receipt-name aliases, and 3,199 store-price rows.
- The selected-store alias gate currently remains blocked because the new evaluator-eligible candidate lacks true-positive gold/source-review coverage.

## Completion Evidence

- Source-backed alias packet: [`source-backed-alias-candidates-selected-store-next-gate-2026-06-18.json`](./source-backed-alias-candidates-selected-store-next-gate-2026-06-18.json)
  - 40 parsed OCR rows inspected.
  - 5 source-backed receipt rows against selected-store staging.
  - 15 review-only candidates.
  - 1 evaluator-eligible candidate.
  - 10 ambiguous normalized aliases in the review packet.
- Promotion gate: [`alias-promotion-gate-selected-store-next-gate-2026-06-18.json`](./alias-promotion-gate-selected-store-next-gate-2026-06-18.json)
  - Status: `blocked_alias_promotion_gate_not_clear`.
  - False positives: `0`.
  - Wrong-canonical matches: `0`.
  - Blocker: evaluator-eligible candidate lacks true-positive gold/source-review coverage.
- Activation dry-run: [`approved-alias-activation-selected-store-next-gate-dry-run-2026-06-18.json`](./approved-alias-activation-selected-store-next-gate-dry-run-2026-06-18.json)
  - Status: `blocked_gate_not_approved`.
  - New active aliases written: `0`.
- Import performance hardening:
  - Repeated Railway selected-store expansion write now preflights existing rows and returns `write_verified_existing_noop` only when existing inactive aliases, source rows, and selected-store prices are content-bound to the current staged evidence.
  - Evidence: [`selected-store-catalog-expansion-railway-fast-refresh-2026-06-18.json`](./selected-store-catalog-expansion-railway-fast-refresh-2026-06-18.json)
  - Verified content-bound rows: 1,581 inactive aliases, 3,162 source rows, and 3,162 store-price rows.
  - No canonical/source/alias/store-price rows were written by the fast refresh.
- DB evaluator: [`db-source-of-truth-evaluator-after-selected-store-next-gate-2026-06-18.json`](./db-source-of-truth-evaluator-after-selected-store-next-gate-2026-06-18.json)
  - Status: `blocked_db_source_of_truth_evaluator`.
  - False positives: `0`.
  - Approved Cocoa Pebbles active-alias proof remains verified.
  - New selected-store aliases remain unapproved.
- OCR/API/browser smoke:
  - Live Railway browser smoke passes with `1` matched product and `7` unmatched or filtered OCR rows: [`live-selected-store-next-gate-ocr-browser-smoke-2026-06-18.json`](./live-selected-store-next-gate-ocr-browser-smoke-2026-06-18.json)
  - Local API/OCR/share smoke passes with `1` matched product and `7` unmatched or filtered OCR rows: [`local-selected-store-next-gate-ocr-api-smoke-2026-06-18.json`](./local-selected-store-next-gate-ocr-api-smoke-2026-06-18.json)
  - Local browser upload smoke is blocked by current local UI locator/upload-flow drift while live browser smoke still passes: [`local-selected-store-next-gate-ocr-browser-smoke-2026-06-18.json`](./local-selected-store-next-gate-ocr-browser-smoke-2026-06-18.json)
- Railway source binding:
  - [`railway-source-binding-check-selected-store-next-gate-2026-06-18.json`](./railway-source-binding-check-selected-store-next-gate-2026-06-18.json) still reports `web.source.repo = null`.
  - Manual CLI deploy remains available; deployment `e91ac6cd-de4d-4dd4-9e78-bd6ab218f95e` from commit `95ec503` reached `SUCCESS`/`RUNNING` after this batch, and GitHub auto-deploy remains pending.

## Next Blockers

- Review/approve source-backed aliases with true-positive coverage before any new alias activation.
- Add a current-UI browser smoke path or test hook for the local `/scan -> /scan/preview -> /scan/processing` upload flow.
- Bind Railway `web` to the GitHub source through dashboard or a known-safe Railway GraphQL source mutation.
- Keep fuzzy matching disabled until a separate evaluator-proven promotion slice.
