import { createHash } from "node:crypto";

import type { GeneratedInsightImportableRow } from "./insight-candidate-review";
import type { SemanticPointerCorpusCase } from "./semantic-pointer-corpus";
import {
  buildSemanticPointerPairKey,
  isSemanticPointerPairQuarantined,
  isStructuredHumanReviewerIdentity,
  type SemanticPointerQuarantineIndex,
  type SemanticPointerReleaseEvidenceHashes,
} from "./semantic-pointer-quarantine";

export const SEMANTIC_POINTER_PROMOTION_ARTIFACT_KIND =
  "semantic_pointer_v2_promotion_packet" as const;
export const SEMANTIC_POINTER_PROMOTION_ARTIFACT_VERSION = "1.0" as const;
export const SEMANTIC_POINTER_PROMOTION_DECISION = "promote_v2" as const;

const SHA256_PATTERN = /^sha256:[a-f0-9]{64}$/u;
const EVIDENCE_HASH_PATTERN =
  /^(?:sha256:[a-f0-9]{64}|[a-z][a-z0-9_-]*_sha256_[a-f0-9]{64})$/u;
const POINTER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/u;
const CANONICAL_PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/u;
const ISO_UTC_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;

const PACKET_KEYS = [
  "artifactKind",
  "artifactVersion",
  "candidateRows",
  "evidence",
  "expectedActiveV1SourceKeys",
  "expectedActiveV2SourceKeys",
  "expectedStaleV2SourceKeys",
  "generatedAt",
  "humanApproval",
  "packetHash",
  "payloadHash",
  "pointerId",
  "rollbackPolicy",
  "sessionPolicy",
  "targetDatabase",
] as const;
const EVIDENCE_KEYS = [
  "catalogSnapshotHash",
  "conflictIndexHash",
  "corpusAttestationFileHash",
  "corpusCasesFileHash",
  "corpusHash",
  "corpusManifestFileHash",
  "hostileCorpusHash",
  "inventoryHash",
  "metricsHash",
  "quarantineManifestHash",
  "quarantineRevision",
  "specHash",
  "unrelatedInventoryHash",
] as const;
const APPROVAL_KEYS = [
  "decision",
  "expectedPayloadHash",
  "expectedTargetDatabaseIdentityHash",
  "rationale",
  "reviewedAt",
  "reviewedBy",
] as const;
const ROLLBACK_POLICY_KEYS = [
  "action",
  "expectedPostPromotionV2SourceKeys",
  "preserveUnrelatedInventoryHash",
] as const;
const SESSION_POLICY_KEYS = [
  "action",
  "expectedUnexpiredAffectedSessionCount",
  "expectedUnexpiredAffectedSessionInventoryHash",
  "expectedUnexpiredAffectedSessionMaxExpiryAt",
  "naturalExpiryTtlMinutes",
] as const;
const TARGET_DATABASE_KEYS = [
  "databaseName",
  "identityHash",
  "systemIdentifier",
] as const;

export interface SemanticPointerPromotionEvidence {
  catalogSnapshotHash: string;
  conflictIndexHash: string;
  corpusAttestationFileHash: string;
  corpusCasesFileHash: string;
  corpusHash: string;
  corpusManifestFileHash: string;
  hostileCorpusHash: string;
  inventoryHash: string;
  metricsHash: string;
  quarantineManifestHash: string;
  quarantineRevision: number;
  specHash: string;
  unrelatedInventoryHash: string;
}

export interface SemanticPointerPromotionRollbackPolicy {
  action: "disable_pointer";
  expectedPostPromotionV2SourceKeys: string[];
  preserveUnrelatedInventoryHash: string;
}

export interface SemanticPointerPromotionSessionPolicy {
  action: "require_zero";
  expectedUnexpiredAffectedSessionCount: 0;
  expectedUnexpiredAffectedSessionInventoryHash: string;
  expectedUnexpiredAffectedSessionMaxExpiryAt: null;
  naturalExpiryTtlMinutes: 30;
}

export interface SemanticPointerPromotionTargetDatabase {
  databaseName: string;
  identityHash: string;
  systemIdentifier: string;
}

export interface SemanticPointerPromotionHumanApproval {
  decision: typeof SEMANTIC_POINTER_PROMOTION_DECISION;
  expectedPayloadHash: string;
  expectedTargetDatabaseIdentityHash: string;
  rationale: string;
  reviewedAt: string;
  reviewedBy: string;
}

export interface SemanticPointerPromotionPacket {
  artifactKind: typeof SEMANTIC_POINTER_PROMOTION_ARTIFACT_KIND;
  artifactVersion: typeof SEMANTIC_POINTER_PROMOTION_ARTIFACT_VERSION;
  pointerId: string;
  generatedAt: string;
  evidence: SemanticPointerPromotionEvidence;
  expectedActiveV1SourceKeys: string[];
  expectedActiveV2SourceKeys: string[];
  expectedStaleV2SourceKeys: string[];
  candidateRows: GeneratedInsightImportableRow[];
  payloadHash: string;
  humanApproval: SemanticPointerPromotionHumanApproval;
  packetHash: string;
  rollbackPolicy: SemanticPointerPromotionRollbackPolicy;
  sessionPolicy: SemanticPointerPromotionSessionPolicy;
  targetDatabase: SemanticPointerPromotionTargetDatabase;
}

