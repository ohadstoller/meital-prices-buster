# Test Spec: Source/OCR/Alias Next Gates Refresh

## Targeted Tests

- `node --check web/scripts/backend-readiness/mvp-e2e-evidence-packet-report.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/mvp-e2e-evidence-packet-report-cli.test.ts src/lib/__tests__/ocr-benchmark-ground-truth-report-cli.test.ts --pool=forks --maxWorkers=1`

## Report Verification

- Regenerate `docs/data/ocr-benchmark-ground-truth-report-2026-06-17.json`.
- Regenerate `docs/data/mvp-e2e-evidence-packet-2026-06-17.json`.
- Verify all generated JSON with `jq empty`.
- Verify the evidence packet includes:
  - Railway connected false and `source_repo = null`.
  - 10 OCR pending slots but 0 usable redacted receipts.
  - 4 one-chain packets with explicit keep-blocked decisions.
  - 0 strict import candidates and controlled import non-runnable.
  - DB/import/OCR-feed/alias/fuzzy/live-proof capability flags false.
- Include a positive strict-candidate test proving candidate presence makes strict import review available but still keeps controlled import non-runnable and `mayRunControlledImport=false`.

## Broader Verification

- Run `pnpm --dir web exec tsc --noEmit`.
- Run `pnpm --dir web test`.
- Run `pnpm --dir web lint`.
- Inspect changed files for secrets, raw receipt paths, and accidental capability promotion.

## Deployment

This batch does not change app runtime code. Deploy only if the repository package/runtime surface changes in a way Railway should reflect. GitHub auto-deploy remains verified only by `source.repo` readback after the dashboard/auth gate is completed.
