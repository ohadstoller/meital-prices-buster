import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

import {
  computeInsideCategoryArtifactHash,
  INSIDE_CATEGORY_EVIDENCE_VERSION,
  assertDecisionLedgerEntry,
  assertHumanDecisionEnvelope,
  canonicalizeInsideCategoryEvidence,
  hashInsideCategoryEvidenceValue,
  validateDecisionLedgerChain,
  validateSupersessionChain,
  verifyHumanDecisionChain,
  type DecisionLedgerEntry,
  type HumanDecisionEnvelope,
  type Sha256Hash,
  type VerifiedHumanDecisionChain,
  type VerifyHumanDecisionChainInput,
} from "./inside-category-batch-evidence";

const TEMPORARY_FETCH_REF = "refs/codex/inside-category-evidence-verification";
const MAX_GIT_OUTPUT_BYTES = 64 * 1024 * 1024;
const MAX_GIT_OPERATION_MS = 60_000;
const DEFAULT_MAX_COMMITS = 1_000;

const INSIDE_CATEGORY_GIT_EVIDENCE_ROOT =
  "docs/data/insight-pointer-semantic-v2-batches-2026-07-13" as const;

function assertCanonicalInsideCategoryTaskId(taskId: string): void {
  if (!/^task-[0-9]{2}[A-Za-z0-9-]*$/u.test(taskId)) {
    throw new Error("checkpoint taskId is not canonical");
  }
}

export function insideCategoryGitEvidenceCheckpointPath(taskId: string): string {
  assertCanonicalInsideCategoryTaskId(taskId);
  return `${INSIDE_CATEGORY_GIT_EVIDENCE_ROOT}/${taskId}/evidence-checkpoint.json`;
}

export function insideCategoryGitEvidenceRoot(taskId: string): string {
  assertCanonicalInsideCategoryTaskId(taskId);
  return `${INSIDE_CATEGORY_GIT_EVIDENCE_ROOT}/${taskId}/evidence`;
}

export function insideCategoryGitEvidenceDecisionLedgerPath(
  taskId: string,
): string {
  return `${insideCategoryGitEvidenceRoot(taskId)}/decision-ledger.jsonl`;
}

export const INSIDE_CATEGORY_GIT_EVIDENCE_CHECKPOINT_PATH =
  insideCategoryGitEvidenceCheckpointPath("task-00-bootstrap");

export interface GitEvidencePinnedCommit {
  commitSha: string;
  commitPayloadHash: Sha256Hash;
  treeSha: string;
  treePayloadHash: Sha256Hash;
  decisionId: string;
  parentDecisionId: string | null;
  contentHashes: Record<string, Sha256Hash>;
}

export interface InsideCategoryGitEvidenceExpectation {
  reference: string;
  evidenceRoot: string;
  decisionLedgerPath: string;
  ledgerContract: "t0_bootstrap_no_referenced_artifacts_v1";
  genesis: GitEvidencePinnedCommit & {
    parentCommitSha: string | null;
  };
  tip: GitEvidencePinnedCommit;
  maxCommits?: number;
}

export interface InsideCategoryGitEvidenceCheckpointArtifact {
  artifactKind: "inside_category_git_evidence_checkpoint";
  artifactVersion: typeof INSIDE_CATEGORY_EVIDENCE_VERSION;
  artifactHash: Sha256Hash;
  createdAt: string;
  supersedes: null;
  checkpointId: string;
  checkpointPath: string;
  baseline: {
    commitSha: string;
    commitPayloadHash: Sha256Hash;
    treeSha: string;
    treePayloadHash: Sha256Hash;
  };
  expectationHash: Sha256Hash;
  expectation: InsideCategoryGitEvidenceExpectation;
}

export interface GitEvidenceCommitObject {
  commitSha: string;
  commitPayloadHash: Sha256Hash;
  treeSha: string;
  treePayloadHash: Sha256Hash;
  parentCommitShas: string[];
}

export interface GitEvidenceBlobObject {
  path: string;
  blobSha: string;
  content: Uint8Array;
  contentHash: Sha256Hash;
}

export interface FetchedGitEvidenceRef {
  remoteTipCommitSha: string;
  readCommit(commitSha: string): Promise<GitEvidenceCommitObject>;
  readBlob(commitSha: string, path: string): Promise<GitEvidenceBlobObject>;
  listBlobs(commitSha: string, root: string): Promise<Record<string, string>>;
  dispose(): Promise<void>;
}

export type GitEvidenceRefFetcher = (
  remote: string,
  reference: string,
  repositoryPath?: string,
) => Promise<FetchedGitEvidenceRef>;

export interface VerifyInsideCategoryGitEvidenceRefInput {
  remote: string;
  /** Independently supplied exact checkpoint-closeout commit C. */
  checkpointCommitSha: string;
  /** Repository containing C and its exact parent baseline B. */
  repositoryPath?: string;
  fetcher?: GitEvidenceRefFetcher;
}

export interface VerifiedInsideCategoryGitEvidenceRef {
  checkpointCommitSha: string;
  checkpointTaskId: string;
  checkpointPath: string;
  checkpointCommitPayloadHash: Sha256Hash;
  checkpointTreeSha: string;
  checkpointTreePayloadHash: Sha256Hash;
  checkpointArtifactHash: Sha256Hash;
  expectationHash: Sha256Hash;
  baselineCommitSha: string;
  baselineCommitPayloadHash: Sha256Hash;
  baselineTreeSha: string;
  baselineTreePayloadHash: Sha256Hash;
  reference: string;
  genesisCommitSha: string;
  tipCommitSha: string;
  commitCount: number;
  tipDecisionId: string;
  checkpointHash: Sha256Hash;
  humanDecisionEnvelopes: VerifiedGitHumanDecisionEnvelope[];
  commits: Array<{
    commitSha: string;
    commitPayloadHash: Sha256Hash;
    treeSha: string;
    treePayloadHash: Sha256Hash;
    parentCommitSha: string | null;
    decisionId: string;
    parentDecisionId: string | null;
    ledgerHash: Sha256Hash;
    contentHashes: Record<string, Sha256Hash>;
  }>;
}

export interface VerifiedGitHumanDecisionEnvelope {
  path: string;
  contentHash: Sha256Hash;
  envelope: HumanDecisionEnvelope;
}

export interface VerifyHumanDecisionFromGitEvidenceInput
  extends Omit<
    VerifyHumanDecisionChainInput,
    | "envelope"
    | "completeSupersessionChain"
    | "expectedDecision"
    | "subjectArtifactContent"
  >,
    VerifyInsideCategoryGitEvidenceRefInput {
  expectedDecision: "approved" | "rejected";
  expectedEnvelopeId: string;
  expectedEnvelopeHash: Sha256Hash;
  expectedBaselineCommitSha: string;
  expectedBaselineTreeSha: string;
  expectedTaskId: string;
}

export interface VerifiedHumanDecisionFromGitEvidence
  extends VerifiedHumanDecisionChain {
  checkpointCommitSha: string;
  checkpointPath: string;
  checkpointHash: Sha256Hash;
  baselineCommitSha: string;
  baselineTreeSha: string;
  evidenceTipCommitSha: string;
  historyInventoryHash: Sha256Hash;
  historyEnvelopeIds: string[];
  historyPaths: string[];
}

