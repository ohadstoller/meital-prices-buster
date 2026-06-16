# Test Spec: Controlled OCR Price E2E MVP Batch

## Static Fixture / Contract Tests
- `pnpm --dir web exec vitest run src/lib/__tests__/mvp-canonical-seed-fixture-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/mvp-canonical-seed-import-mapping-contract-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/mvp-2chain-seed-import-approval-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-import-mvp-store-prices-cli.test.ts --pool=forks --maxWorkers=1`

Expected:
- Fixture counts are 10 canonical products, 20 source rows, 10 inactive barcode aliases.
- Existing 9 products remain `global_ean13`; only `cp_cocoa_pebbles_cereal_311g` uses `global_upca`.
- Fixture/readiness flags remain false.
- Approval checksums match the current fixture.

## Seed Import Verification
- `pnpm --dir web db:seed:mvp-proof-scope -- --dry-run --format=json`
- `pnpm --dir web db:seed:mvp-proof-scope -- --format=json`
- `pnpm --dir web db:seed:mvp-proof-scope -- --verify-only --format=json`

Expected:
- Non-destructive import only.
- 10 canonical products.
- 20 source products.
- 10 inactive product aliases.
- 0 active seed aliases.
- Store prices unchanged until the price import slice.

## Store-Price Import Verification
- `pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json`
- `pnpm --dir web db:import:mvp-store-prices -- --format=json`
- `pnpm --dir web db:import:mvp-store-prices -- --verify-only --format=json`

Expected:
- 18 store-price rows.
- Two rows for source code `884912129512`.
- Shufersal price `26.90`.
- Rami Levy price `21.90`.
- Excluded/conflict products remain excluded.

## DB Evaluator Verification
- `pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web db:evaluate:mvp-source-of-truth -- --format=json`

Expected:
- 0 false positives.
- UPC-A product resolves to one canonical product, two source products, two prices.
- Alias/fuzzy/OCR production gates remain blocked unless explicitly proven.

## API / OCR Verification
- `pnpm --dir web exec vitest run src/app/api/scan/__tests__/route.test.ts src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts src/lib/server/__tests__/scan-request.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web ocr:live-corpus-smoke -- --expect-ocr`

Expected:
- OCR executes only with explicit allowed flags and configured credentials.
- OCR rows with exact source code `884912129512` become DB-backed matches.
- Non-matching OCR rows stay unmatched.
- If no local fixture extracts the UPC-A code, the smoke must report the exact no-overlap blocker.

## Frontend / E2E Verification
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- Local browser smoke with mocks off and a local ignored receipt fixture.
- `pnpm --dir web smoke:live -- --expect-live-price-comparison`
- If OCR overlap is proven: live smoke with `--receipt <ignored-local-receipt> --expect-ocr --expect-live-price-comparison`.

Expected:
- Upload -> scan -> chat-step -> share works.
- Matched-only summary math uses real DB prices.
- Unmatched OCR rows are visible/handled safely.
- Live Railway status matches the committed SHA/deploy.

