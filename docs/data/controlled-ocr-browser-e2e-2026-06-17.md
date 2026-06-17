# Controlled OCR Browser E2E — 2026-06-17

## Scope

Local browser proof for the controlled MVP OCR overlap path, with MSW disabled and Railway Postgres used as the backend data source.

This is a controlled test-only proof path. It does not promote arbitrary Hebrew receipt OCR, OCR benchmark acceptance, active aliases, fuzzy matching, broad source coverage, or production live proof.

## Verified Path

- Browser upload flow accepted an ignored local receipt fixture through the real `/scan` UI.
- `/api/scan` used the guarded Google Vision OCR path.
- The browser test captured the `/api/scan` response and asserted the OCR output stayed test-only with benchmark/parser/live-proof blockers.
- The parser extracted an exact UPC-A source code that exists in the seeded proof catalog.
- Runtime matching resolved the UPC-A row against Railway Postgres.
- The chat UI displayed the matched product `דגני בוקר קוקו פבלס 311 גרם`.
- The UI displayed the receipt price `₪21.60` and selected-store comparison price `₪21.90`.
- The chat flow reached the share page and rendered the share handoff.

## Command

```bash
DATABASE_URL=<railway-public-postgres-url> \
DATABASE_SSL_INSECURE=true \
NEXT_PUBLIC_ENABLE_MOCKS=false \
MEITAL_E2E_RECEIPT_PATH=<ignored-local-receipt-fixture> \
pnpm --dir web exec playwright test \
  --config=playwright.real-backend.config.ts \
  web/e2e/real-backend-receipt-flow.spec.ts
```

## Result

```text
1 passed (52.7s)
```

## Safety Notes

- The receipt fixture remains ignored and local-only.
- The Playwright spec skips unless `MEITAL_E2E_RECEIPT_PATH` points to an allowed local file under `/receipts`.
- The smoke asserts minimum proof data counts: 10 canonical products, 20 source products, and 18 store-price rows.
- OCR output remains `ocr_output_test_only_not_benchmark_accepted`.
- OCR benchmark, parser acceptance, and first-subset-only live-proof blockers are asserted in the browser smoke.
- Active alias matching and fuzzy matching remain disabled.