export interface LoadedInsideCategoryGitEvidenceCheckpoint {
  checkpointCommitSha: string;
  checkpointTaskId: string;
  checkpointPath: string;
  checkpointCommitPayloadHash: Sha256Hash;
  checkpointTreeSha: string;
  checkpointTreePayloadHash: Sha256Hash;
  artifact: InsideCategoryGitEvidenceCheckpointArtifact;
}

/**
 * Verifies a remote evidence ref using only the checkpoint file sealed by the
 * independently supplied exact closeout commit C. Arbitrary expectation files
 * are deliberately not accepted as verifier input.
 */
export async function verifyInsideCategoryGitEvidenceRef(
  input: VerifyInsideCategoryGitEvidenceRefInput,
): Promise<VerifiedInsideCategoryGitEvidenceRef> {
  assertSafeGitRemote(input.remote);
  assertGitSha(input.checkpointCommitSha, "checkpointCommitSha");
  if (input.fetcher && process.env.NODE_ENV !== "test") {
    throw new Error("a custom Git evidence fetcher is allowed only in tests");
  }

  const checkpoint = await loadInsideCategoryGitEvidenceCheckpointFromCommit({
    checkpointCommitSha: input.checkpointCommitSha,
    repositoryPath: input.repositoryPath,
  });
  const expectation = checkpoint.artifact.expectation;

  const fetched = await (input.fetcher ?? fetchInsideCategoryGitEvidenceRef)(
    input.remote,
    expectation.reference,
    input.repositoryPath,
  );
  try {
    if (fetched.remoteTipCommitSha !== expectation.tip.commitSha) {
      throw new Error(
        "remote evidence tip does not match the externally pinned tip commit",
      );
    }

    const newestFirst: GitEvidenceCommitObject[] = [];
    let cursor = expectation.tip.commitSha;
    while (true) {
      if (newestFirst.length >= (expectation.maxCommits ?? DEFAULT_MAX_COMMITS)) {
        throw new Error("evidence commit chain exceeds the configured maximum");
      }
      const commit = await fetched.readCommit(cursor);
      assertGitEvidenceCommitObject(commit, cursor);
      newestFirst.push(commit);
      if (cursor === expectation.genesis.commitSha) {
        const expectedParent = expectation.genesis.parentCommitSha;
        const expectedParents = expectedParent === null ? [] : [expectedParent];
        if (!sameStrings(commit.parentCommitShas, expectedParents)) {
          throw new Error("evidence genesis Git parent does not match its external pin");
        }
        break;
      }
      if (commit.parentCommitShas.length !== 1) {
        throw new Error("evidence commits after genesis must have exactly one parent");
      }
      cursor = commit.parentCommitShas[0];
    }

    const commits = newestFirst.reverse();
    assertPinnedCommitObject("genesis", commits[0], expectation.genesis);
    assertPinnedCommitObject(
      "tip",
      commits[commits.length - 1],
      expectation.tip,
    );

    let previousLedgerBytes: Uint8Array | null = null;
    let previousDecision: DecisionLedgerEntry | null = null;
    let previousContent:
      | Record<string, { blobSha: string; contentHash: Sha256Hash }>
      | null = null;
    const seenDecisionIds = new Set<string>();
    let completeLedger: DecisionLedgerEntry[] = [];
    let humanDecisionEnvelopes: VerifiedGitHumanDecisionEnvelope[] = [];
    const checkpointCommits: VerifiedInsideCategoryGitEvidenceRef["commits"] = [];

    for (let index = 0; index < commits.length; index += 1) {
      const commit = commits[index];
      const blobs = await readAndHashEvidenceTree(
        fetched,
        commit.commitSha,
        expectation.evidenceRoot,
      );
      const ledger = blobs[expectation.decisionLedgerPath];
      if (!ledger) {
        throw new Error("decision ledger is unavailable or was renamed");
      }
      const ledgerEntries = parseDecisionLedger(ledger.content);
      completeLedger = ledgerEntries;

      if (previousLedgerBytes === null) {
        if (ledgerEntries.length !== 1) {
          throw new Error("evidence genesis must contain exactly one ledger line");
        }
      } else {
        if (!startsWithBytes(ledger.content, previousLedgerBytes)) {
          throw new Error("decision ledger is not byte-for-byte append-only");
        }
        if (ledgerEntries.length !== index + 1) {
          throw new Error("each evidence commit must append exactly one ledger line");
        }
      }

      const decision = ledgerEntries[ledgerEntries.length - 1];
      if (decision.batchId !== checkpoint.checkpointTaskId) {
        throw new Error(
          "evidence decision batchId does not match checkpoint task",
        );
      }
      if (decision.baseCommitSha !== checkpoint.artifact.baseline.commitSha) {
        throw new Error(
          "evidence decision baseCommitSha does not match checkpoint baseline B",
        );
      }
      if (seenDecisionIds.has(decision.decisionId)) {
        throw new Error(`duplicate decisionId in evidence ledger: ${decision.decisionId}`);
      }
      seenDecisionIds.add(decision.decisionId);
      if (decision.parentDecisionId !== previousDecision?.decisionId && !(previousDecision === null && decision.parentDecisionId === null)) {
        throw new Error("decision-ledger parentDecisionId continuity is broken");
      }

      const contentIdentity = Object.fromEntries(
        Object.entries(blobs).map(([path, blob]) => [
          path,
          { blobSha: blob.blobSha, contentHash: blob.contentHash },
        ]),
      );
      if (previousContent !== null) {
        for (const [path, identity] of Object.entries(previousContent)) {
          if (path === expectation.decisionLedgerPath) {
            continue;
          }
          if (contentIdentity[path] === undefined) {
            throw new Error(`immutable evidence content was deleted or renamed: ${path}`);
          }
          if (
            contentIdentity[path].blobSha !== identity.blobSha ||
            contentIdentity[path].contentHash !== identity.contentHash
          ) {
            throw new Error(`immutable evidence content was rewritten: ${path}`);
          }
        }
      }

      const contentHashes = Object.fromEntries(
        Object.entries(blobs)
          .sort(([left], [right]) => compareCodePoints(left, right))
          .map(([path, blob]) => [path, blob.contentHash]),
      );
      if (index === 0) {
        assertPinnedEvidenceState(
          "genesis",
          expectation.genesis,
          contentHashes,
          decision,
        );
      }
      if (index === commits.length - 1) {
        assertPinnedEvidenceState(
          "tip",
          expectation.tip,
          contentHashes,
          decision,
        );
        humanDecisionEnvelopes = readHumanDecisionEnvelopeInventory(
          blobs,
          expectation.evidenceRoot,
        );
      }

      checkpointCommits.push({
        commitSha: commit.commitSha,
        commitPayloadHash: commit.commitPayloadHash,
        treeSha: commit.treeSha,
        treePayloadHash: commit.treePayloadHash,
        parentCommitSha: commit.parentCommitShas[0] ?? null,
        decisionId: decision.decisionId,
        parentDecisionId: decision.parentDecisionId,
        ledgerHash: ledger.contentHash,
        contentHashes,
      });
      previousLedgerBytes = ledger.content;
      previousDecision = decision;
      previousContent = contentIdentity;
    }

    for (const entry of completeLedger) {
      const hasReservedReference = Object.keys(entry.inputHashes).some((key) =>
        /^(?:packet|return|review):/u.test(key),
      );
      if (
        entry.packetId !== null ||
        entry.reviewIds.length !== 0 ||
        hasReservedReference
      ) {
        throw new Error(
          "T0 bootstrap evidence forbids packet/return/review references; T1 must use the cross-artifact semantic ledger validator",
        );
      }
    }
    validateDecisionLedgerChain({
      entries: completeLedger,
      packets: [],
      returns: [],
      reviews: [],
      executionEvidence: {},
      reviewTargets: {},
    });

    const checkpointPayload = {
      contract: "inside-category-git-evidence-checkpoint-v1",
      checkpointCommit: {
        commitSha: checkpoint.checkpointCommitSha,
        commitPayloadHash: checkpoint.checkpointCommitPayloadHash,
        treeSha: checkpoint.checkpointTreeSha,
        treePayloadHash: checkpoint.checkpointTreePayloadHash,
      },
      checkpointTaskId: checkpoint.checkpointTaskId,
      checkpointArtifactHash: checkpoint.artifact.artifactHash,
      checkpointPath: checkpoint.checkpointPath,
      expectationHash: checkpoint.artifact.expectationHash,
      baseline: checkpoint.artifact.baseline,
      ledgerContract: expectation.ledgerContract,
      reference: expectation.reference,
      genesisCommitSha: commits[0].commitSha,
      tipCommitSha: commits[commits.length - 1].commitSha,
      commits: checkpointCommits,
    };
    return {
      checkpointCommitSha: checkpoint.checkpointCommitSha,
      checkpointTaskId: checkpoint.checkpointTaskId,
      checkpointPath: checkpoint.checkpointPath,
      checkpointCommitPayloadHash: checkpoint.checkpointCommitPayloadHash,
      checkpointTreeSha: checkpoint.checkpointTreeSha,
      checkpointTreePayloadHash: checkpoint.checkpointTreePayloadHash,
      checkpointArtifactHash: checkpoint.artifact.artifactHash,
      expectationHash: checkpoint.artifact.expectationHash,
      baselineCommitSha: checkpoint.artifact.baseline.commitSha,
      baselineCommitPayloadHash:
        checkpoint.artifact.baseline.commitPayloadHash,
      baselineTreeSha: checkpoint.artifact.baseline.treeSha,
      baselineTreePayloadHash: checkpoint.artifact.baseline.treePayloadHash,
      reference: expectation.reference,
      genesisCommitSha: commits[0].commitSha,
      tipCommitSha: commits[commits.length - 1].commitSha,
      commitCount: commits.length,
      tipDecisionId: previousDecision?.decisionId ?? "",
      checkpointHash: hashInsideCategoryEvidenceValue(
        "inside-category-git-evidence-checkpoint-v1",
        checkpointPayload,
      ),
      humanDecisionEnvelopes,
      commits: checkpointCommits,
    };
  } finally {
    await fetched.dispose();
  }
}

