# PRD: Runtime Name OCR Coverage Improvement

## Decision

Do not enable runtime-name matching live yet. First, add a stricter coverage/evidence pass that answers whether current OCR name-only and truncated-name rows can safely produce source-backed runtime candidates from imported catalog truth.

## Scope

1. Re-run or extend the OCR/name-only corpus analysis to list:
   - no-code product-looking rows,
   - low-code/private-code rows,
   - OCR-truncated names attached to known source codes,
   - current runtime candidate match result and blocker reason.
2. If the existing tooling already captures enough data, produce a new dated evidence report without code changes.
3. If the tooling lacks blocker-level detail, add a read-only report helper or small CLI extension.
4. Add focused tests if code changes are needed.
5. Keep runtime candidate matching disabled by default and do not update Railway/live flags.
6. Update `docs/STATUS.md` only with verified evidence.

## Out Of Scope

- Runtime candidate production enablement.
- Broad fuzzy matching.
- Alias activation.
- DB source/canonical/store-price writes.
- Manual product-code entry as truth.
- Claiming arbitrary Hebrew receipt support.
- UI changes.

## Acceptance Criteria

- A dated report explains why current OCR/name rows do or do not produce safe runtime-name matches.
- Report distinguishes exact-code misses, private-code fallbacks, no-code rows, and truncated-name rows.
- If any code changes are made, targeted parser/scorer/report tests pass.
- No capability flag claims runtime-name live readiness unless evaluator and smoke evidence prove it.

## RALPLAN-DR Summary

### Principles

- Use runtime-name matching as a guardrail-backed fallback, not permanent truth.
- Measure corpus blockers before changing thresholds.
- Keep customer-facing cards strictly source-backed and cheaper-only.
- Prefer false negatives over false positives.

### Decision Drivers

- Current demo still only benefits from exact-code matches.
- No-code OCR rows are the highest false-positive risk.
- The user wants faster MVP progress without manual per-product approvals.

### Viable Options

1. **Evidence-first coverage report.**
   - Pros: fast, safe, reveals blockers.
   - Cons: may not increase match count immediately.
2. **Loosen scorer thresholds now.**
   - Pros: may match more rows quickly.
   - Cons: high false-positive risk and violates current gate posture.
3. **Import source rows for no-code candidates first.**
   - Pros: stronger truth layer.
   - Cons: current schnitzel evidence is not deterministic enough.

Chosen path: evidence-first coverage report, then only targeted parser/scorer changes if the blocker evidence supports a safe improvement.
