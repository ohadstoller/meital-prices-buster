import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  assertSemanticPointerCorpusEvaluationMatchesCases,
  buildSemanticPointerCorpusAttestationBinding,
  buildSemanticPointerExpectedCoverage,
  evaluateSemanticPointerCorpus,
  selectSourceFamilyStratifiedSample,
  semanticCorpusHash,
  validateSemanticPointerCorpusHumanAttestation,
  type SemanticPointerCorpusAttestationBinding,
  type SemanticPointerCorpusHumanAttestation,
  type SemanticPointerCorpusCase,
} from "../semantic-pointer-corpus";
import {
  FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH,
  applyFrozenFishReviewLabels,
  readFrozenFishHumanAttestationFile,
  resolveFrozenFishHumanAttestationPath,
  type FrozenFishReviewLabel,
} from "../../../../scripts/product-insights/generate-frozen-fish-gold-corpus";

const corpusDir = path.resolve(
  process.cwd(),
  "..",
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus",
);

describe("semantic pointer corpus evaluator", () => {
  it("accepts only the durable repo-relative canonical human attestation path", async () => {
    const resolved = resolveFrozenFishHumanAttestationPath(
      FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH,
    );

    expect(resolved.repoRelativePath).toBe(
      FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH,
    );
    expect(path.isAbsolute(resolved.absolutePath)).toBe(true);
    expect(() =>
      resolveFrozenFishHumanAttestationPath(
        path.resolve(FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH),
      ),
    ).toThrow(/absolute paths are not durable/u);
    expect(() =>
      resolveFrozenFishHumanAttestationPath("../human-attestation.json"),
    ).toThrow(/inside the repository/u);
    expect(() =>
      resolveFrozenFishHumanAttestationPath(
        "docs/data/insight-pointer-semantic-v2-2026-07-12/human-attestation.json",
      ),
    ).toThrow(/canonical tracked location/u);
    await expect(
      readFrozenFishHumanAttestationFile(
        path.resolve(FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH),
      ),
    ).rejects.toThrow(/absolute paths are not durable/u);
    await expect(
      readFrozenFishHumanAttestationFile("../human-attestation.json"),
    ).rejects.toThrow(/inside the repository/u);
  });

  it("evaluates independent review labels and exposes corrections as FP/FN", () => {
    const eligible = fixtureCase("1", "accept", "eligible", true);
    const blocked = fixtureCase("2", "reject", "blocked", false);
    const labeled = applyFrozenFishReviewLabels(
      [withoutReview(eligible), withoutReview(blocked)],
      [
        reviewLabel(eligible, "reject"),
        reviewLabel(blocked, "accept"),
      ],
    );

    const result = evaluateSemanticPointerCorpus(labeled, {
      mandatory: labeled.map((corpusCase) => corpusCase.caseId),
    });

    expect(result.confusionMatrix).toEqual({
      falseNegative: 1,
      falsePositive: 1,
      trueNegative: 0,
      truePositive: 0,
    });
    expect(result.gates.perfectPrecision).toBe(false);
    expect(result.gates.perfectRecall).toBe(false);
  });

  it("rejects missing, extra, duplicate, and evidence-stale review labels", () => {
    const corpusCase = fixtureCase("3", "accept", "eligible", true);
    const unlabeled = withoutReview(corpusCase);
    const valid = reviewLabel(corpusCase, "accept");

    expect(() => applyFrozenFishReviewLabels([unlabeled], [])).toThrow(
      /Missing frozen fish review labels/u,
    );
    expect(() =>
      applyFrozenFishReviewLabels([unlabeled], [valid, valid]),
    ).toThrow(/Duplicate frozen fish review label/u);
    expect(() =>
      applyFrozenFishReviewLabels([unlabeled], [
        { ...valid, caseId: "frozen_fish:extra" },
      ]),
    ).toThrow(/Extra frozen fish review label/u);
    expect(() =>
      applyFrozenFishReviewLabels([unlabeled], [
        { ...valid, evidenceHash: `sha256:${"f".repeat(64)}` },
      ]),
    ).toThrow(/Review label evidence hash drift/u);
  });

  it("calculates the exact TP/FP/FN/TN matrix and defined denominators", () => {
    const cases = [
      fixtureCase("tp", "accept", "eligible", true),
      fixtureCase("fp", "reject", "eligible", true),
      fixtureCase("fn", "accept", "review_required", false),
      fixtureCase("tn", "ambiguous", "blocked", false),
    ];

    const result = evaluateSemanticPointerCorpus(cases, {
      mandatory: cases.map((corpusCase) => corpusCase.caseId),
    });

    expect(result.confusionMatrix).toEqual({
      falseNegative: 1,
      falsePositive: 1,
      trueNegative: 1,
      truePositive: 1,
    });
    expect(result.metrics).toEqual({
      precision: 0.5,
      precisionDenominator: 2,
      recall: 0.5,
      recallDenominator: 2,
    });
    expect(result.gates.promotionReady).toBe(false);
  });

  it("reports zero denominators as undefined and fails promotion", () => {
    const rejectOnly = fixtureCase("reject", "reject", "blocked", false);
    const result = evaluateSemanticPointerCorpus([rejectOnly], {
      mandatory: [rejectOnly.caseId],
    });

    expect(result.metrics).toEqual({
      precision: undefined,
      precisionDenominator: 0,
      recall: undefined,
      recallDenominator: 0,
    });
    expect(result.gates).toMatchObject({
      metricsDefined: false,
      promotionReady: false,
    });
  });

  it("deduplicates identical evidence but rejects conflicting labels for one evidence hash", () => {
    const original = fixtureCase("original", "accept", "eligible", true);
    const duplicate = { ...original, caseId: "frozen_fish:duplicate" };
    const result = evaluateSemanticPointerCorpus([original, duplicate], {
      mandatory: [original.caseId, duplicate.caseId],
    });

    expect(result).toMatchObject({
      deduplicatedCaseCount: 1,
      duplicateEvidenceCount: 1,
    });
    expect(() =>
      evaluateSemanticPointerCorpus(
        [{ ...duplicate, label: "reject" }, original],
        { mandatory: [] },
      ),
    ).toThrow(/Conflicting corpus labels/u);
  });

  it("selects a deterministic source-family-stratified unchanged sample", () => {
    const cases = [
      fixtureCase("a", "accept", "eligible", true, ["family_a"]),
      fixtureCase("b", "accept", "eligible", true, ["family_a"]),
      fixtureCase("c", "accept", "eligible", true, ["family_a", "family_b"]),
      fixtureCase("d", "accept", "eligible", true, ["family_b"]),
    ];
    const contract = {
      algorithm: "sha256_per_source_family_v1" as const,
      minimumPerSourceFamily: 1,
      rate: 0.25,
      seed: "frozen-seed",
    };

    const first = selectSourceFamilyStratifiedSample(cases, contract);
    const second = selectSourceFamilyStratifiedSample([...cases].reverse(), contract);

    expect(second).toEqual(first);
    expect(first.length).toBeGreaterThanOrEqual(1);
    expect(
      semanticCorpusHash("sample_contract", {
        ...contract,
        seed: "different-seed",
      }),
    ).not.toBe(semanticCorpusHash("sample_contract", contract));
  });

  it("accepts only a complete digest-bound human approval attestation", () => {
    const binding = fixtureAttestationBinding();
    const valid = fixtureAttestation(binding);

    expect(
      validateSemanticPointerCorpusHumanAttestation(valid, binding),
    ).toMatchObject({ valid: true, errors: [] });

    for (const invalid of [
      { ...valid, reviewerId: "agent:codex" },
      { ...valid, reviewerId: "human:review_bot" },
      {
        ...valid,
        hashes: { ...valid.hashes, corpusHash: `sha256:${"0".repeat(64)}` },
      },
      {
        ...valid,
        scope: { ...valid.scope, caseCount: valid.scope.caseCount - 1 },
      },
      { ...valid, decision: "pending" },
    ]) {
      expect(
        validateSemanticPointerCorpusHumanAttestation(invalid, binding).valid,
      ).toBe(false);
    }
  });

  it("consumes a valid complete attestation and otherwise keeps the human gate closed", () => {
    const accept = fixtureCase("accept", "accept", "eligible", true);
    const reject = fixtureCase("reject", "reject", "blocked", false);
    accept.reviewer = {
      ...accept.reviewer,
      reviewerId: "agent:codex",
      reviewerKind: "agent",
      reviewStatus: "agent_reviewed",
    };
    reject.reviewer = { ...accept.reviewer };
    const binding = buildSemanticPointerCorpusAttestationBinding([accept, reject]);

    const withoutAttestation = evaluateSemanticPointerCorpus(
      [accept, reject],
      { mandatory: [accept.caseId, reject.caseId] },
    );
    const withAttestation = evaluateSemanticPointerCorpus(
      [accept, reject],
      { mandatory: [accept.caseId, reject.caseId] },
      { binding, value: fixtureAttestation(binding) },
    );

    expect(withoutAttestation.gates.humanReviewComplete).toBe(false);
    expect(withoutAttestation.gates.promotionReady).toBe(false);
    expect(withAttestation.gates).toMatchObject({
      humanReviewComplete: true,
      promotionReady: true,
    });
    expect(withAttestation.review).toMatchObject({
      attestationErrors: [],
      attestationProvided: true,
      attestedBy: "human:corpus_reviewer",
      humanReviewedCount: 2,
      requiredHumanReviewCount: 0,
    });

    const forgedBinding = {
      ...binding,
      casesFileHash: `sha256:${"f".repeat(64)}`,
    };
    const forged = evaluateSemanticPointerCorpus(
      [accept, reject],
      { mandatory: [accept.caseId, reject.caseId] },
      { binding: forgedBinding, value: fixtureAttestation(forgedBinding) },
    );
    expect(forged.gates.humanReviewComplete).toBe(false);
    expect(forged.review.attestationErrors).toContain(
      "attestation binding casesFileHash does not match evaluated cases",
    );
  });

  it("rejects a hash-bound evaluation that forges perfect metrics over FP/FN cases", () => {
    const falsePositive = fixtureCase("fp", "reject", "eligible", true);
    const falseNegative = fixtureCase(
      "fn",
      "accept",
      "review_required",
      false,
    );
    const cases = [falsePositive, falseNegative];
    const binding = buildSemanticPointerCorpusAttestationBinding(cases);
    const attestation = fixtureAttestation(binding);
    const actual = evaluateSemanticPointerCorpus(
      cases,
      buildSemanticPointerExpectedCoverage(cases),
      { binding, value: attestation },
    );
    const forged = structuredClone(actual);
    forged.confusionMatrix = {
      falseNegative: 0,
      falsePositive: 0,
      trueNegative: 1,
      truePositive: 1,
    };
    forged.metrics = {
      precision: 1,
      precisionDenominator: 1,
      recall: 1,
      recallDenominator: 1,
    };
    forged.gates = {
      ...forged.gates,
      perfectPrecision: true,
      perfectRecall: true,
      promotionReady: true,
    };

    expect(() =>
      assertSemanticPointerCorpusEvaluationMatchesCases({
        attestation,
        binding,
        cases,
        evaluation: forged,
      }),
    ).toThrow(/does not match deterministic recomputation/u);
    expect(() =>
      assertSemanticPointerCorpusEvaluationMatchesCases({
        attestation,
        binding,
        cases,
        evaluation: actual,
      }),
    ).not.toThrow();
  });
});

