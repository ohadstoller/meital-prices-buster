import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const INSIDE_CATEGORY_EVIDENCE_VERSION = "1.0" as const;
export const HUMAN_DECISION_SIGNATURE_ADAPTER =
  "openssh_detached_signature_v1" as const;
export const HUMAN_DECISION_SIGNING_PREFIX =
  "meital-inside-category-human-decision-envelope-v1" as const;
export const PINNED_TRUSTED_APPROVER_REGISTRY_HASH =
  "sha256:3a76eb067c293e460896d097e8d17378f02aec94af6d12c06b9b0bec6337846d" as const;

export type Sha256Hash = `sha256:${string}`;

export interface EvidenceArtifactBase {
  artifactKind: string;
  artifactVersion: typeof INSIDE_CATEGORY_EVIDENCE_VERSION;
  artifactHash: Sha256Hash;
  createdAt: string;
  supersedes: string | null;
}

export interface DecisionLedgerEntry extends EvidenceArtifactBase {
  artifactKind: "inside_category_decision_ledger_entry";
  decisionId: string;
  batchId: string;
  pointerId: string | null;
  parentDecisionId: string | null;
  baseCommitSha: string;
  worktree: string;
  branch: string;
  dispatcher: {
    surface: string;
    runtime: string;
  };
  planner: {
    modelId: string;
    reasoning: string;
  };
  inputHashes: Record<string, Sha256Hash>;
  semanticDecision: {
    status: "approved" | "rejected" | "escalated" | "not_applicable";
    reference: string | null;
    referenceHash: Sha256Hash | null;
  };
  rationale: string;
  packetId: string | null;
  reviewIds: string[];
  status:
    | "planned"
    | "dispatched"
    | "returned"
    | "reviewed"
    | "blocked"
    | "complete"
    | "superseded";
  plannerVerdict: "approved" | "rejected" | "escalated" | "pending";
}

export interface ExecutionPacket extends EvidenceArtifactBase {
  artifactKind: "inside_category_execution_packet";
  packetId: string;
  parentDecisionId: string;
  batchId: string;
  pointerId: string | null;
  baseCommitSha: string;
  worktree: string;
  branch: string;
  dispatcher: {
    surface: string;
    runtime: string;
  };
  requiredExecutioner: {
    modelId: string;
    reasoning: string;
  };
  objective: string;
  nonGoals: string[];
  allowedPaths: string[];
  forbiddenSurfaces: string[];
  semanticClause: {
    reference: string;
    hash: Sha256Hash;
  } | null;
  inputHashes: Record<string, Sha256Hash>;
  commands: Array<{
    command: string;
    expectedExitCode: number;
  }>;
  passCriteria: string[];
  requiredReturnFields: string[];
  stopConditions: string[];
  status: "ready" | "dispatched" | "cancelled" | "superseded";
}

export interface ExecutionReturn extends EvidenceArtifactBase {
  artifactKind: "inside_category_execution_return";
  returnId: string;
  packetId: string;
  packetHashObserved: Sha256Hash;
  actualExecutioner: {
    runtime: string;
    modelId: string;
    reasoning: string;
  };
  baseCommitShaObserved: string;
  changedPaths: string[];
  diffHash: Sha256Hash;
  artifactHashes: Record<string, Sha256Hash>;
  commandResults: Array<{
    command: string;
    exitCode: number;
    resultHash: Sha256Hash;
    ignoredLogReference: string | null;
  }>;
  scopeViolation: boolean;
  escalationType: "ambiguous" | "scope_blocked" | "blocked" | null;
  uncertainty: string[];
  executionResultHash: Sha256Hash;
  completionStatus: "completed" | "failed" | "escalated" | "scope_blocked";
}

export interface ReviewVerdict extends EvidenceArtifactBase {
  artifactKind: "inside_category_review_verdict";
  reviewId: string;
  batchId: string;
  reviewedCommitSha: string;
  reviewedArtifactHashes: Record<string, Sha256Hash>;
  reviewer: {
    modelId: string;
    reasoning: string;
    runtime: string;
  };
  readOnly: true;
  findings: Array<{
    id: string;
    severity: "critical" | "high" | "medium" | "low";
    path: string;
    line: number | null;
    message: string;
  }>;
  verdict: "approved" | "changes_required" | "blocked";
  reviewResultHash: Sha256Hash;
}

export interface LocalAcceptanceRequest extends EvidenceArtifactBase {
  artifactKind: "inside_category_local_acceptance_request";
  requestId: string;
  batchId: string;
  candidate: {
    commitSha: string;
    treeSha: string;
    branch: string;
  };
  evidenceChannel: {
    kind: "git_ref" | "object_store";
    reference: string;
    hash: Sha256Hash;
  };
  localDatabase: {
    identityHash: Sha256Hash;
    schemaVersion: string;
    migrationVersion: string;
    baselineReferenceHash: Sha256Hash;
  };
  counts: {
    before: EvidenceInventoryCounts;
    after: EvidenceInventoryCounts;
    beforeHash: Sha256Hash;
    afterHash: Sha256Hash;
  };
  corpusHashes: {
    corpus: Sha256Hash;
    attestation: Sha256Hash;
    evaluation: Sha256Hash;
  };
  migration: {
    packetHash: Sha256Hash;
    readbackHash: Sha256Hash;
  };
  verification: {
    testResultHashes: Record<string, Sha256Hash>;
    buildResultHash: Sha256Hash;
  };
  proofManifestHash: Sha256Hash;
  reviewPackHash: Sha256Hash;
  reviewedCaseIds: string[];
  localSurface: {
    baseUrl: string;
    environment: string;
  };
  deferrals: string[];
  validatorVersion: string;
  status: "pending_human" | "approved" | "rejected" | "superseded";
}

export interface EvidenceInventoryCounts {
  v1: number;
  v2: number;
  quarantined: number;
  unrelated: number;
}

export interface LocalAcceptanceDecision extends EvidenceArtifactBase {
  artifactKind: "inside_category_local_acceptance_decision";
  decisionId: string;
  request: {
    id: string;
    hash: Sha256Hash;
  };
  humanDecision: "approved" | "rejected";
  actor: {
    actorType: "human";
    actorId: string;
  };
  normalizedSourceResponse: string;
  source: {
    system: "openssh_detached_signature";
    reference: string;
    hash: Sha256Hash;
  };
  provenance: {
    adapterVersion: typeof HUMAN_DECISION_SIGNATURE_ADAPTER;
    envelopeId: string;
    envelopeHash: Sha256Hash;
  };
  findingReferences: string[];
  validatorResult: "human_local_approved" | "human_local_rejected";
}

export interface LocalAcceptanceProofManifest extends EvidenceArtifactBase {
  artifactKind: "inside_category_local_acceptance_proof_manifest";
  proofId: string;
  batchId: string;
  candidate: {
    commitSha: string;
    treeSha: string;
  };
  reviewedRuntime: {
    commitSha: string;
    environment: string;
  };
  localDatabase: {
    identityHash: Sha256Hash;
    schemaVersion: string;
    baselineHash: Sha256Hash;
  };
  pointerCoverage: Array<{
    pointerId: string;
    positiveCaseIds: string[];
    hostileNegativeCaseIds: string[];
    unrelatedCaseIds: string[];
    parentChildCaseIds: string[];
  }>;
  assertions: {
    uniqueInsightDisplay: boolean;
    productIdentityUnchanged: boolean;
    pricesUnchanged: boolean;
    totalsUnchanged: boolean;
    receiptOrderingUnchanged: boolean;
  };
  reviewPackHash: Sha256Hash;
  artifactReferences: Array<{
    kind: string;
    reference: string;
    hash: Sha256Hash;
    redacted: true;
  }>;
  coverageResult: "complete" | "incomplete";
  validatorVersion: string;
}

export type HumanDecisionKind =
  | "corpus_attestation"
  | "local_acceptance"
  | "promotion_payload";

export interface HumanDecisionSubject {
  kind: string;
  id: string;
  hash: Sha256Hash;
}

export interface UnsignedHumanDecisionEnvelope {
  artifactKind: "inside_category_human_decision_envelope";
  artifactVersion: typeof INSIDE_CATEGORY_EVIDENCE_VERSION;
  envelopeId: string;
  decisionKind: HumanDecisionKind;
  decision: "approved" | "rejected";
  subject: HumanDecisionSubject;
  actor: {
    actorType: "human";
    actorId: string;
  };
  rationale: string;
  createdAt: string;
  supersedes: string | null;
  supersedesArtifactHash: Sha256Hash | null;
  source: {
    adapter: typeof HUMAN_DECISION_SIGNATURE_ADAPTER;
    githubKeyId: number;
    keyFingerprint: string;
    namespace: string;
    principal: string;
  };
}

export interface HumanDecisionEnvelope extends EvidenceArtifactBase {
  artifactKind: "inside_category_human_decision_envelope";
  envelopeId: string;
  decisionKind: HumanDecisionKind;
  decision: "approved" | "rejected";
  subject: HumanDecisionSubject;
  actor: {
    actorType: "human";
    actorId: string;
  };
  rationale: string;
  supersedesArtifactHash: Sha256Hash | null;
  source: UnsignedHumanDecisionEnvelope["source"] & {
    signedContentHash: Sha256Hash;
    signature: string;
  };
}

export interface TrustedApprover {
  actorType: "human";
  actorId: string;
  principal: string;
  githubKeyId: number;
  fingerprint: string;
  namespace: string;
  publicKey: string;
}

export interface TrustedApproverRegistry {
  artifactKind: "inside_category_trusted_approvers";
  artifactVersion: typeof INSIDE_CATEGORY_EVIDENCE_VERSION;
  createdAt: string;
  registryHash: Sha256Hash;
  approvers: TrustedApprover[];
}

export interface SupersessionDescriptor<T extends EvidenceArtifactBase> {
  id(artifact: T): string;
  scope(artifact: T): string;
  predecessorHash?(artifact: T): Sha256Hash | null;
}

export interface OpenSshSignatureVerificationInput {
  message: string;
  signature: string;
  approver: TrustedApprover;
}

export type HumanDecisionSignatureVerifier = (
  input: OpenSshSignatureVerificationInput,
) => Promise<boolean>;

/**
 * Verifies one caller-supplied, complete supersession chain.
 *
 * This is deliberately a chain/signature primitive only. It does not prove
 * that the caller supplied every envelope stored in the durable evidence
 * channel. Promotion gates must use the exact-C Git-evidence wrapper, which
 * derives the complete subject-scoped chain from the pinned evidence tip.
 */
export interface VerifyHumanDecisionChainInput {
  envelope: HumanDecisionEnvelope;
  expectedActorId: string;
  expectedDecision?: "approved" | "rejected";
  expectedDecisionKind: HumanDecisionKind;
  expectedSubject: HumanDecisionSubject;
  /** Exact hash-bound subject bytes; the verifier derives the subject timestamp. */
  subjectArtifactContent: Uint8Array;
  registry: TrustedApproverRegistry;
  /** Test-only clock override. Production always uses the process clock. */
  now?: string;
  maxAgeMs: number;
  futureToleranceMs?: number;
  completeSupersessionChain: HumanDecisionEnvelope[];
  signatureVerifier?: HumanDecisionSignatureVerifier;
}

export interface VerifiedHumanDecisionChain {
  envelopeId: string;
  envelopeHash: Sha256Hash;
  decision: "approved" | "rejected";
  actorId: string;
  subjectHash: Sha256Hash;
  keyFingerprint: string;
  signedContentHash: Sha256Hash;
}

export function canonicalizeInsideCategoryEvidence(value: unknown): string {
  return canonicalJson(value, "$", new Set<object>());
}

export function hashInsideCategoryEvidenceValue(
  scope: string,
  value: unknown,
): Sha256Hash {
  assertNonEmptyString(scope, "scope");
  return sha256(`${scope}\0${canonicalizeInsideCategoryEvidence(value)}`);
}

export function computeInsideCategoryArtifactHash(
  artifact: Record<string, unknown>,
): Sha256Hash {
  assertNonEmptyString(artifact.artifactKind, "artifact.artifactKind");
  assertLiteral(
    artifact.artifactVersion,
    INSIDE_CATEGORY_EVIDENCE_VERSION,
    "artifact.artifactVersion",
  );
  const payload = { ...artifact };
  delete payload.artifactHash;
  return hashInsideCategoryEvidenceValue(
    `inside-category-evidence:${artifact.artifactKind}:${artifact.artifactVersion}`,
    payload,
  );
}

export function sealInsideCategoryEvidenceArtifact<
  T extends Record<string, unknown>,
>(artifact: T): T & { artifactHash: Sha256Hash } {
  const payload = { ...artifact };
  delete payload.artifactHash;
  return {
    ...payload,
    artifactHash: computeInsideCategoryArtifactHash(payload),
  } as T & { artifactHash: Sha256Hash };
}

