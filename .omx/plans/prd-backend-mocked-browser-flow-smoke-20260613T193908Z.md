# PRD: Backend Mocked Browser Flow Smoke

## RALPLAN-DR Summary

Principles:
- Prove only the existing mocked frontend flow wiring.
- Keep real OCR, backend matching, imports, DB, evaluator, and live-proof gates blocked.
- Use the local ignored receipt library when available, without committing receipt images or persisting local receipt child filenames.
- Add the smallest E2E surface that can be run locally and maintained.

Decision drivers:
- The next useful confidence point is browser-level flow integrity, not backend data truth.
- The app already has MSW/stub fixtures, so the smoke should consume them without changing product behavior.
- Raw receipts are private/local artifacts and cannot be committed.

Viable options:
- Add a local Playwright smoke with `NEXT_PUBLIC_ENABLE_MOCKS=true`, one receipt upload, and fixture-result assertions. This is preferred because it exercises the browser, upload input, routing, MSW/stub flow, and chat result without widening backend scope.
- Add only component/Vitest coverage around upload and store state. This is lower maintenance but misses browser file upload, Next routing, service worker readiness, and visual flow integration.
- Use the in-app Browser tool manually without a committed smoke. This is useful as supplemental verification but does not leave a repeatable test.

Decision: add a committed Playwright smoke plan for implementation, with local receipt fixture preference and mock-only assertions.

## Scope

Plan the implementation of a local browser smoke that:
- Starts the Next dev server with `NEXT_PUBLIC_ENABLE_MOCKS=true`.
- Navigates the current app flow from `/` to `/scan`.
- Uploads one local ignored receipt image from repo-root `receipts/` when present.
- Reaches `/scan/preview`, confirms the preview state, starts processing, and reaches `/chat`.
- Asserts only fixture-backed UI facts from `web/src/mocks/fixtures/scan-happy.json`.
- Records that no real OCR, matching, source-of-truth query, DB import, or live backend proof occurred.

## Exact Implementation Files

Create:
- `web/playwright.config.ts` for a local Chromium project and a web server command equivalent to `NEXT_PUBLIC_ENABLE_MOCKS=true pnpm dev`; keep trace, video, and screenshot capture off by default because those artifacts can contain receipt previews.
- `web/e2e/mock-receipt-flow.spec.ts` for the mocked upload-to-chat happy path; import Playwright APIs from `playwright/test` to avoid adding `@playwright/test`.

Optionally create:
- `docs/data/mocked-browser-flow-smoke-2026-06-13.md` as a verification evidence artifact after the implementation run; record whether an ignored local receipt image was used, but do not record the raw filename or child path.

Update:
- `docs/STATUS.md` only to reflect plan/implementation reality and keep the next lane obvious.

Do not edit:
- `web/package.json` or lockfiles in this slice.
- Existing app routes, components, stores, API handlers, mocks, backend reports, DB scripts, OCR scripts, or Railway/deployment files.

## Receipt Input Contract

The Playwright spec should choose a receipt image in this order:
- `MEITAL_E2E_RECEIPT_PATH` if set and the file exists.
- The first valid image discovered at runtime under the ignored local repo-root `receipts/` directory, sorted deterministically in memory only.
- If no local receipt exists, skip the test with an explicit message rather than committing a raw receipt fixture or failing unrelated CI.

The receipt file is used only as browser upload input. Its contents are not parsed by the application in this mock smoke. Committed test code and evidence must not name the selected ignored receipt file or persist its child path.

## Assertions

Required happy-path assertions:
- Landing page renders the Hebrew brand/CTA and can navigate to `/scan`.
- Upload screen renders `העלאת קבלה` or `איך נעלה את הקבלה?`.
- A selected receipt image navigates to `/scan/preview`.
- Preview page shows the receipt preview and the analysis action.
- Processing page renders the Hebrew processing state.
- The mocked scan flow reaches `/chat`.
- Chat result displays fixture-backed values such as `שופרסל דיל`, `14 מוצרים`, and `₪53.60`.
- Chat assertions must account for deliberate sequence delays: wait up to 20-30 seconds for the summary value and wait for the `גלי לי הכל` CTA to become enabled before clicking.
- After the first chat CTA, fixture-backed product evidence appears, for example `קורנפלקס תלמה 750ג׳`.

Explicit non-assertions:
- Do not assert real OCR text extraction from the image.
- Do not assert real barcode/product matching.
- Do not assert a source-of-truth lookup.
- Do not assert DB import/query behavior.
- Do not assert price correctness beyond the existing mock fixture values.

## Verification Commands

Implementation should run:
- `pnpm --dir web exec playwright test --config playwright.config.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`

If Chromium is missing, run `pnpm --dir web exec playwright install chromium` as local setup and do not commit browser/cache artifacts.

## Acceptance Criteria

- A repeatable local Playwright smoke exists and passes in this workspace with one ignored receipt image.
- The test is skipped with an explicit reason when no local receipt image is available.
- The smoke uses mock/stub data only and labels its proof boundary clearly.
- No app behavior or backend behavior changes are required.
- Playwright-generated trace/video/screenshot artifacts are disabled by default or kept out of git if a local failure requires temporary debugging output.
- STATUS points to the next real backend lane after mocked flow wiring: receipt/gold-label source review, import readiness, evaluator/API proof, or backend API smoke as appropriate.

## Exclusions

- No OCR provider integration, Tesseract/Azure/Google Vision evaluation, preprocessing, or OCR accuracy claims.
- No scraping, source download, import, DB writes, SQL migration, alias activation, or runtime matching.
- No frontend product/UI redesign.
- No package/dependency changes.
- No Railway/deployment changes.
- No committed raw receipt images.

## ADR

Decision: implement a local Playwright mocked flow smoke before backend API integration.

Drivers:
- Browser routing/upload state is a meaningful integration risk now.
- Static backend readiness is blocked-valid and cannot yet support real API proof.
- The existing mock fixture can support a clear, bounded smoke without changing product code.

Alternatives considered:
- Component-only test: rejected because it misses routing, file input, and browser integration.
- Manual browser-only check: rejected as the primary artifact because it is not repeatable.
- Real OCR/backend E2E now: rejected because source-of-truth, import, evaluator, and OCR gates remain blocked.

Consequences:
- We gain confidence that the current user flow is mechanically testable.
- The smoke must be described as mock-flow wiring only.
- Backend correctness still requires later API/evaluator/source-of-truth tests.

Follow-ups:
- Implement the Playwright smoke in the next Ralph slice.
- After backend evaluator/API proof exists, add a separate direct API smoke and later a staging E2E that disables mocks.

## Handoff

Recommended execution: `$ralph` with one owner.

Suggested prompt:

```text
Implement the approved mocked browser flow smoke from .omx/plans/prd-backend-mocked-browser-flow-smoke-20260613T193908Z.md. Add only the Playwright config/spec and any verification evidence/status updates needed. Use existing mock mode and ignored local receipt images only. Do not change app behavior, API/backend behavior, OCR, matching, DB/imports, Railway, package dependencies, package scripts, or raw receipt files. Run the mocked Playwright smoke, full pnpm test, typecheck, and lint; review, fix findings, commit, and push.
```

Available agent types:
- Ralph/executor for the implementation.
- Code-reviewer for scope and overclaim checks.
- Architect only if implementation needs to change app behavior, which should be treated as a scope alarm.