/**
 * Verifies a human decision against the complete subject-scoped history read
 * from the exact evidence tip pinned by independently supplied checkpoint C.
 * Callers cannot provide or truncate the supersession chain.
 *
 * Operationally, C must be the latest independently recorded checkpoint for
 * the gate being evaluated. This function proves completeness relative to that
 * exact C; it deliberately never discovers authority from a mutable branch.
 */
export async function verifyHumanDecisionFromGitEvidence(
  input: VerifyHumanDecisionFromGitEvidenceInput,
): Promise<VerifiedHumanDecisionFromGitEvidence> {
  assertIdentifier(input.expectedEnvelopeId, "expectedEnvelopeId");
  assertSha256Hash(input.expectedEnvelopeHash, "expectedEnvelopeHash");
  assertGitSha(input.expectedBaselineCommitSha, "expectedBaselineCommitSha");
  assertGitSha(input.expectedBaselineTreeSha, "expectedBaselineTreeSha");
  const expectedCheckpointPath = insideCategoryGitEvidenceCheckpointPath(
    input.expectedTaskId,
  );
  const verifiedEvidence = await verifyInsideCategoryGitEvidenceRef({
    remote: input.remote,
    checkpointCommitSha: input.checkpointCommitSha,
    repositoryPath: input.repositoryPath,
    fetcher: input.fetcher,
  });
  if (verifiedEvidence.checkpointPath !== expectedCheckpointPath) {
    throw new Error("exact-C checkpoint path does not match expected task");
  }
  if (
    verifiedEvidence.baselineCommitSha !== input.expectedBaselineCommitSha ||
    verifiedEvidence.baselineTreeSha !== input.expectedBaselineTreeSha
  ) {
    throw new Error("exact-C baseline does not match the expected candidate");
  }
  const canonicalExpectedSubject = canonicalizeInsideCategoryEvidence(
    input.expectedSubject,
  );
  validateSupersessionChain(
    verifiedEvidence.humanDecisionEnvelopes.map(({ envelope }) => envelope),
    {
      id: (envelope) => envelope.envelopeId,
      scope: (envelope) =>
        `${envelope.decisionKind}\0${envelope.actor.actorId}\0${canonicalizeInsideCategoryEvidence(envelope.subject)}`,
      predecessorHash: (envelope) => envelope.supersedesArtifactHash,
    },
  );
  const scopedHistory = verifiedEvidence.humanDecisionEnvelopes.filter(
    ({ envelope }) =>
      envelope.actor.actorId === input.expectedActorId &&
      envelope.decisionKind === input.expectedDecisionKind &&
      canonicalizeInsideCategoryEvidence(envelope.subject) ===
        canonicalExpectedSubject,
  );
  if (scopedHistory.length === 0) {
    throw new Error(
      "exact-C evidence tip contains no human decision for the expected subject scope",
    );
  }
  const requested = scopedHistory.find(
    ({ envelope }) => envelope.envelopeId === input.expectedEnvelopeId,
  );
  if (!requested || requested.envelope.artifactHash !== input.expectedEnvelopeHash) {
    throw new Error(
      "expected human decision envelope ID/hash is unavailable in the exact-C subject history",
    );
  }
  const subjectArtifactContent = await readExactGitSubjectArtifact(
    input,
    verifiedEvidence,
  );
  const verifiedDecision = await verifyHumanDecisionChain({
    envelope: requested.envelope,
    completeSupersessionChain: scopedHistory.map(({ envelope }) => envelope),
    expectedActorId: input.expectedActorId,
    expectedDecision: input.expectedDecision,
    expectedDecisionKind: input.expectedDecisionKind,
    expectedSubject: input.expectedSubject,
    subjectArtifactContent,
    registry: input.registry,
    now: input.now,
    maxAgeMs: input.maxAgeMs,
    futureToleranceMs: input.futureToleranceMs,
    signatureVerifier: input.signatureVerifier,
  });
  const inventory = scopedHistory.map(({ path, contentHash, envelope }) => ({
    path,
    contentHash,
    envelopeId: envelope.envelopeId,
    envelopeHash: envelope.artifactHash,
  }));
  return {
    ...verifiedDecision,
    checkpointCommitSha: verifiedEvidence.checkpointCommitSha,
    checkpointPath: verifiedEvidence.checkpointPath,
    checkpointHash: verifiedEvidence.checkpointHash,
    baselineCommitSha: verifiedEvidence.baselineCommitSha,
    baselineTreeSha: verifiedEvidence.baselineTreeSha,
    evidenceTipCommitSha: verifiedEvidence.tipCommitSha,
    historyInventoryHash: hashInsideCategoryEvidenceValue(
      "inside-category-human-decision-history-inventory-v1",
      {
        checkpointCommitSha: verifiedEvidence.checkpointCommitSha,
        checkpointPath: verifiedEvidence.checkpointPath,
        checkpointHash: verifiedEvidence.checkpointHash,
        baselineCommitSha: verifiedEvidence.baselineCommitSha,
        baselineTreeSha: verifiedEvidence.baselineTreeSha,
        evidenceTipCommitSha: verifiedEvidence.tipCommitSha,
        subject: input.expectedSubject,
        inventory,
      },
    ),
    historyEnvelopeIds: inventory.map(({ envelopeId }) => envelopeId),
    historyPaths: inventory.map(({ path }) => path),
  };
}

