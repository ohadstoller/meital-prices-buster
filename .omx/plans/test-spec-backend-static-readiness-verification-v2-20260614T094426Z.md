# Test Spec: Backend Static Readiness Verification v2

## Static CLI Smoke Matrix

Run the 16 commands listed in the PRD. A command passes the smoke check only if:

- process exit code is `0`
- stdout is valid JSON
- stderr is empty
- parsed status is the expected blocked/static status for that report

## Expected Statuses

- Source-of-truth: `blocked_static_fixture_scaffold`
- Seed/import dry-run: `blocked_valid_dry_run`
- Import readiness preflight: `blocked_valid_import_readiness_preflight`
- Gold-set coverage: `blocked_static_gold_set_coverage`
- Gold-set review triage: `blocked_gold_set_review_triage`
- Source-review packet: `blocked_gold_set_source_review_packet`
- Gold-set evaluator readiness: `blocked_static_gold_set_evaluator_readiness`
- Evaluator-ready gate contract: `blocked_gold_set_evaluator_ready_gate_contract`
- Review-decision contract: `blocked_gold_set_review_decision_contract`
- Decision-intake artifact: `blocked_gold_set_decision_intake_artifact`
- False-positive target contract: `blocked_false_positive_evaluator_target_contract`
- Barcode blocker resolution: `blocked_barcode_blocker_resolution`
- Barcode scope finalization: `blocked_barcode_scope_finalization_handoff`
- Receipt-input contract readiness: `blocked_receipt_input_contract_readiness`
- Receipt-input gap handoff: `blocked_receipt_input_gap_handoff`
- Static MVP readiness: `blocked_static_backend_mvp_readiness`

## Additional Verification

After writing the evidence doc, run:

```sh
git diff --check
```

If any report CLI fails, inspect and fix only the minimal static-report defect needed to restore blocked-valid read-only behavior, then rerun the failed command and the aggregate static readiness report.

## Review Criteria

- The evidence doc must not overclaim live/backend readiness.
- The command table must include the expanded static readiness surface, not only the older v1 subset.
- No generated report JSON should be committed unless explicitly planned.
