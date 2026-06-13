# PRD: Backend Gold-Set Source Review Packet

## Decision

Build a source-review packet layer on top of the existing static gold-set triage report and static source-of-truth fixture. The packet is a reviewer handoff artifact, not an evaluator, importer, matcher, or approval workflow.

## Principles

- Preserve the current static-only safety boundary.
- Reuse existing triage and coverage contracts instead of inventing new source truth.
- Make human review queues explicit and deterministic.
- Fail closed if any readiness flag or invalid contract appears.
- Keep all output reproducible without a database, OCR provider, network, API route, or frontend.

## Decision Drivers

1. The next backend lane needs a clear review packet before any evaluator/API proof can make trustworthy claims.
2. The existing triage packet already proves current blocked-valid partitioning and should remain the source of queue truth.
3. Human reviewers need allowed decision shapes and blockers, but no code should approve labels automatically.

## Scope

- Add a typed `GoldSetSourceReviewPacket` builder derived from `GoldSetReviewTriagePacket` for queue truth and enriched from `StaticSourceOfTruthIndex` for source evidence refs.
- Include current queue totals, invariant flags, reviewer instructions, queue-specific allowed outcomes, source-row evidence summaries, and per-case review prompts.
- Add a JSON CLI report that mirrors the existing report style.
- Add tests for deterministic totals, fail-closed invariants, queue coverage, and CLI behavior.
- Add a concise docs/data review packet artifact explaining the current queues and manual review handoff.
- Update `docs/STATUS.md` only if the status or next-lane evidence changes.

## Out Of Scope

- DB writes, SQL, migrations, imports, seed DB work, runtime matching, alias activation, OCR/provider integration, API/frontend changes, Railway/deployment changes, source downloads, package/dependency changes, or broad matching logic.
- Label approval, canonical product changes, source-row mutation, or turning any case evaluator/live-proof ready.

## Viable Options

### Option A: Add a Triage-Derived, Source-Enriched Review Packet

Pros:
- Small, deterministic, and aligned with existing static triage.
- Gives reviewers a concrete artifact without changing truth data.
- Easy to test and fail closed.
- Includes inspectable source-row refs without duplicating source-of-truth ownership.

Cons:
- Still requires a later human-review recording slice.

### Option B: Extend the Existing Triage Packet Directly

Pros:
- Fewer files.

Cons:
- Blurs triage partitioning with human-review workflow language.
- Raises regression risk for existing tests and downstream report consumers.

### Option C: Create Static Markdown Only

Pros:
- Fast to document.

Cons:
- Not machine-verifiable and likely to drift from current JSON fixtures.

## Data Ownership Contract

- Queue assignment, totals, readiness counts, blockers, and fail-closed status come from `GoldSetReviewTriagePacket`.
- Source-row refs and row metadata come from `StaticSourceOfTruthIndex` and remain read-only fixture evidence.
- Evaluator readiness remains owned by `GoldSetEvaluatorReadinessReport`.
- The packet may summarize source evidence for manual inspection, but it must not redefine canonical truth, approve labels, activate aliases, or promote readiness.

## Chosen Approach

Option A. Add a triage-derived, source-enriched packet so review semantics are explicit while the existing triage packet remains the canonical partitioning layer and static source-of-truth remains the source evidence owner.

## Consequences

- The backend will have a reproducible review handoff artifact.
- Later slices can add human-review decisions or evaluator gates without mixing them into static triage.
- Current blockers remain blockers; this slice does not unblock evaluator/API/import readiness by itself.

## Acceptance Criteria

- Current report is `blocked_gold_set_source_review_packet` with 52 assigned cases and queue totals matching the existing triage.
- All runtime/evaluator/live-proof/alias/DB permissions remain false or zero.
- Static evidence reviewable and barcode-blocked positive cases include inspectable canonical/source-row evidence refs and representative row metadata from the existing static source-of-truth fixture.
- Cases without static source evidence explicitly report missing evidence instead of synthesizing refs.
- CLI emits deterministic JSON, supports the same source override flags as the triage report, and exits nonzero only for invalid semantic or bootstrap failures.
- Tests prove no DB/OCR/API/frontend/mock/network/matcher surfaces are introduced.
- Documentation clearly states this is a manual review packet and not an approval/evaluator gate.

## Ralph Handoff

Implement as one owner in the product-identity static-report lane. Verify with targeted product-identity tests, CLI smoke, full `pnpm --dir web test`, typecheck, lint, and `git diff --check`.
