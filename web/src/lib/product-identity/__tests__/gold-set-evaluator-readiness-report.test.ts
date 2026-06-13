import { describe, expect, it } from "vitest";

import {
  buildGoldSetEvaluatorReadinessReport,
  type GoldSetEvaluatorReadinessCase,
  type GoldSetEvaluatorReadinessReport,
} from "../gold-set-evaluator-readiness-report";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import {
  buildStaticSourceOfTruthIndex,
  type StaticSourceOfTruthArtifacts,
} from "../source-of-truth-evaluator";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";
import type { GoldSetArtifact, GoldSetCase } from "../gold-set-evaluator";

const goldSet = loadGoldSetArtifact();
const sourceTruthArtifacts = loadStaticSourceOfTruthArtifacts();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(sourceTruthArtifacts);

function currentReport(): GoldSetEvaluatorReadinessReport {
  return buildGoldSetEvaluatorReadinessReport(goldSet, sourceTruthIndex);
}

function cloneGoldSet(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(goldSet)) as GoldSetArtifact;
}

function cloneSourceTruthArtifacts(): StaticSourceOfTruthArtifacts {
  return JSON.parse(
    JSON.stringify(sourceTruthArtifacts),
  ) as StaticSourceOfTruthArtifacts;
}

function replaceCase(
  artifact: GoldSetArtifact,
  caseId: string,
  updateCase: (goldCase: GoldSetCase) => GoldSetCase,
): GoldSetArtifact {
  return {
    ...artifact,
    cases: artifact.cases.map((goldCase) =>
      goldCase.case_id === caseId ? updateCase(goldCase) : goldCase,
    ),
  };
}

