#!/usr/bin/env tsx

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildSemanticPointerRiskAudit,
  semanticPointerRiskAuditHash,
  stableRiskStringify,
  type SemanticPointerRiskCandidate,
  type SemanticPointerRiskConflictClaim,
  type SemanticPointerRiskPointerResult,
} from "../../src/lib/product-insights/semantic-pointer-risk-audit";
import {
  INSIGHT_POINTER_PROOF_SPECS,
} from "../../src/lib/product-insights/insight-pointer-proof";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const DEFAULT_RAW_CANDIDATES_PATH =
  "docs/data/insight-pointer-expanded-2026-07-09/approved-canonical-candidates.jsonl";
const DEFAULT_RAW_ANCHORS_PATH =
  "docs/data/insight-pointer-expanded-2026-07-09/anchors.jsonl";
const DEFAULT_OUTPUT_DIR =
  "docs/data/insight-pointer-risk-audit-2026-07-13";
const DEFAULT_SOURCE_SNAPSHOT_DIR = `${DEFAULT_OUTPUT_DIR}/source-snapshot`;
const DEFAULT_SOURCE_SNAPSHOT_MANIFEST_PATH =
  `${DEFAULT_SOURCE_SNAPSHOT_DIR}/manifest.json`;
const COMPACT_CANDIDATES_FILE = "candidates.jsonl";
const COMPACT_CONFLICT_CLAIMS_FILE = "conflict-claims.jsonl";
const EXCLUDED_POINTER_IDS = ["frozen_fish"];
const EXPECTED_POINTER_COUNT = 51;
const EXPECTED_CANDIDATE_COUNT = 20_983;
const AUDIT_AS_OF = "2026-07-13";
const SOURCE_SNAPSHOT_GENERATED_AT = "2026-07-09T11:53:25.818Z";
const SOURCE_SNAPSHOT_DATABASE = "meital_combined_top10_local_20260629";
const EXPECTED_RAW_INPUTS = {
  anchors: {
    path: DEFAULT_RAW_ANCHORS_PATH,
    sha256:
      "sha256:ffc7a48f36222e46c25ece072960a79caf022e887fe0c8cdee67cb4d98fc41f9",
  },
  approvedCanonicalCandidates: {
    path: DEFAULT_RAW_CANDIDATES_PATH,
    sha256:
      "sha256:2181cab44337e033b311178d7ef88a6fb9887523b614dfa41f249dcdc2e5c5dd",
  },
} as const;

interface ApprovedCandidateArtifactRow {
  candidate?: {
    canonicalProductId?: string | null;
    productName?: string | null;
  };
  catalogEvidence?: Array<{
    canonicalName?: string | null;
    normalizedName?: string | null;
    priceRowCount?: number | null;
    sourceItemName?: string | null;
    sourceProductId?: string | null;
    storeCount?: number | null;
  }>;
  pointerId?: string;
}

interface AnchorArtifactRow {
  candidate?: { canonicalProductId?: string | null };
  pointerId?: string;
}

export interface SemanticPointerRiskCompactSourceManifest {
  artifactKind: "semantic_pointer_collision_risk_compact_source_snapshot";
  artifactVersion: "1.0";
  compactInputs: {
    candidates: {
      dataHash: string;
      path: string;
      rowCount: number;
      sha256: string;
    };
    conflictClaims: {
      dataHash: string;
      path: string;
      rowCount: number;
      sha256: string;
    };
  };
  pointerSpecs: {
    authority: "current_code_registry:INSIGHT_POINTER_PROOF_SPECS";
    sha256: string;
  };
  rawProvenance: {
    databaseSnapshot: string;
    generatedAt: string;
    inputs: {
      anchors: { path: string; sha256: string };
      approvedCanonicalCandidates: { path: string; sha256: string };
    };
  };
  sourceSnapshotId: string;
}

interface AuditCliOptions {
  outputDir: string;
  rawAnchorsPath: string;
  rawCandidatesPath: string;
  rebuildSourceSnapshot: boolean;
  sourceSnapshotManifestPath: string;
}

