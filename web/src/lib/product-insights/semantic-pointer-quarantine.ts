import { createHash } from "node:crypto";

import { semanticPointerHash } from "./semantic-pointer-classifier";

export const SEMANTIC_POINTER_QUARANTINE_ARTIFACT_KIND =
  "semantic_pointer_exact_pair_quarantine" as const;
export const SEMANTIC_POINTER_QUARANTINE_ARTIFACT_VERSION = "1.0" as const;
export const SEMANTIC_POINTER_QUARANTINE_HASH_ALGORITHM = "sha256" as const;

const IDENTIFIER_PATTERN = /^[a-z0-9][a-z0-9_-]*$/u;
const CANONICAL_PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/u;
const SHA256_PATTERN = /^sha256:[a-f0-9]{64}$/u;
const EVIDENCE_HASH_PATTERN =
  /^(?:sha256:[a-f0-9]{64}|[a-z][a-z0-9_-]*_sha256_[a-f0-9]{64})$/u;
const ISO_UTC_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;
const HUMAN_REVIEWER_PATTERN =
  /^human:[a-z0-9][a-z0-9._@-]{2,}$/u;
const AUTOMATED_REVIEWER_ID_PATTERN =
  /(?:^|[._@-])(?:ai|agent|automation|bot|model|system)(?:$|[._@-])/u;

const MANIFEST_KEYS = [
  "artifactKind",
  "artifactVersion",
  "effectiveAt",
  "entries",
  "hashAlgorithm",
  "manifestHash",
  "releaseRecords",
  "revision",
] as const;
const ENTRY_KEYS = [
  "canonicalNameHash",
  "canonicalName",
  "canonicalProductId",
  "evidenceRefs",
  "pointerId",
  "quarantinedAt",
  "quarantinedBy",
  "rationale",
  "reasonCode",
  "reviewDueAt",
] as const;
const RELEASE_KEYS = [
  "canonicalProductId",
  "classifierVersion",
  "decision",
  "evidenceHashPreconditions",
  "expectedQuarantineEntryHash",
  "pointerId",
  "rationale",
  "releaseId",
  "reviewedAt",
  "reviewedBy",
] as const;
const EVIDENCE_HASH_KEYS = [
  "canonicalNameHash",
  "hostileCorpusHash",
  "sourceSetHash",
  "specHash",
] as const;

export interface SemanticPointerQuarantineEntry {
  pointerId: string;
  canonicalProductId: string;
  canonicalName: string;
  canonicalNameHash: string;
  quarantinedAt: string;
  quarantinedBy: string;
  reviewDueAt: string | null;
  reasonCode: string;
  rationale: string;
  evidenceRefs: string[];
}

export interface SemanticPointerReleaseEvidenceHashes {
  canonicalNameHash: string;
  hostileCorpusHash: string;
  sourceSetHash: string;
  specHash: string;
}

export interface SemanticPointerQuarantineReleaseRecord {
  releaseId: string;
  pointerId: string;
  canonicalProductId: string;
  classifierVersion: "semantic_v2";
  decision: "release_after_review";
  reviewedBy: string;
  reviewedAt: string;
  rationale: string;
  expectedQuarantineEntryHash: string;
  evidenceHashPreconditions: SemanticPointerReleaseEvidenceHashes;
}

export interface SemanticPointerQuarantineManifest {
  artifactKind: typeof SEMANTIC_POINTER_QUARANTINE_ARTIFACT_KIND;
  artifactVersion: typeof SEMANTIC_POINTER_QUARANTINE_ARTIFACT_VERSION;
  revision: number;
  effectiveAt: string;
  hashAlgorithm: typeof SEMANTIC_POINTER_QUARANTINE_HASH_ALGORITHM;
  manifestHash: string;
  entries: SemanticPointerQuarantineEntry[];
  releaseRecords: SemanticPointerQuarantineReleaseRecord[];
}

export interface SemanticPointerQuarantineValidationResult {
  valid: boolean;
  errors: string[];
  manifest?: SemanticPointerQuarantineManifest;
}

export interface SemanticPointerQuarantineIndex {
  readonly manifestHash: string;
  readonly revision: number;
  readonly entriesByPairKey: ReadonlyMap<
    string,
    SemanticPointerQuarantineEntry
  >;
  readonly releasesByPairKey: ReadonlyMap<
    string,
    SemanticPointerQuarantineReleaseRecord
  >;
}

export function buildSemanticPointerPairKey(
  pointerId: string,
  canonicalProductId: string,
): string {
  return `${pointerId}:${canonicalProductId}`;
}

