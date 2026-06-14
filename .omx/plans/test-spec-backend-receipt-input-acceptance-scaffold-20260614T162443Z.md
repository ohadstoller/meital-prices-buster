# Test Spec: Backend Receipt Input Acceptance Scaffold

Created: 2026-06-14T16:24:43Z

## Unit Tests

- Current scaffold report emits `blocked_receipt_input_acceptance_scaffold`.
- It reports four official receipt placeholders, four candidate rows, four missing accepted inputs, zero accepted/evaluator/live-proof/OCR-ready rows, and one excluded local surrogate.
- Rows preserve Shufersal/Rami placeholder refs, chain/store refs, future accepted input kind options, required line-count/overlap/near-miss gates, and candidate surrogate IDs.
- Unknown/other-chain surrogate remains excluded.
- Invalid reports are produced for:
  - missing or duplicate candidate rows
  - unknown/other-chain surrogate assigned to a placeholder
  - raw image path/filename/hash/dimension fields
  - OCR lines, manual-demo lines, or accepted receipt lines present
  - any acceptance/readiness/source-resolution update flag set true
  - source-resolution evidence/schema update permission
  - upstream receipt-input contract drift

## CLI Tests

- Default CLI emits deterministic blocked-valid JSON with exit code 0.
- `--scaffold`, `--manifest`, `--surrogates`, `--line-fixtures`, `--source-resolution-evidence`, and `--source-resolution-schema` overrides work without `DATABASE_URL` or `TEST_DATABASE_URL`.
- Semantic invalid scaffold emits JSON with exit code 1.
- Unsupported arguments, missing values, missing files, and malformed JSON fail with stderr-only exit code 1.

## Static Artifact Tests

- JSON artifact shape is strict.
- Schema uses `additionalProperties: false` at scaffold, row, future input, gate, line, and readiness boundaries.
- Artifact text does not contain raw receipt paths, filenames, hashes, dimensions, EXIF, OCR output, provider output, or positive readiness claims.
- Candidate receipt refs exactly match the official receipt placeholders.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/receipt-input-acceptance-scaffold.test.ts src/lib/backend-readiness/__tests__/receipt-input-acceptance-scaffold-cli.test.ts src/lib/backend-readiness/__tests__/receipt-input-acceptance-scaffold-static.test.ts`
- `pnpm --silent --dir web exec tsx scripts/backend-readiness/receipt-input-acceptance-scaffold-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`
