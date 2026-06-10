# MVP Receipt Input Collection Contract

**Status:** Collection criteria only; not accepted receipt evidence
**Source plan:** [../../.omx/plans/backend-mvp-receipt-input-collection-contract-20260609T205446Z.md](../../.omx/plans/backend-mvp-receipt-input-collection-contract-20260609T205446Z.md)
**Proof scope:** [mvp-proof-scope.md](./mvp-proof-scope.md)
**Current evidence artifact:** [mvp-source-resolution-evidence.md](./mvp-source-resolution-evidence.md)
**Machine-readable intake manifest:** [mvp-receipt-input-intake-manifest.json](./mvp-receipt-input-intake-manifest.json)
**OCR decision plan:** [mvp-ocr-evaluation-and-receipt-intake-plan.md](./mvp-ocr-evaluation-and-receipt-intake-plan.md)
**Created:** 2026-06-09T21:00:30Z

This artifact defines how the four MVP matching-demo receipt inputs may be collected later. It is collection criteria only and not accepted receipt evidence. It does not collect receipt images, receipt lines, OCR output, source-product rows, barcode replacements, evaluator fixtures, seed data, or import data.

The current source-resolution evidence schema v1.3 intentionally keeps all receipt inputs as `input_kind="missing"`, `image_status="not_available"`, `privacy_status="blocked"`, `receipt_line_refs=[]`, and `ocr_benchmark_eligible=false`. Keep that evidence state unchanged until a future approved data-bearing slice receives real redacted receipts or explicitly labeled manual-demo lines.

[mvp-receipt-input-intake-manifest.json](./mvp-receipt-input-intake-manifest.json) is the machine-readable no-input companion for this contract. It records collection readiness only and does not accept receipt evidence.

## Scope Boundaries

- Chains: Shufersal + Rami Levy only.
- Stores: the two locked primary proof stores only.
- Receipt placeholders: the four proof-scope receipt refs listed below.
- Allowed future inputs: `real_redacted_receipt` or `manual_demo_lines`.
- Current collection status: `not_collected` for every row.
- This contract does not authorize scraping, downloads, imports, OCR, runtime matching, seed DB writes, API/frontend changes, DB migrations, Railway/Postgres changes, source product row review, barcode replacement, gold-set approval, or broad product matching.

## Collection Rows

Every future receipt input must satisfy its row-specific target before it can be represented in a later evidence artifact.

| receipt_ref | chain_key | store_ref | accepted_input_kind | collection_status | required_lines_min | required_lines_max | canonical_overlap_min | required_near_miss_pressure | privacy_gate_status | redaction_required | ocr_benchmark_eligible | matching_demo_eligible | manual_demo_allowed | verbatim_hebrew_required | validation_status | blockers |
|---|---|---|---|---|---:|---:|---:|---|---|---|---|---|---|---|---|---|
| `receipt_shufersal_demo_01` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `real_redacted_receipt` or `manual_demo_lines` | `not_collected` | 12 | 20 | 8 | dairy percent or package-size conflict | `blocked_until_redaction_review` | true | false | false | true | true | `not_validated` | `receipt_input_missing`, `privacy_redaction_not_verified`, `canonical_overlap_not_verified`, `near_miss_pressure_not_verified` |
| `receipt_shufersal_demo_02` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `real_redacted_receipt` or `manual_demo_lines` | `not_collected` | 12 | 20 | 8 | private-label, variant, or multipack conflict | `blocked_until_redaction_review` | true | false | false | true | true | `not_validated` | `receipt_input_missing`, `privacy_redaction_not_verified`, `canonical_overlap_not_verified`, `near_miss_pressure_not_verified` |
| `receipt_rami_levy_demo_01` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `real_redacted_receipt` or `manual_demo_lines` | `not_collected` | 12 | 20 | 8 | dairy percent or package-size conflict | `blocked_until_redaction_review` | true | false | false | true | true | `not_validated` | `receipt_input_missing`, `privacy_redaction_not_verified`, `canonical_overlap_not_verified`, `near_miss_pressure_not_verified` |
| `receipt_rami_levy_demo_02` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `real_redacted_receipt` or `manual_demo_lines` | `not_collected` | 12 | 20 | 8 | private-label, weighted/internal, or multipack conflict | `blocked_until_redaction_review` | true | false | false | true | true | `not_validated` | `receipt_input_missing`, `privacy_redaction_not_verified`, `canonical_overlap_not_verified`, `near_miss_pressure_not_verified` |

## Field Contract

| field | required | allowed_or_expected_values |
|---|---|---|
| `receipt_ref` | yes | One of the four receipt refs in this contract |
| `chain_key` | yes | `shufersal` or `rami_levy` |
| `store_ref` | yes | One of the two locked primary proof stores |
| `accepted_input_kind` | yes | `real_redacted_receipt` or `manual_demo_lines` |
| `collection_status` | yes | `not_collected`, `submitted_for_review`, `accepted_for_matching_demo`, `rejected` |
| `required_lines_min` | yes | `12` |
| `required_lines_max` | yes | `20` |
| `canonical_overlap_min` | yes | `8` |
| `required_near_miss_pressure` | yes | The row-specific near-miss category |
| `privacy_gate_status` | yes | `blocked_until_redaction_review`, `passed`, `failed` |
| `redaction_required` | yes | `true` for every real receipt image |
| `ocr_benchmark_eligible` | yes | `false` until a real redacted image passes OCR eligibility gates |
| `matching_demo_eligible` | yes | `false` until the receipt/manual lines pass this contract |
| `manual_demo_allowed` | yes | `true`, but only for user-provided manual-demo lines |
| `verbatim_hebrew_required` | yes | `true` |
| `validation_status` | yes | `not_validated`, `passed`, `failed` |
| `blockers` | yes | Any unmet collection, privacy, overlap, near-miss, or evidence-version blockers |
| `notes` | optional | Review notes; never raw unredacted receipt data |