export function assertDecisionLedgerEntry(
  value: unknown,
): asserts value is DecisionLedgerEntry {
  const record = assertArtifactBase(
    value,
    "inside_category_decision_ledger_entry",
    [
      "decisionId",
      "batchId",
      "pointerId",
      "parentDecisionId",
      "baseCommitSha",
      "worktree",
      "branch",
      "dispatcher",
      "planner",
      "inputHashes",
      "semanticDecision",
      "rationale",
      "packetId",
      "reviewIds",
      "status",
      "plannerVerdict",
    ],
  );
  assertIdentifier(record.decisionId, "decisionId");
  assertIdentifier(record.batchId, "batchId");
  assertNullableIdentifier(record.pointerId, "pointerId");
  assertNullableIdentifier(record.parentDecisionId, "parentDecisionId");
  assertGitSha(record.baseCommitSha, "baseCommitSha");
  assertNonEmptyString(record.worktree, "worktree");
  assertNonEmptyString(record.branch, "branch");
  assertStringPair(record.dispatcher, ["surface", "runtime"], "dispatcher");
  assertStringPair(record.planner, ["modelId", "reasoning"], "planner");
  assertHashMap(record.inputHashes, "inputHashes");
  const semantic = assertExactRecord(
    record.semanticDecision,
    ["status", "reference", "referenceHash"],
    "semanticDecision",
  );
  assertEnum(
    semantic.status,
    ["approved", "rejected", "escalated", "not_applicable"],
    "semanticDecision.status",
  );
  if (semantic.reference !== null) {
    assertSafeEvidenceReference(
      semantic.reference,
      "semanticDecision.reference",
      "human-envelope",
    );
  }
  assertNullableHash(semantic.referenceHash, "semanticDecision.referenceHash");
  if ((semantic.reference === null) !== (semantic.referenceHash === null)) {
    throw new Error(
      "semanticDecision.reference and semanticDecision.referenceHash must both be null or both be set",
    );
  }
  if (semantic.status === "not_applicable") {
    if (semantic.reference !== null || semantic.referenceHash !== null) {
      throw new Error(
        "not_applicable semanticDecision must not reference an authorization artifact",
      );
    }
  } else if (semantic.reference === null || semantic.referenceHash === null) {
    throw new Error(
      `${String(semantic.status)} semanticDecision requires a reference and referenceHash`,
    );
  }
  assertNonEmptyString(record.rationale, "rationale");
  assertNullableIdentifier(record.packetId, "packetId");
  assertStringArray(record.reviewIds, "reviewIds");
  assertEnum(
    record.status,
    [
      "planned",
      "dispatched",
      "returned",
      "reviewed",
      "blocked",
      "complete",
      "superseded",
    ],
    "status",
  );
  assertEnum(
    record.plannerVerdict,
    ["approved", "rejected", "escalated", "pending"],
    "plannerVerdict",
  );
  assertArtifactHash(record);
}

export function assertExecutionPacket(
  value: unknown,
): asserts value is ExecutionPacket {
  const record = assertArtifactBase(value, "inside_category_execution_packet", [
    "packetId",
    "parentDecisionId",
    "batchId",
    "pointerId",
    "baseCommitSha",
    "worktree",
    "branch",
    "dispatcher",
    "requiredExecutioner",
    "objective",
    "nonGoals",
    "allowedPaths",
    "forbiddenSurfaces",
    "semanticClause",
    "inputHashes",
    "commands",
    "passCriteria",
    "requiredReturnFields",
    "stopConditions",
    "status",
  ]);
  assertIdentifier(record.packetId, "packetId");
  assertIdentifier(record.parentDecisionId, "parentDecisionId");
  assertIdentifier(record.batchId, "batchId");
  assertNullableIdentifier(record.pointerId, "pointerId");
  assertGitSha(record.baseCommitSha, "baseCommitSha");
  assertNonEmptyString(record.worktree, "worktree");
  assertNonEmptyString(record.branch, "branch");
  assertStringPair(record.dispatcher, ["surface", "runtime"], "dispatcher");
  assertStringPair(
    record.requiredExecutioner,
    ["modelId", "reasoning"],
    "requiredExecutioner",
  );
  assertNonEmptyString(record.objective, "objective");
  assertStringArray(record.nonGoals, "nonGoals");
  assertNonEmptyStringArray(record.allowedPaths, "allowedPaths");
  assertStringArray(record.forbiddenSurfaces, "forbiddenSurfaces");
  if (record.semanticClause !== null) {
    const clause = assertExactRecord(
      record.semanticClause,
      ["reference", "hash"],
      "semanticClause",
    );
    assertSafeEvidenceReference(
      clause.reference,
      "semanticClause.reference",
      "human-envelope",
    );
    assertSha256Hash(clause.hash, "semanticClause.hash");
  }
  assertHashMap(record.inputHashes, "inputHashes");
  assertArray(record.commands, "commands").forEach((command, index) => {
    const commandRecord = assertExactRecord(
      command,
      ["command", "expectedExitCode"],
      `commands[${index}]`,
    );
    assertNonEmptyString(commandRecord.command, `commands[${index}].command`);
    assertInteger(
      commandRecord.expectedExitCode,
      `commands[${index}].expectedExitCode`,
    );
  });
  assertNonEmptyStringArray(record.passCriteria, "passCriteria");
  assertNonEmptyStringArray(record.requiredReturnFields, "requiredReturnFields");
  assertNonEmptyStringArray(record.stopConditions, "stopConditions");
  assertEnum(
    record.status,
    ["ready", "dispatched", "cancelled", "superseded"],
    "status",
  );
  assertArtifactHash(record);
}

export function assertExecutionReturn(
  value: unknown,
): asserts value is ExecutionReturn {
  const record = assertArtifactBase(value, "inside_category_execution_return", [
    "returnId",
    "packetId",
    "packetHashObserved",
    "actualExecutioner",
    "baseCommitShaObserved",
    "changedPaths",
    "diffHash",
    "artifactHashes",
    "commandResults",
    "scopeViolation",
    "escalationType",
    "uncertainty",
    "executionResultHash",
    "completionStatus",
  ]);
  assertIdentifier(record.returnId, "returnId");
  assertIdentifier(record.packetId, "packetId");
  assertSha256Hash(record.packetHashObserved, "packetHashObserved");
  const executioner = assertExactRecord(
    record.actualExecutioner,
    ["runtime", "modelId", "reasoning"],
    "actualExecutioner",
  );
  for (const field of ["runtime", "modelId", "reasoning"] as const) {
    assertNonEmptyString(executioner[field], `actualExecutioner.${field}`);
  }
  assertGitSha(record.baseCommitShaObserved, "baseCommitShaObserved");
  assertStringArray(record.changedPaths, "changedPaths");
  assertSha256Hash(record.diffHash, "diffHash");
  assertHashMap(record.artifactHashes, "artifactHashes");
  assertArray(record.commandResults, "commandResults").forEach((result, index) => {
    const commandResult = assertExactRecord(
      result,
      ["command", "exitCode", "resultHash", "ignoredLogReference"],
      `commandResults[${index}]`,
    );
    assertNonEmptyString(commandResult.command, `commandResults[${index}].command`);
    assertInteger(commandResult.exitCode, `commandResults[${index}].exitCode`);
    assertSha256Hash(commandResult.resultHash, `commandResults[${index}].resultHash`);
    assertNullableString(
      commandResult.ignoredLogReference,
      `commandResults[${index}].ignoredLogReference`,
    );
  });
  assertBoolean(record.scopeViolation, "scopeViolation");
  if (record.escalationType !== null) {
    assertEnum(
      record.escalationType,
      ["ambiguous", "scope_blocked", "blocked"],
      "escalationType",
    );
  }
  assertStringArray(record.uncertainty, "uncertainty");
  assertSha256Hash(record.executionResultHash, "executionResultHash");
  assertEnum(
    record.completionStatus,
    ["completed", "failed", "escalated", "scope_blocked"],
    "completionStatus",
  );
  if (record.scopeViolation && record.completionStatus === "completed") {
    throw new Error("completionStatus cannot be completed when scopeViolation is true");
  }
  assertArtifactHash(record);
}

export function assertReviewVerdict(
  value: unknown,
): asserts value is ReviewVerdict {
  const record = assertArtifactBase(value, "inside_category_review_verdict", [
    "reviewId",
    "batchId",
    "reviewedCommitSha",
    "reviewedArtifactHashes",
    "reviewer",
    "readOnly",
    "findings",
    "verdict",
    "reviewResultHash",
  ]);
  assertIdentifier(record.reviewId, "reviewId");
  assertIdentifier(record.batchId, "batchId");
  assertGitSha(record.reviewedCommitSha, "reviewedCommitSha");
  assertHashMap(record.reviewedArtifactHashes, "reviewedArtifactHashes");
  const reviewer = assertExactRecord(
    record.reviewer,
    ["modelId", "reasoning", "runtime"],
    "reviewer",
  );
  for (const field of ["modelId", "reasoning", "runtime"] as const) {
    assertNonEmptyString(reviewer[field], `reviewer.${field}`);
  }
  assertLiteral(record.readOnly, true, "readOnly");
  assertArray(record.findings, "findings").forEach((finding, index) => {
    const findingRecord = assertExactRecord(
      finding,
      ["id", "severity", "path", "line", "message"],
      `findings[${index}]`,
    );
    assertIdentifier(findingRecord.id, `findings[${index}].id`);
    assertEnum(
      findingRecord.severity,
      ["critical", "high", "medium", "low"],
      `findings[${index}].severity`,
    );
    assertNonEmptyString(findingRecord.path, `findings[${index}].path`);
    if (findingRecord.line !== null) {
      assertNonNegativeInteger(findingRecord.line, `findings[${index}].line`);
    }
    assertNonEmptyString(findingRecord.message, `findings[${index}].message`);
  });
  assertEnum(record.verdict, ["approved", "changes_required", "blocked"], "verdict");
  assertSha256Hash(record.reviewResultHash, "reviewResultHash");
  assertArtifactHash(record);
}

export function assertLocalAcceptanceRequest(
  value: unknown,
): asserts value is LocalAcceptanceRequest {
  const record = assertArtifactBase(
    value,
    "inside_category_local_acceptance_request",
    [
      "requestId",
      "batchId",
      "candidate",
      "evidenceChannel",
      "localDatabase",
      "counts",
      "corpusHashes",
      "migration",
      "verification",
      "proofManifestHash",
      "reviewPackHash",
      "reviewedCaseIds",
      "localSurface",
      "deferrals",
      "validatorVersion",
      "status",
    ],
  );
  assertIdentifier(record.requestId, "requestId");
  assertIdentifier(record.batchId, "batchId");
  const candidate = assertExactRecord(
    record.candidate,
    ["commitSha", "treeSha", "branch"],
    "candidate",
  );
  assertGitSha(candidate.commitSha, "candidate.commitSha");
  assertGitSha(candidate.treeSha, "candidate.treeSha");
  assertNonEmptyString(candidate.branch, "candidate.branch");
  const channel = assertExactRecord(
    record.evidenceChannel,
    ["kind", "reference", "hash"],
    "evidenceChannel",
  );
  assertEnum(channel.kind, ["git_ref", "object_store"], "evidenceChannel.kind");
  assertSafeEvidenceReference(
    channel.reference,
    "evidenceChannel.reference",
    channel.kind,
  );
  assertSha256Hash(channel.hash, "evidenceChannel.hash");
  const database = assertExactRecord(
    record.localDatabase,
    ["identityHash", "schemaVersion", "migrationVersion", "baselineReferenceHash"],
    "localDatabase",
  );
  assertSha256Hash(database.identityHash, "localDatabase.identityHash");
  assertNonEmptyString(database.schemaVersion, "localDatabase.schemaVersion");
  assertNonEmptyString(database.migrationVersion, "localDatabase.migrationVersion");
  assertSha256Hash(
    database.baselineReferenceHash,
    "localDatabase.baselineReferenceHash",
  );
  const counts = assertExactRecord(
    record.counts,
    ["before", "after", "beforeHash", "afterHash"],
    "counts",
  );
  assertEvidenceInventoryCounts(counts.before, "counts.before");
  assertEvidenceInventoryCounts(counts.after, "counts.after");
  assertSha256Hash(counts.beforeHash, "counts.beforeHash");
  assertSha256Hash(counts.afterHash, "counts.afterHash");
  const corpusHashes = assertExactRecord(
    record.corpusHashes,
    ["corpus", "attestation", "evaluation"],
    "corpusHashes",
  );
  for (const field of ["corpus", "attestation", "evaluation"] as const) {
    assertSha256Hash(corpusHashes[field], `corpusHashes.${field}`);
  }
  const migration = assertExactRecord(
    record.migration,
    ["packetHash", "readbackHash"],
    "migration",
  );
  assertSha256Hash(migration.packetHash, "migration.packetHash");
  assertSha256Hash(migration.readbackHash, "migration.readbackHash");
  const verification = assertExactRecord(
    record.verification,
    ["testResultHashes", "buildResultHash"],
    "verification",
  );
  assertHashMap(verification.testResultHashes, "verification.testResultHashes");
  assertSha256Hash(verification.buildResultHash, "verification.buildResultHash");
  assertSha256Hash(record.proofManifestHash, "proofManifestHash");
  assertSha256Hash(record.reviewPackHash, "reviewPackHash");
  assertNonEmptyStringArray(record.reviewedCaseIds, "reviewedCaseIds");
  assertNoDuplicates(record.reviewedCaseIds as string[], "reviewedCaseIds");
  assertStringPair(record.localSurface, ["baseUrl", "environment"], "localSurface");
  assertStringArray(record.deferrals, "deferrals");
  assertNonEmptyString(record.validatorVersion, "validatorVersion");
  assertEnum(
    record.status,
    ["pending_human", "approved", "rejected", "superseded"],
    "status",
  );
  assertArtifactHash(record);
}

