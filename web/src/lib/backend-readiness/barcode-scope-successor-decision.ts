import type {
  BarcodeScopeFinalizationBucket,
  BarcodeScopeFinalizationHandoffCase,
  BarcodeScopeFinalizationHandoffReport,
  BarcodeScopeSuccessorDecisionCase,
  BarcodeScopeSuccessorDecisionReport,
  BarcodeScopeSuccessorDisposition,
  BarcodeScopeSuccessorLiveProofScope,
  BarcodeScopeSuccessorRequiredNextAction,
} from "./types";
import { STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR } from "./static-readiness-contract";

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

export interface BarcodeScopeSuccessorDecisionInput {
  barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
}

export function buildBarcodeScopeSuccessorDecision(
  input: BarcodeScopeSuccessorDecisionInput,
): BarcodeScopeSuccessorDecisionReport {
  const cases = input.barcodeScopeFinalization.cases.map(buildSuccessorCase);
  const keptBlockedCandidateCaseIds = caseIdsByDisposition(
    cases,
    "keep_blocked_candidate_for_future_evaluator_preflight",
  );
  const requiresMoreEvidenceCaseIds = caseIdsByDisposition(
    cases,
    "requires_more_source_evidence_before_scope_decision",
  );
  const excludedFromMvpLiveProofCaseIds = caseIdsByDisposition(
    cases,
    "excluded_from_mvp_live_proof_until_replaced_or_scoped",
  );
  const totals = summarizeCases(cases);
  const invalidReasons = collectInvalidReasons({
    barcodeScopeFinalization: input.barcodeScopeFinalization,
    cases,
    totals,
    keptBlockedCandidateCaseIds,
    requiresMoreEvidenceCaseIds,
    excludedFromMvpLiveProofCaseIds,
  });

  return {
    artifactKind: "db_independent_barcode_scope_successor_decision",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_barcode_scope_successor_decision"
        : "invalid_barcode_scope_successor_decision",
    sourceReports: {
      barcodeScopeFinalizationStatus: input.barcodeScopeFinalization.status,
      barcodeScopeFinalizationExpectedState:
        input.barcodeScopeFinalization.exitPolicy.expectedCurrentState,
      barcodeScopeFinalizationExitCode:
        input.barcodeScopeFinalization.exitPolicy.exitCode,
      barcodeScopeFinalizationFailureReasonCount:
        input.barcodeScopeFinalization.exitPolicy.failureReasons.length,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    keptBlockedCandidateCaseIds,
    requiresMoreEvidenceCaseIds,
    excludedFromMvpLiveProofCaseIds,
    cases,
    blockers: collectBlockers(input.barcodeScopeFinalization, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState:
        "blocked_valid_barcode_scope_successor_decision",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildSuccessorCase(
  sourceCase: BarcodeScopeFinalizationHandoffCase,
): BarcodeScopeSuccessorDecisionCase {
  return {
    caseId: sourceCase.caseId,
    canonicalKey: sourceCase.canonicalKey,
    placeholderSourceItemCode: sourceCase.placeholderSourceItemCode,
    resolvedSourceItemCode: sourceCase.resolvedSourceItemCode,
    replacementStatus: sourceCase.replacementStatus,
    scopeBucket: sourceCase.scopeBucket,
    successorDisposition: dispositionForBucket(sourceCase.scopeBucket),
    liveProofScope: liveProofScopeForBucket(sourceCase.scopeBucket),
    requiredNextAction: requiredNextActionForBucket(sourceCase.scopeBucket),
    gateClearAllowed: false,
    downstreamCapabilityFlags: { ...FALSE_AGGREGATE_READINESS },
    nextRequiredEvidence: [...sourceCase.nextRequiredEvidence],
    blockers: uniqueStrings([
      `${sourceCase.scopeBucket}_successor_scope_policy_blocks_gate_clearance`,
      "barcode_scope_successor_decision_blocks_live_proof",
      ...sourceCase.blockers,
    ]),
  };
}

function dispositionForBucket(
  bucket: BarcodeScopeFinalizationBucket,
): BarcodeScopeSuccessorDisposition {
  switch (bucket) {
    case "two_store_non_live_candidate":
      return "keep_blocked_candidate_for_future_evaluator_preflight";
    case "partial_one_chain_needs_scope_decision":
      return "requires_more_source_evidence_before_scope_decision";
    case "unresolved_placeholder_scope_blocked":
      return "excluded_from_mvp_live_proof_until_replaced_or_scoped";
  }
}

function liveProofScopeForBucket(
  bucket: BarcodeScopeFinalizationBucket,
): BarcodeScopeSuccessorLiveProofScope {
  switch (bucket) {
    case "two_store_non_live_candidate":
      return "candidate_blocked_not_live_proof_ready";
    case "partial_one_chain_needs_scope_decision":
      return "not_in_mvp_live_proof_requires_more_evidence";
    case "unresolved_placeholder_scope_blocked":
      return "excluded_from_mvp_live_proof";
  }
}

function requiredNextActionForBucket(
  bucket: BarcodeScopeFinalizationBucket,
): BarcodeScopeSuccessorRequiredNextAction {
  switch (bucket) {
    case "two_store_non_live_candidate":
      return "await_human_source_receipt_import_and_false_positive_gates";
    case "partial_one_chain_needs_scope_decision":
      return "collect_second_chain_evidence_or_future_human_scope_decision";
    case "unresolved_placeholder_scope_blocked":
      return "keep_out_of_mvp_live_proof_until_source_replacement_or_scope_decision";
  }
}

function summarizeCases(
  cases: BarcodeScopeSuccessorDecisionCase[],
): BarcodeScopeSuccessorDecisionReport["totals"] {
  return {
    barcodeCases: cases.length,
    keptBlockedCandidateCases: countByDisposition(
      cases,
      "keep_blocked_candidate_for_future_evaluator_preflight",
    ),
    requiresMoreEvidenceCases: countByDisposition(
      cases,
      "requires_more_source_evidence_before_scope_decision",
    ),
    excludedFromMvpLiveProofCases: countByDisposition(
      cases,
      "excluded_from_mvp_live_proof_until_replaced_or_scoped",
    ),
    gateClearableCases: cases.filter((goldCase) => goldCase.gateClearAllowed).length,
    aliasActivationReady: 0,
    runtimeMatchReady: 0,
    evaluatorReady: 0,
    liveProofReady: 0,
  };
}

function collectInvalidReasons(input: {
  barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
  cases: BarcodeScopeSuccessorDecisionCase[];
  totals: BarcodeScopeSuccessorDecisionReport["totals"];
  keptBlockedCandidateCaseIds: string[];
  requiresMoreEvidenceCaseIds: string[];
  excludedFromMvpLiveProofCaseIds: string[];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input.barcodeScopeFinalization, reasons);
  collectCountReasons(input, reasons);
  collectCapabilityReasons(input, reasons);
  collectCaseShapeReasons(input.cases, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  sourceReport: BarcodeScopeFinalizationHandoffReport,
  reasons: string[],
): void {
  if (sourceReport.status !== "blocked_barcode_scope_finalization_handoff") {
    reasons.push(`barcode_scope_finalization_status:${sourceReport.status}`);
  }

  if (
    sourceReport.exitPolicy.expectedCurrentState !==
    "blocked_valid_barcode_scope_finalization_handoff"
  ) {
    reasons.push(
      `barcode_scope_finalization_expected_state:${sourceReport.exitPolicy.expectedCurrentState}`,
    );
  }

  if (sourceReport.exitPolicy.exitCode !== 0) {
    reasons.push(
      `barcode_scope_finalization_exit_code:${sourceReport.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...sourceReport.exitPolicy.failureReasons.map(
      (reason) => `barcode_scope_finalization_failure:${reason}`,
    ),
  );
}

function collectCountReasons(
  input: {
    totals: BarcodeScopeSuccessorDecisionReport["totals"];
    keptBlockedCandidateCaseIds: string[];
    requiresMoreEvidenceCaseIds: string[];
    excludedFromMvpLiveProofCaseIds: string[];
  },
  reasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR;

  if (input.totals.barcodeCases !== expected.barcodeCases) {
    reasons.push(`barcode_scope_successor_case_count_drift:${input.totals.barcodeCases}`);
  }

  if (
    input.totals.keptBlockedCandidateCases !==
    expected.keptBlockedCandidateCases
  ) {
    reasons.push(
      `barcode_scope_successor_kept_blocked_count_drift:${input.totals.keptBlockedCandidateCases}`,
    );
  }

  if (
    input.totals.requiresMoreEvidenceCases !==
    expected.requiresMoreEvidenceCases
  ) {
    reasons.push(
      `barcode_scope_successor_more_evidence_count_drift:${input.totals.requiresMoreEvidenceCases}`,
    );
  }

  if (
    input.totals.excludedFromMvpLiveProofCases !==
    expected.excludedFromMvpLiveProofCases
  ) {
    reasons.push(
      `barcode_scope_successor_excluded_count_drift:${input.totals.excludedFromMvpLiveProofCases}`,
    );
  }

  if (
    !sameStringArray(
      input.keptBlockedCandidateCaseIds,
      expected.keptBlockedCandidateCaseIds,
    )
  ) {
    reasons.push(
      `barcode_scope_successor_kept_blocked_ids_drift:${input.keptBlockedCandidateCaseIds.join(",")}`,
    );
  }

  if (
    !sameStringArray(
      input.requiresMoreEvidenceCaseIds,
      expected.requiresMoreEvidenceCaseIds,
    )
  ) {
    reasons.push(
      `barcode_scope_successor_more_evidence_ids_drift:${input.requiresMoreEvidenceCaseIds.join(",")}`,
    );
  }

  if (
    !sameStringArray(
      input.excludedFromMvpLiveProofCaseIds,
      expected.excludedFromMvpLiveProofCaseIds,
    )
  ) {
    reasons.push(
      `barcode_scope_successor_excluded_ids_drift:${input.excludedFromMvpLiveProofCaseIds.join(",")}`,
    );
  }

  if (input.totals.gateClearableCases !== expected.gateClearableCases) {
    reasons.push(
      `barcode_scope_successor_gate_clearable_count_promoted:${input.totals.gateClearableCases}`,
    );
  }

  if (
    input.totals.aliasActivationReady !== expected.aliasActivationReady ||
    input.totals.runtimeMatchReady !== expected.runtimeMatchReady ||
    input.totals.evaluatorReady !== expected.evaluatorReady ||
    input.totals.liveProofReady !== expected.liveProofReady
  ) {
    reasons.push("barcode_scope_successor_capability_totals_promoted");
  }
}

function collectCapabilityReasons(
  input: {
    barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
    cases: BarcodeScopeSuccessorDecisionCase[];
  },
  reasons: string[],
): void {
  for (const [flag, value] of Object.entries(
    input.barcodeScopeFinalization.aggregateReadiness,
  )) {
    if (value !== false) {
      reasons.push(`barcode_scope_finalization_aggregate_promoted:${flag}`);
    }
  }

  for (const sourceCase of input.barcodeScopeFinalization.cases) {
    if (sourceCase.gateClearAllowed !== false) {
      reasons.push(`barcode_scope_finalization_case_gate_promoted:${sourceCase.caseId}`);
    }

    for (const [flag, value] of Object.entries(
      sourceCase.downstreamCapabilityFlags,
    )) {
      if (value !== false) {
        reasons.push(`barcode_scope_finalization_case_capability_promoted:${sourceCase.caseId}:${flag}`);
      }
    }
  }

  for (const successorCase of input.cases) {
    if (successorCase.gateClearAllowed !== false) {
      reasons.push(`barcode_scope_successor_case_gate_promoted:${successorCase.caseId}`);
    }

    for (const [flag, value] of Object.entries(
      successorCase.downstreamCapabilityFlags,
    )) {
      if (value !== false) {
        reasons.push(`barcode_scope_successor_case_capability_promoted:${successorCase.caseId}:${flag}`);
      }
    }
  }
}

function collectCaseShapeReasons(
  cases: BarcodeScopeSuccessorDecisionCase[],
  reasons: string[],
): void {
  for (const successorCase of cases) {
    const expectedDisposition = dispositionForBucket(successorCase.scopeBucket);
    const expectedLiveProofScope = liveProofScopeForBucket(successorCase.scopeBucket);
    const expectedRequiredNextAction = requiredNextActionForBucket(
      successorCase.scopeBucket,
    );

    if (successorCase.successorDisposition !== expectedDisposition) {
      reasons.push(
        `barcode_scope_successor_disposition_mismatch:${successorCase.caseId}`,
      );
    }

    if (successorCase.liveProofScope !== expectedLiveProofScope) {
      reasons.push(
        `barcode_scope_successor_live_proof_scope_mismatch:${successorCase.caseId}`,
      );
    }

    if (successorCase.requiredNextAction !== expectedRequiredNextAction) {
      reasons.push(
        `barcode_scope_successor_next_action_mismatch:${successorCase.caseId}`,
      );
    }

    if (
      successorCase.successorDisposition ===
        "excluded_from_mvp_live_proof_until_replaced_or_scoped" &&
      successorCase.resolvedSourceItemCode !== null
    ) {
      reasons.push(`barcode_scope_successor_excluded_has_code:${successorCase.caseId}`);
    }
  }
}

function collectBlockers(
  sourceReport: BarcodeScopeFinalizationHandoffReport,
  cases: BarcodeScopeSuccessorDecisionCase[],
): string[] {
  return uniqueStrings([
    "barcode_scope_successor_decision_blocked",
    "barcode_placeholders_resolved_or_scoped",
    "barcode_scope_successor_does_not_clear_gate",
    ...sourceReport.blockers.map((blocker) => `barcode_scope_finalization:${blocker}`),
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function caseIdsByDisposition(
  cases: BarcodeScopeSuccessorDecisionCase[],
  disposition: BarcodeScopeSuccessorDisposition,
): string[] {
  return cases
    .filter((goldCase) => goldCase.successorDisposition === disposition)
    .map((goldCase) => goldCase.caseId)
    .sort();
}

function countByDisposition(
  cases: BarcodeScopeSuccessorDecisionCase[],
  disposition: BarcodeScopeSuccessorDisposition,
): number {
  return cases.filter(
    (goldCase) => goldCase.successorDisposition === disposition,
  ).length;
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