async function readExactGitSubjectArtifact(
  input: VerifyHumanDecisionFromGitEvidenceInput,
  verifiedEvidence: VerifiedInsideCategoryGitEvidenceRef,
): Promise<Uint8Array> {
  const fetched = await (input.fetcher ?? fetchInsideCategoryGitEvidenceRef)(
    input.remote,
    verifiedEvidence.reference,
    input.repositoryPath,
  );
  try {
    if (fetched.remoteTipCommitSha !== verifiedEvidence.tipCommitSha) {
      throw new Error("evidence reference changed while resolving the signed subject");
    }
    const taskRoot = verifiedEvidence.checkpointPath.slice(
      0,
      -"/evidence-checkpoint.json".length,
    );
    const listed = await fetched.listBlobs(verifiedEvidence.tipCommitSha, taskRoot);
    const matches: Uint8Array[] = [];
    for (const path of Object.keys(listed).sort(compareCodePoints)) {
      if (!isHumanDecisionSubjectCandidatePath(path, input.expectedSubject.kind)) {
        continue;
      }
      const blob = await fetched.readBlob(verifiedEvidence.tipCommitSha, path);
      if (blob.blobSha !== listed[path] || sha256Bytes(blob.content) !== blob.contentHash) {
        throw new Error("signed subject blob changed while reading exact-C evidence");
      }
      const parsed = tryParseJson(blob.content);
      const embeddedHash =
        parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>).artifactHash
          : undefined;
      if (
        blob.contentHash === input.expectedSubject.hash ||
        embeddedHash === input.expectedSubject.hash
      ) {
        matches.push(blob.content);
      }
    }
    if (matches.length !== 1) {
      throw new Error(
        `exact-C evidence must contain exactly one hash-bound subject artifact; found ${matches.length}`,
      );
    }
    return matches[0];
  } finally {
    await fetched.dispose();
  }
}

function isHumanDecisionSubjectCandidatePath(path: string, kind: string): boolean {
  switch (kind) {
    case "local_acceptance_request":
      return /\/evidence\/local-acceptance\/requests\/[^/]+\.json$/u.test(path);
    case "corpus_attestation":
      return /\/corpus\/human-attestation\.json$/u.test(path);
    case "promotion_payload":
      return /\/promotion-packet\.json$/u.test(path);
    default:
      throw new Error(`unsupported human decision subject kind: ${kind}`);
  }
}

export function insideCategoryHumanDecisionEnvelopePath(
  evidenceRoot: string,
  envelopeId: string,
): string {
  assertSafeEvidencePath(evidenceRoot, "evidenceRoot");
  assertIdentifier(envelopeId, "envelopeId");
  return `${evidenceRoot}/human-decisions/${encodeURIComponent(envelopeId)}.json`;
}

/**
 * Loads and authenticates the fixed checkpoint artifact from exact commit C.
 * C is the external trust root: it must have exactly parent B and add only the
 * one fixed checkpoint file. The sealed file then pins B and evidence E.
 */
