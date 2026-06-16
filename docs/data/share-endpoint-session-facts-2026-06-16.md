# Share Endpoint Session Facts Evidence — 2026-06-16

## Scope

`POST /api/share` now renders a PNG from the persisted `scan_sessions` facts instead of returning the old 1x1 placeholder image.

## Contract

- Input: `{ "sessionId": string }`
- Source of truth: persisted scan-session payload loaded from Postgres by `loadScanSession`
- Success: `image/png` response with `Cache-Control: no-store`
- Expired or missing session: `SESSION_LOST`
- Render failure: `PNG_RENDER`

## Safety Gates Preserved

- The image is presentation-only and does not run OCR.
- The image does not import source rows or write store prices.
- The image does not promote aliases or run fuzzy matching.
- The image explicitly keeps live price comparison blocked when `livePriceComparisonReady` is false.
- The image uses persisted matched facts only; unmatched receipt lines remain separate.

## Verification

- `pnpm --dir web exec vitest run src/app/api/share/__tests__/route.test.ts`
- `pnpm --dir web exec tsc --noEmit`

## Remaining Gaps

- Browser share/download UX still needs a live-app smoke after deployment.
- The PNG renderer is intentionally simple and ASCII-safe; it should not be treated as Hebrew receipt OCR or product-name rendering proof.
