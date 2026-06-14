import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildFalsePositiveEvaluatorTargetContract } from "../false-positive-evaluator-target-contract";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import type {
  FalsePositiveEvaluatorTargetContractReport,
  GoldSetEvaluatorReadyGateContractReport,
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
  "web/src/lib/backend-readiness/false-positive-evaluator-target-contract.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts",
);

const goldSet = loadGoldSetArtifact();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(
  loadStaticSourceOfTruthArtifacts(),
);

function currentInput(): {
  evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
  reviewDecisionContract: GoldSetReviewDecisionContractReport;
} {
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

  return { evaluatorReadyGateContract, reviewDecisionContract };
}

function currentReport(): FalsePositiveEvaluatorTargetContractReport {
  return buildFalsePositiveEvaluatorTargetContract(currentInput());
}

function caseById(
  report: FalsePositiveEvaluatorTargetContractReport,
  caseId: string,
) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing false-positive target case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("false-positive evaluator target contract", () => {
  it("defines a blocked-valid zero-false-positive target without readiness promotion", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_false_positive_evaluator_target_contract",
      artifactVersion: "1.0",
      status: "blocked_false_positive_evaluator_target_contract",
      sourceReports: {
        evaluatorReadyGateContractStatus:
          "blocked_gold_set_evaluator_ready_gate_contract",
        reviewDecisionContractStatus: "blocked_gold_set_review_decision_contract",
        falsePositiveGateStatus: "blocked",
        falsePositiveGateCurrentEvidenceCount: 0,
      },
      aggregateReadiness: {
        mayClearEvaluatorGate: false,
        mayRunEvaluator: false,
        mayAcceptAutoMatches: false,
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
      targetPolicy: {
        targetName: "zero_false_positive_mvp_static_contract",
        allowedFalsePositives: 0,
        falsePositiveRateTarget: 0,
        autoAcceptWithoutReviewAllowed: false,
        matchingExecutionAllowed: false,
        evaluatorExecutionRequired: true,
        requiresHumanGoldLabelDecisions: 52,
        requiresSourceReviewDecisions: 52,
        requiresFullGoldSetCases: 52,
        negativeSafetyCasesMustRemainUnmatched: true,
        ambiguousCasesRequireManualReview: true,
      },
      totals: {
        cases: 52,
        positiveAliasCases: 30,
        barcodePositiveCases: 8,
        negativeSafetyCases: 12,
        ambiguousManualReviewCases: 2,
        allowedFalsePositives: 0,
        falsePositiveRateTarget: 0,
        executedEvaluatorRuns: 0,
        acceptedAutoMatches: 0,
        promotionAllowed: 0,
        requiredHumanGoldLabelDecisions: 52,
        recordedHumanGoldLabelDecisions: 0,
        requiredSourceReviewDecisions: 52,
        recordedSourceReviewDecisions: 0,
        falsePositiveGateBlocked: 1,
        falsePositiveGateSatisfied: 0,
      },
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_false_positive_evaluator_target_contract",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
  });

  it("classifies representative cases as future evaluator pressure only", () => {
    const report = currentReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      caseType: "positive_alias",
      safetyBucket: "positive_alias_after_review_required",
      expectedEvaluatorOutcome: "candidate_allowed_after_review_only",
      currentEvaluatorState: "not_run",
      autoMatchAllowed: false,
      falsePositiveAllowed: false,
      readinessFlags: {
        targetDefinedForFutureEvaluator: false,
        mayClearEvaluatorGate: false,
        mayRunEvaluator: false,
      },
    });
    expect(caseById(report, "GC-B01")).toMatchObject({
      caseType: "barcode_positive",
      safetyBucket: "barcode_live_proof_blocked",
      expectedEvaluatorOutcome: "barcode_blocked_until_live_proof_scope",
    });
    expect(caseById(report, "GC-N01")).toMatchObject({
      caseType: "negative_near_miss",
      safetyBucket: "negative_safety_no_match",
      expectedEvaluatorOutcome: "must_remain_unmatched",
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      caseType: "ambiguous_no_auto_match",
      safetyBucket: "ambiguous_manual_review_no_auto_match",
      expectedEvaluatorOutcome: "manual_review_only",
    });

    for (const goldCase of report.cases) {
      expect(goldCase.requiredPreconditions).toEqual(
        expect.arrayContaining([
          "human_gold_label_review_recorded",
          "source_review_decisions_recorded",
          "evaluator_execution_not_run",
          "zero_false_positive_target_reviewed_later",
        ]),
      );
      expect(goldCase.autoMatchAllowed).toBe(false);
      expect(goldCase.falsePositiveAllowed).toBe(false);
    }
  });

  it("fails closed for invalid upstream reports, recorded decisions, and gate satisfaction drift", () => {
    const input = currentInput();
    const evaluatorReadyGateContract = clone(input.evaluatorReadyGateContract);
    const reviewDecisionContract = clone(input.reviewDecisionContract);

    evaluatorReadyGateContract.status =
      "invalid_gold_set_evaluator_ready_gate_contract";
    evaluatorReadyGateContract.exitPolicy.exitCode = 1;
    evaluatorReadyGateContract.invalidReasons = ["gate_drift"];
    evaluatorReadyGateContract.gates.find(
      (gate) => gate.gateId === "false_positive_evaluator_target_defined",
    )?.currentEvidence.push("static target contract exists");
    reviewDecisionContract.status = "invalid_gold_set_review_decision_contract";
    reviewDecisionContract.exitPolicy.exitCode = 1;
    reviewDecisionContract.invalidReasons = ["review_drift"];
    reviewDecisionContract.totals.recordedHumanGoldLabelDecisions = 1;

    const report = buildFalsePositiveEvaluatorTargetContract({
      evaluatorReadyGateContract,
      reviewDecisionContract,
    });

    expect(report.status).toBe(
      "invalid_false_positive_evaluator_target_contract",
    );
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "evaluator_ready_gate_contract_status:invalid_gold_set_evaluator_ready_gate_contract",
        "evaluator_ready_gate_contract_exit_code:1",
        "evaluator_ready_gate_contract_invalid:gate_drift",
        "review_decision_contract_status:invalid_gold_set_review_decision_contract",
        "review_decision_contract_exit_code:1",
        "review_decision_contract_invalid:review_drift",
        "false_positive_evaluator_gate_evidence_present:1",
        "false_positive_target_review_or_promotion_counts_present",
      ]),
    );
  });

  it("fails closed for policy, case-count, and promotion drift", () => {
    const input = currentInput();
    const evaluatorReadyGateContract = clone(input.evaluatorReadyGateContract);
    const reviewDecisionContract = clone(input.reviewDecisionContract);

    evaluatorReadyGateContract.gates.find(
      (gate) => gate.gateId === "false_positive_evaluator_target_defined",
    )!.status = "invalid";
    evaluatorReadyGateContract.aggregateReadiness.mayPromoteEvaluatorReady =
      true as false;
    evaluatorReadyGateContract.cases[0].caseId = "GC-P01_RENAMED";
    reviewDecisionContract.cases[0].promotionAllowed = true as false;
    reviewDecisionContract.cases[1].currentDecisionState =
      "accepted" as "missing";

    const report = buildFalsePositiveEvaluatorTargetContract({
      evaluatorReadyGateContract,
      reviewDecisionContract,
      targetPolicyOverride: {
        allowedFalsePositives: 1,
        falsePositiveRateTarget: 0.01,
        autoAcceptWithoutReviewAllowed: true,
        matchingExecutionAllowed: true,
        evaluatorExecutionRequired: false,
        negativeSafetyCasesMustRemainUnmatched: false,
        ambiguousCasesRequireManualReview: false,
      },
    });

    expect(report.status).toBe(
      "invalid_false_positive_evaluator_target_contract",
    );
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "false_positive_evaluator_gate_not_blocked:invalid",
        "false_positive_target_case_ids_missing_in_review_decision:GC-P01_RENAMED",
        "false_positive_target_case_ids_missing_in_evaluator_gate:GC-P01",
        "false_positive_target_policy_allows_false_positives:1",
        "false_positive_target_policy_rate:0.01",
        "false_positive_target_policy_allows_auto_accept_without_review",
        "false_positive_target_policy_allows_matching_execution",
        "false_positive_target_policy_missing_evaluator_execution_gate",
        "false_positive_target_policy_negative_safety_can_match",
        "false_positive_target_policy_ambiguous_can_auto_match",
        "false_positive_target_counts_promoted",
        "promoted_flag:evaluatorReadyGateContract.aggregateReadiness.mayPromoteEvaluatorReady",
        "false_positive_target_review_case_promoted:GC-P01",
        "false_positive_target_review_case_promoted:GC-P02",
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
      "DATABASE_URL",
      "TEST_DATABASE_URL",
      "next/server",
      "fetch(",
      "axios",
      "tesseract",
      "google-vision",
      "azure",
      "hungarian",
      "munkres",
      "prisma",
      "drizzle",
      "knex",
      "railway.toml",
      "railway up",
      "use-railway",
      "scripts/db",
      "source download",
      "scraper",
    ]) {
      expect(sourceText.toLowerCase()).not.toContain(
        forbiddenFragment.toLowerCase(),
      );
    }
  });
});
