# Test Spec: Backend Evidence Input Batch

## Receipt Input Acceptance Path

Run focused tests proving:

- current acceptance scaffold report is `blocked_receipt_input_acceptance_scaffold`;
- accepted receipt inputs remain 0;
- local surrogates and local receipt corpus are not accepted as evidence;
- all OCR/runtime/evaluator/API/DB/Railway/live-proof flags are false;
- raw image path/filename/hash/dimensions/EXIF/OCR/provider fields fail closed if added to committed scaffold artifacts.

CLI smoke:

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/receipt-input-acceptance-scaffold.test.ts src/lib/backend-readiness/__tests__/receipt-input-acceptance-scaffold-cli.test.ts
pnpm --silent --dir web exec tsx scripts/backend-readiness/receipt-input-acceptance-scaffold-report.ts --format=json
```

## Selected-Product Evidence Gap Report

Run focused tests proving:

- current report is blocked-valid;
- selected product totals are exact: 24 products, 9 resolved, 5 partial, 5 conflict, 5 missing/insufficient;
- accepted row totals are exact: 11 Shufersal rows, 12 Rami Levy rows, 23 total;
- per-product unresolved rows include store-level status and blockers;
- barcode blocker buckets include 3 partial one-chain cases, 2 unresolved/excluded cases, 0 gate-clearable cases;
- all import/runtime/evaluator/alias/live-proof flags are false;
- missing or malformed source-resolution evidence fails closed.

CLI smoke:

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/selected-product-evidence-gap-report.test.ts src/lib/backend-readiness/__tests__/selected-product-evidence-gap-report-cli.test.ts
pnpm --silent --dir web exec tsx scripts/backend-readiness/selected-product-evidence-gap-report.ts --format=json
```

## Regression Checks

After implementation:

```bash
pnpm --dir web test
pnpm --dir web typecheck
pnpm --dir web lint
pnpm --silent --dir web backend:static-mvp-readiness-report
```

Expected state:

- static readiness remains blocked-valid;
- no DB/OCR/API/frontend/deployment work is triggered;
- no raw receipts are staged for git.