export async function runSemanticPointerCollisionRiskAudit(
  options: AuditCliOptions,
): Promise<Record<string, unknown>> {
  const pointerSpecs = INSIGHT_POINTER_PROOF_SPECS.map((spec) =>
    structuredClone(spec),
  );
  const specSnapshot = pointerSpecs
    .filter((spec) => !EXCLUDED_POINTER_IDS.includes(spec.pointerId))
    .sort((left, right) => compareCodePoints(left.pointerId, right.pointerId));
  const pointerSpecsInput = {
    authority:
      "current_code_registry:INSIGHT_POINTER_PROOF_SPECS" as const,
    sha256: semanticPointerRiskAuditHash("pointer_specs", specSnapshot),
  };
  if (options.rebuildSourceSnapshot) {
    await rebuildSemanticPointerRiskCompactSourceSnapshot({
      manifestPath: options.sourceSnapshotManifestPath,
      pointerSpecs: pointerSpecsInput,
      rawAnchorsPath: options.rawAnchorsPath,
      rawCandidatesPath: options.rawCandidatesPath,
    });
  }
  const sourceSnapshot = await readSemanticPointerRiskCompactSourceSnapshot(
    options.sourceSnapshotManifestPath,
    pointerSpecsInput,
  );
  const { candidates, conflictClaims } = sourceSnapshot;
  const audit = buildSemanticPointerRiskAudit({
    candidates,
    conflictClaims,
    excludedPointerIds: EXCLUDED_POINTER_IDS,
    pointerSpecs,
  });
  assert(
    audit.summary.pointerCount === EXPECTED_POINTER_COUNT,
    `Expected ${EXPECTED_POINTER_COUNT} non-fish pointers, received ${audit.summary.pointerCount}.`,
  );
  assert(
    audit.summary.candidateCount === EXPECTED_CANDIDATE_COUNT,
    `Expected ${EXPECTED_CANDIDATE_COUNT.toLocaleString("en-US")} frozen non-fish v1 candidates, received ${audit.summary.candidateCount}.`,
  );
  assert(
    audit.summary.confirmedBugCount === 0,
    "The heuristic audit must not manufacture confirmed bugs.",
  );

  const inputs = {
    compactSourceSnapshot: {
      candidates: sourceSnapshot.manifest.compactInputs.candidates,
      conflictClaims: sourceSnapshot.manifest.compactInputs.conflictClaims,
      manifest: {
        path: repoRelative(options.sourceSnapshotManifestPath),
        sha256: sourceSnapshot.manifestHash,
      },
      sourceSnapshotId: sourceSnapshot.manifest.sourceSnapshotId,
    },
    pointerSpecs: pointerSpecsInput,
    rawProvenance: sourceSnapshot.manifest.rawProvenance,
  };
  const scopeSafety = {
    customerFacingClaimsWritten: false,
    databaseWritesPerformed: false,
    precisionRecallClaimed: false,
    runtimeInsightsActivated: false,
    runtimeMatchingChanged: false,
    storePricesWritten: false,
  };
  const rankedJsonl = jsonLines(audit.pointers);
  const queueJsonl = jsonLines(audit.reviewQueue);
  const rankedMarkdown = buildRankedMarkdown(audit.pointers, audit.summary);
  const universeManifest = buildSemanticPointerRiskUniverseManifest(
    candidates,
    conflictClaims,
    inputs,
  );
  const universeManifestText = prettyJson(universeManifest);
  const readme = buildReadme(audit.summary, inputs, universeManifest);
  const summaryArtifact = {
    artifactKind: "semantic_pointer_collision_risk_audit",
    artifactVersion: "1.0",
    asOf: AUDIT_AS_OF,
    audit: {
      algorithmVersion: audit.algorithmVersion,
      excludedPointerIds: audit.excludedPointerIds,
      lexicalSignalIsProbability: false,
      summary: audit.summary,
    },
    inputs,
    scopeSafety,
    topRankedPointers: audit.pointers.slice(0, 15),
  };
  const summaryText = prettyJson(summaryArtifact);
  const outputTexts = {
    "README.md": readme,
    "ranked-pointers.jsonl": rankedJsonl,
    "ranked-pointers.md": rankedMarkdown,
    "review-queue.jsonl": queueJsonl,
    "summary.json": summaryText,
    "universe-manifest.json": universeManifestText,
  };
  const outputHashes = Object.fromEntries(
    Object.entries(outputTexts).map(([name, contents]) => [
      name,
      sha256Text(contents),
    ]),
  );
  const manifest = {
    artifactKind: "semantic_pointer_collision_risk_audit_manifest",
    artifactVersion: "1.0",
    asOf: AUDIT_AS_OF,
    counts: {
      frozenV1CandidateCount: audit.summary.candidateCount,
      preDedupeOverlapClaimCount: conflictClaims.length,
      pointerCount: audit.summary.pointerCount,
      reviewCandidateCount: audit.summary.reviewCandidateCount,
    },
    inputs,
    outputHashes,
    reportHash: semanticPointerRiskAuditHash("risk_audit", audit),
    scopeSafety,
  };
  await mkdir(options.outputDir, { recursive: true });
  await Promise.all([
    ...Object.entries(outputTexts).map(([name, contents]) =>
      writeFile(path.join(options.outputDir, name), contents, "utf8"),
    ),
    writeFile(
      path.join(options.outputDir, "manifest.json"),
      prettyJson(manifest),
      "utf8",
    ),
  ]);
  return {
    manifest,
    outputDir: repoRelative(options.outputDir),
    summary: audit.summary,
    topRankedPointers: audit.pointers.slice(0, 15).map((pointer) => ({
      displayTerm: pointer.displayTerm,
      pointerId: pointer.pointerId,
      lexicalSignalScore: pointer.lexicalSignalScore,
      reviewPriorityScore: pointer.reviewPriorityScore,
      signalBand: pointer.signalBand,
    })),
  };
}

