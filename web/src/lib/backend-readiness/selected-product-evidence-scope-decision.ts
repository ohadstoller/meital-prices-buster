import type {
  SelectedProductEvidenceGapProduct,
  SelectedProductEvidenceGapReport,
  SelectedProductEvidenceScopeDecisionProduct,
  SelectedProductEvidenceScopeDecisionReport,
  SelectedProductEvidenceScopeDisposition,
  SelectedProductEvidenceMvpProofUse,
  SelectedProductEvidenceRequiredNextAction,
} from "./types";
import { STATIC_MVP_EXPECTED_SELECTED_PRODUCT_SCOPE } from "./static-readiness-contract";
import {
  buildSelectedProductEvidenceGapReport,
  type SelectedProductEvidenceGapArtifactPaths,
} from "./selected-product-evidence-gap-report";

const FALSE_PRODUCT_CAPABILITY_FLAGS = {
  evaluatorReady: false,
  importReady: false,
  runtimeMatchReady: false,
  aliasActivationReady: false,
  liveProofReady: false,
} as const;

const FALSE_DOWNSTREAM_FLAGS = {
  mayPromoteEvaluatorReady: false,
  mayUseForRuntimeMatching: false,
  mayActivateAliases: false,
  maySeedDb: false,
  mayRunImport: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayPromoteLiveProof: false,
} as const;

const REPORT_BLOCKERS = [
  "selected_product_scope_decision_is_static_only",
  "receipt_inputs_missing_or_not_accepted",
  "import_policy_missing",
  "false_positive_evaluator_not_run",
  "barcode_scope_successor_blocked",
  "do_not_use_selected_product_scope_for_runtime_matching",
] as const;

export type SelectedProductEvidenceScopeDecisionArtifactPaths =
  SelectedProductEvidenceGapArtifactPaths;

export function buildSelectedProductEvidenceScopeDecisionReport(
  paths: SelectedProductEvidenceScopeDecisionArtifactPaths = {},
): SelectedProductEvidenceScopeDecisionReport {
  return buildSelectedProductEvidenceScopeDecisionReportFromGapReport(
    buildSelectedProductEvidenceGapReport(paths),
  );
}