export async function loadInsideCategoryGitEvidenceCheckpointFromCommit(input: {
  checkpointCommitSha: string;
  repositoryPath?: string;
}): Promise<LoadedInsideCategoryGitEvidenceCheckpoint> {
  assertGitSha(input.checkpointCommitSha, "checkpointCommitSha");
  const repositoryPath = input.repositoryPath ?? process.cwd();
  const objectType = (
    await runGitBuffer(
      ["cat-file", "-t", input.checkpointCommitSha],
      repositoryPath,
      "inspect checkpoint commit type",
    )
  )
    .toString("utf8")
    .trim();
  if (objectType !== "commit") {
    throw new Error("checkpoint SHA C is not a Git commit");
  }

  const commitPayload = await runGitBuffer(
    ["cat-file", "commit", input.checkpointCommitSha],
    repositoryPath,
    "read checkpoint commit C",
  );
  const parsedCommit = parseCommitPayload(commitPayload);
  if (parsedCommit.parentCommitShas.length !== 1) {
    throw new Error("checkpoint commit C must have exactly one parent baseline B");
  }
  const baselineCommitSha = parsedCommit.parentCommitShas[0];

  const diff = await runGitBuffer(
    [
      "diff-tree",
      "--no-commit-id",
      "--name-status",
      "-r",
      "-z",
      "--no-renames",
      input.checkpointCommitSha,
    ],
    repositoryPath,
    "inspect checkpoint commit C diff",
  );
  const diffFields = diff.toString("utf8").split("\0");
  if (
    diffFields.length !== 3 ||
    diffFields[0] !== "A" ||
    diffFields[2] !== ""
  ) {
    throw new Error(
      "checkpoint commit C must add only one canonical evidence-checkpoint file",
    );
  }
  const checkpointPath = diffFields[1];
  assertCanonicalCheckpointPath(checkpointPath);
  const checkpointTaskId = insideCategoryTaskIdFromCheckpointPath(checkpointPath);

  const checkpointEntry = (
    await runGitBuffer(
      [
        "ls-tree",
        "-z",
        "--full-tree",
        input.checkpointCommitSha,
        "--",
        checkpointPath,
      ],
      repositoryPath,
      "inspect fixed checkpoint file mode",
    )
  ).toString("utf8");
  const checkpointEntryPattern = new RegExp(
    `^100644 blob [0-9a-f]{40}\\t${escapeRegExp(
      checkpointPath,
    )}\\0$`,
    "u",
  );
  if (!checkpointEntryPattern.test(checkpointEntry)) {
    throw new Error("checkpoint path in C must be one non-executable regular file");
  }

  const checkpointBytes = await runGitBuffer(
    [
      "show",
      "--no-ext-diff",
      "--no-textconv",
      `${input.checkpointCommitSha}:${checkpointPath}`,
    ],
    repositoryPath,
    "read fixed checkpoint file from exact commit C",
  );
  let checkpointValue: unknown;
  try {
    checkpointValue = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(checkpointBytes),
    );
  } catch {
    throw new Error("fixed checkpoint file in commit C is not valid UTF-8 JSON");
  }
  assertGitEvidenceCheckpointArtifact(checkpointValue);
  const artifact = checkpointValue;
  if (artifact.checkpointPath !== checkpointPath) {
    throw new Error(
      "checkpoint artifact path does not match the canonical file added by C",
    );
  }
  if (artifact.checkpointId !== `checkpoint:${checkpointTaskId}`) {
    throw new Error("checkpointId does not match the canonical checkpoint task");
  }
  const expectedEvidenceRoot = insideCategoryGitEvidenceRoot(checkpointTaskId);
  const expectedDecisionLedgerPath =
    insideCategoryGitEvidenceDecisionLedgerPath(checkpointTaskId);
  if (artifact.expectation.evidenceRoot !== expectedEvidenceRoot) {
    throw new Error("evidenceRoot does not match the canonical checkpoint task");
  }
  if (
    artifact.expectation.decisionLedgerPath !== expectedDecisionLedgerPath
  ) {
    throw new Error(
      "decisionLedgerPath does not match the canonical checkpoint task",
    );
  }

  if (artifact.baseline.commitSha !== baselineCommitSha) {
    throw new Error("checkpoint commit C parent is not the artifact-pinned baseline B");
  }
  if (artifact.expectation.genesis.parentCommitSha !== baselineCommitSha) {
    throw new Error("evidence genesis parent is not the exact baseline B");
  }

  const baselinePayload = await runGitBuffer(
    ["cat-file", "commit", baselineCommitSha],
    repositoryPath,
    "read baseline commit B",
  );
  const parsedBaseline = parseCommitPayload(baselinePayload);
  const baselineTreePayload = await runGitBuffer(
    ["cat-file", "tree", parsedBaseline.treeSha],
    repositoryPath,
    "read baseline tree B",
  );
  if (
    artifact.baseline.commitPayloadHash !== sha256Bytes(baselinePayload) ||
    artifact.baseline.treeSha !== parsedBaseline.treeSha ||
    artifact.baseline.treePayloadHash !== sha256Bytes(baselineTreePayload)
  ) {
    throw new Error("checkpoint artifact does not match exact baseline B objects");
  }

  const checkpointTreePayload = await runGitBuffer(
    ["cat-file", "tree", parsedCommit.treeSha],
    repositoryPath,
    "read checkpoint tree C",
  );
  return {
    checkpointCommitSha: input.checkpointCommitSha,
    checkpointTaskId,
    checkpointPath,
    checkpointCommitPayloadHash: sha256Bytes(commitPayload),
    checkpointTreeSha: parsedCommit.treeSha,
    checkpointTreePayloadHash: sha256Bytes(checkpointTreePayload),
    artifact,
  };
}

/** Fetches one exact remote ref into an isolated temporary bare repository. */
export async function fetchInsideCategoryGitEvidenceRef(
  remote: string,
  reference: string,
  sourceRepositoryPath = process.cwd(),
): Promise<FetchedGitEvidenceRef> {
  assertSafeGitRemote(remote);
  assertSafeGitReference(reference);
  const resolvedRemote = await resolveGitRemote(remote, sourceRepositoryPath);
  const directory = await mkdtemp(join(tmpdir(), "inside-category-git-evidence-"));
  const repositoryPath = join(directory, "verification.git");
  try {
    await runGitBuffer(["init", "--bare", repositoryPath], undefined, "initialize evidence verifier");
    await runGitBuffer(
      [
        "fetch",
        "--no-tags",
        "--force",
        "--no-recurse-submodules",
        resolvedRemote,
        `${reference}:${TEMPORARY_FETCH_REF}`,
      ],
      repositoryPath,
      "fetch remote evidence ref",
    );
    const remoteTipCommitSha = (
      await runGitBuffer(
        ["rev-parse", "--verify", `${TEMPORARY_FETCH_REF}^{commit}`],
        repositoryPath,
        "resolve fetched evidence tip",
      )
    )
      .toString("utf8")
      .trim();
    assertGitSha(remoteTipCommitSha, "remoteTipCommitSha");

    let disposed = false;
    return {
      remoteTipCommitSha,
      async readCommit(commitSha) {
        assertGitSha(commitSha, "commitSha");
        const objectType = (
          await runGitBuffer(
            ["cat-file", "-t", commitSha],
            repositoryPath,
            "inspect evidence commit type",
          )
        )
          .toString("utf8")
          .trim();
        if (objectType !== "commit") {
          throw new Error(`evidence object ${commitSha} is not a commit`);
        }
        const commitPayload = await runGitBuffer(
          ["cat-file", "commit", commitSha],
          repositoryPath,
          "read evidence commit object",
        );
        const parsed = parseCommitPayload(commitPayload);
        const treeType = (
          await runGitBuffer(
            ["cat-file", "-t", parsed.treeSha],
            repositoryPath,
            "inspect evidence tree type",
          )
        )
          .toString("utf8")
          .trim();
        if (treeType !== "tree") {
          throw new Error(`evidence object ${parsed.treeSha} is not a tree`);
        }
        const treePayload = await runGitBuffer(
          ["cat-file", "tree", parsed.treeSha],
          repositoryPath,
          "read evidence tree object",
        );
        return {
          commitSha,
          commitPayloadHash: sha256Bytes(commitPayload),
          treeSha: parsed.treeSha,
          treePayloadHash: sha256Bytes(treePayload),
          parentCommitShas: parsed.parentCommitShas,
        };
      },
      async readBlob(commitSha, path) {
        assertGitSha(commitSha, "commitSha");
        assertSafeEvidencePath(path, "blob path");
        const listing = await listGitBlobs(repositoryPath, commitSha, path);
        const exact = listing[path];
        if (!exact || Object.keys(listing).length !== 1) {
          throw new Error(`evidence blob is unavailable: ${path}`);
        }
        const content = await runGitBuffer(
          ["cat-file", "blob", exact],
          repositoryPath,
          "read evidence blob object",
        );
        return {
          path,
          blobSha: exact,
          content,
          contentHash: sha256Bytes(content),
        };
      },
      async listBlobs(commitSha, root) {
        assertGitSha(commitSha, "commitSha");
        assertSafeEvidencePath(root, "evidence root");
        return await listGitBlobs(repositoryPath, commitSha, root);
      },
      async dispose() {
        if (!disposed) {
          disposed = true;
          await rm(directory, { recursive: true, force: true });
        }
      },
    };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

async function readAndHashEvidenceTree(
  fetched: FetchedGitEvidenceRef,
  commitSha: string,
  evidenceRoot: string,
): Promise<Record<string, GitEvidenceBlobObject>> {
  const listed = await fetched.listBlobs(commitSha, evidenceRoot);
  if (Object.keys(listed).length === 0) {
    throw new Error("evidence root is unavailable or empty");
  }
  const result: Record<string, GitEvidenceBlobObject> = {};
  for (const [path, expectedBlobSha] of Object.entries(listed)) {
    assertSafeEvidencePath(path, "evidence blob path");
    const blob = await fetched.readBlob(commitSha, path);
    assertGitSha(blob.blobSha, `blobSha for ${path}`);
    assertSha256Hash(blob.contentHash, `contentHash for ${path}`);
    if (blob.path !== path || blob.blobSha !== expectedBlobSha) {
      throw new Error(`evidence blob listing changed while reading: ${path}`);
    }
    if (sha256Bytes(blob.content) !== blob.contentHash) {
      throw new Error(`evidence blob content hash is invalid: ${path}`);
    }
    result[path] = blob;
  }
  return result;
}

function readHumanDecisionEnvelopeInventory(
  blobs: Readonly<Record<string, GitEvidenceBlobObject>>,
  evidenceRoot: string,
): VerifiedGitHumanDecisionEnvelope[] {
  const humanDecisionRoot = `${evidenceRoot}/human-decisions`;
  const inventory: VerifiedGitHumanDecisionEnvelope[] = [];
  const seenEnvelopeIds = new Set<string>();

  for (const path of Object.keys(blobs).sort(compareCodePoints)) {
    const blob = blobs[path];
    const insideCanonicalRoot = path.startsWith(`${humanDecisionRoot}/`);
    if (!insideCanonicalRoot) {
      if (path === humanDecisionRoot) {
        throw new Error("human-decision evidence root must be a directory");
      }
      const misplaced = tryParseJson(blob.content);
      if (
        misplaced !== null &&
        typeof misplaced === "object" &&
        !Array.isArray(misplaced) &&
        (misplaced as Record<string, unknown>).artifactKind ===
          "inside_category_human_decision_envelope"
      ) {
        throw new Error(
          `human decision envelope is outside the canonical subtree: ${path}`,
        );
      }
      continue;
    }

    const relativePath = path.slice(`${humanDecisionRoot}/`.length);
    if (
      relativePath.length === 0 ||
      relativePath.includes("/") ||
      !relativePath.endsWith(".json")
    ) {
      throw new Error(
        `human-decision subtree contains an unexpected or nested file: ${path}`,
      );
    }
    const value = parseJsonEvidenceBlob(blob.content, path);
    assertHumanDecisionEnvelope(value);
    const expectedPath = insideCategoryHumanDecisionEnvelopePath(
      evidenceRoot,
      value.envelopeId,
    );
    if (path !== expectedPath) {
      throw new Error(
        `human decision path does not match its embedded envelopeId: ${path}`,
      );
    }
    if (seenEnvelopeIds.has(value.envelopeId)) {
      throw new Error(`duplicate human decision envelopeId: ${value.envelopeId}`);
    }
    seenEnvelopeIds.add(value.envelopeId);
    inventory.push({ path, contentHash: blob.contentHash, envelope: value });
  }

  return inventory;
}

function parseJsonEvidenceBlob(content: Uint8Array, path: string): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(content));
  } catch {
    throw new Error(`human-decision evidence blob is not valid UTF-8 JSON: ${path}`);
  }
}