export function isStructuredHumanReviewerIdentity(
  value: unknown,
): value is string {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  if (!HUMAN_REVIEWER_PATTERN.test(normalized)) return false;
  const reviewerId = normalized.slice("human:".length);
  return (
    !AUTOMATED_REVIEWER_ID_PATTERN.test(reviewerId) &&
    !/(?:^|[^a-z])deterministic[_ -]?rule(?:[^a-z]|$)/u.test(normalized) &&
    !/(?:^|[^a-z])copy[_ -]?review(?:er)?(?:[^a-z]|$)/u.test(normalized)
  );
}

export function buildSemanticPointerQuarantineEntryHash(
  entry: SemanticPointerQuarantineEntry,
): string {
  return sha256(stableStringify(canonicalEntry(entry)));
}

export function buildSemanticPointerQuarantineManifestHash(
  manifest: Omit<SemanticPointerQuarantineManifest, "manifestHash"> & {
    manifestHash?: string;
  },
): string {
  return sha256(stableStringify(canonicalManifestPayload(manifest)));
}

export function validateSemanticPointerQuarantineManifest(
  manifest: unknown,
): SemanticPointerQuarantineValidationResult {
  const errors: string[] = [];
  if (!isRecord(manifest)) {
    return {
      valid: false,
      errors: ["manifest must be an object"],
    };
  }

  validateExactKeys(manifest, MANIFEST_KEYS, "manifest", errors);
  validateManifestHeader(manifest, errors);

  const entries = validateEntries(manifest.entries, errors);
  const releaseRecords = validateReleaseRecords(
    manifest.releaseRecords,
    errors,
  );

  validatePairAndReleaseRelationships(entries, releaseRecords, errors);
  validateEffectiveAt(manifest.effectiveAt, entries, releaseRecords, errors);

  if (errors.length === 0) {
    const typedManifest = manifest as unknown as SemanticPointerQuarantineManifest;
    const expectedHash = buildSemanticPointerQuarantineManifestHash(
      typedManifest,
    );
    if (typedManifest.manifestHash !== expectedHash) {
      errors.push(
        `manifestHash mismatch: expected ${expectedHash}, received ${typedManifest.manifestHash}`,
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    manifest: manifest as unknown as SemanticPointerQuarantineManifest,
  };
}

export function buildSemanticPointerQuarantineIndex(
  manifest: unknown,
): SemanticPointerQuarantineIndex {
  const validation = validateSemanticPointerQuarantineManifest(manifest);
  if (!validation.valid || !validation.manifest) {
    throw new Error(
      `Invalid semantic pointer quarantine manifest: ${validation.errors.join("; ")}`,
    );
  }

  const entriesByPairKey = new Map<string, SemanticPointerQuarantineEntry>();
  for (const entry of validation.manifest.entries) {
    entriesByPairKey.set(
      buildSemanticPointerPairKey(entry.pointerId, entry.canonicalProductId),
      entry,
    );
  }

  const releasesByPairKey = new Map<
    string,
    SemanticPointerQuarantineReleaseRecord
  >();
  for (const release of validation.manifest.releaseRecords) {
    releasesByPairKey.set(
      buildSemanticPointerPairKey(release.pointerId, release.canonicalProductId),
      release,
    );
  }

  return {
    entriesByPairKey,
    releasesByPairKey,
    manifestHash: validation.manifest.manifestHash,
    revision: validation.manifest.revision,
  };
}

export function isSemanticPointerPairQuarantined(
  index: SemanticPointerQuarantineIndex,
  pointerId: string,
  canonicalProductId: string,
  currentEvidenceHashes?: SemanticPointerReleaseEvidenceHashes,
): boolean {
  if (
    !IDENTIFIER_PATTERN.test(pointerId) ||
    !CANONICAL_PRODUCT_ID_PATTERN.test(canonicalProductId)
  ) {
    return true;
  }

  const pairKey = buildSemanticPointerPairKey(pointerId, canonicalProductId);
  if (!index.entriesByPairKey.has(pairKey)) return false;

  const release = index.releasesByPairKey.get(pairKey);
  if (!release || !currentEvidenceHashes) return true;

  return !EVIDENCE_HASH_KEYS.every(
    (key) =>
      isEvidenceHash(currentEvidenceHashes[key]) &&
      currentEvidenceHashes[key] === release.evidenceHashPreconditions[key],
  );
}

function validateManifestHeader(
  manifest: Record<string, unknown>,
  errors: string[],
): void {
  if (manifest.artifactKind !== SEMANTIC_POINTER_QUARANTINE_ARTIFACT_KIND) {
    errors.push(
      `artifactKind must be ${SEMANTIC_POINTER_QUARANTINE_ARTIFACT_KIND}`,
    );
  }
  if (
    manifest.artifactVersion !== SEMANTIC_POINTER_QUARANTINE_ARTIFACT_VERSION
  ) {
    errors.push(
      `artifactVersion must be ${SEMANTIC_POINTER_QUARANTINE_ARTIFACT_VERSION}`,
    );
  }
  if (manifest.hashAlgorithm !== SEMANTIC_POINTER_QUARANTINE_HASH_ALGORITHM) {
    errors.push(
      `hashAlgorithm must be ${SEMANTIC_POINTER_QUARANTINE_HASH_ALGORITHM}`,
    );
  }
  if (!Number.isInteger(manifest.revision) || Number(manifest.revision) < 1) {
    errors.push("revision must be a positive integer");
  }
  if (!isIsoUtcTimestamp(manifest.effectiveAt)) {
    errors.push("effectiveAt must be an ISO UTC timestamp with milliseconds");
  }
  if (typeof manifest.manifestHash !== "string") {
    errors.push("manifestHash must be a string");
  } else if (!SHA256_PATTERN.test(manifest.manifestHash)) {
    errors.push("manifestHash must be a sha256 hash");
  }
}

function validateEntries(
  value: unknown,
  errors: string[],
): SemanticPointerQuarantineEntry[] {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push("entries must be a non-empty array");
    return [];
  }

  return value.flatMap((item, index) => {
    const path = `entries[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${path} must be an object`);
      return [];
    }
    const initialErrorCount = errors.length;
    validateExactKeys(item, ENTRY_KEYS, path, errors);
    validateIdentifier(item.pointerId, `${path}.pointerId`, errors);
    validateCanonicalProductId(
      item.canonicalProductId,
      `${path}.canonicalProductId`,
      errors,
    );
    validateNonBlankString(item.canonicalName, `${path}.canonicalName`, errors);
    if (
      typeof item.canonicalNameHash !== "string" ||
      !isEvidenceHash(item.canonicalNameHash)
    ) {
      errors.push(`${path}.canonicalNameHash must be a deterministic evidence hash`);
    } else if (
      typeof item.canonicalName === "string" &&
      item.canonicalNameHash !==
        semanticPointerHash("canonical_raw", item.canonicalName)
    ) {
      errors.push(`${path}.canonicalNameHash must match canonicalName`);
    }
    validateTimestamp(item.quarantinedAt, `${path}.quarantinedAt`, errors);
    validateNonBlankString(item.quarantinedBy, `${path}.quarantinedBy`, errors);
    if (item.reviewDueAt !== null) {
      validateTimestamp(item.reviewDueAt, `${path}.reviewDueAt`, errors);
    }
    validateIdentifier(item.reasonCode, `${path}.reasonCode`, errors);
    validateNonBlankString(item.rationale, `${path}.rationale`, errors);
    validateStringSet(item.evidenceRefs, `${path}.evidenceRefs`, errors);

    if (
      isIsoUtcTimestamp(item.quarantinedAt) &&
      isIsoUtcTimestamp(item.reviewDueAt) &&
      Date.parse(item.reviewDueAt) < Date.parse(item.quarantinedAt)
    ) {
      errors.push(`${path}.reviewDueAt must not precede quarantinedAt`);
    }

    return errors.length === initialErrorCount
      ? [item as unknown as SemanticPointerQuarantineEntry]
      : [];
  });
}

