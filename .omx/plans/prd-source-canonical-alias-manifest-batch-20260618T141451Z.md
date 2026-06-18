# PRD: Source/Canonical Expansion + Alias Manifest Batch

## Status

Strict batch plan. Execute sequentially; review after evaluator/manifest changes and before any DB write or deployment change.

## RALPLAN-DR Summary

### Principles

1. Official source rows can expand evidence, but canonical truth changes only after explicit review/evaluator proof.
2. Approved aliases must be data-driven and auditable; code constants must not define the product scope.
3. Prefer missed matches over false matches.
4. Runtime may use only active, approved aliases; ambiguous aliases fail closed.
5. Full catalog staging must not pollute canonical/source truth.

### Decision Drivers

1. Remove the Cocoa-only evaluator bottleneck so future approvals are manifest-based.
2. Preserve zero-false-positive evidence while widening source/candidate tooling.
3. Keep broad Shufersal/Rami Levy catalog ingestion staged/read-only until a separate import policy is approved.

### Options

| Option | Pros | Cons | Decision |
|---|---|---|---|
| A. Introduce an approved active-alias manifest and make the evaluator prove DB state against it | Scales beyond Cocoa without code edits; auditable | Requires schema/tests/docs | Chosen |
| B. Keep adding constants per approved product | Quick for one more product | Brittle, hidden policy in code | Rejected |
| C. Promote candidate rows directly from staging reports | Fast coverage | Too much false-positive/canonical pollution risk | Rejected |

## Scope

### 1. Broader Official Source/Canonical Expansion

Produce evidence that says what can and cannot expand now. If the current row-bearing staging reports still contain no new strict-approved candidates, record that canonical/source expansion remains blocked.

### 2. Manifest-Driven Approved-Alias Evaluator

Add a committed approval manifest describing approved active-alias groups:

- canonical key,
- exact alias name and normalized alias,
- receipt/source code,
- expected source-backed active rows,
- allowed chain codes,
- activation policy and scope,
- candidate/source evidence refs,
- review artifact refs.

Update the DB source-of-truth evaluator to consume this manifest instead of Cocoa-only constants. The evaluator must fail closed for:

- extra active aliases not present in the manifest,
- missing active aliases for a manifest group,
- wrong alias text or normalized alias,
- wrong canonical key/code/policy/scope,
- duplicate source product rows,
- ambiguous normalized aliases across canonicals.

### 3. Next Alias Candidate Approval/Import/Evaluator Cycle

Rerun the existing row-bearing staging -> candidate -> promotion-gate flow. Only generate a new approval/import/evaluator artifact if strict candidates appear. Otherwise, document that no new activation/import is safe yet.

### 4. Full Catalog Staging Policy

Clarify the policy for future full Shufersal/Rami Levy catalog staging:

- default read-only or staging-only,
- no canonical/source/alias/store-price writes from staging,
- dedupe/freshness/source-file requirements,
- separate approval gates for canonical expansion and active aliases.

### 5. Railway Source Connection

Handle after backend safety work as Standard/Infra. It can be direct/browser/CLI, but should not block the manifest/evaluator slice.

## Exclusions

- No fuzzy matching.
- No broad catalog import into canonical/source truth.
- No additional alias activation unless the manifest/gate proves it safe.
- No runtime matcher behavior changes beyond evaluator proof inputs.
- No OCR provider changes.
- No frontend redesign.

## Acceptance Criteria

- The DB evaluator no longer contains Cocoa-only approved-alias constants.
- The default DB evaluator CLI loads the approved active-alias manifest.
- Existing Cocoa active alias proof remains verified.
- Tests cover happy path and fail-closed manifest drift.
- Evidence docs/status state whether any new candidates were approved.
- Full Shufersal/Rami Levy catalog staging remains blocked/read-only unless a later strict import policy changes it.

## ADR

**Decision:** Move approved active-alias proof from code constants to a committed manifest artifact.

**Drivers:** Future candidate approvals should be data/config artifacts, not evaluator code changes.

**Rejected:** Per-product constants and direct broad import from staging.

**Consequences:** Alias activation remains slower but auditable; future expansion can update one manifest plus rerun evaluator gates.
