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
```

## Current Live Results

Manual seed-demo smoke after deployment `d79dd70a-ee42-4f8c-b24e-32a68fe61cea`:

- health: `200`
- DB seed counts: 2 chains, 2 stores, 9 canonical products, 18 source products, 9 inactive aliases, 16 store prices
- scan: `200`, 5 products, 0 unmatched
- chat-step: `200`, 2 products on page 0, 3 total pages
- share: `200`, `image/png`, valid PNG signature
- live price comparison: `livePriceComparisonReady=true` when `--expect-live-price-comparison` is passed

Browser smoke:

- homepage: `200`
- upload entry point: visible

Test-only OCR smoke:

- image OCR scan: `200`
- `ocrProviderConfigured=true`
- `ocrProviderExecutionAllowed=true`
- `ocrAttempted=true`
- intake mode: `google_vision_ocr_code_price_lines`
- matched products: 0
- unmatched parsed OCR lines: 1
- OCR output remains `ocr_output_test_only_not_benchmark_accepted`

## Safety

The smoke script no longer hardcodes the old blocked price-comparison state. Use `--expect-live-price-comparison` after deploying the runtime first-subset price-comparison slice. OCR assertions remain explicit through `--expect-ocr`, and OCR output remains test-only until the OCR benchmark/parser gates pass.
