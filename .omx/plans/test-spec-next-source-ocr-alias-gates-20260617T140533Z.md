# Test Spec: Next Source/OCR/Alias Gates Batch - 2026-06-17

## Target Checks

- `node --check` for changed report scripts.
- Targeted Vitest:
  - `mvp-e2e-promotion-queue-report-cli.test.ts`
  - `mvp-e2e-evidence-packet-report-cli.test.ts`
  - `ocr-benchmark-ground-truth-report-cli.test.ts`
- Full `pnpm --dir web test`.
- `pnpm --dir web exec tsc --noEmit`.
- `pnpm --dir web lint`.
- JSON sanity checks with `jq` for:
  - OCR label counts and blockers.
  - Promotion queue OCR blockers.
  - Aggregate controlled import/live proof capability flags.
  - Railway auth/source blockers.
- Scoped secret/local-path scan over committed files.

## Expected Outcomes

- OCR benchmark report:
  - `usable_redacted_receipts = 10`
  - `labeled_product_lines = 0`
  - no `redacted_ground_truth_receipts_required` blocker
  - `human_product_line_labels_required` remains present
  - all runtime/feed/import/alias/live-proof flags remain false
- Promotion queue:
  - `promotable_now = 0`
  - OCR queue requests human labels and metrics, not more redacted receipts
  - DB import/evaluator/runtime/live-proof queues remain blocked
- Aggregate packet:
  - `strict_import_candidate_count = 0`
  - `controlled_import_runnable = false`
  - `mayRunControlledImport = false`
  - `mayPromoteBroadLiveProof = false`
- Railway source:
  - GitHub auto-deploy remains blocked and documented if auth/source connection cannot complete.

## Non-Goals

- No live Railway deployment is required for this docs/report/tooling batch.
- No source import, store-price import, OCR provider benchmark run, alias activation, or browser E2E promotion is expected.
