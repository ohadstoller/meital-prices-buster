# Live Railway Smoke Automation — 2026-06-16

## Artifact

Reusable smoke CLI:

```bash
pnpm --dir web smoke:live
```

The script runs:

- `GET /api/health`
- `POST /api/scan`
- `POST /api/chat-step`
- `POST /api/share`

Optional modes:

```bash
pnpm --dir web smoke:live -- --browser
pnpm --dir web smoke:live -- --receipt ../receipts/receipt-sample-20260610-01-shufersal-highlighted.jpg --expect-ocr
pnpm --dir web smoke:live -- --expect-live-price-comparison
pnpm --dir web smoke:live -- --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 2 --expect-unmatched 7 --browser
```

When `--browser` is used without `--receipt`, the script verifies the homepage and upload entry point. When `--browser` is used with `--receipt`, the script now performs a deployed browser upload-to-share proof: upload local ignored receipt fixture, wait for live `/api/scan`, verify matched/unmatched chat copy, reveal a matched product, and complete the share flow. Use `--expect-products` and `--expect-unmatched` to pin controlled fixture counts.

## Current Live Results

Controlled OCR/live-price smoke after deployment `c1886673-299e-4fa1-8345-31a3a2b45940`:

- health: `200`
- DB seed counts: 2 chains, 2 stores, 11 canonical products, 22 source products, 11 inactive aliases, 37 total store prices
- scan: `200`, 2 products, 7 unmatched
- chat-step: `200`, 2 products on page 0, 1 total page
- share: `200`, `image/png`, valid PNG signature
- live price comparison: `livePriceComparisonReady=true` when `--expect-live-price-comparison` is passed

Browser smoke:

- homepage: `200`
- upload entry point: visible
- with `--receipt`: browser mode `receipt_upload_to_share`, scan `200`, matched products `2`, unmatched rows `7`, final path `/share`

Test-only OCR smoke:

- image OCR scan: `200`
- `ocrProviderConfigured=true`
- `ocrProviderExecutionAllowed=true`
- `ocrAttempted=true`
- intake mode: `google_vision_ocr_code_price_lines`
- matched products: 2
- unmatched parsed OCR lines: 7
- OCR output remains `ocr_output_test_only_not_benchmark_accepted`

## Safety

The smoke script no longer hardcodes the old blocked price-comparison state. Use `--expect-live-price-comparison` after deploying the runtime first-subset price-comparison slice. OCR assertions remain explicit through `--expect-ocr`, and OCR output remains test-only until the OCR benchmark/parser gates pass. The full browser upload mode is release evidence for the controlled fixture only; it does not accept arbitrary Hebrew receipts, aliases, fuzzy matching, or broad source coverage.