function validateReleaseRecords(
  value: unknown,
  errors: string[],
): SemanticPointerQuarantineReleaseRecord[] {
  if (!Array.isArray(value)) {
    errors.push("releaseRecords must be an array");
    return [];
  }

  return value.flatMap((item, index) => {
    const path = `releaseRecords[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${path} must be an object`);
      return [];
    }
    const initialErrorCount = errors.length;
    validateExactKeys(item, RELEASE_KEYS, path, errors);
    validateIdentifier(item.releaseId, `${path}.releaseId`, errors);
    validateIdentifier(item.pointerId, `${path}.pointerId`, errors);
    validateCanonicalProductId(
      item.canonicalProductId,
      `${path}.canonicalProductId`,
      errors,
    );
    if (item.classifierVersion !== "semantic_v2") {
      errors.push(`${path}.classifierVersion must be semantic_v2`);
    }
    if (item.decision !== "release_after_review") {
      errors.push(`${path}.decision must be release_after_review`);
    }
    validateHumanReviewer(item.reviewedBy, `${path}.reviewedBy`, errors);
    validateTimestamp(item.reviewedAt, `${path}.reviewedAt`, errors);
    validateNonBlankString(item.rationale, `${path}.rationale`, errors);
    if (
      typeof item.expectedQuarantineEntryHash !== "string" ||
      !SHA256_PATTERN.test(item.expectedQuarantineEntryHash)
    ) {
      errors.push(`${path}.expectedQuarantineEntryHash must be a sha256 hash`);
    }
    validateEvidenceHashes(
      item.evidenceHashPreconditions,
      `${path}.evidenceHashPreconditions`,
      errors,
    );

    return errors.length === initialErrorCount
      ? [item as unknown as SemanticPointerQuarantineReleaseRecord]
      : [];
  });
}