describe("committed frozen_fish gold corpus", () => {
  it("freezes the complete 1,186-row v1 baseline and all 1,412 v2 candidates", async () => {
    const { cases, evaluation, manifest } = await readCommittedCorpus();

    expect(cases).toHaveLength(1412);
    expect(manifest.counts).toMatchObject({
      caseCount: 1412,
      legacyV1BaselineCount: 1186,
      semanticV2CandidateCount: 1412,
      v2OnlyCount: 226,
      v1V2ChangedCount: 1309,
      sourceDependentCount: 870,
      conflictCount: 129,
      hostileCount: 756,
      mustKeepCount: 106,
      unchangedSampleCount: 102,
    });
    expect(
      cases.filter((corpusCase) =>
        corpusCase.coverageBuckets.includes("active_legacy_v1_baseline"),
      ),
    ).toHaveLength(1186);
    expect(
      cases.filter((corpusCase) =>
        corpusCase.coverageBuckets.includes("semantic_v2_candidate"),
      ),
    ).toHaveLength(1412);
    const incidentCases = ["10113", "11389", "20175", "25989"].map(
      (canonicalProductId) =>
        cases.find(
          (corpusCase) => corpusCase.canonicalProductId === canonicalProductId,
        ),
    );
    expect(incidentCases).toHaveLength(4);
    for (const incidentCase of incidentCases) {
      expect(incidentCase).toEqual(
        expect.objectContaining({
          label: "reject",
          expectedStatus: "blocked",
          coverageBuckets: expect.arrayContaining([
            "active_legacy_v1_baseline",
            "hostile",
            "quarantined",
            "v1_v2_changed",
          ]),
        }),
      );
    }
    expect(evaluation.evaluation.coverage).toMatchObject({
      active_legacy_v1_baseline: { complete: true, expectedCount: 1186 },
      semantic_v2_candidate: { complete: true, expectedCount: 1412 },
      v1_v2_changed: { complete: true, expectedCount: 1309 },
      source_dependent: { complete: true, expectedCount: 870 },
      conflict: { complete: true, expectedCount: 129 },
      hostile: { complete: true, expectedCount: 756 },
      must_keep: { complete: true, expectedCount: 106 },
      unchanged_sample: { complete: true, expectedCount: 102 },
    });
  });

  it("binds cases, hostile subset, coverage buckets, and sample to deterministic hashes", async () => {
    const { cases, casesText, evaluation, manifest, reviewLabels, reviewLabelsText } =
      await readCommittedCorpus();
    const expectedCoverage = Object.fromEntries(
      Object.keys(manifest.coverage).map((bucket) => [
        bucket,
        cases
          .filter((corpusCase) => corpusCase.coverageBuckets.includes(bucket))
          .map((corpusCase) => corpusCase.caseId)
          .sort(compareCodePoints),
      ]),
    );
    const hostileCases = cases.filter((corpusCase) =>
      corpusCase.coverageBuckets.includes("hostile"),
    );

    expect(manifest.hashes.casesFileHash).toBe(sha256Text(casesText));
    expect(manifest.hashes.corpusHash).toBe(
      semanticCorpusHash("frozen_fish_gold_corpus", cases),
    );
    expect(manifest.hashes.hostileCorpusHash).toBe(
      semanticCorpusHash(
        "frozen_fish_hostile_corpus",
        hostileCases.map((corpusCase) => ({
          caseId: corpusCase.caseId,
          evidenceHash: corpusCase.evidenceHash,
          label: corpusCase.label,
          reasonCodes: corpusCase.reasonCodes,
        })),
      ),
    );
    for (const [bucket, caseIds] of Object.entries(expectedCoverage)) {
      expect(manifest.coverage[bucket]).toEqual({
        caseCount: caseIds.length,
        caseIdsHash: semanticCorpusHash(`${bucket}_case_ids`, caseIds),
      });
    }
    expect(manifest.sampleContract.sampleHash).toBe(
      semanticCorpusHash(
        "frozen_fish_unchanged_sample",
        manifest.sampleContract.selectedCaseIds,
      ),
    );
    expect(evaluation.corpusHash).toBe(manifest.hashes.corpusHash);
    expect(evaluation.hostileCorpusHash).toBe(
      manifest.hashes.hostileCorpusHash,
    );
    expect(reviewLabels).toHaveLength(1412);
    expect(manifest.sourceSnapshots.reviewLabels).toMatchObject({
      fileHash: sha256Text(reviewLabelsText),
      recordCount: 1412,
    });
    expect(
      reviewLabels.every((label) =>
        cases.some(
          (corpusCase) =>
            corpusCase.caseId === label.caseId &&
            corpusCase.evidenceHash === label.evidenceHash &&
            corpusCase.label === label.label,
        ),
      ),
    ).toBe(true);
  });

  it("reports perfect corpus-bounded metrics with the approved human attestation", async () => {
    const { cases, evaluation, manifest } = await readCommittedCorpus();

    expect(evaluation.evaluation.confusionMatrix).toEqual({
      falseNegative: 0,
      falsePositive: 0,
      trueNegative: 1306,
      truePositive: 106,
    });
    expect(evaluation.evaluation.metrics).toEqual({
      precision: 1,
      precisionDenominator: 106,
      recall: 1,
      recallDenominator: 106,
    });
    expect(evaluation.evaluation.gates).toEqual({
      coverageComplete: true,
      humanReviewComplete: true,
      metricsDefined: true,
      perfectPrecision: true,
      perfectRecall: true,
      promotionReady: true,
    });
    expect(evaluation.evaluation.review).toEqual({
      agentReviewedCount: 1412,
      attestationErrors: [],
      attestationProvided: true,
      attestedBy: "human:ohadstoller",
      humanReviewedCount: 1412,
      requiredHumanReviewCount: 0,
    });
    expect(manifest.reviewProvenance).toMatchObject({
      reviewerId: "agent:codex-gpt-5.5",
      reviewerKind: "agent",
      humanReviewComplete: true,
      humanReviewerId: "human:ohadstoller",
      requiredPromotionReviewerKind: "human",
    });
    expect(cases.every(hasCompleteProvenance)).toBe(true);
  });

  it("keeps the template unsigned while validating the exact-hash canonical attestation", async () => {
    const {
      cases,
      humanAttestation,
      humanAttestationSchema,
      humanAttestationTemplate,
      manifest,
    } = await readCommittedCorpus();
    const binding: SemanticPointerCorpusAttestationBinding = {
      caseCount: cases.length,
      caseIdsHash: manifest.humanAttestation.caseIdsHash,
      casesFileHash: manifest.hashes.casesFileHash,
      corpusHash: manifest.hashes.corpusHash,
      hostileCorpusHash: manifest.hashes.hostileCorpusHash,
      pointerId: "frozen_fish",
    };

    expect(humanAttestationSchema.properties).toMatchObject({
      decision: { const: "approve" },
      hashes: {
        properties: {
          casesFileHash: { const: binding.casesFileHash },
          corpusHash: { const: binding.corpusHash },
          hostileCorpusHash: { const: binding.hostileCorpusHash },
        },
      },
      scope: {
        properties: {
          caseCount: { const: 1412 },
          caseIdsHash: { const: binding.caseIdsHash },
          scope: { const: "all_cases" },
        },
      },
    });
    expect(
      validateSemanticPointerCorpusHumanAttestation(
        humanAttestationTemplate,
        binding,
      ),
    ).toMatchObject({ valid: false });
    expect(
      validateSemanticPointerCorpusHumanAttestation(
        humanAttestation,
        binding,
      ),
    ).toMatchObject({
      valid: true,
      attestation: {
        decision: "approve",
        reviewerId: "human:ohadstoller",
      },
    });
    expect(manifest.humanAttestation.currentStatus).toBe("approved");
  });
});

