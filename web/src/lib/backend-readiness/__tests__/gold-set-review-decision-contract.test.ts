import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import type { GoldSetReviewDecisionContractReport } from "../types";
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
  "web/src/lib/backend-readiness/gold-set-review-decision-contract.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/gold-set-review-decision-contract-report.ts",
);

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

  return { sourceReviewPacket, evaluatorReadyGateContract };
}

function currentReport(): GoldSetReviewDecisionContractReport {
  return buildGoldSetReviewDecisionContract(currentInput());
}

function caseById(report: GoldSetReviewDecisionContractReport, caseId: string) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing review-decision case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("gold-set review-decision contract", () => {
  it("reports the current gold-set review decisions as missing and blocked-valid", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_gold_set_review_decision_contract",
      artifactVersion: "1.0",
      status: "blocked_gold_set_review_decision_contract",
      sourceReports: {
        sourceReviewPacketStatus: "blocked_gold_set_source_review_packet",
        evaluatorReadyGateContractStatus:
          "blocked_gold_set_evaluator_ready_gate_contract",
        evaluatorGateBlockedCount: 7,
        evaluatorGateInvalidCount: 0,
      },
      aggregateReadiness: {
        mayRecordHumanDecisions: false,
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
        requiredHumanGoldLabelDecisions: 52,
        recordedHumanGoldLabelDecisions: 0,
        requiredSourceReviewDecisions: 52,
        recordedSourceReviewDecisions: 0,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        promotionAllowed: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_gold_set_review_decision_contract",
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
    expect(report.cases.every((goldCase) => goldCase.currentDecisionState === "missing")).toBe(true);
    expect(report.cases.every((goldCase) => !goldCase.promotionAllowed)).toBe(true);
    expect(report.invalidReasons).toEqual([]);
  });

  it("copies allowed and disallowed outcomes from the source-review packet", () => {
    const report = currentReport();

    const staticQueue = report.decisionQueues.find(
      (queue) => queue.queueId === "static_evidence_reviewable",
    );
    const missingQueue = report.decisionQueues.find(
      (queue) => queue.queueId === "source_evidence_missing",
    );
    const negativeQueue = report.decisionQueues.find(
      (queue) => queue.queueId === "negative_safety",
    );

    expect(staticQueue).toMatchObject({
      allowedOutcomes: [
        "confirm_static_source_evidence_only",
        "request_more_source_evidence",
      ],
      disallowedOutcomes: [
        "approve_gold_label",
        "auto_accept_match",
        "activate_alias",
        "run_runtime_match",
        "seed_database",
        "promote_live_proof",
      ],
    });
    expect(missingQueue?.allowedOutcomes).toEqual([
      "request_more_source_evidence",
      "keep_missing_source_blocker",
    ]);
    expect(negativeQueue?.allowedOutcomes).toEqual([
      "confirm_negative_must_remain_unmatched",
    ]);

    for (const goldCase of report.cases) {
      expect(goldCase.disallowedOutcomes).toEqual(
        expect.arrayContaining([
          "approve_gold_label",
          "auto_accept_match",
          "activate_alias",
          "run_runtime_match",
          "seed_database",
          "promote_live_proof",
        ]),
      );
    }
  });

  it("preserves representative per-case review blockers without promotion", () => {
    const report = currentReport();

    expect(caseById(report, "GC-P01")).toMatchObject({
      reviewQueue: "static_evidence_reviewable",
      evaluatorBucket: "static_evidence_reviewable_not_evaluator_ready",
      sourceEvidenceStatus: "static_source_evidence_present",
      currentDecisionState: "missing",
      allowedOutcomes: [
        "confirm_static_source_evidence_only",
        "request_more_source_evidence",
      ],
      requiredGates: expect.arrayContaining([
        "human_gold_label_review_recorded",
        "source_review_decisions_recorded",
      ]),
      promotionAllowed: false,
    });
    expect(caseById(report, "GC-P03")).toMatchObject({
      reviewQueue: "source_evidence_missing",
      sourceEvidenceStatus: "static_source_evidence_missing",
      currentDecisionState: "missing",
      blockers: expect.arrayContaining([
        "static_source_evidence_complete_or_scoped",
      ]),
    });
    expect(caseById(report, "GC-B01")).toMatchObject({
      reviewQueue: "barcode_live_proof_blocked",
      barcodeAliasStatus: "inactive_barcode_alias_present",
      currentDecisionState: "missing",
      blockers: expect.arrayContaining([
        "barcode_placeholders_resolved_or_scoped",
      ]),
    });
    expect(caseById(report, "GC-N01")).toMatchObject({
      reviewQueue: "negative_safety",
      allowedOutcomes: ["confirm_negative_must_remain_unmatched"],
      currentDecisionState: "missing",
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      reviewQueue: "ambiguous_manual_review",
      allowedOutcomes: ["keep_ambiguous_manual_review"],
      currentDecisionState: "missing",
    });
  });

  it("fails closed for invalid upstream reports and current decision records", () => {
    const input = currentInput();
    const sourceReviewPacket = clone(input.sourceReviewPacket);
    const evaluatorReadyGateContract = clone(input.evaluatorReadyGateContract);

    sourceReviewPacket.status = "invalid_gold_set_source_review_packet";
    sourceReviewPacket.exitPolicy.exitCode = 1;
    sourceReviewPacket.exitPolicy.failureReasons = ["source_review_drift"];
    evaluatorReadyGateContract.status =
      "invalid_gold_set_evaluator_ready_gate_contract";
    evaluatorReadyGateContract.exitPolicy.exitCode = 1;
    evaluatorReadyGateContract.invalidReasons = ["gate_contract_drift"];

    const report = buildGoldSetReviewDecisionContract({
      sourceReviewPacket,
      evaluatorReadyGateContract,
      currentDecisions: [{ caseId: "GC-P01", outcome: "approve_gold_label" }],
    });

    expect(report.status).toBe("invalid_gold_set_review_decision_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "source_review_packet_status:invalid_gold_set_source_review_packet",
        "source_review_packet_exit_code:1",
        "source_review_packet_failure:source_review_drift",
        "evaluator_ready_gate_contract_status:invalid_gold_set_evaluator_ready_gate_contract",
        "evaluator_ready_gate_contract_exit_code:1",
        "evaluator_ready_gate_contract_invalid:gate_contract_drift",
        "review_decision_records_present:1",
      ]),
    );
  });

  it("propagates evaluator bucket drift through the upstream gate contract", () => {
    const staticCoverageReport = evaluateGoldSetStaticCoverage(
      goldSet,
      sourceTruthIndex,
    );
    const sourceReviewPacket = buildGoldSetSourceReviewPacket(
      buildGoldSetReviewTriagePacket(staticCoverageReport),
      sourceTruthIndex,
    );
    const evaluatorReadinessReport = buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceTruthIndex,
    );
    const targetCase = evaluatorReadinessReport.cases.find(
      (goldCase) => goldCase.caseId === "GC-P01",
    );

    if (!targetCase) {
      throw new Error("Missing evaluator readiness case GC-P01");
    }

    targetCase.bucket = "source_evidence_missing";

    const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
      evaluatorReadinessReport,
      sourceReviewPacket,
      receiptInputContract: buildReceiptInputContractReadinessReport(),
    });
    const report = buildGoldSetReviewDecisionContract({
      sourceReviewPacket,
      evaluatorReadyGateContract,
    });

    expect(evaluatorReadyGateContract.invalidReasons).toContain(
      "coherence_queue_bucket_mismatch:GC-P01:queue_static_evidence_reviewable:bucket_source_evidence_missing",
    );
    expect(report.status).toBe("invalid_gold_set_review_decision_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "evaluator_ready_gate_contract_status:invalid_gold_set_evaluator_ready_gate_contract",
        "evaluator_ready_gate_contract_exit_code:1",
        "evaluator_ready_gate_contract_invalid:coherence_queue_bucket_mismatch:GC-P01:queue_static_evidence_reviewable:bucket_source_evidence_missing",
      ]),
    );
  });

  it("fails closed for case, queue, totals, outcome, and promotion drift", () => {
    const input = currentInput();
    const sourceReviewPacket = clone(input.sourceReviewPacket);
    const evaluatorReadyGateContract = clone(input.evaluatorReadyGateContract);

    const [moved] = sourceReviewPacket.queues.static_evidence_reviewable.splice(0, 1);
    moved.queueId = "source_evidence_missing";
    (moved.reviewPrompt.allowedOutcomes as string[]).push("approve_gold_label");
    moved.reviewPrompt.disallowedOutcomes = moved.reviewPrompt.disallowedOutcomes.filter(
      (outcome) => outcome !== "approve_gold_label",
    );
    sourceReviewPacket.queues.source_evidence_missing.push(moved);
    sourceReviewPacket.totals.staticEvidenceReviewable = 12;

    evaluatorReadyGateContract.cases[1].caseId = "GC-P03_RENAMED";
    evaluatorReadyGateContract.cases[0].promotionAllowed = true as false;
    evaluatorReadyGateContract.aggregateReadiness.mayPromoteEvaluatorReady =
      true as false;

    const report = buildGoldSetReviewDecisionContract({
      sourceReviewPacket,
      evaluatorReadyGateContract,
    });

    expect(report.status).toBe("invalid_gold_set_review_decision_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "review_decision_total_drift:staticEvidenceReviewable",
        "review_decision_case_ids_missing_in_evaluator_gate:GC-P02",
        "review_decision_case_ids_missing_in_source_review:GC-P03_RENAMED",
        "review_decision_queue_mismatch:GC-P01:gate_static_evidence_reviewable:source_source_evidence_missing",
        "review_decision_disallowed_outcome_allowed:GC-P01:approve_gold_label",
        "review_decision_disallowed_outcome_missing:GC-P01:approve_gold_label",
        "promoted_flag:evaluatorReadyGateContract.aggregateReadiness.mayPromoteEvaluatorReady",
        "review_decision_gate_case_promoted:GC-P01",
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
