import { createHash } from "node:crypto";

import type {
  SemanticPointerAggregateStatus,
  SemanticPointerCanonicalResult,
  SemanticPointerSourceResult,
} from "./semantic-pointer-classifier";
import { isStructuredHumanReviewerIdentity } from "./semantic-pointer-quarantine";

export type SemanticPointerCorpusLabel = "accept" | "ambiguous" | "reject";
export type SemanticPointerCorpusReviewerKind = "human" | "agent";

export interface SemanticPointerCorpusReviewer {
  reviewerId: string;
  reviewerKind: SemanticPointerCorpusReviewerKind;
  reviewedAt: string;
  reviewMethod: string;
  reviewStatus: "reviewed" | "agent_reviewed";
}

export interface SemanticPointerCorpusEvidence {
  canonicalNameHash: string;
  canonicalNormalizedNameHash: string;
  classifierVersion: string;
  decisionHash: string;
  legacyV1SourceKeys: string[];
  sourceEvidenceHashes: string[];
  sourceSetHash: string;
  specHash: string;
}

export interface SemanticPointerCorpusCase {
  canonicalName: string;
  canonicalProductId: string;
  caseId: string;
  coverageBuckets: string[];
  evidence: SemanticPointerCorpusEvidence;
  evidenceHash: string;
  expectedImportable: boolean;
  expectedStatus: SemanticPointerAggregateStatus;
  label: SemanticPointerCorpusLabel;
  pointerId: string;
  reasonCodes: string[];
  reviewReason: string;
  reviewer: SemanticPointerCorpusReviewer;
  sourceAggregate: SemanticPointerSourceResult;
  sourceFamilyKeys: string[];
  canonicalResult: SemanticPointerCanonicalResult;
}

export interface SemanticPointerCorpusSampleContract {
  algorithm: "sha256_per_source_family_v1";
  minimumPerSourceFamily: number;
  rate: number;
  seed: string;
}

export interface SemanticPointerCorpusCoverageResult {
  complete: boolean;
  coveredCount: number;
  expectedCount: number;
  missingCaseIds: string[];
}

export interface SemanticPointerCorpusEvaluation {
  confusionMatrix: {
    falseNegative: number;
    falsePositive: number;
    trueNegative: number;
    truePositive: number;
  };
  coverage: Record<string, SemanticPointerCorpusCoverageResult>;
  deduplicatedCaseCount: number;
  duplicateEvidenceCount: number;
  gates: {
    coverageComplete: boolean;
    humanReviewComplete: boolean;
    metricsDefined: boolean;
    perfectPrecision: boolean;
    perfectRecall: boolean;
    promotionReady: boolean;
  };
  metrics: {
    precision: number | undefined;
    precisionDenominator: number;
    recall: number | undefined;
    recallDenominator: number;
  };
  review: {
    agentReviewedCount: number;
    attestationErrors: string[];
    attestationProvided: boolean;
    attestedBy: string | null;
    humanReviewedCount: number;
    requiredHumanReviewCount: number;
  };
}

export interface SemanticPointerCorpusAttestationBinding {
  caseCount: number;
  caseIdsHash: string;
  casesFileHash: string;
  corpusHash: string;
  hostileCorpusHash: string;
  pointerId: string;
}

export interface SemanticPointerCorpusHumanAttestation {
  artifactKind: "semantic_pointer_corpus_human_attestation";
  artifactVersion: "1.0";
  decision: "approve";
  evidenceRefs: string[];
  hashes: {
    casesFileHash: string;
    corpusHash: string;
    hostileCorpusHash: string;
  };
  pointerId: string;
  rationale: string;
  reviewedAt: string;
  reviewerId: string;
  scope: {
    caseCount: number;
    caseIdsHash: string;
    scope: "all_cases";
  };
}

export interface SemanticPointerCorpusAttestationValidation {
  attestation?: SemanticPointerCorpusHumanAttestation;
  errors: string[];
  valid: boolean;
}

export const SEMANTIC_POINTER_REQUIRED_COVERAGE_BUCKETS = [
  "active_legacy_v1_baseline",
  "conflict",
  "contained_token",
  "hostile",
  "must_keep",
  "prefix_negative",
  "quarantined",
  "semantic_v2_candidate",
  "source_dependent",
  "unchanged_sample",
  "v1_v2_changed",
  "v1_v2_unchanged",
  "v2_only_candidate",
] as const;