async function readCommittedCorpus() {
  const [
    casesText,
    evaluationText,
    humanAttestationText,
    humanAttestationSchemaText,
    humanAttestationTemplateText,
    manifestText,
    reviewLabelsText,
  ] = await Promise.all([
    readFile(path.join(corpusDir, "cases.jsonl"), "utf8"),
    readFile(path.join(corpusDir, "evaluation.json"), "utf8"),
    readFile(path.join(corpusDir, "human-attestation.json"), "utf8"),
    readFile(path.join(corpusDir, "human-attestation.schema.json"), "utf8"),
    readFile(path.join(corpusDir, "human-attestation.template.json"), "utf8"),
    readFile(path.join(corpusDir, "manifest.json"), "utf8"),
    readFile(path.join(corpusDir, "review-labels.jsonl"), "utf8"),
  ]);
  return {
    casesText,
    cases: casesText
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as SemanticPointerCorpusCase),
    evaluation: JSON.parse(evaluationText) as CorpusEvaluationArtifact,
    humanAttestation: JSON.parse(humanAttestationText) as unknown,
    humanAttestationSchema: JSON.parse(
      humanAttestationSchemaText,
    ) as HumanAttestationSchema,
    humanAttestationTemplate: JSON.parse(humanAttestationTemplateText) as unknown,
    manifest: JSON.parse(manifestText) as CorpusManifest,
    reviewLabelsText,
    reviewLabels: reviewLabelsText
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as FrozenFishReviewLabel),
  };
}

