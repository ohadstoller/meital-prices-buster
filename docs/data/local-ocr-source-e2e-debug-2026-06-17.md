# Local OCR / Source E2E Debug - 2026-06-17

## Scope

Railway auth/deploy/source connection is blocked for this batch, so this pass stayed local and read-only except for parser/report code and documentation updates.

## Results

- Hebrew receipt parser now rejects shipping/service-fee rows such as `דמי משלוח - אחר א 7290000000091 29.90` even when they contain a source-like code and price.
- OCR benchmark ground truth now has `3` expected-total labels.
- OCR benchmark metrics remain fail-closed: precision `0.972973`, recall `1`, exact source-code extraction `1`, exact item-price extraction `1`, receipt-total detection `0`, stale coverage false positives `1`.
- Source-import readiness now blocks the shipping row as `blocked_non_product_or_shipping`, so it cannot become a strict import candidate or one-chain source packet.
- Selected proof-store candidate search still has `0` new strict import candidates.
- Broader official source inspection still has `0` strict import candidates and `1` source-identity-only candidate (`7290000189192`).
- Controlled import/evaluator/live-smoke promotion was skipped because strict candidate count stayed `0`.

## Local E2E Status

Local Google Vision variables are present in `web/.env.local`, but no local shell or `web/.env.local` `DATABASE_URL` / `TEST_DATABASE_URL` is configured. Because `/api/scan` is DB-backed, full local browser/API E2E is blocked until a local database URL is available or Railway auth is restored.

## Verification

- `pnpm --dir web exec vitest run src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/ocr-benchmark-metrics-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/receipt-source-import-readiness-report-cli.test.ts src/lib/__tests__/broader-source-evidence-inspection-report-cli.test.ts src/lib/__tests__/broader-source-coverage-decision-report-cli.test.ts src/lib/__tests__/alias-source-review-packet-report-cli.test.ts --pool=forks --maxWorkers=1`
- `node --check web/scripts/ocr/receipt-source-import-readiness-report.mjs`
- `node --check web/scripts/ocr/ocr-benchmark-metrics-report.mjs`
- Regenerated OCR/source/alias/promotion/evidence JSON reports under `docs/data/`.

## Remaining Gates

- Rerun OCR coverage with the parser guard so the stale false-positive metric can clear.
- Implement or expose receipt-total detection from OCR/parser output before total detection can pass.
- Provide local DB config or restore Railway auth before full DB-backed local browser/API E2E.
- Keep import/evaluator/live proof blocked until strict source candidates exist.