export function buildSemanticPointerRiskUniverseManifest(
  candidates: SemanticPointerRiskCandidate[],
  conflictClaims: SemanticPointerRiskConflictClaim[],
  inputs: {
    compactSourceSnapshot: {
      candidates: { path: string; sha256: string };
      conflictClaims: { path: string; sha256: string };
      manifest: { path: string; sha256: string };
      sourceSnapshotId: string;
    };
    pointerSpecs: { authority: string; sha256: string };
    rawProvenance: SemanticPointerRiskCompactSourceManifest["rawProvenance"];
  },
) {
  const candidateIdsByPointer = new Map<string, string[]>();
  for (const candidate of candidates) {
    if (EXCLUDED_POINTER_IDS.includes(candidate.pointerId)) continue;
    const ids = candidateIdsByPointer.get(candidate.pointerId) ?? [];
    ids.push(candidate.canonicalProductId);
    candidateIdsByPointer.set(candidate.pointerId, ids);
  }
  const pointerUniverses = [...candidateIdsByPointer.entries()]
    .map(([pointerId, ids]) => {
      const canonicalProductIds = uniqueSorted(ids);
      return {
        canonicalIdSetHash: semanticPointerRiskAuditHash(
          "risk_audit_pointer_canonical_ids",
          { canonicalProductIds, pointerId },
        ),
        candidateCanonicalCount: canonicalProductIds.length,
        pointerId,
      };
    })
    .sort((left, right) => compareCodePoints(left.pointerId, right.pointerId));
  const conflictUniverse = conflictClaims.map((claim) => ({
    canonicalProductId: claim.canonicalProductId,
    pointerIds: [...claim.pointerIds].sort(compareCodePoints),
  }));
  const sourceSnapshot = {
    compactInputs: inputs.compactSourceSnapshot,
    pointerSpecs: inputs.pointerSpecs,
    rawProvenance: inputs.rawProvenance,
  };
  return {
    artifactKind: "semantic_pointer_collision_risk_universe_manifest",
    artifactVersion: "1.0",
    asOf: AUDIT_AS_OF,
    conflictUniverse: {
      claimCount: conflictUniverse.length,
      claimSetHash: semanticPointerRiskAuditHash(
        "risk_audit_conflict_claims",
        conflictUniverse,
      ),
    },
    excludedPointerIds: [...EXCLUDED_POINTER_IDS],
    pointerUniverses,
    retrieval: {
      auditCommand: "pnpm --dir web insights:audit:pointer-risk",
      auditMethod:
        "read_tracked_compact_snapshot_and_verify_manifest_hashes_before_audit",
      rawRebuildCommand:
        "pnpm --dir web insights:audit:pointer-risk --rebuild-source-snapshot",
      rawRetrievalCommand:
        "pnpm --dir web insights:proof:pointers -- --database-url postgresql:///meital_combined_top10_local_20260629 --output-dir docs/data/insight-pointer-expanded-2026-07-09 --no-anchor-limit --example-limit 12 --format json",
      requiredTrackedFiles: [
        DEFAULT_SOURCE_SNAPSHOT_MANIFEST_PATH,
        `${DEFAULT_SOURCE_SNAPSHOT_DIR}/${COMPACT_CANDIDATES_FILE}`,
        `${DEFAULT_SOURCE_SNAPSHOT_DIR}/${COMPACT_CONFLICT_CLAIMS_FILE}`,
      ],
      verification:
        "Normal audit verifies tracked compact byte hashes, canonical data hashes, row counts, source snapshot ID, and current pointer-spec hash. Raw rebuild additionally rejects unless both ignored raw files reproduce the hard-coded July 9 SHA-256 hashes.",
    },
    sourceSnapshot,
    sourceSnapshotId: inputs.compactSourceSnapshot.sourceSnapshotId,
    universeHash: semanticPointerRiskAuditHash("risk_audit_universe", {
      conflictUniverse,
      pointerUniverses,
      sourceSnapshot,
    }),
  };
}

export function buildSemanticPointerRiskCompactSourceSnapshot(input: {
  candidates: SemanticPointerRiskCandidate[];
  conflictClaims: SemanticPointerRiskConflictClaim[];
  manifestPath: string;
  pointerSpecs: SemanticPointerRiskCompactSourceManifest["pointerSpecs"];
}): {
  candidates: SemanticPointerRiskCandidate[];
  candidatesText: string;
  conflictClaims: SemanticPointerRiskConflictClaim[];
  conflictClaimsText: string;
  manifest: SemanticPointerRiskCompactSourceManifest;
} {
  const candidates = canonicalizeCompactCandidates(input.candidates);
  const conflictClaims = canonicalizeCompactConflictClaims(
    input.conflictClaims,
  );
  const candidatesText = jsonLines(candidates);
  const conflictClaimsText = jsonLines(conflictClaims);
  const snapshotDir = path.dirname(input.manifestPath);
  const manifestBase = {
    artifactKind:
      "semantic_pointer_collision_risk_compact_source_snapshot" as const,
    artifactVersion: "1.0" as const,
    compactInputs: {
      candidates: {
        dataHash: semanticPointerRiskAuditHash(
          "risk_audit_compact_candidates",
          candidates,
        ),
        path: repoRelative(path.join(snapshotDir, COMPACT_CANDIDATES_FILE)),
        rowCount: candidates.length,
        sha256: sha256Text(candidatesText),
      },
      conflictClaims: {
        dataHash: semanticPointerRiskAuditHash(
          "risk_audit_compact_conflict_claims",
          conflictClaims,
        ),
        path: repoRelative(
          path.join(snapshotDir, COMPACT_CONFLICT_CLAIMS_FILE),
        ),
        rowCount: conflictClaims.length,
        sha256: sha256Text(conflictClaimsText),
      },
    },
    pointerSpecs: input.pointerSpecs,
    rawProvenance: expectedRawProvenance(),
  };
  const manifest: SemanticPointerRiskCompactSourceManifest = {
    ...manifestBase,
    sourceSnapshotId: semanticPointerRiskAuditHash(
      "risk_audit_compact_source_snapshot",
      manifestBase,
    ),
  };
  return {
    candidates,
    candidatesText,
    conflictClaims,
    conflictClaimsText,
    manifest,
  };
}

