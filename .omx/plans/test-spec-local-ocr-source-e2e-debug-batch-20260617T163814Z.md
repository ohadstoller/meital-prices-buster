# Test Spec: Local OCR/Source E2E Debug Batch - 2026-06-17

## Targeted Checks

- `pnpm --dir web exec vitest run src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/ocr-benchmark-metrics-report-cli.test.ts src/lib/__tests__/ocr-benchmark-ground-truth-report-cli.test.ts src/lib/__tests__/receipt-source-import-readiness-report-cli.test.ts src/lib/__tests__/broader-source-evidence-inspection-report-cli.test.ts src/lib/__tests__/broader-source-coverage-decision-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web ocr:benchmark-ground-truth-report`
- `pnpm --dir web ocr:benchmark-metrics-report`
- `pnpm --dir web ocr:source-import-readiness`
- `pnpm --dir web ocr:broader-source-evidence`
- `pnpm --dir web ocr:broader-source-coverage-decision`

## Broader Verification

- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- Local OCR/API/browser smoke only if required env and services are available and the parser/source gates improve.

## Expected Outcomes

- Service/shipping rows with source-like codes do not become product receipt lines.
- OCR benchmark metrics may improve parser false-positive evidence, but benchmark acceptance remains blocked unless all strict thresholds pass.
- Receipt-total detection remains blocked until parser/provider output exposes totals; labeled totals alone do not permit matching feed.
- Source candidate search remains evidence-only. Controlled import/evaluator is skipped if `new_import_candidate_count = 0`.
- No live-proof or runtime matching promotion is claimed.
