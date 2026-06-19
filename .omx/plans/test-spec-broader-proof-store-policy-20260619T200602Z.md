# Test Spec: Broader Proof-Store Policy

## Static Validation

- `jq empty docs/data/broader-proof-store-policy-2026-06-19.json`
- `git diff --check`

## Content Checks

- The JSON has `policy_status="approved_evidence_store_set_documented"`.
- The JSON lists `store_rami_levy_broader_001` and `store_rami_levy_broader_005`.
- Each broader store row includes:
  - `chain_key`
  - `store_code`
  - `store_ref`
  - `source_file`
  - `source_row_ref`
  - `source_item_code`
  - `receipt_unit_price`
  - `official_unit_price`
  - `customer_facing_eligible=true`
- Capability flags keep `fuzzyMatchingAllowed=false`, `runtimeCandidateMatchingAllowed=false`, `aliasActivationAllowed=false`, and `arbitraryReceiptSupportClaimAllowed=false`.