export type SemanticPointerPromotionProposal = Omit<
  SemanticPointerPromotionPacket,
  "humanApproval" | "packetHash"
>;

export interface SemanticPointerPromotionApprovalRecord {
  artifactKind: "semantic_pointer_v2_promotion_approval";
  artifactVersion: "1.0";
  decision: "approve";
  expectedPayloadHash: string;
  expectedTargetDatabaseIdentityHash: string;
  pointerId: string;
  rationale: string;
  reviewedAt: string;
  reviewedBy: string;
}

export interface SemanticPointerPromotionValidationResult {
  errors: string[];
  packet?: SemanticPointerPromotionPacket;
  valid: boolean;
}

export interface SemanticPointerCorpusEvidence {
  corpusHash: string;
  hostileCorpusHash: string;
  manifestFileHash: string;
}

export interface SemanticPointerPromotionCandidateEvidence {
  canonicalProductId: string;
  hashes: SemanticPointerReleaseEvidenceHashes;
  pointerId: string;
}

export interface SemanticPointerLiveState {
  activeV1SourceKeys: string[];
  activeV2SourceKeys: string[];
  catalogSnapshotHash: string;
  pointerInventoryHash: string;
  unexpiredAffectedSessionCount: number;
  unexpiredAffectedSessionInventoryHash: string;
  unexpiredAffectedSessionMaxExpiryAt: string | null;
  unrelatedInventoryHash: string;
}

export interface SemanticPointerPromotionDiff {
  activateV2SourceKeys: string[];
  retireV1SourceKeys: string[];
  staleV2SourceKeys: string[];
  unchangedV2SourceKeys: string[];
}

export function buildSemanticPointerPromotionPayloadHash(
  packet: Omit<SemanticPointerPromotionPacket, "humanApproval" | "packetHash" | "payloadHash"> & {
    humanApproval?: SemanticPointerPromotionHumanApproval;
    packetHash?: string;
    payloadHash?: string;
  },
): string {
  return sha256(stableStringify(canonicalPayload(packet)));
}

export function buildSemanticPointerPromotionPacketHash(
  packet: Omit<SemanticPointerPromotionPacket, "packetHash"> & {
    packetHash?: string;
  },
): string {
  return sha256(
    stableStringify({
      ...canonicalPayload(packet),
      humanApproval: canonicalHumanApproval(packet.humanApproval),
      payloadHash: packet.payloadHash,
    }),
  );
}

export function buildSemanticPointerDatabaseIdentityHash(input: {
  databaseName: string;
  systemIdentifier: string;
}): string {
  return sha256(
    stableStringify({
      databaseName: input.databaseName,
      systemIdentifier: input.systemIdentifier,
    }),
  );
}

export function buildSemanticPointerPromotionProposal(
  input: Omit<SemanticPointerPromotionProposal, "payloadHash">,
): SemanticPointerPromotionProposal {
  const payloadHash = buildSemanticPointerPromotionPayloadHash(input);
  return { ...input, payloadHash };
}

export function finalizeSemanticPointerPromotionPacket(
  proposal: SemanticPointerPromotionProposal,
  approval: SemanticPointerPromotionApprovalRecord,
  options: {
    quarantineIndex?: SemanticPointerQuarantineIndex;
    requiredPointerId?: string;
  } = {},
): SemanticPointerPromotionPacket {
  const expectedPayloadHash = buildSemanticPointerPromotionPayloadHash(proposal);
  if (proposal.payloadHash !== expectedPayloadHash) {
    throw new Error("Promotion proposal payloadHash is stale.");
  }
  if (
    approval.artifactKind !== "semantic_pointer_v2_promotion_approval" ||
    approval.artifactVersion !== "1.0" ||
    approval.decision !== "approve" ||
    approval.pointerId !== proposal.pointerId ||
    approval.expectedPayloadHash !== proposal.payloadHash ||
    approval.expectedTargetDatabaseIdentityHash !==
      proposal.targetDatabase.identityHash ||
    !isStructuredHumanReviewerIdentity(approval.reviewedBy) ||
    !isIsoUtcTimestamp(approval.reviewedAt) ||
    approval.rationale.trim().length < 10
  ) {
    throw new Error("Invalid or stale semantic pointer promotion approval record.");
  }
  const humanApproval: SemanticPointerPromotionHumanApproval = {
    decision: SEMANTIC_POINTER_PROMOTION_DECISION,
    expectedPayloadHash: approval.expectedPayloadHash,
    expectedTargetDatabaseIdentityHash:
      approval.expectedTargetDatabaseIdentityHash,
    rationale: approval.rationale,
    reviewedAt: approval.reviewedAt,
    reviewedBy: approval.reviewedBy,
  };
  const unsigned = { ...proposal, humanApproval };
  const packet: SemanticPointerPromotionPacket = {
    ...unsigned,
    packetHash: buildSemanticPointerPromotionPacketHash(unsigned),
  };
  return assertSemanticPointerPromotionPacket(packet, options);
}

