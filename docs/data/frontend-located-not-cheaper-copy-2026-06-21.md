# Frontend Located-Not-Cheaper Copy

Date: 2026-06-21

## Scope

This slice updates the chat UI copy for zero-cheaper OCR results that still have
safe located rows. Meital still shows customer-facing product cards only for
strictly cheaper evidence, but the zero-cheaper path now explains when rows were
recognized and withheld because they were not cheaper.

## Evidence

- Sanitized receipt ref: `ignored_local_receipt_019`
- Local browser flow: upload -> Google Vision OCR -> `/api/scan` -> `/chat`
- Result: `17` parsed OCR rows, `0` cheaper product cards, `2`
  located-but-not-cheaper rows, `15` true unmatched rows
- Browser final path: `/chat`
- Share API still returns PNG status `200`

## Verification

Commands run:

```bash
pnpm --dir web exec vitest run src/app/__tests__/chat-copy.test.tsx src/lib/__tests__/local-e2e-ocr-browser-smoke-static.test.ts --pool=forks --maxWorkers=1
node --check web/scripts/smoke/live-railway-smoke.mjs
pnpm --dir web smoke:local:e2e -- --receipt <sanitized-local-receipt> --expect-filtered-only --include-scan-details --browser
```

## Gates

No matching gate moved in this slice. The change is display-only:

- no DB writes
- no alias activation
- no broad fuzzy/default runtime matching
- no arbitrary Hebrew receipt support claim
- no customer-facing cheaper card unless the price is strictly cheaper