export function assertLocalAcceptanceDecision(
  value: unknown,
): asserts value is LocalAcceptanceDecision {
  const record = assertArtifactBase(
    value,
    "inside_category_local_acceptance_decision",
    [
      "decisionId",
      "request",
      "humanDecision",
      "actor",
      "normalizedSourceResponse",
      "source",
      "provenance",
      "findingReferences",
      "validatorResult",
    ],
  );
  assertIdentifier(record.decisionId, "decisionId");
  const request = assertExactRecord(record.request, ["id", "hash"], "request");
  assertIdentifier(request.id, "request.id");
  assertSha256Hash(request.hash, "request.hash");
  assertEnum(record.humanDecision, ["approved", "rejected"], "humanDecision");
  const actor = assertExactRecord(record.actor, ["actorType", "actorId"], "actor");
  assertLiteral(actor.actorType, "human", "actor.actorType");
  assertIdentifier(actor.actorId, "actor.actorId");
  assertNonEmptyString(record.normalizedSourceResponse, "normalizedSourceResponse");
  const source = assertExactRecord(record.source, ["system", "reference", "hash"], "source");
  assertLiteral(source.system, "openssh_detached_signature", "source.system");
  assertSafeEvidenceReference(source.reference, "source.reference", "human-envelope");
  assertSha256Hash(source.hash, "source.hash");
  const provenance = assertExactRecord(
    record.provenance,
    ["adapterVersion", "envelopeId", "envelopeHash"],
    "provenance",
  );
  assertLiteral(
    provenance.adapterVersion,
    HUMAN_DECISION_SIGNATURE_ADAPTER,
    "provenance.adapterVersion",
  );
  assertIdentifier(provenance.envelopeId, "provenance.envelopeId");
  assertSha256Hash(provenance.envelopeHash, "provenance.envelopeHash");
  assertStringArray(record.findingReferences, "findingReferences");
  const expectedResult =
    record.humanDecision === "approved"
      ? "human_local_approved"
      : "human_local_rejected";
  assertLiteral(record.validatorResult, expectedResult, "validatorResult");
  assertArtifactHash(record);
}

export function assertLocalAcceptanceProofManifest(
  value: unknown,
): asserts value is LocalAcceptanceProofManifest {
  const record = assertArtifactBase(
    value,
    "inside_category_local_acceptance_proof_manifest",
    [
      "proofId",
      "batchId",
      "candidate",
      "reviewedRuntime",
      "localDatabase",
      "pointerCoverage",
      "assertions",
      "reviewPackHash",
      "artifactReferences",
      "coverageResult",
      "validatorVersion",
    ],
  );
  assertIdentifier(record.proofId, "proofId");
  assertIdentifier(record.batchId, "batchId");
  const candidate = assertExactRecord(
    record.candidate,
    ["commitSha", "treeSha"],
    "candidate",
  );
  assertGitSha(candidate.commitSha, "candidate.commitSha");
  assertGitSha(candidate.treeSha, "candidate.treeSha");
  const runtime = assertExactRecord(
    record.reviewedRuntime,
    ["commitSha", "environment"],
    "reviewedRuntime",
  );
  assertGitSha(runtime.commitSha, "reviewedRuntime.commitSha");
  assertNonEmptyString(runtime.environment, "reviewedRuntime.environment");
  if (runtime.commitSha !== candidate.commitSha) {
    throw new Error("reviewedRuntime.commitSha must match candidate.commitSha");
  }
  const database = assertExactRecord(
    record.localDatabase,
    ["identityHash", "schemaVersion", "baselineHash"],
    "localDatabase",
  );
  assertSha256Hash(database.identityHash, "localDatabase.identityHash");
  assertNonEmptyString(database.schemaVersion, "localDatabase.schemaVersion");
  assertSha256Hash(database.baselineHash, "localDatabase.baselineHash");
  const pointers = assertArray(record.pointerCoverage, "pointerCoverage");
  if (pointers.length === 0) {
    throw new Error("pointerCoverage must not be empty");
  }
  const pointerIds: string[] = [];
  pointers.forEach((pointer, index) => {
    const coverage = assertExactRecord(
      pointer,
      [
        "pointerId",
        "positiveCaseIds",
        "hostileNegativeCaseIds",
        "unrelatedCaseIds",
        "parentChildCaseIds",
      ],
      `pointerCoverage[${index}]`,
    );
    assertIdentifier(coverage.pointerId, `pointerCoverage[${index}].pointerId`);
    pointerIds.push(coverage.pointerId as string);
    for (const field of [
      "positiveCaseIds",
      "hostileNegativeCaseIds",
      "unrelatedCaseIds",
      "parentChildCaseIds",
    ] as const) {
      assertNonEmptyStringArray(coverage[field], `pointerCoverage[${index}].${field}`);
      assertNoDuplicates(
        coverage[field] as string[],
        `pointerCoverage[${index}].${field}`,
      );
    }
  });
  assertNoDuplicates(pointerIds, "pointerCoverage.pointerId");
  const assertions = assertExactRecord(
    record.assertions,
    [
      "uniqueInsightDisplay",
      "productIdentityUnchanged",
      "pricesUnchanged",
      "totalsUnchanged",
      "receiptOrderingUnchanged",
    ],
    "assertions",
  );
  for (const field of [
    "uniqueInsightDisplay",
    "productIdentityUnchanged",
    "pricesUnchanged",
    "totalsUnchanged",
    "receiptOrderingUnchanged",
  ] as const) {
    assertBoolean(assertions[field], `assertions.${field}`);
  }
  assertSha256Hash(record.reviewPackHash, "reviewPackHash");
  assertArray(record.artifactReferences, "artifactReferences").forEach(
    (reference, index) => {
      const artifact = assertExactRecord(
        reference,
        ["kind", "reference", "hash", "redacted"],
        `artifactReferences[${index}]`,
      );
      assertNonEmptyString(artifact.kind, `artifactReferences[${index}].kind`);
      assertPermanentProofArtifactReference(
        artifact.reference,
        `artifactReferences[${index}].reference`,
      );
      assertSha256Hash(artifact.hash, `artifactReferences[${index}].hash`);
      assertLiteral(artifact.redacted, true, `artifactReferences[${index}].redacted`);
    },
  );
  assertEnum(record.coverageResult, ["complete", "incomplete"], "coverageResult");
  if (
    record.coverageResult === "complete" &&
    Object.values(assertions).some((assertion) => assertion !== true)
  ) {
    throw new Error("coverageResult complete requires every assertion to be true");
  }
  assertNonEmptyString(record.validatorVersion, "validatorVersion");
  assertArtifactHash(record);
}

export function assertHumanDecisionEnvelope(
  value: unknown,
): asserts value is HumanDecisionEnvelope {
  const record = assertArtifactBase(
    value,
    "inside_category_human_decision_envelope",
    [
      "envelopeId",
      "decisionKind",
      "decision",
      "subject",
      "actor",
      "rationale",
      "supersedesArtifactHash",
      "source",
    ],
  );
  assertIdentifier(record.envelopeId, "envelopeId");
  assertEnum(
    record.decisionKind,
    ["corpus_attestation", "local_acceptance", "promotion_payload"],
    "decisionKind",
  );
  assertEnum(record.decision, ["approved", "rejected"], "decision");
  assertHumanDecisionSubject(record.subject, "subject");
  const actor = assertExactRecord(record.actor, ["actorType", "actorId"], "actor");
  assertLiteral(actor.actorType, "human", "actor.actorType");
  assertIdentifier(actor.actorId, "actor.actorId");
  assertNonEmptyString(record.rationale, "rationale");
  assertNullableHash(record.supersedesArtifactHash, "supersedesArtifactHash");
  if ((record.supersedes === null) !== (record.supersedesArtifactHash === null)) {
    throw new Error(
      "supersedes and supersedesArtifactHash must both be null or both be set",
    );
  }
  const source = assertExactRecord(
    record.source,
    [
      "adapter",
      "githubKeyId",
      "keyFingerprint",
      "namespace",
      "principal",
      "signedContentHash",
      "signature",
    ],
    "source",
  );
  assertLiteral(source.adapter, HUMAN_DECISION_SIGNATURE_ADAPTER, "source.adapter");
  assertPositiveInteger(source.githubKeyId, "source.githubKeyId");
  assertSshFingerprint(source.keyFingerprint, "source.keyFingerprint");
  assertSafeSshToken(source.namespace, "source.namespace");
  assertSafeSshToken(source.principal, "source.principal");
  assertSha256Hash(source.signedContentHash, "source.signedContentHash");
  assertArmoredSshSignature(source.signature, "source.signature");
  assertArtifactHash(record);
}

export function validateSupersessionChain<T extends EvidenceArtifactBase>(
  artifacts: readonly T[],
  descriptor: SupersessionDescriptor<T>,
): Readonly<Record<string, string>> {
  const byId = new Map<string, T>();
  for (const artifact of artifacts) {
    const id = descriptor.id(artifact);
    assertIdentifier(id, "supersession artifact id");
    if (byId.has(id)) {
      throw new Error(`duplicate supersession artifact id: ${id}`);
    }
    byId.set(id, artifact);
  }

  const childByParent = new Map<string, string>();
  for (const artifact of artifacts) {
    const childId = descriptor.id(artifact);
    if (artifact.supersedes === null) {
      if (
        descriptor.predecessorHash &&
        descriptor.predecessorHash(artifact) !== null
      ) {
        throw new Error(`supersession root has a predecessor artifact hash: ${childId}`);
      }
      continue;
    }
    if (artifact.supersedes === childId) {
      throw new Error(`supersession self-cycle: ${childId}`);
    }
    const parent = byId.get(artifact.supersedes);
    if (!parent) {
      throw new Error(
        `supersession parent ${artifact.supersedes} is missing for ${childId}`,
      );
    }
    if (parent.artifactKind !== artifact.artifactKind) {
      throw new Error(`supersession artifact kind changed at ${childId}`);
    }
    if (descriptor.scope(parent) !== descriptor.scope(artifact)) {
      throw new Error(`supersession scope changed at ${childId}`);
    }
    if (
      descriptor.predecessorHash &&
      descriptor.predecessorHash(artifact) !== parent.artifactHash
    ) {
      throw new Error(`supersession predecessor artifact hash changed at ${childId}`);
    }
    if (parseIsoDate(artifact.createdAt, `${childId}.createdAt`) <= parseIsoDate(parent.createdAt, `${artifact.supersedes}.createdAt`)) {
      throw new Error(`supersession timestamp is not newer at ${childId}`);
    }
    const existingChild = childByParent.get(artifact.supersedes);
    if (existingChild) {
      throw new Error(
        `supersession fork at ${artifact.supersedes}: ${existingChild}, ${childId}`,
      );
    }
    childByParent.set(artifact.supersedes, childId);
  }

  for (const id of byId.keys()) {
    const visited = new Set<string>();
    let cursor: string | null = id;
    while (cursor !== null) {
      if (visited.has(cursor)) {
        throw new Error(`supersession cycle contains ${cursor}`);
      }
      visited.add(cursor);
      cursor = byId.get(cursor)?.supersedes ?? null;
    }
  }

  return Object.freeze(Object.fromEntries(childByParent));
}

export function computeTrustedApproverRegistryHash(
  registry: Omit<TrustedApproverRegistry, "registryHash"> | TrustedApproverRegistry,
): Sha256Hash {
  const payload = { ...registry } as Partial<TrustedApproverRegistry>;
  delete payload.registryHash;
  return hashInsideCategoryEvidenceValue(
    "inside-category-trusted-approvers:1.0",
    payload,
  );
}

export function assertTrustedApproverRegistry(
  value: unknown,
): asserts value is TrustedApproverRegistry {
  const record = assertExactRecord(
    value,
    ["artifactKind", "artifactVersion", "createdAt", "registryHash", "approvers"],
    "trustedApproverRegistry",
  );
  assertLiteral(
    record.artifactKind,
    "inside_category_trusted_approvers",
    "artifactKind",
  );
  assertLiteral(record.artifactVersion, INSIDE_CATEGORY_EVIDENCE_VERSION, "artifactVersion");
  assertIsoDate(record.createdAt, "createdAt");
  assertSha256Hash(record.registryHash, "registryHash");
  const approvers = assertArray(record.approvers, "approvers");
  if (approvers.length === 0) {
    throw new Error("approvers must not be empty");
  }
  const actorIds: string[] = [];
  const keyIds: number[] = [];
  const fingerprints: string[] = [];
  approvers.forEach((approver, index) => {
    const path = `approvers[${index}]`;
    const item = assertExactRecord(
      approver,
      [
        "actorType",
        "actorId",
        "principal",
        "githubKeyId",
        "fingerprint",
        "namespace",
        "publicKey",
      ],
      path,
    );
    assertLiteral(item.actorType, "human", `${path}.actorType`);
    assertIdentifier(item.actorId, `${path}.actorId`);
    assertSafeSshToken(item.principal, `${path}.principal`);
    assertPositiveInteger(item.githubKeyId, `${path}.githubKeyId`);
    assertSshFingerprint(item.fingerprint, `${path}.fingerprint`);
    assertSafeSshToken(item.namespace, `${path}.namespace`);
    assertOpenSshEd25519PublicKey(item.publicKey, `${path}.publicKey`);
    const derivedFingerprint = fingerprintOpenSshPublicKey(item.publicKey as string);
    if (derivedFingerprint !== item.fingerprint) {
      throw new Error(`${path}.fingerprint does not match publicKey`);
    }
    actorIds.push(item.actorId as string);
    keyIds.push(item.githubKeyId as number);
    fingerprints.push(item.fingerprint as string);
  });
  assertNoDuplicates(actorIds, "approvers.actorId");
  assertNoDuplicates(keyIds, "approvers.githubKeyId");
  assertNoDuplicates(fingerprints, "approvers.fingerprint");
  const expectedHash = computeTrustedApproverRegistryHash(
    record as unknown as TrustedApproverRegistry,
  );
  if (record.registryHash !== expectedHash) {
    throw new Error(
      `registryHash mismatch: expected ${expectedHash}, received ${String(record.registryHash)}`,
    );
  }
}

