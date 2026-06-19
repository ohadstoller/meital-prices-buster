# Test Spec: Local Expanded-Catalog OCR Browser Smoke

## Preconditions

- Local DB `meital_runtime_candidate_e2e_20260619_2008` exists and contains the expanded catalog-search import.
- Railway web service variables can supply `GOOGLE_CLOUD_VISION_API_KEY` and OCR execution flags, or equivalent local env exists.
- `NEXT_PUBLIC_ENABLE_MOCKS=false`.
- `RUNTIME_CANDIDATE_MATCHING_ENABLED`, `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED`, and `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED` are unset or false.

## Commands

```bash
DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 \
  pnpm --silent --dir web db:report:expanded-catalog-readiness
```

Start local app through Railway-injected env without printing secrets:

```bash
set -a && source .secrets/railway.env && set +a
railway run --service web -- sh -lc '\
  DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 \
  NEXT_PUBLIC_ENABLE_MOCKS=false \
  RUNTIME_CANDIDATE_MATCHING_ENABLED=false \
  RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=false \
  OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=false \
  pnpm --dir web dev --hostname 127.0.0.1 --port 3000'
```

Then:

```bash
pnpm --silent --dir web smoke:live -- \
  --base-url http://127.0.0.1:3000 \
  --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg \
  --expect-ocr \
  --expect-live-price-comparison \
  --browser
```

## Assertions

- Smoke JSON parses.
- `proofContext.environment=local`.
- `scan.capabilityFlags.dbSeedRead=true`.
- `scan.capabilityFlags.sourceCodeExactMatchingEnabled=true`.
- `scan.capabilityFlags.fuzzyMatchingEnabled=false`.
- `scan.capabilityFlags.runtimeCandidateMatchingEnabled=false`.
- `scan.intake.ocrAttempted=true`.
- `scan.intake.mode=google_vision_ocr_code_price_lines`.
- Browser `finalPath=/share`.
- No product should have `pricePaid <= fairPrice`.

## Artifact

- Write accepted or blocked evidence to `docs/data/local-expanded-catalog-ocr-browser-smoke-2026-06-19.json`.
- If blocked, include a short markdown status/evidence note and keep `docs/STATUS.md` honest.
