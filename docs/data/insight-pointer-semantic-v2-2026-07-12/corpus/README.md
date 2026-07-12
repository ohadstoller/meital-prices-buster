# Frozen-Fish Semantic v2 Corpus

This directory freezes the complete `frozen_fish` comparison universe used by the
semantic-v2 pilot. It is committed evidence, not a runtime activation packet.

## Files

- `cases.jsonl` contains one deterministic case per current semantic candidate.
- `review-labels.jsonl` is the independent, complete review input keyed by exact
  `caseId` and `evidenceHash`; the evaluator does not infer these labels from the
  classifier result.
- `manifest.json` binds the source snapshots, review provenance, coverage queues,
  frozen unchanged sample, and corpus hashes.
- `evaluation.json` contains the corpus-bounded confusion matrix, precision/recall,
  coverage results, and promotion gates.

The authoritative legacy denominator is the 1,186-row July 9 packet and production
read-only baseline before local containment. The four quarantined incident pairs are
therefore included even though they have already been deactivated in the local
operating database. Local state cannot shrink the production review denominator.

## Frozen counts

| Queue | Cases |
| --- | ---: |
| Semantic-v2 candidates | 1,412 |
| Active legacy-v1 baseline | 1,186 |
| V2-only candidates | 226 |
| V1/v2 changed | 1,309 |
| V1/v2 unchanged | 103 |
| Source-dependent | 870 |
| Cross-pointer conflicts | 129 |
| Hostile/negative/quarantined | 756 |
| Must-keep accepts | 106 |
| Source-family-stratified unchanged sample | 102 |

The unchanged sample uses
`sha256_per_source_family_v1`, seed
`frozen_fish_unchanged_source_family_sample_20260712_v1`, rate `5%`, and a minimum
of three cases per observed source family. Because most source-family keys are unique
to one canonical product, the union selects 102 of the 103 unchanged cases. The exact
selected IDs and sample hash are frozen in `manifest.json`.

## Current evaluator result

- TP `106`, FP `0`, FN `0`, TN `1,306`;
- precision denominator `106`, precision `100%`;
- recall denominator `106`, recall `100%`;
- all mandatory coverage queues complete;
- duplicate evidence rows `0`.

Hashes:

- reviewed-label file: `sha256:df01446b0f1f560d1386079485967c4a847220c74f7a237a2d354983bf7df623`;
- corpus: `sha256:8723a8aa1945d95949363dc7b470c1bc8624ef05d7cf91d35de104dd61cbc47b`;
- hostile corpus: `sha256:a3764903dccdaf556c1b9bd9061175c09167aecd7d087b7c44bfa511cca4b24e`;
- unchanged sample: `sha256:5893c8d80127921a793b15e59f250d69eae6d41a11eab13f721150bcba36526f`.

## Review truth boundary

All 1,412 labels are frozen separately in `review-labels.jsonl` and currently record
policy-matrix review by `agent:codex-gpt-5.5`. Normal corpus generation requires the
complete file and rejects missing, extra, duplicate, or evidence-stale labels. This is
recorded as `reviewerKind=agent` and `reviewStatus=agent_reviewed`; it is not represented as
human approval. The approved PRD requires human review for promotion, so
`humanReviewComplete=false` and `promotionReady=false` remain fail-closed.

The explicit `--bootstrap-review-labels` mode is proposal scaffolding only. It may be
used to create a first review queue, but its output is not an independent evaluation
until a reviewer checks or corrects it. Changing any label or rationale in the frozen
review file changes the cases/corpus hashes; the evaluator then reports real FP/FN
against the classifier output.

A future human attestation must bind both the exact `corpusHash` and the separately
scoped `hostileCorpusHash`. Editing labels, evidence, queue membership, sample
configuration, or source snapshots changes the relevant digest and invalidates that
attestation.

The machine-bound shape is in `human-attestation.schema.json`; the intentionally
invalid unsigned starting point is `human-attestation.template.json`. Only after a
human reviews and explicitly approves the complete corpus, copy the template to the
canonical tracked file `human-attestation.json`, set `decision=approve`, a real
`human:<reviewer-id>`, UTC timestamp, and substantive rationale, and commit that file
with the promotion packet. Do not create the canonical file before approval. Then
re-run from the repository root with its repo-relative path:

```bash
env TSX_TSCONFIG_PATH=web/tsconfig.json node web/node_modules/tsx/dist/cli.mjs \
  web/scripts/product-insights/generate-frozen-fish-gold-corpus.ts \
  --human-attestation docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/human-attestation.json
```

The generator rejects absolute paths, paths outside the repository, non-canonical
locations, symlinks, stale hashes, agent/bot identities, partial scope, non-approve
decisions, blank evidence, and any attestation that does not cover the exact 1,412-case
ID digest. The manifest stores only the canonical repo-relative path. A valid
attestation changes only the review gate and evaluation/manifest status; it does not
change the frozen corpus or hostile-corpus hashes.