export function assertPinnedTrustedApproverRegistry(
  value: unknown,
): asserts value is TrustedApproverRegistry {
  assertTrustedApproverRegistry(value);
  if (value.registryHash !== PINNED_TRUSTED_APPROVER_REGISTRY_HASH) {
    throw new Error(
      `trusted approver registry is not the T0-pinned registry: expected ${PINNED_TRUSTED_APPROVER_REGISTRY_HASH}`,
    );
  }
}

export function fingerprintOpenSshPublicKey(publicKey: string): string {
  assertOpenSshEd25519PublicKey(publicKey, "publicKey");
  const encoded = publicKey.split(" ")[1];
  const blob = Buffer.from(encoded, "base64");
  return `SHA256:${createHash("sha256")
    .update(blob)
    .digest("base64")
    .replace(/=+$/u, "")}`;
}

export function buildHumanDecisionSigningMessage(
  envelope: UnsignedHumanDecisionEnvelope | HumanDecisionEnvelope,
): string {
  const unsigned = unsignedHumanDecisionPayload(envelope);
  assertUnsignedHumanDecisionEnvelope(unsigned);
  return `${HUMAN_DECISION_SIGNING_PREFIX}\n${canonicalizeInsideCategoryEvidence(unsigned)}\n`;
}

export function finalizeHumanDecisionEnvelope(
  unsigned: UnsignedHumanDecisionEnvelope,
  signature: string,
): HumanDecisionEnvelope {
  assertUnsignedHumanDecisionEnvelope(unsigned);
  assertArmoredSshSignature(signature, "signature");
  const message = buildHumanDecisionSigningMessage(unsigned);
  return sealInsideCategoryEvidenceArtifact({
    ...unsigned,
    source: {
      ...unsigned.source,
      signedContentHash: sha256(message),
      signature,
    },
  }) as unknown as HumanDecisionEnvelope;
}

export async function verifyHumanDecisionChain(
  input: VerifyHumanDecisionChainInput,
): Promise<VerifiedHumanDecisionChain> {
  assertHumanDecisionEnvelope(input.envelope);
  assertPinnedTrustedApproverRegistry(input.registry);
  assertIdentifier(input.expectedActorId, "expectedActorId");
  assertHumanDecisionSubject(input.expectedSubject, "expectedSubject");
  assertEnum(
    input.expectedDecisionKind,
    ["corpus_attestation", "local_acceptance", "promotion_payload"],
    "expectedDecisionKind",
  );
  if (input.expectedDecision !== undefined) {
    assertEnum(input.expectedDecision, ["approved", "rejected"], "expectedDecision");
  }
  if (!Number.isSafeInteger(input.maxAgeMs) || input.maxAgeMs <= 0) {
    throw new Error("maxAgeMs must be a positive safe integer");
  }
  const futureToleranceMs = input.futureToleranceMs ?? 5 * 60 * 1000;
  if (!Number.isSafeInteger(futureToleranceMs) || futureToleranceMs < 0) {
    throw new Error("futureToleranceMs must be a non-negative safe integer");
  }
  const subjectCreatedAt = deriveHumanDecisionSubjectCreatedAt(
    input.expectedDecisionKind,
    input.expectedSubject,
    input.subjectArtifactContent,
  );
  if (input.now !== undefined && process.env.NODE_ENV !== "test") {
    throw new Error("a custom human decision verification clock is allowed only in tests");
  }
  const now =
    input.now === undefined ? Date.now() : parseIsoDate(input.now, "now");
  if (
    !Array.isArray(input.completeSupersessionChain) ||
    input.completeSupersessionChain.length === 0
  ) {
    throw new Error("completeSupersessionChain must contain the complete decision history");
  }
  const chain = input.completeSupersessionChain;
  for (const item of chain) {
    assertHumanDecisionEnvelope(item);
  }
  const links = validateSupersessionChain(chain, {
    id: (item) => item.envelopeId,
    scope: (item) =>
      `${item.decisionKind}\0${item.actor.actorId}\0${canonicalizeInsideCategoryEvidence(item.subject)}`,
    predecessorHash: (item) => item.supersedesArtifactHash,
  });
  const roots = chain.filter((item) => item.supersedes === null);
  const tips = chain.filter((item) => links[item.envelopeId] === undefined);
  if (roots.length !== 1 || tips.length !== 1) {
    throw new Error(
      "completeSupersessionChain must be one connected history with one root and one effective tip",
    );
  }
  const tip = tips[0];
  if (
    tip.envelopeId !== input.envelope.envelopeId ||
    tip.artifactHash !== input.envelope.artifactHash
  ) {
    throw new Error("the requested human decision is superseded and is not the effective tip");
  }
  if (tip.actor.actorId !== input.expectedActorId) {
    throw new Error("human decision actor does not match expected actor");
  }
  if (tip.decisionKind !== input.expectedDecisionKind) {
    throw new Error("human decision kind does not match expected decision kind");
  }
  if (
    canonicalizeInsideCategoryEvidence(tip.subject) !==
    canonicalizeInsideCategoryEvidence(input.expectedSubject)
  ) {
    throw new Error("human decision subject does not match expected subject");
  }
  if (
    input.expectedDecision !== undefined &&
    tip.decision !== input.expectedDecision
  ) {
    throw new Error("human decision does not match expected decision");
  }
  if (input.signatureVerifier && process.env.NODE_ENV !== "test") {
    throw new Error("a custom human decision signature verifier is allowed only in tests");
  }
  const verifier = input.signatureVerifier ?? verifyOpenSshDetachedSignature;

  for (const item of chain) {
    if (item.actor.actorId !== input.expectedActorId) {
      throw new Error("human decision chain actor does not match expected actor");
    }
    if (item.decisionKind !== input.expectedDecisionKind) {
      throw new Error("human decision chain kind does not match expected decision kind");
    }
    if (
      canonicalizeInsideCategoryEvidence(item.subject) !==
      canonicalizeInsideCategoryEvidence(input.expectedSubject)
    ) {
      throw new Error("human decision chain subject does not match expected subject");
    }
    const decisionTime = parseIsoDate(item.createdAt, `${item.envelopeId}.createdAt`);
    if (decisionTime < subjectCreatedAt) {
      throw new Error("human decision predates the subject it approves");
    }
    if (decisionTime > now + futureToleranceMs) {
      throw new Error("human decision timestamp is too far in the future");
    }
    const approver = input.registry.approvers.find(
      (candidate) =>
        candidate.actorId === item.actor.actorId &&
        candidate.githubKeyId === item.source.githubKeyId &&
        candidate.fingerprint === item.source.keyFingerprint &&
        candidate.namespace === item.source.namespace &&
        candidate.principal === item.source.principal,
    );
    if (!approver) {
      throw new Error("human decision signing key is not trusted for this actor");
    }
    const message = buildHumanDecisionSigningMessage(item);
    const expectedContentHash = sha256(message);
    if (item.source.signedContentHash !== expectedContentHash) {
      throw new Error("human decision signed content hash does not match its content");
    }
    if (!(await verifier({ message, signature: item.source.signature, approver }))) {
      throw new Error(`human decision detached signature is invalid: ${item.envelopeId}`);
    }
  }
  const tipTime = parseIsoDate(tip.createdAt, "effectiveTip.createdAt");
  if (now - tipTime > input.maxAgeMs) {
    throw new Error("human decision is stale");
  }

  return {
    envelopeId: tip.envelopeId,
    envelopeHash: tip.artifactHash,
    decision: tip.decision,
    actorId: tip.actor.actorId,
    subjectHash: tip.subject.hash,
    keyFingerprint: tip.source.keyFingerprint,
    signedContentHash: tip.source.signedContentHash,
  };
}

function deriveHumanDecisionSubjectCreatedAt(
  decisionKind: HumanDecisionKind,
  expectedSubject: HumanDecisionSubject,
  content: Uint8Array,
): number {
  if (
    typeof content !== "object" ||
    content === null ||
    typeof content.byteLength !== "number" ||
    content.byteLength === 0
  ) {
    throw new Error("subjectArtifactContent must contain the exact subject bytes");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(content));
  } catch {
    throw new Error("subject artifact is not valid UTF-8 JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("subject artifact must be a JSON object");
  }
  const record = parsed as Record<string, unknown>;
  const rawContentHash = sha256Bytes(content);
  let embeddedArtifactHash: Sha256Hash | null = null;
  if (record.artifactHash !== undefined) {
    assertSha256Hash(record.artifactHash, "subject artifact artifactHash");
    const computedArtifactHash = computeInsideCategoryArtifactHash(record);
    if (record.artifactHash !== computedArtifactHash) {
      throw new Error("subject artifact artifactHash does not match its content");
    }
    embeddedArtifactHash = record.artifactHash;
  }
  if (
    expectedSubject.hash !== rawContentHash &&
    expectedSubject.hash !== embeddedArtifactHash
  ) {
    throw new Error("subject artifact hash does not match the signed subject");
  }

  let subjectCreatedAt: unknown;
  switch (decisionKind) {
    case "local_acceptance":
      if (expectedSubject.kind !== "local_acceptance_request") {
        throw new Error("local acceptance decision requires a local acceptance request subject");
      }
      assertLocalAcceptanceRequest(record);
      if (record.requestId !== expectedSubject.id) {
        throw new Error("subject artifact ID does not match the signed subject");
      }
      subjectCreatedAt = record.createdAt;
      break;
    case "corpus_attestation":
      if (
        expectedSubject.kind !== "corpus_attestation" ||
        record.artifactKind !== "semantic_pointer_corpus_human_attestation" ||
        record.pointerId !== expectedSubject.id
      ) {
        throw new Error("corpus attestation subject identity does not match its artifact");
      }
      subjectCreatedAt = record.reviewedAt;
      break;
    case "promotion_payload":
      if (
        expectedSubject.kind !== "promotion_payload" ||
        record.artifactKind !== "semantic_pointer_v2_promotion_packet" ||
        record.pointerId !== expectedSubject.id
      ) {
        throw new Error("promotion payload subject identity does not match its artifact");
      }
      subjectCreatedAt = record.generatedAt;
      break;
  }
  return parseIsoDate(subjectCreatedAt, "subject artifact timestamp");
}

export async function verifyOpenSshDetachedSignature(
  input: OpenSshSignatureVerificationInput,
): Promise<boolean> {
  assertNonEmptyString(input.message, "message");
  assertArmoredSshSignature(input.signature, "signature");
  assertTrustedApprover(input.approver, "approver");
  const directory = await mkdtemp(join(tmpdir(), "inside-category-signature-"));
  const allowedSignersPath = join(directory, "allowed_signers");
  const signaturePath = join(directory, "decision.sig");
  try {
    await writeFile(
      allowedSignersPath,
      `${input.approver.principal} namespaces="${input.approver.namespace}" ${input.approver.publicKey}\n`,
      { encoding: "utf8", mode: 0o600 },
    );
    await writeFile(signaturePath, input.signature, {
      encoding: "utf8",
      mode: 0o600,
    });
    return await runSshKeygenVerify({
      allowedSignersPath,
      signaturePath,
      principal: input.approver.principal,
      namespace: input.approver.namespace,
      message: input.message,
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function assertUnsignedHumanDecisionEnvelope(
  value: unknown,
): asserts value is UnsignedHumanDecisionEnvelope {
  const record = assertExactRecord(
    value,
    [
      "artifactKind",
      "artifactVersion",
      "envelopeId",
      "decisionKind",
      "decision",
      "subject",
      "actor",
      "rationale",
      "createdAt",
      "supersedes",
      "supersedesArtifactHash",
      "source",
    ],
    "unsignedHumanDecisionEnvelope",
  );
  assertLiteral(
    record.artifactKind,
    "inside_category_human_decision_envelope",
    "artifactKind",
  );
  assertLiteral(record.artifactVersion, INSIDE_CATEGORY_EVIDENCE_VERSION, "artifactVersion");
  assertIdentifier(record.envelopeId, "envelopeId");
  assertEnum(
    record.decisionKind,
    ["corpus_attestation", "local_acceptance", "promotion_payload"],
    "decisionKind",
  );
  assertEnum(record.decision, ["approved", "rejected"], "decision");
  assertHumanDecisionSubject(record.subject, "subject");
  const actor = assertExactRecord(record.actor, ["actorType", "actorId"], "actor");
  assertLiteral(actor.actorType, "human", "actor.actorType");
  assertIdentifier(actor.actorId, "actor.actorId");
  assertNonEmptyString(record.rationale, "rationale");
  assertIsoDate(record.createdAt, "createdAt");
  assertNullableIdentifier(record.supersedes, "supersedes");
  assertNullableHash(record.supersedesArtifactHash, "supersedesArtifactHash");
  if ((record.supersedes === null) !== (record.supersedesArtifactHash === null)) {
    throw new Error(
      "supersedes and supersedesArtifactHash must both be null or both be set",
    );
  }
  const source = assertExactRecord(
    record.source,
    ["adapter", "githubKeyId", "keyFingerprint", "namespace", "principal"],
    "source",
  );
  assertLiteral(source.adapter, HUMAN_DECISION_SIGNATURE_ADAPTER, "source.adapter");
  assertPositiveInteger(source.githubKeyId, "source.githubKeyId");
  assertSshFingerprint(source.keyFingerprint, "source.keyFingerprint");
  assertSafeSshToken(source.namespace, "source.namespace");
  assertSafeSshToken(source.principal, "source.principal");
}

function unsignedHumanDecisionPayload(
  envelope: UnsignedHumanDecisionEnvelope | HumanDecisionEnvelope,
): UnsignedHumanDecisionEnvelope {
  return {
    artifactKind: envelope.artifactKind,
    artifactVersion: envelope.artifactVersion,
    envelopeId: envelope.envelopeId,
    decisionKind: envelope.decisionKind,
    decision: envelope.decision,
    subject: envelope.subject,
    actor: envelope.actor,
    rationale: envelope.rationale,
    createdAt: envelope.createdAt,
    supersedes: envelope.supersedes,
    supersedesArtifactHash: envelope.supersedesArtifactHash,
    source: {
      adapter: envelope.source.adapter,
      githubKeyId: envelope.source.githubKeyId,
      keyFingerprint: envelope.source.keyFingerprint,
      namespace: envelope.source.namespace,
      principal: envelope.source.principal,
    },
  };
}

function runSshKeygenVerify(input: {
  allowedSignersPath: string;
  signaturePath: string;
  principal: string;
  namespace: string;
  message: string;
}): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ssh-keygen",
      [
        "-Y",
        "verify",
        "-f",
        input.allowedSignersPath,
        "-I",
        input.principal,
        "-n",
        input.namespace,
        "-s",
        input.signaturePath,
      ],
      { stdio: ["pipe", "ignore", "pipe"] },
    );
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      if (stderr.length < 8_192) {
        stderr += chunk.slice(0, 8_192 - stderr.length);
      }
    });
    child.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        reject(
          new Error(
            "ssh-keygen is required to verify human decision signatures but was not found",
          ),
        );
        return;
      }
      reject(error);
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve(true);
        return;
      }
      void stderr;
      resolve(false);
    });
    child.stdin.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "EPIPE") {
        reject(error);
      }
    });
    child.stdin.end(input.message, "utf8");
  });
}

