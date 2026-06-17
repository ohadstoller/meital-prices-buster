# Test Spec — Live Deployed E2E Next Batch

## Task 1 Verification

Run:

```bash
pnpm --dir web smoke:live -- \
  --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg \
  --expect-ocr \
  --expect-live-price-comparison \
  --browser
```

Expected:

- `/api/health` reports DB configured/reachable/schema-ready.
- `/api/scan` returns a session, products array, unmatched products array, OCR test-only intake, and live price comparison capability true.
- Matched product count is at least 2 for the controlled receipt if the current deployed app is at or after the receipt-overlap deployment.
- `/api/chat-step` returns products.
- `/api/share` returns PNG bytes.
- Browser homepage exposes the upload entry point.

If the deployed commit lags behind local `main`, record that separately and do not treat it as a code failure.

## Task 2 Verification

Run Railway read-only status checks through the Railway skill conventions:

- `railway whoami --json`
- `railway status --json`
- any non-destructive service/source inspection supported by CLI/API

Expected:

- Current project/service/environment are identified.
- Source/deploy trigger state is recorded.
- If source linking cannot be completed non-interactively, the blocker is documented with the exact missing auth/action.

## Task 3 Verification

If UI code changes:

- targeted component/store tests if available
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`

Browser smoke if the result view behavior changes materially.

## Task 4 Verification

The strategy artifact must:

- cite current selected-store result: `0` new safe import candidates
- list safe expansion options and decision gates
- preserve no-manual-code-entry, source-evidence, evaluator, alias, fuzzy, OCR, and DB-write blockers

## Task 5 Verification

The OCR benchmark template/schema must:

- contain no raw image paths, filenames, secrets, or provider payloads
- include receipt metadata placeholders, redaction state, product lines, prices, totals, and eligibility decisions
- fail closed by default with acceptance fields pending/false

Static validation should be added if executable code/schema is introduced.
