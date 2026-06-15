# MVP OCR Evaluation And Receipt Intake Plan

**Status:** Planning-only OCR decision; not implemented and not benchmarked
**Source plan:** [../../.omx/plans/backend-mvp-ocr-evaluation-receipt-intake-20260609T231235Z.md](../../.omx/plans/backend-mvp-ocr-evaluation-receipt-intake-20260609T231235Z.md)
**Proof scope:** [mvp-proof-scope.md](./mvp-proof-scope.md)
**Receipt collection contract:** [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md)
**Created:** 2026-06-09T23:12:35Z

This plan defines how OCR should be evaluated before Meital claims image-based receipt scanning works. It does not implement OCR, call providers, collect receipt images, change APIs, change frontend behavior, write seed/import data, change the database, or alter Railway/deployment plans.

## Decision

OCR is part of the image-based MVP path, but it is not the next prerequisite for backend source-of-truth evaluator work.

Manual-demo receipt lines may support matching proof only when they are user-provided, explicitly labeled manual, and accepted against [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md). Manual-demo lines never count as OCR benchmark evidence.

Real redacted receipt images are required before OCR can be benchmarked, before an OCR provider can be selected, and before image-based `/api/scan` can be considered MVP-ready.

## Smoke-Test Finding

The online Hebrew receipt sample inspected during discovery was useful only as a risk probe. It is old, public/online, not from the locked proof stores, and not accepted receipt evidence.

Local Tesseract with Hebrew traineddata could detect some Hebrew receipt text and totals after image preprocessing, but product-line names were noisy enough that OCR output must not feed product matching without a benchmark and parser gate.

Local Apple Vision OCR observed in this environment did not include Hebrew in the supported recognition languages, so it is not a current local OCR candidate for this MVP.

## Receipt Input Modes

| input kind | matching-demo proof | OCR benchmark | rules |
|---|---:|---:|---|
| `manual_demo_lines` | yes | no | User-provided only; preserve Hebrew names verbatim; explicitly label as manual; meet line-count, overlap, and near-miss gates |
| `real_redacted_receipt` | yes | yes, if eligible | Must pass privacy, metadata, readability, store, line-count, overlap, and near-miss gates |
| online/public receipt sample | no | no | Smoke/risk discovery only; do not commit as project evidence |
| synthetic/generated receipt | no | no | Never accepted for matching proof or OCR benchmark evidence |

Receipt images from the exact locked Shufersal + Rami Levy proof stores are preferred. Same-chain nearby receipts may be used for OCR provider benchmarking only if explicitly labeled `benchmark_only_not_proof_scope`; they do not satisfy the four matching-demo receipt placeholders unless a future approved plan changes the proof scope.

## Provider Candidate Policy

Active benchmark candidates:

