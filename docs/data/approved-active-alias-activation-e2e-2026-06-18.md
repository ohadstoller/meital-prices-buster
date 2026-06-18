# Approved Active-Alias Activation E2E - 2026-06-18

## Scope

Activated only the approved Cocoa Pebbles source-backed receipt-name aliases from the approved promotion gate. This did not add canonical products, source products, store prices, broad aliases, or fuzzy matching.

## Evidence

- Activation artifact: [`approved-alias-activation-cocoa-pebbles-railway-2026-06-18.json`](./approved-alias-activation-cocoa-pebbles-railway-2026-06-18.json)
- Evaluator artifact: [`db-source-of-truth-evaluator-after-alias-activation-2026-06-18.json`](./db-source-of-truth-evaluator-after-alias-activation-2026-06-18.json)
- Local OCR/browser smoke: [`local-ocr-active-alias-browser-e2e-2026-06-18.json`](./local-ocr-active-alias-browser-e2e-2026-06-18.json)
- Local active-alias API smoke: [`local-active-alias-api-smoke-2026-06-18.json`](./local-active-alias-api-smoke-2026-06-18.json)
- Live Railway OCR/browser smoke: [`live-active-alias-browser-e2e-2026-06-18.json`](./live-active-alias-browser-e2e-2026-06-18.json)

## Result

- Approved active alias rows: `2`
- Approved canonical key: `cp_cocoa_pebbles_cereal_311g`
- Approved source item code: `884912129512`
- Evaluator false positives: `0`
- Evaluator wrong canonical matches: `0`
- Evaluator active-alias proof: `verified_approved_active_aliases`
- Runtime active-alias matching: enabled for approved exact aliases only
- Fuzzy matching: disabled
- Broad/arbitrary receipt live proof: still blocked

## Local E2E

The local mocks-off OCR/browser smoke used an ignored local Rami Levy fixture without persisting the image path in the evidence artifact.

- `/api/health`: `11` canonical products, `22` source products, `11` inactive aliases, `37` total store prices
- `/api/scan`: Google Vision OCR attempted, `activeAliasMatchingEnabled=true`, `1` cheaper product, `7` unmatched or filtered rows, detected receipt total `327`
- `/api/chat-step`: `1` product, `1` page
- `/api/share`: valid `image/png`
- browser flow: upload -> chat -> reveal -> share, final path `/share`

The active-alias API smoke separately proves name-only matching by sending one manual receipt line with no source item code; it returns `matchType=active_alias`, fair price `21.90`, paid price `26.90`, and diff `5.00`.

## Live Railway E2E

Deployment `41ed47ad-c2ce-409c-b233-f9802976b5b0` for commit `3dd568b` passed the deployed smoke against `https://web-production-f564a.up.railway.app`.

- `/api/health`: `11` canonical products, `22` source products, `11` inactive aliases, `37` total store prices
- `/api/scan`: Google Vision OCR attempted, `activeAliasMatchingEnabled=true`, `1` cheaper product, `7` unmatched or filtered rows, detected receipt total `327`
- `/api/chat-step`: `1` product, `1` page
- `/api/share`: valid `image/png`
- browser flow: upload -> chat -> reveal -> share, final path `/share`

## Remaining Boundaries

- The controlled receipt still shows one customer-facing cheaper product because most parsed OCR rows are not yet represented by safe source-backed canonical/store-price rows.
- More matches require official source/store coverage expansion plus evaluator-approved aliases or source rows.
- Fuzzy/name-similarity matching remains out of runtime until a strict false-positive gate approves it.
