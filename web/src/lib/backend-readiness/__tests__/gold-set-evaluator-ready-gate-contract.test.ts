import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import type { GoldSetEvaluatorReadyGateContractReport } from "../types";
import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  type GoldSetEvaluatorReadinessReport,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";

const repoRoot = path.join(process.cwd(), "..");
const modulePath = path.join(
  repoRoot,
  "web/src/lib/backend-readiness/gold-set-evaluator-ready-gate-contract.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/gold-set-evaluator-ready-gate-contract.ts",
);

const goldSet = loadGoldSetArtifact();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(
  loadStaticSourceOfTruthArtifacts(),
);

function currentContract(): GoldSetEvaluatorReadyGateContractReport {
  return buildGoldSetEvaluatorReadyGateContract(currentInput());
}

function currentInput() {
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceTruthIndex,
  );

  return {
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceTruthIndex,
    ),
    sourceReviewPacket: buildGoldSetSourceReviewPacket(
      buildGoldSetReviewTriagePacket(staticCoverageReport),
      sourceTruthIndex,
    ),
    receiptInputContract: buildReceiptInputContractReadinessReport(),
  };
}

function caseById(
  report: GoldSetEvaluatorReadyGateContractReport,
  caseId: string,
) {
  const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!goldCase) {
    throw new Error(`Missing gate-contract case ${caseId}`);
  }

  return goldCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("gold-set evaluator-ready gate contract", () => {
  it("reports the current proof scope as blocked-valid with no promotion permission", () => {
    const report = currentContract();

    expect(report).toMatchObject({
      artifactKind: "db_independent_gold_set_evaluator_ready_gate_contract",
      artifactVersion: "1.0",
      status: "blocked_gold_set_evaluator_ready_gate_contract",
      sourceReports: {
        evaluatorReadinessStatus: "blocked_static_gold_set_evaluator_readiness",
        sourceReviewPacketStatus: "blocked_gold_set_source_review_packet",
        receiptInputContractStatus: "blocked_receipt_input_contract_readiness",
      },
      aggregateReadiness: {
        mayPromoteEvaluatorReady: false,
        mayWriteGoldSet: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayRunImport: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        cases: 52,
        promotionAllowed: 0,
        gatesBlocked: 7,
        gatesInvalid: 0,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
      },
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_gold_set_evaluator_ready_gate_contract",
        exitCode: 0,
        failureReasons: [],
      },
    });

    expect(report.gates.map((gate) => gate.status)).toEqual(
      Array.from({ length: 7 }, () => "blocked"),
    );
    expect(report.gates.map((gate) => gate.gateId)).toEqual([
      "human_gold_label_review_recorded",
      "source_review_decisions_recorded",
      "static_source_evidence_complete_or_scoped",
      "receipt_inputs_accepted_for_matching_demo",
      "barcode_placeholders_resolved_or_scoped",
      "import_readiness_policy_approved",
      "false_positive_evaluator_target_defined",
    ]);
    expect(report.invalidReasons).toEqual([]);
    expect(report.cases).toHaveLength(52);
    expect(report.cases.every((goldCase) => !goldCase.promotionAllowed)).toBe(true);
  });

  it("assigns deterministic blockers by current review bucket", () => {
    const report = currentContract();

    expect(caseById(report, "GC-P01")).toMatchObject({
      reviewQueue: "static_evidence_reviewable",
      evaluatorBucket: "static_evidence_reviewable_not_evaluator_ready",
      sourceEvidenceStatus: "static_source_evidence_present",
      promotionAllowed: false,
      requiredGates: [
        "human_gold_label_review_recorded",
        "source_review_decisions_recorded",
        "receipt_inputs_accepted_for_matching_demo",
        "import_readiness_policy_approved",
        "false_positive_evaluator_target_defined",
      ],
    });
    expect(caseById(report, "GC-P03")).toMatchObject({
      reviewQueue: "source_evidence_missing",
      evaluatorBucket: "source_evidence_missing",
      sourceEvidenceStatus: "static_source_evidence_missing",
      blockers: expect.arrayContaining([
        "static_source_evidence_complete_or_scoped",
      ]),
    });
    expect(caseById(report, "GC-B01")).toMatchObject({
      reviewQueue: "barcode_live_proof_blocked",
      evaluatorBucket: "barcode_live_proof_blocked",
      barcodeAliasStatus: "inactive_barcode_alias_present",
      blockers: expect.arrayContaining([
        "barcode_placeholders_resolved_or_scoped",
      ]),
    });
    expect(caseById(report, "GC-N01")).toMatchObject({
      reviewQueue: "negative_safety",
      evaluatorBucket: "negative_safety_not_evaluator_ready",
      blockers: expect.arrayContaining([
        "negative_safety_manual_review_required",
      ]),
    });
    expect(caseById(report, "GC-A01")).toMatchObject({
      reviewQueue: "ambiguous_manual_review",
      evaluatorBucket: "ambiguous_manual_review_not_evaluator_ready",
      blockers: expect.arrayContaining(["ambiguous_manual_review_required"]),
    });
  });

  it("fails closed for invalid upstream reports and promoted capability flags", () => {
    const input = currentInput();
    const evaluatorReadinessReport = clone(input.evaluatorReadinessReport);

    evaluatorReadinessReport.status =
      "invalid_static_gold_set_evaluator_readiness";
    evaluatorReadinessReport.exitPolicy.exitCode = 1;
    evaluatorReadinessReport.exitPolicy.failureReasons = ["synthetic_failure"];
    evaluatorReadinessReport.aggregateReadiness.mayAutoAccept = true as false;
    evaluatorReadinessReport.cases[0].readinessFlags.readyForEvaluator =
      true as false;

    const report = buildGoldSetEvaluatorReadyGateContract({
      ...input,
      evaluatorReadinessReport,
    });

    expect(report.status).toBe("invalid_gold_set_evaluator_ready_gate_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.totals.gatesInvalid).toBe(7);
    expect(report.totals.gatesBlocked).toBe(0);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "evaluator_readiness_status:invalid_static_gold_set_evaluator_readiness",
        "evaluator_readiness_exit_code:1",
        "evaluator_readiness_failure:synthetic_failure",
        "promoted_flag:evaluatorReadinessReport.aggregateReadiness.mayAutoAccept",
        "promoted_flag:evaluatorReadinessReport.cases.GC-P01.readinessFlags.readyForEvaluator",
      ]),
    );
    expect(report.aggregateReadiness.mayPromoteEvaluatorReady).toBe(false);
  });

  it("fails closed when source-review and receipt-input reports are invalid", () => {
    const input = currentInput();
    const sourceReviewPacket = clone(input.sourceReviewPacket);
    const receiptInputContract = clone(input.receiptInputContract);

    sourceReviewPacket.status = "invalid_gold_set_source_review_packet";
    sourceReviewPacket.exitPolicy.exitCode = 1;
    sourceReviewPacket.exitPolicy.failureReasons = ["source_packet_failure"];
    sourceReviewPacket.invariants.mayAutoAccept = true as false;
    receiptInputContract.status = "invalid_receipt_input_contract_readiness";
    receiptInputContract.exitPolicy.exitCode = 1;
    receiptInputContract.invalidReasons = ["receipt_contract_failure"];

    const report = buildGoldSetEvaluatorReadyGateContract({
      ...input,
      sourceReviewPacket,
      receiptInputContract,
    });

    expect(report.status).toBe("invalid_gold_set_evaluator_ready_gate_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "source_review_packet_status:invalid_gold_set_source_review_packet",
        "source_review_packet_exit_code:1",
        "source_review_packet_failure:source_packet_failure",
        "promoted_flag:sourceReviewPacket.invariants.mayAutoAccept",
        "receipt_input_contract_status:invalid_receipt_input_contract_readiness",
        "receipt_input_contract_exit_code:1",
        "receipt_input_contract_invalid:receipt_contract_failure",
      ]),
    );
  });

  it("fails closed for individually valid reports with mismatched case IDs", () => {
    const input = currentInput();
    const evaluatorReadinessReport = clone(input.evaluatorReadinessReport);

    evaluatorReadinessReport.cases = evaluatorReadinessReport.cases.filter(
      (goldCase) => goldCase.caseId !== "GC-P01",
    ) as GoldSetEvaluatorReadinessReport["cases"];

    const report = buildGoldSetEvaluatorReadyGateContract({
      ...input,
      evaluatorReadinessReport,
    });

    expect(report.status).toBe("invalid_gold_set_evaluator_ready_gate_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "coherence_evaluator_case_count:51",
        "coherence_case_ids_missing_in_evaluator:GC-P01",
      ]),
    );
  });

  it("fails closed for individually valid reports with duplicate source-review case IDs", () => {
    const input = currentInput();
    const sourceReviewPacket = clone(input.sourceReviewPacket);
    const duplicate = clone(sourceReviewPacket.queues.static_evidence_reviewable[0]);

    sourceReviewPacket.queues.static_evidence_reviewable.push(duplicate);

    const report = buildGoldSetEvaluatorReadyGateContract({
      ...input,
      sourceReviewPacket,
    });

    expect(report.status).toBe("invalid_gold_set_evaluator_ready_gate_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "coherence_source_review_case_count:53",
        "coherence_duplicate_source_review_case_ids:GC-P01",
      ]),
    );
  });

  it("fails closed for individually valid reports with queue and bucket drift", () => {
    const input = currentInput();
    const sourceReviewPacket = clone(input.sourceReviewPacket);
    const [moved] = sourceReviewPacket.queues.static_evidence_reviewable.splice(0, 1);

    moved.queueId = "source_evidence_missing";
    sourceReviewPacket.queues.source_evidence_missing.push(moved);

    const report = buildGoldSetEvaluatorReadyGateContract({
      ...input,
      sourceReviewPacket,
    });

    expect(report.status).toBe("invalid_gold_set_evaluator_ready_gate_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toContain(
      "coherence_queue_bucket_mismatch:GC-P01:queue_source_evidence_missing:bucket_static_evidence_reviewable_not_evaluator_ready",
    );
  });

  it("fails closed for individually valid reports with mismatched totals", () => {
    const input = currentInput();
    const sourceReviewPacket = clone(input.sourceReviewPacket);

    sourceReviewPacket.totals.staticEvidenceReviewable = 12;

    const report = buildGoldSetEvaluatorReadyGateContract({
      ...input,
      sourceReviewPacket,
    });

    expect(report.status).toBe("invalid_gold_set_evaluator_ready_gate_contract");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toContain(
      "coherence_total_mismatch:staticEvidenceReviewable:evaluator_13:source_12",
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
    ]) {
      expect(sourceText.toLowerCase()).not.toContain(
        forbiddenFragment.toLowerCase(),
      );
    }
  });
});
