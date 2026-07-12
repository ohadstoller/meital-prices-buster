import { describe, expect, it } from "vitest";

import type { InsightCatalogEvidenceRow } from "../insight-candidate-generator";
import type { GeneratedInsightCandidate } from "../insight-family-key";
import {
  buildGeneratedInsightImportDryRun,
  type GeneratedInsightSemanticReview,
} from "../insight-candidate-review";
import { INSIGHT_POINTER_EXPANDED_SPECS } from "../insight-pointer-expanded-catalog";
import { classifySemanticPointerEvidence } from "../semantic-pointer-classifier";

const CONFLICT_INDEX_HASH = `sha256:${"a".repeat(64)}`;
const HOSTILE_CORPUS_HASH = `sha256:${"b".repeat(64)}`;
const INVENTORY_HASH = `sha256:${"c".repeat(64)}`;
const QUARANTINE_REVISION = `1:sha256:${"d".repeat(64)}`;
const OTHER_QUARANTINE_REVISION = `2:sha256:${"e".repeat(64)}`;
const HUMAN_APPROVED_AT = "2026-07-12T12:30:00.000Z";

const catalogEvidence: InsightCatalogEvidenceRow = {
  barcodeKind: "global_ean13",
  brand: "סטארקיסט",
  canonicalName: "טונה סטארקיסט במים",
  canonicalProductId: "cp_starkist_tuna",
  category: "pantry",
  chainCount: 6,
  latestSnapshotDate: "2026-07-01",
  manufacturerName: "דיפלומט",
  maxPrice: 22.9,
  minPrice: 18.9,
  normalizedName: "טונה סטארקיסט במים 12 160 גרם",
  priceRowCount: 84,
  seedRank: 12,
  sourceChainId: "fixture_chain_id",
  sourceItemCode: "7290005287206",
  sourceItemName: "טונה סטארקיסט במים 12*160 גרם",
  sourceProductId: "101",
  storeCount: 45,
};

