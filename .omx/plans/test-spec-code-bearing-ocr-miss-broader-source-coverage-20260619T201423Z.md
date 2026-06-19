# Test Spec: Code-Bearing OCR Miss Broader Source Coverage

## Static Evidence

- JSON must have `status="blocked_valid_no_new_code_bearing_cheaper_candidates"`.
- JSON must have `counts.new_customer_facing_cheaper_candidates=0`.
- JSON must list the two remaining current receipt code-bearing misses:
  - `7290000189192`
  - `7290016272796`

## Safety Assertions

- `capability_flags.may_write_db=false`
- `capability_flags.may_activate_aliases=false`
- `capability_flags.may_enable_fuzzy_matching=false`
- `capability_flags.may_enable_runtime_candidate_matching=false`
- `capability_flags.may_promote_live_proof=false`

## Docs

- Markdown summary explains why no import or live-smoke rerun is useful from this slice.
- `docs/STATUS.md` points to the evidence.