export const EMPTY_DIFF_SHA256 =
  "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" as const;

export interface ExecutionReturnValidationEvidence {
  observedPacketHash: Sha256Hash;
  observedExecutioner: ExecutionReturn["actualExecutioner"];
  observedBaseCommitSha: string;
  observedChangedPaths: readonly string[];
  observedDiffHash: Sha256Hash;
  observedArtifactHashes: Readonly<Record<string, Sha256Hash>>;
  observedCommandResults: readonly ExecutionReturn["commandResults"][number][];
  observedExecutionResultHash: Sha256Hash;
  forbiddenPaths: readonly string[];
}

export interface ReviewValidationTarget {
  batchId: string;
  commitSha: string;
  artifactHashes: Readonly<Record<string, Sha256Hash>>;
}

export interface DecisionLedgerChainValidationInput {
  entries: readonly DecisionLedgerEntry[];
  packets: readonly ExecutionPacket[];
  returns: readonly ExecutionReturn[];
  reviews: readonly ReviewVerdict[];
  executionEvidence: Readonly<
    Record<string, ExecutionReturnValidationEvidence>
  >;
  reviewTargets: Readonly<Record<string, ReviewValidationTarget>>;
}

export interface ValidatedDecisionLedgerChain {
  batchId: string;
  pointerId: string | null;
  rootDecisionId: string;
  tipDecisionId: string;
  orderedDecisionIds: readonly string[];
}

export interface ExpectedProofPointerCoverage {
  pointerId: string;
  positiveCaseIds: readonly string[];
  hostileNegativeCaseIds: readonly string[];
  unrelatedCaseIds: readonly string[];
  parentChildCaseIds: readonly string[];
}

export interface ExpectedProofArtifactReference {
  kind: string;
  reference: string;
  hash: Sha256Hash;
}

export type LocalProofArtifactResolver = (
  reference: Readonly<ExpectedProofArtifactReference>,
) => Promise<Sha256Hash | null> | Sha256Hash | null;

export interface LocalAcceptanceProofValidationInput {
  manifest: LocalAcceptanceProofManifest;
  request: LocalAcceptanceRequest;
  expectedBatchId: string;
  expectedRequestHash: Sha256Hash;
  expectedReviewPackHash: Sha256Hash;
  expectedPointerCoverage: readonly ExpectedProofPointerCoverage[];
  expectedArtifactReferences: readonly ExpectedProofArtifactReference[];
  resolveArtifact: LocalProofArtifactResolver;
}

const REQUIRED_EXECUTION_RETURN_FIELDS = [
  "changedPaths",
  "diffHash",
  "artifactHashes",
  "commandResults",
  "scopeViolation",
  "escalationType",
  "uncertainty",
  "executionResultHash",
  "completionStatus",
] as const;

const LEGAL_LEDGER_TRANSITIONS: Readonly<
  Record<DecisionLedgerEntry["status"], readonly DecisionLedgerEntry["status"][]>
> = {
  planned: ["dispatched", "blocked", "superseded"],
  dispatched: ["returned", "blocked", "superseded"],
  returned: ["reviewed", "blocked", "superseded"],
  reviewed: ["complete", "blocked", "superseded"],
  blocked: ["planned", "superseded"],
  complete: ["superseded"],
  superseded: [],
};

export function validateExecutionReturnAgainstPacket(
  packet: ExecutionPacket,
  executionReturn: ExecutionReturn,
  evidence: ExecutionReturnValidationEvidence,
): void {
  assertExecutionPacket(packet);
  assertExecutionReturn(executionReturn);
  assertSha256Hash(evidence.observedPacketHash, "evidence.observedPacketHash");
  const observedExecutioner = assertExactRecord(
    evidence.observedExecutioner,
    ["runtime", "modelId", "reasoning"],
    "evidence.observedExecutioner",
  );
  for (const field of ["runtime", "modelId", "reasoning"] as const) {
    assertNonEmptyString(
      observedExecutioner[field],
      `evidence.observedExecutioner.${field}`,
    );
  }
  assertGitSha(evidence.observedBaseCommitSha, "evidence.observedBaseCommitSha");
  assertStringArray(evidence.observedChangedPaths, "evidence.observedChangedPaths");
  assertSha256Hash(evidence.observedDiffHash, "evidence.observedDiffHash");
  assertHashMap(evidence.observedArtifactHashes, "evidence.observedArtifactHashes");
  assertArray(
    evidence.observedCommandResults,
    "evidence.observedCommandResults",
  ).forEach((result, index) => {
    const commandResult = assertExactRecord(
      result,
      ["command", "exitCode", "resultHash", "ignoredLogReference"],
      `evidence.observedCommandResults[${index}]`,
    );
    assertNonEmptyString(
      commandResult.command,
      `evidence.observedCommandResults[${index}].command`,
    );
    assertInteger(
      commandResult.exitCode,
      `evidence.observedCommandResults[${index}].exitCode`,
    );
    assertSha256Hash(
      commandResult.resultHash,
      `evidence.observedCommandResults[${index}].resultHash`,
    );
    assertNullableString(
      commandResult.ignoredLogReference,
      `evidence.observedCommandResults[${index}].ignoredLogReference`,
    );
  });
  assertSha256Hash(
    evidence.observedExecutionResultHash,
    "evidence.observedExecutionResultHash",
  );
  if (!Array.isArray(evidence.forbiddenPaths)) {
    throw new Error("evidence.forbiddenPaths must be an array");
  }
  const forbiddenPaths = [...evidence.forbiddenPaths];
  forbiddenPaths.forEach((path, index) =>
    assertRepositoryPathScope(path, `evidence.forbiddenPaths[${index}]`),
  );
  assertNoDuplicates(forbiddenPaths, "evidence.forbiddenPaths");

  if (packet.status !== "dispatched") {
    throw new Error("execution return requires a dispatched packet");
  }
  if (executionReturn.packetId !== packet.packetId) {
    throw new Error("execution return packetId does not match packet");
  }
  if (executionReturn.packetHashObserved !== packet.artifactHash) {
    throw new Error("execution return packet hash does not match packet");
  }
  if (executionReturn.packetHashObserved !== evidence.observedPacketHash) {
    throw new Error("execution return packet hash does not match observed dispatch");
  }
  if (executionReturn.baseCommitShaObserved !== packet.baseCommitSha) {
    throw new Error("execution return base commit does not match packet");
  }
  if (executionReturn.baseCommitShaObserved !== evidence.observedBaseCommitSha) {
    throw new Error("execution return base commit does not match observed checkout");
  }
  if (
    executionReturn.actualExecutioner.modelId !==
      packet.requiredExecutioner.modelId ||
    executionReturn.actualExecutioner.reasoning !==
      packet.requiredExecutioner.reasoning
  ) {
    throw new Error("execution return model or reasoning does not match packet");
  }
  if (executionReturn.actualExecutioner.runtime !== packet.dispatcher.runtime) {
    throw new Error("execution return runtime does not match packet dispatcher");
  }
  assertCanonicalValueEqual(
    executionReturn.actualExecutioner,
    evidence.observedExecutioner,
    "execution return executioner metadata does not match observed dispatch",
  );

  assertNoDuplicates(packet.requiredReturnFields, "packet.requiredReturnFields");
  for (const field of REQUIRED_EXECUTION_RETURN_FIELDS) {
    if (!packet.requiredReturnFields.includes(field)) {
      throw new Error(`packet requiredReturnFields is incomplete: missing ${field}`);
    }
  }
  for (const field of packet.requiredReturnFields) {
    if (!Object.prototype.hasOwnProperty.call(executionReturn, field)) {
      throw new Error(`execution return is missing required field ${field}`);
    }
  }

  packet.allowedPaths.forEach((path, index) =>
    assertRepositoryPathScope(path, `packet.allowedPaths[${index}]`),
  );
  assertNoDuplicates(packet.allowedPaths, "packet.allowedPaths");
  executionReturn.changedPaths.forEach((path, index) => {
    assertRepositoryFilePath(path, `executionReturn.changedPaths[${index}]`);
    if (!packet.allowedPaths.some((scope) => repositoryPathMatchesScope(path, scope))) {
      throw new Error(`changed path is outside packet allowedPaths: ${path}`);
    }
    if (forbiddenPaths.some((scope) => repositoryPathMatchesScope(path, scope))) {
      throw new Error(`changed path is forbidden by validation evidence: ${path}`);
    }
  });
  assertNoDuplicates(executionReturn.changedPaths, "executionReturn.changedPaths");
  evidence.observedChangedPaths.forEach((path, index) =>
    assertRepositoryFilePath(path, `evidence.observedChangedPaths[${index}]`),
  );
  assertNoDuplicates(evidence.observedChangedPaths, "evidence.observedChangedPaths");
  assertCanonicalValueEqual(
    [...executionReturn.changedPaths].sort(compareCodePoints),
    [...evidence.observedChangedPaths].sort(compareCodePoints),
    "execution return changed paths do not match the observed diff",
  );

  if (executionReturn.diffHash !== evidence.observedDiffHash) {
    throw new Error("execution return diff hash does not match observed diff");
  }
  assertCanonicalValueEqual(
    executionReturn.artifactHashes,
    evidence.observedArtifactHashes,
    "execution return artifact hashes do not match observed artifacts",
  );
  assertCanonicalValueEqual(
    executionReturn.commandResults,
    evidence.observedCommandResults,
    "execution return command results do not match observed commands",
  );
  const recomputedExecutionResultHash = computeExecutionResultHash(executionReturn);
  if (executionReturn.executionResultHash !== recomputedExecutionResultHash) {
    throw new Error("execution return executionResultHash is not canonical");
  }
  if (evidence.observedExecutionResultHash !== recomputedExecutionResultHash) {
    throw new Error("execution return result hash does not match observed execution");
  }
  const hasEmptyDiff = executionReturn.diffHash === EMPTY_DIFF_SHA256;
  if ((executionReturn.changedPaths.length === 0) !== hasEmptyDiff) {
    throw new Error("execution return changedPaths and diff hash disagree");
  }

  const commandResults = executionReturn.commandResults;
  if (commandResults.length > packet.commands.length) {
    throw new Error("execution return has more command results than packet commands");
  }
  commandResults.forEach((result, index) => {
    if (result.command !== packet.commands[index]?.command) {
      throw new Error(`execution return command ${index} does not match packet order`);
    }
  });

  switch (executionReturn.completionStatus) {
    case "completed":
      if (executionReturn.scopeViolation || executionReturn.escalationType !== null) {
        throw new Error("completed execution return cannot report escalation or scope violation");
      }
      if (executionReturn.uncertainty.length !== 0) {
        throw new Error("completed execution return cannot retain unresolved uncertainty");
      }
      assertCompleteCommandResults(packet, executionReturn);
      break;
    case "failed":
      if (executionReturn.scopeViolation || executionReturn.escalationType !== null) {
        throw new Error("failed execution return has inconsistent escalation state");
      }
      if (commandResults.length !== packet.commands.length) {
        throw new Error("failed execution return must report every packet command");
      }
      break;
    case "escalated":
      if (
        executionReturn.scopeViolation ||
        !["ambiguous", "blocked"].includes(executionReturn.escalationType ?? "")
      ) {
        throw new Error("escalated execution return has inconsistent escalation state");
      }
      if (executionReturn.escalationType === "ambiguous") {
        assertZeroDiffEscalation(executionReturn, "ambiguous");
      }
      break;
    case "scope_blocked":
      if (
        !executionReturn.scopeViolation ||
        executionReturn.escalationType !== "scope_blocked"
      ) {
        throw new Error("scope-blocked execution return has inconsistent escalation state");
      }
      assertZeroDiffEscalation(executionReturn, "scope-blocked");
      break;
  }
}

