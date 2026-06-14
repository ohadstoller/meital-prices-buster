import type {
  GoldSetDecisionIntakeArtifactReport,
  GoldSetHumanGoldLabelDecisionOutcome,
  ReviewDecisionInputContractCase,
  ReviewDecisionInputContractQueue,
  ReviewDecisionInputContractReport,
} from "./types";
import type { GoldSetSourceReviewDisallowedOutcome } from "../product-identity";
import {
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS,
  STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS,
} from "./static-readiness-contract";

const HUMAN_GOLD_LABEL_FUTURE_OUTCOMES: GoldSetHumanGoldLabelDecisionOutcome[] =
  [
    "approve_gold_label_after_review",
    "reject_gold_label",
    "keep_review_required",
  ];

const REQUIRED_SOURCE_DISALLOWED_OUTCOMES: GoldSetSourceReviewDisallowedOutcome[] =
  [
    "approve_gold_label",
    "auto_accept_match",
    "activate_alias",
    "run_runtime_match",
    "seed_database",
    "promote_live_proof",
  ];

const INPUT_CONTRACT = {
  inputMode: "future_human_supplied_only",
  currentState: "all_rows_pending_empty",
  humanGoldLabelState: "pending",
  sourceReviewState: "pending",
  requiredEmptyFields: [
    "currentOutcome",
    "reviewerId",
    "reviewedAt",
    "evidenceRefs",
    "notes",
  ],
  forbiddenCurrentActions: [
    "approve_gold_label",
    "accept_source_review",
    "promote_evaluator_ready",
    "activate_alias",
    "run_runtime_match",
    "seed_database",
    "run_import",
    "run_ocr",
    "use_api_or_frontend",
    "change_railway",
    "promote_live_proof",
  ],
} satisfies ReviewDecisionInputContractReport["inputContract"];