export function validateSemanticPointerPromotionPacket(
  value: unknown,
  options: {
    quarantineIndex?: SemanticPointerQuarantineIndex;
    requiredPointerId?: string;
  } = {},
): SemanticPointerPromotionValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { errors: ["promotion packet must be an object"], valid: false };
  }

  validateExactKeys(value, PACKET_KEYS, "packet", errors);
  if (value.artifactKind !== SEMANTIC_POINTER_PROMOTION_ARTIFACT_KIND) {
    errors.push(`artifactKind must be ${SEMANTIC_POINTER_PROMOTION_ARTIFACT_KIND}`);
  }
  if (value.artifactVersion !== SEMANTIC_POINTER_PROMOTION_ARTIFACT_VERSION) {
    errors.push(
      `artifactVersion must be ${SEMANTIC_POINTER_PROMOTION_ARTIFACT_VERSION}`,
    );
  }
  validatePointerId(value.pointerId, "packet.pointerId", errors);
  if (
    options.requiredPointerId &&
    value.pointerId !== options.requiredPointerId
  ) {
    errors.push(`packet.pointerId must be ${options.requiredPointerId}`);
  }
  validateTimestamp(value.generatedAt, "packet.generatedAt", errors);
  const evidence = validateEvidence(value.evidence, errors);
  const expectedActiveV1SourceKeys = validateSourceKeySet(
    value.expectedActiveV1SourceKeys,
    "packet.expectedActiveV1SourceKeys",
    typeof value.pointerId === "string" ? value.pointerId : "",
    "v1",
    errors,
  );
  const expectedActiveV2SourceKeys = validateSourceKeySet(
    value.expectedActiveV2SourceKeys,
    "packet.expectedActiveV2SourceKeys",
    typeof value.pointerId === "string" ? value.pointerId : "",
    "v2",
    errors,
  );
  const expectedStaleV2SourceKeys = validateSourceKeySet(
    value.expectedStaleV2SourceKeys,
    "packet.expectedStaleV2SourceKeys",
    typeof value.pointerId === "string" ? value.pointerId : "",
    "v2",
    errors,
  );
  const candidateRows = validateCandidateRows(
    value.candidateRows,
    typeof value.pointerId === "string" ? value.pointerId : "",
    evidence,
    options.quarantineIndex,
    errors,
  );
  const rollbackPolicy = validateRollbackPolicy(
    value.rollbackPolicy,
    typeof value.pointerId === "string" ? value.pointerId : "",
    evidence,
    errors,
  );
  validateSessionPolicy(value.sessionPolicy, errors);
  validateTargetDatabase(value.targetDatabase, errors);
  const humanApproval = validateHumanApproval(value.humanApproval, errors);
  validateHash(value.payloadHash, "packet.payloadHash", errors);
  validateHash(value.packetHash, "packet.packetHash", errors);
  if (
    humanApproval &&
    typeof value.generatedAt === "string" &&
    isIsoUtcTimestamp(value.generatedAt) &&
    Date.parse(humanApproval.reviewedAt) < Date.parse(value.generatedAt)
  ) {
    errors.push("packet.humanApproval.reviewedAt must not precede packet generation");
  }

  if (
    expectedActiveV1SourceKeys.length === 0 &&
    Array.isArray(value.expectedActiveV1SourceKeys)
  ) {
    errors.push("packet.expectedActiveV1SourceKeys must inventory at least one active v1 row");
  }
  if (candidateRows.length === 0 && Array.isArray(value.candidateRows)) {
    errors.push("packet.candidateRows must contain at least one v2 row");
  }

  const candidateSourceKeys = sortedUnique(
    candidateRows.map((row) => row.source_key),
  );
  if (
    rollbackPolicy &&
    !sameStringArray(
      rollbackPolicy.expectedPostPromotionV2SourceKeys,
      candidateSourceKeys,
    )
  ) {
    errors.push(
      "packet.rollbackPolicy.expectedPostPromotionV2SourceKeys must exactly equal candidate source keys",
    );
  }
  const computedStale = expectedActiveV2SourceKeys.filter(
    (sourceKey) => !candidateSourceKeys.includes(sourceKey),
  );
  if (!sameStringArray(computedStale, expectedStaleV2SourceKeys)) {
    errors.push(
      "packet.expectedStaleV2SourceKeys must equal active v2 keys absent from candidateRows",
    );
  }

  if (errors.length === 0) {
    const packet = value as unknown as SemanticPointerPromotionPacket;
    const expectedPayloadHash = buildSemanticPointerPromotionPayloadHash(packet);
    if (packet.payloadHash !== expectedPayloadHash) {
      errors.push(
        `payloadHash mismatch: expected ${expectedPayloadHash}, received ${packet.payloadHash}`,
      );
    }
    if (packet.humanApproval.expectedPayloadHash !== expectedPayloadHash) {
      errors.push("humanApproval.expectedPayloadHash must equal the current payloadHash");
    }
    if (
      packet.humanApproval.expectedTargetDatabaseIdentityHash !==
      packet.targetDatabase.identityHash
    ) {
      errors.push(
        "humanApproval.expectedTargetDatabaseIdentityHash must equal packet target identity",
      );
    }
    const expectedPacketHash = buildSemanticPointerPromotionPacketHash(packet);
    if (packet.packetHash !== expectedPacketHash) {
      errors.push(
        `packetHash mismatch: expected ${expectedPacketHash}, received ${packet.packetHash}`,
      );
    }
  }

  return errors.length === 0
    ? {
        errors: [],
        packet: value as unknown as SemanticPointerPromotionPacket,
        valid: true,
      }
    : { errors, valid: false };
}

