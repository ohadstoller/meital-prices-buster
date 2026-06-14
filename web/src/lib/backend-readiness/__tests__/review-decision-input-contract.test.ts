import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetDecisionIntakeArtifact } from "../gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import { buildReviewDecisionInputContract } from "../review-decision-input-contract";
import type {
  GoldSetDecisionIntakeArtifactReport,
  ReviewDecisionInputContractReport,
} from "../types";
import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const modulePath = path.join(
  repoRoot,
  "web/src/lib/backend-readiness/review-decision-input-contract.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/review-decision-input-contract-report.ts",
);

function currentDecisionIntake(): GoldSetDecisionIntakeArtifactReport {
  const goldSet = loadGoldSetArtifact();
  const sourceTruthIndex = buildStaticSourceOfTruthIndex(
    loadStaticSourceOfTruthArtifacts(),
  );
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

  return buildGoldSetDecisionIntakeArtifact({ reviewDecisionContract });
}

function currentReport(): ReviewDecisionInputContractReport {
  return buildReviewDecisionInputContract({
    decisionIntake: currentDecisionIntake(),
  });
}

function caseById(report: ReviewDecisionInputContractReport, caseId: string) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing review-decision input case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("review decision input contract", () => {
  it("emits the current 52-case input contract as pending and blocked-valid", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_review_decision_input_contract",
      artifactVersion: "1.0",
      status: "blocked_review_decision_input_contract",
      sourceReports: {
        decisionIntakeStatus: "blocked_gold_set_decision_intake_artifact",
        decisionIntakeExpectedState:
          "blocked_valid_gold_set_decision_intake_artifact",
        decisionIntakeExitCode: 0,
        decisionIntakeInvalidReasonCount: 0,
      },
      inputContract: {
        inputMode: "future_human_supplied_only",
        currentState: "all_rows_pending_empty",
        humanGoldLabelState: "pending",
        sourceReviewState: "pending",
      },
      aggregateReadiness: {
        mayRecordHumanInputs: false,
        mayApproveGoldLabels: false,
        mayAcceptSourceReviewInputs: false,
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
        pendingHumanGoldLabelInputs: 52,
        recordedHumanGoldLabelInputs: 0,
        acceptedHumanGoldLabelInputs: 0,
        rejectedHumanGoldLabelInputs: 0,
        pendingSourceReviewInputs: 52,
        recordedSourceReviewInputs: 0,
        acceptedSourceReviewInputs: 0,
        rejectedSourceReviewInputs: 0,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        promotionAllowed: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_review_decision_input_contract",
        exitCode: 0,
        failureReasons: [],
      },
    });

    expect(report.inputQueues.map((queue) => queue.queueId)).toEqual([
      "static_evidence_reviewable",
      "source_evidence_missing",
      "barcode_live_proof_blocked",
      "negative_safety",
      "ambiguous_manual_review",
      "invalid_contracts",
    ]);
    expect(report.inputQueues.map((queue) => queue.itemCount)).toEqual([
      13, 22, 3, 12, 2, 0,
    ]);
    expect(report.cases).toHaveLength(52);
    expect(
      report.cases.every(
        (goldCase) =>
          goldCase.humanGoldLabelInput.state === "pending" &&
          goldCase.sourceReviewInput.state === "pending",
      ),
    ).toBe(true);
    expect(
      report.cases.every(
        (goldCase) =>
          goldCase.humanGoldLabelInput.currentOutcome === null &&
          goldCase.humanGoldLabelInput.reviewerId === null &&
          goldCase.humanGoldLabelInput.evidenceRefs.length === 0 &&
          goldCase.sourceReviewInput.currentOutcome === null &&
          goldCase.sourceReviewInput.reviewerId === null &&
          goldCase.sourceReviewInput.evidenceRefs.length === 0,
      ),
    ).toBe(true);
    expect(report.cases.every((goldCase) => !goldCase.promotionAllowed)).toBe(
      true,
    );
    expect(report.invalidReasons).toEqual([]);
  });

  it("preserves representative queue outcomes without recording decisions", () => {
    const report = currentReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      reviewQueue: "static_evidence_reviewable",
      humanGoldLabelInput: {
        state: "pending",
        currentOutcome: null,
        allowedFutureOutcomes: [
          "approve_gold_label_after_review",
          "reject_gold_label",
          "keep_review_required",
        ],
      },
      sourceReviewInput: {
        state: "pending",
        currentOutcome: null,
        allowedFutureOutcomes: [
          "confirm_static_source_evidence_only",
          "request_more_source_evidence",
        ],
      },
    });
    expect(caseById(report, "GC-P03")).toMatchObject({
      reviewQueue: "source_evidence_missing",
      sourceReviewInput: {
        allowedFutureOutcomes: [
          "request_more_source_evidence",
          "keep_missing_source_blocker",
        ],
      },
      blockers: expect.arrayContaining([
        "static_source_evidence_complete_or_scoped",
      ]),
    });
    expect(caseById(report, "GC-B01")).toMatchObject({
      reviewQueue: "barcode_live_proof_blocked",
      blockers: expect.arrayContaining([
        "barcode_placeholders_resolved_or_scoped",
      ]),
    });
    expect(caseById(report, "GC-N01")).toMatchObject({
      reviewQueue: "negative_safety",
      sourceReviewInput: {
        allowedFutureOutcomes: ["confirm_negative_must_remain_unmatched"],
      },
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      reviewQueue: "ambiguous_manual_review",
      sourceReviewInput: {
        allowedFutureOutcomes: ["keep_ambiguous_manual_review"],
      },
    });

    for (const queue of report.inputQueues) {
      expect(queue.recordedHumanGoldLabelInputs).toBe(0);
      expect(queue.recordedSourceReviewInputs).toBe(0);
      expect(queue.pendingHumanGoldLabelInputs).toBe(queue.itemCount);
      expect(queue.pendingSourceReviewInputs).toBe(queue.itemCount);
    }
  });

  it("fails closed for upstream invalid state and current input records", () => {
    const decisionIntake = clone(currentDecisionIntake());

    decisionIntake.status = "invalid_gold_set_decision_intake_artifact";
    decisionIntake.exitPolicy.exitCode = 1;
    decisionIntake.invalidReasons = ["decision_intake_drift"];

    const report = buildReviewDecisionInputContract({
      decisionIntake,
      currentInputs: [{ caseId: "GC-P01", outcome: "approve_gold_label" }],
    });

    expect(report.status).toBe("invalid_review_decision_input_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "decision_intake_status:invalid_gold_set_decision_intake_artifact",
        "decision_intake_exit_code:1",
        "decision_intake_invalid:decision_intake_drift",
        "review_decision_inputs_present:1",
      ]),
    );
  });

  it("fails closed for upstream decision, count, outcome, and promotion drift", () => {
    const decisionIntake = clone(currentDecisionIntake());

    decisionIntake.totals.staticEvidenceReviewable = 12;
    decisionIntake.totals.missingHumanGoldLabelDecisions = 51;
    decisionIntake.totals.recordedHumanGoldLabelDecisions = 1;
    decisionIntake.decisionQueues[0].missingSourceReviewDecisions = 12;
    (
      decisionIntake.decisionQueues[0] as unknown as Record<string, unknown>
    ).recordedHumanGoldLabelDecisions = 1;
    decisionIntake.decisionQueues[0].disallowedSourceReviewOutcomes = [];
    decisionIntake.cases[0].sourceReviewDecision.disallowedOutcomes = [];
    const humanDecision = decisionIntake.cases[0]
      .humanGoldLabelDecision as unknown as Record<string, unknown>;

    humanDecision.state = "recorded";
    humanDecision.currentOutcome =
      "approve_gold_label_after_review";
    humanDecision.recordedBy = "reviewer";
    decisionIntake.cases[0].approvalFlags.goldLabelApproved = true as false;
    decisionIntake.cases[0].readinessFlags.mayAutoAccept = true as false;
    decisionIntake.cases[0].promotionAllowed = true as false;

    const report = buildReviewDecisionInputContract({ decisionIntake });

    expect(report.status).toBe("invalid_review_decision_input_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "decision_intake_contains_current_decisions",
        "review_decision_input_upstream_missing_count_mismatch",
        "review_decision_input_upstream_queue_missing_count_mismatch:static_evidence_reviewable",
        "decision_intake_queue_recorded:static_evidence_reviewable",
        "review_decision_input_upstream_human_decision_present:GC-P01",
        "review_decision_input_total_drift:staticEvidenceReviewable",
        "review_decision_input_queue_disallowed_outcomes_missing:static_evidence_reviewable",
        "review_decision_input_case_disallowed_outcomes_missing:GC-P01",
        "review_decision_input_upstream_case_promoted:GC-P01",
        "promoted_flag:decisionIntake.cases.GC-P01.approvalFlags.goldLabelApproved",
        "promoted_flag:decisionIntake.cases.GC-P01.readinessFlags.mayAutoAccept",
        "promoted_flag:reviewDecisionInput.cases.GC-P01.approvalFlags.goldLabelApproved",
        "promoted_flag:reviewDecisionInput.cases.GC-P01.readinessFlags.mayAutoAccept",
      ]),
    );
  });

  it("stays within the static backend-readiness boundary", () => {
    const sourceText = [
      readFileSync(modulePath, "utf8"),
      readFileSync(scriptPath, "utf8"),
    ].join("\n");

    for (const forbiddenFragment of [
      'from "pg"',
      "from 'pg'",
      "database_url",
      "test_database_url",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
      "mockserviceworker",
      "msw",
      "fetch(",
      "axios",
      "tesseract",
      "google-vision",
      "azure",
      "textract",
      "hungarian",
      "munkres",
      "linear-sum-assignment",
      "prisma",
      "drizzle",
      "knex",
      "railway.toml",
      "railway up",
      "source download",
      "scraper",
    ]) {
      expect(sourceText.toLowerCase()).not.toContain(
        forbiddenFragment.toLowerCase(),
      );
    }
  });
});