export function computeExecutionResultHash(
  executionReturn: Omit<ExecutionReturn, "artifactHash" | "executionResultHash"> &
    Partial<Pick<ExecutionReturn, "artifactHash" | "executionResultHash">>,
): Sha256Hash {
  return hashInsideCategoryEvidenceValue("inside-category-execution-result-v1", {
    returnId: executionReturn.returnId,
    packetId: executionReturn.packetId,
    packetHashObserved: executionReturn.packetHashObserved,
    actualExecutioner: executionReturn.actualExecutioner,
    baseCommitShaObserved: executionReturn.baseCommitShaObserved,
    changedPaths: executionReturn.changedPaths,
    diffHash: executionReturn.diffHash,
    artifactHashes: executionReturn.artifactHashes,
    commandResults: executionReturn.commandResults,
    scopeViolation: executionReturn.scopeViolation,
    escalationType: executionReturn.escalationType,
    uncertainty: executionReturn.uncertainty,
    completionStatus: executionReturn.completionStatus,
  });
}

export function validateReviewVerdictAgainstTarget(
  review: ReviewVerdict,
  target: ReviewValidationTarget,
): void {
  assertReviewVerdict(review);
  assertIdentifier(target.batchId, "review target batchId");
  assertGitSha(target.commitSha, "review target commitSha");
  assertHashMap(target.artifactHashes, "review target artifactHashes");
  if (Object.keys(target.artifactHashes).length === 0) {
    throw new Error("review target artifactHashes must not be empty");
  }
  if (review.batchId !== target.batchId) {
    throw new Error("review batch does not match target");
  }
  if (review.reviewedCommitSha !== target.commitSha) {
    throw new Error("review commit does not match target");
  }
  assertCanonicalValueEqual(
    review.reviewedArtifactHashes,
    target.artifactHashes,
    "review artifact hashes do not match target",
  );
  if (review.verdict === "approved" && review.findings.length !== 0) {
    throw new Error("approved review cannot contain findings");
  }
  if (review.verdict === "changes_required" && review.findings.length === 0) {
    throw new Error("changes-required review must contain a finding");
  }
}

export function validateDecisionLedgerChain(
  input: DecisionLedgerChainValidationInput,
): ValidatedDecisionLedgerChain {
  if (input.entries.length === 0) {
    throw new Error("decision ledger chain must not be empty");
  }
  input.entries.forEach(assertDecisionLedgerEntry);
  input.packets.forEach(assertExecutionPacket);
  input.returns.forEach(assertExecutionReturn);
  input.reviews.forEach(assertReviewVerdict);

  const entriesById = mapArtifactsById(
    input.entries,
    (entry) => entry.decisionId,
    "decision ledger entry",
  );
  const packetsById = mapArtifactsById(
    input.packets,
    (packet) => packet.packetId,
    "execution packet",
  );
  const returnsById = mapArtifactsById(
    input.returns,
    (executionReturn) => executionReturn.returnId,
    "execution return",
  );
  const reviewsById = mapArtifactsById(
    input.reviews,
    (review) => review.reviewId,
    "review",
  );
  const returnsByPacketId = new Map<string, ExecutionReturn>();
  for (const executionReturn of input.returns) {
    if (returnsByPacketId.has(executionReturn.packetId)) {
      throw new Error(`multiple execution returns reference packet ${executionReturn.packetId}`);
    }
    returnsByPacketId.set(executionReturn.packetId, executionReturn);
  }

  const roots = input.entries.filter((entry) => entry.parentDecisionId === null);
  if (roots.length !== 1) {
    throw new Error(`decision ledger must have exactly one root; found ${roots.length}`);
  }
  const root = roots[0];
  const expectedScope = decisionLedgerScope(root);
  const childByParent = new Map<string, DecisionLedgerEntry>();
  for (const entry of input.entries) {
    if (decisionLedgerScope(entry) !== expectedScope) {
      throw new Error(`decision ledger scope changed at ${entry.decisionId}`);
    }
    if (entry.parentDecisionId === null) {
      continue;
    }
    const parent = entriesById.get(entry.parentDecisionId);
    if (!parent) {
      throw new Error(
        `decision ledger parent ${entry.parentDecisionId} is missing for ${entry.decisionId}`,
      );
    }
    if (childByParent.has(parent.decisionId)) {
      throw new Error(`decision ledger fork at ${parent.decisionId}`);
    }
    if (parseIsoDate(entry.createdAt, `${entry.decisionId}.createdAt`) <= parseIsoDate(parent.createdAt, `${parent.decisionId}.createdAt`)) {
      throw new Error(`decision ledger timestamp is not newer at ${entry.decisionId}`);
    }
    if (!LEGAL_LEDGER_TRANSITIONS[parent.status].includes(entry.status)) {
      throw new Error(
        `illegal decision ledger transition ${parent.status} -> ${entry.status}`,
      );
    }
    childByParent.set(parent.decisionId, entry);
  }

  const ordered: DecisionLedgerEntry[] = [];
  const visited = new Set<string>();
  let cursor: DecisionLedgerEntry | undefined = root;
  while (cursor) {
    if (visited.has(cursor.decisionId)) {
      throw new Error(`decision ledger cycle contains ${cursor.decisionId}`);
    }
    visited.add(cursor.decisionId);
    ordered.push(cursor);
    cursor = childByParent.get(cursor.decisionId);
  }
  if (ordered.length !== input.entries.length) {
    throw new Error("decision ledger is disconnected");
  }

  const referencedPacketIds = new Set<string>();
  const referencedReturnIds = new Set<string>();
  const referencedReviewIds = new Set<string>();
  const entryIndex = new Map(
    ordered.map((entry, index) => [entry.decisionId, index] as const),
  );
  for (const entry of ordered) {
    validateLedgerArtifactReferences({
      entry,
      entriesById,
      entryIndex,
      packetsById,
      returnsByPacketId,
      reviewsById,
      referencedPacketIds,
      referencedReturnIds,
      referencedReviewIds,
    });
  }

  assertExactIdSet(referencedPacketIds, packetsById.keys(), "decision ledger packets");
  assertExactIdSet(referencedReturnIds, returnsById.keys(), "decision ledger returns");
  assertExactIdSet(referencedReviewIds, reviewsById.keys(), "decision ledger reviews");
  assertExactIdSet(
    returnsById.keys(),
    Object.keys(input.executionEvidence),
    "execution evidence",
  );
  assertExactIdSet(
    reviewsById.keys(),
    Object.keys(input.reviewTargets),
    "review targets",
  );

  for (const executionReturn of input.returns) {
    const packet = packetsById.get(executionReturn.packetId);
    if (!packet) {
      throw new Error(`execution return references missing packet ${executionReturn.packetId}`);
    }
    validateExecutionReturnAgainstPacket(
      packet,
      executionReturn,
      input.executionEvidence[executionReturn.returnId],
    );
  }
  for (const review of input.reviews) {
    validateReviewVerdictAgainstTarget(review, input.reviewTargets[review.reviewId]);
    if (review.supersedes !== null) {
      const parent = reviewsById.get(review.supersedes);
      if (!parent) {
        throw new Error(`review supersession parent ${review.supersedes} is missing`);
      }
      assertCanonicalValueEqual(
        review.reviewedArtifactHashes,
        parent.reviewedArtifactHashes,
        "superseding review changed target artifacts",
      );
      if (review.reviewedCommitSha !== parent.reviewedCommitSha) {
        throw new Error("superseding review changed target commit");
      }
    }
  }
  const reviewSuccessors = validateSupersessionChain(input.reviews, {
    id: (review) => review.reviewId,
    scope: reviewTargetScope,
  });
  const globallySupersededReviewIds = new Set(Object.keys(reviewSuccessors));

  for (const entry of ordered) {
    if (entry.status !== "complete") {
      continue;
    }
    if (entry.plannerVerdict !== "approved") {
      throw new Error("complete decision ledger entry requires approved planner verdict");
    }
    if (!(["approved", "not_applicable"] as const).includes(entry.semanticDecision.status as "approved" | "not_applicable")) {
      throw new Error("complete decision ledger entry has unresolved semantic decision");
    }
    const referencedReviewScopes = new Set(
      entry.reviewIds.map((id) => reviewTargetScope(reviewsById.get(id)!)),
    );
    const effectiveReviews = input.reviews.filter(
      (review) =>
        referencedReviewScopes.has(reviewTargetScope(review)) &&
        !globallySupersededReviewIds.has(review.reviewId),
    );
    assertExactIdSet(
      effectiveReviews.map((review) => review.reviewId),
      entry.reviewIds,
      "complete decision ledger effective review tips",
    );
    if (
      effectiveReviews.length === 0 ||
      effectiveReviews.some(
        (review) =>
          review.verdict !== "approved" ||
          review.findings.length !== 0,
      )
    ) {
      throw new Error("complete decision ledger entry requires effective approved review");
    }
  }

  for (let index = 0; index < ordered.length; index += 1) {
    const entry = ordered[index];
    const expectedPredecessorHash = ordered[index - 1]?.artifactHash ?? null;
    if (entry.supersedes !== expectedPredecessorHash) {
      throw new Error(
        `decision ledger supersedes hash does not bind its parent at ${entry.decisionId}`,
      );
    }
  }

  return Object.freeze({
    batchId: root.batchId,
    pointerId: root.pointerId,
    rootDecisionId: root.decisionId,
    tipDecisionId: ordered[ordered.length - 1].decisionId,
    orderedDecisionIds: Object.freeze(ordered.map((entry) => entry.decisionId)),
  });
}

export async function validateLocalAcceptanceProofManifest(
  input: LocalAcceptanceProofValidationInput,
): Promise<void> {
  assertLocalAcceptanceProofManifest(input.manifest);
  assertLocalAcceptanceRequest(input.request);
  assertIdentifier(input.expectedBatchId, "expectedBatchId");
  assertSha256Hash(input.expectedRequestHash, "expectedRequestHash");
  assertSha256Hash(input.expectedReviewPackHash, "expectedReviewPackHash");
  if (typeof input.resolveArtifact !== "function") {
    throw new Error("resolveArtifact must be a function");
  }

  const { manifest, request } = input;
  if (request.artifactHash !== input.expectedRequestHash) {
    throw new Error("local acceptance request hash does not match expected request");
  }
  if (manifest.batchId !== input.expectedBatchId || request.batchId !== input.expectedBatchId) {
    throw new Error("proof manifest or request batch does not match expected batch");
  }
  if (request.proofManifestHash !== manifest.artifactHash) {
    throw new Error("request proofManifestHash does not match proof manifest");
  }
  if (
    manifest.reviewPackHash !== input.expectedReviewPackHash ||
    request.reviewPackHash !== input.expectedReviewPackHash
  ) {
    throw new Error("proof manifest or request review-pack hash does not match expected hash");
  }
  assertCanonicalValueEqual(
    manifest.candidate,
    { commitSha: request.candidate.commitSha, treeSha: request.candidate.treeSha },
    "proof manifest candidate does not match request",
  );
  if (manifest.reviewedRuntime.environment !== request.localSurface.environment) {
    throw new Error("proof manifest reviewed runtime environment does not match request");
  }
  if (
    manifest.localDatabase.identityHash !== request.localDatabase.identityHash ||
    manifest.localDatabase.schemaVersion !== request.localDatabase.schemaVersion ||
    manifest.localDatabase.baselineHash !==
      request.localDatabase.baselineReferenceHash
  ) {
    throw new Error("proof manifest local database does not match request");
  }
  if (manifest.coverageResult !== "complete") {
    throw new Error("local acceptance requires complete proof coverage");
  }

  const expectedCoverage = normalizeProofCoverage(
    input.expectedPointerCoverage,
    "expectedPointerCoverage",
  );
  const actualCoverage = normalizeProofCoverage(
    manifest.pointerCoverage,
    "manifest.pointerCoverage",
  );
  assertCanonicalValueEqual(
    actualCoverage,
    expectedCoverage,
    "proof manifest pointer or case-class coverage is incomplete or extra",
  );
  const reviewedCaseIds = actualCoverage.flatMap((pointer) => [
    ...pointer.positiveCaseIds,
    ...pointer.hostileNegativeCaseIds,
    ...pointer.unrelatedCaseIds,
    ...pointer.parentChildCaseIds,
  ]);
  assertNoDuplicates(reviewedCaseIds, "proof manifest case IDs across classes");
  assertCanonicalValueEqual(
    [...request.reviewedCaseIds].sort(compareCodePoints),
    [...reviewedCaseIds].sort(compareCodePoints),
    "request reviewedCaseIds does not match proof coverage",
  );

  const expectedReferences = normalizeProofArtifactReferences(
    input.expectedArtifactReferences,
    "expectedArtifactReferences",
  );
  const actualReferences = normalizeProofArtifactReferences(
    manifest.artifactReferences,
    "manifest.artifactReferences",
  );
  if (expectedReferences.length === 0 || actualReferences.length === 0) {
    throw new Error("complete proof coverage requires at least one artifact reference");
  }
  assertCanonicalValueEqual(
    actualReferences,
    expectedReferences,
    "proof artifact references are missing or extra",
  );
  for (const reference of expectedReferences) {
    let observedHash: Sha256Hash | null;
    try {
      observedHash = await input.resolveArtifact(reference);
    } catch {
      throw new Error("proof artifact is unavailable");
    }
    if (observedHash === null) {
      throw new Error("proof artifact is unavailable");
    }
    assertSha256Hash(observedHash, "resolved proof artifact");
    if (observedHash !== reference.hash) {
      throw new Error("proof artifact hash mismatch");
    }
  }
}

