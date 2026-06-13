# Mocked Browser Flow Smoke Evidence

Date: 2026-06-13

## Purpose

This is a local browser smoke for the existing mocked receipt upload flow only. It verifies that the current frontend can upload an ignored local receipt image, preview it, process through mock/stub scan responses, and land in the chat evidence flow.

This is not OCR evidence, backend matching evidence, source-of-truth evidence, DB import evidence, evaluator readiness, API readiness, or live proof.

## Result

Status: passed

Command:

```sh
pnpm --dir web exec playwright test --config playwright.config.ts
```

Observed result:

- 1 Chromium test passed.
- The test used one ignored local receipt image discovered at runtime.
- The selected receipt filename/path is intentionally not recorded.
- Playwright trace, video, and screenshot capture are disabled by default.
- Playwright output is configured under repo-ignored OMX temp storage.

## Assertions Covered

- Landing page upload CTA renders and navigates to `/scan`.
- Upload page renders the Hebrew upload prompt.
- File upload routes to `/scan/preview`.
- Receipt preview renders from the local upload.
- Processing page renders before mock scan completion.
- Mocked scan flow routes to `/chat`.
- Chat displays fixture-backed values including store, item count, and `₪53.60`.
- First reveal CTA becomes enabled and reveals fixture-backed product evidence.

## Proof Boundary

The receipt image is used only as browser upload input. The application does not parse the image in this smoke. The result proves mocked frontend flow wiring only.
