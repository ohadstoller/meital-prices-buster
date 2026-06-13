# Test Spec: Backend Mocked Browser Flow Smoke

## Test Target

`web/e2e/mock-receipt-flow.spec.ts`

The test is a browser smoke only. It validates frontend wiring with the existing static mock/stub data.

## Environment

- Command: `pnpm --dir web exec playwright test --config playwright.config.ts`
- Dev server: `NEXT_PUBLIC_ENABLE_MOCKS=true pnpm dev`
- Browser: Chromium desktop viewport, plus optional mobile viewport only if the first implementation stays stable.
- Receipt input: `MEITAL_E2E_RECEIPT_PATH` or runtime discovery of the first valid ignored local repo-root `receipts/` image. Do not persist the selected raw filename/path in committed code comments or evidence.

## Setup Rules

- Resolve receipt image before the test body.
- If no receipt image exists, call `test.skip` with the message: `local receipt image missing; set MEITAL_E2E_RECEIPT_PATH or add an ignored /receipts/ sample`.
- Do not copy, commit, or transform raw receipt images.
- Do not hardcode ignored receipt child filenames in the committed spec.
- Do not mock network inside the Playwright test unless needed for stability; prefer the app's `NEXT_PUBLIC_ENABLE_MOCKS=true` path.
- Import Playwright APIs from `playwright/test`, not `@playwright/test`, unless the package dependency changes in a separate approved slice.
- Configure Playwright with `trace: "off"`, `video: "off"`, and `screenshot: "off"` by default. If temporary local debugging enables them, do not commit generated artifacts.

## Happy-Path Steps

1. `page.goto("/")`.
2. Assert the landing CTA `שלחי לי קבלה` is visible.
3. Click the CTA and assert `/scan`.
4. Assert the upload screen title `העלאת קבלה` or heading `איך נעלה את הקבלה?`.
5. Set the gallery file input to the resolved receipt path.
6. Assert `/scan/preview`.
7. Assert preview text `הקבלה ברורה?` and an image with alt `תצוגה מקדימה של הקבלה`.
8. Click `ניתוח`.
9. Assert `/scan/processing` and text `רגע, אני קוראת`.
10. Wait for `/chat`.
11. Wait up to 20-30 seconds for fixture-backed summary content because chat sequencing is intentionally delayed:
    - `שופרסל דיל`
    - `14 מוצרים`
    - `₪53.60`
12. Wait for the `גלי לי הכל` button to become enabled, then click it.
13. Assert a fixture-backed product appears:
    - `קורנפלקס תלמה 750ג׳`

## Negative/Boundary Assertions

The implementation may include one error scenario only if it remains low-risk:
- Navigate to `/scan/processing?scenario=bad-photo` with an existing upload preview and assert the mocked BAD_PHOTO error page.

Do not add broad error matrix coverage in this slice.

## Static Verification

Run after implementation:
- `pnpm --dir web exec playwright test --config playwright.config.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Pass/Fail Semantics

Pass:
- Playwright happy-path smoke passes with a local ignored receipt image in this workspace.
- Full Vitest, typecheck, and lint gates remain green.
- Evidence/status clearly says this proves mocked frontend flow wiring only.
- Playwright trace/video/screenshot artifacts are off by default or absent from git status.

Allowed skip:
- No local receipt image exists. The test must skip explicitly, but this workspace currently has receipt images, so local verification should pass rather than skip.

Fail:
- Test relies on real OCR, real matching, DB/import, source-of-truth evaluator, or live backend data.
- Test commits raw receipt images.
- Test edits app behavior or existing API handlers to make the smoke pass.
- STATUS claims backend readiness, OCR readiness, or product matching correctness from this smoke.