function validateLedgerArtifactReferences(input: {
  entry: DecisionLedgerEntry;
  entriesById: ReadonlyMap<string, DecisionLedgerEntry>;
  entryIndex: ReadonlyMap<string, number>;
  packetsById: ReadonlyMap<string, ExecutionPacket>;
  returnsByPacketId: ReadonlyMap<string, ExecutionReturn>;
  reviewsById: ReadonlyMap<string, ReviewVerdict>;
  referencedPacketIds: Set<string>;
  referencedReturnIds: Set<string>;
  referencedReviewIds: Set<string>;
}): void {
  const { entry } = input;
  const requiresPacket = ["dispatched", "returned", "reviewed", "complete"].includes(
    entry.status,
  );
  const hasReturnReference = Object.keys(entry.inputHashes).some((key) =>
    key.startsWith("return:"),
  );
  const requiresReturn =
    ["returned", "reviewed", "complete"].includes(entry.status) ||
    entry.reviewIds.length > 0 ||
    hasReturnReference;
  const requiresReview = ["reviewed", "complete"].includes(entry.status);
  if (entry.status === "planned" && entry.packetId !== null) {
    throw new Error("planned decision ledger entry cannot reuse an execution packet");
  }
  if (requiresPacket && entry.packetId === null) {
    throw new Error(`${entry.status} decision ledger entry requires a packet`);
  }
  if (
    ["planned", "dispatched", "returned"].includes(entry.status) &&
    entry.reviewIds.length !== 0
  ) {
    throw new Error(`${entry.status} decision ledger entry cannot reference reviews`);
  }
  if (requiresReview && entry.reviewIds.length === 0) {
    throw new Error(`${entry.status} decision ledger entry requires a review`);
  }
  assertNoDuplicates(entry.reviewIds, `${entry.decisionId}.reviewIds`);
  const actualReservedReferences = Object.keys(entry.inputHashes).filter((key) =>
    /^(?:packet|return|review):/u.test(key),
  );

  if (entry.packetId === null) {
    if (entry.reviewIds.length !== 0 || actualReservedReferences.length !== 0) {
      throw new Error(
        `${entry.decisionId} has packet/return/review references without a packet`,
      );
    }
    return;
  }
  const packet = input.packetsById.get(entry.packetId);
  if (!packet) {
    throw new Error(`decision ledger references missing packet ${entry.packetId}`);
  }
  const packetParent = input.entriesById.get(packet.parentDecisionId);
  if (!packetParent) {
    throw new Error(`packet parent decision ${packet.parentDecisionId} is missing`);
  }
  if (
    (input.entryIndex.get(packetParent.decisionId) ?? Number.POSITIVE_INFINITY) >=
    (input.entryIndex.get(entry.decisionId) ?? -1)
  ) {
    throw new Error(`packet ${packet.packetId} does not descend from its parent decision`);
  }
  if (
    packet.batchId !== entry.batchId ||
    packet.pointerId !== entry.pointerId ||
    packet.baseCommitSha !== packetParent.baseCommitSha ||
    packet.worktree !== packetParent.worktree ||
    packet.branch !== packetParent.branch ||
    canonicalizeInsideCategoryEvidence(packet.dispatcher) !==
      canonicalizeInsideCategoryEvidence(packetParent.dispatcher)
  ) {
    throw new Error(`packet ${packet.packetId} does not match decision-ledger scope`);
  }
  if (
    entry.status === "dispatched" &&
    packet.parentDecisionId !== entry.parentDecisionId
  ) {
    throw new Error(
      `dispatched decision ${entry.decisionId} must use a packet created for its immediate planned parent`,
    );
  }
  if (entry.status === "dispatched" && packet.status !== "dispatched") {
    throw new Error(
      `dispatched decision ${entry.decisionId} requires a dispatched execution packet`,
    );
  }
  const immediateParent =
    entry.parentDecisionId === null
      ? undefined
      : input.entriesById.get(entry.parentDecisionId);
  if (
    ["returned", "reviewed", "complete", "blocked", "superseded"].includes(entry.status) &&
    immediateParent?.packetId !== entry.packetId
  ) {
    throw new Error(
      `${entry.status} decision ${entry.decisionId} must continue its immediate parent's execution attempt`,
    );
  }
  if (
    canonicalizeInsideCategoryEvidence(entry.semanticDecision) !==
    canonicalizeInsideCategoryEvidence(packetParent.semanticDecision)
  ) {
    throw new Error(
      `packet-bearing decision ${entry.decisionId} changed its semantic authorization`,
    );
  }
  const expectedSemanticClause =
    packetParent.semanticDecision.status === "approved"
      ? {
          reference: packetParent.semanticDecision.reference,
          hash: packetParent.semanticDecision.referenceHash,
        }
      : packetParent.semanticDecision.status === "not_applicable"
        ? null
        : undefined;
  if (expectedSemanticClause === undefined) {
    throw new Error(
      `packet ${packet.packetId} cannot execute without approved or not_applicable semantic authorization`,
    );
  }
  assertCanonicalValueEqual(
    packet.semanticClause,
    expectedSemanticClause,
    `packet ${packet.packetId} semantic clause does not match its parent decision`,
  );
  const packetCreatedAt = parseIsoDate(packet.createdAt, `${packet.packetId}.createdAt`);
  if (
    packetCreatedAt <
      parseIsoDate(packetParent.createdAt, `${packetParent.decisionId}.createdAt`) ||
    packetCreatedAt > parseIsoDate(entry.createdAt, `${entry.decisionId}.createdAt`)
  ) {
    throw new Error(`packet ${packet.packetId} is outside its ledger attempt chronology`);
  }
  assertLedgerHashReference(entry, `packet:${packet.packetId}`, packet.artifactHash);
  input.referencedPacketIds.add(packet.packetId);
  const expectedReservedReferences = [`packet:${packet.packetId}`];

  const executionReturn = input.returnsByPacketId.get(packet.packetId);
  if (requiresReturn && !executionReturn) {
    throw new Error(`${entry.status} decision ledger entry requires an execution return`);
  }
  if (executionReturn && requiresReturn) {
    const returnCreatedAt = parseIsoDate(
      executionReturn.createdAt,
      `${executionReturn.returnId}.createdAt`,
    );
    if (
      returnCreatedAt < packetCreatedAt ||
      returnCreatedAt > parseIsoDate(entry.createdAt, `${entry.decisionId}.createdAt`)
    ) {
      throw new Error(
        `execution return ${executionReturn.returnId} is outside its ledger attempt chronology`,
      );
    }
    assertLedgerHashReference(
      entry,
      `return:${executionReturn.returnId}`,
      executionReturn.artifactHash,
    );
    input.referencedReturnIds.add(executionReturn.returnId);
    expectedReservedReferences.push(`return:${executionReturn.returnId}`);
  }

  for (const reviewId of entry.reviewIds) {
    const review = input.reviewsById.get(reviewId);
    if (!review) {
      throw new Error(`decision ledger references missing review ${reviewId}`);
    }
    if (review.batchId !== entry.batchId) {
      throw new Error(`review ${reviewId} does not match decision-ledger batch`);
    }
    if (!executionReturn) {
      throw new Error(`review ${reviewId} has no execution return target`);
    }
    const reviewCreatedAt = parseIsoDate(review.createdAt, `${reviewId}.createdAt`);
    const returnCreatedAt = parseIsoDate(
      executionReturn.createdAt,
      `${executionReturn.returnId}.createdAt`,
    );
    if (
      reviewCreatedAt < returnCreatedAt ||
      reviewCreatedAt > parseIsoDate(entry.createdAt, `${entry.decisionId}.createdAt`)
    ) {
      throw new Error(`review ${reviewId} is outside its ledger attempt chronology`);
    }
    assertLedgerHashReference(entry, `review:${reviewId}`, review.artifactHash);
    input.referencedReviewIds.add(reviewId);
    expectedReservedReferences.push(`review:${reviewId}`);
    if (
      review.reviewedArtifactHashes[`packet:${packet.packetId}`] !==
        packet.artifactHash ||
      review.reviewedArtifactHashes[`return:${executionReturn.returnId}`] !==
        executionReturn.artifactHash
    ) {
      throw new Error(`review ${reviewId} is not bound to the packet and return`);
    }
  }
  assertExactIdSet(
    expectedReservedReferences,
    actualReservedReferences,
    `${entry.decisionId} reserved artifact references`,
  );
}

function assertLedgerHashReference(
  entry: DecisionLedgerEntry,
  key: string,
  expectedHash: Sha256Hash,
): void {
  if (entry.inputHashes[key] !== expectedHash) {
    throw new Error(`${entry.decisionId} has missing or incorrect ${key} hash reference`);
  }
}

function assertCompleteCommandResults(
  packet: ExecutionPacket,
  executionReturn: ExecutionReturn,
): void {
  if (executionReturn.commandResults.length !== packet.commands.length) {
    throw new Error("completed execution return must report every packet command");
  }
  executionReturn.commandResults.forEach((result, index) => {
    if (result.exitCode !== packet.commands[index].expectedExitCode) {
      throw new Error(`execution return command ${index} exit code does not match packet`);
    }
  });
}

function assertZeroDiffEscalation(
  executionReturn: ExecutionReturn,
  kind: string,
): void {
  if (
    executionReturn.changedPaths.length !== 0 ||
    executionReturn.diffHash !== EMPTY_DIFF_SHA256 ||
    executionReturn.commandResults.length !== 0
  ) {
    throw new Error(`${kind} execution return must preserve a zero diff`);
  }
}

function mapArtifactsById<T>(
  values: readonly T[],
  id: (value: T) => string,
  path: string,
): Map<string, T> {
  const result = new Map<string, T>();
  for (const value of values) {
    const artifactId = id(value);
    if (result.has(artifactId)) {
      throw new Error(`duplicate ${path} id: ${artifactId}`);
    }
    result.set(artifactId, value);
  }
  return result;
}

function assertExactIdSet(
  expected: Iterable<string>,
  actual: Iterable<string>,
  path: string,
): void {
  const expectedIds = [...expected].sort(compareCodePoints);
  const actualIds = [...actual].sort(compareCodePoints);
  assertCanonicalValueEqual(actualIds, expectedIds, `${path} are missing or extra`);
}

function decisionLedgerScope(entry: DecisionLedgerEntry): string {
  return canonicalizeInsideCategoryEvidence({
    batchId: entry.batchId,
    pointerId: entry.pointerId,
    baseCommitSha: entry.baseCommitSha,
    worktree: entry.worktree,
    branch: entry.branch,
    dispatcher: entry.dispatcher,
  });
}

function reviewTargetScope(review: ReviewVerdict): string {
  return `${review.batchId}\0${review.reviewedCommitSha}\0${canonicalizeInsideCategoryEvidence(review.reviewedArtifactHashes)}`;
}

function assertRepositoryPathScope(value: string, path: string): void {
  assertNonEmptyString(value, path);
  const withoutTrailingSlash = value.endsWith("/") ? value.slice(0, -1) : value;
  assertRepositoryFilePath(withoutTrailingSlash, path);
}

function assertRepositoryFilePath(value: string, path: string): void {
  assertNonEmptyString(value, path);
  if (
    value !== value.trim() ||
    value.startsWith("/") ||
    value.startsWith("./") ||
    value.endsWith("/") ||
    value.includes("\\") ||
    value.includes("\0") ||
    value.split("/").some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`${path} must be a normalized repository-relative path`);
  }
}

