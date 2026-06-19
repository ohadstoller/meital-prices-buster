# Test Spec: Railway Live Broader Evidence Scope

## Public Health

- `GET https://web-production-f564a.up.railway.app/api/health`
- Assert HTTP 200.
- Assert database configured, reachable, and schema-ready.

## Live OCR/API Smoke

- Run `pnpm --silent --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 3 --expect-unmatched 4 --browser`.
- Accept only if scan, chat-step, share PNG, and browser path pass.

## Comparison Scope Assertions

- Read the smoke JSON and assert:
  - `scan.capabilityFlags.comparisonScope.mode === "approved_evidence_store_set"`
  - `scan.capabilityFlags.comparisonScope.releaseStatus === "diagnostic_until_live_smoke"`
  - `scan.capabilityFlags.comparisonScope.chainCount >= 1`
  - `scan.capabilityFlags.comparisonScope.storeCount >= 1`
  - `scan.capabilityFlags.fuzzyMatchingEnabled === false`
  - `scan.capabilityFlags.runtimeCandidateMatchingEnabled === false`

## Docs

- If smoke passes and scope exists, add a dated live evidence doc under `docs/data/`.
- If smoke passes but scope is missing, document the deploy/readback lag instead of claiming live scope.
- If smoke fails, record the failing check and keep live release gate blocked.