export function evaluateSemanticPointerCorpus(
  cases: SemanticPointerCorpusCase[],
  expectedCoverage: Record<string, string[]>,
  attestation?: {
    binding: SemanticPointerCorpusAttestationBinding;
    value: unknown;
  },
): SemanticPointerCorpusEvaluation {
  const byEvidenceHash = new Map<string, SemanticPointerCorpusCase>();
  let duplicateEvidenceCount = 0;
  for (const corpusCase of [...cases].sort((left, right) =>
    compareCodePoints(left.caseId, right.caseId),
  )) {
    const existing = byEvidenceHash.get(corpusCase.evidenceHash);
    if (!existing) {
      byEvidenceHash.set(corpusCase.evidenceHash, corpusCase);
      continue;
    }
    duplicateEvidenceCount += 1;
    if (
      existing.label !== corpusCase.label ||
      existing.expectedStatus !== corpusCase.expectedStatus ||
      existing.expectedImportable !== corpusCase.expectedImportable
    ) {
      throw new Error(
        `Conflicting corpus labels share evidence hash ${corpusCase.evidenceHash}.`,
      );
    }
  }

  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let trueNegative = 0;
  const deduplicatedCases = [...byEvidenceHash.values()];
  for (const corpusCase of deduplicatedCases) {
    const predictedEligible =
      corpusCase.expectedStatus === "eligible" && corpusCase.expectedImportable;
    if (corpusCase.label === "accept") {
      if (predictedEligible) truePositive += 1;
      else falseNegative += 1;
    } else if (predictedEligible) {
      falsePositive += 1;
    } else {
      trueNegative += 1;
    }
  }

  const precisionDenominator = truePositive + falsePositive;
  const recallDenominator = truePositive + falseNegative;
  const precision =
    precisionDenominator === 0
      ? undefined
      : truePositive / precisionDenominator;
  const recall =
    recallDenominator === 0 ? undefined : truePositive / recallDenominator;
  const caseIds = new Set(cases.map((corpusCase) => corpusCase.caseId));
  const coverage = Object.fromEntries(
    Object.entries(expectedCoverage)
      .sort(([left], [right]) => compareCodePoints(left, right))
      .map(([bucket, expectedCaseIds]) => {
        const uniqueExpected = uniqueSorted(expectedCaseIds);
        const missingCaseIds = uniqueExpected.filter((caseId) => !caseIds.has(caseId));
        return [
          bucket,
          {
            complete: missingCaseIds.length === 0,
            coveredCount: uniqueExpected.length - missingCaseIds.length,
            expectedCount: uniqueExpected.length,
            missingCaseIds,
          },
        ];
      }),
  );
  const agentReviewedCount = cases.filter(
    (corpusCase) => corpusCase.reviewer.reviewerKind === "agent",
  ).length;
  const bindingErrors = attestation
    ? validateAttestationBindingAgainstCases(cases, attestation.binding)
    : [];
  const rawAttestationResult = attestation
    ? validateSemanticPointerCorpusHumanAttestation(
        attestation.value,
        attestation.binding,
      )
    : { valid: false, errors: [] };
  const attestationResult = {
    ...rawAttestationResult,
    errors: uniqueSorted([...bindingErrors, ...rawAttestationResult.errors]),
    valid: rawAttestationResult.valid && bindingErrors.length === 0,
  };
  const attestedBy = attestationResult.valid
    ? attestationResult.attestation?.reviewerId ?? null
    : null;
  const humanReviewedCount = attestationResult.valid ? cases.length : 0;
  const metricsDefined = precision !== undefined && recall !== undefined;
  const coverageComplete = Object.values(coverage).every((entry) => entry.complete);
  const humanReviewComplete = humanReviewedCount === cases.length;
  const perfectPrecision = precision === 1;
  const perfectRecall = recall === 1;

  return {
    confusionMatrix: {
      falseNegative,
      falsePositive,
      trueNegative,
      truePositive,
    },
    coverage,
    deduplicatedCaseCount: deduplicatedCases.length,
    duplicateEvidenceCount,
    gates: {
      coverageComplete,
      humanReviewComplete,
      metricsDefined,
      perfectPrecision,
      perfectRecall,
      promotionReady:
        coverageComplete &&
        humanReviewComplete &&
        metricsDefined &&
        perfectPrecision &&
        perfectRecall,
    },
    metrics: {
      precision,
      precisionDenominator,
      recall,
      recallDenominator,
    },
    review: {
      agentReviewedCount,
      attestationErrors: attestationResult.errors,
      attestationProvided: attestation !== undefined,
      attestedBy,
      humanReviewedCount,
      requiredHumanReviewCount: cases.length - humanReviewedCount,
    },
  };
}

