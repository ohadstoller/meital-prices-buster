import {
  evaluateGoldSetReadiness,
  type GoldSetArtifact,
  type GoldSetCase,
  type GoldSetCaseType,
} from "./gold-set-evaluator";
import {
  inspectInactiveBarcodeAliasCandidate,
  lookupCanonicalProductByKey,
  type StaticSourceOfTruthIndex,
} from "./source-of-truth-evaluator";

export type GoldSetStaticCoverageStatus =
  | "covered_static_positive"
  | "blocked_missing_static_canonical"
  | "blocked_missing_resolved_barcode"
  | "blocked_missing_inactive_barcode_alias"
  | "blocked_barcode_not_live_proof_allowed"
  | "safe_unmatched_negative"
  | "safe_review_only_ambiguous"
  | "invalid_gold_case_contract";

export interface GoldSetStaticCaseCoverage {
  caseId: string;
  caseType: GoldSetCaseType;
  expectedCanonicalKey: string | null;
  status: GoldSetStaticCoverageStatus;
  staticCanonicalCovered: boolean;
  staticSourceRowsCovered: number;
  inactiveBarcodeAliasCovered: boolean;
  resolvedBarcode: string | null;
  mayEvaluateRuntime: false;
  mayActivateAliases: false;
  mayPromoteLiveProof: false;
  mayAutoAccept: false;
  blockers: string[];
}

export interface GoldSetStaticCoverageReport {
  status:
    | "blocked_static_gold_set_coverage"
    | "blocked_complete_static_gold_set_coverage"
    | "invalid_static_gold_set_coverage";
  totals: {
    cases: number;
    positiveAndBarcodeCases: number;
    negativeAndAmbiguousCases: number;
    coveredStaticPositives: number;
    missingStaticCanonical: number;
    missingResolvedBarcode: number;
    missingInactiveBarcodeAlias: number;
    barcodeLiveProofBlocked: number;
    safeUnmatchedNegative: number;
    safeReviewOnlyAmbiguous: number;
    invalidGoldCaseContracts: number;
    runtimeEvaluatorReady: 0;
    liveProofReady: 0;
    autoAcceptAllowed: 0;
  };
  caseCoverage: GoldSetStaticCaseCoverage[];
  coverageBlockers: string[];
  promotionGates: {
    runtime_evaluator: string[];
    alias_activation: string[];
    live_proof: string[];
  };
  mayEvaluateRuntime: false;
  mayActivateAliases: false;
  mayPromoteLiveProof: false;
  mayAutoAccept: false;
}

const POSITIVE_CASE_TYPES = new Set<GoldSetCaseType>([
  "positive_alias",
  "barcode_positive",
]);

const PROMOTION_GATES = {
  runtime_evaluator: [
    "gold_set_human_review_complete",
    "source_of_truth_evaluator_zero_false_positives",
    "db_imported_source_products_and_prices_available",
  ],
  alias_activation: [
    "active_alias_promotion_policy_approved",
    "barcode_aliases_reviewed",
    "ambiguous_aliases_resolved_or_blocked",
  ],
  live_proof: [
    "receipt_inputs_accepted",
    "runtime_matcher_implemented",
    "direct_api_smoke_passed",
  ],
} as const;