function validatePairAndReleaseRelationships(
  entries: SemanticPointerQuarantineEntry[],
  releases: SemanticPointerQuarantineReleaseRecord[],
  errors: string[],
): void {
  const entriesByPairKey = new Map<string, SemanticPointerQuarantineEntry>();
  for (const entry of entries) {
    const pairKey = buildSemanticPointerPairKey(
      entry.pointerId,
      entry.canonicalProductId,
    );
    if (entriesByPairKey.has(pairKey)) {
      errors.push(`duplicate quarantine pair: ${pairKey}`);
      continue;
    }
    entriesByPairKey.set(pairKey, entry);
  }

  const releaseIds = new Set<string>();
  const latestReleaseByPairKey = new Map<
    string,
    SemanticPointerQuarantineReleaseRecord
  >();
  for (const release of releases) {
    const pairKey = buildSemanticPointerPairKey(
      release.pointerId,
      release.canonicalProductId,
    );
    if (releaseIds.has(release.releaseId)) {
      errors.push(`duplicate releaseId: ${release.releaseId}`);
    }
    releaseIds.add(release.releaseId);
    const previousRelease = latestReleaseByPairKey.get(pairKey);
    if (
      previousRelease &&
      isIsoUtcTimestamp(previousRelease.reviewedAt) &&
      isIsoUtcTimestamp(release.reviewedAt) &&
      Date.parse(release.reviewedAt) <= Date.parse(previousRelease.reviewedAt)
    ) {
      errors.push(
        `release records must be appended in strictly increasing reviewedAt order for quarantine pair: ${pairKey}`,
      );
    }
    latestReleaseByPairKey.set(pairKey, release);

    const entry = entriesByPairKey.get(pairKey);
    if (!entry) {
      errors.push(`release record has no quarantine entry: ${pairKey}`);
      continue;
    }
    const expectedEntryHash = buildSemanticPointerQuarantineEntryHash(entry);
    if (release.expectedQuarantineEntryHash !== expectedEntryHash) {
      errors.push(
        `release record entry hash mismatch for ${pairKey}: expected ${expectedEntryHash}`,
      );
    }
    if (
      isIsoUtcTimestamp(release.reviewedAt) &&
      isIsoUtcTimestamp(entry.quarantinedAt) &&
      Date.parse(release.reviewedAt) < Date.parse(entry.quarantinedAt)
    ) {
      errors.push(`release review precedes quarantine for ${pairKey}`);
    }
  }
}

function validateEffectiveAt(
  effectiveAt: unknown,
  entries: SemanticPointerQuarantineEntry[],
  releases: SemanticPointerQuarantineReleaseRecord[],
  errors: string[],
): void {
  if (!isIsoUtcTimestamp(effectiveAt)) return;
  const effectiveTime = Date.parse(effectiveAt);
  for (const entry of entries) {
    if (
      isIsoUtcTimestamp(entry.quarantinedAt) &&
      Date.parse(entry.quarantinedAt) > effectiveTime
    ) {
      errors.push(
        `entry quarantine is later than manifest effectiveAt: ${buildSemanticPointerPairKey(entry.pointerId, entry.canonicalProductId)}`,
      );
    }
  }
  for (const release of releases) {
    if (
      isIsoUtcTimestamp(release.reviewedAt) &&
      Date.parse(release.reviewedAt) > effectiveTime
    ) {
      errors.push(
        `release review is later than manifest effectiveAt: ${release.releaseId}`,
      );
    }
  }
}

