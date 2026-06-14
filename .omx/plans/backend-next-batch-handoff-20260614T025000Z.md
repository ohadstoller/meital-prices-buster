# Backend Next Batch Handoff

Generated after commit `41470a6` (`Surface barcode scope blockers in static readiness`).

## Current State

The static backend readiness lane now aggregates these blocked-valid components:

- source-of-truth scaffold,
- seed/import dry-run,
- receipt-input contract,
- receipt-line fixture diagnostics,
- gold-set static coverage/evaluator readiness,
- gold-set decision intake,
- false-positive evaluator target,
- barcode scope finalization.

The report is still intentionally blocked. It is useful as a single readiness view, but it does not prove DB import, runtime matching, OCR, API behavior, frontend integration, evaluator readiness, or live proof.

## Next Human-Independent Tasks

Handle these before trying to import data or wire API/frontend behavior:

1. **Static Report Drift Hardening**
   - Centralize shared gold-set queue descriptors or add generated freshness checks.
   - Include barcode scope expected counts/IDs in the same drift-hardening strategy or document why the duplicated fail-closed constants must remain duplicated.
   - Keep this DB-independent and read-only.

2. **Static Readiness Verification v2**
   - Re-run all static report CLIs after the barcode-scope aggregation.
   - Add/update a dated verification evidence doc under `docs/data/`.
   - Confirm every aggregate readiness flag remains false and every report exits with expected blocked-valid JSON.

3. **Review Decision Input Contract**
   - Define the future input shape for human gold-label and source-review decisions.
   - Validate empty/pending state only.
   - Do not record approvals, accept labels, activate aliases, clear evaluator gates, or infer human decisions.

4. **Receipt Input Acceptance Contract**
   - Define how future user-provided manual-demo receipt lines or real redacted receipt inputs will be accepted.
   - Validate provenance/redaction/source-resolution linkage requirements.
   - Do not promote existing local surrogate receipt images into evidence.

## Human/Data-Gated Work

These stay blocked until explicit evidence or credentials exist:

- actual human gold-label/source-review decisions,
- accepted real receipt inputs or explicitly labeled manual-demo lines,
- explicit barcode scope decisions for `GC-B02`, `GC-B05`, `GC-B07`, `GC-B04`, and `GC-B06`,
- real OCR provider benchmark with redacted Hebrew receipts,
- `TEST_DATABASE_URL` / approved DB environment for seed/import verification,
- Railway client-workspace transfer and production deployment changes.

## Out Of Scope For The Next Batch

- DB writes/imports or SQL changes,
- scraping/download adapters,
- runtime matching,
- alias activation,
- evaluator execution or auto-accept,
- OCR provider integration,
- API/frontend compatibility migration,
- Railway/Postgres changes.

## Suggested Next Ralplan Prompt

Plan the next backend static report drift-hardening slice. Centralize or verify shared gold-set queue descriptors and barcode scope expected-state constants so static report families cannot drift silently. Keep it DB-independent and read-only. Define exact files, freshness checks, tests, acceptance criteria, and exclusions. Do not implement DB writes/imports, SQL, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, evaluator execution, or receipt evidence promotion. Update `docs/STATUS.md` only if status changes.