export function assertSemanticPointerPromotionPacket(
  value: unknown,
  options: {
    quarantineIndex?: SemanticPointerQuarantineIndex;
    requiredPointerId?: string;
  } = {},
): SemanticPointerPromotionPacket {
  const validation = validateSemanticPointerPromotionPacket(value, options);
  if (!validation.valid || !validation.packet) {
    throw new Error(
      `Invalid semantic pointer promotion packet: ${validation.errors.join("; ")}`,
    );
  }
  return validation.packet;
}

export function readSemanticPointerCorpusEvidence(
  manifest: unknown,
  manifestFileHash: string,
): SemanticPointerCorpusEvidence {
  if (!isRecord(manifest)) {
    throw new Error("Corpus manifest must be an object.");
  }
  const hashes = isRecord(manifest.hashes) ? manifest.hashes : manifest;
  const corpusHash = hashes.corpusHash;
  const hostileCorpusHash = hashes.hostileCorpusHash;
  if (!isEvidenceHash(corpusHash)) {
    throw new Error("Corpus manifest corpusHash must be a deterministic evidence hash.");
  }
  if (!isEvidenceHash(hostileCorpusHash)) {
    throw new Error(
      "Corpus manifest hostileCorpusHash must be a separately scoped deterministic evidence hash.",
    );
  }
  if (corpusHash === hostileCorpusHash) {
    throw new Error("corpusHash and hostileCorpusHash must remain separately scoped.");
  }
  if (!SHA256_PATTERN.test(manifestFileHash)) {
    throw new Error("Corpus manifest file hash must be sha256.");
  }
  return { corpusHash, hostileCorpusHash, manifestFileHash };
}

export function assertPromotionEvidenceMatchesCorpus(
  packet: SemanticPointerPromotionPacket,
  corpus: SemanticPointerCorpusEvidence,
): void {
  const mismatches: string[] = [];
  if (packet.evidence.corpusHash !== corpus.corpusHash) {
    mismatches.push("corpusHash");
  }
  if (packet.evidence.hostileCorpusHash !== corpus.hostileCorpusHash) {
    mismatches.push("hostileCorpusHash");
  }
  if (packet.evidence.corpusManifestFileHash !== corpus.manifestFileHash) {
    mismatches.push("corpusManifestFileHash");
  }
  if (mismatches.length > 0) {
    throw new Error(
      `Promotion packet corpus evidence drifted: ${mismatches.join(", ")}`,
    );
  }
}

export function assertPromotionLiveStateMatchesPacket(
  packet: SemanticPointerPromotionPacket,
  live: SemanticPointerLiveState,
): void {
  const errors: string[] = [];
  if (
    !sameStringArray(
      sortedUnique(live.activeV1SourceKeys),
      packet.expectedActiveV1SourceKeys,
    )
  ) {
    errors.push("active v1 inventory drift");
  }
  if (
    !sameStringArray(
      sortedUnique(live.activeV2SourceKeys),
      packet.expectedActiveV2SourceKeys,
    )
  ) {
    errors.push("active v2 inventory drift");
  }
  if (live.pointerInventoryHash !== packet.evidence.inventoryHash) {
    errors.push("pointer inventory hash drift");
  }
  if (live.catalogSnapshotHash !== packet.evidence.catalogSnapshotHash) {
    errors.push("catalog snapshot hash drift");
  }
  if (live.unrelatedInventoryHash !== packet.evidence.unrelatedInventoryHash) {
    errors.push("unrelated inventory hash drift");
  }
  if (
    live.unexpiredAffectedSessionCount !==
    packet.sessionPolicy.expectedUnexpiredAffectedSessionCount
  ) {
    errors.push("unexpired affected-session count drift");
  }
  if (
    live.unexpiredAffectedSessionInventoryHash !==
    packet.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash
  ) {
    errors.push("unexpired affected-session hash drift");
  }
  if (
    live.unexpiredAffectedSessionMaxExpiryAt !==
    packet.sessionPolicy.expectedUnexpiredAffectedSessionMaxExpiryAt
  ) {
    errors.push("unexpired affected-session max-expiry drift");
  }
  if (errors.length > 0) {
    throw new Error(`Promotion live-state precondition failed: ${errors.join(", ")}`);
  }
}