function tryParseJson(content: Uint8Array): unknown | null {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(content));
  } catch {
    return null;
  }
}

function parseDecisionLedger(content: Uint8Array): DecisionLedgerEntry[] {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(content);
  if (text.length === 0 || !text.endsWith("\n") || text.includes("\r")) {
    throw new Error("decision ledger must be non-empty LF-terminated UTF-8 JSONL");
  }
  const lines = text.slice(0, -1).split("\n");
  if (lines.some((line) => line.length === 0)) {
    throw new Error("decision ledger must not contain blank lines");
  }
  return lines.map((line, index) => {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`decision ledger line ${index + 1} is not valid JSON`);
    }
    assertDecisionLedgerEntry(value);
    return value;
  });
}

function parseCommitPayload(payload: Uint8Array): {
  treeSha: string;
  parentCommitShas: string[];
} {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(payload);
  const header = text.split("\n\n", 1)[0];
  const lines = header.split("\n");
  const treeLines = lines.filter((line) => line.startsWith("tree "));
  if (treeLines.length !== 1) {
    throw new Error("Git commit object must contain exactly one tree header");
  }
  const treeSha = treeLines[0].slice("tree ".length);
  assertGitSha(treeSha, "commit treeSha");
  const parentCommitShas = lines
    .filter((line) => line.startsWith("parent "))
    .map((line) => line.slice("parent ".length));
  parentCommitShas.forEach((sha, index) =>
    assertGitSha(sha, `commit parentCommitShas[${index}]`),
  );
  return { treeSha, parentCommitShas };
}

function assertPinnedEvidenceState(
  label: string,
  pinned: GitEvidencePinnedCommit,
  contentHashes: Record<string, Sha256Hash>,
  decision: DecisionLedgerEntry,
): void {
  assertPinnedContentHashes(pinned.contentHashes, contentHashes, label);
  if (decision.decisionId !== pinned.decisionId) {
    throw new Error(`${label} evidence decisionId does not match its checkpoint pin`);
  }
  if (decision.parentDecisionId !== pinned.parentDecisionId) {
    throw new Error(
      `${label} evidence parentDecisionId does not match its checkpoint pin`,
    );
  }
}

async function listGitBlobs(
  repositoryPath: string,
  commitSha: string,
  path: string,
): Promise<Record<string, string>> {
  const output = await runGitBuffer(
    ["ls-tree", "-r", "-z", "--full-tree", commitSha, "--", path],
    repositoryPath,
    "list evidence blobs",
  );
  const result: Record<string, string> = {};
  for (const record of output.toString("utf8").split("\0")) {
    if (record.length === 0) {
      continue;
    }
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/u.exec(record);
    if (!match) {
      throw new Error("evidence tree contains a non-regular-file entry");
    }
    const [, , blobSha, blobPath] = match;
    assertSafeEvidencePath(blobPath, "evidence tree path");
    if (result[blobPath]) {
      throw new Error(`duplicate evidence tree path: ${blobPath}`);
    }
    result[blobPath] = blobSha;
  }
  return result;
}

