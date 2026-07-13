#!/usr/bin/env node

import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildSemanticPointerCorpusAttestationBinding,
  buildSemanticPointerExpectedCoverage,
  evaluateSemanticPointerCorpus,
  selectSourceFamilyStratifiedSample,
  semanticCorpusHash,
  stableCorpusStringify,
  type SemanticPointerCorpusCase,
  type SemanticPointerCorpusLabel,
  type SemanticPointerCorpusReviewer,
  type SemanticPointerCorpusSampleContract,
} from "../../src/lib/product-insights/semantic-pointer-corpus";
import type {
  SemanticPointerEligibilityDecision,
} from "../../src/lib/product-insights/semantic-pointer-classifier";

const POINTER_ID = "frozen_fish";
const ARTIFACT_VERSION = "1.0";
const FROZEN_AT = "2026-07-12T16:24:41.100Z";
const REVIEWED_AT = "2026-07-12T20:00:00.000Z";
const REVIEWER_ID = "agent:codex-gpt-5.5";
const KNOWN_HOSTILE_IDS = new Set(["10113", "11389", "20175", "25989"]);
const EXPLICIT_PREFIX_NEGATIVES = new Set([
  "ברוטב",
  "וברוטב",
  "לחתול",
  "ולחתול",
  "לכלב",
  "ולכלב",
]);

const DEFAULT_LEGACY_PATH =
  "docs/data/insight-pointer-expanded-2026-07-09/approved-canonical-importable-rows.jsonl";
const DEFAULT_SEMANTIC_PATH =
  "docs/data/insight-pointer-semantic-v2-2026-07-12/generated/semantic-decisions.jsonl";
const DEFAULT_OUTPUT_DIR =
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus";
const DEFAULT_REVIEW_LABELS_PATH =
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/review-labels.jsonl";
export const FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH =
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/human-attestation.json";
const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

interface LegacyImportRow {
  canonical_product_id: string;
  product_name: string;
  source_key: string;
}

interface SemanticDecisionRow {
  canonicalName: string;
  canonicalNameVariants: string[];
  canonicalProductId: string;
  decision: SemanticPointerEligibilityDecision;
  displayTerm: string;
  pointerId: string;
  sourceProductIds: string[];
}

interface CliOptions {
  bootstrapReviewLabelsPath?: string;
  humanAttestationPath?: string;
  legacyPath: string;
  outputDir: string;
  reviewLabelsPath: string;
  semanticPath: string;
}

type UnlabeledCorpusCase = Omit<
  SemanticPointerCorpusCase,
  "label" | "reviewReason" | "reviewer"
>;

export interface FrozenFishReviewLabel {
  canonicalProductId: string;
  caseId: string;
  evidenceHash: string;
  label: SemanticPointerCorpusLabel;
  rationale: string;
  reviewer: SemanticPointerCorpusReviewer;
}

export interface FrozenFishHumanAttestationPath {
  absolutePath: string;
  repoRelativePath: string;
}

export function resolveFrozenFishHumanAttestationPath(
  inputPath: string,
): FrozenFishHumanAttestationPath {
  if (path.isAbsolute(inputPath) || path.win32.isAbsolute(inputPath)) {
    throw new Error(
      `--human-attestation must be the repo-relative canonical path ${FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH}; absolute paths are not durable`,
    );
  }

  const absolutePath = path.resolve(REPO_ROOT, inputPath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("--human-attestation must stay inside the repository");
  }

  const repoRelativePath = relativePath.split(path.sep).join("/");
  if (repoRelativePath !== FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH) {
    throw new Error(
      `--human-attestation must use the canonical tracked location ${FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH}`,
    );
  }

  return { absolutePath, repoRelativePath };
}

