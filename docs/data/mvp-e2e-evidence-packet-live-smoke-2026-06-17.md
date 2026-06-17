# MVP E2E Evidence Packet Live Smoke - 2026-06-17

## Scope

This records the post-push manual Railway deployment and live smoke for the read-only MVP E2E evidence-packet slice.

It does not change MVP readiness, source imports, OCR acceptance, alias activation, fuzzy matching, or broad live-proof gates.

## Deployment

- Project: `Meital`
- Service: `web`
- Environment: `production`
- Commit deployed: `fce72c3`
- Railway deployment: `3da860b2-05b9-45cf-af24-8199025c72f2`
- Deployment status: `SUCCESS`
- Deploy message: `Deploy evidence packet fce72c3`
- URL: `https://web-production-f564a.up.railway.app`

## Smoke Command

```bash
pnpm --dir web smoke:live -- --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 2 --expect-unmatched 7 --browser
```

## Result

- Health status: `200`
- Seed counts: 2 chains, 2 stores, 11 canonical products, 22 source products, 11 inactive aliases, 37 total store prices.
- Scan status: `200`
- Receipt intake mode: `google_vision_ocr_code_price_lines`
- OCR attempted: `true`
- Evidence status: `ocr_output_test_only_not_benchmark_accepted`
- Matched products: `2`
- Unmatched rows: `7`
- Chat-step status: `200`
- Share status: `200`
- Share content type: `image/png`
- Share PNG bytes: `25129`
- Browser smoke: upload entry visible, scan status `200`, final path `/share`.

## Remaining Gates

The smoke confirms the controlled deployed path still works. It does not clear these blockers:

- OCR benchmark acceptance.
- Parser acceptance.
- Active alias matching.
- Fuzzy matching.
- Broader source coverage.
- Broad arbitrary-receipt live proof.
- Railway GitHub auto-deploy source connection.
