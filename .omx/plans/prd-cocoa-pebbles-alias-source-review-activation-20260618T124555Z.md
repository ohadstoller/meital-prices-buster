# PRD: Cocoa Pebbles Alias Source-Review Activation Slice

Generated: 2026-06-18T12:45:55Z

## Goal

Close the specific row-bearing alias promotion blocker for the three evaluator-eligible Cocoa Pebbles candidates without broadening matching policy.

## Scope

- Add supplemental gold/source-review coverage for the official-source-backed `884912129512` Cocoa Pebbles candidates.
- Keep the original 52-case MVP gold set immutable.
- Extend the alias promotion gate so it can consume supplemental gold/review artifacts and still fail closed on duplicate/conflicting case IDs.
- Rerun the alias promotion gate against row-bearing candidates and supplemental review coverage.
- Add a guarded activation script that can activate approved exact receipt-name aliases only after a clean gate.
- Attempt DB activation only if database configuration is available; otherwise record the activation blocker.
- Rerun local OCR/browser E2E only if aliases are actually activated in a configured DB.

## Non-Goals

- No fuzzy matching.
- No broad catalog import.
- No canonical product expansion.
- No source product expansion.
- No store-price import.
- No OCR parser/provider changes.
- No frontend changes unless E2E evidence proves activated aliases exist.
- No alias activation from row-bearing evidence alone.

## Safety Rules

- Supplemental review coverage is source-review/gate evidence only; it is not source evidence approval for broad imports.
- Promotion can approve only a separate activation slice. The gate itself must keep `mayWriteDb=false`.
- Activation must require `status=approved_for_separate_alias_activation_slice`.
- Activation must write only `product_aliases` rows with `source_product_id IS NOT NULL`.
- Ambiguous aliases must stay blocked.
- Numeric/barcode aliases must not be activated as name aliases.
- Existing conflicting active aliases must fail the write.

## Acceptance Criteria

- Supplemental Cocoa Pebbles review artifact is documented under `docs/data/`.
- Alias promotion gate supports supplemental gold/review inputs with tests.
- Gate rerun reports:
  - `false_positive_count=0`
  - `wrong_canonical_count=0`
  - `ambiguous_alias_count=0`
  - `candidate_without_true_positive_gold_match_count=0`
  - `missing_source_review_decision_count=0`
- If DB config is present, activation writes only approved exact aliases and records a JSON evidence artifact.
- If DB config is absent, activation is explicitly blocked and documented.
- `docs/STATUS.md` reflects the post-slice state.