export function buildSemanticPointerExpectedCoverage(
  cases: SemanticPointerCorpusCase[],
): Record<string, string[]> {
  return Object.fromEntries(
    SEMANTIC_POINTER_REQUIRED_COVERAGE_BUCKETS.map((bucket) => [
      bucket,
      cases
        .filter((corpusCase) => corpusCase.coverageBuckets.includes(bucket))
        .map((corpusCase) => corpusCase.caseId)
        .sort(compareCodePoints),
    ]),
  );
}

export function assertSemanticPointerCorpusEvaluationMatchesCases(input: {
  attestation: unknown;
  binding: SemanticPointerCorpusAttestationBinding;
  cases: SemanticPointerCorpusCase[];
  evaluation: unknown;
}): SemanticPointerCorpusEvaluation {
  const recomputed = evaluateSemanticPointerCorpus(
    input.cases,
    buildSemanticPointerExpectedCoverage(input.cases),
    { binding: input.binding, value: input.attestation },
  );
  if (stableStringify(input.evaluation) !== stableStringify(recomputed)) {
    throw new Error(
      "Corpus evaluation does not match deterministic recomputation from bound cases and attestation.",
    );
  }
  return recomputed;
}

export function validateSemanticPointerCorpusHumanAttestation(
  value: unknown,
  binding: SemanticPointerCorpusAttestationBinding,
): SemanticPointerCorpusAttestationValidation {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { valid: false, errors: ["attestation must be an object"] };
  }
  validateExactKeys(
    value,
    [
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
    "attestation",
    errors,
  );
  if (value.artifactKind !== "semantic_pointer_corpus_human_attestation") {
    errors.push(
      "attestation.artifactKind must be semantic_pointer_corpus_human_attestation",
    );
  }
  if (value.artifactVersion !== "1.0") {
    errors.push("attestation.artifactVersion must be 1.0");
  }
  if (value.pointerId !== binding.pointerId) {
    errors.push("attestation.pointerId does not match the corpus pointer");
  }
  if (value.decision !== "approve") {
    errors.push("attestation.decision must be approve");
  }
  if (!isStructuredHumanReviewerIdentity(value.reviewerId)) {
    errors.push(
      "attestation.reviewerId must identify an independent human as human:<reviewer-id>",
    );
  }
  if (
    typeof value.reviewedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value.reviewedAt)
  ) {
    errors.push("attestation.reviewedAt must be an ISO UTC timestamp");
  }
  if (typeof value.rationale !== "string" || value.rationale.trim().length < 10) {
    errors.push("attestation.rationale must contain a substantive review rationale");
  }
  if (
    !Array.isArray(value.evidenceRefs) ||
    value.evidenceRefs.length === 0 ||
    value.evidenceRefs.some(
      (reference) => typeof reference !== "string" || !reference.trim(),
    )
  ) {
    errors.push("attestation.evidenceRefs must contain non-blank evidence references");
  }

  if (!isRecord(value.hashes)) {
    errors.push("attestation.hashes must be an object");
  } else {
    validateExactKeys(
      value.hashes,
      ["casesFileHash", "corpusHash", "hostileCorpusHash"],
      "attestation.hashes",
      errors,
    );
    for (const [key, expected] of [
      ["casesFileHash", binding.casesFileHash],
      ["corpusHash", binding.corpusHash],
      ["hostileCorpusHash", binding.hostileCorpusHash],
    ] as const) {
      if (value.hashes[key] !== expected) {
        errors.push(`attestation.hashes.${key} does not match the frozen corpus`);
      }
    }
  }

  if (!isRecord(value.scope)) {
    errors.push("attestation.scope must be an object");
  } else {
    validateExactKeys(
      value.scope,
      ["caseCount", "caseIdsHash", "scope"],
      "attestation.scope",
      errors,
    );
    if (value.scope.scope !== "all_cases") {
      errors.push("attestation.scope.scope must be all_cases");
    }
    if (value.scope.caseCount !== binding.caseCount) {
      errors.push("attestation.scope.caseCount does not cover the complete corpus");
    }
    if (value.scope.caseIdsHash !== binding.caseIdsHash) {
      errors.push("attestation.scope.caseIdsHash does not match the complete corpus");
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    ...(errors.length === 0
      ? { attestation: value as unknown as SemanticPointerCorpusHumanAttestation }
      : {}),
  };
}

