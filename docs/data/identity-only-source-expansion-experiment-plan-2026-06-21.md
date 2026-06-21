# Identity-Only Source Expansion Experiment Plan

Date: 2026-06-21

## Goal

Run a diagnostic-only experiment to test whether broader official product identity coverage improves matchability for the same accepted VLM receipt rows without changing customer-facing runtime behavior.

This is not a comparison-price expansion. Broader official product rows may feed identity lookup only; customer-facing savings still compare only against approved MVP comparison-store prices.

## Scope

Inputs:

- Accepted cached VLM rows from the Shufersal Online canary.
- Rami Levy VLM canary rows only if already available in a usable cached form.
- Current DB/source identity rows as the baseline.
- Broader official Shufersal/Rami Levy catalog files, especially Shufersal Online/current broader `PriceFull` rows, as identity-only evidence.

Outputs:

- Baseline diagnostic summary from current source identity rows.
- Expanded identity-only diagnostic summary.
- Delta report showing whether rows improved, got worse, or became newly ambiguous.

## Required Delta Fields

- Rows tested.
- Candidate-found count.
- `active_runtime` count.
- `needs_review` count.
- Blocked count.
- Blockers by reason:
  - ambiguity
  - quantity conflict
  - unit conflict
  - percent conflict
  - variant conflict
  - weak evidence
  - missing source coverage
- Rows improved from blocked/no-safe-match to `active_runtime`.
- Rows improved from blocked/no-safe-match to `needs_review`.
- Rows that got worse or became newly ambiguous.
- Identity-resolution bucket counts:
  - `official_identity_row_resolved`
  - `app_canonical_product_resolved`
  - `price_comparable`

Synthetic identity-only rows, including any `identity_only:*` identifiers, must not be counted as app-canonical readiness or customer-facing price comparability.

## Guardrails

- No DB truth writes.
- No alias activation.
- No broad/default fuzzy runtime enablement.
- No customer-facing promotion.
- No production VLM promotion.
- Comparison-price scope remains limited to approved MVP comparison stores.
- Broader official product rows are identity evidence only, not automatic price-comparison rows.
- Statuses remain fail-closed: `active_runtime`, `needs_review`, and `blocked_ambiguous` with explicit blocker reasons.

## Success Condition

The experiment is worth productionizing only if all of these are true:

- At least `5` previously blocked rows improve into safe `active_runtime` diagnostic lookup or `needs_review`, or at least `20%` of previously blocked rows improve, whichever is lower.
- Newly active diagnostic rows have `0` active rows with blockers.
- Newly active diagnostic rows have `0` synthetic `identity_only:*` rows counted as app-canonical readiness.
- Newly active diagnostic rows have `0` customer-facing price comparability claims from identity-only rows.
- The expanded run has `0` worsened rows and `0` newly ambiguous rows versus baseline.

If it succeeds, productionize an identity-only source expansion/import path as a separate slice. If it does not succeed, do not productionize; keep the report as evidence and continue with identity ambiguity resolution or VLM/intake price-evidence diagnostics.

## MVP Checkpoint / Exit Rule

This experiment is part of a bounded MVP readiness checkpoint, not an unbounded effort to finish every blocker.

After the identity-index evaluator and this identity-only source expansion experiment, produce one short readiness decision:

- `ready_for_constrained_mvp_demo`
- `not_ready_blocked_by_intake`
- `not_ready_blocked_by_identity_alias`
- `not_ready_blocked_by_source_coverage`
- `not_ready_blocked_by_price_evidence`
- `not_ready_blocked_by_live_deploy_proof`

If the expanded identity-only corpus does not meet the safe-lift threshold above, stop expanding scope and report the classified blocker instead of adding speculative matching/import/OCR slices.

The MVP goal is considered handled for this loop when the repo contains a verified readiness decision: either a constrained MVP demo is ready with evidence, or the remaining blocker is explicitly classified with the next recommended product/engineering decision.