export function buildSelectedProductEvidenceScopeDecisionReportFromGapReport(
  selectedProductEvidenceGap: SelectedProductEvidenceGapReport,
): SelectedProductEvidenceScopeDecisionReport {
  const products = selectedProductEvidenceGap.products.map(buildScopeProduct);
  const staticCandidateOnlyProductKeys = caseKeysByDisposition(
    products,
    "keep_static_candidate_blocked_until_receipt_import_false_positive_gates",
  );
  const oneChainGapProductKeys = caseKeysByDisposition(
    products,
    "keep_one_chain_gap_blocked",
  );
  const conflictProductKeys = caseKeysByDisposition(
    products,
    "keep_conflict_blocked_for_source_review",
  );
  const missingOrInsufficientProductKeys = caseKeysByDisposition(
    products,
    "keep_missing_or_insufficient_blocked",
  );
  const totals = summarizeProducts(products);
  const invalidReasons = collectInvalidReasons({
    selectedProductEvidenceGap,
    products,
    totals,
    staticCandidateOnlyProductKeys,
    oneChainGapProductKeys,
    conflictProductKeys,
    missingOrInsufficientProductKeys,
  });

  return {
    artifactKind: "db_independent_selected_product_evidence_scope_decision",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_selected_product_evidence_scope_decision"
        : "invalid_selected_product_evidence_scope_decision",
    sourceReports: {
      selectedProductEvidenceGapStatus: selectedProductEvidenceGap.status,
      selectedProductEvidenceGapExpectedState:
        selectedProductEvidenceGap.exitPolicy.expectedCurrentState,
      selectedProductEvidenceGapExitCode:
        selectedProductEvidenceGap.exitPolicy.exitCode,
      selectedProductEvidenceGapFailureReasonCount:
        selectedProductEvidenceGap.exitPolicy.failureReasons.length,
    },
    aggregateReadiness: {
      selectedProductScopeRecorded: invalidReasons.length === 0,
      ...FALSE_DOWNSTREAM_FLAGS,
    },
    totals,
    staticCandidateOnlyProductKeys,
    oneChainGapProductKeys,
    conflictProductKeys,
    missingOrInsufficientProductKeys,
    products,
    blockers: collectBlockers(selectedProductEvidenceGap, products),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_selected_product_evidence_scope_decision",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildScopeProduct(
  product: SelectedProductEvidenceGapProduct,
): SelectedProductEvidenceScopeDecisionProduct {
  const scopeDisposition = dispositionForCoverage(product.coverageStatus);
  const mvpProofUse = mvpProofUseForCoverage(product.coverageStatus);
  const requiredNextAction = requiredNextActionForCoverage(
    product.coverageStatus,
  );
  const acceptedSourceRows = product.perStore.filter(
    (row) => row.identityFieldStatus === "accepted",
  ).length;

  return {
    canonicalKey: product.canonicalKey,
    canonicalName: product.canonicalName,
    coverageStatus: product.coverageStatus,
    acceptedChainCount: product.acceptedChainCount,
    acceptedSourceRows,
    missingOrRejectedSourceRows: product.perStore.length - acceptedSourceRows,
    scopeDisposition,
    mvpProofUse,
    requiredNextAction,
    downstreamCapabilityFlags: { ...FALSE_PRODUCT_CAPABILITY_FLAGS },
    sourceRows: product.perStore.map((row) => ({ ...row })),
    blockers: uniqueStrings([
      `${scopeDisposition}_blocks_downstream_use`,
      "selected_product_scope_decision_does_not_clear_evaluator_gate",
      ...product.nextRequiredEvidence,
    ]),
  };
}

function dispositionForCoverage(
  coverageStatus: string,
): SelectedProductEvidenceScopeDisposition {
  switch (coverageStatus) {
    case "resolved":
      return "keep_static_candidate_blocked_until_receipt_import_false_positive_gates";
    case "partial":
      return "keep_one_chain_gap_blocked";
    case "conflict":
      return "keep_conflict_blocked_for_source_review";
    case "missing":
      return "keep_missing_or_insufficient_blocked";
    default:
      return "keep_missing_or_insufficient_blocked";
  }
}

function mvpProofUseForCoverage(
  coverageStatus: string,
): SelectedProductEvidenceMvpProofUse {
  switch (coverageStatus) {
    case "resolved":
      return "static_candidate_only_not_evaluator_ready";
    case "partial":
      return "not_in_live_proof_until_second_chain_or_scope_decision";
    case "conflict":
      return "not_in_live_proof_until_source_conflict_resolved_or_scoped";
    case "missing":
      return "not_in_live_proof_until_source_rows_collected_or_scoped";
    default:
      return "not_in_live_proof_until_source_rows_collected_or_scoped";
  }
}

function requiredNextActionForCoverage(
  coverageStatus: string,
): SelectedProductEvidenceRequiredNextAction {
  switch (coverageStatus) {
    case "resolved":
      return "await_receipt_import_policy_false_positive_and_evaluator_preflight";
    case "partial":
      return "collect_second_chain_source_row_or_explicit_scope_decision";
    case "conflict":
      return "resolve_source_identity_conflict_or_explicit_scope_out";
    case "missing":
      return "collect_source_rows_or_explicit_scope_out";
    default:
      return "collect_source_rows_or_explicit_scope_out";
  }
}

function summarizeProducts(
  products: SelectedProductEvidenceScopeDecisionProduct[],
): SelectedProductEvidenceScopeDecisionReport["totals"] {
  const acceptedSourceRowsRetained = products.reduce(
    (sum, product) => sum + product.acceptedSourceRows,
    0,
  );

  return {
    canonicalProducts: products.length,
    staticCandidateOnlyProducts: countByDisposition(
      products,
      "keep_static_candidate_blocked_until_receipt_import_false_positive_gates",
    ),
    oneChainGapBlockedProducts: countByDisposition(
      products,
      "keep_one_chain_gap_blocked",
    ),
    conflictBlockedProducts: countByDisposition(
      products,
      "keep_conflict_blocked_for_source_review",
    ),
    missingOrInsufficientBlockedProducts: countByDisposition(
      products,
      "keep_missing_or_insufficient_blocked",
    ),
    unresolvedOrBlockedProducts: products.filter(
      (product) =>
        product.scopeDisposition !==
        "keep_static_candidate_blocked_until_receipt_import_false_positive_gates",
    ).length,
    acceptedSourceRowsRetained,
    evaluatorReadyProducts: 0,
    importReadyProducts: 0,
    runtimeReadyProducts: 0,
    liveProofReadyProducts: 0,
  };
}

function collectInvalidReasons(input: {
  selectedProductEvidenceGap: SelectedProductEvidenceGapReport;
  products: SelectedProductEvidenceScopeDecisionProduct[];
  totals: SelectedProductEvidenceScopeDecisionReport["totals"];
  staticCandidateOnlyProductKeys: string[];
  oneChainGapProductKeys: string[];
  conflictProductKeys: string[];
  missingOrInsufficientProductKeys: string[];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input.selectedProductEvidenceGap, reasons);
  collectCountReasons(input, reasons);
  collectCapabilityReasons(input.products, reasons);
  collectProductShapeReasons(input.products, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  sourceReport: SelectedProductEvidenceGapReport,
  reasons: string[],
): void {
  if (sourceReport.status !== "blocked_selected_product_evidence_gap_report") {
    reasons.push(`selected_product_gap_status:${sourceReport.status}`);
  }
  if (
    sourceReport.exitPolicy.expectedCurrentState !==
    "blocked_valid_selected_product_evidence_gap_report"
  ) {
    reasons.push(
      `selected_product_gap_expected_state:${sourceReport.exitPolicy.expectedCurrentState}`,
    );
  }
  if (sourceReport.exitPolicy.exitCode !== 0) {
    reasons.push(`selected_product_gap_exit_code:${sourceReport.exitPolicy.exitCode}`);
  }
  reasons.push(
    ...sourceReport.exitPolicy.failureReasons.map(
      (reason) => `selected_product_gap_failure:${reason}`,
    ),
  );
  collectPromotedFlags(
    sourceReport.aggregateReadiness,
    "selectedProductEvidenceGap.aggregateReadiness",
    reasons,
  );
}

function collectCountReasons(
  input: {
    totals: SelectedProductEvidenceScopeDecisionReport["totals"];
    staticCandidateOnlyProductKeys: string[];
    oneChainGapProductKeys: string[];
    conflictProductKeys: string[];
    missingOrInsufficientProductKeys: string[];
  },
  reasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_SELECTED_PRODUCT_SCOPE;

  if (input.totals.canonicalProducts !== expected.canonicalProducts) {
    reasons.push(
      `selected_product_scope_total_drift:canonicalProducts:${input.totals.canonicalProducts}`,
    );
  }
  if (
    input.totals.staticCandidateOnlyProducts !==
    expected.staticCandidateOnlyProducts
  ) {
    reasons.push(
      `selected_product_scope_total_drift:staticCandidateOnlyProducts:${input.totals.staticCandidateOnlyProducts}`,
    );
  }
  if (
    input.totals.oneChainGapBlockedProducts !==
    expected.oneChainGapBlockedProducts
  ) {
    reasons.push(
      `selected_product_scope_total_drift:oneChainGapBlockedProducts:${input.totals.oneChainGapBlockedProducts}`,
    );
  }
  if (input.totals.conflictBlockedProducts !== expected.conflictBlockedProducts) {
    reasons.push(
      `selected_product_scope_total_drift:conflictBlockedProducts:${input.totals.conflictBlockedProducts}`,
    );
  }
  if (
    input.totals.missingOrInsufficientBlockedProducts !==
    expected.missingOrInsufficientBlockedProducts
  ) {
    reasons.push(
      `selected_product_scope_total_drift:missingOrInsufficientBlockedProducts:${input.totals.missingOrInsufficientBlockedProducts}`,
    );
  }
  if (
    input.totals.unresolvedOrBlockedProducts !==
    expected.unresolvedOrBlockedProducts
  ) {
    reasons.push(
      `selected_product_scope_total_drift:unresolvedOrBlockedProducts:${input.totals.unresolvedOrBlockedProducts}`,
    );
  }
  if (
    input.totals.acceptedSourceRowsRetained !==
    expected.acceptedSourceRowsRetained
  ) {
    reasons.push(
      `selected_product_scope_total_drift:acceptedSourceRowsRetained:${input.totals.acceptedSourceRowsRetained}`,
    );
  }
  if (
    input.totals.evaluatorReadyProducts !== expected.evaluatorReadyProducts ||
    input.totals.importReadyProducts !== expected.importReadyProducts ||
    input.totals.runtimeReadyProducts !== expected.runtimeReadyProducts ||
    input.totals.liveProofReadyProducts !== expected.liveProofReadyProducts
  ) {
    reasons.push("selected_product_scope_capability_totals_promoted");
  }

  if (
    !sameStringArray(
      input.staticCandidateOnlyProductKeys,
      expected.staticCandidateOnlyProductKeys,
    )
  ) {
    reasons.push(
      `selected_product_scope_static_candidate_ids_drift:${input.staticCandidateOnlyProductKeys.join(",")}`,
    );
  }
  if (!sameStringArray(input.oneChainGapProductKeys, expected.oneChainGapProductKeys)) {
    reasons.push(
      `selected_product_scope_one_chain_ids_drift:${input.oneChainGapProductKeys.join(",")}`,
    );
  }
  if (!sameStringArray(input.conflictProductKeys, expected.conflictProductKeys)) {
    reasons.push(
      `selected_product_scope_conflict_ids_drift:${input.conflictProductKeys.join(",")}`,
    );
  }
  if (
    !sameStringArray(
      input.missingOrInsufficientProductKeys,
      expected.missingOrInsufficientProductKeys,
    )
  ) {
    reasons.push(
      `selected_product_scope_missing_ids_drift:${input.missingOrInsufficientProductKeys.join(",")}`,
    );
  }
}

function collectCapabilityReasons(
  products: SelectedProductEvidenceScopeDecisionProduct[],
  reasons: string[],
): void {
  for (const product of products) {
    collectPromotedFlags(
      product.downstreamCapabilityFlags,
      `selectedProductEvidenceScope.${product.canonicalKey}`,
      reasons,
    );
  }
}

function collectProductShapeReasons(
  products: SelectedProductEvidenceScopeDecisionProduct[],
  reasons: string[],
): void {
  for (const product of products) {
    if (!product.canonicalKey) {
      reasons.push("selected_product_scope_missing_canonical_key");
    }
    if (!["resolved", "partial", "conflict", "missing"].includes(product.coverageStatus)) {
      reasons.push(
        `selected_product_scope_unknown_coverage:${product.canonicalKey}:${product.coverageStatus}`,
      );
    }
    if (
      product.coverageStatus === "resolved" &&
      product.acceptedChainCount !== 2
    ) {
      reasons.push(`selected_product_scope_resolved_chain_count:${product.canonicalKey}`);
    }
    if (
      product.coverageStatus === "partial" &&
      product.acceptedChainCount !== 1
    ) {
      reasons.push(`selected_product_scope_partial_chain_count:${product.canonicalKey}`);
    }
    if (
      (product.coverageStatus === "conflict" || product.coverageStatus === "missing") &&
      product.acceptedChainCount !== 0
    ) {
      reasons.push(`selected_product_scope_blocked_chain_count:${product.canonicalKey}`);
    }
    if (
      product.scopeDisposition ===
        "keep_static_candidate_blocked_until_receipt_import_false_positive_gates" &&
      product.requiredNextAction !==
        "await_receipt_import_policy_false_positive_and_evaluator_preflight"
    ) {
      reasons.push(`selected_product_scope_static_action:${product.canonicalKey}`);
    }
  }
}

function collectBlockers(
  sourceReport: SelectedProductEvidenceGapReport,
  products: SelectedProductEvidenceScopeDecisionProduct[],
): string[] {
  return uniqueStrings([
    ...REPORT_BLOCKERS,
    ...sourceReport.blockers.map((blocker) => `selected_product_gap:${blocker}`),
    ...products.flatMap((product) =>
      product.blockers.map((blocker) => `${product.canonicalKey}:${blocker}`),
    ),
  ]);
}

function countByDisposition(
  products: SelectedProductEvidenceScopeDecisionProduct[],
  disposition: SelectedProductEvidenceScopeDisposition,
): number {
  return products.filter((product) => product.scopeDisposition === disposition)
    .length;
}

function caseKeysByDisposition(
  products: SelectedProductEvidenceScopeDecisionProduct[],
  disposition: SelectedProductEvidenceScopeDisposition,
): string[] {
  return products
    .filter((product) => product.scopeDisposition === disposition)
    .map((product) => product.canonicalKey);
}

function collectPromotedFlags(
  value: object,
  prefix: string,
  invalidReasons: string[],
): void {
  for (const [key, candidate] of Object.entries(value)) {
    if (candidate === true) {
      invalidReasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function sameStringArray(actual: readonly string[], expected: readonly string[]): boolean {
  return (
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index])
  );
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
