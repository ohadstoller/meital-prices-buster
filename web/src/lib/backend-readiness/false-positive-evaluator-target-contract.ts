import type {
  GoldSetEvaluatorReadyGateId,
  GoldSetEvaluatorReadyGateStatus,
  GoldSetReviewDecisionContractReport,
  FalsePositiveEvaluatorTargetCase,
  FalsePositiveEvaluatorTargetContractReport,
  FalsePositiveEvaluatorTargetPolicy,
  FalsePositiveEvaluatorSafetyBucket,
} from "./types";
import type { GoldSetEvaluatorReadyGateContractReport } from "./types";

const FALSE_POSITIVE_GATE_ID: GoldSetEvaluatorReadyGateId =
  "false_positive_evaluator_target_defined";

const REQUIRED_PRECONDITIONS = [
  "human_gold_label_review_recorded",
  "source_review_decisions_recorded",
  "receipt_inputs_accepted_for_matching_demo",
  "barcode_placeholders_resolved_or_scoped",
  "import_readiness_policy_approved",
  "evaluator_execution_not_run",
  "zero_false_positive_target_reviewed_later",
] as const;

const FALSE_AGGREGATE_READINESS = {
  mayClearEvaluatorGate: false,
  mayRunEvaluator: false,
  mayAcceptAutoMatches: false,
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

const ZERO_FALSE_POSITIVE_POLICY: FalsePositiveEvaluatorTargetPolicy = {
  targetName: "zero_false_positive_mvp_static_contract",
  allowedFalsePositives: 0,
  falsePositiveRateTarget: 0,
  autoAcceptWithoutReviewAllowed: false,
  matchingExecutionAllowed: false,
  evaluatorExecutionRequired: true,
  requiresHumanGoldLabelDecisions: 52,
  requiresSourceReviewDecisions: 52,
  requiresFullGoldSetCases: 52,
  negativeSafetyCasesMustRemainUnmatched: true,
  ambiguousCasesRequireManualReview: true,
};

export interface FalsePositiveEvaluatorTargetContractInput {
  evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
  reviewDecisionContract: GoldSetReviewDecisionContractReport;
  targetPolicyOverride?: Partial<FalsePositiveEvaluatorTargetPolicy>;
}

export function buildFalsePositiveEvaluatorTargetContract(
  input: FalsePositiveEvaluatorTargetContractInput,
): FalsePositiveEvaluatorTargetContractReport {
  const targetPolicy = {
    ...ZERO_FALSE_POSITIVE_POLICY,
    ...(input.targetPolicyOverride ?? {}),
  };
  const falsePositiveGate = input.evaluatorReadyGateContract.gates.find(
    (gate) => gate.gateId === FALSE_POSITIVE_GATE_ID,
  );
  const cases = input.reviewDecisionContract.cases.map(buildTargetCase);
  const totals = {
    cases: cases.length,
    positiveAliasCases: countCases(cases, "positive_alias_after_review_required"),
    barcodePositiveCases: countCases(cases, "barcode_live_proof_blocked"),
    negativeSafetyCases: countCases(cases, "negative_safety_no_match"),
    ambiguousManualReviewCases: countCases(
      cases,
      "ambiguous_manual_review_no_auto_match",
    ),
    allowedFalsePositives: targetPolicy.allowedFalsePositives,
    falsePositiveRateTarget: targetPolicy.falsePositiveRateTarget,
    executedEvaluatorRuns: 0,
    acceptedAutoMatches: 0,
    promotionAllowed: cases.filter((goldCase) => goldCase.promotionAllowed).length,
    requiredHumanGoldLabelDecisions:
      input.reviewDecisionContract.totals.requiredHumanGoldLabelDecisions,
    recordedHumanGoldLabelDecisions:
      input.reviewDecisionContract.totals.recordedHumanGoldLabelDecisions,
    requiredSourceReviewDecisions:
      input.reviewDecisionContract.totals.requiredSourceReviewDecisions,
    recordedSourceReviewDecisions:
      input.reviewDecisionContract.totals.recordedSourceReviewDecisions,
    falsePositiveGateBlocked: falsePositiveGate?.status === "blocked" ? 1 : 0,
    falsePositiveGateSatisfied:
      falsePositiveGate && falsePositiveGate.currentEvidence.length > 0 ? 1 : 0,
  };
  const invalidReasons = collectInvalidReasons({
    ...input,
    targetPolicy,
    falsePositiveGateStatus: falsePositiveGate?.status ?? "missing",
    falsePositiveGateCurrentEvidenceCount:
      falsePositiveGate?.currentEvidence.length ?? 0,
    cases,
    totals,
  });

  return {
    artifactKind: "db_independent_false_positive_evaluator_target_contract",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_false_positive_evaluator_target_contract"
        : "invalid_false_positive_evaluator_target_contract",
    sourceReports: {
      evaluatorReadyGateContractStatus: input.evaluatorReadyGateContract.status,
      reviewDecisionContractStatus: input.reviewDecisionContract.status,
      falsePositiveGateStatus: falsePositiveGate?.status ?? "missing",
      falsePositiveGateCurrentEvidenceCount:
        falsePositiveGate?.currentEvidence.length ?? 0,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    targetPolicy,
    totals,
    cases,
    blockers: collectBlockers(cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState:
        "blocked_valid_false_positive_evaluator_target_contract",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildTargetCase(
  reviewCase: GoldSetReviewDecisionContractReport["cases"][number],
): FalsePositiveEvaluatorTargetCase {
  const safetyBucket = safetyBucketForCaseType(reviewCase.caseType);

  return {
    caseId: reviewCase.caseId,
    caseType: reviewCase.caseType,
    expectedCanonicalKey: reviewCase.expectedCanonicalKey,
    reviewQueue: reviewCase.reviewQueue,
    evaluatorBucket: reviewCase.evaluatorBucket,
    safetyBucket,
    expectedEvaluatorOutcome: expectedOutcomeForSafetyBucket(safetyBucket),
    currentEvaluatorState: "not_run",
    autoMatchAllowed: false,
    falsePositiveAllowed: false,
    promotionAllowed: false,
    requiredPreconditions: [...REQUIRED_PRECONDITIONS],
    blockers: uniqueStrings([
      "false_positive_evaluator_target_static_only",
      "evaluator_execution_not_run",
      ...REQUIRED_PRECONDITIONS,
      ...reviewCase.blockers,
    ]),
    readinessFlags: {
      targetDefinedForFutureEvaluator: false,
      mayClearEvaluatorGate: false,
      mayRunEvaluator: false,
      mayAutoAccept: false,
      mayActivateAliases: false,
      mayMatchRuntime: false,
      mayUseDatabase: false,
      mayPromoteLiveProof: false,
    },
  };
}

function safetyBucketForCaseType(
  caseType: FalsePositiveEvaluatorTargetCase["caseType"],
): FalsePositiveEvaluatorSafetyBucket {
  switch (caseType) {
    case "positive_alias":
      return "positive_alias_after_review_required";
    case "barcode_positive":
      return "barcode_live_proof_blocked";
    case "negative_near_miss":
      return "negative_safety_no_match";
    case "ambiguous_no_auto_match":
      return "ambiguous_manual_review_no_auto_match";
  }
}

function expectedOutcomeForSafetyBucket(
  safetyBucket: FalsePositiveEvaluatorSafetyBucket,
): FalsePositiveEvaluatorTargetCase["expectedEvaluatorOutcome"] {
  switch (safetyBucket) {
    case "positive_alias_after_review_required":
      return "candidate_allowed_after_review_only";
    case "barcode_live_proof_blocked":
      return "barcode_blocked_until_live_proof_scope";
    case "negative_safety_no_match":
      return "must_remain_unmatched";
    case "ambiguous_manual_review_no_auto_match":
      return "manual_review_only";
  }
}

function collectInvalidReasons(input: {
  evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
  reviewDecisionContract: GoldSetReviewDecisionContractReport;
  targetPolicy: FalsePositiveEvaluatorTargetPolicy;
  falsePositiveGateStatus: GoldSetEvaluatorReadyGateStatus | "missing";
  falsePositiveGateCurrentEvidenceCount: number;
  cases: FalsePositiveEvaluatorTargetCase[];
  totals: FalsePositiveEvaluatorTargetContractReport["totals"];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input, reasons);
  collectGateInvarianceReasons(input, reasons);
  collectCountReasons(input, reasons);
  collectPolicyReasons(input, reasons);
  collectPromotionReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  input: {
    evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
  },
  reasons: string[],
): void {
  if (
    input.evaluatorReadyGateContract.status !==
    "blocked_gold_set_evaluator_ready_gate_contract"
  ) {
    reasons.push(
      `evaluator_ready_gate_contract_status:${input.evaluatorReadyGateContract.status}`,
    );
  }

  if (input.evaluatorReadyGateContract.exitPolicy.exitCode !== 0) {
    reasons.push(
      `evaluator_ready_gate_contract_exit_code:${input.evaluatorReadyGateContract.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...input.evaluatorReadyGateContract.invalidReasons.map(
      (reason) => `evaluator_ready_gate_contract_invalid:${reason}`,
    ),
    ...input.evaluatorReadyGateContract.exitPolicy.failureReasons.map(
      (reason) => `evaluator_ready_gate_contract_failure:${reason}`,
    ),
  );

  if (
    input.reviewDecisionContract.status !==
    "blocked_gold_set_review_decision_contract"
  ) {
    reasons.push(
      `review_decision_contract_status:${input.reviewDecisionContract.status}`,
    );
  }

  if (input.reviewDecisionContract.exitPolicy.exitCode !== 0) {
    reasons.push(
      `review_decision_contract_exit_code:${input.reviewDecisionContract.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...input.reviewDecisionContract.invalidReasons.map(
      (reason) => `review_decision_contract_invalid:${reason}`,
    ),
    ...input.reviewDecisionContract.exitPolicy.failureReasons.map(
      (reason) => `review_decision_contract_failure:${reason}`,
    ),
  );
}

function collectGateInvarianceReasons(
  input: {
    falsePositiveGateStatus: GoldSetEvaluatorReadyGateStatus | "missing";
    falsePositiveGateCurrentEvidenceCount: number;
  },
  reasons: string[],
): void {
  if (input.falsePositiveGateStatus !== "blocked") {
    reasons.push(
      `false_positive_evaluator_gate_not_blocked:${input.falsePositiveGateStatus}`,
    );
  }

  if (input.falsePositiveGateCurrentEvidenceCount !== 0) {
    reasons.push(
      `false_positive_evaluator_gate_evidence_present:${input.falsePositiveGateCurrentEvidenceCount}`,
    );
  }
}

function collectCountReasons(
  input: {
    evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
    cases: FalsePositiveEvaluatorTargetCase[];
    totals: FalsePositiveEvaluatorTargetContractReport["totals"];
  },
  reasons: string[],
): void {
  const evaluatorIds = input.evaluatorReadyGateContract.cases.map(
    (goldCase) => goldCase.caseId,
  );
  const reviewIds = input.reviewDecisionContract.cases.map(
    (goldCase) => goldCase.caseId,
  );

  compareCaseIds("evaluator_gate", evaluatorIds, "review_decision", reviewIds, reasons);

  for (const [name, value, expected] of [
    ["cases", input.totals.cases, 52],
    ["positiveAliasCases", input.totals.positiveAliasCases, 30],
    ["barcodePositiveCases", input.totals.barcodePositiveCases, 8],
    ["negativeSafetyCases", input.totals.negativeSafetyCases, 12],
    ["ambiguousManualReviewCases", input.totals.ambiguousManualReviewCases, 2],
    ["requiredHumanGoldLabelDecisions", input.totals.requiredHumanGoldLabelDecisions, 52],
    ["requiredSourceReviewDecisions", input.totals.requiredSourceReviewDecisions, 52],
    ["falsePositiveGateBlocked", input.totals.falsePositiveGateBlocked, 1],
    ["falsePositiveGateSatisfied", input.totals.falsePositiveGateSatisfied, 0],
  ] as const) {
    if (value !== expected) {
      reasons.push(`false_positive_target_total_drift:${name}:${value}`);
    }
  }
}

function collectPolicyReasons(
  input: {
    targetPolicy: FalsePositiveEvaluatorTargetPolicy;
    totals: FalsePositiveEvaluatorTargetContractReport["totals"];
  },
  reasons: string[],
): void {
  const { targetPolicy } = input;

  if (targetPolicy.targetName !== "zero_false_positive_mvp_static_contract") {
    reasons.push(`false_positive_target_policy_name:${targetPolicy.targetName}`);
  }
  if (targetPolicy.allowedFalsePositives !== 0) {
    reasons.push(
      `false_positive_target_policy_allows_false_positives:${targetPolicy.allowedFalsePositives}`,
    );
  }
  if (targetPolicy.falsePositiveRateTarget !== 0) {
    reasons.push(
      `false_positive_target_policy_rate:${targetPolicy.falsePositiveRateTarget}`,
    );
  }
  if (targetPolicy.autoAcceptWithoutReviewAllowed) {
    reasons.push("false_positive_target_policy_allows_auto_accept_without_review");
  }
  if (targetPolicy.matchingExecutionAllowed) {
    reasons.push("false_positive_target_policy_allows_matching_execution");
  }
  if (!targetPolicy.evaluatorExecutionRequired) {
    reasons.push("false_positive_target_policy_missing_evaluator_execution_gate");
  }
  if (targetPolicy.requiresHumanGoldLabelDecisions !== 52) {
    reasons.push(
      `false_positive_target_policy_human_decisions:${targetPolicy.requiresHumanGoldLabelDecisions}`,
    );
  }
  if (targetPolicy.requiresSourceReviewDecisions !== 52) {
    reasons.push(
      `false_positive_target_policy_source_decisions:${targetPolicy.requiresSourceReviewDecisions}`,
    );
  }
  if (targetPolicy.requiresFullGoldSetCases !== 52) {
    reasons.push(
      `false_positive_target_policy_gold_set_cases:${targetPolicy.requiresFullGoldSetCases}`,
    );
  }
  if (!targetPolicy.negativeSafetyCasesMustRemainUnmatched) {
    reasons.push("false_positive_target_policy_negative_safety_can_match");
  }
  if (!targetPolicy.ambiguousCasesRequireManualReview) {
    reasons.push("false_positive_target_policy_ambiguous_can_auto_match");
  }

  if (
    input.totals.allowedFalsePositives !== 0 ||
    input.totals.falsePositiveRateTarget !== 0 ||
    input.totals.executedEvaluatorRuns !== 0 ||
    input.totals.acceptedAutoMatches !== 0
  ) {
    reasons.push("false_positive_target_counts_promoted");
  }
}

function collectPromotionReasons(
  input: {
    evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
    cases: FalsePositiveEvaluatorTargetCase[];
    totals: FalsePositiveEvaluatorTargetContractReport["totals"];
  },
  reasons: string[],
): void {
  collectTrueFlags(
    input.evaluatorReadyGateContract.aggregateReadiness,
    "evaluatorReadyGateContract.aggregateReadiness",
    reasons,
  );
  collectTrueFlags(
    input.reviewDecisionContract.aggregateReadiness,
    "reviewDecisionContract.aggregateReadiness",
    reasons,
  );

  if (
    input.totals.recordedHumanGoldLabelDecisions !== 0 ||
    input.totals.recordedSourceReviewDecisions !== 0 ||
    input.totals.promotionAllowed !== 0
  ) {
    reasons.push("false_positive_target_review_or_promotion_counts_present");
  }

  for (const goldCase of input.evaluatorReadyGateContract.cases) {
    if (goldCase.promotionAllowed) {
      reasons.push(`false_positive_target_evaluator_case_promoted:${goldCase.caseId}`);
    }
    collectTrueFlags(
      goldCase.readinessFlags,
      `evaluatorReadyGateContract.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
  }

  for (const goldCase of input.reviewDecisionContract.cases) {
    if (
      goldCase.promotionAllowed ||
      goldCase.currentDecisionState !== "missing"
    ) {
      reasons.push(`false_positive_target_review_case_promoted:${goldCase.caseId}`);
    }
    collectTrueFlags(
      goldCase.readinessFlags,
      `reviewDecisionContract.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
  }

  for (const goldCase of input.cases) {
    if (
      goldCase.autoMatchAllowed ||
      goldCase.falsePositiveAllowed ||
      goldCase.promotionAllowed ||
      goldCase.currentEvaluatorState !== "not_run"
    ) {
      reasons.push(`false_positive_target_case_promoted:${goldCase.caseId}`);
    }
    collectTrueFlags(
      goldCase.readinessFlags,
      `falsePositiveTarget.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
  }
}

function collectBlockers(cases: FalsePositiveEvaluatorTargetCase[]): string[] {
  return uniqueStrings([
    "false_positive_evaluator_target_static_only",
    "false_positive_evaluator_target_not_gate_satisfaction",
    "false_positive_evaluator_gate_remains_blocked",
    "human_gold_label_review_recorded",
    "source_review_decisions_recorded",
    "receipt_inputs_accepted_for_matching_demo",
    "barcode_placeholders_resolved_or_scoped",
    "import_readiness_policy_approved",
    "evaluator_execution_not_run",
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function countCases(
  cases: FalsePositiveEvaluatorTargetCase[],
  safetyBucket: FalsePositiveEvaluatorSafetyBucket,
): number {
  return cases.filter((goldCase) => goldCase.safetyBucket === safetyBucket).length;
}

function compareCaseIds(
  leftName: string,
  leftIds: string[],
  rightName: string,
  rightIds: string[],
  reasons: string[],
): void {
  const leftSet = new Set(leftIds);
  const rightSet = new Set(rightIds);
  const missingInRight = leftIds.filter((caseId) => !rightSet.has(caseId));
  const missingInLeft = rightIds.filter((caseId) => !leftSet.has(caseId));
  const duplicateLeft = duplicateIds(leftIds);
  const duplicateRight = duplicateIds(rightIds);

  if (missingInRight.length > 0) {
    reasons.push(
      `false_positive_target_case_ids_missing_in_${rightName}:${missingInRight.join(",")}`,
    );
  }

  if (missingInLeft.length > 0) {
    reasons.push(
      `false_positive_target_case_ids_missing_in_${leftName}:${missingInLeft.join(",")}`,
    );
  }

  if (duplicateLeft.length > 0) {
    reasons.push(
      `false_positive_target_duplicate_${leftName}_case_ids:${duplicateLeft.join(",")}`,
    );
  }

  if (duplicateRight.length > 0) {
    reasons.push(
      `false_positive_target_duplicate_${rightName}_case_ids:${duplicateRight.join(",")}`,
    );
  }
}

function collectTrueFlags(
  value: Record<string, unknown>,
  prefix: string,
  reasons: string[],
): void {
  for (const [key, child] of Object.entries(value)) {
    if (child === true) {
      reasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function duplicateIds(ids: readonly string[]): string[] {
  return uniqueStrings(ids.filter((caseId, index) => ids.indexOf(caseId) !== index));
}

function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}