function hasCompleteProvenance(corpusCase: SemanticPointerCorpusCase): boolean {
  return Boolean(
    corpusCase.reviewer.reviewerId &&
      corpusCase.reviewReason &&
      corpusCase.reasonCodes.length > 0 &&
      corpusCase.evidence.canonicalNameHash &&
      corpusCase.evidence.canonicalNormalizedNameHash &&
      corpusCase.evidence.classifierVersion &&
      corpusCase.evidence.decisionHash &&
      corpusCase.evidence.sourceSetHash &&
      corpusCase.evidence.specHash &&
      corpusCase.evidenceHash,
  );
}

interface CorpusManifest {
  counts: Record<string, number>;
  coverage: Record<string, { caseCount: number; caseIdsHash: string }>;
  hashes: {
    casesFileHash: string;
    corpusHash: string;
    hostileCorpusHash: string;
  };
  humanAttestation: {
    caseIdsHash: string;
    currentStatus: string;
  };
  reviewProvenance: Record<string, unknown>;
  sourceSnapshots: {
    reviewLabels: {
      fileHash: string;
      recordCount: number;
    };
  };
  sampleContract: {
    sampleHash: string;
    selectedCaseIds: string[];
  };
}

function withoutReview(
  corpusCase: SemanticPointerCorpusCase,
): Omit<SemanticPointerCorpusCase, "label" | "reviewReason" | "reviewer"> {
  const {
    label: _label,
    reviewReason: _reviewReason,
    reviewer: _reviewer,
    ...unlabeled
  } = corpusCase;
  void _label;
  void _reviewReason;
  void _reviewer;
  return unlabeled;
}

