import { describe, expect, it } from "vitest";

import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import {
  STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION,
  STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS,
  STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW,
  STATIC_MVP_GOLD_SET_EVALUATOR_READY_GATE_IDS,
  STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS,
} from "../static-readiness-contract";
import { buildStaticBackendMvpReadinessReport } from "../static-mvp-readiness-report";

const queueTotalsByQueueId = {
  static_evidence_reviewable:
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.staticEvidenceReviewable,
  source_evidence_missing:
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.sourceEvidenceMissing,
  barcode_live_proof_blocked:
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.barcodeLiveProofBlocked,
  negative_safety: STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.negativeSafety,
  ambiguous_manual_review:
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.ambiguousManualReview,
  invalid_contracts: STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.invalidContracts,
};

function currentGateContract() {
  const goldSet = loadGoldSetArtifact();
  const sourceTruthIndex = buildStaticSourceOfTruthIndex(
    loadStaticSourceOfTruthArtifacts(),
  );
  const staticCoverage = evaluateGoldSetStaticCoverage(goldSet, sourceTruthIndex);
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(staticCoverage),
    sourceTruthIndex,
  );

  return buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract: buildReceiptInputContractReadinessReport(),
  });
}

describe("static readiness shared contract", () => {
  it("pins the MVP proof-scope queue, gate, and barcode invariants", () => {
    expect(STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES).toBe(52);
    expect(STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS).toEqual([
      "static_evidence_reviewable",
      "source_evidence_missing",
      "barcode_live_proof_blocked",
      "negative_safety",
      "ambiguous_manual_review",
      "invalid_contracts",
    ]);
    expect(STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS).toEqual({
      staticEvidenceReviewable: 13,
      sourceEvidenceMissing: 22,
      barcodeLiveProofBlocked: 3,
      negativeSafety: 12,
      ambiguousManualReview: 2,
      invalidContracts: 0,
    });
    expect(STATIC_MVP_GOLD_SET_EVALUATOR_READY_GATE_IDS).toEqual([
      "human_gold_label_review_recorded",
      "source_review_decisions_recorded",
      "static_source_evidence_complete_or_scoped",
      "receipt_inputs_accepted_for_matching_demo",
      "barcode_placeholders_resolved_or_scoped",
      "import_readiness_policy_approved",
      "false_positive_evaluator_target_defined",
    ]);
    expect(STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION).toEqual({
      barcodeCases: 8,
      twoStoreNonLiveCandidates: 3,
      partialOneChainCases: 3,
      unresolvedCases: 2,
      scopedOutCases: 0,
      gateClearableCases: 0,
      aliasActivationReady: 0,
      runtimeMatchReady: 0,
      evaluatorReady: 0,
      liveProofReady: 0,
      unresolvedCaseIds: ["GC-B04", "GC-B06"],
    });
    expect(STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR).toEqual({
      barcodeCases: 8,
      keptBlockedCandidateCases: 3,
      requiresMoreEvidenceCases: 3,
      excludedFromMvpLiveProofCases: 2,
      gateClearableCases: 0,
      aliasActivationReady: 0,
      runtimeMatchReady: 0,
      evaluatorReady: 0,
      liveProofReady: 0,
      keptBlockedCandidateCaseIds: ["GC-B01", "GC-B03", "GC-B08"],
      requiresMoreEvidenceCaseIds: ["GC-B02", "GC-B05", "GC-B07"],
      excludedFromMvpLiveProofCaseIds: ["GC-B04", "GC-B06"],
    });
  });

  it("keeps backend readiness report output aligned with the shared contract", () => {
    const report = buildStaticBackendMvpReadinessReport();
    const decisionQueueCounts = Object.fromEntries(
      report.components.decisionIntake.decisionQueues.map((queue) => [
        queue.queueId,
        queue.itemCount,
      ]),
    );
    const barcodeScope = report.components.barcodeScopeFinalization;
    const barcodeScopeSuccessor = report.components.barcodeScopeSuccessorDecision;

    expect(report.status).toBe("blocked_static_backend_mvp_readiness");
    expect(report.invalidReasons).toEqual([]);
    expect(report.aggregateCounts.decisionIntakeCases).toBe(
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
    );
    expect(report.aggregateCounts.falsePositiveTargetCases).toBe(
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
    );
    expect(report.aggregateCounts.humanReviewGoldSetCases).toBe(
      STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW.cases,
    );
    expect(report.aggregateCounts.humanReviewRecordedGoldLabelDecisions).toBe(
      STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW.recordedHumanGoldLabelDecisions,
    );
    expect(report.aggregateCounts.humanReviewRecordedSourceReviewDecisions).toBe(
      STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW.recordedSourceReviewDecisions,
    );
    expect(report.aggregateCounts.humanReviewPromotionAllowed).toBe(
      STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW.promotionAllowed,
    );
    expect(report.components.decisionIntake.decisionQueues.map((queue) => queue.queueId)).toEqual(
      [...STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS],
    );
    expect(decisionQueueCounts).toEqual(queueTotalsByQueueId);
    expect(barcodeScope.totals).toEqual(
      expect.objectContaining({
        barcodeCases: STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.barcodeCases,
        twoStoreNonLiveCandidates:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.twoStoreNonLiveCandidates,
        partialOneChainCases:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.partialOneChainCases,
        unresolvedCases: STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.unresolvedCases,
        scopedOutCases: STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.scopedOutCases,
        gateClearableCases:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.gateClearableCases,
        aliasActivationReady:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.aliasActivationReady,
        runtimeMatchReady: STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.runtimeMatchReady,
        evaluatorReady: STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.evaluatorReady,
        liveProofReady: STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.liveProofReady,
      }),
    );
    expect(barcodeScope.unresolvedCaseIds).toEqual(
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.unresolvedCaseIds,
    );
    expect(barcodeScopeSuccessor.totals).toEqual(
      expect.objectContaining({
        barcodeCases: STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.barcodeCases,
        keptBlockedCandidateCases:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.keptBlockedCandidateCases,
        requiresMoreEvidenceCases:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.requiresMoreEvidenceCases,
        excludedFromMvpLiveProofCases:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.excludedFromMvpLiveProofCases,
        gateClearableCases:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.gateClearableCases,
        aliasActivationReady:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.aliasActivationReady,
        runtimeMatchReady:
          STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.runtimeMatchReady,
        evaluatorReady: STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.evaluatorReady,
        liveProofReady: STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.liveProofReady,
      }),
    );
    expect(barcodeScopeSuccessor.keptBlockedCandidateCaseIds).toEqual(
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.keptBlockedCandidateCaseIds,
    );
    expect(barcodeScopeSuccessor.requiresMoreEvidenceCaseIds).toEqual(
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.requiresMoreEvidenceCaseIds,
    );
    expect(barcodeScopeSuccessor.excludedFromMvpLiveProofCaseIds).toEqual(
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR.excludedFromMvpLiveProofCaseIds,
    );
  });

  it("keeps evaluator gate output aligned with the shared gate list", () => {
    const gateContract = currentGateContract();

    expect(gateContract.status).toBe("blocked_gold_set_evaluator_ready_gate_contract");
    expect(gateContract.invalidReasons).toEqual([]);
    expect(gateContract.gates.map((gate) => gate.gateId)).toEqual(
      [...STATIC_MVP_GOLD_SET_EVALUATOR_READY_GATE_IDS],
    );
    expect(gateContract.totals.gatesBlocked).toBe(
      STATIC_MVP_GOLD_SET_EVALUATOR_READY_GATE_IDS.length,
    );
  });
});