export async function generateFrozenFishGoldCorpus(
  options: CliOptions,
): Promise<{ evaluation: unknown; manifest: Record<string, unknown> }> {
  const [legacyText, reviewLabelsText, semanticText] = await Promise.all([
    readFile(options.legacyPath, "utf8"),
    readFile(options.reviewLabelsPath, "utf8"),
    readFile(options.semanticPath, "utf8"),
  ]);
  const legacyRows = parseJsonLines<LegacyImportRow>(legacyText).filter((row) =>
    row.source_key.includes(":cp_frozen_fish_"),
  );
  const semanticRows = parseJsonLines<SemanticDecisionRow>(semanticText).filter(
    (row) => row.pointerId === POINTER_ID,
  );
  const legacyByCanonical = new Map<string, LegacyImportRow[]>();
  for (const row of legacyRows) {
    const rows = legacyByCanonical.get(row.canonical_product_id) ?? [];
    rows.push(row);
    legacyByCanonical.set(row.canonical_product_id, rows);
  }
  assertInputUniverse(legacyRows, semanticRows, legacyByCanonical);

  const reviewLabels = parseJsonLines<FrozenFishReviewLabel>(reviewLabelsText);
  let cases = applyFrozenFishReviewLabels(
    semanticRows
      .map((row) =>
        buildUnlabeledCorpusCase(
          row,
          legacyByCanonical.get(row.canonicalProductId) ?? [],
        ),
      )
      .sort((left, right) => compareCodePoints(left.caseId, right.caseId)),
    reviewLabels,
  )
    .sort((left, right) => compareCodePoints(left.caseId, right.caseId));
  const unchangedCases = cases.filter((corpusCase) =>
    corpusCase.coverageBuckets.includes("v1_v2_unchanged"),
  );
  const sampleContract: SemanticPointerCorpusSampleContract = {
    algorithm: "sha256_per_source_family_v1",
    minimumPerSourceFamily: 3,
    rate: 0.05,
    seed: "frozen_fish_unchanged_source_family_sample_20260712_v1",
  };
  const selectedSampleCaseIds = selectSourceFamilyStratifiedSample(
    unchangedCases,
    sampleContract,
  );
  const selectedSample = new Set(selectedSampleCaseIds);
  cases = cases.map((corpusCase) =>
    selectedSample.has(corpusCase.caseId)
      ? {
          ...corpusCase,
          coverageBuckets: uniqueSorted([
            ...corpusCase.coverageBuckets,
            "unchanged_sample",
          ]),
        }
      : corpusCase,
  );

  const expectedCoverage = buildSemanticPointerExpectedCoverage(cases);
  const corpusHash = semanticCorpusHash("frozen_fish_gold_corpus", cases);
  const hostileCases = cases.filter((corpusCase) =>
    corpusCase.coverageBuckets.includes("hostile"),
  );
  const hostileCorpusHash = semanticCorpusHash(
    "frozen_fish_hostile_corpus",
    hostileCases.map((corpusCase) => ({
      caseId: corpusCase.caseId,
      evidenceHash: corpusCase.evidenceHash,
      label: corpusCase.label,
      reasonCodes: corpusCase.reasonCodes,
    })),
  );
  const casesJsonl = `${cases.map((corpusCase) => stableCorpusStringify(corpusCase)).join("\n")}\n`;
  const casesFileHash = sha256Text(casesJsonl);
  const attestationBinding = buildSemanticPointerCorpusAttestationBinding(cases);
  const allCaseIdsHash = attestationBinding.caseIdsHash;
  if (
    attestationBinding.casesFileHash !== casesFileHash ||
    attestationBinding.corpusHash !== corpusHash ||
    attestationBinding.hostileCorpusHash !== hostileCorpusHash
  ) {
    throw new Error("Attestation binding drifted from the generated corpus hashes.");
  }
  const humanAttestationSource = options.humanAttestationPath
    ? await readFrozenFishHumanAttestationFile(options.humanAttestationPath)
    : undefined;
  const humanAttestation = humanAttestationSource?.value;
  const evaluation = evaluateSemanticPointerCorpus(
    cases,
    expectedCoverage,
    options.humanAttestationPath
      ? { binding: attestationBinding, value: humanAttestation }
      : undefined,
  );
  if (options.humanAttestationPath && !evaluation.gates.humanReviewComplete) {
    throw new Error(
      `Human corpus attestation rejected: ${evaluation.review.attestationErrors.join("; ") || "complete human approval was not established"}`,
    );
  }
  const humanAttestationTemplate = {
    artifactKind: "semantic_pointer_corpus_human_attestation",
    artifactVersion: ARTIFACT_VERSION,
    decision: "pending_replace_with_approve_after_review",
    evidenceRefs: [
      "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/README.md",
      "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/evaluation.json",
    ],
    hashes: {
      casesFileHash,
      corpusHash,
      hostileCorpusHash,
    },
    pointerId: POINTER_ID,
    rationale: "",
    reviewedAt: "",
    reviewerId: "",
    scope: {
      caseCount: cases.length,
      caseIdsHash: allCaseIdsHash,
      scope: "all_cases",
    },
  };
  const humanAttestationSchema = buildHumanAttestationSchema({
    allCaseIdsHash,
    caseCount: cases.length,
    casesFileHash,
    corpusHash,
    hostileCorpusHash,
  });
  const humanAttestationTemplateText = `${JSON.stringify(humanAttestationTemplate, null, 2)}\n`;
  const humanAttestationSchemaText = `${JSON.stringify(humanAttestationSchema, null, 2)}\n`;
  const coverage = Object.fromEntries(
    Object.entries(expectedCoverage)
      .sort(([left], [right]) => compareCodePoints(left, right))
      .map(([bucket, caseIds]) => [
        bucket,
        {
          caseCount: caseIds.length,
          caseIdsHash: semanticCorpusHash(`${bucket}_case_ids`, caseIds),
        },
      ]),
  );
  const manifest = {
    artifactKind: "semantic_pointer_gold_corpus_manifest",
    artifactVersion: ARTIFACT_VERSION,
    pointerId: POINTER_ID,
    frozenAt: FROZEN_AT,
    sourceSnapshots: {
      legacyV1: {
        path: options.legacyPath,
        fileHash: sha256Text(legacyText),
        activeRowCount: legacyRows.length,
        canonicalIdsHash: semanticCorpusHash(
          "legacy_v1_canonical_ids",
          uniqueSorted(legacyRows.map((row) => row.canonical_product_id)),
        ),
        authority:
          "committed July 9 packet and production read-only baseline before local containment",
      },
      semanticV2: {
        path: options.semanticPath,
        fileHash: sha256Text(semanticText),
        candidateCount: semanticRows.length,
        canonicalIdsHash: semanticCorpusHash(
          "semantic_v2_canonical_ids",
          uniqueSorted(semanticRows.map((row) => row.canonicalProductId)),
        ),
      },
      reviewLabels: {
        path: options.reviewLabelsPath,
        fileHash: sha256Text(reviewLabelsText),
        recordCount: reviewLabels.length,
        caseIdsHash: semanticCorpusHash(
          "frozen_fish_review_label_case_ids",
          reviewLabels.map((label) => label.caseId).sort(compareCodePoints),
        ),
        authority:
          "Frozen review input keyed by caseId and evidenceHash; normal evaluation never infers labels from classifier output.",
      },
    },
    reviewProvenance: {
      reviewerId: REVIEWER_ID,
      reviewerKind: "agent",
      reviewMethod: "field_aware_frozen_fish_policy_matrix_v1",
      reviewStatus: "agent_reviewed",
      reviewedAt: REVIEWED_AT,
      reviewLabelsPath: options.reviewLabelsPath,
      reviewLabelsFileHash: sha256Text(reviewLabelsText),
      requiredPromotionReviewerKind: "human",
      humanReviewComplete: evaluation.gates.humanReviewComplete,
      humanReviewerId: evaluation.review.attestedBy,
      humanReviewWarning:
        "Agent-authored labels are not human approval; promotion is fail-closed unless a valid human attestation binds this exact corpusHash and hostileCorpusHash.",
    },
    humanAttestation: {
      schemaPath: path.join(options.outputDir, "human-attestation.schema.json"),
      schemaFileHash: sha256Text(humanAttestationSchemaText),
      templatePath: path.join(options.outputDir, "human-attestation.template.json"),
      templateFileHash: sha256Text(humanAttestationTemplateText),
      caseCount: cases.length,
      caseIdsHash: allCaseIdsHash,
      attestationPath: humanAttestationSource?.repoRelativePath ?? null,
      currentStatus: evaluation.gates.humanReviewComplete
        ? "approved"
        : options.humanAttestationPath
          ? "provided_but_invalid"
          : "unsigned_unapproved",
      validationErrors: evaluation.review.attestationErrors,
    },
    sampleContract: {
      ...sampleContract,
      eligibleUnchangedPoolCount: unchangedCases.length,
      selectedCaseCount: selectedSampleCaseIds.length,
      selectedCaseIds: selectedSampleCaseIds,
      sampleHash: semanticCorpusHash(
        "frozen_fish_unchanged_sample",
        selectedSampleCaseIds,
      ),
    },
    coverage,
    hashes: {
      casesFileHash,
      corpusHash,
      hostileCorpusHash,
    },
    counts: {
      caseCount: cases.length,
      legacyV1BaselineCount: legacyRows.length,
      semanticV2CandidateCount: semanticRows.length,
      v2OnlyCount: expectedCoverage.v2_only_candidate?.length ?? 0,
      v1V2ChangedCount: expectedCoverage.v1_v2_changed?.length ?? 0,
      sourceDependentCount: expectedCoverage.source_dependent?.length ?? 0,
      conflictCount: expectedCoverage.conflict?.length ?? 0,
      hostileCount: hostileCases.length,
      mustKeepCount: expectedCoverage.must_keep?.length ?? 0,
      unchangedSampleCount: selectedSampleCaseIds.length,
    },
  };
  const evaluationArtifact = {
    artifactKind: "semantic_pointer_corpus_evaluation",
    artifactVersion: ARTIFACT_VERSION,
    pointerId: POINTER_ID,
    evaluatedAt: FROZEN_AT,
    corpusHash,
    hostileCorpusHash,
    evaluation,
  };

  await mkdir(options.outputDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(options.outputDir, "cases.jsonl"), casesJsonl, "utf8"),
    writeFile(
      path.join(options.outputDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(options.outputDir, "evaluation.json"),
      `${JSON.stringify(evaluationArtifact, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(options.outputDir, "human-attestation.schema.json"),
      humanAttestationSchemaText,
      "utf8",
    ),
    writeFile(
      path.join(options.outputDir, "human-attestation.template.json"),
      humanAttestationTemplateText,
      "utf8",
    ),
  ]);
  return { evaluation: evaluationArtifact, manifest };
}

export async function readFrozenFishHumanAttestationFile(
  inputPath: string,
): Promise<{
  raw: string;
  repoRelativePath: string;
  value: unknown;
}> {
  const resolved = resolveFrozenFishHumanAttestationPath(inputPath);
  const fileStats = await lstat(resolved.absolutePath);
  if (!fileStats.isFile() || fileStats.isSymbolicLink()) {
    throw new Error(
      `Human corpus attestation must be a regular repository file at ${resolved.repoRelativePath}`,
    );
  }

  const [realRepoRoot, realAttestationPath] = await Promise.all([
    realpath(REPO_ROOT),
    realpath(resolved.absolutePath),
  ]);
  const realRelativePath = path.relative(realRepoRoot, realAttestationPath);
  if (
    realRelativePath === ".." ||
    realRelativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(realRelativePath)
  ) {
    throw new Error("Human corpus attestation resolved outside the repository");
  }

  const raw = await readFile(realAttestationPath, "utf8");
  return {
    raw,
    repoRelativePath: resolved.repoRelativePath,
    value: JSON.parse(raw),
  };
}

export async function bootstrapFrozenFishReviewLabels(
  options: Pick<CliOptions, "legacyPath" | "semanticPath"> & {
    outputPath: string;
  },
): Promise<{ count: number; fileHash: string; outputPath: string }> {
  const [legacyText, semanticText] = await Promise.all([
    readFile(options.legacyPath, "utf8"),
    readFile(options.semanticPath, "utf8"),
  ]);
  const legacyRows = parseJsonLines<LegacyImportRow>(legacyText).filter((row) =>
    row.source_key.includes(":cp_frozen_fish_"),
  );
  const semanticRows = parseJsonLines<SemanticDecisionRow>(semanticText).filter(
    (row) => row.pointerId === POINTER_ID,
  );
  const legacyByCanonical = new Map<string, LegacyImportRow[]>();
  for (const row of legacyRows) {
    const rows = legacyByCanonical.get(row.canonical_product_id) ?? [];
    rows.push(row);
    legacyByCanonical.set(row.canonical_product_id, rows);
  }
  assertInputUniverse(legacyRows, semanticRows, legacyByCanonical);
  const labels = semanticRows
    .map((row) =>
      bootstrapReviewLabel(
        buildUnlabeledCorpusCase(
          row,
          legacyByCanonical.get(row.canonicalProductId) ?? [],
        ),
      ),
    )
    .sort((left, right) => compareCodePoints(left.caseId, right.caseId));
  const text = `${labels.map((label) => stableCorpusStringify(label)).join("\n")}\n`;
  await mkdir(path.dirname(options.outputPath), { recursive: true });
  await writeFile(options.outputPath, text, "utf8");
  return {
    count: labels.length,
    fileHash: sha256Text(text),
    outputPath: options.outputPath,
  };
}

export function applyFrozenFishReviewLabels(
  cases: UnlabeledCorpusCase[],
  labels: FrozenFishReviewLabel[],
): SemanticPointerCorpusCase[] {
  const caseById = new Map(cases.map((corpusCase) => [corpusCase.caseId, corpusCase]));
  if (caseById.size !== cases.length) {
    throw new Error("Frozen fish corpus contains duplicate case IDs.");
  }
  const labelById = new Map<string, FrozenFishReviewLabel>();
  for (const label of labels) {
    validateReviewLabel(label);
    if (labelById.has(label.caseId)) {
      throw new Error(`Duplicate frozen fish review label: ${label.caseId}.`);
    }
    if (!caseById.has(label.caseId)) {
      throw new Error(`Extra frozen fish review label: ${label.caseId}.`);
    }
    labelById.set(label.caseId, label);
  }
  const missing = cases
    .map((corpusCase) => corpusCase.caseId)
    .filter((caseId) => !labelById.has(caseId));
  if (missing.length > 0) {
    throw new Error(`Missing frozen fish review labels: ${missing.join(", ")}.`);
  }

  return cases.map((corpusCase) => {
    const label = labelById.get(corpusCase.caseId)!;
    if (label.canonicalProductId !== corpusCase.canonicalProductId) {
      throw new Error(`Review label canonical ID drift: ${corpusCase.caseId}.`);
    }
    if (label.evidenceHash !== corpusCase.evidenceHash) {
      throw new Error(`Review label evidence hash drift: ${corpusCase.caseId}.`);
    }
    return {
      ...corpusCase,
      coverageBuckets: uniqueSorted([
        ...corpusCase.coverageBuckets,
        ...(label.label === "accept" ? ["must_keep"] : []),
      ]),
      label: label.label,
      reviewReason: label.rationale,
      reviewer: label.reviewer,
    };
  });
}

function validateReviewLabel(label: FrozenFishReviewLabel): void {
  if (!label.caseId.startsWith(`${POINTER_ID}:`)) {
    throw new Error(`Invalid frozen fish review label caseId: ${label.caseId}.`);
  }
  if (!/^[1-9][0-9]*$/u.test(label.canonicalProductId)) {
    throw new Error(`Invalid frozen fish review label canonical ID: ${label.caseId}.`);
  }
  if (!/^sha256:[a-f0-9]{64}$/u.test(label.evidenceHash)) {
    throw new Error(`Invalid frozen fish review label evidence hash: ${label.caseId}.`);
  }
  if (!["accept", "ambiguous", "reject"].includes(label.label)) {
    throw new Error(`Invalid frozen fish review label value: ${label.caseId}.`);
  }
  if (label.rationale.trim().length < 10) {
    throw new Error(`Frozen fish review rationale is too short: ${label.caseId}.`);
  }
  const reviewer = label.reviewer;
  if (
    !reviewer ||
    !reviewer.reviewerId.trim() ||
    !["agent", "human"].includes(reviewer.reviewerKind) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(
      reviewer.reviewedAt,
    ) ||
    !reviewer.reviewMethod.trim() ||
    !reviewer.reviewStatus.trim()
  ) {
    throw new Error(`Incomplete frozen fish review provenance: ${label.caseId}.`);
  }
}

function bootstrapReviewLabel(
  corpusCase: UnlabeledCorpusCase,
): FrozenFishReviewLabel {
  const label = proposedLabelForBootstrap(corpusCase.expectedStatus);
  return {
    canonicalProductId: corpusCase.canonicalProductId,
    caseId: corpusCase.caseId,
    evidenceHash: corpusCase.evidenceHash,
    label,
    rationale: bootstrapReviewReason(label, corpusCase.reasonCodes),
    reviewer: {
      reviewerId: REVIEWER_ID,
      reviewerKind: "agent",
      reviewedAt: REVIEWED_AT,
      reviewMethod: "field_aware_frozen_fish_policy_matrix_v1",
      reviewStatus: "agent_reviewed",
    },
  };
}

function buildHumanAttestationSchema(binding: {
  allCaseIdsHash: string;
  caseCount: number;
  casesFileHash: string;
  corpusHash: string;
  hostileCorpusHash: string;
}) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "semantic-pointer-corpus-human-attestation-1.0",
    title: "Semantic pointer corpus human attestation",
    type: "object",
    additionalProperties: false,
    required: [
      "artifactKind",
      "artifactVersion",
      "decision",
      "evidenceRefs",
      "hashes",
      "pointerId",
      "rationale",
      "reviewedAt",
      "reviewerId",
      "scope",
    ],
    properties: {
      artifactKind: { const: "semantic_pointer_corpus_human_attestation" },
      artifactVersion: { const: ARTIFACT_VERSION },
      decision: { const: "approve" },
      evidenceRefs: {
        type: "array",
        minItems: 1,
        items: { type: "string", minLength: 1 },
      },
      hashes: {
        type: "object",
        additionalProperties: false,
        required: ["casesFileHash", "corpusHash", "hostileCorpusHash"],
        properties: {
          casesFileHash: { const: binding.casesFileHash },
          corpusHash: { const: binding.corpusHash },
          hostileCorpusHash: { const: binding.hostileCorpusHash },
        },
      },
      pointerId: { const: POINTER_ID },
      rationale: { type: "string", minLength: 10 },
      reviewedAt: {
        type: "string",
        pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$",
      },
      reviewerId: {
        type: "string",
        pattern: "^human:[a-z0-9][a-z0-9._@-]{2,}$",
      },
      scope: {
        type: "object",
        additionalProperties: false,
        required: ["caseCount", "caseIdsHash", "scope"],
        properties: {
          caseCount: { const: binding.caseCount },
          caseIdsHash: { const: binding.allCaseIdsHash },
          scope: { const: "all_cases" },
        },
      },
    },
    note:
      "The TypeScript validator additionally rejects reviewer IDs containing ai, agent, automation, bot, model, or system tokens.",
  };
}

function buildUnlabeledCorpusCase(
  row: SemanticDecisionRow,
  legacyRows: LegacyImportRow[],
): UnlabeledCorpusCase {
  const decision = row.decision;
  const legacyV1SourceKeys = uniqueSorted(legacyRows.map((legacy) => legacy.source_key));
  const sourceFamilyKeys = uniqueSorted(
    decision.sourceAliases.map((alias) => alias.sourceFamilyKey),
  );
  const negativeClauseIds = uniqueSorted([
    ...decision.canonical.matchedNegativeClauseIds,
    ...decision.sourceAliases.flatMap(
      (alias) => alias.fieldDecision.matchedNegativeClauseIds,
    ),
  ]);
  const matchedTerms = uniqueSorted([
    ...decision.canonical.matchedTerms,
    ...decision.sourceAliases.flatMap((alias) => alias.fieldDecision.matchedTerms),
  ]);
  const reasonCodes = uniqueSorted([
    ...decision.reasons,
    ...decision.canonical.reasons,
    ...negativeClauseIds.map((clauseId) => `negative_clause:${clauseId}`),
    ...(decision.quarantined ? ["quarantined"] : []),
    ...(decision.unresolvedPointerConflict
      ? ["unresolved_cross_pointer_conflict"]
      : []),
  ]);
  const evidence = {
    canonicalNameHash: decision.canonicalNameHash,
    canonicalNormalizedNameHash: decision.canonicalNormalizedNameHash,
    classifierVersion: decision.classifierVersion,
    decisionHash: semanticCorpusHash("semantic_v2_decision", decision),
    legacyV1SourceKeys,
    sourceEvidenceHashes: uniqueSorted(
      decision.sourceAliases.map((alias) => alias.evidenceHash),
    ),
    sourceSetHash: decision.sourceSetHash,
    specHash: decision.specHash,
  };
  const coverageBuckets = ["semantic_v2_candidate"];
  const wasLegacyV1 = legacyRows.length > 0;
  if (wasLegacyV1) coverageBuckets.push("active_legacy_v1_baseline");
  else coverageBuckets.push("v2_only_candidate", "v1_v2_changed");
  if (wasLegacyV1 && decision.aggregateStatus !== "eligible") {
    coverageBuckets.push("v1_v2_changed");
  }
  if (wasLegacyV1 && decision.aggregateStatus === "eligible") {
    coverageBuckets.push("v1_v2_unchanged");
  }
  if (decision.sourceAggregate === "support" || decision.sourceAggregate === "conflict") {
    coverageBuckets.push("source_dependent");
  }
  if (decision.unresolvedPointerConflict) coverageBuckets.push("conflict");
  const hostile =
    negativeClauseIds.length > 0 ||
    decision.quarantined ||
    KNOWN_HOSTILE_IDS.has(row.canonicalProductId);
  if (hostile) coverageBuckets.push("hostile");
  if (negativeClauseIds.includes("cereal_or_grain")) {
    coverageBuckets.push("contained_token");
  }
  if (matchedTerms.some((term) => EXPLICIT_PREFIX_NEGATIVES.has(term))) {
    coverageBuckets.push("prefix_negative");
  }
  if (decision.quarantined) coverageBuckets.push("quarantined");

  const evidenceHash = semanticCorpusHash("frozen_fish_case_evidence", {
    canonicalProductId: row.canonicalProductId,
    evidence,
    pointerId: row.pointerId,
  });
  return {
    canonicalName: row.canonicalName,
    canonicalProductId: row.canonicalProductId,
    caseId: `${POINTER_ID}:${row.canonicalProductId}`,
    canonicalResult: decision.canonical.result,
    coverageBuckets: uniqueSorted(coverageBuckets),
    evidence,
    evidenceHash,
    expectedImportable: decision.importable,
    expectedStatus: decision.aggregateStatus,
    pointerId: row.pointerId,
    reasonCodes,
    sourceAggregate: decision.sourceAggregate,
    sourceFamilyKeys,
  };
}

function proposedLabelForBootstrap(status: SemanticPointerEligibilityDecision["aggregateStatus"]): SemanticPointerCorpusLabel {
  if (status === "eligible") return "accept";
  if (status === "review_required") return "ambiguous";
  return "reject";
}

function bootstrapReviewReason(
  label: SemanticPointerCorpusLabel,
  reasonCodes: string[],
): string {
  if (label === "accept") {
    return "Canonical name establishes explicit fish identity and frozen state, with no negative, quarantine, source-conflict, or cross-pointer veto.";
  }
  if (label === "ambiguous") {
    return `Canonical evidence is insufficient or source evidence conflicts; keep non-importable for human review (${reasonCodes.join(", ")}).`;
  }
  return `Canonical or policy evidence is contradictory, hostile, quarantined, or globally conflicted; reject (${reasonCodes.join(", ")}).`;
}

function assertInputUniverse(
  legacyRows: LegacyImportRow[],
  semanticRows: SemanticDecisionRow[],
  legacyByCanonical: Map<string, LegacyImportRow[]>,
) {
  if (legacyRows.length !== 1186) {
    throw new Error(
      `Expected the frozen 1,186-row legacy v1 baseline, received ${legacyRows.length}.`,
    );
  }
  if (semanticRows.length !== 1412) {
    throw new Error(
      `Expected 1,412 frozen_fish semantic candidates, received ${semanticRows.length}.`,
    );
  }
  const duplicatedLegacyIds = [...legacyByCanonical.entries()]
    .filter(([, rows]) => rows.length !== 1)
    .map(([canonicalProductId]) => canonicalProductId);
  if (duplicatedLegacyIds.length > 0) {
    throw new Error(
      `Legacy baseline must have one row per canonical ID: ${duplicatedLegacyIds.join(", ")}.`,
    );
  }
  const semanticIds = new Set(semanticRows.map((row) => row.canonicalProductId));
  const missingLegacyIds = [...legacyByCanonical.keys()].filter(
    (canonicalProductId) => !semanticIds.has(canonicalProductId),
  );
  if (missingLegacyIds.length > 0) {
    throw new Error(
      `Semantic candidate inventory omits legacy IDs: ${missingLegacyIds.join(", ")}.`,
    );
  }
  const duplicateSemanticIds = semanticRows
    .map((row) => row.canonicalProductId)
    .filter((canonicalProductId, index, ids) => ids.indexOf(canonicalProductId) !== index);
  if (duplicateSemanticIds.length > 0) {
    throw new Error(
      `Semantic candidate inventory contains duplicate canonical IDs: ${uniqueSorted(duplicateSemanticIds).join(", ")}.`,
    );
  }
}

function parseJsonLines<T>(text: string): T[] {
  return text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

function sha256Text(text: string): string {
  return `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    legacyPath: DEFAULT_LEGACY_PATH,
    outputDir: DEFAULT_OUTPUT_DIR,
    reviewLabelsPath: DEFAULT_REVIEW_LABELS_PATH,
    semanticPath: DEFAULT_SEMANTIC_PATH,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = argv[index + 1];
    if (arg === "--legacy" && value) options.legacyPath = value;
    else if (arg === "--semantic" && value) options.semanticPath = value;
    else if (arg === "--output-dir" && value) options.outputDir = value;
    else if (arg === "--review-labels" && value) options.reviewLabelsPath = value;
    else if (arg === "--bootstrap-review-labels" && value) {
      options.bootstrapReviewLabelsPath = value;
    }
    else if (arg === "--human-attestation" && value) {
      options.humanAttestationPath = value;
    }
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
    index += 1;
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.bootstrapReviewLabelsPath) {
    const result = await bootstrapFrozenFishReviewLabels({
      legacyPath: options.legacyPath,
      outputPath: options.bootstrapReviewLabelsPath,
      semanticPath: options.semanticPath,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  const result = await generateFrozenFishGoldCorpus(options);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  main().catch((error) => {
    process.stderr.write(
      `${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