function reviewLabel(
  corpusCase: SemanticPointerCorpusCase,
  label: FrozenFishReviewLabel["label"],
): FrozenFishReviewLabel {
  return {
    canonicalProductId: corpusCase.canonicalProductId,
    caseId: corpusCase.caseId,
    evidenceHash: corpusCase.evidenceHash,
    label,
    rationale: `Independent fixture review labels ${corpusCase.caseId} as ${label}.`,
    reviewer: {
      reviewerId: "human:fixture_reviewer",
      reviewerKind: "human",
      reviewedAt: "2026-07-12T21:30:00.000Z",
      reviewMethod: "independent_fixture_review",
      reviewStatus: "reviewed",
    },
  };
}

interface HumanAttestationSchema {
  properties: Record<string, unknown>;
}

interface CorpusEvaluationArtifact {
  corpusHash: string;
  hostileCorpusHash: string;
  evaluation: ReturnType<typeof evaluateSemanticPointerCorpus>;
}

function fixtureCase(
  id: string,
  label: SemanticPointerCorpusCase["label"],
  expectedStatus: SemanticPointerCorpusCase["expectedStatus"],
  expectedImportable: boolean,
  sourceFamilyKeys = ["family_fixture"],
): SemanticPointerCorpusCase {
  return {
    canonicalName: id,
    canonicalProductId: id,
    canonicalResult:
      expectedStatus === "eligible"
        ? "pass"
        : expectedStatus === "blocked"
          ? "contradiction"
          : "ambiguous",
    caseId: `frozen_fish:${id}`,
    coverageBuckets: ["fixture"],
    evidence: {
      canonicalNameHash: `canonical:${id}`,
      canonicalNormalizedNameHash: `canonical-normalized:${id}`,
      classifierVersion: "semantic_v2",
      decisionHash: `decision:${id}`,
      legacyV1SourceKeys: [],
      sourceEvidenceHashes: [],
      sourceSetHash: `source-set:${id}`,
      specHash: "spec:fixture",
    },
    evidenceHash: sha256Text(`evidence:${id}`),
    expectedImportable,
    expectedStatus,
    label,
    pointerId: "frozen_fish",
    reasonCodes: ["fixture"],
    reviewer: {
      reviewerId: "human:fixture",
      reviewerKind: "human",
      reviewedAt: "2026-07-12T00:00:00.000Z",
      reviewMethod: "fixture",
      reviewStatus: "reviewed",
    },
    reviewReason: "fixture",
    sourceAggregate: "neutral",
    sourceFamilyKeys,
  };
}

