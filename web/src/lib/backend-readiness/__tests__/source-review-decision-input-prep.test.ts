import { describe, expect, it } from "vitest";

import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildHumanGoldSetReviewIntakeReport } from "../human-gold-set-review-intake";
import {
  buildSourceReviewDecisionInputPrepReport,
  buildSourceReviewDecisionInputPrepReportFromReports,
} from "../source-review-decision-input-prep";
import type {
  HumanGoldSetReviewIntakeReport,
  SourceReviewDecisionInputPrepReport,
} from "../types";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const goldSet = loadGoldSetArtifact();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(
  loadStaticSourceOfTruthArtifacts(),
);

function currentInput() {
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceTruthIndex,
  );
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(staticCoverageReport),
    sourceTruthIndex,
  );
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract: buildReceiptInputContractReadinessReport(),
  });
  const reviewDecisionContract = buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
  const humanGoldSetReviewIntake = buildHumanGoldSetReviewIntakeReport();

  return {
    sourceReviewPacket,
    reviewDecisionContract,
    humanGoldSetReviewIntake,
  };
}

function caseById(
  report: SourceReviewDecisionInputPrepReport,
  caseId: string,
) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing source-review prep case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("source-review decision input prep", () => {
  it("prepares all source-review inputs as pending context without promotion", () => {
    const report = buildSourceReviewDecisionInputPrepReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_source_review_decision_input_prep",
      artifactVersion: "1.0",
      status: "blocked_source_review_decision_input_prep",
      sourceReports: {
        sourceReviewPacketStatus: "blocked_gold_set_source_review_packet",
        reviewDecisionContractStatus: "blocked_gold_set_review_decision_contract",
        humanGoldSetReviewIntakeStatus: "blocked_human_gold_set_review_intake",
        humanGoldSetReviewRecordedLabels: 52,
        humanGoldSetReviewRecordedSourceReviews: 0,
      },
      aggregateReadiness: {
        mayRecordSourceReviewDecisions: false,
        mayAcceptSourceReviewDecisions: false,
        mayTreatAsSourceEvidence: false,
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
        preparedSourceReviewInputs: 52,
        pendingSourceReviewDecisions: 52,
        recordedSourceReviewDecisions: 0,
        linkedHumanGoldLabelDecisions: 52,
        missingHumanGoldLabelContext: 0,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        promotionAllowed: 0,
      },
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_source_review_decision_input_prep",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.queues.map((queue) => queue.queueId)).toEqual([
      "static_evidence_reviewable",
      "source_evidence_missing",
      "barcode_live_proof_blocked",
      "negative_safety",
      "ambiguous_manual_review",
      "invalid_contracts",
    ]);
    expect(report.queues.map((queue) => queue.itemCount)).toEqual([
      13, 22, 3, 12, 2, 0,
    ]);
    expect(
      report.cases.every(
        (goldCase) =>
          goldCase.sourceReviewInput.state === "pending" &&
          goldCase.sourceReviewInput.currentOutcome === null &&
          !goldCase.promotionAllowed,
      ),
    ).toBe(true);
    expect(report.invalidReasons).toEqual([]);
  });

  it("preserves representative source-review prompts and human label context only", () => {
    const report = buildSourceReviewDecisionInputPrepReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      reviewQueue: "static_evidence_reviewable",
      sourceEvidenceStatus: "static_source_evidence_present",
      humanGoldLabelDecision: "approve_gold_label_after_review",
      humanGoldLabelRecorded: true,
      sourceReviewInput: {
        state: "pending",
        currentOutcome: null,
        allowedOutcomes: [
          "confirm_static_source_evidence_only",
          "request_more_source_evidence",
        ],
      },
      sourceEvidenceSnapshot: {
        sourceRowCount: expect.any(Number),
        barcodeAliasEvidenceStatus: "inactive_barcode_alias_not_required",
      },
      approvalFlags: {
        sourceReviewAccepted: false,
        evaluatorReady: false,
        aliasActivationAllowed: false,
        autoAcceptAllowed: false,
        runtimeMatchAllowed: false,
        liveProofAllowed: false,
      },
      promotionAllowed: false,
    });
    expect(caseById(report, "GC-P01").sourceEvidenceSnapshot.sourceRowCount).toBeGreaterThan(0);
    expect(caseById(report, "GC-B01")).toMatchObject({
      reviewQueue: "barcode_live_proof_blocked",
      barcodeAliasStatus: "inactive_barcode_alias_present",
      humanGoldLabelDecision: "approve_label_keep_barcode_blocked",
      sourceReviewInput: {
        allowedOutcomes: expect.arrayContaining([
          "keep_barcode_live_proof_blocked",
          "request_more_source_evidence",
        ]),
      },
      sourceEvidenceSnapshot: {
        resolvedBarcode: "7290004131074",
        barcodeAliasEvidenceStatus: "inactive_barcode_alias_present",
      },
      promotionAllowed: false,
    });
    expect(caseById(report, "GC-N01")).toMatchObject({
      reviewQueue: "negative_safety",
      humanGoldLabelDecision: "confirm_no_auto_match",
      sourceReviewInput: {
        allowedOutcomes: ["confirm_negative_must_remain_unmatched"],
      },
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      reviewQueue: "ambiguous_manual_review",
      humanGoldLabelDecision: "keep_review_required",
      sourceReviewInput: {
        allowedOutcomes: ["keep_ambiguous_manual_review"],
      },
    });
  });

  it("fails closed if any source-review decisions are already recorded", () => {
    const report = buildSourceReviewDecisionInputPrepReportFromReports({
      ...currentInput(),
      currentSourceReviewDecisions: [
        { caseId: "GC-P01", outcome: "confirm_static_source_evidence_only" },
      ],
    });

    expect(report.status).toBe("invalid_source_review_decision_input_prep");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining(["source_review_decision_records_present:1"]),
    );
  });

  it("fails closed if human label context is missing or unrecorded", () => {
    const input = currentInput();
    const humanGoldSetReviewIntake = clone(input.humanGoldSetReviewIntake);

    humanGoldSetReviewIntake.cases = humanGoldSetReviewIntake.cases.filter(
      (goldCase) => goldCase.caseId !== "GC-P01",
    );
    humanGoldSetReviewIntake.totals.recordedHumanGoldLabelDecisions = 51;

    const report = buildSourceReviewDecisionInputPrepReportFromReports({
      ...input,
      humanGoldSetReviewIntake:
        humanGoldSetReviewIntake as HumanGoldSetReviewIntakeReport,
    });

    expect(report.status).toBe("invalid_source_review_decision_input_prep");
    expect(report.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "human_gold_set_review_recorded_labels:51",
        "source_review_prep_linked_human_labels:51",
        "source_review_prep_missing_human_context:1",
        "source_review_prep_human_label_missing:GC-P01",
      ]),
    );
    expect(caseById(report, "GC-P01").humanGoldLabelDecision).toBeNull();
  });
});