export async function rebuildSemanticPointerRiskCompactSourceSnapshot(input: {
  manifestPath: string;
  pointerSpecs: SemanticPointerRiskCompactSourceManifest["pointerSpecs"];
  rawAnchorsPath: string;
  rawCandidatesPath: string;
}): Promise<SemanticPointerRiskCompactSourceManifest> {
  const [rawAnchorsHash, rawCandidatesHash] = await Promise.all([
    hashFileWithContext(input.rawAnchorsPath, "raw anchors"),
    hashFileWithContext(input.rawCandidatesPath, "raw approved candidates"),
  ]);
  assert(
    rawAnchorsHash === EXPECTED_RAW_INPUTS.anchors.sha256,
    `Raw anchors hash mismatch: expected ${EXPECTED_RAW_INPUTS.anchors.sha256}, received ${rawAnchorsHash}. Refusing to rebuild the tracked snapshot.`,
  );
  assert(
    rawCandidatesHash ===
      EXPECTED_RAW_INPUTS.approvedCanonicalCandidates.sha256,
    `Raw approved-candidates hash mismatch: expected ${EXPECTED_RAW_INPUTS.approvedCanonicalCandidates.sha256}, received ${rawCandidatesHash}. Refusing to rebuild the tracked snapshot.`,
  );
  const [rawCandidates, rawConflictClaims] = await Promise.all([
    readRawApprovedCandidates(input.rawCandidatesPath),
    readRawConflictClaims(input.rawAnchorsPath),
  ]);
  const snapshot = buildSemanticPointerRiskCompactSourceSnapshot({
    candidates: rawCandidates,
    conflictClaims: rawConflictClaims,
    manifestPath: input.manifestPath,
    pointerSpecs: input.pointerSpecs,
  });
  const roundTripCandidates = readCompactCandidatesText(
    snapshot.candidatesText,
    snapshot.manifest.compactInputs.candidates.path,
  );
  const roundTripConflictClaims = readCompactConflictClaimsText(
    snapshot.conflictClaimsText,
    snapshot.manifest.compactInputs.conflictClaims.path,
  );
  assert(
    semanticPointerRiskAuditHash(
      "risk_audit_compact_candidates",
      roundTripCandidates,
    ) === snapshot.manifest.compactInputs.candidates.dataHash,
    "Compact candidate snapshot changed semantic data during serialization.",
  );
  assert(
    semanticPointerRiskAuditHash(
      "risk_audit_compact_conflict_claims",
      roundTripConflictClaims,
    ) === snapshot.manifest.compactInputs.conflictClaims.dataHash,
    "Compact conflict snapshot changed semantic data during serialization.",
  );
  await mkdir(path.dirname(input.manifestPath), { recursive: true });
  await Promise.all([
    writeFile(
      resolveSnapshotInput(snapshot.manifest.compactInputs.candidates.path),
      snapshot.candidatesText,
      "utf8",
    ),
    writeFile(
      resolveSnapshotInput(
        snapshot.manifest.compactInputs.conflictClaims.path,
      ),
      snapshot.conflictClaimsText,
      "utf8",
    ),
  ]);
  await writeFile(input.manifestPath, prettyJson(snapshot.manifest), "utf8");
  return snapshot.manifest;
}