function validateEvidenceHashes(
  value: unknown,
  path: string,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return;
  }
  validateExactKeys(value, EVIDENCE_HASH_KEYS, path, errors);
  for (const key of EVIDENCE_HASH_KEYS) {
    if (!isEvidenceHash(value[key])) {
      errors.push(`${path}.${key} must be a deterministic evidence hash`);
    }
  }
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

function validateIdentifier(
  value: unknown,
  path: string,
  errors: string[],
): void {
  if (typeof value !== "string" || !IDENTIFIER_PATTERN.test(value)) {
    errors.push(`${path} must be a lowercase colon-free identifier`);
  }
}

function validateCanonicalProductId(
  value: unknown,
  path: string,
  errors: string[],
): void {
  if (
    typeof value !== "string" ||
    !CANONICAL_PRODUCT_ID_PATTERN.test(value)
  ) {
    errors.push(`${path} must be canonical positive bigint text`);
  }
}

function validateHumanReviewer(
  value: unknown,
  path: string,
  errors: string[],
): void {
  validateNonBlankString(value, path, errors);
  if (typeof value !== "string" || value.trim().length === 0) return;

  if (!isStructuredHumanReviewerIdentity(value)) {
    errors.push(
      `${path} must identify an independent human reviewer as human:<reviewer-id>`,
    );
  }
}

function validateTimestamp(
  value: unknown,
  path: string,
  errors: string[],
): void {
  if (!isIsoUtcTimestamp(value)) {
    errors.push(`${path} must be an ISO UTC timestamp with milliseconds`);
  }
}

function validateNonBlankString(
  value: unknown,
  path: string,
  errors: string[],
): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${path} must be a non-blank string`);
  }
}

function validateStringSet(
  value: unknown,
  path: string,
  errors: string[],
): void {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string" || item.trim().length === 0)
  ) {
    errors.push(`${path} must be a non-empty array of non-blank strings`);
    return;
  }
  if (new Set(value).size !== value.length) {
    errors.push(`${path} must not contain duplicates`);
  }
}

function canonicalManifestPayload(
  manifest: Omit<SemanticPointerQuarantineManifest, "manifestHash"> & {
    manifestHash?: string;
  },
): Omit<SemanticPointerQuarantineManifest, "manifestHash"> {
  return {
    artifactKind: manifest.artifactKind,
    artifactVersion: manifest.artifactVersion,
    effectiveAt: manifest.effectiveAt,
    entries: [...manifest.entries]
      .sort(compareEntries)
      .map((entry) => canonicalEntry(entry)),
    hashAlgorithm: manifest.hashAlgorithm,
    releaseRecords: manifest.releaseRecords.map((release) => ({
        canonicalProductId: release.canonicalProductId,
        classifierVersion: release.classifierVersion,
        decision: release.decision,
        evidenceHashPreconditions: {
          canonicalNameHash:
            release.evidenceHashPreconditions.canonicalNameHash,
          hostileCorpusHash:
            release.evidenceHashPreconditions.hostileCorpusHash,
          sourceSetHash: release.evidenceHashPreconditions.sourceSetHash,
          specHash: release.evidenceHashPreconditions.specHash,
        },
        expectedQuarantineEntryHash: release.expectedQuarantineEntryHash,
        pointerId: release.pointerId,
        rationale: release.rationale,
        releaseId: release.releaseId,
        reviewedAt: release.reviewedAt,
        reviewedBy: release.reviewedBy,
      })),
    revision: manifest.revision,
  };
}

function canonicalEntry(
  entry: SemanticPointerQuarantineEntry,
): SemanticPointerQuarantineEntry {
  return {
    canonicalName: entry.canonicalName,
    canonicalNameHash: entry.canonicalNameHash,
    canonicalProductId: entry.canonicalProductId,
    evidenceRefs: [...entry.evidenceRefs].sort(compareText),
    pointerId: entry.pointerId,
    quarantinedAt: entry.quarantinedAt,
    quarantinedBy: entry.quarantinedBy,
    rationale: entry.rationale,
    reasonCode: entry.reasonCode,
    reviewDueAt: entry.reviewDueAt,
  };
}

function compareEntries(
  left: SemanticPointerQuarantineEntry,
  right: SemanticPointerQuarantineEntry,
): number {
  return compareText(
    buildSemanticPointerPairKey(left.pointerId, left.canonicalProductId),
    buildSemanticPointerPairKey(right.pointerId, right.canonicalProductId),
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

function isEvidenceHash(value: unknown): value is string {
  return typeof value === "string" && EVIDENCE_HASH_PATTERN.test(value);
}

function isIsoUtcTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_UTC_TIMESTAMP_PATTERN.test(value)) {
    return false;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