function assertSafeEvidenceReference(
  value: unknown,
  path: string,
  kind: "git_ref" | "object_store" | "human-envelope",
): void {
  assertNonEmptyString(value, path);
  const pattern =
    kind === "git_ref"
      ? /^refs\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*(?:\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)*$/u
      : kind === "object_store"
        ? /^generated\/inside-category-semantic-v2\/(?:local|production)\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*(?:\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)*$/u
        : /^human-envelope:[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*(?::[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)*$/u;
  if (
    value !== value.trim() ||
    /session|uuid/iu.test(value) ||
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/iu.test(value) ||
    !pattern.test(value)
  ) {
    throw new Error(`${path} must be a non-secret logical reference`);
  }
}

function assertPermanentProofArtifactReference(value: unknown, path: string): void {
  assertNonEmptyString(value, path);
  assertRepositoryFilePath(value, path);
  if (
    !/^generated\/inside-category-semantic-v2\/(?:local|production)\/[A-Za-z0-9._/-]+$/u.test(
      value,
    ) ||
    value.includes("://") ||
    value.includes("?") ||
    value.includes("#")
  ) {
    throw new Error(
      `${path} must be a non-secret path under an ignored Inside Category proof root`,
    );
  }
}

function repositoryPathMatchesScope(path: string, scope: string): boolean {
  if (scope.endsWith("/")) {
    return path.startsWith(scope);
  }
  return path === scope;
}

function normalizeProofCoverage(
  coverage: readonly ExpectedProofPointerCoverage[],
  path: string,
): Array<{
  pointerId: string;
  positiveCaseIds: string[];
  hostileNegativeCaseIds: string[];
  unrelatedCaseIds: string[];
  parentChildCaseIds: string[];
}> {
  if (!Array.isArray(coverage) || coverage.length === 0) {
    throw new Error(`${path} must contain every expected pointer`);
  }
  const normalized = coverage.map((pointer, pointerIndex) => {
    assertIdentifier(pointer.pointerId, `${path}[${pointerIndex}].pointerId`);
    const result = {
      pointerId: pointer.pointerId,
      positiveCaseIds: normalizeProofCaseIds(
        pointer.positiveCaseIds,
        `${path}[${pointerIndex}].positiveCaseIds`,
      ),
      hostileNegativeCaseIds: normalizeProofCaseIds(
        pointer.hostileNegativeCaseIds,
        `${path}[${pointerIndex}].hostileNegativeCaseIds`,
      ),
      unrelatedCaseIds: normalizeProofCaseIds(
        pointer.unrelatedCaseIds,
        `${path}[${pointerIndex}].unrelatedCaseIds`,
      ),
      parentChildCaseIds: normalizeProofCaseIds(
        pointer.parentChildCaseIds,
        `${path}[${pointerIndex}].parentChildCaseIds`,
      ),
    };
    const allCaseIds = [
      ...result.positiveCaseIds,
      ...result.hostileNegativeCaseIds,
      ...result.unrelatedCaseIds,
      ...result.parentChildCaseIds,
    ];
    assertNoDuplicates(allCaseIds, `${path}[${pointerIndex}] case IDs across classes`);
    return result;
  });
  assertNoDuplicates(
    normalized.map((pointer) => pointer.pointerId),
    `${path}.pointerId`,
  );
  return normalized.sort((left, right) => compareCodePoints(left.pointerId, right.pointerId));
}

function normalizeProofCaseIds(values: readonly string[], path: string): string[] {
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error(`${path} must not be empty`);
  }
  values.forEach((value, index) => assertNonEmptyString(value, `${path}[${index}]`));
  assertNoDuplicates(values, path);
  return [...values].sort(compareCodePoints);
}

function normalizeProofArtifactReferences(
  references: readonly ExpectedProofArtifactReference[],
  path: string,
): ExpectedProofArtifactReference[] {
  if (!Array.isArray(references)) {
    throw new Error(`${path} must be an array`);
  }
  const normalized = references.map((reference, index) => {
    assertNonEmptyString(reference.kind, `${path}[${index}].kind`);
    assertPermanentProofArtifactReference(
      reference.reference,
      `${path}[${index}].reference`,
    );
    assertSha256Hash(reference.hash, `${path}[${index}].hash`);
    return {
      kind: reference.kind,
      reference: reference.reference,
      hash: reference.hash,
    };
  });
  assertNoDuplicates(
    normalized.map((reference) => `${reference.kind}\0${reference.reference}`),
    path,
  );
  return normalized.sort((left, right) =>
    compareCodePoints(
      `${left.kind}\0${left.reference}`,
      `${right.kind}\0${right.reference}`,
    ),
  );
}

function assertCanonicalValueEqual(
  actual: unknown,
  expected: unknown,
  message: string,
): void {
  if (
    canonicalizeInsideCategoryEvidence(actual) !==
    canonicalizeInsideCategoryEvidence(expected)
  ) {
    throw new Error(message);
  }
}

function canonicalJson(value: unknown, path: string, stack: Set<object>): string {
  if (value === null) {
    return "null";
  }
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) {
        throw new Error(`${path} contains a non-finite number`);
      }
      return JSON.stringify(value);
    case "object": {
      if (stack.has(value)) {
        throw new Error(`${path} contains a circular reference`);
      }
      stack.add(value);
      try {
        if (Array.isArray(value)) {
          const enumerableKeys = Object.keys(value);
          const expectedKeys = Array.from({ length: value.length }, (_, index) =>
            String(index),
          );
          const expectedKeySet = new Set(expectedKeys);
          if (
            enumerableKeys.length !== expectedKeys.length ||
            enumerableKeys.some((key, index) => key !== expectedKeys[index]) ||
            Reflect.ownKeys(value).some(
              (key) =>
                key !== "length" &&
                (typeof key !== "string" || !expectedKeySet.has(key)),
            )
          ) {
            throw new Error(`${path} contains a sparse or decorated array`);
          }
          return `[${value
            .map((item, index) => canonicalJson(item, `${path}[${index}]`, stack))
            .join(",")}]`;
        }
        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
          throw new Error(`${path} contains a non-plain object`);
        }
        const record = value as Record<string, unknown>;
        const ownKeys = Reflect.ownKeys(record);
        if (
          ownKeys.some((key) => typeof key !== "string") ||
          ownKeys.some((key) => {
            const descriptor = Object.getOwnPropertyDescriptor(record, key);
            return !descriptor?.enumerable || descriptor.get !== undefined || descriptor.set !== undefined;
          })
        ) {
          throw new Error(`${path} contains properties that JSON cannot preserve`);
        }
        const keys = Object.keys(record).sort(compareCodePoints);
        return `{${keys
          .map(
            (key) =>
              `${JSON.stringify(key)}:${canonicalJson(record[key], `${path}.${key}`, stack)}`,
          )
          .join(",")}}`;
      } finally {
        stack.delete(value);
      }
    }
    default:
      throw new Error(`${path} contains non-JSON value type ${typeof value}`);
  }
}

function compareCodePoints(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function sha256(value: string): Sha256Hash {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex")}`;
}

function sha256Bytes(value: Uint8Array): Sha256Hash {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function assertArtifactBase(
  value: unknown,
  artifactKind: string,
  additionalKeys: readonly string[],
): Record<string, unknown> {
  const record = assertExactRecord(
    value,
    [
      "artifactKind",
      "artifactVersion",
      "artifactHash",
      "createdAt",
      "supersedes",
      ...additionalKeys,
    ],
    artifactKind,
  );
  assertLiteral(record.artifactKind, artifactKind, "artifactKind");
  assertLiteral(record.artifactVersion, INSIDE_CATEGORY_EVIDENCE_VERSION, "artifactVersion");
  assertSha256Hash(record.artifactHash, "artifactHash");
  assertIsoDate(record.createdAt, "createdAt");
  assertNullableIdentifier(record.supersedes, "supersedes");
  return record;
}

function assertArtifactHash(record: Record<string, unknown>): void {
  const expectedHash = computeInsideCategoryArtifactHash(record);
  if (record.artifactHash !== expectedHash) {
    throw new Error(
      `artifactHash mismatch: expected ${expectedHash}, received ${String(record.artifactHash)}`,
    );
  }
}

function assertEvidenceInventoryCounts(value: unknown, path: string): void {
  const counts = assertExactRecord(value, ["v1", "v2", "quarantined", "unrelated"], path);
  for (const field of ["v1", "v2", "quarantined", "unrelated"] as const) {
    assertNonNegativeInteger(counts[field], `${path}.${field}`);
  }
}

function assertHumanDecisionSubject(value: unknown, path: string): void {
  const subject = assertExactRecord(value, ["kind", "id", "hash"], path);
  assertIdentifier(subject.kind, `${path}.kind`);
  assertIdentifier(subject.id, `${path}.id`);
  assertSha256Hash(subject.hash, `${path}.hash`);
}

function assertTrustedApprover(value: unknown, path: string): void {
  const item = assertExactRecord(
    value,
    [
      "actorType",
      "actorId",
      "principal",
      "githubKeyId",
      "fingerprint",
      "namespace",
      "publicKey",
    ],
    path,
  );
  assertLiteral(item.actorType, "human", `${path}.actorType`);
  assertIdentifier(item.actorId, `${path}.actorId`);
  assertSafeSshToken(item.principal, `${path}.principal`);
  assertPositiveInteger(item.githubKeyId, `${path}.githubKeyId`);
  assertSshFingerprint(item.fingerprint, `${path}.fingerprint`);
  assertSafeSshToken(item.namespace, `${path}.namespace`);
  assertOpenSshEd25519PublicKey(item.publicKey, `${path}.publicKey`);
  if (fingerprintOpenSshPublicKey(item.publicKey as string) !== item.fingerprint) {
    throw new Error(`${path}.fingerprint does not match publicKey`);
  }
}

function assertHashMap(value: unknown, path: string): void {
  const record = assertRecord(value, path);
  for (const [key, hash] of Object.entries(record)) {
    assertNonEmptyString(key, `${path} key`);
    assertSha256Hash(hash, `${path}.${key}`);
  }
}

function assertStringPair(
  value: unknown,
  keys: readonly [string, string],
  path: string,
): void {
  const record = assertExactRecord(value, keys, path);
  assertNonEmptyString(record[keys[0]], `${path}.${keys[0]}`);
  assertNonEmptyString(record[keys[1]], `${path}.${keys[1]}`);
}

function assertExactRecord(
  value: unknown,
  keys: readonly string[],
  path: string,
): Record<string, unknown> {
  const record = assertRecord(value, path);
  const expected = [...keys].sort(compareCodePoints);
  const actual = Object.keys(record).sort(compareCodePoints);
  if (canonicalizeInsideCategoryEvidence(actual) !== canonicalizeInsideCategoryEvidence(expected)) {
    const missing = expected.filter((key) => !actual.includes(key));
    const extra = actual.filter((key) => !expected.includes(key));
    throw new Error(
      `${path} has invalid keys (missing: ${missing.join(", ") || "none"}; extra: ${extra.join(", ") || "none"})`,
    );
  }
  return record;
}

function assertRecord(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${path} must be an object`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new Error(`${path} must be a plain object`);
  }
  return value as Record<string, unknown>;
}

function assertArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${path} must be an array`);
  }
  return value;
}

function assertStringArray(value: unknown, path: string): void {
  const array = assertArray(value, path);
  array.forEach((item, index) => assertNonEmptyString(item, `${path}[${index}]`));
}

function assertNonEmptyStringArray(value: unknown, path: string): void {
  const array = assertArray(value, path);
  if (array.length === 0) {
    throw new Error(`${path} must not be empty`);
  }
  array.forEach((item, index) => assertNonEmptyString(item, `${path}[${index}]`));
}

function assertNonEmptyString(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${path} must be a non-empty string`);
  }
}

function assertNullableString(value: unknown, path: string): void {
  if (value !== null) {
    assertNonEmptyString(value, path);
  }
}

function assertIdentifier(value: unknown, path: string): asserts value is string {
  assertNonEmptyString(value, path);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,255}$/u.test(value)) {
    throw new Error(`${path} is not a valid stable identifier`);
  }
}

function assertNullableIdentifier(value: unknown, path: string): void {
  if (value !== null) {
    assertIdentifier(value, path);
  }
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

function assertNullableHash(value: unknown, path: string): void {
  if (value !== null) {
    assertSha256Hash(value, path);
  }
}

function assertSshFingerprint(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || !/^SHA256:[A-Za-z0-9+/]{43}$/u.test(value)) {
    throw new Error(`${path} must be an OpenSSH SHA256 fingerprint`);
  }
}

function assertSafeSshToken(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:@/+\-=]{0,127}$/u.test(value)) {
    throw new Error(`${path} contains characters unsafe for an OpenSSH verifier argument`);
  }
}

function assertOpenSshEd25519PublicKey(value: unknown, path: string): asserts value is string {
  if (
    typeof value !== "string" ||
    !/^ssh-ed25519 [A-Za-z0-9+/]+={0,2}$/u.test(value) ||
    value.includes("\n") ||
    value.length > 1_024
  ) {
    throw new Error(`${path} must be an unadorned ssh-ed25519 public key`);
  }
  const encoded = value.split(" ")[1];
  const blob = Buffer.from(encoded, "base64");
  if (blob.length < 4 || blob.toString("base64").replace(/=+$/u, "") !== encoded.replace(/=+$/u, "")) {
    throw new Error(`${path} contains invalid base64`);
  }
  const algorithmLength = blob.readUInt32BE(0);
  const algorithmEnd = 4 + algorithmLength;
  if (
    algorithmEnd > blob.length ||
    blob.subarray(4, algorithmEnd).toString("ascii") !== "ssh-ed25519"
  ) {
    throw new Error(`${path} does not encode an ssh-ed25519 key blob`);
  }
  if (algorithmEnd + 4 > blob.length) {
    throw new Error(`${path} does not contain an ssh-ed25519 key payload`);
  }
  const keyLength = blob.readUInt32BE(algorithmEnd);
  if (keyLength !== 32 || algorithmEnd + 4 + keyLength !== blob.length) {
    throw new Error(`${path} must encode exactly one 32-byte ssh-ed25519 key`);
  }
}

function assertArmoredSshSignature(value: unknown, path: string): asserts value is string {
  if (
    typeof value !== "string" ||
    value.length > 32_768 ||
    !/^-----BEGIN SSH SIGNATURE-----\n(?:[A-Za-z0-9+/=]+\n)+-----END SSH SIGNATURE-----\n?$/u.test(
      value,
    )
  ) {
    throw new Error(`${path} must be an ASCII-armored OpenSSH signature`);
  }
}

function assertIsoDate(value: unknown, path: string): asserts value is string {
  parseIsoDate(value, path);
}

function parseIsoDate(value: unknown, path: string): number {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u.test(value)
  ) {
    throw new Error(`${path} must be an ISO-8601 UTC timestamp`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${path} must be a valid timestamp`);
  }
  const normalizedInput = value.includes(".") ? value : value.replace("Z", ".000Z");
  if (new Date(parsed).toISOString() !== normalizedInput) {
    throw new Error(`${path} must be a real UTC calendar timestamp`);
  }
  return parsed;
}

function assertInteger(value: unknown, path: string): asserts value is number {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${path} must be a safe integer`);
  }
}

function assertNonNegativeInteger(value: unknown, path: string): asserts value is number {
  assertInteger(value, path);
  if (value < 0) {
    throw new Error(`${path} must be non-negative`);
  }
}

function assertPositiveInteger(value: unknown, path: string): asserts value is number {
  assertInteger(value, path);
  if (value <= 0) {
    throw new Error(`${path} must be positive`);
  }
}

function assertBoolean(value: unknown, path: string): asserts value is boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${path} must be a boolean`);
  }
}

function assertLiteral<T extends string | number | boolean>(
  value: unknown,
  expected: T,
  path: string,
): asserts value is T {
  if (value !== expected) {
    throw new Error(`${path} must equal ${JSON.stringify(expected)}`);
  }
}

function assertEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
): asserts value is T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new Error(`${path} must be one of: ${allowed.join(", ")}`);
  }
}

function assertNoDuplicates<T>(values: readonly T[], path: string): void {
  if (new Set(values).size !== values.length) {
    throw new Error(`${path} contains duplicates`);
  }
}
