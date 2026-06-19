# Test Spec: Receipt Corpus Unit-Price Evidence Hardening

## Targeted Tests

Run:

```bash
pnpm --dir web exec vitest run src/lib/__tests__/live-ocr-corpus-smoke-static.test.ts --pool=forks --maxWorkers=1
```

## Assertions

- Parsed rows keep sanitized names and no raw receipt filenames or paths.
- Matched rows with quantity evidence expose:
  - `line_total`
  - `receipt_line_total`
  - `receipt_quantity`
  - `receipt_unit_price`
- Aggregate and per-scan parsed-row shapes count rows with receipt line total, quantity, and unit price.
- OCR expected/no-products fail-closed tests still pass.

## Static Checks

Run:

```bash
git diff --check
```