describe("buildGeneratedInsightImportDryRun", () => {
  it("blocks review-only generated rows but still reports matcher replay coverage", () => {
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate: candidateFixture({
            claimLevel: "needs_fact_check",
            insightText: null,
            reviewStatus: "candidate",
          }),
          catalogEvidence: [catalogEvidence],
          score: 0.9,
          seedNames: ["טונה סטארקיסט"],
          seedRanks: [12],
        },
      ],
      sourcePath: "summary.json",
    });

    expect(report.counts).toMatchObject({
      blockedRows: 1,
      importableRows: 0,
      reviewOnlyBlockedRows: 1,
      sourceCandidates: 1,
    });
    expect(report.replay).toMatchObject({
      catalogEvidenceRows: 1,
      matchedEvidenceRows: 1,
      replayedCandidates: 1,
    });
    expect(report.blockedRows[0]).toMatchObject({
      candidateId: "cand_test_tuna",
      reasons: expect.arrayContaining([
        "review_status_not_approved",
        "claim_level_needs_fact_check",
        "missing_insight_text",
      ]),
    });
  });

  it("allows approved product-family anchors with reviewed copy and replay evidence", () => {
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate: candidateFixture({
            approvedAt: "2026-07-06T12:00:00.000Z",
            claimLevel: "category_pattern",
            insightText: "מס היבוא על טונה משפיע על המחיר.",
            reviewStatus: "approved_soft_claim",
            reviewer: "maytal",
          }),
          catalogEvidence: [catalogEvidence],
          score: 0.9,
          seedNames: ["טונה סטארקיסט"],
          seedRanks: [12],
        },
      ],
      sourcePath: "summary.json",
    });

    expect(report.counts).toMatchObject({
      blockedRows: 0,
      importableRows: 1,
      missingCopyBlockedRows: 0,
    });
    expect(report.importableRows[0]).toMatchObject({
      active: true,
      match_scope: "exact_or_broad",
      source_key:
        "generated:v1:product_family_anchor:pf_test_tuna:import_tax:copy_pending_v1",
    });
  });

  it("keeps exact-product generated rows exact-only before import", () => {
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate: candidateFixture({
            approvedAt: "2026-07-06T12:00:00.000Z",
            canonicalProductId: "cp_starkist_tuna",
            claimLevel: "specific_evidence",
            insightText: "התאמה מדויקת.",
            matchScope: "exact_or_broad",
            productBarcode: "7290005287206",
            reviewStatus: "approved",
            reviewer: "maytal",
            scopeType: "exact_product",
            sourceKey:
              "generated:v1:exact_product:pf_test_tuna:import_tax:copy_pending_v1",
          }),
          catalogEvidence: [catalogEvidence],
          score: 0.9,
          seedNames: ["טונה סטארקיסט"],
          seedRanks: [12],
        },
      ],
      sourcePath: "summary.json",
    });

    expect(report.counts.importableRows).toBe(0);
    expect(report.blockedRows[0].reasons).toContain(
      "exact_product candidates must use match_scope exact_only",
    );
  });

  it("does not let approved copy stand in for a v2 semantic decision", () => {
    const candidate = approvedFrozenFishCandidate();
    const report = buildGeneratedInsightImportDryRun({
      candidates: [{ candidate, catalogEvidence: [catalogEvidence] }],
      sourcePath: "semantic-v2.jsonl",
    });

    expect(report.counts).toMatchObject({
      blockedRows: 1,
      importableRows: 0,
      semanticBlockedRows: 1,
    });
    expect(report.blockedRows[0]?.reasons).toContain(
      "semantic_decision_missing",
    );
  });

  it("blocks an unknown generated source-key version instead of treating it as legacy", () => {
    const candidate = {
      ...approvedFrozenFishCandidate(),
      sourceKey:
        "generated:v3:exact_product:cp_frozen_fish:government_or_regulation:pointer_approved_copy_v1",
      sourceKeyVersion:
        "v3" as GeneratedInsightCandidate["sourceKeyVersion"],
    };
    const report = buildGeneratedInsightImportDryRun({
      candidates: [{ candidate, catalogEvidence: [catalogEvidence] }],
      sourcePath: "unknown-version.jsonl",
    });

    expect(report.counts).toMatchObject({
      blockedRows: 1,
      importableRows: 0,
      schemaBlockedRows: 1,
    });
    expect(report.blockedRows[0]?.reasons).toContain(
      "unsupported source_key_version: v3",
    );
  });

  it("imports a v2 row only when the semantic rule independently approved it", () => {
    const candidate = approvedFrozenFishCandidate();
    const decision = eligibleFrozenFishDecision();
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate,
          catalogEvidence: [catalogEvidence],
          semanticReview: approvedSemanticReview({ decision }),
        },
      ],
      sourcePath: "semantic-v2.jsonl",
    });

    expect(report.counts).toMatchObject({
      blockedRows: 0,
      importableRows: 1,
      semanticBlockedRows: 0,
    });
    expect(report.importableRows[0]).toMatchObject({
      canonical_product_id: "cp_frozen_fish",
      metadata: {
        sourceKeyVersion: "v2",
        semanticPointer: {
          approvalStatus: "approved_by_rule",
          pointerId: "frozen_fish",
        },
      },
      source_key:
        "generated:v2:exact_product:cp_frozen_fish:government_or_regulation:pointer_approved_copy_v1",
    });
  });

  it.each([
    {
      name: "missing promotion gate",
      review: approvedSemanticReview({ promotionGate: undefined }),
      reason: "semantic_promotion_gate_missing",
    },
    {
      name: "blank inventory hash",
      review: approvedSemanticReview({
        promotionGate: validPromotionGate({ inventoryHash: "" }),
      }),
      reason: "semantic_inventory_hash_missing",
    },
    {
      name: "missing top-level quarantine revision",
      review: approvedSemanticReview({ quarantineRevision: null }),
      reason: "semantic_quarantine_revision_missing",
    },
    {
      name: "mismatched quarantine revision",
      review: approvedSemanticReview({
        quarantineRevision: OTHER_QUARANTINE_REVISION,
      }),
      reason: "semantic_quarantine_revision_mismatch",
    },
    {
      name: "invalid conflict index hash",
      review: approvedSemanticReview({
        promotionGate: validPromotionGate({
          conflictIndexHash: "sha256:abc",
        }),
      }),
      reason: "semantic_conflict_index_hash_invalid",
    },
    {
      name: "invalid hostile corpus hash",
      review: approvedSemanticReview({
        promotionGate: validPromotionGate({
          hostileCorpusHash: "hostile_fixture_v1",
        }),
      }),
      reason: "semantic_hostile_corpus_hash_invalid",
    },
    {
      name: "invalid inventory hash",
      review: approvedSemanticReview({
        promotionGate: validPromotionGate({
          inventoryHash: `sha256:${"f".repeat(63)}`,
        }),
      }),
      reason: "semantic_inventory_hash_invalid",
    },
    {
      name: "invalid quarantine revision hash",
      review: approvedSemanticReview({
        promotionGate: validPromotionGate({
          quarantineRevision: "quarantine_fixture_v1",
        }),
        quarantineRevision: "quarantine_fixture_v1",
      }),
      reason: "semantic_quarantine_revision_invalid",
    },
    {
      name: "pointer mismatch",
      review: approvedSemanticReview({ pointerId: "other_pointer" }),
      reason: "semantic_pointer_mismatch",
    },
  ])("blocks v2 review evidence with $name", ({ review, reason }) => {
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate: approvedFrozenFishCandidate(),
          semanticReview: review,
        },
      ],
      sourcePath: "semantic-v2-invalid-gate.jsonl",
    });

    expect(report.counts.importableRows).toBe(0);
    expect(report.blockedRows[0]?.reasons).toContain(reason);
  });

  it.each([
    {
      name: "wrong deterministic rule reviewer",
      review: approvedSemanticReview({ semanticReviewer: "semantic-reviewer" }),
      reason: "semantic_rule_reviewer_mismatch",
    },
    {
      name: "rule approval carrying a human timestamp",
      review: approvedSemanticReview({ semanticApprovedAt: HUMAN_APPROVED_AT }),
      reason: "semantic_rule_approval_timestamp_not_allowed",
    },
    {
      name: "human approval without a reviewer",
      review: humanApprovedSemanticReview({ semanticReviewer: null }),
      reason: "semantic_human_reviewer_missing",
    },
    {
      name: "human approval by the copy reviewer",
      review: humanApprovedSemanticReview({ semanticReviewer: "copy-reviewer" }),
      reason: "semantic_human_reviewer_not_independent",
    },
    {
      name: "human approval by the generated-pointer copy identity",
      review: humanApprovedSemanticReview({
        semanticReviewer: "user_supplied_pointer_copy",
      }),
      reason: "semantic_human_reviewer_not_independent",
    },
    {
      name: "human approval by the deterministic rule identity",
      review: humanApprovedSemanticReview({
        semanticReviewer: "deterministic_rule:semantic_v2",
      }),
      reason: "semantic_human_reviewer_not_independent",
    },
    {
      name: "human approval by an unstructured bot identity",
      review: humanApprovedSemanticReview({ semanticReviewer: "bot" }),
      reason: "semantic_human_reviewer_invalid",
    },
    {
      name: "human approval by a structured automation identity",
      review: humanApprovedSemanticReview({
        semanticReviewer: "human:review_bot",
      }),
      reason: "semantic_human_reviewer_invalid",
    },
    {
      name: "human approval without a valid ISO timestamp",
      review: humanApprovedSemanticReview({
        semanticApprovedAt: "2026-07-12",
      }),
      reason: "semantic_human_approval_timestamp_invalid",
    },
  ])("blocks semantic approval with $name", ({ review, reason }) => {
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate: approvedFrozenFishCandidate(),
          semanticReview: review,
        },
      ],
      sourcePath: "semantic-v2-invalid-approval.jsonl",
    });

    expect(report.counts.importableRows).toBe(0);
    expect(report.blockedRows[0]?.reasons).toContain(reason);
  });

  it("accepts an independent human semantic reviewer with a canonical ISO timestamp", () => {
    const report = buildGeneratedInsightImportDryRun({
      candidates: [
        {
          candidate: approvedFrozenFishCandidate(),
          semanticReview: humanApprovedSemanticReview(),
        },
      ],
      sourcePath: "semantic-v2-human-approved.jsonl",
    });

    expect(report.counts).toMatchObject({
      blockedRows: 0,
      importableRows: 1,
      semanticBlockedRows: 0,
    });
    expect(report.importableRows[0]?.metadata).toMatchObject({
      semanticPointer: {
        approvalStatus: "approved_by_human",
        semanticApprovedAt: HUMAN_APPROVED_AT,
        semanticReviewer: "human:semantic-human-reviewer",
      },
    });
  });

  it("blocks quarantined, unresolved, mismatched, or v1-attached semantic reviews", () => {
    const quarantinedDecision = classifySemanticPointerEvidence({
      canonicalName: "פילה סלמון קפוא",
      canonicalProductId: "cp_frozen_fish",
      pointerId: "frozen_fish",
      quarantineGateLoaded: true,
      quarantined: true,
      sourceAliases: [],
      spec: frozenFishSpec(),
      unresolvedPointerConflict: false,
    });
    const conflictDecision = classifySemanticPointerEvidence({
      canonicalName: "פילה סלמון קפוא",
      canonicalProductId: "cp_frozen_fish",
      pointerId: "frozen_fish",
      quarantineGateLoaded: true,
      quarantined: false,
      sourceAliases: [],
      spec: frozenFishSpec(),
      unresolvedPointerConflict: true,
    });
    const v1Candidate = candidateFixture({
      approvedAt: "2026-07-12T12:00:00.000Z",
      canonicalProductId: "cp_frozen_fish",
      claimLevel: "category_pattern",
      insightText: "בדיקת דג קפוא",
      matchScope: "exact_only",
      reviewStatus: "approved_soft_claim",
      reviewer: "copy-reviewer",
      scopeType: "exact_product",
      sourceKey:
        "generated:v1:exact_product:pf_test_tuna:import_tax:copy_pending_v1",
    });
    const cases = [
      {
        candidate: approvedFrozenFishCandidate(),
        reason: "semantic_pair_quarantined",
        review: approvedSemanticReview({ decision: quarantinedDecision }),
      },
      {
        candidate: approvedFrozenFishCandidate(),
        reason: "semantic_conflict_unresolved",
        review: approvedSemanticReview({ decision: conflictDecision }),
      },
      {
        candidate: {
          ...approvedFrozenFishCandidate(),
          canonicalProductId: "cp_other",
        },
        reason: "semantic_canonical_product_mismatch",
        review: approvedSemanticReview(),
      },
      {
        candidate: v1Candidate,
        reason: "semantic_review_requires_v2_source_key",
        review: approvedSemanticReview(),
      },
    ];

    for (const testCase of cases) {
      const report = buildGeneratedInsightImportDryRun({
        candidates: [
          { candidate: testCase.candidate, semanticReview: testCase.review },
        ],
        sourcePath: "semantic-v2-blocked.jsonl",
      });
      expect(report.counts.importableRows).toBe(0);
      expect(report.blockedRows[0]?.reasons).toContain(testCase.reason);
    }
  });
});