## Privacy And Redaction Gates

Real receipt images are blocked until redaction is reviewed. A real receipt input must:

- Remove or obscure payment details, card digits, loyalty IDs, customer identity, phone/email, personally identifying cashier/operator values, exact transaction IDs unless explicitly required, and unrelated personal metadata.
- Preserve chain/store identity, purchase date if needed for source freshness, product line names, quantities, and prices.
- Strip EXIF and image metadata before storage or OCR benchmarking.
- Keep the product-line area readable after redaction.
- Avoid committing raw unredacted receipts to the repo.

If privacy redaction cannot be verified, keep `privacy_gate_status="blocked_until_redaction_review"`, `ocr_benchmark_eligible=false`, and `matching_demo_eligible=false`.

## Real Receipt Vs Manual-Demo Rules

- Real redacted receipts may support both matching-demo proof and later OCR benchmarking only after privacy, metadata, store, line-count, canonical-overlap, and near-miss gates pass.
- Manual-demo lines may support matching-demo proof only.
- Manual-demo lines must be explicitly labeled as manual-demo input.
- Manual-demo lines must preserve user-provided Hebrew product names verbatim.
- The rule is simple: manual-demo lines must not be invented by the agent.
- Manual-demo lines, hand-entered tables, generated images, and synthetic fixtures never satisfy OCR benchmark evidence.

## OCR Benchmark Eligibility

Set `ocr_benchmark_eligible=false` unless all of these are true:

- The input is a real redacted receipt image from one of the two locked proof stores.
- The image is representative and readable enough for OCR.
- Redaction and metadata stripping have passed.
- Product names, quantities, and prices remain visible enough for benchmark scoring.
- The input is not a manual-demo line list, synthetic fixture, generated image, or hand-entered table.

Passing this contract does not start OCR work. OCR provider benchmarking remains a later slice.

The OCR decision plan is now captured in [mvp-ocr-evaluation-and-receipt-intake-plan.md](./mvp-ocr-evaluation-and-receipt-intake-plan.md). Manual-demo lines remain matching-proof inputs only; real redacted receipt images are required before OCR benchmark evidence can exist.

## Canonical Overlap And Near-Miss Requirements

- Each receipt needs 12-20 product lines.
- At least 8 lines must overlap candidate canonical products from [mvp-proof-scope.md](./mvp-proof-scope.md).
- Each receipt must include its row-specific near-miss pressure.
- Near misses must remain distinguishable from canonical positives by brand, percent, quantity, unit, pack count, private label, weighted/internal status, flavor, or variant.
- Ambiguous or generic items stay unmatched or review-only.
- Missed matches are acceptable; false matches are not acceptable for the proof set.

## Validation Criteria

A future receipt input can pass this contract only when:

- The receipt ref, chain, and store match this contract.
- The input kind is real redacted receipt or user-provided manual-demo lines.
- No raw unredacted receipt data is committed.
- Line count is between 12 and 20.
- At least 8 lines overlap canonical seed candidates.
- The row-specific near-miss pressure is present.
- Hebrew product names are preserved verbatim.
- Manual-demo inputs are clearly labeled manual and excluded from OCR benchmarking.
- Evidence schema/version handling is explicit in the later data-bearing slice.

## Acceptance Criteria For This Slice

- This file exists and covers all four receipt placeholders.
- This file remains collection criteria only and not accepted receipt evidence.
- `docs/data/mvp-source-resolution-evidence.schema.json` remains unchanged at the current source-resolution schema version.
- `docs/data/mvp-source-resolution-evidence.json` remains unchanged, with all receipt inputs still missing.
- `docs/data/mvp-receipt-input-intake-manifest.json` may point to this contract as collection readiness only, without claiming receipt inputs were collected.
- Status and handoff docs can point to this contract without claiming receipt inputs were collected.

## Future Evidence Mapping Gate

This Markdown contract must not become a quiet parallel source of truth. Before any future slice accepts receipt inputs, it must either:

- bump or extend the source-resolution evidence schema and JSON artifact so accepted receipt inputs are machine-readable, or
- add an explicit validation mapping from this contract to the evidence artifact used by the receipt/gold-set evaluator.

Until one of those happens, this file remains collection criteria only and not accepted receipt evidence.

## Handoff

The next data-bearing receipt slice can use this contract to accept either:

- Four real redacted receipt images, preferably two from each locked proof store, or
- Four explicitly labeled user-provided manual-demo line sets for matching proof only.

That future slice must decide whether to bump the source-resolution evidence schema/artifact to represent accepted receipt inputs. Until then, seed/import/evaluator/API/frontend/deployment work remains blocked by missing receipt evidence, missing accepted selected-product row coverage, unresolved barcode placeholders, and unreviewed gold-set labels.

OCR remains a separate image-intake gate. Even if manual-demo lines are accepted for matching proof, image-based `/api/scan` is not MVP-ready until an OCR provider/parser passes the benchmark gates in [mvp-ocr-evaluation-and-receipt-intake-plan.md](./mvp-ocr-evaluation-and-receipt-intake-plan.md).
