import { describe, expect, it } from "vitest";

import {
  buildCanonicalIdentityIndexEvaluatorReport,
  type CanonicalIdentityDiagnosticReport,
} from "../canonical-identity-index-evaluator";

const baseDiagnosticReport: CanonicalIdentityDiagnosticReport = {
  artifact: "canonical_identity_index_diagnostic",
  artifactVersion: "0.1",
  artifactRef: "fixture",
  status: "diagnostic_only_no_runtime_promotion",
  blockers: ["identity_index_diagnostic_only"],
  capabilityFlags: {
    mayActivateAliases: false,
    mayEnableBroadFuzzyMatching: false,
    mayPromoteCustomerFacingMatches: false,
    mayWriteDb: false,
  },
  catalog: {
    sourceRows: 3,
    aliasesIndexed: 6,
    tokenKeys: 4,
    exactCodeKeys: 2,
    codeSuffixKeys: 8,
  },
  summary: {
    receiptRows: 3,
    candidateFoundRows: 3,
    activeRuntimeRows: 1,
    needsReviewRows: 1,
    blockedRows: 1,
    noCandidateRows: 0,
    statusCounts: {
      active_runtime: 1,
      needs_review: 1,
      blocked_ambiguous: 1,
    },
    blockerCounts: {
      below_runtime_threshold: 1,
      ambiguous_top_candidate: 1,
    },
  },
  rows: {
    activeRuntime: [
      {
        lineId: "active-row",
        rawName: "מלח ים דק 500 גרם",
        itemCode: "523224",
        status: "active_runtime",
        selected: {
          canonicalProductId: "cp-salt",
          canonicalName: "מלח ים דק",
          sourceProductId: "sp-salt",
          sourceItemCode: "7290000523224",
          sourceItemName: "מלח ים דק 500ג",
          alias: "מלח ים דק 500ג",
          score: 0.9,
          tokenContainment: 1,
          tokenJaccard: 0.85,
          evidenceKinds: ["code_suffix", "name_tokens"],
          blockers: [],
        },
        candidates: [],
        blockers: [],
      },
    ],
    needsReview: [
      {
        lineId: "review-row",
        rawName: "כביסה בדין כחול 4 קג",
        itemCode: "342856",
        status: "needs_review",
        selected: {
          canonicalProductId: "cp-badin",
          canonicalName: "בדין כחול",
          sourceProductId: "sp-badin",
          sourceItemCode: "7290000342856",
          sourceItemName: "בדין מרכך כביסה כחול",
          alias: "בדין מרכך כביסה כחול",
          score: 0.7,
          tokenContainment: 0.75,
          tokenJaccard: 0.6,
          evidenceKinds: ["code_suffix", "name_tokens"],
          blockers: [],
        },
        candidates: [],
        blockers: ["below_runtime_threshold"],
      },
    ],
    blockedAmbiguous: [
      {
        lineId: "blocked-row",
        rawName: "קוטג 250 גרם 6%",
        itemCode: "4127329",
        status: "blocked_ambiguous",
        selected: {
          canonicalProductId: "cp-cottage",
          canonicalName: "קוטג 250 גרם 5%",
          sourceProductId: "sp-cottage",
          sourceItemCode: "7290004127329",
          sourceItemName: "קוטג 250 גרם 5%",
          alias: "קוטג 250 גרם 5%",
          score: 0.88,
          tokenContainment: 0.8,
          tokenJaccard: 0.7,
          evidenceKinds: ["code_suffix", "name_tokens"],
          blockers: ["percent_conflict"],
        },
        candidates: [],
        blockers: ["percent_conflict"],
      },
    ],
    noCandidate: [],
  },
};

describe("canonical identity index evaluator", () => {
  it("allows only active runtime rows to become promotion candidates", () => {
    const report = buildCanonicalIdentityIndexEvaluatorReport({
      diagnosticReport: baseDiagnosticReport,
    });

    expect(report.status).toBe("evaluator_passed");
    expect(report.counts).toEqual({
      activeRuntimeCandidates: 1,
      activeRowsWithBlockers: 0,
      blockedNonPromotableRows: 2,
      falsePositives: 0,
      missingSelectedActiveRows: 0,
      totalCases: 3,
    });
    expect(report.caseResults).toEqual([
      expect.objectContaining({
        lineId: "active-row",
        expected: "promote",
        result: "true_positive",
      }),
      expect.objectContaining({
        lineId: "review-row",
        expected: "do_not_promote",
        result: "true_negative",
      }),
      expect.objectContaining({
        lineId: "blocked-row",
        expected: "do_not_promote",
        result: "true_negative",
      }),
    ]);
    expect(report.capabilityFlags).toEqual({
      mayActivateAliases: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteCustomerFacingMatches: false,
      mayPromoteIdentityIndexDiagnosticLookupRows: true,
      mayWriteDb: false,
    });
  });

  it("fails the gate if an active runtime row has no selected source-backed candidate", () => {
    const broken: CanonicalIdentityDiagnosticReport = {
      ...baseDiagnosticReport,
      rows: {
        ...baseDiagnosticReport.rows,
        activeRuntime: [
          {
            ...baseDiagnosticReport.rows.activeRuntime[0],
            selected: null,
          },
        ],
      },
    };

    const report = buildCanonicalIdentityIndexEvaluatorReport({
      diagnosticReport: broken,
    });

    expect(report.status).toBe("evaluator_failed");
    expect(report.counts.missingSelectedActiveRows).toBe(1);
    expect(report.capabilityFlags.mayPromoteIdentityIndexDiagnosticLookupRows).toBe(
      false,
    );
  });
});