export function evaluateGoldSetStaticCoverage(
  goldSet: GoldSetArtifact,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetStaticCoverageReport {
  const readinessReport = evaluateGoldSetReadiness(goldSet);
  const caseCoverage = goldSet.cases.map((goldCase) =>
    evaluateCaseCoverage(goldCase, sourceOfTruthIndex),
  );
  const totals = summarizeCaseCoverage(goldSet, caseCoverage);
  const coverageBlockers = collectCoverageBlockers(
    readinessReport.failures,
    sourceOfTruthIndex.integrityFailures,
    caseCoverage,
  );
  const positiveCasesComplete =
    totals.missingStaticCanonical === 0 &&
    totals.missingResolvedBarcode === 0 &&
    totals.missingInactiveBarcodeAlias === 0 &&
    totals.invalidGoldCaseContracts === 0;
  const invalid =
    readinessReport.failures.length > 0 ||
    sourceOfTruthIndex.integrityFailures.length > 0 ||
    totals.invalidGoldCaseContracts > 0;

  return {
    status: invalid
      ? "invalid_static_gold_set_coverage"
      : positiveCasesComplete
        ? "blocked_complete_static_gold_set_coverage"
        : "blocked_static_gold_set_coverage",
    totals,
    caseCoverage,
    coverageBlockers,
    promotionGates: {
      runtime_evaluator: [...PROMOTION_GATES.runtime_evaluator],
      alias_activation: [...PROMOTION_GATES.alias_activation],
      live_proof: [...PROMOTION_GATES.live_proof],
    },
    mayEvaluateRuntime: false,
    mayActivateAliases: false,
    mayPromoteLiveProof: false,
    mayAutoAccept: false,
  };
}

function evaluateCaseCoverage(
  goldCase: GoldSetCase,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetStaticCaseCoverage {
  switch (goldCase.case_type) {
    case "positive_alias":
      return evaluatePositiveCoverage(goldCase, sourceOfTruthIndex);
    case "barcode_positive":
      return evaluateBarcodeCoverage(goldCase, sourceOfTruthIndex);
    case "negative_near_miss":
      return buildCaseCoverage(goldCase, {
        status: "safe_unmatched_negative",
        blockers: ["negative_case_must_remain_unmatched"],
      });
    case "ambiguous_no_auto_match":
      return buildCaseCoverage(goldCase, {
        status: "safe_review_only_ambiguous",
        blockers: ["ambiguous_case_requires_manual_review"],
      });
  }
}

function evaluatePositiveCoverage(
  goldCase: GoldSetCase,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetStaticCaseCoverage {
  if (goldCase.expected_canonical_key === null) {
    return buildCaseCoverage(goldCase, {
      status: "invalid_gold_case_contract",
      blockers: ["positive_case_missing_expected_canonical_key"],
    });
  }

  const canonicalResult = lookupCanonicalProductByKey(
    sourceOfTruthIndex,
    goldCase.expected_canonical_key,
  );

  if (canonicalResult.status !== "found") {
    return buildCaseCoverage(goldCase, {
      status: "blocked_missing_static_canonical",
      blockers: [`static_canonical_missing:${goldCase.expected_canonical_key}`],
    });
  }

  return buildCaseCoverage(goldCase, {
    status: "covered_static_positive",
    staticCanonicalCovered: true,
    staticSourceRowsCovered: canonicalResult.sourceRows.length,
    blockers: ["static_coverage_only_not_runtime_ready"],
  });
}

function evaluateBarcodeCoverage(
  goldCase: GoldSetCase,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetStaticCaseCoverage {
  if (goldCase.expected_canonical_key === null) {
    return buildCaseCoverage(goldCase, {
      status: "invalid_gold_case_contract",
      blockers: ["barcode_case_missing_expected_canonical_key"],
    });
  }

  if (goldCase.barcode_evidence === null) {
    return buildCaseCoverage(goldCase, {
      status: "invalid_gold_case_contract",
      blockers: ["barcode_case_missing_barcode_evidence"],
    });
  }

  const canonicalResult = lookupCanonicalProductByKey(
    sourceOfTruthIndex,
    goldCase.expected_canonical_key,
  );

  if (canonicalResult.status !== "found") {
    return buildCaseCoverage(goldCase, {
      status: "blocked_missing_static_canonical",
      blockers: [`static_canonical_missing:${goldCase.expected_canonical_key}`],
      resolvedBarcode: goldCase.barcode_evidence.resolved_source_item_code,
    });
  }

  const resolvedBarcode = goldCase.barcode_evidence.resolved_source_item_code;

  if (resolvedBarcode === null) {
    return buildCaseCoverage(goldCase, {
      status: "blocked_missing_resolved_barcode",
      staticCanonicalCovered: true,
      staticSourceRowsCovered: canonicalResult.sourceRows.length,
      resolvedBarcode,
      blockers: ["resolved_barcode_missing_do_not_use_placeholder"],
    });
  }

  const aliasResult = inspectInactiveBarcodeAliasCandidate(
    sourceOfTruthIndex,
    resolvedBarcode,
  );

  if (aliasResult.status !== "found") {
    return buildCaseCoverage(goldCase, {
      status: "blocked_missing_inactive_barcode_alias",
      staticCanonicalCovered: true,
      staticSourceRowsCovered: canonicalResult.sourceRows.length,
      resolvedBarcode,
      blockers: [`inactive_barcode_alias_missing:${resolvedBarcode}`],
    });
  }

  if (aliasResult.canonicalProduct.canonical_key !== goldCase.expected_canonical_key) {
    return buildCaseCoverage(goldCase, {
      status: "invalid_gold_case_contract",
      staticCanonicalCovered: true,
      staticSourceRowsCovered: canonicalResult.sourceRows.length,
      inactiveBarcodeAliasCovered: true,
      resolvedBarcode,
      blockers: [
        `inactive_barcode_alias_points_to:${aliasResult.canonicalProduct.canonical_key}`,
      ],
    });
  }

  return buildCaseCoverage(goldCase, {
    status: "blocked_barcode_not_live_proof_allowed",
    staticCanonicalCovered: true,
    staticSourceRowsCovered: canonicalResult.sourceRows.length,
    inactiveBarcodeAliasCovered: true,
    resolvedBarcode,
    blockers: [
      "inactive_barcode_alias_static_coverage_only",
      "barcode_live_proof_blocked",
    ],
  });
}

function buildCaseCoverage(
  goldCase: GoldSetCase,
  overrides: {
    status: GoldSetStaticCoverageStatus;
    staticCanonicalCovered?: boolean;
    staticSourceRowsCovered?: number;
    inactiveBarcodeAliasCovered?: boolean;
    resolvedBarcode?: string | null;
    blockers: string[];
  },
): GoldSetStaticCaseCoverage {
  return {
    caseId: goldCase.case_id,
    caseType: goldCase.case_type,
    expectedCanonicalKey: goldCase.expected_canonical_key,
    status: overrides.status,
    staticCanonicalCovered: overrides.staticCanonicalCovered ?? false,
    staticSourceRowsCovered: overrides.staticSourceRowsCovered ?? 0,
    inactiveBarcodeAliasCovered: overrides.inactiveBarcodeAliasCovered ?? false,
    resolvedBarcode: overrides.resolvedBarcode ?? null,
    mayEvaluateRuntime: false,
    mayActivateAliases: false,
    mayPromoteLiveProof: false,
    mayAutoAccept: false,
    blockers: [...overrides.blockers],
  };
}

function summarizeCaseCoverage(
  goldSet: GoldSetArtifact,
  caseCoverage: GoldSetStaticCaseCoverage[],
): GoldSetStaticCoverageReport["totals"] {
  return {
    cases: goldSet.cases.length,
    positiveAndBarcodeCases: goldSet.cases.filter((goldCase) =>
      POSITIVE_CASE_TYPES.has(goldCase.case_type),
    ).length,
    negativeAndAmbiguousCases: goldSet.cases.filter(
      (goldCase) => !POSITIVE_CASE_TYPES.has(goldCase.case_type),
    ).length,
    coveredStaticPositives: countStatus(caseCoverage, "covered_static_positive"),
    missingStaticCanonical: countStatus(
      caseCoverage,
      "blocked_missing_static_canonical",
    ),
    missingResolvedBarcode: countStatus(
      caseCoverage,
      "blocked_missing_resolved_barcode",
    ),
    missingInactiveBarcodeAlias: countStatus(
      caseCoverage,
      "blocked_missing_inactive_barcode_alias",
    ),
    barcodeLiveProofBlocked: countStatus(
      caseCoverage,
      "blocked_barcode_not_live_proof_allowed",
    ),
    safeUnmatchedNegative: countStatus(caseCoverage, "safe_unmatched_negative"),
    safeReviewOnlyAmbiguous: countStatus(
      caseCoverage,
      "safe_review_only_ambiguous",
    ),
    invalidGoldCaseContracts: countStatus(
      caseCoverage,
      "invalid_gold_case_contract",
    ),
    runtimeEvaluatorReady: 0,
    liveProofReady: 0,
    autoAcceptAllowed: 0,
  };
}

function countStatus(
  caseCoverage: GoldSetStaticCaseCoverage[],
  status: GoldSetStaticCoverageStatus,
): number {
  return caseCoverage.filter((goldCase) => goldCase.status === status).length;
}

function collectCoverageBlockers(
  goldSetFailures: string[],
  sourceTruthFailures: string[],
  caseCoverage: GoldSetStaticCaseCoverage[],
): string[] {
  return [
    ...goldSetFailures.map((failure) => `gold_set:${failure}`),
    ...sourceTruthFailures.map((failure) => `source_truth:${failure}`),
    ...caseCoverage.flatMap((goldCase) =>
      goldCase.blockers.map((blocker) => `${goldCase.caseId}:${blocker}`),
    ),
    ...Object.values(PROMOTION_GATES).flat(),
  ].filter((value, index, values) => values.indexOf(value) === index);
}
