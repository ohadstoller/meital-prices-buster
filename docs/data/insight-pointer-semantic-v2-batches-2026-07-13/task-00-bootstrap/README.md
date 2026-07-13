# T0 Bootstrap and Live-state Reconciliation

Status: **in progress**. T0 is the trusted baseline for T1; T1 must not start from
the current dirty working tree. T0 has not been merged to `main`, deployed to
Railway, or used for another pointer migration.

## Completed live-state reconciliation

The frozen-fish pilot is already complete in production:

- live application commit:
  `c60163df7299d6d8f97da0f9a8831e9337105306`;
- Railway deployment: `1e6c9931-0584-45b0-ac86-ca1d721cb015`;
- active `frozen_fish` v1 rows: `0`;
- active `frozen_fish` v2 rows: `106`;
- active v1/v2 canonical overlap: `0`;
- unexpired affected sessions: `0`;
- candidate rows match the approved promotion packet;
- unrelated active inventory is unchanged;
- packet, corpus, evaluation, and quarantine artifacts are stable under lock;
- persisted backup table:
  `insights_semantic_v2_backup_20260713t111810791z_5ae64570`, `1,187` rows.

The fresh production database check ran in `--verify-only` mode and made no write.
The backup content hash remains in the redacted operational promotion report and is
not duplicated here.

Fresh production scan, persisted session, all chat pages, and PNG share proof passed
for the controlled six-product set:

| Product | Expected and observed insight state |
| --- | --- |
| Frozen whole tilapia | Frozen-fish insight shown |
| Chocolate | Independent chocolate insight shown |
| Frozen chicken | No frozen-fish insight |
| Salmon cat food | No frozen-fish insight |
| Fish seasoning | No frozen-fish insight |
| Three-grain cereal | No frozen-fish insight |

The 430x932 browser proof displayed all six products, exactly two insight
paragraphs, and the final summary, with zero console warnings/errors.
The bounded post-smoke Railway check found no application error log and no HTTP
5xx response in the following 20-minute window (`25` requests, `24` 2xx, `1`
4xx, `0` 5xx). The running deployment remained `SUCCESS`, with low CPU and
approximately `210 MB` current memory use.

This does not migrate any other pointer. All other **51** Inside Category pointers
remain on v1: 29 currently rank `high_signal` and 22 rank `medium_signal`. Those
labels prioritize review; they are not confirmed defects or safety verdicts.

## T0 baseline and deployment boundary

Railway currently watches repository branch `main`; a `main` push auto-deploys.
No preview environment was observed. Therefore:

1. T0 is committed and pushed only to a non-`main` baseline branch as baseline
   commit **B**.
2. Evidence ref **E** begins with a commit whose sole parent is exact **B**;
   every decision-ledger entry binds the same exact **B**.
3. Checkpoint closeout commit **C** has exactly parent **B** and adds only its
   canonical per-task sealed checkpoint file. The checkpoint pins exact B commit/tree
   objects and exact E commit/tree/content objects.
4. T0 is not merged or deployed by itself.
5. T1 branches from exact immutable checkpoint commit **C**, not B, a moving
   branch, or an expectation copied from E.
6. T0 support code first reaches Railway only in the exact human-approved T1
   candidate.

Checkpoint retries are siblings, not descendants: each attempt Cn has the exact
frozen application candidate Bn as its sole parent and adds the same canonical
per-task checkpoint path. If E advances without an application-tree change, create
a new sibling Cn from Bn; the earlier C fails against the advanced E. If the
application candidate changes, create a new Bn and then its sibling Cn. A C commit
is never merged, deployed, or used as the next application-candidate base. The only
exception is the T0 closeout C, which is intentionally the exact starting commit for
T1 so the T0 trust framework enters T1's candidate ancestry once.

Batch decisions and proof objects use a separate non-`main` Git evidence ref. The
current private free GitHub repository cannot apply server-side branch protection to
that ref, so integrity comes from exact commit/object/content hashes plus an
append-only parent/ledger validator. Rewrite, deletion, parent discontinuity, or
unavailable evidence fails closed and blocks deployment. After baseline B is
pushed, both the separate evidence-ref E push and checkpoint-closeout C push must
be proven not to create a Railway production or preview deployment.

The independently supplied trust root is the full SHA of checkpoint commit C.
The verifier does not accept a caller-selected expectation file. It derives C's
sole added path, requires the canonical per-task form
`docs/data/insight-pointer-semantic-v2-batches-2026-07-13/<task-id>/evidence-checkpoint.json`,
reads that path with `git show <exact-C>:<canonical-path>`, verifies that C has
exactly parent B and that its complete B-to-C diff is only that one added file,
derives `<task-id>` from that path, requires `checkpointId` to equal
`checkpoint:<task-id>`, and requires E to use exactly
`docs/data/insight-pointer-semantic-v2-batches-2026-07-13/<task-id>/evidence/`
with its ledger at `evidence/decision-ledger.jsonl`. Every ledger entry's
`batchId` must equal the same task ID. It then verifies the path sealed inside
the checkpoint, verifies the checkpoint hash, and verifies B's exact commit/tree
object hashes. Only then does
it fetch E into an isolated temporary bare repository and apply the expectation
sealed by C. That expectation pins the genesis and current tip commit, commit
payload, tree, tree payload, exact content hashes, decision IDs, and genesis Git
parent B. Verification also requires a strict single-parent path from genesis to
tip, every ledger entry's `batchId` equal to the checkpoint task and
`baseCommitSha` equal to B, byte-for-byte append-only
JSONL ledger history with
`parentDecisionId` continuity, and immutable prior evidence blobs. A deleted,
rewritten, merged, renamed, unavailable, or discontinuous ref is rejected. A
successful run emits a deterministic checkpoint hash:

