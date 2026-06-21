# Canonical Identity Index Evaluator - VLM Shufersal Online Canary

Date: 2026-06-21

Machine-readable evidence: [`canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.json`](./canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.json)

## Decision

The identity-index evaluator now proves which diagnostic identity candidates are eligible for a future runtime diagnostic path and which rows must remain blocked.

This report is read-only. It does not write DB rows, activate aliases, enable broad fuzzy matching, or promote customer-facing matches.

## Evidence

Input diagnostic report: [`canonical-identity-index-vlm-shufersal-online-2026-06-21.json`](./canonical-identity-index-vlm-shufersal-online-2026-06-21.json)

Evaluator result:

- Status: `evaluator_passed`
- Total cases: `27`
- Active-runtime candidates: `5`
- Blocked non-promotable rows: `22`
- False positives: `0`
- Active rows with blockers: `0`
- Missing selected active rows: `0`

Capability flags:

- `mayPromoteIdentityIndexDiagnosticLookupRows`: `true`
- `mayPromoteCustomerFacingMatches`: `false`
- `mayActivateAliases`: `false`
- `mayEnableBroadFuzzyMatching`: `false`
- `mayWriteDb`: `false`

The five diagnostic active-runtime candidates are:

- `vlm_row_010` / `523224` / `מלח ים דק 500 גרם`
- `vlm_row_011` / `523804` / `מלח הארץ עדין צנצנת 1 ק"ג`
- `vlm_row_015` / `7296073219347` / `לחם אחיד 750 ג' שופרסל`
- `vlm_row_021` / `342856` / `כביסה בדין כחול 4 ק'ג`
- `vlm_row_032` / `7296073224891` / `אדונה קפואה שופרסל`

## Interpretation

The evaluator narrows the next runtime work: a future flagged diagnostic path may consume only the `active_runtime` identity-index rows that have selected source-backed candidates and no blockers.

The other `22` rows remain deliberately non-promotable. They are useful for improving the identity index, but they cannot become customer-facing matches without additional evaluator evidence.

## What Did Not Move

- No DB truth writes.
- No alias activation.
- No live `/api/scan` VLM integration.
- No broad/default fuzzy matching.
- No customer-facing promotion of identity candidates.
- No arbitrary Hebrew receipt support claim.
- No Railway live-proof gate.

## Next Slice

Wire a controlled runtime diagnostic query path for evaluator-passed `active_runtime` identity-index rows behind explicit flags, then rerun local OCR/API/browser smoke. Keep customer-facing cheaper output fail-closed until evaluator and smoke evidence prove the path.
