# Google Vision OCR Parser Slice - 2026-06-16

## Scope

Implemented the first image-intake OCR path for `POST /api/scan`:

- uploaded receipt images are retained in memory for request-time OCR only
- Google Vision REST text extraction is available only when `GOOGLE_CLOUD_VISION_API_KEY` is configured and `ENABLE_TEST_ONLY_GOOGLE_VISION_OCR=true`
- Hebrew receipt OCR text is parsed conservatively into receipt lines only when a row contains both an item/source code and a decimal price
- parsed OCR lines can enter the existing exact source-code matching path

## Safety Gates

This does not clear OCR readiness.

- OCR benchmark status: blocked
- Parser acceptance status: blocked
- Receipt evidence status: test-only
- Live price-comparison status: blocked
- Alias activation status: blocked
- Fuzzy matching status: blocked

`/api/scan` returns OCR-specific intake metadata only as `ocr_output_test_only_not_benchmark_accepted`, with blockers for benchmark, parser acceptance, and exact code/price-only parsing.

In production, the test-only OCR path remains disabled unless `GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS=true` is also set. Key presence alone must not send receipt images to Google Vision.

## Verification

- `pnpm --dir web exec vitest run src/app/api/scan/__tests__/route.test.ts src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts src/lib/server/ocr/__tests__/google-vision.test.ts src/lib/server/__tests__/scan-request.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1`
  - 5 files passed
  - 19 tests passed
- `pnpm --dir web exec tsc --noEmit`
  - passed
- `pnpm --dir web lint`
  - passed with the existing `web/public/mockServiceWorker.js` unused-disable warning
- Live adapter auth smoke through `extractTextWithGoogleVision` using a 1x1 PNG
  - configured: true
  - executionAllowed: true
  - provider: `google_vision`
  - textLength: 0
  - no key or OCR payload text printed

## Remaining Work

- benchmark Google Vision on the local receipt corpus and, later, real redacted selected-chain receipts
- compare against local Tesseract Hebrew output
- define OCR/parser acceptance evidence before allowing OCR output to count as MVP proof
- keep OCR output fail-closed when it lacks exact item/source code plus price rows