function assertGitEvidenceExpectation(
  expectation: InsideCategoryGitEvidenceExpectation,
): void {
  if (expectation === null || typeof expectation !== "object") {
    throw new Error("Git evidence expectation must be an object");
  }
  assertExactKeys(
    expectation as unknown as Record<string, unknown>,
    [
      "reference",
      "evidenceRoot",
      "decisionLedgerPath",
      "ledgerContract",
      "genesis",
      "tip",
    ],
    ["maxCommits"],
    "Git evidence expectation",
  );
  assertSafeGitReference(expectation.reference);
  assertSafeEvidencePath(expectation.evidenceRoot, "evidenceRoot");
  assertSafeEvidencePath(expectation.decisionLedgerPath, "decisionLedgerPath");
  if (expectation.ledgerContract !== "t0_bootstrap_no_referenced_artifacts_v1") {
    throw new Error("unsupported Git evidence ledger contract");
  }
  if (
    expectation.decisionLedgerPath !== expectation.evidenceRoot &&
    !expectation.decisionLedgerPath.startsWith(`${expectation.evidenceRoot}/`)
  ) {
    throw new Error("decisionLedgerPath must be inside evidenceRoot");
  }
  if (
    expectation.genesis === null ||
    typeof expectation.genesis !== "object" ||
    Array.isArray(expectation.genesis)
  ) {
    throw new Error("genesis must be an object");
  }
  if (
    expectation.tip === null ||
    typeof expectation.tip !== "object" ||
    Array.isArray(expectation.tip)
  ) {
    throw new Error("tip must be an object");
  }
  assertExactKeys(
    expectation.genesis as unknown as Record<string, unknown>,
    [
      "commitSha",
      "commitPayloadHash",
      "treeSha",
      "treePayloadHash",
      "decisionId",
      "parentDecisionId",
      "contentHashes",
      "parentCommitSha",
    ],
    [],
    "genesis",
  );
  assertExactKeys(
    expectation.tip as unknown as Record<string, unknown>,
    [
      "commitSha",
      "commitPayloadHash",
      "treeSha",
      "treePayloadHash",
      "decisionId",
      "parentDecisionId",
      "contentHashes",
    ],
    [],
    "tip",
  );
  assertPinnedCommit("genesis", expectation.genesis);
  assertPinnedCommit("tip", expectation.tip);
  if (expectation.genesis.parentCommitSha !== null) {
    assertGitSha(expectation.genesis.parentCommitSha, "genesis.parentCommitSha");
  }
  if (!expectation.genesis.contentHashes[expectation.decisionLedgerPath]) {
    throw new Error("genesis content hashes must pin the decision ledger");
  }
  if (!expectation.tip.contentHashes[expectation.decisionLedgerPath]) {
    throw new Error("tip content hashes must pin the decision ledger");
  }
  if (
    expectation.maxCommits !== undefined &&
    (!Number.isSafeInteger(expectation.maxCommits) || expectation.maxCommits <= 0)
  ) {
    throw new Error("maxCommits must be a positive safe integer");
  }
}

function assertGitEvidenceCheckpointArtifact(
  value: unknown,
): asserts value is InsideCategoryGitEvidenceCheckpointArtifact {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Git evidence checkpoint artifact must be an object");
  }
  const record = value as Record<string, unknown>;
  assertExactKeys(
    record,
    [
      "artifactKind",
      "artifactVersion",
      "artifactHash",
      "createdAt",
      "supersedes",
      "checkpointId",
      "checkpointPath",
      "baseline",
      "expectationHash",
      "expectation",
    ],
    [],
    "Git evidence checkpoint artifact",
  );
  if (record.artifactKind !== "inside_category_git_evidence_checkpoint") {
    throw new Error("unsupported Git evidence checkpoint artifact kind");
  }
  if (record.artifactVersion !== INSIDE_CATEGORY_EVIDENCE_VERSION) {
    throw new Error("unsupported Git evidence checkpoint artifact version");
  }
  assertSha256Hash(record.artifactHash, "checkpoint.artifactHash");
  assertIsoDate(record.createdAt, "checkpoint.createdAt");
  if (record.supersedes !== null) {
    throw new Error("checkpoint artifact supersedes must be null");
  }
  assertIdentifier(record.checkpointId, "checkpoint.checkpointId");
  assertCanonicalCheckpointPath(record.checkpointPath);
  if (
    record.baseline === null ||
    typeof record.baseline !== "object" ||
    Array.isArray(record.baseline)
  ) {
    throw new Error("checkpoint.baseline must be an object");
  }
  const baseline = record.baseline as Record<string, unknown>;
  assertExactKeys(
    baseline,
    ["commitSha", "commitPayloadHash", "treeSha", "treePayloadHash"],
    [],
    "checkpoint.baseline",
  );
  assertGitSha(baseline.commitSha, "checkpoint.baseline.commitSha");
  assertSha256Hash(
    baseline.commitPayloadHash,
    "checkpoint.baseline.commitPayloadHash",
  );
  assertGitSha(baseline.treeSha, "checkpoint.baseline.treeSha");
  assertSha256Hash(
    baseline.treePayloadHash,
    "checkpoint.baseline.treePayloadHash",
  );
  assertSha256Hash(record.expectationHash, "checkpoint.expectationHash");
  assertGitEvidenceExpectation(
    record.expectation as InsideCategoryGitEvidenceExpectation,
  );
  const expectationHash = hashInsideCategoryEvidenceValue(
    "inside-category-git-evidence-expectation-v1",
    record.expectation,
  );
  if (record.expectationHash !== expectationHash) {
    throw new Error("checkpoint expectationHash does not match expectation content");
  }
  if (record.artifactHash !== computeInsideCategoryArtifactHash(record)) {
    throw new Error("checkpoint artifactHash does not match checkpoint content");
  }
}

function assertExactKeys(
  record: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  path: string,
): void {
  const keys = Object.keys(record).sort(compareCodePoints);
  const allowed = [...required, ...optional].sort(compareCodePoints);
  if (keys.some((key) => !allowed.includes(key))) {
    throw new Error(`${path} contains unexpected fields`);
  }
  if (required.some((key) => !Object.prototype.hasOwnProperty.call(record, key))) {
    throw new Error(`${path} is missing required fields`);
  }
}

function assertIsoDate(value: unknown, path: string): asserts value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new Error(`${path} must be an ISO-8601 UTC timestamp`);
  }
}

function assertPinnedCommit(path: string, commit: GitEvidencePinnedCommit): void {
  assertGitSha(commit.commitSha, `${path}.commitSha`);
  assertSha256Hash(commit.commitPayloadHash, `${path}.commitPayloadHash`);
  assertGitSha(commit.treeSha, `${path}.treeSha`);
  assertSha256Hash(commit.treePayloadHash, `${path}.treePayloadHash`);
  assertIdentifier(commit.decisionId, `${path}.decisionId`);
  if (commit.parentDecisionId !== null) {
    assertIdentifier(commit.parentDecisionId, `${path}.parentDecisionId`);
  }
  if (
    commit.contentHashes === null ||
    typeof commit.contentHashes !== "object" ||
    Array.isArray(commit.contentHashes) ||
    Object.keys(commit.contentHashes).length === 0
  ) {
    throw new Error(`${path}.contentHashes must be a non-empty object`);
  }
  for (const [contentPath, hash] of Object.entries(commit.contentHashes)) {
    assertSafeEvidencePath(contentPath, `${path}.contentHashes path`);
    assertSha256Hash(hash, `${path}.contentHashes.${contentPath}`);
  }
}

function assertPinnedCommitObject(
  label: string,
  actual: GitEvidenceCommitObject,
  expected: GitEvidencePinnedCommit,
): void {
  if (
    actual.commitSha !== expected.commitSha ||
    actual.commitPayloadHash !== expected.commitPayloadHash ||
    actual.treeSha !== expected.treeSha ||
    actual.treePayloadHash !== expected.treePayloadHash
  ) {
    throw new Error(`${label} commit/tree object hashes do not match external pins`);
  }
}

