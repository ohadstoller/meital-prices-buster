import type {
  BarcodeBlockerResolutionCase,
  BarcodeBlockerResolutionReport,
  SourceResolutionBarcodeReplacementStatus,
} from "../product-identity";
import type {
  BarcodeScopeEvaluatorPreflightAction,
  BarcodeScopeFinalizationBucket,
  BarcodeScopeFinalizationHandoffCase,
  BarcodeScopeFinalizationHandoffReport,
} from "./types";
import { STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION } from "./static-readiness-contract";

const FALSE_AGGREGATE_READINESS = {
  mayClearBarcodeGate: false,
  mayPromoteEvaluatorReady: false,
  mayActivateAliases: false,
  mayRunRuntimeMatcher: false,
  mayUseDatabase: false,
  mayRunImport: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayPromoteLiveProof: false,
} as const;

export interface BarcodeScopeFinalizationHandoffInput {
  barcodeBlockerResolution: BarcodeBlockerResolutionReport;
}

export function buildBarcodeScopeFinalizationHandoff(
  input: BarcodeScopeFinalizationHandoffInput,
): BarcodeScopeFinalizationHandoffReport {
  const cases = input.barcodeBlockerResolution.cases.map(buildScopeCase);
  const unresolvedCaseIds = cases
    .filter((goldCase) => goldCase.scopeBucket === "unresolved_placeholder_scope_blocked")
    .map((goldCase) => goldCase.caseId)
    .sort();
  const totals = summarizeCases(cases);
  const invalidReasons = collectInvalidReasons({
    barcodeBlockerResolution: input.barcodeBlockerResolution,
    cases,
    totals,
    unresolvedCaseIds,
  });

  return {
    artifactKind: "db_independent_barcode_scope_finalization_handoff",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_barcode_scope_finalization_handoff"
        : "invalid_barcode_scope_finalization_handoff",
    sourceReports: {
      barcodeBlockerResolutionStatus: input.barcodeBlockerResolution.status,
      barcodeBlockerResolutionExpectedState:
        input.barcodeBlockerResolution.exitPolicy.expectedCurrentState,
      barcodeBlockerResolutionExitCode:
        input.barcodeBlockerResolution.exitPolicy.exitCode,
      barcodeBlockerResolutionFailureReasonCount:
        input.barcodeBlockerResolution.exitPolicy.failureReasons.length,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    unresolvedCaseIds,
    cases,
    blockers: collectBlockers(input.barcodeBlockerResolution, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState:
        "blocked_valid_barcode_scope_finalization_handoff",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildScopeCase(
  sourceCase: BarcodeBlockerResolutionCase,
): BarcodeScopeFinalizationHandoffCase {
  const scopeBucket = scopeBucketForStatus(sourceCase.replacementStatus);
  const evaluatorPreflightAction = preflightActionForBucket(scopeBucket);

  return {
    caseId: sourceCase.caseId,
    canonicalKey: sourceCase.canonicalKey,
    placeholderSourceItemCode: sourceCase.placeholderSourceItemCode,
    resolvedSourceItemCode: sourceCase.resolvedSourceItemCode,
    replacementStatus: sourceCase.replacementStatus,
    sourceEvidenceStatus: sourceCase.sourceEvidenceStatus,
    crossChainEvidenceStatus: sourceCase.crossChainEvidenceStatus,
    staticAliasCandidateStatus: sourceCase.staticAliasCandidate.status,
    scopeBucket,
    finalScopeDecisionState: "missing",
    evaluatorPreflightAction,
    gateClearAllowed: false,
    downstreamCapabilityFlags: { ...FALSE_AGGREGATE_READINESS },
    nextRequiredEvidence: [...sourceCase.nextRequiredEvidence],
    blockers: uniqueStrings([
      `${scopeBucket}_scope_decision_missing`,
      "barcode_scope_finalization_handoff_blocks_gate_clearance",
      ...sourceCase.nextRequiredEvidence,
      ...sourceCase.goldSetBlockers,
    ]),
  };
}

function scopeBucketForStatus(
  replacementStatus: SourceResolutionBarcodeReplacementStatus,
): BarcodeScopeFinalizationBucket {
  switch (replacementStatus) {
    case "resolved_from_accepted_source_evidence_non_live":
      return "two_store_non_live_candidate";
    case "partially_resolved_one_chain_non_live":
      return "partial_one_chain_needs_scope_decision";
    case "unresolved_variant_ambiguity_keep_placeholder":
    case "unresolved_no_accepted_row_keep_placeholder":
      return "unresolved_placeholder_scope_blocked";
  }
}

function preflightActionForBucket(
  scopeBucket: BarcodeScopeFinalizationBucket,
): BarcodeScopeEvaluatorPreflightAction {
  switch (scopeBucket) {
    case "two_store_non_live_candidate":
      return "await_human_source_receipt_import_and_false_positive_gates";
    case "partial_one_chain_needs_scope_decision":
      return "collect_second_chain_evidence_or_explicit_scope_decision";
    case "unresolved_placeholder_scope_blocked":
      return "keep_out_of_live_proof_until_source_or_scope_decision";
  }
}

function summarizeCases(
  cases: BarcodeScopeFinalizationHandoffCase[],
): BarcodeScopeFinalizationHandoffReport["totals"] {
  return {
    barcodeCases: cases.length,
    twoStoreNonLiveCandidates: countByBucket(cases, "two_store_non_live_candidate"),
    partialOneChainCases: countByBucket(
      cases,
      "partial_one_chain_needs_scope_decision",
    ),
    unresolvedCases: countByBucket(cases, "unresolved_placeholder_scope_blocked"),
    scopedOutCases: 0,
    gateClearableCases: cases.filter((goldCase) => goldCase.gateClearAllowed).length,
    aliasActivationReady: 0,
    runtimeMatchReady: 0,
    evaluatorReady: 0,
    liveProofReady: 0,
  };
}

function collectInvalidReasons(input: {
  barcodeBlockerResolution: BarcodeBlockerResolutionReport;
  cases: BarcodeScopeFinalizationHandoffCase[];
  totals: BarcodeScopeFinalizationHandoffReport["totals"];
  unresolvedCaseIds: string[];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input.barcodeBlockerResolution, reasons);
  collectCountReasons(input, reasons);
  collectCapabilityReasons(input, reasons);
  collectCaseShapeReasons(input.cases, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  sourceReport: BarcodeBlockerResolutionReport,
  reasons: string[],
): void {
  if (sourceReport.status !== "blocked_barcode_blocker_resolution") {
    reasons.push(`barcode_blocker_resolution_status:${sourceReport.status}`);
  }

  if (
    sourceReport.exitPolicy.expectedCurrentState !==
    "blocked_valid_barcode_blocker_resolution"
  ) {
    reasons.push(
      `barcode_blocker_resolution_expected_state:${sourceReport.exitPolicy.expectedCurrentState}`,
    );
  }

  if (sourceReport.exitPolicy.exitCode !== 0) {
    reasons.push(
      `barcode_blocker_resolution_exit_code:${sourceReport.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...sourceReport.exitPolicy.failureReasons.map(
      (reason) => `barcode_blocker_resolution_failure:${reason}`,
    ),
  );
}

function collectCountReasons(
  input: {
    totals: BarcodeScopeFinalizationHandoffReport["totals"];
    unresolvedCaseIds: string[];
  },
  reasons: string[],
): void {
  if (
    input.totals.barcodeCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.barcodeCases
  ) {
    reasons.push(`barcode_scope_case_count_drift:${input.totals.barcodeCases}`);
  }

  if (
    input.totals.twoStoreNonLiveCandidates !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.twoStoreNonLiveCandidates
  ) {
    reasons.push(
      `barcode_scope_two_store_count_drift:${input.totals.twoStoreNonLiveCandidates}`,
    );
  }

  if (
    input.totals.partialOneChainCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.partialOneChainCases
  ) {
    reasons.push(
      `barcode_scope_partial_count_drift:${input.totals.partialOneChainCases}`,
    );
  }

  if (
    input.totals.unresolvedCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.unresolvedCases
  ) {
    reasons.push(`barcode_scope_unresolved_count_drift:${input.totals.unresolvedCases}`);
  }

  if (
    !sameStringArray(
      input.unresolvedCaseIds,
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.unresolvedCaseIds,
    )
  ) {
    reasons.push(
      `barcode_scope_unresolved_ids_drift:${input.unresolvedCaseIds.join(",")}`,
    );
  }

  if (
    input.totals.scopedOutCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.scopedOutCases
  ) {
    reasons.push(`barcode_scope_scoped_out_count_promoted:${input.totals.scopedOutCases}`);
  }

  if (
    input.totals.gateClearableCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.gateClearableCases
  ) {
    reasons.push(
      `barcode_scope_gate_clearable_count_promoted:${input.totals.gateClearableCases}`,
    );
  }

  if (
    input.totals.aliasActivationReady !==
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.aliasActivationReady ||
    input.totals.runtimeMatchReady !==
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.runtimeMatchReady ||
    input.totals.evaluatorReady !==
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.evaluatorReady ||
    input.totals.liveProofReady !==
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.liveProofReady
  ) {
    reasons.push("barcode_scope_capability_totals_promoted");
  }
}

function collectCapabilityReasons(
  input: {
    barcodeBlockerResolution: BarcodeBlockerResolutionReport;
    cases: BarcodeScopeFinalizationHandoffCase[];
  },
  reasons: string[],
): void {
  for (const [flag, value] of Object.entries(
    input.barcodeBlockerResolution.capabilityFlags,
  )) {
    if (value !== false) {
      reasons.push(`barcode_blocker_capability_promoted:${flag}`);
    }
  }

  for (const sourceCase of input.barcodeBlockerResolution.cases) {
    if (sourceCase.liveProofAllowed !== false) {
      reasons.push(`barcode_blocker_case_live_proof_promoted:${sourceCase.caseId}`);
    }

    if (sourceCase.aliasActivationAllowed !== false) {
      reasons.push(`barcode_blocker_case_alias_promoted:${sourceCase.caseId}`);
    }

    if (sourceCase.runtimeMatchAllowed !== false) {
      reasons.push(`barcode_blocker_case_runtime_promoted:${sourceCase.caseId}`);
    }

    if (sourceCase.evaluatorPromotionAllowed !== false) {
      reasons.push(`barcode_blocker_case_evaluator_promoted:${sourceCase.caseId}`);
    }
  }

  for (const handoffCase of input.cases) {
    if (handoffCase.gateClearAllowed !== false) {
      reasons.push(`barcode_scope_case_gate_clear_promoted:${handoffCase.caseId}`);
    }

    for (const [flag, value] of Object.entries(
      handoffCase.downstreamCapabilityFlags,
    )) {
      if (value !== false) {
        reasons.push(`barcode_scope_case_capability_promoted:${handoffCase.caseId}:${flag}`);
      }
    }
  }
}

function collectCaseShapeReasons(
  cases: BarcodeScopeFinalizationHandoffCase[],
  reasons: string[],
): void {
  for (const handoffCase of cases) {
    const expectedBucket = scopeBucketForStatus(handoffCase.replacementStatus);

    if (handoffCase.scopeBucket !== expectedBucket) {
      reasons.push(`barcode_scope_bucket_mismatch:${handoffCase.caseId}`);
    }

    if (handoffCase.finalScopeDecisionState !== "missing") {
      reasons.push(`barcode_scope_decision_recorded:${handoffCase.caseId}`);
    }

    if (
      handoffCase.scopeBucket === "unresolved_placeholder_scope_blocked" &&
      handoffCase.resolvedSourceItemCode !== null
    ) {
      reasons.push(`barcode_scope_unresolved_has_code:${handoffCase.caseId}`);
    }

    if (
      handoffCase.scopeBucket !== "unresolved_placeholder_scope_blocked" &&
      !handoffCase.resolvedSourceItemCode
    ) {
      reasons.push(`barcode_scope_resolved_missing_code:${handoffCase.caseId}`);
    }
  }
}

function collectBlockers(
  sourceReport: BarcodeBlockerResolutionReport,
  cases: BarcodeScopeFinalizationHandoffCase[],
): string[] {
  return uniqueStrings([
    "barcode_scope_finalization_blocked",
    "barcode_placeholders_resolved_or_scoped",
    "barcode_scope_decisions_missing",
    "partial_one_chain_scope_decisions_missing",
    "unresolved_placeholders_keep_out_of_live_proof",
    ...sourceReport.blockers.map((blocker) => `barcode_blocker:${blocker}`),
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function countByBucket(
  cases: BarcodeScopeFinalizationHandoffCase[],
  bucket: BarcodeScopeFinalizationBucket,
): number {
  return cases.filter((goldCase) => goldCase.scopeBucket === bucket).length;
}

function sameStringArray(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)].sort();
}
