# Live Deployed Browser E2E Smoke - 2026-06-17

## Scope

Fresh release evidence for the client-owned Railway URL after the receipt-overlap proof deployment. This uses an ignored local receipt fixture as controlled test input and verifies the deployed browser/API path.

This is controlled proof evidence only. It does not claim arbitrary Hebrew receipt OCR, OCR benchmark acceptance, active alias matching, fuzzy matching, broad source coverage, or production live proof.

## Target

- URL: `https://web-production-f564a.up.railway.app`
- Railway project: `Meital`
- Railway web service: `web`
- Active deployment observed by Railway CLI: `2c41d9d8-0a79-480f-85b9-bf7beeb585ae`
- Deployment message: `Deploy receipt overlap proof 74036a6`
- Deployment status: `SUCCESS`
- Local Git HEAD at smoke time: `3831ba6`

The deployed service is still the earlier manual Railway deployment, not the latest local Git commit.

## Command

```bash
pnpm --dir web smoke:live -- \
  --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg \
  --expect-ocr \
  --expect-live-price-comparison \
  --browser
```

## Result

```json
{
  "artifact": "live_railway_smoke",
  "baseUrl": "https://web-production-f564a.up.railway.app",
  "receiptInput": "local_test_receipt_uploaded",
  "health": {
    "status": 200,
    "seedCounts": {
      "chains": 2,
      "stores": 2,
      "canonicalProducts": 11,
      "sourceProducts": 22,
      "inactiveProductAliases": 11,
      "storePrices": 37
    }
  },
  "scan": {
    "status": 200,
    "sessionIdPresent": true,
    "products": 2,
    "unmatched": 7,
    "intake": {
      "mode": "google_vision_ocr_code_price_lines",
      "ocrAttempted": true,
      "evidenceStatus": "ocr_output_test_only_not_benchmark_accepted",
      "blockers": [
        "ocr_benchmark_not_passed",
        "ocr_parser_acceptance_not_passed",
        "ocr_output_exact_code_price_lines_only",
        "active_alias_matching_blocked",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "ocr_provider_blocked_until_benchmark",
        "live_price_comparison_first_subset_only_no_live_proof"
      ]
    },
    "capabilityFlags": {
      "dbSeedRead": true,
      "sourceCodeExactMatchingEnabled": true,
      "activeAliasMatchingEnabled": false,
      "fuzzyMatchingEnabled": false,
      "ocrProviderConfigured": true,
      "ocrProviderExecutionAllowed": true,
      "storePricesAvailable": true,
      "livePriceComparisonReady": true
    }
  },
  "chatStep": {
    "status": 200,
    "products": 2,
    "totalPages": 1
  },
  "share": {
    "status": 200,
    "contentType": "image/png",
    "bytes": 25129
  },
  "browser": {
    "homeStatus": 200,
    "uploadEntryVisible": true
  }
}
```

## Safety Notes

- The receipt image remains local and ignored.
- Google Vision OCR executed live, but OCR output remains test-only and benchmark-blocked.
- Runtime matching remains exact source-code only for seeded proof rows.
- Active aliases and fuzzy matching remained disabled.
- The live UI/API proof currently matches 2 products and leaves 7 OCR rows unmatched for the controlled fixture.
- Broad source coverage, OCR benchmark acceptance, and arbitrary-receipt readiness remain open.
