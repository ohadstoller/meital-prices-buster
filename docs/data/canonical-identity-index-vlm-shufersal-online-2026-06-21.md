# Canonical Identity Index Diagnostic - VLM Shufersal Online Canary

Date: 2026-06-21

Machine-readable evidence: [`canonical-identity-index-vlm-shufersal-online-2026-06-21.json`](./canonical-identity-index-vlm-shufersal-online-2026-06-21.json)

## Decision

The VLM intake pivot now has a tracked diagnostic identity-index layer. It precomputes source-backed candidates from the official Shufersal/Rami Levy identity corpus and assigns fail-closed statuses before any runtime/customer-facing promotion.

This report remains diagnostic-only. It does not write DB rows, activate aliases, enable broad fuzzy matching, or promote customer-facing matches.

## Evidence

The Shufersal Online canary accepted VLM rows were evaluated against the local official identity corpus:

- Catalog source rows: `12,512`
- Aliases indexed from source/canonical names: `20,080`
- Exact-code keys: `10,909`
- Code-suffix keys: `42,943`
- Receipt rows evaluated: `27`
- Candidate found rows: `22`
- Active-runtime-safe rows: `5`
- Needs-review rows: `1`
- Blocked rows: `16`
- No-candidate rows: `5`

Active-runtime-safe rows:

- `vlm_row_010` / `523224` / `מלח ים דק 500 גרם` -> `מלח ים דק 500ג מלח הארץ`
- `vlm_row_011` / `523804` / `מלח הארץ עדין צנצנת 1 ק"ג` -> `מלח עדין מלח הארץ 1`
- `vlm_row_015` / `7296073219347` / `לחם אחיד 750 ג' שופרסל` -> `לחם אחיד פרוס750ג שופרסל`
- `vlm_row_021` / `342856` / `כביסה בדין כחול 4 ק'ג` -> `בדין מרכך כביסה כחול`
- `vlm_row_032` / `7296073224891` / `אדונה קפואה שופרסל` -> `אפונה ירוקה מוקפאת 800ג`

Needs-review rows:

- `vlm_row_014` / `3806851` / `חטיפים מתוקים עלית 390 גרם`

The dominant blockers are:

- `ambiguous_top_candidate`: `11`
- `exact_global_code_missing`: `4`
- `quantity_value_conflict`: `4`
- `below_runtime_threshold`: `1`
- `variant_token_conflict`: `1`
- `percent_conflict`: `1`
- `no_identity_candidate`: `1`

## Interpretation

This confirms the MVP bottleneck after VLM intake: row extraction is no longer the main issue for this canary, but automatic identity acceptance is still too risky for most rows. Valid global barcode misses now fail closed as `exact_global_code_missing` instead of falling back to noisy name-token candidates, quantity/unit-only overlap no longer seeds name candidates, exact global barcodes can become active only when the exact-code candidate is already the top-ranked candidate with no blockers, and source-code-suffix plus name-token candidates can become diagnostic-active only after blocker checks and a clear score gap from the next different canonical. That allows the noisy `אדונה`/`אפונה` OCR row to resolve by exact barcode and the `מלח הארץ עדין` and `בדין כחול` private-code rows to resolve by suffix/name evidence while keeping code/name pairing conflicts and close cross-canonical ties blocked.

The correct next move is not broad runtime fuzzy matching. The next move is to improve the precomputed identity-index evidence and evaluator gates so more rows can become `active_runtime` safely.

## What Did Not Move

- No DB truth writes.
- No alias activation.
- No live `/api/scan` VLM integration.
- No broad/default fuzzy matching.
- No customer-facing promotion of these identity candidates.
- No arbitrary Hebrew receipt support claim.
- No Railway live-proof gate.

## Next Slice

Improve identity-index candidate quality and evaluator coverage around the dominant blocker classes:

1. Split same-brand/near-variant candidate ties more precisely.
2. Strengthen package/quantity normalization for source names and receipt names.
3. Add evaluator cases for active-runtime-safe rows, needs-review rows, and ambiguous near-misses.
4. Only after evaluator proof, allow a controlled runtime diagnostic path to query `active_runtime` identity-index rows.