const FALSE_AGGREGATE_READINESS = {
  mayRecordHumanInputs: false,
  mayApproveGoldLabels: false,
  mayAcceptSourceReviewInputs: false,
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

export interface ReviewDecisionInputContractInput {
  decisionIntake: GoldSetDecisionIntakeArtifactReport;
  currentInputs?: unknown;
}

export function buildReviewDecisionInputContract(
  input: ReviewDecisionInputContractInput,
): ReviewDecisionInputContractReport {
  const inputQueues = input.decisionIntake.decisionQueues.map(buildInputQueue);
  const cases = input.decisionIntake.cases.map(buildInputCase);
  const totals = {
    cases: cases.length,
    pendingHumanGoldLabelInputs: cases.length,
    recordedHumanGoldLabelInputs: 0,
    acceptedHumanGoldLabelInputs: 0,
    rejectedHumanGoldLabelInputs: 0,
    pendingSourceReviewInputs: cases.length,
    recordedSourceReviewInputs: 0,
    acceptedSourceReviewInputs: 0,
    rejectedSourceReviewInputs: 0,
    staticEvidenceReviewable: input.decisionIntake.totals.staticEvidenceReviewable,
    sourceEvidenceMissing: input.decisionIntake.totals.sourceEvidenceMissing,
    barcodeLiveProofBlocked: input.decisionIntake.totals.barcodeLiveProofBlocked,
    negativeSafety: input.decisionIntake.totals.negativeSafety,
    ambiguousManualReview: input.decisionIntake.totals.ambiguousManualReview,
    invalidContracts: input.decisionIntake.totals.invalidContracts,
    promotionAllowed: 0,
  };
  const invalidReasons = collectInvalidReasons({
    ...input,
    inputQueues,
    cases,
    totals,
  });

  return {
    artifactKind: "db_independent_review_decision_input_contract",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_review_decision_input_contract"
        : "invalid_review_decision_input_contract",
    sourceReports: {
      decisionIntakeStatus: input.decisionIntake.status,
      decisionIntakeExpectedState:
        input.decisionIntake.exitPolicy.expectedCurrentState,
      decisionIntakeExitCode: input.decisionIntake.exitPolicy.exitCode,
      decisionIntakeInvalidReasonCount: input.decisionIntake.invalidReasons.length,
    },
    inputContract: { ...INPUT_CONTRACT },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    inputQueues,
    cases,
    blockers: collectBlockers(inputQueues, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_review_decision_input_contract",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildInputQueue(
  queue: GoldSetDecisionIntakeArtifactReport["decisionQueues"][number],
): ReviewDecisionInputContractQueue {
  return {
    queueId: queue.queueId,
    itemCount: queue.itemCount,
    pendingHumanGoldLabelInputs: queue.itemCount,
    pendingSourceReviewInputs: queue.itemCount,
    recordedHumanGoldLabelInputs: 0,
    recordedSourceReviewInputs: 0,
    allowedHumanGoldLabelOutcomes: [...HUMAN_GOLD_LABEL_FUTURE_OUTCOMES],
    allowedSourceReviewOutcomes: [...queue.allowedSourceReviewOutcomes],
    disallowedSourceReviewOutcomes: [...queue.disallowedSourceReviewOutcomes],
    blockers: uniqueStrings([
      `${queue.queueId}_review_decision_inputs_pending`,
      ...queue.blockers,
    ]),
  };
}

function buildInputCase(
  goldCase: GoldSetDecisionIntakeArtifactReport["cases"][number],
): ReviewDecisionInputContractCase {
  return {
    caseId: goldCase.caseId,
    caseType: goldCase.caseType,
    expectedCanonicalKey: goldCase.expectedCanonicalKey,
    reviewQueue: goldCase.reviewQueue,
    evaluatorBucket: goldCase.evaluatorBucket,
    sourceEvidenceStatus: goldCase.sourceEvidenceStatus,
    barcodeAliasStatus: goldCase.barcodeAliasStatus,
    humanGoldLabelInput: {
      state: "pending",
      currentOutcome: null,
      allowedFutureOutcomes: [...goldCase.humanGoldLabelDecision.allowedFutureOutcomes],
      reviewerId: null,
      reviewedAt: null,
      evidenceRefs: [],
      notes: null,
    },
    sourceReviewInput: {
      state: "pending",
      currentOutcome: null,
      allowedFutureOutcomes: [
        ...goldCase.sourceReviewDecision.allowedFutureOutcomes,
      ],
      disallowedOutcomes: [...goldCase.sourceReviewDecision.disallowedOutcomes],
      reviewerId: null,
      reviewedAt: null,
      evidenceRefs: [],
      notes: null,
    },
    approvalFlags: { ...goldCase.approvalFlags },
    promotionAllowed: false,
    blockers: uniqueStrings([
      "human_gold_label_input_pending",
      "source_review_input_pending",
      "review_decision_input_contract_records_no_current_decisions",
      ...goldCase.blockers,
    ]),
    readinessFlags: { ...goldCase.readinessFlags },
  };
}

function collectInvalidReasons(input: {
  decisionIntake: GoldSetDecisionIntakeArtifactReport;
  currentInputs?: unknown;
  inputQueues: ReviewDecisionInputContractQueue[];
  cases: ReviewDecisionInputContractCase[];
  totals: ReviewDecisionInputContractReport["totals"];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input.decisionIntake, reasons);
  collectCurrentInputPresenceReasons(input.currentInputs, reasons);
  collectCountReasons(input, reasons);
  collectInputShapeReasons(input, reasons);
  collectPromotionReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  decisionIntake: GoldSetDecisionIntakeArtifactReport,
  reasons: string[],
): void {
  if (decisionIntake.status !== "blocked_gold_set_decision_intake_artifact") {
    reasons.push(`decision_intake_status:${decisionIntake.status}`);
  }

  if (
    decisionIntake.exitPolicy.expectedCurrentState !==
    "blocked_valid_gold_set_decision_intake_artifact"
  ) {
    reasons.push(
      `decision_intake_expected_state:${decisionIntake.exitPolicy.expectedCurrentState}`,
    );
  }

  if (decisionIntake.exitPolicy.exitCode !== 0) {
    reasons.push(`decision_intake_exit_code:${decisionIntake.exitPolicy.exitCode}`);
  }

  reasons.push(
    ...decisionIntake.invalidReasons.map(
      (reason) => `decision_intake_invalid:${reason}`,
    ),
    ...decisionIntake.exitPolicy.failureReasons.map(
      (reason) => `decision_intake_failure:${reason}`,
    ),
  );

  if (
    decisionIntake.totals.recordedHumanGoldLabelDecisions !== 0 ||
    decisionIntake.totals.recordedSourceReviewDecisions !== 0 ||
    decisionIntake.totals.acceptedHumanGoldLabelDecisions !== 0 ||
    decisionIntake.totals.acceptedSourceReviewDecisions !== 0 ||
    decisionIntake.totals.promotionAllowed !== 0
  ) {
    reasons.push("decision_intake_contains_current_decisions");
  }

  if (
    decisionIntake.totals.requiredHumanGoldLabelDecisions !==
      decisionIntake.cases.length ||
    decisionIntake.totals.requiredSourceReviewDecisions !==
      decisionIntake.cases.length
  ) {
    reasons.push("review_decision_input_upstream_required_count_mismatch");
  }

  if (
    decisionIntake.totals.missingHumanGoldLabelDecisions !==
      decisionIntake.cases.length ||
    decisionIntake.totals.missingSourceReviewDecisions !==
      decisionIntake.cases.length
  ) {
    reasons.push("review_decision_input_upstream_missing_count_mismatch");
  }

  for (const queue of decisionIntake.decisionQueues) {
    if (
      queue.missingHumanGoldLabelDecisions !== queue.itemCount ||
      queue.missingSourceReviewDecisions !== queue.itemCount
    ) {
      reasons.push(
        `review_decision_input_upstream_queue_missing_count_mismatch:${queue.queueId}`,
      );
    }

    if (
      queue.recordedHumanGoldLabelDecisions !== 0 ||
      queue.recordedSourceReviewDecisions !== 0
    ) {
      reasons.push(`decision_intake_queue_recorded:${queue.queueId}`);
    }
  }

  for (const goldCase of decisionIntake.cases) {
    if (
      goldCase.humanGoldLabelDecision.state !== "missing" ||
      goldCase.humanGoldLabelDecision.currentOutcome !== null ||
      goldCase.humanGoldLabelDecision.recordedBy !== null ||
      goldCase.humanGoldLabelDecision.recordedAt !== null ||
      goldCase.humanGoldLabelDecision.evidenceRefs.length !== 0 ||
      goldCase.humanGoldLabelDecision.notes !== null
    ) {
      reasons.push(
        `review_decision_input_upstream_human_decision_present:${goldCase.caseId}`,
      );
    }

    if (
      goldCase.sourceReviewDecision.state !== "missing" ||
      goldCase.sourceReviewDecision.currentOutcome !== null ||
      goldCase.sourceReviewDecision.recordedBy !== null ||
      goldCase.sourceReviewDecision.recordedAt !== null ||
      goldCase.sourceReviewDecision.evidenceRefs.length !== 0 ||
      goldCase.sourceReviewDecision.notes !== null
    ) {
      reasons.push(
        `review_decision_input_upstream_source_decision_present:${goldCase.caseId}`,
      );
    }
  }
}

function collectCurrentInputPresenceReasons(
  currentInputs: unknown,
  reasons: string[],
): void {
  if (currentInputs === undefined || currentInputs === null) {
    return;
  }

  if (Array.isArray(currentInputs)) {
    if (currentInputs.length > 0) {
      reasons.push(`review_decision_inputs_present:${currentInputs.length}`);
    }

    return;
  }

  if (typeof currentInputs === "object") {
    const keys = Object.keys(currentInputs);

    if (keys.length > 0) {
      reasons.push(`review_decision_inputs_present:${keys.length}`);
    }

    return;
  }

  reasons.push("review_decision_inputs_invalid_shape");
}

function collectCountReasons(
  input: {
    decisionIntake: GoldSetDecisionIntakeArtifactReport;
    inputQueues: ReviewDecisionInputContractQueue[];
    cases: ReviewDecisionInputContractCase[];
    totals: ReviewDecisionInputContractReport["totals"];
  },
  reasons: string[],
): void {
  if (input.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    reasons.push(`review_decision_input_case_count:${input.totals.cases}`);
  }

  if (
    input.decisionIntake.totals.cases !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    reasons.push(
      `review_decision_input_upstream_case_count:${input.decisionIntake.totals.cases}`,
    );
  }

  for (const [name, value, expected] of [
    [
      "staticEvidenceReviewable",
      input.totals.staticEvidenceReviewable,
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.staticEvidenceReviewable,
    ],
    [
      "sourceEvidenceMissing",
      input.totals.sourceEvidenceMissing,
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.sourceEvidenceMissing,
    ],
    [
      "barcodeLiveProofBlocked",
      input.totals.barcodeLiveProofBlocked,
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.barcodeLiveProofBlocked,
    ],
    [
      "negativeSafety",
      input.totals.negativeSafety,
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.negativeSafety,
    ],
    [
      "ambiguousManualReview",
      input.totals.ambiguousManualReview,
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.ambiguousManualReview,
    ],
    [
      "invalidContracts",
      input.totals.invalidContracts,
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.invalidContracts,
    ],
  ] as const) {
    if (value !== expected) {
      reasons.push(`review_decision_input_total_drift:${name}`);
    }
  }

  const queueIds = input.inputQueues.map((queue) => queue.queueId);

  if (queueIds.join(",") !== STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS.join(",")) {
    reasons.push(`review_decision_input_queue_order:${queueIds.join(",")}`);
  }

  const queueItemTotal = input.inputQueues.reduce(
    (total, queue) => total + queue.itemCount,
    0,
  );

  if (queueItemTotal !== input.cases.length) {
    reasons.push(
      `review_decision_input_queue_case_total_mismatch:${queueItemTotal}:${input.cases.length}`,
    );
  }

  if (
    input.totals.pendingHumanGoldLabelInputs !== input.cases.length ||
    input.totals.pendingSourceReviewInputs !== input.cases.length
  ) {
    reasons.push("review_decision_input_pending_count_mismatch");
  }

  if (
    input.totals.recordedHumanGoldLabelInputs !== 0 ||
    input.totals.acceptedHumanGoldLabelInputs !== 0 ||
    input.totals.rejectedHumanGoldLabelInputs !== 0 ||
    input.totals.recordedSourceReviewInputs !== 0 ||
    input.totals.acceptedSourceReviewInputs !== 0 ||
    input.totals.rejectedSourceReviewInputs !== 0 ||
    input.totals.promotionAllowed !== 0
  ) {
    reasons.push("review_decision_input_counts_promoted");
  }

  for (const queue of input.inputQueues) {
    if (
      queue.pendingHumanGoldLabelInputs !== queue.itemCount ||
      queue.pendingSourceReviewInputs !== queue.itemCount
    ) {
      reasons.push(
        `review_decision_input_queue_pending_count_mismatch:${queue.queueId}`,
      );
    }

    if (
      queue.recordedHumanGoldLabelInputs !== 0 ||
      queue.recordedSourceReviewInputs !== 0
    ) {
      reasons.push(`review_decision_input_queue_recorded:${queue.queueId}`);
    }
  }
}

function collectInputShapeReasons(
  input: {
    inputQueues: ReviewDecisionInputContractQueue[];
    cases: ReviewDecisionInputContractCase[];
  },
  reasons: string[],
): void {
  for (const queue of input.inputQueues) {
    if (queue.allowedHumanGoldLabelOutcomes.length !== 3) {
      reasons.push(
        `review_decision_input_queue_human_outcomes:${queue.queueId}`,
      );
    }

    if (queue.itemCount > 0 && queue.allowedSourceReviewOutcomes.length === 0) {
      reasons.push(
        `review_decision_input_queue_source_outcomes_missing:${queue.queueId}`,
      );
    }

    if (queue.itemCount > 0 && queue.disallowedSourceReviewOutcomes.length === 0) {
      reasons.push(
        `review_decision_input_queue_disallowed_outcomes_missing:${queue.queueId}`,
      );
    }

    collectOutcomeLeakage(
      queue.queueId,
      queue.allowedSourceReviewOutcomes,
      queue.disallowedSourceReviewOutcomes,
      reasons,
    );
  }

  for (const goldCase of input.cases) {
    if (
      goldCase.humanGoldLabelInput.state !== "pending" ||
      goldCase.humanGoldLabelInput.currentOutcome !== null ||
      goldCase.humanGoldLabelInput.reviewerId !== null ||
      goldCase.humanGoldLabelInput.reviewedAt !== null ||
      goldCase.humanGoldLabelInput.evidenceRefs.length !== 0 ||
      goldCase.humanGoldLabelInput.notes !== null
    ) {
      reasons.push(
        `review_decision_input_human_not_pending_empty:${goldCase.caseId}`,
      );
    }

    if (
      goldCase.sourceReviewInput.state !== "pending" ||
      goldCase.sourceReviewInput.currentOutcome !== null ||
      goldCase.sourceReviewInput.reviewerId !== null ||
      goldCase.sourceReviewInput.reviewedAt !== null ||
      goldCase.sourceReviewInput.evidenceRefs.length !== 0 ||
      goldCase.sourceReviewInput.notes !== null
    ) {
      reasons.push(
        `review_decision_input_source_not_pending_empty:${goldCase.caseId}`,
      );
    }

    if (goldCase.humanGoldLabelInput.allowedFutureOutcomes.length !== 3) {
      reasons.push(`review_decision_input_human_outcomes:${goldCase.caseId}`);
    }

    if (goldCase.sourceReviewInput.allowedFutureOutcomes.length === 0) {
      reasons.push(
        `review_decision_input_source_outcomes_missing:${goldCase.caseId}`,
      );
    }

    if (goldCase.sourceReviewInput.disallowedOutcomes.length === 0) {
      reasons.push(
        `review_decision_input_case_disallowed_outcomes_missing:${goldCase.caseId}`,
      );
    }

    collectOutcomeLeakage(
      goldCase.caseId,
      goldCase.sourceReviewInput.allowedFutureOutcomes,
      goldCase.sourceReviewInput.disallowedOutcomes,
      reasons,
    );
  }
}

function collectOutcomeLeakage(
  scope: string,
  allowedOutcomes: readonly string[],
  disallowedOutcomes: readonly string[],
  reasons: string[],
): void {
  for (const outcome of allowedOutcomes) {
    if (disallowedOutcomes.includes(outcome)) {
      reasons.push(`review_decision_input_outcome_contradiction:${scope}:${outcome}`);
    }
  }

  for (const required of REQUIRED_SOURCE_DISALLOWED_OUTCOMES) {
    if (disallowedOutcomes.length > 0 && !disallowedOutcomes.includes(required)) {
      reasons.push(
        `review_decision_input_disallowed_outcome_missing:${scope}:${required}`,
      );
    }
  }
}

function collectPromotionReasons(
  input: {
    decisionIntake: GoldSetDecisionIntakeArtifactReport;
    cases: ReviewDecisionInputContractCase[];
  },
  reasons: string[],
): void {
  collectTrueFlags(
    input.decisionIntake.aggregateReadiness,
    "decisionIntake.aggregateReadiness",
    reasons,
  );

  for (const goldCase of input.decisionIntake.cases) {
    if (goldCase.promotionAllowed) {
      reasons.push(
        `review_decision_input_upstream_case_promoted:${goldCase.caseId}`,
      );
    }

    collectTrueFlags(
      goldCase.approvalFlags,
      `decisionIntake.cases.${goldCase.caseId}.approvalFlags`,
      reasons,
    );
    collectTrueFlags(
      goldCase.readinessFlags,
      `decisionIntake.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
  }

  for (const goldCase of input.cases) {
    if (goldCase.promotionAllowed) {
      reasons.push(`review_decision_input_case_promoted:${goldCase.caseId}`);
    }

    collectTrueFlags(
      goldCase.approvalFlags,
      `reviewDecisionInput.cases.${goldCase.caseId}.approvalFlags`,
      reasons,
    );
    collectTrueFlags(
      goldCase.readinessFlags,
      `reviewDecisionInput.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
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

function collectBlockers(
  queues: ReviewDecisionInputContractQueue[],
  cases: ReviewDecisionInputContractCase[],
): string[] {
  return uniqueStrings([
    "review_decision_inputs_pending",
    "human_gold_label_input_rows_pending",
    "source_review_input_rows_pending",
    ...queues.flatMap((queue) => queue.blockers),
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}