function caseById(
  report: GoldSetEvaluatorReadinessReport,
  caseId: string,
): GoldSetEvaluatorReadinessCase {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing readiness case ${caseId}`);
  }

  return goldCase;
}

describe("buildGoldSetEvaluatorReadinessReport", () => {
  it("reports the current 52-case gold set as blocked-valid evaluator readiness", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_static_gold_set_evaluator_readiness",
      artifactVersion: "1.0",
      status: "blocked_static_gold_set_evaluator_readiness",
      sourceReports: {
        goldSetStatus: "blocked_draft_gold_set",
        staticCoverageStatus: "blocked_static_gold_set_coverage",
        reviewTriageStatus: "blocked_gold_set_review_triage",
        sourceOfTruthStatus: "blocked_static_fixture_scaffold",
      },
      totals: {
        cases: 52,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
        runtimeMatchReady: 0,
        aliasActivationReady: 0,
        offlineScorerCandidateScoresExecuted: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_static_gold_set_evaluator_readiness",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.cases).toHaveLength(52);
    expect(report.invalidReasons).toEqual([]);
  });

  it("assigns every gold-set case to exactly one evaluator-readiness bucket", () => {
    const report = currentReport();
    const caseIds = report.cases.map((goldCase) => goldCase.caseId);
    const uniqueCaseIds = new Set(caseIds);
    const bucketTotal =
      report.totals.staticEvidenceReviewable +
      report.totals.sourceEvidenceMissing +
      report.totals.barcodeLiveProofBlocked +
      report.totals.negativeSafety +
      report.totals.ambiguousManualReview +
      report.totals.invalidContracts;

    expect(caseIds).toHaveLength(52);
    expect(uniqueCaseIds.size).toBe(52);
    expect(bucketTotal).toBe(report.totals.cases);
    expect([...uniqueCaseIds].sort()).toEqual(
      goldSet.cases.map((goldCase) => goldCase.case_id).sort(),
    );
  });

  it("projects representative cases into the expected fail-closed buckets", () => {
    const report = currentReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      bucket: "static_evidence_reviewable_not_evaluator_ready",
      reviewQueue: "static_evidence_reviewable",
      coverageStatus: "covered_static_positive",
      staticEvidence: {
        staticCanonicalCovered: true,
        staticSourceRowsCovered: 2,
        inactiveBarcodeAliasCovered: false,
        resolvedBarcode: null,
      },
      offlineScorerReadiness: {
        status: "metadata_only_available",
        candidateScoringExecuted: false,
        scoreBand: null,
        strongReviewCandidateAccepted: false,
      },
    });
    expect(caseById(report, "GC-P03")).toMatchObject({
      bucket: "source_evidence_missing",
      reviewQueue: "source_evidence_missing",
      coverageStatus: "blocked_missing_static_canonical",
      offlineScorerReadiness: {
        status: "metadata_only_blocked_missing_static_evidence",
      },
    });
    expect(caseById(report, "GC-B01")).toMatchObject({
      bucket: "barcode_live_proof_blocked",
      reviewQueue: "barcode_live_proof_blocked",
      coverageStatus: "blocked_barcode_not_live_proof_allowed",
      staticEvidence: {
        staticCanonicalCovered: true,
        staticSourceRowsCovered: 2,
        inactiveBarcodeAliasCovered: true,
        resolvedBarcode: "7290004131074",
      },
      offlineScorerReadiness: {
        status: "metadata_only_blocked_barcode_live_proof",
      },
    });
    expect(caseById(report, "GC-N01")).toMatchObject({
      bucket: "negative_safety_not_evaluator_ready",
      reviewQueue: "negative_safety",
      coverageStatus: "safe_unmatched_negative",
      offlineScorerReadiness: {
        status: "metadata_only_not_applicable",
      },
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      bucket: "ambiguous_manual_review_not_evaluator_ready",
      reviewQueue: "ambiguous_manual_review",
      coverageStatus: "safe_review_only_ambiguous",
      offlineScorerReadiness: {
        status: "metadata_only_manual_review_required",
      },
    });
  });

  it("keeps all aggregate, case, and offline scorer capability flags false", () => {
    const report = currentReport();

    expect(report.aggregateReadiness).toEqual({
      mayConnectToDatabase: false,
      maySeedDb: false,
      mayRunImportScript: false,
      mayReadSeedPayload: false,
      mayActivateAliases: false,
      mayMatchRuntime: false,
      mayEvaluateRuntime: false,
      mayAutoAccept: false,
      mayPromoteGoldSet: false,
      mayRunOcr: false,
      mayUseApiOrFrontend: false,
      mayUseRailway: false,
      mayDownloadSources: false,
    });
    expect(report.offlineScorerContract).toMatchObject({
      module: "offline-match-scorer",
      availableForMetadata: true,
      candidateScoringExecuted: false,
      strongReviewCandidateIsAcceptance: false,
      mayAutoAccept: false,
      mayActivateAlias: false,
      mayMatchRuntime: false,
      mayPromoteGoldSet: false,
    });
    expect(report.offlineScorerContract.blockedUntil).toContain(
      "gold_set_human_review_complete",
    );

    for (const goldCase of report.cases) {
      expect(goldCase.readinessFlags).toEqual({
        readyForEvaluator: false,
        readyForLiveProof: false,
        mayEvaluateRuntime: false,
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayAutoAccept: false,
        mayPromoteGoldSet: false,
      });
      expect(goldCase.offlineScorerReadiness).toMatchObject({
        scorerContractAvailable: true,
        candidateScoringExecuted: false,
        scoreBand: null,
        strongReviewCandidateAccepted: false,
      });
    }
  });

  it("fails closed when a gold-set case is semantically promoted", () => {
    const promotedGoldSet = replaceCase(cloneGoldSet(), "GC-P01", (goldCase) => ({
      ...goldCase,
      ready_for_evaluator: true,
    }));
    promotedGoldSet.validation_summary = {
      ...promotedGoldSet.validation_summary,
      ready_for_evaluator_count: 1,
    };
    const report = buildGoldSetEvaluatorReadinessReport(
      promotedGoldSet,
      sourceTruthIndex,
    );

    expect(report.status).toBe("invalid_static_gold_set_evaluator_readiness");
    expect(report.exitPolicy).toMatchObject({
      exitCode: 1,
      failureReasons: expect.arrayContaining([
        "invalid_gold_set_readiness",
        "invalid_static_gold_set_coverage",
        "invalid_gold_set_review_triage",
        "readiness_counts_promoted",
      ]),
    });
    expect(report.totals).toMatchObject({
      evaluatorReady: 0,
      liveProofReady: 0,
      autoAcceptAllowed: 0,
      runtimeMatchReady: 0,
      aliasActivationReady: 0,
    });
  });

  it("fails closed for missing, extra, or summary-drifted gold-set ledgers", () => {
    const missingCaseGoldSet = cloneGoldSet();
    missingCaseGoldSet.cases = missingCaseGoldSet.cases.filter(
      (goldCase) => goldCase.case_id !== "GC-A02",
    );
    missingCaseGoldSet.validation_summary = {
      ...missingCaseGoldSet.validation_summary,
      case_count: 51,
      case_type_counts: {
        ...missingCaseGoldSet.validation_summary.case_type_counts,
        ambiguous_no_auto_match: 1,
      },
    };

    const missingReport = buildGoldSetEvaluatorReadinessReport(
      missingCaseGoldSet,
      sourceTruthIndex,
    );

    expect(missingReport.status).toBe("invalid_static_gold_set_evaluator_readiness");
    expect(missingReport.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "gold_set_case_count_mismatch:expected_52_actual_51",
        "gold_set_summary_expected_case_count_mismatch:expected_52_summary_51",
        "gold_set_case_type_count_mismatch:ambiguous_no_auto_match:expected_2_actual_1",
      ]),
    );

    const extraCaseGoldSet = cloneGoldSet();
    extraCaseGoldSet.cases = [
      ...extraCaseGoldSet.cases,
      {
        ...extraCaseGoldSet.cases[0],
        case_id: "GC-X01",
      },
    ];
    extraCaseGoldSet.validation_summary = {
      ...extraCaseGoldSet.validation_summary,
      case_count: 53,
      case_type_counts: {
        ...extraCaseGoldSet.validation_summary.case_type_counts,
        positive_alias: 31,
      },
    };

    const extraReport = buildGoldSetEvaluatorReadinessReport(
      extraCaseGoldSet,
      sourceTruthIndex,
    );

    expect(extraReport.status).toBe("invalid_static_gold_set_evaluator_readiness");
    expect(extraReport.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "gold_set_case_count_mismatch:expected_52_actual_53",
        "gold_set_summary_expected_case_count_mismatch:expected_52_summary_53",
        "gold_set_case_type_count_mismatch:positive_alias:expected_30_actual_31",
      ]),
    );

    const summaryDriftGoldSet = cloneGoldSet();
    summaryDriftGoldSet.validation_summary = {
      ...summaryDriftGoldSet.validation_summary,
      ready_for_evaluator_count: 1,
    };

    const summaryDriftReport = buildGoldSetEvaluatorReadinessReport(
      summaryDriftGoldSet,
      sourceTruthIndex,
    );

    expect(summaryDriftReport.status).toBe(
      "invalid_static_gold_set_evaluator_readiness",
    );
    expect(summaryDriftReport.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "gold_set_summary_ready_for_evaluator_count_mismatch:summary_1_actual_0",
      ]),
    );
  });

  it("surfaces invalid static source-of-truth artifacts as invalid readiness", () => {
    const invalidSourceTruth = cloneSourceTruthArtifacts();
    invalidSourceTruth.fixture.canonical_products =
      invalidSourceTruth.fixture.canonical_products.map((product) =>
        product.canonical_key === "cp_tnuva_milk_3pct_1l"
          ? {
              ...product,
              source_row_refs: ["missing-source-row-ref"],
            }
          : product,
      );
    const report = buildGoldSetEvaluatorReadinessReport(
      goldSet,
      buildStaticSourceOfTruthIndex(invalidSourceTruth),
    );

    expect(report.status).toBe("invalid_static_gold_set_evaluator_readiness");
    expect(report.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "invalid_static_source_of_truth_readiness",
        "invalid_static_gold_set_coverage",
        "invalid_gold_set_review_triage",
      ]),
    );
  });

  it("is deterministic for identical static inputs", () => {
    const first = currentReport();
    const second = currentReport();

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first).toEqual(second);
  });
});
