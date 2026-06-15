import type {
  BarcodeBlockerMvpRequiredNextAction,
  BarcodeBlockerMvpScopeDecisionCase,
  BarcodeBlockerMvpScopeDecisionReport,
  BarcodeBlockerMvpScopeDisposition,
  BarcodeBlockerMvpScopeUse,
  BarcodeScopeSuccessorDecisionArtifactPaths,
  BarcodeScopeSuccessorDecisionCase,
  BarcodeScopeSuccessorDecisionReport,
  BarcodeScopeSuccessorDisposition,
} from "./types";
import { STATIC_MVP_EXPECTED_BARCODE_BLOCKER_MVP_SCOPE } from "./static-readiness-contract";

const FALSE_DOWNSTREAM_FLAGS = {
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

const REPORT_BLOCKERS = [
  "barcode_blocker_mvp_scope_decision_is_static_only",
  "barcode_gate_not_clearable",
  "barcode_alias_activation_blocked",
  "runtime_matching_blocked",
  "evaluator_preflight_not_run",
  "live_proof_blocked",
] as const;

export type BarcodeBlockerMvpScopeDecisionArtifactPaths =
  BarcodeScopeSuccessorDecisionArtifactPaths;

export interface BarcodeBlockerMvpScopeDecisionInput {
  barcodeScopeSuccessorDecision: BarcodeScopeSuccessorDecisionReport;
}

export function buildBarcodeBlockerMvpScopeDecision(
  input: BarcodeBlockerMvpScopeDecisionInput,
): BarcodeBlockerMvpScopeDecisionReport {
  const cases = input.barcodeScopeSuccessorDecision.cases.map(buildMvpScopeCase);
  const blockedCandidateCaseIds = caseIdsByDisposition(
    cases,
    "keep_blocked_candidate_not_live_proof_ready",
  );
  const partialOneChainExcludedCaseIds = caseIdsByDisposition(
    cases,
    "exclude_from_mvp_live_proof_until_second_chain_evidence_or_scope_decision",
  );
  const unresolvedExcludedCaseIds = caseIdsByDisposition(
    cases,
    "exclude_from_mvp_live_proof_until_replacement_or_scope_decision",
  );
  const totals = summarizeCases(cases);
  const invalidReasons = collectInvalidReasons({
    barcodeScopeSuccessorDecision: input.barcodeScopeSuccessorDecision,
    cases,
    totals,
    blockedCandidateCaseIds,
    partialOneChainExcludedCaseIds,
    unresolvedExcludedCaseIds,
  });

  return {
    artifactKind: "db_independent_barcode_blocker_mvp_scope_decision",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_barcode_blocker_mvp_scope_decision"
        : "invalid_barcode_blocker_mvp_scope_decision",
    sourceReports: {
      barcodeScopeSuccessorStatus: input.barcodeScopeSuccessorDecision.status,
      barcodeScopeSuccessorExpectedState:
        input.barcodeScopeSuccessorDecision.exitPolicy.expectedCurrentState,
      barcodeScopeSuccessorExitCode:
        input.barcodeScopeSuccessorDecision.exitPolicy.exitCode,
      barcodeScopeSuccessorFailureReasonCount:
        input.barcodeScopeSuccessorDecision.exitPolicy.failureReasons.length,
    },
    aggregateReadiness: {
      barcodeMvpScopeRecorded: invalidReasons.length === 0,
      ...FALSE_DOWNSTREAM_FLAGS,
    },
    totals,
    blockedCandidateCaseIds,
    partialOneChainExcludedCaseIds,
    unresolvedExcludedCaseIds,
    cases,
    blockers: collectBlockers(input.barcodeScopeSuccessorDecision, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_barcode_blocker_mvp_scope_decision",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildMvpScopeCase(
  sourceCase: BarcodeScopeSuccessorDecisionCase,
): BarcodeBlockerMvpScopeDecisionCase {
  const mvpScopeDisposition = mvpScopeDispositionForSuccessor(
    sourceCase.successorDisposition,
  );

  return {
    caseId: sourceCase.caseId,
    canonicalKey: sourceCase.canonicalKey,
    placeholderSourceItemCode: sourceCase.placeholderSourceItemCode,
    resolvedSourceItemCode: sourceCase.resolvedSourceItemCode,
    successorDisposition: sourceCase.successorDisposition,
    mvpScopeDisposition,
    mvpProofUse: mvpProofUseForDisposition(mvpScopeDisposition),
    requiredNextAction: requiredNextActionForSuccessor(
      sourceCase.successorDisposition,
    ),
    gateClearAllowed: false,
    downstreamCapabilityFlags: { ...FALSE_DOWNSTREAM_FLAGS },
    blockers: uniqueStrings([
      `${mvpScopeDisposition}_blocks_current_mvp_live_proof`,
      "barcode_blocker_mvp_scope_does_not_clear_gate",
      ...sourceCase.blockers,
    ]),
  };
}

function mvpScopeDispositionForSuccessor(
  disposition: BarcodeScopeSuccessorDisposition,
): BarcodeBlockerMvpScopeDisposition {
  switch (disposition) {
    case "keep_blocked_candidate_for_future_evaluator_preflight":
      return "keep_blocked_candidate_not_live_proof_ready";
    case "requires_more_source_evidence_before_scope_decision":
      return "exclude_from_mvp_live_proof_until_second_chain_evidence_or_scope_decision";
    case "excluded_from_mvp_live_proof_until_replaced_or_scoped":
      return "exclude_from_mvp_live_proof_until_replacement_or_scope_decision";
  }
}

function mvpProofUseForDisposition(
  disposition: BarcodeBlockerMvpScopeDisposition,
): BarcodeBlockerMvpScopeUse {
  switch (disposition) {
    case "keep_blocked_candidate_not_live_proof_ready":
      return "blocked_candidate_only_not_live_proof_ready";
    case "exclude_from_mvp_live_proof_until_second_chain_evidence_or_scope_decision":
    case "exclude_from_mvp_live_proof_until_replacement_or_scope_decision":
      return "excluded_from_current_mvp_live_proof";
  }
}

function requiredNextActionForSuccessor(
  disposition: BarcodeScopeSuccessorDisposition,
): BarcodeBlockerMvpRequiredNextAction {
  switch (disposition) {
    case "keep_blocked_candidate_for_future_evaluator_preflight":
      return "await_receipt_import_false_positive_and_evaluator_preflight";
    case "requires_more_source_evidence_before_scope_decision":
      return "collect_second_chain_evidence_or_future_human_scope_decision";
    case "excluded_from_mvp_live_proof_until_replaced_or_scoped":
      return "keep_out_of_mvp_live_proof_until_source_replacement_or_scope_decision";
  }
}

function summarizeCases(
  cases: BarcodeBlockerMvpScopeDecisionCase[],
): BarcodeBlockerMvpScopeDecisionReport["totals"] {
  return {
    barcodeCases: cases.length,
    blockedCandidateCases: countByDisposition(
      cases,
      "keep_blocked_candidate_not_live_proof_ready",
    ),
    partialOneChainExcludedCases: countByDisposition(
      cases,
      "exclude_from_mvp_live_proof_until_second_chain_evidence_or_scope_decision",
    ),
    unresolvedExcludedCases: countByDisposition(
      cases,
      "exclude_from_mvp_live_proof_until_replacement_or_scope_decision",
    ),
    excludedFromCurrentMvpLiveProofCases: cases.filter(
      (barcodeCase) =>
        barcodeCase.mvpProofUse === "excluded_from_current_mvp_live_proof",
    ).length,
    mvpLiveProofIncludedCases: 0,
    gateClearableCases: cases.filter((barcodeCase) => barcodeCase.gateClearAllowed)
      .length,
    aliasActivationReady: 0,
    runtimeMatchReady: 0,
    evaluatorReady: 0,
    liveProofReady: 0,
  };
}

function collectInvalidReasons(input: {
  barcodeScopeSuccessorDecision: BarcodeScopeSuccessorDecisionReport;
  cases: BarcodeBlockerMvpScopeDecisionCase[];
  totals: BarcodeBlockerMvpScopeDecisionReport["totals"];
  blockedCandidateCaseIds: string[];
  partialOneChainExcludedCaseIds: string[];
  unresolvedExcludedCaseIds: string[];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input.barcodeScopeSuccessorDecision, reasons);
  collectCountReasons(input, reasons);
  collectCapabilityReasons(input.cases, reasons);
  collectCaseShapeReasons(input.cases, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  sourceReport: BarcodeScopeSuccessorDecisionReport,
  reasons: string[],
): void {
  if (sourceReport.status !== "blocked_barcode_scope_successor_decision") {
    reasons.push(`barcode_scope_successor_status:${sourceReport.status}`);
  }
  if (
    sourceReport.exitPolicy.expectedCurrentState !==
    "blocked_valid_barcode_scope_successor_decision"
  ) {
    reasons.push(
      `barcode_scope_successor_expected_state:${sourceReport.exitPolicy.expectedCurrentState}`,
    );
  }
  if (sourceReport.exitPolicy.exitCode !== 0) {
    reasons.push(
      `barcode_scope_successor_exit_code:${sourceReport.exitPolicy.exitCode}`,
    );
  }
  reasons.push(
    ...sourceReport.exitPolicy.failureReasons.map(
      (reason) => `barcode_scope_successor_failure:${reason}`,
    ),
  );
  if (
    sourceReport.totals.gateClearableCases !== 0 ||
    sourceReport.totals.aliasActivationReady !== 0 ||
    sourceReport.totals.runtimeMatchReady !== 0 ||
    sourceReport.totals.evaluatorReady !== 0 ||
    sourceReport.totals.liveProofReady !== 0
  ) {
    reasons.push("barcode_scope_successor_capability_totals_promoted");
  }
  collectPromotedFlags(
    sourceReport.aggregateReadiness,
    "barcodeScopeSuccessor.aggregateReadiness",
    reasons,
  );
  for (const barcodeCase of sourceReport.cases) {
    if (barcodeCase.gateClearAllowed) {
      reasons.push(`barcode_scope_successor_gate_clearable:${barcodeCase.caseId}`);
    }
    collectPromotedFlags(
      barcodeCase.downstreamCapabilityFlags,
      `barcodeScopeSuccessor.${barcodeCase.caseId}`,
      reasons,
    );
  }
}

function collectCountReasons(
  input: {
    totals: BarcodeBlockerMvpScopeDecisionReport["totals"];
    blockedCandidateCaseIds: string[];
    partialOneChainExcludedCaseIds: string[];
    unresolvedExcludedCaseIds: string[];
  },
  reasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_BARCODE_BLOCKER_MVP_SCOPE;

  if (input.totals.barcodeCases !== expected.barcodeCases) {
    reasons.push(`barcode_mvp_scope_case_count_drift:${input.totals.barcodeCases}`);
  }
  if (input.totals.blockedCandidateCases !== expected.blockedCandidateCases) {
    reasons.push(
      `barcode_mvp_scope_blocked_candidate_count_drift:${input.totals.blockedCandidateCases}`,
    );
  }
  if (
    input.totals.partialOneChainExcludedCases !==
    expected.partialOneChainExcludedCases
  ) {
    reasons.push(
      `barcode_mvp_scope_partial_excluded_count_drift:${input.totals.partialOneChainExcludedCases}`,
    );
  }
  if (input.totals.unresolvedExcludedCases !== expected.unresolvedExcludedCases) {
    reasons.push(
      `barcode_mvp_scope_unresolved_excluded_count_drift:${input.totals.unresolvedExcludedCases}`,
    );
  }
  if (
    input.totals.excludedFromCurrentMvpLiveProofCases !==
    expected.excludedFromCurrentMvpLiveProofCases
  ) {
    reasons.push(
      `barcode_mvp_scope_live_proof_excluded_count_drift:${input.totals.excludedFromCurrentMvpLiveProofCases}`,
    );
  }
  if (
    input.totals.mvpLiveProofIncludedCases !==
      expected.mvpLiveProofIncludedCases ||
    input.totals.gateClearableCases !== expected.gateClearableCases ||
    input.totals.aliasActivationReady !== expected.aliasActivationReady ||
    input.totals.runtimeMatchReady !== expected.runtimeMatchReady ||
    input.totals.evaluatorReady !== expected.evaluatorReady ||
    input.totals.liveProofReady !== expected.liveProofReady
  ) {
    reasons.push("barcode_mvp_scope_capability_totals_promoted");
  }
  if (!sameStringArray(input.blockedCandidateCaseIds, expected.blockedCandidateCaseIds)) {
    reasons.push(
      `barcode_mvp_scope_blocked_candidate_ids_drift:${input.blockedCandidateCaseIds.join(",")}`,
    );
  }
  if (
    !sameStringArray(
      input.partialOneChainExcludedCaseIds,
      expected.partialOneChainExcludedCaseIds,
    )
  ) {
    reasons.push(
      `barcode_mvp_scope_partial_excluded_ids_drift:${input.partialOneChainExcludedCaseIds.join(",")}`,
    );
  }
  if (!sameStringArray(input.unresolvedExcludedCaseIds, expected.unresolvedExcludedCaseIds)) {
    reasons.push(
      `barcode_mvp_scope_unresolved_excluded_ids_drift:${input.unresolvedExcludedCaseIds.join(",")}`,
    );
  }
}

function collectCapabilityReasons(
  cases: BarcodeBlockerMvpScopeDecisionCase[],
  reasons: string[],
): void {
  for (const barcodeCase of cases) {
    collectPromotedFlags(
      barcodeCase.downstreamCapabilityFlags,
      `barcodeBlockerMvpScope.${barcodeCase.caseId}`,
      reasons,
    );
    if (barcodeCase.gateClearAllowed) {
      reasons.push(`barcode_mvp_scope_gate_clearable:${barcodeCase.caseId}`);
    }
  }
}

function collectCaseShapeReasons(
  cases: BarcodeBlockerMvpScopeDecisionCase[],
  reasons: string[],
): void {
  for (const barcodeCase of cases) {
    if (!barcodeCase.caseId) {
      reasons.push("barcode_mvp_scope_missing_case_id");
    }
    if (
      barcodeCase.mvpScopeDisposition ===
        "keep_blocked_candidate_not_live_proof_ready" &&
      barcodeCase.mvpProofUse !== "blocked_candidate_only_not_live_proof_ready"
    ) {
      reasons.push(`barcode_mvp_scope_candidate_use:${barcodeCase.caseId}`);
    }
    if (
      barcodeCase.mvpScopeDisposition !==
        "keep_blocked_candidate_not_live_proof_ready" &&
      barcodeCase.mvpProofUse !== "excluded_from_current_mvp_live_proof"
    ) {
      reasons.push(`barcode_mvp_scope_excluded_use:${barcodeCase.caseId}`);
    }
  }
}

function collectBlockers(
  sourceReport: BarcodeScopeSuccessorDecisionReport,
  cases: BarcodeBlockerMvpScopeDecisionCase[],
): string[] {
  return uniqueStrings([
    ...REPORT_BLOCKERS,
    ...sourceReport.blockers.map((blocker) => `barcode_scope_successor:${blocker}`),
    ...cases.flatMap((barcodeCase) =>
      barcodeCase.blockers.map((blocker) => `${barcodeCase.caseId}:${blocker}`),
    ),
  ]);
}

function countByDisposition(
  cases: BarcodeBlockerMvpScopeDecisionCase[],
  disposition: BarcodeBlockerMvpScopeDisposition,
): number {
  return cases.filter((barcodeCase) => barcodeCase.mvpScopeDisposition === disposition)
    .length;
}

function caseIdsByDisposition(
  cases: BarcodeBlockerMvpScopeDecisionCase[],
  disposition: BarcodeBlockerMvpScopeDisposition,
): string[] {
  return cases
    .filter((barcodeCase) => barcodeCase.mvpScopeDisposition === disposition)
    .map((barcodeCase) => barcodeCase.caseId);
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
