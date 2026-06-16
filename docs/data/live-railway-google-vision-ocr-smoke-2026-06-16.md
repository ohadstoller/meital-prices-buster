# Live Railway Google Vision OCR Smoke — 2026-06-16

## Deployment

- Railway project: `Meital`
- Environment: `production`
- Service: `web`
- Public URL: `https://web-production-f564a.up.railway.app`
- Runtime deployment id with OCR variables: `2f29c2cb-3dc8-4249-9fcc-1f200594f29a`

## Configuration

The Railway `web` service now has the OCR runtime variables configured:

- `GOOGLE_CLOUD_VISION_API_KEY`
- `ENABLE_TEST_ONLY_GOOGLE_VISION_OCR=true`
- `GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS=true`

The key value is not committed or documented.

## Live Manual Scan Check

`POST /api/scan` without an image returned:

- status: `200`
- `ocrProviderConfigured=true`
- `ocrProviderExecutionAllowed=false`
- intake mode: `manual_seed_demo_without_ocr`

This confirms the key is visible to the app while preserving no-image manual-demo behavior.

## Live Image OCR Check

A test-only receipt image from the ignored local receipt library was uploaded to `POST /api/scan`.

Observed result:

- status: `200`
- `ocrProviderConfigured=true`
- `ocrProviderExecutionAllowed=true`
- `ocrAttempted=true`
- intake mode: `google_vision_ocr_code_price_lines`
- evidence status: `ocr_output_test_only_not_benchmark_accepted`
- matched products: 0
- unmatched parsed OCR lines: 1
- `storePricesAvailable=false`
- `livePriceComparisonReady=false`

## Interpretation

This proves the deployed app can authenticate to Google Vision and execute the guarded test-only OCR path. It does not prove OCR quality, parser acceptance, product matching readiness, source evidence approval, alias promotion, store-price availability, or live price comparison.

The OCR path remains blocked by:

- `ocr_benchmark_not_passed`
- `ocr_parser_acceptance_not_passed`
- `ocr_output_exact_code_price_lines_only`
- `active_alias_matching_blocked`
- `fuzzy_matching_blocked_until_false_positive_evaluator`
- `price_comparison_evaluator_gate_blocked`
- `store_prices_missing_price_comparison_blocked`