function eligibleFrozenFishDecision() {
  return classifySemanticPointerEvidence({
    canonicalName: "פילה סלמון קפוא",
    canonicalProductId: "cp_frozen_fish",
    pointerId: "frozen_fish",
    quarantineGateLoaded: true,
    quarantined: false,
    sourceAliases: [],
    spec: frozenFishSpec(),
    unresolvedPointerConflict: false,
  });
}

function validPromotionGate(
  overrides: Partial<
    NonNullable<GeneratedInsightSemanticReview["promotionGate"]>
  > = {},
): NonNullable<GeneratedInsightSemanticReview["promotionGate"]> {
  return {
    conflictChecked: true,
    conflictIndexHash: CONFLICT_INDEX_HASH,
    hostileCorpusHash: HOSTILE_CORPUS_HASH,
    inventoryHash: INVENTORY_HASH,
    quarantineChecked: true,
    quarantineRevision: QUARANTINE_REVISION,
    ...overrides,
  };
}

function approvedSemanticReview(
  overrides: Partial<GeneratedInsightSemanticReview> = {},
): GeneratedInsightSemanticReview {
  return {
    approvalStatus: "approved_by_rule",
    decision: eligibleFrozenFishDecision(),
    pointerId: "frozen_fish",
    promotionGate: validPromotionGate(),
    quarantineRevision: QUARANTINE_REVISION,
    semanticApprovedAt: null,
    semanticReviewer: "deterministic_rule:semantic_v2",
    ...overrides,
  };
}

