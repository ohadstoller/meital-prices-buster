import type { GoldSetReviewQueueId } from "../product-identity";
import type { GoldSetEvaluatorReadyGateId } from "./types";

// Static MVP proof-scope assertions for backend readiness reports only.
// Product-identity remains responsible for computing queue membership and totals.
export const STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES = 52;

export const STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW = {
  cases: 52,
  humanReviewDecisions: 52,
  recordedHumanGoldLabelDecisions: 52,
  missingHumanGoldLabelDecisions: 0,
  recordedSourceReviewDecisions: 0,
  nullSourceReviewDecisions: 52,
  openQuestions: 0,
  positiveAliasApproved: 30,
  barcodePositiveApprovedKeepBlocked: 8,
  negativeNearMissConfirmedNoAutoMatch: 12,
  ambiguousKeptReviewRequired: 2,
  promotionAllowed: 0,
} as const;

export const STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS = [
  "static_evidence_reviewable",
  "source_evidence_missing",
  "barcode_live_proof_blocked",
  "negative_safety",
  "ambiguous_manual_review",
  "invalid_contracts",
] as const satisfies readonly GoldSetReviewQueueId[];

export const STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS = {
  staticEvidenceReviewable: 13,
  sourceEvidenceMissing: 22,
  barcodeLiveProofBlocked: 3,
  negativeSafety: 12,
  ambiguousManualReview: 2,
  invalidContracts: 0,
} as const;

export const STATIC_MVP_GOLD_SET_EVALUATOR_READY_GATE_IDS = [
  "human_gold_label_review_recorded",
  "source_review_decisions_recorded",
  "static_source_evidence_complete_or_scoped",
  "receipt_inputs_accepted_for_matching_demo",
  "barcode_placeholders_resolved_or_scoped",
  "import_readiness_policy_approved",
  "false_positive_evaluator_target_defined",
] as const satisfies readonly GoldSetEvaluatorReadyGateId[];

export const STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION = {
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
} as const;

export const STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR = {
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
} as const;
