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

export const STATIC_MVP_EXPECTED_SELECTED_PRODUCT_SCOPE = {
  canonicalProducts: 24,
  staticCandidateOnlyProducts: 9,
  oneChainGapBlockedProducts: 5,
  conflictBlockedProducts: 5,
  missingOrInsufficientBlockedProducts: 5,
  unresolvedOrBlockedProducts: 15,
  acceptedSourceRowsRetained: 23,
  evaluatorReadyProducts: 0,
  importReadyProducts: 0,
  runtimeReadyProducts: 0,
  liveProofReadyProducts: 0,
  staticCandidateOnlyProductKeys: [
    "cp_tnuva_milk_3pct_1l",
    "cp_tara_cottage_5pct_250g",
    "cp_tnuva_white_cheese_5pct_250g",
    "cp_tnuva_sour_cream_15pct_200ml",
    "cp_tnuva_butter_200g",
    "cp_large_eggs_12",
    "cp_osem_spaghetti_500g",
    "cp_hashachar_spread_500g",
    "cp_osem_bamba_80g",
  ],
  oneChainGapProductKeys: [
    "cp_tnuva_cottage_5pct_250g",
    "cp_neviot_water_1_5l",
    "cp_coca_cola_1_5l",
    "cp_elite_turkish_coffee_100g",
    "cp_lily_toilet_paper_32",
  ],
  conflictProductKeys: [
    "cp_tara_milk_3pct_1l",
    "cp_sugat_rice_1kg",
    "cp_ein_gedi_water_1_5l",
    "cp_prigat_orange_1l",
    "cp_starkist_tuna_oil_160g",
  ],
  missingOrInsufficientProductKeys: [
    "cp_angel_sliced_bread_750g",
    "cp_sugat_sugar_1kg",
    "cp_flour_1kg",
    "cp_canola_oil_1l",
    "cp_sano_dish_soap_1l",
  ],
} as const;

export const STATIC_MVP_EXPECTED_BARCODE_BLOCKER_MVP_SCOPE = {
  barcodeCases: 8,
  blockedCandidateCases: 3,
  partialOneChainExcludedCases: 3,
  unresolvedExcludedCases: 2,
  excludedFromCurrentMvpLiveProofCases: 5,
  mvpLiveProofIncludedCases: 0,
  gateClearableCases: 0,
  aliasActivationReady: 0,
  runtimeMatchReady: 0,
  evaluatorReady: 0,
  liveProofReady: 0,
  blockedCandidateCaseIds: ["GC-B01", "GC-B03", "GC-B08"],
  partialOneChainExcludedCaseIds: ["GC-B02", "GC-B05", "GC-B07"],
  unresolvedExcludedCaseIds: ["GC-B04", "GC-B06"],
} as const;

export const STATIC_MVP_EXPECTED_RECEIPT_DEMO_INPUT_ACCEPTANCE = {
  officialReceiptPlaceholders: 4,
  scaffoldCandidateRows: 4,
  acceptedOfficialReceiptInputs: 0,
  acceptedRealReceiptInputs: 0,
  acceptedManualDemoInputs: 0,
  acceptedMatchingDemoInputs: 0,
  acceptedOcrBenchmarkInputs: 0,
  acceptedEvaluatorInputs: 0,
  acceptedLiveProofInputs: 0,
  sourceResolutionReceiptInputs: 4,
  sourceResolutionMissingReceiptInputs: 4,
  fixtureReceiptCount: 5,
  fixtureLineReceiptCount: 3,
  fixtureTotalOnlyReceiptCount: 2,
  fixtureLineCount: 16,
  fixtureArithmeticPassCount: 3,
  fixtureArithmeticFailureCount: 0,
  fixtureInvalidLineCount: 0,
} as const;

export const STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL = {
  sourceCounts: {
    chainStorePrerequisites: 2,
    tableMappings: 6,
    canonicalProducts: 10,
    sourceProductRows: 20,
    inactiveBarcodeAliasCandidates: 10,
  },
  targetCounts: {
    chains: 2,
    stores: 2,
    canonicalProducts: 10,
    sourceProducts: 20,
    inactiveProductAliases: 10,
    storePrices: 0,
  },
  allowedFutureTargetTables: [
    "chains",
    "stores",
    "canonical_products",
    "source_products",
    "product_aliases",
  ],
  blockedCurrentTargetTables: ["store_prices"],
  futureSeedCandidateRows: 44,
  inactiveAliasRows: 10,
  storePriceRows: 0,
  strictCandidateTableCount: 5,
  blockedCurrentTableCount: 1,
  downstreamReadyCount: 0,
} as const;
