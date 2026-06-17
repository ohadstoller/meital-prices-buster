# Live Railway Controlled OCR E2E Smoke — 2026-06-17

## Scope

Production smoke for the controlled MVP OCR overlap path after deploying commit `34e6b6b` to the client-owned Railway `web` service.

This is a controlled test-only proof. It does not promote arbitrary Hebrew receipt OCR, OCR benchmark acceptance, active aliases, fuzzy matching, broad source coverage, or production live proof.

## Target

- URL: `https://web-production-f564a.up.railway.app`
- Railway deployment: `f30c7465-f288-4284-a099-aaca6dce73e9`
- Deploy message: `Deploy controlled OCR browser proof 34e6b6b`
- Deployment status: `SUCCESS`

## Command

```bash
pnpm --dir web smoke:live -- \
  --receipt <ignored-local-receipt-fixture> \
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
      "canonicalProducts": 10,
      "sourceProducts": 20,
      "inactiveProductAliases": 10,
      "storePrices": 26
    }
  },
  "scan": {
    "status": 200,
    "sessionIdPresent": true,
    "products": 1,
    "unmatched": 8,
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
    "products": 1,
    "totalPages": 1
  },
  "share": {
    "status": 200,
    "contentType": "image/png",
    "bytes": 24151
  },
  "browser": {
    "homeStatus": 200,
    "uploadEntryVisible": true
  }
}
```

## Safety Notes

- The receipt image remains local and ignored.
- Google Vision OCR executed live, but its output remains test-only and benchmark-blocked.
- The live scan matched one seeded exact UPC-A source code and returned selected-store prices.
- Eight OCR-parsed rows remained unmatched, which is expected for the current controlled catalog.
- Active aliases and fuzzy matching remained disabled.
- Broad live proof still requires OCR benchmark/parser acceptance and broader source coverage.
