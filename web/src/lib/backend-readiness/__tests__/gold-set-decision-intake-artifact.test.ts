import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetDecisionIntakeArtifact } from "../gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import type {
  GoldSetDecisionIntakeArtifactReport,
  GoldSetReviewDecisionContractReport,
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
  "web/src/lib/backend-readiness/gold-set-decision-intake-artifact.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts",
);

const goldSet = loadGoldSetArtifact();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(
  loadStaticSourceOfTruthArtifacts(),
);

function currentReviewDecisionContract(): GoldSetReviewDecisionContractReport {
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

  return buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
}

function currentReport(): GoldSetDecisionIntakeArtifactReport {
  return buildGoldSetDecisionIntakeArtifact({
    reviewDecisionContract: currentReviewDecisionContract(),
  });
}

function caseById(report: GoldSetDecisionIntakeArtifactReport, caseId: string) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing decision-intake case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("gold-set decision intake artifact", () => {
  it("emits the current 52-case decision intake as missing and blocked-valid", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_gold_set_decision_intake_artifact",
      artifactVersion: "1.0",
      status: "blocked_gold_set_decision_intake_artifact",
      sourceReports: {
        reviewDecisionContractStatus: "blocked_gold_set_review_decision_contract",
        reviewDecisionContractExpectedState:
          "blocked_valid_gold_set_review_decision_contract",
        reviewDecisionContractExitCode: 0,
        reviewDecisionContractInvalidReasonCount: 0,
      },
      aggregateReadiness: {
        mayRecordHumanDecisions: false,
        mayApproveGoldLabels: false,
        mayAcceptSourceReviewDecisions: false,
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
        requiredHumanGoldLabelDecisions: 52,
        missingHumanGoldLabelDecisions: 52,
        recordedHumanGoldLabelDecisions: 0,
        requiredSourceReviewDecisions: 52,
        missingSourceReviewDecisions: 52,
        recordedSourceReviewDecisions: 0,
        acceptedHumanGoldLabelDecisions: 0,
        rejectedHumanGoldLabelDecisions: 0,
        acceptedSourceReviewDecisions: 0,
        rejectedSourceReviewDecisions: 0,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        promotionAllowed: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_gold_set_decision_intake_artifact",
        exitCode: 0,
        failureReasons: [],
      },
    });

    expect(report.decisionQueues.map((queue) => queue.queueId)).toEqual([
      "static_evidence_reviewable",
      "source_evidence_missing",
      "barcode_live_proof_blocked",
      "negative_safety",
      "ambiguous_manual_review",
      "invalid_contracts",
    ]);
    expect(report.decisionQueues.map((queue) => queue.itemCount)).toEqual([
      13, 22, 3, 12, 2, 0,
    ]);
    expect(report.cases).toHaveLength(52);
    expect(
      report.cases.every(
        (goldCase) =>
          goldCase.humanGoldLabelDecision.state === "missing" &&
          goldCase.sourceReviewDecision.state === "missing",
      ),
    ).toBe(true);
    expect(report.cases.every((goldCase) => !goldCase.promotionAllowed)).toBe(
      true,
    );
    expect(report.invalidReasons).toEqual([]);
  });

  it("copies queue outcomes and preserves representative case blockers without approvals", () => {
    const report = currentReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      reviewQueue: "static_evidence_reviewable",
      evaluatorBucket: "static_evidence_reviewable_not_evaluator_ready",
      sourceEvidenceStatus: "static_source_evidence_present",
      humanGoldLabelDecision: {
        state: "missing",
        currentOutcome: null,
        allowedFutureOutcomes: [
          "approve_gold_label_after_review",
          "reject_gold_label",
          "keep_review_required",
        ],
      },
      sourceReviewDecision: {
        state: "missing",
        currentOutcome: null,
        allowedFutureOutcomes: [
          "confirm_static_source_evidence_only",
          "request_more_source_evidence",
        ],
      },
      approvalFlags: {
        goldLabelApproved: false,
        sourceReviewAccepted: false,
        evaluatorReady: false,
        aliasActivationAllowed: false,
        autoAcceptAllowed: false,
        runtimeMatchAllowed: false,
        liveProofAllowed: false,
      },
    });
    expect(caseById(report, "GC-P03")).toMatchObject({
      reviewQueue: "source_evidence_missing",
      sourceReviewDecision: {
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
      sourceReviewDecision: {
        allowedFutureOutcomes: ["confirm_negative_must_remain_unmatched"],
      },
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      reviewQueue: "ambiguous_manual_review",
      sourceReviewDecision: {
        allowedFutureOutcomes: ["keep_ambiguous_manual_review"],
      },
    });

    for (const queue of report.decisionQueues) {
      expect(queue.recordedHumanGoldLabelDecisions).toBe(0);
      expect(queue.recordedSourceReviewDecisions).toBe(0);
      expect(queue.missingHumanGoldLabelDecisions).toBe(queue.itemCount);
      expect(queue.missingSourceReviewDecisions).toBe(queue.itemCount);
    }
  });

  it("fails closed for upstream invalid state and current decision records", () => {
    const reviewDecisionContract = clone(currentReviewDecisionContract());

    reviewDecisionContract.status = "invalid_gold_set_review_decision_contract";
    reviewDecisionContract.exitPolicy.exitCode = 1;
    reviewDecisionContract.invalidReasons = ["review_contract_drift"];

    const report = buildGoldSetDecisionIntakeArtifact({
      reviewDecisionContract,
      currentDecisions: [{ caseId: "GC-P01", outcome: "approve_gold_label" }],
    });

    expect(report.status).toBe("invalid_gold_set_decision_intake_artifact");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "review_decision_contract_status:invalid_gold_set_review_decision_contract",
        "review_decision_contract_exit_code:1",
        "review_decision_contract_invalid:review_contract_drift",
        "decision_intake_records_present:1",
      ]),
    );
  });

  it("fails closed for totals, outcome metadata, recorded-decision, and promotion drift", () => {
    const reviewDecisionContract = clone(currentReviewDecisionContract());

    reviewDecisionContract.totals.staticEvidenceReviewable = 12;
    reviewDecisionContract.totals.recordedHumanGoldLabelDecisions = 1;
    reviewDecisionContract.totals.recordedSourceReviewDecisions = 1;
    reviewDecisionContract.decisionQueues[0].disallowedOutcomes = [];
    reviewDecisionContract.cases[1].disallowedOutcomes = [];
    reviewDecisionContract.cases[0].currentDecisionState = "recorded" as never;
    reviewDecisionContract.cases[0].promotionAllowed = true as false;
    reviewDecisionContract.aggregateReadiness.mayApproveGoldLabels = true as false;
    reviewDecisionContract.cases[0].readinessFlags.mayAutoAccept = true as false;
    reviewDecisionContract.cases[0].allowedOutcomes.push("approve_gold_label" as never);

    const report = buildGoldSetDecisionIntakeArtifact({
      reviewDecisionContract,
    });

    expect(report.status).toBe("invalid_gold_set_decision_intake_artifact");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "decision_intake_total_drift:staticEvidenceReviewable",
        "decision_intake_missing_decision_count_mismatch",
        "decision_intake_counts_promoted",
        "decision_intake_queue_disallowed_outcomes_missing:static_evidence_reviewable",
        "decision_intake_case_disallowed_outcomes_missing:GC-P02",
        "decision_intake_outcome_contradiction:GC-P01:approve_gold_label",
        "promoted_flag:reviewDecisionContract.aggregateReadiness.mayApproveGoldLabels",
        "decision_intake_upstream_case_promoted:GC-P01",
        "promoted_flag:reviewDecisionContract.cases.GC-P01.readinessFlags.mayAutoAccept",
        "promoted_flag:decisionIntake.cases.GC-P01.readinessFlags.mayAutoAccept",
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
