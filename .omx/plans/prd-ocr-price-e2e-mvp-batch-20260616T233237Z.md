# PRD: Controlled OCR Price E2E MVP Batch

## Goal
Build and verify a constrained end-to-end MVP proof:

Hebrew receipt image upload -> Google Vision OCR -> conservative receipt parser -> exact source-code DB match -> real Shufersal/Rami Levy store prices -> frontend comparison/share -> live Railway smoke.

This PRD targets a controlled proof for the accepted UPC-A OCR-demo product, not production-ready arbitrary receipt OCR.

## Decision
Use one Strict batch plan and execute dependent slices sequentially. Do not run a new ralplan for each small task. Use review gates at production-sensitive boundaries:

1. Review after fixture/import-scope changes and before live DB writes.
2. Review after OCR/API/frontend/browser changes and before deployment/promotion.

## Drivers
- The DB-backed manual seed-demo path already works live.
- The current OCR blocker is source overlap: OCR produced rows but the 9-code seed fixture had 0 overlap.
- The source-reviewed UPC-A candidate `884912129512` is the narrow bridge from OCR output to seeded DB/source-price comparison.
- False positives are more damaging than missed matches; unmatched remains the safe fallback.

## Scope
### Slice 1: UPC-A Seed Fixture Expansion
- Add `cp_cocoa_pebbles_cereal_311g` to the canonical seed fixture.
- Add two selected-store source rows with source code `884912129512`.
- Add one inactive barcode alias candidate with `barcode_kind=global_upca`.
- Update schema/count contracts and static tests.
- Update seed/store-price approval checksums/counts/scope.

### Slice 2: Live Seed Import
- Dry-run and verify the expanded seed import.
- Run non-destructive live seed import against Railway Postgres.
- Verify 2 chains, 2 stores, 10 canonical products, 20 source products, 10 inactive aliases, 0 active aliases.

### Slice 3: Store-Price Import
- Add the UPC-A product to the approved store-price scope.
- Dry-run against source files/portals or local source-price fixture mode.
- Run non-destructive live store-price import.
- Verify 18 store prices and two prices for `884912129512`.

### Slice 4: DB Evaluator
- Rerun the DB source-of-truth evaluator.
- Prove 0 false positives for executable exact-source cases.
- Confirm the UPC-A product resolves to one canonical product, two source rows, and two real prices.
- Keep alias/fuzzy/broad OCR proof gates blocked.

### Slice 5: OCR/API Runtime
- Ensure `/api/scan` can turn OCR-parsed exact code `884912129512` into a DB-backed match and real price comparison.
- Keep any OCR rows that do not match exact seeded source codes unmatched.
- Keep fuzzy matching and alias activation disabled.

### Slice 6: OCR Corpus Validation
- Run Google Vision against ignored local receipt fixtures.
- Pass the controlled MVP gate only if at least one receipt parses `884912129512` and returns a real DB match with no false matched rows.
- If no fixture extracts the accepted code, document the blocker and keep photo OCR proof blocked while leaving DB/API/frontend wiring in place.

### Slice 7: Frontend Real Flow
- Verify the upload UI sends real receipt images to `/api/scan` with mocks off.
- Display matched and unmatched OCR rows without overclaiming OCR quality.
- Compute summary only from matched real-priced products.
- Confirm share uses persisted matched facts.

### Slice 8: Local Browser E2E
- Start the app locally with mocks off.
- Upload an ignored local receipt image.
- Confirm OCR -> parser -> DB match -> real price comparison -> chat/share path, or document the exact OCR/parser blocker if the code is not extracted.

### Slice 9: Deploy + Live Smoke
- Push successful slices.
- Deploy to the client-owned Railway service.
- Run health, scan, chat-step, share, OCR image, and browser smoke where available.

### Slice 10: Final Status / Evidence
- Update `docs/STATUS.md` and evidence docs with what is proven, what is blocked, and the next lane.

## Exclusions
- No broad scraping.
- No fuzzy/name matching.
- No alias activation.
- No promotion of conflicted candidate `7290119373048`.
- No destructive DB reset.
- No claim that OCR is production-ready for arbitrary Hebrew receipts unless benchmark gates are met.
- No use of OCR output as source evidence.

## Acceptance Criteria
- Static fixture tests pass with counts 10/20/10 and only the accepted UPC-A candidate uses `global_upca`.
- Seed import dry-run and live verify pass.
- Store-price import dry-run/write/verify pass with 18 store prices.
- DB evaluator passes with 0 false positives.
- `/api/scan` supports real OCR exact-code match for the accepted UPC-A product.
- At least one local receipt fixture produces a matched OCR-derived DB product, or the blocker is explicitly documented.
- Frontend/browser smoke verifies the real path with mocks off when OCR/parser overlap permits it.
- Railway live smoke passes after deploy.
- `docs/STATUS.md` accurately distinguishes controlled MVP proof from production OCR readiness.

## Lane Guidance
- Slices 1-9: Strict Lane.
- Slice 10: Fast Lane.
- Review gate 1: after Slice 1.
- Review gate 2: after Slices 5-8, before deploy.