function humanApprovedSemanticReview(
  overrides: Partial<GeneratedInsightSemanticReview> = {},
): GeneratedInsightSemanticReview {
  return approvedSemanticReview({
    approvalStatus: "approved_by_human",
    semanticApprovedAt: HUMAN_APPROVED_AT,
    semanticReviewer: "human:semantic-human-reviewer",
    ...overrides,
  });
}

function approvedFrozenFishCandidate(): GeneratedInsightCandidate {
  return candidateFixture({
    anchorFamilyKey: "cp_frozen_fish",
    approvedAt: "2026-07-12T12:00:00.000Z",
    canonicalProductId: "cp_frozen_fish",
    claimLevel: "category_pattern",
    copyTemplateHash: "pointer_approved_copy_v1",
    insightText: "בדיקת דג קפוא",
    matchScope: "exact_only",
    reviewStatus: "approved_soft_claim",
    reviewer: "copy-reviewer",
    scopeType: "exact_product",
    sourceKey:
      "generated:v2:exact_product:cp_frozen_fish:government_or_regulation:pointer_approved_copy_v1",
    sourceKeyVersion: "v2",
    reasonCategory: "government_or_regulation",
  });
}

function frozenFishSpec() {
  const spec = INSIGHT_POINTER_EXPANDED_SPECS.find(
    (candidate) => candidate.pointerId === "frozen_fish",
  )?.semanticV2;
  if (!spec) throw new Error("Expected frozen_fish semantic v2 spec.");
  return spec;
}

function candidateFixture(
  overrides: Partial<GeneratedInsightCandidate>,
): GeneratedInsightCandidate {
  return {
    anchorFamilyKey: "pf_test_tuna",
    approvedAt: null,
    candidateId: "cand_test_tuna",
    canonicalProductId: null,
    claimLevel: "needs_fact_check",
    copyTemplateHash: "copy_pending_v1",
    evidenceRefs: ["workbook:rank:12", "catalog:source_products:101"],
    insightText: null,
    matchScope: "exact_or_broad",
    normalizedProductName: "סטארקיסט טונה",
    parentScopeKey: null,
    productBarcode: null,
    productName: "סטארקיסט טונה",
    reasonCategory: "import_tax",
    representativeCodes: ["7290005287206"],
    reviewStatus: "candidate",
    reviewer: null,
    scopeType: "product_family_anchor",
    sourceKey:
      "generated:v1:product_family_anchor:pf_test_tuna:import_tax:copy_pending_v1",
    ...overrides,
  };
}
