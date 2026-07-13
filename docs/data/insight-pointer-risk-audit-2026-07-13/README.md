# Semantic pointer collision-risk audit (2026-07-13)

This is the decision gate after generalizing the fish corpus/smoke tooling. It ranks all 51 remaining v1 Inside Category pointers across 20,983 frozen exact-canonical candidates from the July 9 artifact.

## What the audit means

- It detects source-only matches, strict word containment, split-field matches, source disagreement, display-copy context not enforced by the v1 rule, canonical-name conflict, and pre-deduplication cross-pointer claims.
- A row in `review-queue.jsonl` is a `heuristic_candidate`, not a confirmed bug.
- `lower_signal` requires zero observed source-only, split-field, or containment dependencies. No signal band authorizes deferral, promotion, or semantic attestation; manual labels are still required before deciding to skip a term.
- Scope violations whose names contain an exact allowed token can evade lexical collision signals. This audit therefore prioritizes review but cannot establish that a term is safe.
- Pre-deduplication overlaps are symmetric pair-level evidence. They stay in the queue but do not add lexical-signal points or determine a pointer band without direction/compatibility review.
- The audit does not calculate precision or recall because the 51 terms do not yet have reviewed gold corpora.

Confirmed bugs produced by this pass: 0. Review candidates: 4336. Signal-band counts: high_signal=29, incident=0, insufficient_evidence=0, lower_signal=0, medium_signal=22.

Observed signals: 1674 source-only canonical mismatches plus 36 split-field dependencies (1710 combined), 62 collision-shaped containment candidates, 1550 source-alias disagreements, and 1458 frozen candidates with pre-deduplication cross-pointer overlaps.

## Reproducibility and safety

Inputs are hash-bound in `manifest.json`: compactSourceSnapshot, pointerSpecs, rawProvenance. The tracked `source-snapshot/` contains only fields consumed by this audit and is bound to source snapshot `sha256:c0d44537623ad3aa793261391e365da16af6e229fe44bc931a358323222a7de6`, its byte hashes, canonical-data hashes, row counts, the original raw hashes, and the current pointer-spec hash. `universe-manifest.json` additionally binds every pointer's exact canonical-ID-set hash/count and the conflict-claim set.

Normal clean-checkout command: `pnpm --dir web insights:audit:pointer-risk`. It verifies and reads the tracked compact snapshot without the ignored raw files. Explicit raw refresh command: `pnpm --dir web insights:audit:pointer-risk --rebuild-source-snapshot`. Raw refresh is rejected unless both large ignored July 9 files reproduce their frozen SHA-256 hashes. With pnpm 10, do not insert a standalone `--`; this workspace passes it literally to the TypeScript CLI.

This command performs file reads and writes audit artifacts only. It does not write the database, activate runtime insights, alter runtime matching, create quarantine releases, generate promotion packets, run migrations, or deploy Railway.