function assertPinnedContentHashes(
  expected: Record<string, Sha256Hash>,
  actual: Record<string, Sha256Hash>,
  label: string,
): void {
  const expectedPaths = Object.keys(expected).sort(compareCodePoints);
  const actualPaths = Object.keys(actual).sort(compareCodePoints);
  if (!sameStrings(expectedPaths, actualPaths)) {
    throw new Error(
      `${label} content hash set has missing or unexpected evidence paths`,
    );
  }
  for (const [path, hash] of Object.entries(expected)) {
    if (actual[path] !== hash) {
      throw new Error(`${label} content hash does not match external pin: ${path}`);
    }
  }
}

function assertGitEvidenceCommitObject(
  commit: GitEvidenceCommitObject,
  expectedCommitSha: string,
): void {
  assertGitSha(commit.commitSha, "commit.commitSha");
  if (commit.commitSha !== expectedCommitSha) {
    throw new Error("Git evidence provider returned the wrong commit object");
  }
  assertSha256Hash(commit.commitPayloadHash, "commit.commitPayloadHash");
  assertGitSha(commit.treeSha, "commit.treeSha");
  assertSha256Hash(commit.treePayloadHash, "commit.treePayloadHash");
  if (!Array.isArray(commit.parentCommitShas)) {
    throw new Error("commit.parentCommitShas must be an array");
  }
  commit.parentCommitShas.forEach((sha, index) =>
    assertGitSha(sha, `commit.parentCommitShas[${index}]`),
  );
}

function startsWithBytes(value: Uint8Array, prefix: Uint8Array): boolean {
  if (value.byteLength <= prefix.byteLength) {
    return false;
  }
  for (let index = 0; index < prefix.byteLength; index += 1) {
    if (value[index] !== prefix[index]) {
      return false;
    }
  }
  return true;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function assertSafeGitRemote(value: string): void {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 4_096 ||
    value.startsWith("-") ||
    /[\0\r\n]/u.test(value)
  ) {
    throw new Error("Git evidence remote is unsafe");
  }
}

async function resolveGitRemote(
  remote: string,
  sourceRepositoryPath: string,
): Promise<string> {
  let resolvedRemote = remote;
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(remote)) {
    try {
      resolvedRemote = (
        await runGitBuffer(
          ["remote", "get-url", remote],
          sourceRepositoryPath,
          "resolve configured Git evidence remote",
        )
      )
        .toString("utf8")
        .trim();
    } catch {
      resolvedRemote = resolve(sourceRepositoryPath, remote);
    }
  } else if (
    !isAbsolute(remote) &&
    !/^(?:https?|ssh|git|file):\/\//u.test(remote) &&
    !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+$/u.test(remote)
  ) {
    resolvedRemote = resolve(sourceRepositoryPath, remote);
  }
  assertSafeResolvedGitRemote(resolvedRemote);
  return resolvedRemote;
}

function assertSafeResolvedGitRemote(value: string): void {
  assertSafeGitRemote(value);
  if (value.includes("::")) {
    throw new Error("Git remote-helper transports are not allowed for evidence");
  }
  if (isAbsolute(value)) {
    return;
  }
  if (/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+$/u.test(value)) {
    return;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Git evidence remote must resolve to a path or supported URL");
  }
  if (!["https:", "http:", "ssh:", "git:", "file:"].includes(url.protocol)) {
    throw new Error(`unsupported Git evidence remote protocol: ${url.protocol}`);
  }
}

function assertSafeGitReference(value: string): void {
  if (
    typeof value !== "string" ||
    !/^refs\/[A-Za-z0-9][A-Za-z0-9._/-]{0,512}$/u.test(value) ||
    value.includes("..") ||
    value.includes("//") ||
    value.includes("@{") ||
    value.endsWith("/") ||
    value.endsWith(".") ||
    value.endsWith(".lock")
  ) {
    throw new Error("Git evidence reference is unsafe");
  }
}

function assertSafeEvidencePath(value: string, path: string): void {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 1_024 ||
    value.startsWith("/") ||
    value.startsWith("-") ||
    value.endsWith("/") ||
    value.includes("\\") ||
    /[\0\r\n]/u.test(value) ||
    value.split("/").some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`${path} is unsafe`);
  }
}

function assertCanonicalCheckpointPath(
  value: unknown,
): asserts value is string {
  if (typeof value !== "string") {
    throw new Error("checkpoint path is not canonical");
  }
  const match = new RegExp(
    `^${escapeRegExp(
      INSIDE_CATEGORY_GIT_EVIDENCE_ROOT,
    )}/(task-[0-9]{2}[A-Za-z0-9-]*)/evidence-checkpoint\\.json$`,
    "u",
  ).exec(value);
  if (!match || value !== insideCategoryGitEvidenceCheckpointPath(match[1])) {
    throw new Error("checkpoint path is not canonical");
  }
}

function insideCategoryTaskIdFromCheckpointPath(checkpointPath: string): string {
  assertCanonicalCheckpointPath(checkpointPath);
  const segments = checkpointPath.split("/");
  const taskId = segments.at(-2);
  if (!taskId) {
    throw new Error("checkpoint path is not canonical");
  }
  assertCanonicalInsideCategoryTaskId(taskId);
  return taskId;
}

function assertGitSha(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || !/^[0-9a-f]{40}$/u.test(value)) {
    throw new Error(`${path} must be a full 40-character lowercase Git SHA`);
  }
}

function assertSha256Hash(value: unknown, path: string): asserts value is Sha256Hash {
  if (typeof value !== "string" || !/^sha256:[0-9a-f]{64}$/u.test(value)) {
    throw new Error(`${path} must be a lowercase sha256 hash`);
  }
}

function assertIdentifier(value: unknown, path: string): asserts value is string {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,255}$/u.test(value)
  ) {
    throw new Error(`${path} is not a valid stable identifier`);
  }
}

function sha256Bytes(value: Uint8Array): Sha256Hash {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function compareCodePoints(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function runGitBuffer(
  args: string[],
  cwd: string | undefined,
  operation: string,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let timedOut = false;
    const child = spawn("git", args, {
      cwd,
      env: {
        ...process.env,
        GCM_INTERACTIVE: "Never",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_TERMINAL_PROMPT: "0",
        LC_ALL: "C",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, MAX_GIT_OPERATION_MS);
    const stdout: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes <= MAX_GIT_OUTPUT_BYTES) {
        stdout.push(chunk);
      } else {
        child.kill("SIGKILL");
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderrBytes += chunk.length;
      if (stderrBytes > MAX_GIT_OUTPUT_BYTES) {
        child.kill("SIGKILL");
      }
    });
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timeout);
      if (error.code === "ENOENT") {
        reject(new Error("git is required to verify the evidence ref but was not found"));
        return;
      }
      reject(new Error(`failed to ${operation}`));
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (
        timedOut ||
        code !== 0 ||
        stdoutBytes > MAX_GIT_OUTPUT_BYTES ||
        stderrBytes > MAX_GIT_OUTPUT_BYTES
      ) {
        reject(new Error(`failed to ${operation}`));
        return;
      }
      resolve(Buffer.concat(stdout));
    });
  });
}