export function buildSemanticPointerCorpusAttestationBinding(
  cases: SemanticPointerCorpusCase[],
): SemanticPointerCorpusAttestationBinding {
  const sortedCases = [...cases].sort((left, right) =>
    compareCodePoints(left.caseId, right.caseId),
  );
  const pointerIds = uniqueSorted(sortedCases.map((corpusCase) => corpusCase.pointerId));
  if (pointerIds.length !== 1 || !pointerIds[0]) {
    throw new Error("Attestation binding requires exactly one non-blank pointer ID.");
  }
  const pointerId = pointerIds[0];
  const reconstructedCasesFile = `${sortedCases
    .map((corpusCase) => stableCorpusStringify(corpusCase))
    .join("\n")}\n`;
  const hostileCases = sortedCases.filter((corpusCase) =>
    corpusCase.coverageBuckets.includes("hostile"),
  );
  return {
    caseCount: sortedCases.length,
    caseIdsHash: semanticCorpusHash(
      "all_corpus_case_ids",
      sortedCases.map((corpusCase) => corpusCase.caseId),
    ),
    casesFileHash: `sha256:${createHash("sha256")
      .update(reconstructedCasesFile, "utf8")
      .digest("hex")}`,
    corpusHash: semanticCorpusHash(`${pointerId}_gold_corpus`, sortedCases),
    hostileCorpusHash: semanticCorpusHash(
      `${pointerId}_hostile_corpus`,
      hostileCases.map((corpusCase) => ({
        caseId: corpusCase.caseId,
        evidenceHash: corpusCase.evidenceHash,
        label: corpusCase.label,
        reasonCodes: corpusCase.reasonCodes,
      })),
    ),
    pointerId,
  };
}

export function selectSourceFamilyStratifiedSample(
  cases: SemanticPointerCorpusCase[],
  contract: SemanticPointerCorpusSampleContract,
): string[] {
  if (!(contract.rate > 0 && contract.rate <= 1)) {
    throw new Error("Sample rate must be greater than zero and at most one.");
  }
  if (!Number.isInteger(contract.minimumPerSourceFamily) || contract.minimumPerSourceFamily < 1) {
    throw new Error("minimumPerSourceFamily must be a positive integer.");
  }
  if (!contract.seed.trim()) throw new Error("Sample seed must not be blank.");

  const byFamily = new Map<string, SemanticPointerCorpusCase[]>();
  for (const corpusCase of cases) {
    for (const familyKey of uniqueSorted(corpusCase.sourceFamilyKeys)) {
      const familyCases = byFamily.get(familyKey) ?? [];
      familyCases.push(corpusCase);
      byFamily.set(familyKey, familyCases);
    }
  }

  const selected = new Set<string>();
  for (const [familyKey, familyCases] of [...byFamily.entries()].sort(
    ([left], [right]) => compareCodePoints(left, right),
  )) {
    const uniqueCases = [...new Map(
      familyCases.map((corpusCase) => [corpusCase.caseId, corpusCase]),
    ).values()];
    const target = Math.min(
      uniqueCases.length,
      Math.max(
        contract.minimumPerSourceFamily,
        Math.ceil(uniqueCases.length * contract.rate),
      ),
    );
    uniqueCases
      .sort((left, right) => {
        const leftRank = semanticCorpusHash("sample_rank", {
          caseId: left.caseId,
          familyKey,
          seed: contract.seed,
        });
        const rightRank = semanticCorpusHash("sample_rank", {
          caseId: right.caseId,
          familyKey,
          seed: contract.seed,
        });
        return compareCodePoints(leftRank, rightRank);
      })
      .slice(0, target)
      .forEach((corpusCase) => selected.add(corpusCase.caseId));
  }
  return [...selected].sort(compareCodePoints);
}

export function semanticCorpusHash(scope: string, value: unknown): string {
  return `sha256:${createHash("sha256")
    .update(`${scope}\0${stableStringify(value)}`, "utf8")
    .digest("hex")}`;
}

export function stableCorpusStringify(value: unknown): string {
  return stableStringify(value);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort(compareCodePoints)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateExactKeys(
  value: Record<string, unknown>,
  expected: readonly string[],
  path: string,
  errors: string[],
) {
  const actual = Object.keys(value).sort(compareCodePoints);
  const canonicalExpected = [...expected].sort(compareCodePoints);
  if (stableStringify(actual) !== stableStringify(canonicalExpected)) {
    errors.push(`${path} keys must be exactly ${canonicalExpected.join(", ")}`);
  }
}

function validateAttestationBindingAgainstCases(
  cases: SemanticPointerCorpusCase[],
  binding: SemanticPointerCorpusAttestationBinding,
): string[] {
  const errors: string[] = [];
  let expected: SemanticPointerCorpusAttestationBinding;
  try {
    expected = buildSemanticPointerCorpusAttestationBinding(cases);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  for (const key of [
    "caseCount",
    "caseIdsHash",
    "casesFileHash",
    "corpusHash",
    "hostileCorpusHash",
    "pointerId",
  ] as const) {
    if (binding[key] !== expected[key]) {
      errors.push(`attestation binding ${key} does not match evaluated cases`);
    }
  }
  return errors;
}
