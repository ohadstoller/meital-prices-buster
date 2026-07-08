import { describe, expect, it } from "vitest";

import type { InsightCatalogEvidenceRow } from "../insight-candidate-generator";
import type { GeneratedInsightCandidate } from "../insight-family-key";
import { buildGeneratedInsightImportDryRun } from "../insight-candidate-review";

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
});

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