function fixtureAttestationBinding(
  caseCount = 1412,
  caseIds = Array.from({ length: caseCount }, (_, index) => `frozen_fish:${index + 1}`),
): SemanticPointerCorpusAttestationBinding {
  return {
    caseCount,
    caseIdsHash: semanticCorpusHash("all_corpus_case_ids", caseIds),
    casesFileHash: `sha256:${"1".repeat(64)}`,
    corpusHash: `sha256:${"2".repeat(64)}`,
    hostileCorpusHash: `sha256:${"3".repeat(64)}`,
    pointerId: "frozen_fish",
  };
}

function fixtureAttestation(
  binding: SemanticPointerCorpusAttestationBinding,
): SemanticPointerCorpusHumanAttestation {
  return {
    artifactKind: "semantic_pointer_corpus_human_attestation",
    artifactVersion: "1.0",
    decision: "approve",
    evidenceRefs: ["corpus/README.md", "corpus/evaluation.json"],
    hashes: {
      casesFileHash: binding.casesFileHash,
      corpusHash: binding.corpusHash,
      hostileCorpusHash: binding.hostileCorpusHash,
    },
    pointerId: binding.pointerId,
    rationale: "Reviewed all frozen fish corpus cases and approve this exact digest.",
    reviewedAt: "2026-07-12T21:00:00.000Z",
    reviewerId: "human:corpus_reviewer",
    scope: {
      caseCount: binding.caseCount,
      caseIdsHash: binding.caseIdsHash,
      scope: "all_cases",
    },
  };
}

function sha256Text(text: string): string {
  return `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