export async function readSemanticPointerRiskCompactSourceSnapshot(
  manifestPath: string,
  expectedPointerSpecs: SemanticPointerRiskCompactSourceManifest["pointerSpecs"],
): Promise<{
  candidates: SemanticPointerRiskCandidate[];
  conflictClaims: SemanticPointerRiskConflictClaim[];
  manifest: SemanticPointerRiskCompactSourceManifest;
  manifestHash: string;
}> {
  const manifestText = await readTextWithContext(
    manifestPath,
    "compact source manifest",
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestText);
  } catch (error) {
    throw new Error(
      `Invalid compact source manifest ${repoRelative(manifestPath)}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const manifest = validateCompactSourceManifest(
    parsed,
    expectedPointerSpecs,
  );
  assert(
    manifestText === prettyJson(manifest),
    "Compact source manifest is not in canonical byte form.",
  );
  const candidatesPath = resolveSnapshotInput(
    manifest.compactInputs.candidates.path,
  );
  const conflictClaimsPath = resolveSnapshotInput(
    manifest.compactInputs.conflictClaims.path,
  );
  const [candidatesText, conflictClaimsText] = await Promise.all([
    readTextWithContext(candidatesPath, "compact candidates"),
    readTextWithContext(conflictClaimsPath, "compact conflict claims"),
  ]);
  assert(
    sha256Text(candidatesText) === manifest.compactInputs.candidates.sha256,
    `Compact candidates hash mismatch for ${repoRelative(candidatesPath)}.`,
  );
  assert(
    sha256Text(conflictClaimsText) ===
      manifest.compactInputs.conflictClaims.sha256,
    `Compact conflict-claims hash mismatch for ${repoRelative(conflictClaimsPath)}.`,
  );
  const candidates = readCompactCandidatesText(
    candidatesText,
    manifest.compactInputs.candidates.path,
  );
  const conflictClaims = readCompactConflictClaimsText(
    conflictClaimsText,
    manifest.compactInputs.conflictClaims.path,
  );
  assert(
    candidates.length === manifest.compactInputs.candidates.rowCount,
    `Compact candidate row-count mismatch: expected ${manifest.compactInputs.candidates.rowCount}, received ${candidates.length}.`,
  );
  assert(
    conflictClaims.length === manifest.compactInputs.conflictClaims.rowCount,
    `Compact conflict-claim row-count mismatch: expected ${manifest.compactInputs.conflictClaims.rowCount}, received ${conflictClaims.length}.`,
  );
  assert(
    semanticPointerRiskAuditHash(
      "risk_audit_compact_candidates",
      candidates,
    ) === manifest.compactInputs.candidates.dataHash,
    "Compact candidate canonical-data hash mismatch.",
  );
  assert(
    semanticPointerRiskAuditHash(
      "risk_audit_compact_conflict_claims",
      conflictClaims,
    ) === manifest.compactInputs.conflictClaims.dataHash,
    "Compact conflict-claim canonical-data hash mismatch.",
  );
  assert(
    candidatesText === jsonLines(canonicalizeCompactCandidates(candidates)),
    "Compact candidates are not in canonical byte order.",
  );
  assert(
    conflictClaimsText ===
      jsonLines(canonicalizeCompactConflictClaims(conflictClaims)),
    "Compact conflict claims are not in canonical byte order.",
  );
  return {
    candidates,
    conflictClaims,
    manifest,
    manifestHash: sha256Text(manifestText),
  };
}

async function readRawApprovedCandidates(
  inputPath: string,
): Promise<SemanticPointerRiskCandidate[]> {
  const candidates: SemanticPointerRiskCandidate[] = [];
  await forEachJsonLine<ApprovedCandidateArtifactRow>(
    inputPath,
    (row, lineNumber) => {
      const pointerId = requiredText(row.pointerId, "pointerId", lineNumber);
      const canonicalProductId = requiredText(
        row.candidate?.canonicalProductId,
        "candidate.canonicalProductId",
        lineNumber,
      );
      const evidence = Array.isArray(row.catalogEvidence)
        ? row.catalogEvidence
        : [];
      const canonicalNameVariants = uniqueSorted(
        evidence
          .map((entry) => entry.canonicalName?.trim() ?? "")
          .filter(Boolean),
      );
      const canonicalName =
        row.candidate?.productName?.trim() || canonicalNameVariants[0] || null;
      candidates.push({
        canonicalName,
        canonicalNameVariants,
        canonicalProductId,
        pointerId,
        sourceEvidence: evidence.map((entry, index) => ({
          normalizedName: entry.normalizedName?.trim() || null,
          priceRowCount: finiteNonNegative(entry.priceRowCount),
          sourceItemName: entry.sourceItemName?.trim() || null,
          sourceProductId:
            entry.sourceProductId?.trim() ||
            `missing_source_product:${canonicalProductId}:${index}`,
          storeCount: finiteNonNegative(entry.storeCount),
        })),
      });
    },
  );
  return candidates;
}

async function readRawConflictClaims(
  inputPath: string,
): Promise<SemanticPointerRiskConflictClaim[]> {
  const claims = new Map<string, Set<string>>();
  await forEachJsonLine<AnchorArtifactRow>(inputPath, (row) => {
    const canonicalProductId = row.candidate?.canonicalProductId?.trim();
    const pointerId = row.pointerId?.trim();
    if (!canonicalProductId || !pointerId) return;
    const pointers = claims.get(canonicalProductId) ?? new Set<string>();
    pointers.add(pointerId);
    claims.set(canonicalProductId, pointers);
  });
  return [...claims.entries()]
    .filter(([, pointerIds]) => pointerIds.size > 1)
    .map(([canonicalProductId, pointerIds]) => ({
      canonicalProductId,
      pointerIds: [...pointerIds].sort(compareCodePoints),
    }))
    .sort((left, right) =>
      compareCodePoints(left.canonicalProductId, right.canonicalProductId),
    );
}

function validateCompactSourceManifest(
  value: unknown,
  expectedPointerSpecs: SemanticPointerRiskCompactSourceManifest["pointerSpecs"],
): SemanticPointerRiskCompactSourceManifest {
  assertRecord(value, "compact source manifest");
  assert(
    value.artifactKind ===
      "semantic_pointer_collision_risk_compact_source_snapshot",
    "Unexpected compact source manifest artifactKind.",
  );
  assert(
    value.artifactVersion === "1.0",
    "Unexpected compact source manifest artifactVersion.",
  );
  assertRecord(value.compactInputs, "compactInputs");
  const compactInputs = {
    candidates: compactInputBinding(
      value.compactInputs.candidates,
      "compactInputs.candidates",
    ),
    conflictClaims: compactInputBinding(
      value.compactInputs.conflictClaims,
      "compactInputs.conflictClaims",
    ),
  };
  assertRecord(value.pointerSpecs, "pointerSpecs");
  const pointerSpecs = {
    authority: requiredExactText(
      value.pointerSpecs.authority,
      "pointerSpecs.authority",
    ),
    sha256: requiredSha256(value.pointerSpecs.sha256, "pointerSpecs.sha256"),
  } as SemanticPointerRiskCompactSourceManifest["pointerSpecs"];
  assert(
    stableRiskStringify(pointerSpecs) ===
      stableRiskStringify(expectedPointerSpecs),
    `Compact source pointer-spec hash mismatch: expected ${expectedPointerSpecs.sha256}, received ${pointerSpecs.sha256}.`,
  );
  const rawProvenance = parseRawProvenance(value.rawProvenance);
  assert(
    stableRiskStringify(rawProvenance) ===
      stableRiskStringify(expectedRawProvenance()),
    "Compact source raw provenance does not match the frozen July 9 input hashes.",
  );
  const sourceSnapshotId = requiredSha256(
    value.sourceSnapshotId,
    "sourceSnapshotId",
  );
  const manifestBase = {
    artifactKind:
      "semantic_pointer_collision_risk_compact_source_snapshot" as const,
    artifactVersion: "1.0" as const,
    compactInputs,
    pointerSpecs,
    rawProvenance,
  };
  const expectedSourceSnapshotId = semanticPointerRiskAuditHash(
    "risk_audit_compact_source_snapshot",
    manifestBase,
  );
  assert(
    sourceSnapshotId === expectedSourceSnapshotId,
    `Compact source snapshot ID mismatch: expected ${expectedSourceSnapshotId}, received ${sourceSnapshotId}.`,
  );
  return { ...manifestBase, sourceSnapshotId };
}

function compactInputBinding(value: unknown, label: string) {
  assertRecord(value, label);
  return {
    dataHash: requiredSha256(value.dataHash, `${label}.dataHash`),
    path: requiredExactText(value.path, `${label}.path`),
    rowCount: requiredNonNegativeInteger(value.rowCount, `${label}.rowCount`),
    sha256: requiredSha256(value.sha256, `${label}.sha256`),
  };
}

function parseRawProvenance(
  value: unknown,
): SemanticPointerRiskCompactSourceManifest["rawProvenance"] {
  assertRecord(value, "rawProvenance");
  assertRecord(value.inputs, "rawProvenance.inputs");
  assertRecord(value.inputs.anchors, "rawProvenance.inputs.anchors");
  assertRecord(
    value.inputs.approvedCanonicalCandidates,
    "rawProvenance.inputs.approvedCanonicalCandidates",
  );
  return {
    databaseSnapshot: requiredExactText(
      value.databaseSnapshot,
      "rawProvenance.databaseSnapshot",
    ),
    generatedAt: requiredExactText(
      value.generatedAt,
      "rawProvenance.generatedAt",
    ),
    inputs: {
      anchors: {
        path: requiredExactText(
          value.inputs.anchors.path,
          "rawProvenance.inputs.anchors.path",
        ),
        sha256: requiredSha256(
          value.inputs.anchors.sha256,
          "rawProvenance.inputs.anchors.sha256",
        ),
      },
      approvedCanonicalCandidates: {
        path: requiredExactText(
          value.inputs.approvedCanonicalCandidates.path,
          "rawProvenance.inputs.approvedCanonicalCandidates.path",
        ),
        sha256: requiredSha256(
          value.inputs.approvedCanonicalCandidates.sha256,
          "rawProvenance.inputs.approvedCanonicalCandidates.sha256",
        ),
      },
    },
  };
}

function readCompactCandidatesText(
  contents: string,
  label: string,
): SemanticPointerRiskCandidate[] {
  return parseJsonLines(contents, label, (value, lineNumber) => {
    assertRecord(value, `${label}:${lineNumber}`);
    const canonicalName = nullableExactText(
      value.canonicalName,
      `${label}:${lineNumber}.canonicalName`,
    );
    assert(
      Array.isArray(value.canonicalNameVariants) &&
        value.canonicalNameVariants.every(
          (entry) => typeof entry === "string" && entry.length > 0,
        ),
      `Expected ${label}:${lineNumber}.canonicalNameVariants to be a string array.`,
    );
    assert(
      Array.isArray(value.sourceEvidence),
      `Expected ${label}:${lineNumber}.sourceEvidence to be an array.`,
    );
    return {
      canonicalName,
      canonicalNameVariants: value.canonicalNameVariants,
      canonicalProductId: requiredExactText(
        value.canonicalProductId,
        `${label}:${lineNumber}.canonicalProductId`,
      ),
      pointerId: requiredExactText(
        value.pointerId,
        `${label}:${lineNumber}.pointerId`,
      ),
      sourceEvidence: value.sourceEvidence.map((evidence, index) => {
        const evidenceLabel = `${label}:${lineNumber}.sourceEvidence[${index}]`;
        assertRecord(evidence, evidenceLabel);
        return {
          normalizedName: nullableExactText(
            evidence.normalizedName,
            `${evidenceLabel}.normalizedName`,
          ),
          priceRowCount: requiredFiniteNonNegative(
            evidence.priceRowCount,
            `${evidenceLabel}.priceRowCount`,
          ),
          sourceItemName: nullableExactText(
            evidence.sourceItemName,
            `${evidenceLabel}.sourceItemName`,
          ),
          sourceProductId: requiredExactText(
            evidence.sourceProductId,
            `${evidenceLabel}.sourceProductId`,
          ),
          storeCount: requiredFiniteNonNegative(
            evidence.storeCount,
            `${evidenceLabel}.storeCount`,
          ),
        };
      }),
    };
  });
}

function readCompactConflictClaimsText(
  contents: string,
  label: string,
): SemanticPointerRiskConflictClaim[] {
  return parseJsonLines(contents, label, (value, lineNumber) => {
    assertRecord(value, `${label}:${lineNumber}`);
    assert(
      Array.isArray(value.pointerIds) &&
        value.pointerIds.length > 1 &&
        value.pointerIds.every(
          (entry) => typeof entry === "string" && entry.length > 0,
        ),
      `Expected ${label}:${lineNumber}.pointerIds to contain at least two pointer IDs.`,
    );
    return {
      canonicalProductId: requiredExactText(
        value.canonicalProductId,
        `${label}:${lineNumber}.canonicalProductId`,
      ),
      pointerIds: value.pointerIds,
    };
  });
}

function parseJsonLines<T>(
  contents: string,
  label: string,
  parse: (value: unknown, lineNumber: number) => T,
): T[] {
  const values: T[] = [];
  for (const [index, line] of contents.split("\n").entries()) {
    if (!line.trim()) continue;
    try {
      values.push(parse(JSON.parse(line), index + 1));
    } catch (error) {
      throw new Error(
        `Invalid compact JSONL record at ${label}:${index + 1}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return values;
}

function canonicalizeCompactCandidates(
  candidates: SemanticPointerRiskCandidate[],
): SemanticPointerRiskCandidate[] {
  return candidates
    .map((candidate) => ({
      canonicalName: candidate.canonicalName,
      canonicalNameVariants: uniqueSorted(
        candidate.canonicalNameVariants ?? [],
      ),
      canonicalProductId: candidate.canonicalProductId,
      pointerId: candidate.pointerId,
      sourceEvidence: candidate.sourceEvidence
        .map((evidence) => ({ ...evidence }))
        .sort((left, right) =>
          compareCodePoints(
            stableRiskStringify(left),
            stableRiskStringify(right),
          ),
        ),
    }))
    .sort(
      (left, right) =>
        compareCodePoints(left.pointerId, right.pointerId) ||
        compareCodePoints(left.canonicalProductId, right.canonicalProductId),
    );
}

function canonicalizeCompactConflictClaims(
  claims: SemanticPointerRiskConflictClaim[],
): SemanticPointerRiskConflictClaim[] {
  return claims
    .map((claim) => ({
      canonicalProductId: claim.canonicalProductId,
      pointerIds: uniqueSorted(claim.pointerIds),
    }))
    .sort((left, right) =>
      compareCodePoints(left.canonicalProductId, right.canonicalProductId),
    );
}

function expectedRawProvenance(): SemanticPointerRiskCompactSourceManifest["rawProvenance"] {
  return {
    databaseSnapshot: SOURCE_SNAPSHOT_DATABASE,
    generatedAt: SOURCE_SNAPSHOT_GENERATED_AT,
    inputs: {
      anchors: { ...EXPECTED_RAW_INPUTS.anchors },
      approvedCanonicalCandidates: {
        ...EXPECTED_RAW_INPUTS.approvedCanonicalCandidates,
      },
    },
  };
}

async function forEachJsonLine<T>(
  inputPath: string,
  callback: (row: T, lineNumber: number) => void,
): Promise<void> {
  const lines = createInterface({
    crlfDelay: Infinity,
    input: createReadStream(inputPath, { encoding: "utf8" }),
  });
  let lineNumber = 0;
  for await (const line of lines) {
    lineNumber += 1;
    if (!line.trim()) continue;
    try {
      callback(JSON.parse(line) as T, lineNumber);
    } catch (error) {
      throw new Error(
        `Invalid JSONL record at ${repoRelative(inputPath)}:${lineNumber}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

async function hashFile(inputPath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(inputPath)) hash.update(chunk);
  return `sha256:${hash.digest("hex")}`;
}

async function hashFileWithContext(
  inputPath: string,
  label: string,
): Promise<string> {
  try {
    return await hashFile(inputPath);
  } catch (error) {
    throw new Error(
      `Unable to read ${label} ${repoRelative(inputPath)}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function readTextWithContext(
  inputPath: string,
  label: string,
): Promise<string> {
  try {
    return await readFile(inputPath, "utf8");
  } catch (error) {
    throw new Error(
      `Unable to read ${label} ${repoRelative(inputPath)}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function resolveSnapshotInput(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function buildRankedMarkdown(
  pointers: SemanticPointerRiskPointerResult[],
  summary: {
    pointerCount: number;
    signalBandCounts: Record<string, number>;
  },
): string {
  const rows = pointers.map(
    (pointer, index) =>
      `| ${index + 1} | \`${pointer.pointerId}\` | ${escapeTable(pointer.displayTerm)} | ${pointer.signalBand} | ${pointer.lexicalSignalScore} | ${pointer.exposureScore} | ${pointer.reviewPriorityScore} | ${pointer.evidence.candidateCanonicalCount} | ${pointer.evidence.sourceDependencyCount} | ${pointer.evidence.strictContainmentCount} | ${pointer.evidence.preDedupeOverlapCanonicalCount} |`,
  );
  return `# Inside Category pointer collision-risk ranking

Audit date: ${AUDIT_AS_OF}. Pointers ranked: ${summary.pointerCount}. Frozen fish is excluded because it is already the reviewed v2 calibration pilot.

Rows are ordered globally by review priority after any confirmed incident; signal band is not the primary sort key. Scores order review work and are not probabilities. \`lower_signal\` requires zero observed direct dependency signals, but is not semantic approval or permission to defer. \`insufficient_evidence\` means the frozen evidence was incomplete.

Pre-deduplication overlaps are symmetric pair-level evidence. They remain visible for review but do not add lexical-signal points or determine a pointer band because this pass cannot attribute which pointer is overly broad.

Signal-band counts: ${Object.entries(summary.signalBandCounts)
    .map(([band, count]) => `${band}=${count}`)
    .join(", ")}.

| Rank | Pointer | Display term | Signal band | Lexical signal | Exposure | Review priority | Frozen v1 candidates | Source-dependent | Containment | Pre-dedupe overlaps |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
${rows.join("\n")}
`;
}

function buildReadme(
  summary: {
    candidateCount: number;
    confirmedBugCount: number;
    pointerCount: number;
    reviewCandidateCount: number;
    signalCounts: {
      preDedupeOverlap: number;
      sourceAliasDisagreement: number;
      sourceDependency: number;
      sourceOrSplitDependency: number;
      splitField: number;
      strictContainmentCollision: number;
    };
    signalBandCounts: Record<string, number>;
  },
  inputs: Record<string, unknown>,
  universeManifest: ReturnType<
    typeof buildSemanticPointerRiskUniverseManifest
  >,
): string {
  return `# Semantic pointer collision-risk audit (${AUDIT_AS_OF})

This is the decision gate after generalizing the fish corpus/smoke tooling. It ranks all ${summary.pointerCount} remaining v1 Inside Category pointers across ${summary.candidateCount.toLocaleString("en-US")} frozen exact-canonical candidates from the July 9 artifact.

## What the audit means

- It detects source-only matches, strict word containment, split-field matches, source disagreement, display-copy context not enforced by the v1 rule, canonical-name conflict, and pre-deduplication cross-pointer claims.
- A row in \`review-queue.jsonl\` is a \`heuristic_candidate\`, not a confirmed bug.
- \`lower_signal\` requires zero observed source-only, split-field, or containment dependencies. No signal band authorizes deferral, promotion, or semantic attestation; manual labels are still required before deciding to skip a term.
- Scope violations whose names contain an exact allowed token can evade lexical collision signals. This audit therefore prioritizes review but cannot establish that a term is safe.
- Pre-deduplication overlaps are symmetric pair-level evidence. They stay in the queue but do not add lexical-signal points or determine a pointer band without direction/compatibility review.
- The audit does not calculate precision or recall because the 51 terms do not yet have reviewed gold corpora.

Confirmed bugs produced by this pass: ${summary.confirmedBugCount}. Review candidates: ${summary.reviewCandidateCount}. Signal-band counts: ${Object.entries(summary.signalBandCounts)
    .map(([band, count]) => `${band}=${count}`)
    .join(", ")}.

Observed signals: ${summary.signalCounts.sourceDependency} source-only canonical mismatches plus ${summary.signalCounts.splitField} split-field dependencies (${summary.signalCounts.sourceOrSplitDependency} combined), ${summary.signalCounts.strictContainmentCollision} collision-shaped containment candidates, ${summary.signalCounts.sourceAliasDisagreement} source-alias disagreements, and ${summary.signalCounts.preDedupeOverlap} frozen candidates with pre-deduplication cross-pointer overlaps.

## Reproducibility and safety

Inputs are hash-bound in \`manifest.json\`: ${Object.keys(inputs).join(", ")}. The tracked \`source-snapshot/\` contains only fields consumed by this audit and is bound to source snapshot \`${universeManifest.sourceSnapshotId}\`, its byte hashes, canonical-data hashes, row counts, the original raw hashes, and the current pointer-spec hash. \`universe-manifest.json\` additionally binds every pointer's exact canonical-ID-set hash/count and the conflict-claim set.

Normal clean-checkout command: \`pnpm --dir web insights:audit:pointer-risk\`. It verifies and reads the tracked compact snapshot without the ignored raw files. Explicit raw refresh command: \`pnpm --dir web insights:audit:pointer-risk --rebuild-source-snapshot\`. Raw refresh is rejected unless both large ignored July 9 files reproduce their frozen SHA-256 hashes. With pnpm 10, do not insert a standalone \`--\`; this workspace passes it literally to the TypeScript CLI.

This command performs file reads and writes audit artifacts only. It does not write the database, activate runtime insights, alter runtime matching, create quarantine releases, generate promotion packets, run migrations, or deploy Railway.
`;
}

export function parseSemanticPointerCollisionRiskAuditArgs(
  argv: string[],
): AuditCliOptions {
  let rawInputOptionSeen = false;
  const options: AuditCliOptions = {
    outputDir: path.join(REPO_ROOT, DEFAULT_OUTPUT_DIR),
    rawAnchorsPath: path.join(REPO_ROOT, DEFAULT_RAW_ANCHORS_PATH),
    rawCandidatesPath: path.join(REPO_ROOT, DEFAULT_RAW_CANDIDATES_PATH),
    rebuildSourceSnapshot: false,
    sourceSnapshotManifestPath: path.join(
      REPO_ROOT,
      DEFAULT_SOURCE_SNAPSHOT_MANIFEST_PATH,
    ),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--raw-anchors") {
      rawInputOptionSeen = true;
      options.rawAnchorsPath = resolveInput(
        requiredValue(argv, ++index, argument),
      );
    } else if (argument === "--raw-candidates") {
      rawInputOptionSeen = true;
      options.rawCandidatesPath = resolveInput(
        requiredValue(argv, ++index, argument),
      );
    } else if (argument === "--rebuild-source-snapshot") {
      options.rebuildSourceSnapshot = true;
    } else if (argument === "--source-snapshot-manifest") {
      options.sourceSnapshotManifestPath = resolveInput(
        requiredValue(argv, ++index, argument),
      );
    } else if (argument === "--output-dir") {
      options.outputDir = resolveInput(
        requiredValue(argv, ++index, argument),
      );
    } else if (argument === "--help" || argument === "-h") {
      process.stdout.write(`Usage:
  tsx audit-semantic-pointer-collision-risk.ts [--source-snapshot-manifest <json>] [--output-dir <dir>]
  tsx audit-semantic-pointer-collision-risk.ts --rebuild-source-snapshot [--raw-candidates <jsonl>] [--raw-anchors <jsonl>] [--source-snapshot-manifest <json>]

Runs a deterministic, read-only evidence audit for all 51 non-fish v1 pointers.
Normal mode reads the tracked compact snapshot and does not require ignored raw files.
Raw rebuild mode verifies the frozen raw SHA-256 hashes before refreshing the compact snapshot.
The command writes files only; it never writes the database or changes runtime activation.
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  if (!options.rebuildSourceSnapshot && rawInputOptionSeen) {
    throw new Error(
      "--raw-anchors and --raw-candidates require --rebuild-source-snapshot.",
    );
  }
  return options;
}

function resolveInput(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function repoRelative(value: string): string {
  const resolved = path.resolve(value);
  const relative = path.relative(REPO_ROOT, resolved);
  if (
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    return resolved;
  }
  return relative.split(path.sep).join("/");
}

function requiredValue(argv: string[], index: number, option: string): string {
  const value = argv[index];
  if (!value?.trim() || value.startsWith("--")) {
    throw new Error(`${option} requires a value.`);
  }
  return value;
}

function requiredText(
  value: string | null | undefined,
  field: string,
  lineNumber: number,
): string {
  if (!value?.trim()) {
    throw new Error(`Missing ${field} at candidate line ${lineNumber}.`);
  }
  return value.trim();
}

function finiteNonNegative(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : 0;
}

function jsonLines(values: unknown[]): string {
  return values.length === 0
    ? ""
    : `${values.map((value) => stableRiskStringify(value)).join("\n")}\n`;
}

function prettyJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sha256Text(value: string): string {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex")}`;
}

function escapeTable(value: string): string {
  return value.replace(/\|/gu, "\\|").replace(/\r?\n/gu, " ");
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function assertRecord(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  assert(
    typeof value === "object" && value !== null && !Array.isArray(value),
    `Expected ${label} to be an object.`,
  );
}

function requiredExactText(value: unknown, label: string): string {
  assert(
    typeof value === "string" && value.length > 0 && value.trim() === value,
    `Expected ${label} to be non-empty canonical text.`,
  );
  return value;
}

function nullableExactText(value: unknown, label: string): string | null {
  assert(
    value === null ||
      (typeof value === "string" && value.length > 0 && value.trim() === value),
    `Expected ${label} to be null or non-empty canonical text.`,
  );
  return value as string | null;
}

function requiredSha256(value: unknown, label: string): string {
  assert(
    typeof value === "string" && /^sha256:[a-f0-9]{64}$/u.test(value),
    `Expected ${label} to be a SHA-256 digest.`,
  );
  return value;
}

function requiredNonNegativeInteger(value: unknown, label: string): number {
  assert(
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
    `Expected ${label} to be a non-negative integer.`,
  );
  return value;
}

function requiredFiniteNonNegative(value: unknown, label: string): number {
  assert(
    typeof value === "number" && Number.isFinite(value) && value >= 0,
    `Expected ${label} to be a finite non-negative number.`,
  );
  return value;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const isDirectExecution =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  runSemanticPointerCollisionRiskAudit(
    parseSemanticPointerCollisionRiskAuditArgs(process.argv.slice(2)),
  )
    .then((result) => process.stdout.write(prettyJson(result)))
    .catch((error) => {
      process.stderr.write(
        `${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
      );
      process.exitCode = 1;
    });
}