- Tesseract Hebrew (`heb.traineddata`) as the local/offline baseline, backed by the public [`tessdata_fast` Hebrew traineddata](https://github.com/tesseract-ocr/tessdata_fast/blob/main/heb.traineddata).
- Google Cloud Vision text/document OCR with Hebrew language hint support, backed by [Google Cloud Vision OCR language support](https://cloud.google.com/vision/docs/languages).

Support-screen candidates:

- Azure AI Vision Read: verify official printed Hebrew OCR support for the exact Read API/model before including it in the benchmark. Do not assume support from non-OCR Image Analysis language tables in [Azure AI Vision language support](https://learn.microsoft.com/en-us/azure/ai-services/computer-vision/language-support).
- Israeli/Hebrew-specific OCR vendors: screen only if privacy, retention, availability, cost, and integration terms can be reviewed.

Excluded unless official support changes:

- Apple Vision local OCR in the current environment: Hebrew was not available in observed supported recognition languages.
- Amazon Textract: current [official text-detection language support](https://docs.aws.amazon.com/textract/latest/dg/limits-document.html) does not include Hebrew.

Do not choose a provider from documentation alone. Provider selection requires representative benchmark results, privacy review, cost/latency notes, and failure-mode behavior.

## Benchmark Receipt Set

Minimum benchmark set:

- At least 10 real redacted Hebrew receipt images.
- Preferred split: 5 Shufersal and 5 Rami Levy.
- Preferred source: the two locked proof stores, with at least 2 receipts per locked store if obtainable.
- Each primary benchmark receipt should preserve product lines, quantities where present, item prices, receipt total, chain/store name, and purchase date when needed for freshness.
- Each primary benchmark receipt should contain at least 12 product lines when possible.

Redaction and storage:

- Remove or obscure payment details, card digits, loyalty IDs, customer identity, phone/email, exact transaction IDs unless explicitly needed, and unrelated personal metadata.
- Strip EXIF/image metadata before storage or provider calls.
- Do not commit raw unredacted receipt images.
- Store benchmark artifacts only in a future approved data-bearing slice.

## Local OCR Smoke Readiness

Because the near-term receipt supply is limited, the ignored local receipt corpus may be used as a smoke-readiness corpus for developer tooling only. This corpus is useful for checking local file discovery, duplicate detection, tool availability, and future OCR harness plumbing, but it is not accepted MVP proof evidence, OCR benchmark evidence, matching-demo input, evaluator input, source-resolution input, or live-proof evidence.

The local smoke harness must emit sanitized JSON only. It may report aggregate counts, unique image counts, duplicate groups by ordinal, hash prefixes, Tesseract availability, installed language codes, readiness status, a sanitized corpus mode that distinguishes the default ignored local folder from an operator override, and aggregate preprocessing-readiness buckets. Preprocessing-readiness output must stay non-content-addressed: no raw paths, child file names, exact byte sizes, header bytes, EXIF, dimensions, crop/rotation facts, OCR output, source image metadata, or provider output.

As of the 2026-06-15 local smoke run, the current local environment has Tesseract installed with Hebrew traineddata available. The local smoke harness reports `ready_for_local_smoke_without_ocr_execution` with `ocr_attempted=false`; this clears only the local tooling prerequisite for future non-text preprocessing/OCR harness work. It is not an OCR result, not a provider benchmark, and not proof that image-based `/api/scan` is ready.

Local smoke readiness remains separate from OCR benchmarking. Provider selection and image-based `/api/scan` readiness still require the benchmark receipt set, redaction review, parser scoring, and the OCR-to-matching gates below.

## OCR Metrics

OCR benchmark pass criteria:

- Product-line extraction precision >= 90%.
- Product-line extraction recall >= 80%.
- Exact item price extraction >= 95%.
- Receipt total detection >= 95%, or exact total extraction on at least 9 of 10 primary benchmark receipts.
- Chain/store extraction good enough for MVP routing and audit; target >= 90% exact/accepted extraction on primary benchmark receipts.
- Barcode extraction validated when present; barcode OCR is not required for receipts that do not print product barcodes.
- Parser row-pairing false positives must be 0 for lines allowed to feed product matching.

If a provider passes raw OCR but the parser joins names/prices to the wrong line, the provider/parser combination is not accepted for image-based `/api/scan`.

## OCR To Matching Gate

OCR output may feed product matching only after all of these pass:

- The OCR provider and parser pass the benchmark metrics.
- The receipt image passes privacy/redaction and metadata checks.
- The parser emits structured receipt-line candidates with raw Hebrew text, normalized text, price, confidence, and source line location.
- Matching treats each OCR line as an untrusted alias candidate.
- Matching uses the same canonical/source/alias hard gates and false-positive policy as non-OCR inputs.
- Low-confidence, ambiguous, generic, price-conflicted, or identity-conflicted lines become unmatched or review-only.
- OCR output does not auto-create canonical products or active aliases.

## Testing Position

The backend source-of-truth evaluator can start before OCR benchmarking after source rows, selected products, aliases, prices, barcode handling, receipt/manual inputs, and human-reviewed gold labels exist.

Image-based `/api/scan` cannot be considered MVP-ready until the OCR benchmark and parser gates pass.

Direct API smoke may be split later:

- matcher/truth-layer API smoke after the backend evaluator passes;
- real image `/api/scan` smoke only after OCR evaluation passes.

## Explicit Exclusions

This plan does not implement OCR, provider integrations, provider credentials, image upload handling, EXIF stripping code, parser code, runtime matching, API routes, frontend changes, DB migrations, DB writes, seed data, scraping/imports, Railway/Postgres changes, source downloads, or broad product matching.

## Handoff

Next backend work can continue with selected-product row evidence or receipt-input collection against the existing contract.

A later OCR benchmark slice should create machine-readable benchmark artifacts, collect only redacted real receipts, run the candidate providers, score the metrics above, and recommend a provider/privacy posture before any OCR implementation work starts.
