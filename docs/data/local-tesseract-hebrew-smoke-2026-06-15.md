# Local Tesseract Hebrew Smoke Evidence

**Date:** 2026-06-15  
**Command:** `node web/scripts/ocr/local-receipt-smoke.mjs`  
**Status:** Local-only smoke readiness; not OCR benchmark evidence

## Result

The local receipt smoke harness reports `ready_for_local_smoke_without_ocr_execution`.

Observed aggregate counts:

- Receipt files discovered: 23
- Unique images: 23
- Duplicate groups: 0
- Supported image headers: 23
- Unsupported image headers: 0
- Small files: 6
- Large files: 0
- Tesseract available: true
- Tesseract version: 5.5.1
- Hebrew traineddata available: true
- OCR attempted: false

## Boundaries

This evidence clears only the local tooling prerequisite for future non-text preprocessing or local OCR harness work. It does not count as MVP proof evidence, OCR benchmark evidence, matching-demo input, evaluator input, source-resolution input, runtime matching evidence, API readiness, frontend readiness, DB readiness, Railway readiness, or live-proof evidence.

Provider selection still requires the benchmark receipt set, redaction review, OCR/parser metrics, and the OCR-to-matching gate in [mvp-ocr-evaluation-and-receipt-intake-plan.md](./mvp-ocr-evaluation-and-receipt-intake-plan.md).