export function assertPromotionCandidatesMatchCorpus(
  packet: Pick<SemanticPointerPromotionPacket, "candidateRows" | "pointerId">,
  cases: SemanticPointerCorpusCase[],
): void {
  const acceptCases = cases.filter(
    (corpusCase) =>
      corpusCase.pointerId === packet.pointerId &&
      corpusCase.label === "accept" &&
      corpusCase.expectedStatus === "eligible" &&
      corpusCase.expectedImportable,
  );
  const byCanonicalId = new Map<string, SemanticPointerCorpusCase>();
  for (const corpusCase of acceptCases) {
    if (byCanonicalId.has(corpusCase.canonicalProductId)) {
      throw new Error(
        `Human-reviewed corpus has duplicate accept cases for ${corpusCase.canonicalProductId}.`,
      );
    }
    byCanonicalId.set(corpusCase.canonicalProductId, corpusCase);
  }
  const candidateIds = sortedUnique(
    packet.candidateRows.map((row) => {
      if (!row.canonical_product_id) {
        throw new Error(`Promotion candidate lacks canonical ID: ${row.source_key}`);
      }
      return row.canonical_product_id;
    }),
  );
  const acceptIds = sortedUnique([...byCanonicalId.keys()]);
  if (!sameStringArray(candidateIds, acceptIds)) {
    throw new Error(
      "Promotion candidates must exactly equal the complete human-reviewed corpus accept set.",
    );
  }
  for (const row of packet.candidateRows) {
    if (!row.canonical_product_id) {
      throw new Error(`Promotion candidate lacks canonical ID: ${row.source_key}`);
    }
    const corpusCase = byCanonicalId.get(row.canonical_product_id);
    const semanticPointer = isRecord(row.metadata.semanticPointer)
      ? row.metadata.semanticPointer
      : null;
    const decision = isRecord(semanticPointer?.decision)
      ? semanticPointer.decision
      : null;
    const gate = isRecord(semanticPointer?.promotionGate)
      ? semanticPointer.promotionGate
      : null;
    if (
      !corpusCase ||
      corpusCase.caseId !== gate?.corpusCaseId ||
      corpusCase.evidenceHash !== gate?.corpusCaseEvidenceHash ||
      corpusCase.evidence.decisionHash !== gate?.corpusDecisionHash ||
      corpusCase.canonicalName !== row.product_name ||
      corpusCase.evidence.canonicalNameHash !== decision?.canonicalNameHash ||
      corpusCase.evidence.canonicalNormalizedNameHash !==
        decision?.canonicalNormalizedNameHash ||
      corpusCase.evidence.sourceSetHash !== decision?.sourceSetHash ||
      corpusCase.evidence.specHash !== decision?.specHash
    ) {
      throw new Error(
        `Candidate is not exactly bound to its human-reviewed corpus accept evidence: ${row.source_key}`,
      );
    }
  }
}

export function buildSemanticPointerPromotionDiff(
  packet: SemanticPointerPromotionPacket,
): SemanticPointerPromotionDiff {
  const candidateKeys = sortedUnique(packet.candidateRows.map((row) => row.source_key));
  return {
    activateV2SourceKeys: candidateKeys.filter(
      (sourceKey) => !packet.expectedActiveV2SourceKeys.includes(sourceKey),
    ),
    retireV1SourceKeys: [...packet.expectedActiveV1SourceKeys],
    staleV2SourceKeys: [...packet.expectedStaleV2SourceKeys],
    unchangedV2SourceKeys: candidateKeys.filter((sourceKey) =>
      packet.expectedActiveV2SourceKeys.includes(sourceKey),
    ),
  };
}

export function candidateReleaseEvidence(
  row: GeneratedInsightImportableRow,
  hostileCorpusHash: string,
): SemanticPointerPromotionCandidateEvidence | null {
  const semanticPointer = isRecord(row.metadata.semanticPointer)
    ? row.metadata.semanticPointer
    : null;
  const decision = isRecord(semanticPointer?.decision)
    ? semanticPointer.decision
    : null;
  const pointerId = semanticPointer?.pointerId;
  const canonicalProductId = row.canonical_product_id;
  const canonicalNameHash = decision?.canonicalNameHash;
  const sourceSetHash = decision?.sourceSetHash;
  const specHash = decision?.specHash;
  if (
    typeof pointerId !== "string" ||
    typeof canonicalProductId !== "string" ||
    !isEvidenceHash(canonicalNameHash) ||
    !isEvidenceHash(sourceSetHash) ||
    !isEvidenceHash(specHash) ||
    !isEvidenceHash(hostileCorpusHash)
  ) {
    return null;
  }
  return {
    canonicalProductId,
    hashes: {
      canonicalNameHash,
      hostileCorpusHash,
      sourceSetHash,
      specHash,
    },
    pointerId,
  };
}

export function sha256FileContents(contents: string | Uint8Array): string {
  return `sha256:${createHash("sha256").update(contents).digest("hex")}`;
}

function validateEvidence(
  value: unknown,
  errors: string[],
): SemanticPointerPromotionEvidence | null {
  if (!isRecord(value)) {
    errors.push("packet.evidence must be an object");
    return null;
  }
  validateExactKeys(value, EVIDENCE_KEYS, "packet.evidence", errors);
  for (const key of EVIDENCE_KEYS) {
    if (key === "quarantineRevision") continue;
    if (!isEvidenceHash(value[key])) {
      errors.push(`packet.evidence.${key} must be a deterministic evidence hash`);
    }
  }
  if (!Number.isInteger(value.quarantineRevision) || Number(value.quarantineRevision) < 1) {
    errors.push("packet.evidence.quarantineRevision must be a positive integer");
  }
  if (value.corpusHash === value.hostileCorpusHash) {
    errors.push("packet evidence corpusHash and hostileCorpusHash must be separately scoped");
  }
  return value as unknown as SemanticPointerPromotionEvidence;
}

function validateHumanApproval(
  value: unknown,
  errors: string[],
): SemanticPointerPromotionHumanApproval | null {
  if (!isRecord(value)) {
    errors.push("packet.humanApproval must be an object");
    return null;
  }
  validateExactKeys(value, APPROVAL_KEYS, "packet.humanApproval", errors);
  if (value.decision !== SEMANTIC_POINTER_PROMOTION_DECISION) {
    errors.push(`packet.humanApproval.decision must be ${SEMANTIC_POINTER_PROMOTION_DECISION}`);
  }
  if (!isStructuredHumanReviewerIdentity(value.reviewedBy)) {
    errors.push("packet.humanApproval.reviewedBy must be human:<reviewer-id>");
  }
  validateTimestamp(value.reviewedAt, "packet.humanApproval.reviewedAt", errors);
  validateNonBlank(value.rationale, "packet.humanApproval.rationale", errors);
  validateHash(
    value.expectedPayloadHash,
    "packet.humanApproval.expectedPayloadHash",
    errors,
  );
  validateHash(
    value.expectedTargetDatabaseIdentityHash,
    "packet.humanApproval.expectedTargetDatabaseIdentityHash",
    errors,
  );
  return value as unknown as SemanticPointerPromotionHumanApproval;
}