```sh
pnpm --dir web insights:verify:evidence-ref \
  --remote origin \
  --checkpoint-commit <independently-recorded-full-C-SHA>
```

An expectation JSON copied from E, generated locally, or passed by path is not an
authorization and cannot be used by this command. The independently recorded C
SHA must come from outside the evidence ref; without that exact value, deployment
verification and T1 branching fail closed.

For the T0 bootstrap contract, both `genesis.contentHashes` and
`tip.contentHashes` are exact inventories of every file under `evidenceRoot`;
missing and unexpected paths both fail. If genesis and tip are the same commit,
both independent pin sets are still checked. The evidence genesis has exactly one
ledger entry and is a direct child of exact baseline B. A two-commit bootstrap can
use a `blocked` genesis followed by a `planned` child, with no packet, return, or
review references. `ledgerContract` must be
`t0_bootstrap_no_referenced_artifacts_v1`.

This T0 verifier deliberately rejects any packet/return/review reference. Before
T1 stores such references, T1 must wire the existing cross-artifact semantic
ledger validator with the exact packet, return, review, execution-evidence, and
review-target objects. The bootstrap verifier must not silently claim those
domain references were resolved.

Every human-decision envelope must be a direct JSON child of the fixed
`<evidenceRoot>/human-decisions/` subtree at the reversible percent-encoded
`<envelopeId>.json` path. Exact-C verification parses and validates every envelope
before filtering by actor/kind/subject, rejects nested, renamed, malformed,
duplicate, or misplaced envelope artifacts, and derives the complete subject
history from the pinned E tip. Callers cannot supply a history map or omit a later
rejection. Completeness is relative to the independently recorded latest exact C
for the gate; a mutable ref or stale caller-selected C is never discovered as
authority. The promotion-grade wrapper additionally requires the expected task ID,
candidate B commit/tree, envelope ID/hash, and explicit expected decision, and
rejects a valid checkpoint from another task or candidate.

The trusted approver registry is independently pinned in T0 code to
`sha256:3a76eb067c293e460896d097e8d17378f02aec94af6d12c06b9b0bec6337846d`.
An internally self-consistent replacement registry is not trusted. Human decision
verification requires the complete connected supersession history, verifies every
OpenSSH signature, binds every child to the predecessor artifact hash, and accepts
only the effective unsuperseded tip. A later rejection invalidates an earlier
approval.

## T0 trust ownership

T0 owns these eight versioned schemas and their runtime validators:

1. decision ledger;
2. execution packet;
3. execution return;
4. review verdict;
5. local-acceptance request;
6. local-acceptance decision;
7. local-acceptance proof manifest;
8. human-decision envelope.

The JSON Schemas are strict structural interchange contracts, not promotion
authorities. The TypeScript semantic validators are normative for canonical hashes,
packet/return/review bindings, decision-ledger transitions, exact proof coverage,
artifact availability, detached signatures, and every approval gate. A document may
be schema-shaped yet still fail these runtime-only cross-field checks.
Decision-ledger `inputHashes` reserves `packet:<id>`, `return:<id>`, and
`review:<id>` for exact cross-artifact references; missing, extra, or mismatched
reserved references fail closed. Ambiguity and scope-blocked returns use the SHA-256
of an empty diff and may not report changed paths or executed commands.
The ledger root has both `parentDecisionId` and `supersedes` set to null. Every
child names its parent in `parentDecisionId` and separately sets `supersedes` to
that parent's exact `artifactHash`; either linkage being absent or mismatched is
rejected.

T0 also owns canonical hashing, supersession validation, append-only evidence-chain
validation, and the independently verifiable human-provenance foundation. T1 wires
those generic primitives into the corpus-attestation, local-acceptance, and
production-payload gates, then implements and proves the first non-fish
promotion/quarantine integration.

## Model routing

- planner and independent reviewer: `gpt-5.6-sol`, reasoning `ultra`;
- selected fast-preparation candidate: `gpt-5.6-luna`, reasoning `medium`,
  restricted to read-only deterministic preparation;
- rejected fast candidate: `gpt-5.3-codex-spark`, reasoning `high`, because
  its explicitly selected calibration task ended with `systemError` before work.

The Luna task passed T0's deterministic reproduction, reversible test-edit,
ambiguity escalation, and out-of-scope-file calibration cases. The Codex app
dispatch request explicitly selected the model and reasoning setting; the worker
runtime did not expose an independent model/reasoning readback, so the calibration
is rejected for implementation authority. The complete non-secret record is in
`model-calibration.json`. Luna remains read-only and has no code-editing, semantic,
approval, Railway, database, production, session, or completion authority. Sol owns
all implementation and release work until runtime identity is independently proven.

## Remaining T0 exit work

T0 must not be marked complete until all of the following exist and pass:

- all eight schemas, validators, hashing/supersession, evidence-chain, and
  provenance foundations;
- retained exact model-dispatch and fast-model calibration evidence;
- fixes from the current review plus a clear independent follow-up review;
- targeted and full verification required by the canonical plan;
- one clean immutable baseline B pushed to a non-`main` branch;
- one B-rooted validated append-only evidence ref E with exact retrieval hashes;
- one independently recorded, immutable, and retrievable closeout C whose sole
  parent is B and whose sole diff is its canonical per-task sealed checkpoint file;
- a successful exact-C verifier result binding B and E;
- proof that none of the B, E, or C pushes deployed Railway.

After these gates close, T1 must rerun the verifier from the independently
recorded full C SHA and branch from exact C. It must not branch from B,
reconstruct T0 from uncommitted files, accept an arbitrary expectation, or use a
later moving branch tip.
