import { describe, expect, it } from "vitest";

import { buildSourceReviewDecisionInputPrepReport } from "../source-review-decision-input-prep";
import {
  buildSourceReviewDecisionRecordingReport,
  buildSourceReviewDecisionRecordingReportFromPrep,
} from "../source-review-decision-recording";
import type { SourceReviewDecisionRecordingReport } from "../types";

function caseById(
  report: SourceReviewDecisionRecordingReport,
  caseId: string,
) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing source-review decision case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("source-review decision recording", () => {
  it("records conservative source-review decisions for all 52 cases without promotion", () => {
    const report = buildSourceReviewDecisionRecordingReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_source_review_decision_recording",
      artifactVersion: "1.0",
      status: "blocked_source_review_decisions_recorded",
      sourceReports: {
        sourceReviewDecisionInputPrepStatus:
          "blocked_source_review_decision_input_prep",
        sourceReviewDecisionInputPrepExpectedState:
          "blocked_valid_source_review_decision_input_prep",
        sourceReviewDecisionInputPrepExitCode: 0,
        humanGoldLabelContextRows: 52,
      },
      aggregateReadiness: {
        sourceReviewDecisionsRecorded: true,
        mayAcceptSourceReviewForPromotion: false,
        mayTreatAsCompleteSourceEvidence: false,
        mayApproveGoldLabels: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        cases: 52,
        recordedSourceReviewDecisions: 52,
        missingSourceReviewDecisions: 0,
        linkedHumanGoldLabelDecisions: 52,
        confirmedStaticSourceEvidenceOnly: 13,
        keptMissingSourceBlocker: 22,
        keptBarcodeLiveProofBlocked: 3,
        confirmedNegativeNoAutoMatch: 12,
        keptAmbiguousManualReview: 2,
        acceptedSourceReviewForPromotion: 0,
        promotionAllowed: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_source_review_decisions_recorded",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.queues.map((queue) => queue.recordedSourceReviewDecisions)).toEqual([
      13, 22, 3, 12, 2, 0,
    ]);
    expect(report.invalidReasons).toEqual([]);
  });

  it("uses only conservative allowed source-review outcomes for representative cases", () => {
    const report = buildSourceReviewDecisionRecordingReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      reviewQueue: "static_evidence_reviewable",
      humanGoldLabelDecision: "approve_gold_label_after_review",
      sourceReviewDecision: {
        state: "recorded_conservative",
        outcome: "confirm_static_source_evidence_only",
        reviewerId: "system_conservative_source_review",
        reviewedAt: "2026-06-15",
      },
      approvalFlags: {
        sourceReviewAcceptedForPromotion: false,
        evaluatorReady: false,
        aliasActivationAllowed: false,
        autoAcceptAllowed: false,
        runtimeMatchAllowed: false,
        databaseImportAllowed: false,
        liveProofAllowed: false,
      },
      promotionAllowed: false,
    });
    expect(caseById(report, "GC-B01").sourceReviewDecision.outcome).toBe(
      "keep_barcode_live_proof_blocked",
    );
    expect(caseById(report, "GC-N01").sourceReviewDecision.outcome).toBe(
      "confirm_negative_must_remain_unmatched",
    );
    expect(caseById(report, "GC-A01").sourceReviewDecision.outcome).toBe(
      "keep_ambiguous_manual_review",
    );
  });

  it("fails closed if the prep report is invalid or human context is missing", () => {
    const prep = clone(buildSourceReviewDecisionInputPrepReport());

    prep.status = "invalid_source_review_decision_input_prep";
    prep.exitPolicy.exitCode = 1;
    prep.cases[0].humanGoldLabelDecision = null;

    const report = buildSourceReviewDecisionRecordingReportFromPrep(prep);

    expect(report.status).toBe("invalid_source_review_decisions_recorded");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.aggregateReadiness.sourceReviewDecisionsRecorded).toBe(false);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "source_review_prep_status:invalid_source_review_decision_input_prep",
        "source_review_prep_exit_code:1",
        "source_review_recording_human_context:51",
        "source_review_recording_missing_human_context:GC-P01",
      ]),
    );
  });
});