function validateRollbackPolicy(
  value: unknown,
  pointerId: string,
  evidence: SemanticPointerPromotionEvidence | null,
  errors: string[],
): SemanticPointerPromotionRollbackPolicy | null {
  if (!isRecord(value)) {
    errors.push("packet.rollbackPolicy must be an object");
    return null;
  }
  validateExactKeys(value, ROLLBACK_POLICY_KEYS, "packet.rollbackPolicy", errors);
  if (value.action !== "disable_pointer") {
    errors.push("packet.rollbackPolicy.action must be disable_pointer");
  }
  const expectedPostPromotionV2SourceKeys = validateSourceKeySet(
    value.expectedPostPromotionV2SourceKeys,
    "packet.rollbackPolicy.expectedPostPromotionV2SourceKeys",
    pointerId,
    "v2",
    errors,
  );
  if (
    !evidence ||
    value.preserveUnrelatedInventoryHash !== evidence.unrelatedInventoryHash
  ) {
    errors.push(
      "packet.rollbackPolicy.preserveUnrelatedInventoryHash must equal packet unrelated inventory evidence",
    );
  }
  return {
    action: "disable_pointer",
    expectedPostPromotionV2SourceKeys,
    preserveUnrelatedInventoryHash:
      typeof value.preserveUnrelatedInventoryHash === "string"
        ? value.preserveUnrelatedInventoryHash
        : "",
  };
}

function validateSessionPolicy(
  value: unknown,
  errors: string[],
): SemanticPointerPromotionSessionPolicy | null {
  if (!isRecord(value)) {
    errors.push("packet.sessionPolicy must be an object");
    return null;
  }
  validateExactKeys(value, SESSION_POLICY_KEYS, "packet.sessionPolicy", errors);
  if (value.action !== "require_zero") {
    errors.push("packet.sessionPolicy.action must be require_zero");
  }
  if (value.expectedUnexpiredAffectedSessionCount !== 0) {
    errors.push(
      "packet.sessionPolicy.expectedUnexpiredAffectedSessionCount must be zero",
    );
  }
  validateHash(
    value.expectedUnexpiredAffectedSessionInventoryHash,
    "packet.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash",
    errors,
  );
  if (value.naturalExpiryTtlMinutes !== 30) {
    errors.push("packet.sessionPolicy.naturalExpiryTtlMinutes must be 30");
  }
  if (value.expectedUnexpiredAffectedSessionMaxExpiryAt !== null) {
    errors.push(
      "packet.sessionPolicy.expectedUnexpiredAffectedSessionMaxExpiryAt must be null",
    );
  }
  return value as unknown as SemanticPointerPromotionSessionPolicy;
}

function validateTargetDatabase(
  value: unknown,
  errors: string[],
): SemanticPointerPromotionTargetDatabase | null {
  if (!isRecord(value)) {
    errors.push("packet.targetDatabase must be an object");
    return null;
  }
  validateExactKeys(value, TARGET_DATABASE_KEYS, "packet.targetDatabase", errors);
  validateNonBlank(value.databaseName, "packet.targetDatabase.databaseName", errors);
  if (
    typeof value.systemIdentifier !== "string" ||
    !/^[1-9][0-9]*$/u.test(value.systemIdentifier)
  ) {
    errors.push(
      "packet.targetDatabase.systemIdentifier must be positive PostgreSQL system identifier text",
    );
  }
  validateHash(
    value.identityHash,
    "packet.targetDatabase.identityHash",
    errors,
  );
  if (
    typeof value.databaseName === "string" &&
    value.databaseName.trim().length > 0 &&
    typeof value.systemIdentifier === "string" &&
    /^[1-9][0-9]*$/u.test(value.systemIdentifier) &&
    value.identityHash !==
      buildSemanticPointerDatabaseIdentityHash({
        databaseName: value.databaseName,
        systemIdentifier: value.systemIdentifier,
      })
  ) {
    errors.push("packet.targetDatabase.identityHash does not match its identity fields");
  }
  return value as unknown as SemanticPointerPromotionTargetDatabase;
}

