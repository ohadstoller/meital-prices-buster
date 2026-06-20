# Selected-Store Receipt Context Collection - 2026-06-20

## Outcome

Added a read-only manifest-level collection report for selected-store receipt
context. It turns the private-code `selected_store_receipt_context` unlock into
a concrete checklist without using receipt private codes as product truth.

Machine-readable evidence: [`selected-store-receipt-context-collection-2026-06-20.json`](./selected-store-receipt-context-collection-2026-06-20.json)

## Current Result

- Status: `blocked_selected_store_context_missing`
- Manifest entries: `18`
- Supported Shufersal/Rami Levy entries: `14`
- Unsupported-chain entries: `4`
- Selected-store ready entries: `0`
- Supported entries missing selected-store context: `14`
- Invalid/non-selected store contexts: `0`

## What Unlocks The Next Gate

For a supported Shufersal/Rami Levy receipt fixture, collect one of these
sanitized context inputs:

- `external_store_id` plus matching `store_ref` in the receipt manifest.
- `sanitized_header_text` containing a selected-store ID or selected-store
  address phrase.

This context is receipt source context only. It is not product identity
evidence and does not approve private receipt codes as source codes.

## Explicit Non-Actions

- Do not write DB rows.
- Do not edit the manifest automatically from this report.
- Do not activate aliases.
- Do not enable runtime candidate matching or fuzzy matching.
- Do not use receipt private codes as production truth.
- Do not claim arbitrary Hebrew receipt support.

## Verification

```bash
pnpm --silent --dir web identity:selected-store-receipt-context-collection -- \
  --format=json > docs/data/selected-store-receipt-context-collection-2026-06-20.json

pnpm --dir web exec vitest run \
  src/lib/product-identity/__tests__/selected-store-receipt-context-collection-report-cli.test.ts \
  --pool=forks --maxWorkers=1
```
