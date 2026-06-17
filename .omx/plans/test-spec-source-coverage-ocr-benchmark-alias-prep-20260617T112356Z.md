# Test Spec: Source Coverage, OCR Benchmark, Alias Evaluator Prep

## Verification Matrix

### Source Coverage

- CLI/report exits 0.
- Report states selected-store import has 0 current safe candidates unless input evidence changes.
- Report recommends broader source inspection as source-evidence-only first.
- Report does not enable DB writes, store-price imports, alias activation, fuzzy matching, OCR acceptance, or live proof.

### OCR Benchmark Runner

- Empty template validates.
- Empty/no-label benchmark returns blocked status.
- Privacy boundary fields are enforced.
- `may_feed_matching` remains false until explicit benchmark acceptance criteria are met.
- JSON output is parseable and contains metrics placeholders when no labels exist.

### Alias Evaluator Prep

- Existing offline alias candidate report remains review-only.
- Prep/report output distinguishes candidate review from activation.
- Evaluator handoff requires source evidence and false-positive gates.
- Runtime permissions remain false.

### Live Smoke

- `pnpm --dir web smoke:live -- --receipt <ignored local fixture> --expect-ocr --expect-live-price-comparison --browser` reaches `/share`.
- Browser summary reports `mode: receipt_upload_to_share`, 2 matched rows, and 7 unmatched rows for the current controlled fixture.

## Required Commands

Run at least:

```bash
pnpm --dir web smoke:live -- --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --browser
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
```

Also run targeted CLI/tests for any new report scripts.

## Completion Evidence

Completion requires:

- Docs/status updated.
- New reports committed if generated.
- Code review completed, with findings fixed or documented.
- Commit and push to `main`.
- Deploy if runtime app code changes affect Railway behavior.