function validateCandidateRows(
  value: unknown,
  pointerId: string,
  evidence: SemanticPointerPromotionEvidence | null,
  quarantineIndex: SemanticPointerQuarantineIndex | undefined,
  errors: string[],
): GeneratedInsightImportableRow[] {
  if (!Array.isArray(value)) {
    errors.push("packet.candidateRows must be an array");
    return [];
  }
  const sourceKeys = new Set<string>();
  const canonicalIds = new Set<string>();
  return value.flatMap((item, index) => {
    const path = `packet.candidateRows[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${path} must be an object`);
      return [];
    }
    const initialErrorCount = errors.length;
    const row = item as unknown as GeneratedInsightImportableRow;
    if (
      typeof row.source_key !== "string" ||
      typeof row.canonical_product_id !== "string" ||
      !row.source_key.startsWith(
        `generated:v2:exact_product:cp_${pointerId}_${row.canonical_product_id}:`,
      )
    ) {
      errors.push(
        `${path}.source_key must embed the exact pointer and canonical_product_id`,
      );
    } else if (sourceKeys.has(row.source_key)) {
      errors.push(`${path}.source_key is duplicated`);
    } else {
      sourceKeys.add(row.source_key);
    }
    if (
      typeof row.canonical_product_id !== "string" ||
      !CANONICAL_PRODUCT_ID_PATTERN.test(row.canonical_product_id)
    ) {
      errors.push(`${path}.canonical_product_id must be positive bigint text`);
    } else if (canonicalIds.has(row.canonical_product_id)) {
      errors.push(`${path}.canonical_product_id is duplicated for the pointer`);
    } else {
      canonicalIds.add(row.canonical_product_id);
    }
    if (row.active !== true) errors.push(`${path}.active must be true`);
    if (row.match_scope !== "exact_only") {
      errors.push(`${path}.match_scope must be exact_only`);
    }
    if (row.product_barcode !== null) {
      errors.push(`${path}.product_barcode must be null for canonical scope`);
    }
    for (const field of [
      "product_name",
      "normalized_product_name",
      "category",
      "insight_text",
      "reason_category",
    ] as const) {
      validateNonBlank(row[field], `${path}.${field}`, errors);
    }
    if (!isRecord(row.metadata)) {
      errors.push(`${path}.metadata must be an object`);
    } else {
      if (row.metadata.sourceKeyVersion !== "v2") {
        errors.push(`${path}.metadata.sourceKeyVersion must be v2`);
      }
      const semanticPointer = isRecord(row.metadata.semanticPointer)
        ? row.metadata.semanticPointer
        : null;
      const decision = isRecord(semanticPointer?.decision)
        ? semanticPointer.decision
        : null;
      const canonicalDecision = isRecord(decision?.canonical)
        ? decision.canonical
        : null;
      const promotionGate = isRecord(semanticPointer?.promotionGate)
        ? semanticPointer.promotionGate
        : null;
      if (
        semanticPointer?.pointerId !== pointerId ||
        decision?.pointerId !== pointerId ||
        decision?.canonicalProductId !== row.canonical_product_id
      ) {
        errors.push(`${path}.metadata.semanticPointer identity is inconsistent`);
      }
      if (
        decision?.classifierVersion !== "semantic_v2" ||
        decision?.aggregateStatus !== "eligible" ||
        decision?.importable !== true ||
        decision?.quarantined !== false ||
        decision?.unresolvedPointerConflict !== false
      ) {
        errors.push(`${path}.metadata.semanticPointer decision is not safely eligible`);
      }
      if (
        !evidence ||
        decision?.specHash !== evidence.specHash ||
        !isEvidenceHash(decision?.canonicalNameHash) ||
        !isEvidenceHash(decision?.canonicalNormalizedNameHash) ||
        !isEvidenceHash(decision?.sourceSetHash) ||
        canonicalDecision?.normalizedName !== row.normalized_product_name
      ) {
        errors.push(
          `${path}.metadata.semanticPointer decision hashes do not match current packet evidence`,
        );
      }
      if (
        row.metadata.anchorFamilyKey !==
        `cp_${pointerId}_${row.canonical_product_id}`
      ) {
        errors.push(`${path}.metadata.anchorFamilyKey identity is inconsistent`);
      }
      if (
        semanticPointer?.approvalStatus !== "approved_by_rule" &&
        semanticPointer?.approvalStatus !== "approved_by_human"
      ) {
        errors.push(`${path}.metadata.semanticPointer approval is missing`);
      }
      if (!promotionGate) {
        errors.push(`${path}.metadata.semanticPointer.promotionGate is missing`);
      } else if (evidence) {
        const gatePairs: Array<[string, unknown, string | number]> = [
          ["catalogSnapshotHash", promotionGate.catalogSnapshotHash, evidence.catalogSnapshotHash],
          ["conflictIndexHash", promotionGate.conflictIndexHash, evidence.conflictIndexHash],
          ["hostileCorpusHash", promotionGate.hostileCorpusHash, evidence.hostileCorpusHash],
          ["inventoryHash", promotionGate.inventoryHash, evidence.inventoryHash],
          [
            "quarantineRevision",
            promotionGate.quarantineRevision,
            `${evidence.quarantineRevision}:${evidence.quarantineManifestHash}`,
          ],
        ];
        for (const [field, actual, expected] of gatePairs) {
          if (actual !== expected) {
            errors.push(`${path}.metadata.semanticPointer.promotionGate.${field} drifted`);
          }
        }
        if (
          promotionGate.conflictChecked !== true ||
          promotionGate.quarantineChecked !== true
        ) {
          errors.push(`${path}.metadata.semanticPointer promotion checks must be true`);
        }
        if (
          promotionGate.corpusCaseId !==
            `${pointerId}:${row.canonical_product_id}` ||
          !isEvidenceHash(promotionGate.corpusCaseEvidenceHash) ||
          !isEvidenceHash(promotionGate.corpusDecisionHash)
        ) {
          errors.push(
            `${path}.metadata.semanticPointer corpus accept binding is missing or malformed`,
          );
        }
      }
    }

    if (quarantineIndex && evidence) {
      const current = candidateReleaseEvidence(row, evidence.hostileCorpusHash);
      if (!current) {
        errors.push(`${path} cannot produce current quarantine release evidence`);
      } else if (
        isSemanticPointerPairQuarantined(
          quarantineIndex,
          current.pointerId,
          current.canonicalProductId,
          current.hashes,
        )
      ) {
        errors.push(
          `${path} remains quarantined: ${buildSemanticPointerPairKey(
            current.pointerId,
            current.canonicalProductId,
          )}`,
        );
      }
    }

    return errors.length === initialErrorCount ? [row] : [];
  });
}

function validateSourceKeySet(
  value: unknown,
  path: string,
  pointerId: string,
  version: "v1" | "v2",
  errors: string[],
): string[] {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array`);
    return [];
  }
  const prefix = `generated:${version}:exact_product:cp_${pointerId}_`;
  if (
    value.some(
      (item) =>
        typeof item !== "string" ||
        item.trim().length === 0 ||
        !item.startsWith(prefix),
    )
  ) {
    errors.push(`${path} must contain only ${version} exact ${pointerId} source keys`);
    return [];
  }
  if (new Set(value).size !== value.length) {
    errors.push(`${path} must not contain duplicate source keys`);
  }
  const sorted = sortedUnique(value as string[]);
  if (!sameStringArray(sorted, value as string[])) {
    errors.push(`${path} must be code-point sorted`);
  }
  return sorted;
}

function canonicalPayload(
  packet: Omit<SemanticPointerPromotionPacket, "humanApproval" | "packetHash" | "payloadHash"> & {
    humanApproval?: SemanticPointerPromotionHumanApproval;
    packetHash?: string;
    payloadHash?: string;
  },
) {
  return {
    artifactKind: packet.artifactKind,
    artifactVersion: packet.artifactVersion,
    candidateRows: [...packet.candidateRows].sort((left, right) =>
      compareText(left.source_key, right.source_key),
    ),
    evidence: { ...packet.evidence },
    expectedActiveV1SourceKeys: [...packet.expectedActiveV1SourceKeys],
    expectedActiveV2SourceKeys: [...packet.expectedActiveV2SourceKeys],
    expectedStaleV2SourceKeys: [...packet.expectedStaleV2SourceKeys],
    generatedAt: packet.generatedAt,
    pointerId: packet.pointerId,
    rollbackPolicy: {
      action: packet.rollbackPolicy.action,
      expectedPostPromotionV2SourceKeys: [
        ...packet.rollbackPolicy.expectedPostPromotionV2SourceKeys,
      ],
      preserveUnrelatedInventoryHash:
        packet.rollbackPolicy.preserveUnrelatedInventoryHash,
    },
    sessionPolicy: {
      action: packet.sessionPolicy.action,
      expectedUnexpiredAffectedSessionCount:
        packet.sessionPolicy.expectedUnexpiredAffectedSessionCount,
      expectedUnexpiredAffectedSessionInventoryHash:
        packet.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash,
      expectedUnexpiredAffectedSessionMaxExpiryAt:
        packet.sessionPolicy.expectedUnexpiredAffectedSessionMaxExpiryAt,
      naturalExpiryTtlMinutes: packet.sessionPolicy.naturalExpiryTtlMinutes,
    },
    targetDatabase: {
      databaseName: packet.targetDatabase.databaseName,
      identityHash: packet.targetDatabase.identityHash,
      systemIdentifier: packet.targetDatabase.systemIdentifier,
    },
  };
}

function canonicalHumanApproval(
  approval: SemanticPointerPromotionHumanApproval,
): SemanticPointerPromotionHumanApproval {
  return {
    decision: approval.decision,
    expectedPayloadHash: approval.expectedPayloadHash,
    expectedTargetDatabaseIdentityHash:
      approval.expectedTargetDatabaseIdentityHash,
    rationale: approval.rationale,
    reviewedAt: approval.reviewedAt,
    reviewedBy: approval.reviewedBy,
  };
}

function validateExactKeys(
  value: Record<string, unknown>,
  expectedKeys: readonly string[],
  path: string,
  errors: string[],
): void {
  const expected = new Set(expectedKeys);
  for (const key of Object.keys(value)) {
    if (!expected.has(key)) errors.push(`${path} has unsupported field: ${key}`);
  }
  for (const key of expectedKeys) {
    if (!(key in value)) errors.push(`${path} is missing required field: ${key}`);
  }
}

function validatePointerId(value: unknown, path: string, errors: string[]): void {
  if (typeof value !== "string" || !POINTER_ID_PATTERN.test(value)) {
    errors.push(`${path} must be a lowercase colon-free identifier`);
  }
}

function validateTimestamp(value: unknown, path: string, errors: string[]): void {
  if (!isIsoUtcTimestamp(value)) {
    errors.push(`${path} must be an ISO UTC timestamp with milliseconds`);
  }
}

function isIsoUtcTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_UTC_TIMESTAMP_PATTERN.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

function validateNonBlank(value: unknown, path: string, errors: string[]): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${path} must be a non-blank string`);
  }
}

function validateHash(value: unknown, path: string, errors: string[]): void {
  if (typeof value !== "string" || !SHA256_PATTERN.test(value)) {
    errors.push(`${path} must be a sha256 hash`);
  }
}

function isEvidenceHash(value: unknown): value is string {
  return typeof value === "string" && EVIDENCE_HASH_PATTERN.test(value);
}

function sortedUnique(values: string[]): string[] {
  return Array.from(new Set(values)).sort(compareText);
}

function sameStringArray(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort(compareText)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function sha256(value: string): string {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
