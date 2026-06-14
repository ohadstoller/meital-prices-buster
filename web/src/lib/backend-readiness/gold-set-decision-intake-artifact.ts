import type {
  GoldSetDecisionIntakeArtifactReport,
  GoldSetDecisionIntakeCase,
  GoldSetDecisionIntakeQueue,
  GoldSetHumanGoldLabelDecisionOutcome,
  GoldSetReviewDecisionContractReport,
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

const FALSE_AGGREGATE_READINESS = {
  mayRecordHumanDecisions: false,
  mayApproveGoldLabels: false,
  mayAcceptSourceReviewDecisions: false,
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

const REQUIRED_DISALLOWED_OUTCOMES: GoldSetSourceReviewDisallowedOutcome[] = [
  "approve_gold_label",
  "auto_accept_match",
  "activate_alias",
  "run_runtime_match",
  "seed_database",
  "promote_live_proof",
];

export interface GoldSetDecisionIntakeArtifactInput {
  reviewDecisionContract: GoldSetReviewDecisionContractReport;
  currentDecisions?: unknown;
}

export function buildGoldSetDecisionIntakeArtifact(
  input: GoldSetDecisionIntakeArtifactInput,
): GoldSetDecisionIntakeArtifactReport {
  const decisionQueues = input.reviewDecisionContract.decisionQueues.map(
    buildDecisionQueue,
  );
  const cases = input.reviewDecisionContract.cases.map(buildDecisionCase);
  const totals = {
    cases: cases.length,
    requiredHumanGoldLabelDecisions:
      input.reviewDecisionContract.totals.requiredHumanGoldLabelDecisions,
    missingHumanGoldLabelDecisions:
      input.reviewDecisionContract.totals.requiredHumanGoldLabelDecisions -
      input.reviewDecisionContract.totals.recordedHumanGoldLabelDecisions,
    recordedHumanGoldLabelDecisions:
      input.reviewDecisionContract.totals.recordedHumanGoldLabelDecisions,
    requiredSourceReviewDecisions:
      input.reviewDecisionContract.totals.requiredSourceReviewDecisions,
    missingSourceReviewDecisions:
      input.reviewDecisionContract.totals.requiredSourceReviewDecisions -
      input.reviewDecisionContract.totals.recordedSourceReviewDecisions,
    recordedSourceReviewDecisions:
      input.reviewDecisionContract.totals.recordedSourceReviewDecisions,
    acceptedHumanGoldLabelDecisions: 0,
    rejectedHumanGoldLabelDecisions: 0,
    acceptedSourceReviewDecisions: 0,
    rejectedSourceReviewDecisions: 0,
    staticEvidenceReviewable:
      input.reviewDecisionContract.totals.staticEvidenceReviewable,
    sourceEvidenceMissing: input.reviewDecisionContract.totals.sourceEvidenceMissing,
    barcodeLiveProofBlocked:
      input.reviewDecisionContract.totals.barcodeLiveProofBlocked,
    negativeSafety: input.reviewDecisionContract.totals.negativeSafety,
    ambiguousManualReview:
      input.reviewDecisionContract.totals.ambiguousManualReview,
    invalidContracts: input.reviewDecisionContract.totals.invalidContracts,
    promotionAllowed: cases.filter((goldCase) => goldCase.promotionAllowed).length,
  };
  const invalidReasons = collectInvalidReasons({
    ...input,
    decisionQueues,
    cases,
    totals,
  });

  return {
    artifactKind: "db_independent_gold_set_decision_intake_artifact",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_gold_set_decision_intake_artifact"
        : "invalid_gold_set_decision_intake_artifact",
    sourceReports: {
      reviewDecisionContractStatus: input.reviewDecisionContract.status,
      reviewDecisionContractExpectedState:
        input.reviewDecisionContract.exitPolicy.expectedCurrentState,
      reviewDecisionContractExitCode:
        input.reviewDecisionContract.exitPolicy.exitCode,
      reviewDecisionContractInvalidReasonCount:
        input.reviewDecisionContract.invalidReasons.length,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    decisionQueues,
    cases,
    blockers: collectBlockers(decisionQueues, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_gold_set_decision_intake_artifact",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildDecisionQueue(
  queue: GoldSetReviewDecisionContractReport["decisionQueues"][number],
): GoldSetDecisionIntakeQueue {
  return {
    queueId: queue.queueId,
    itemCount: queue.itemCount,
    missingHumanGoldLabelDecisions: queue.itemCount,
    missingSourceReviewDecisions: queue.itemCount,
    recordedHumanGoldLabelDecisions: 0,
    recordedSourceReviewDecisions: 0,
    allowedSourceReviewOutcomes: [...queue.allowedOutcomes],
    disallowedSourceReviewOutcomes: [...queue.disallowedOutcomes],
    blockers: uniqueStrings([
      `${queue.queueId}_decision_intake_missing`,
      ...queue.blockers,
    ]),
  };
}

function buildDecisionCase(
  goldCase: GoldSetReviewDecisionContractReport["cases"][number],
): GoldSetDecisionIntakeCase {
  return {
    caseId: goldCase.caseId,
    caseType: goldCase.caseType,
    expectedCanonicalKey: goldCase.expectedCanonicalKey,
    reviewQueue: goldCase.reviewQueue,
    evaluatorBucket: goldCase.evaluatorBucket,
    sourceEvidenceStatus: goldCase.sourceEvidenceStatus,
    barcodeAliasStatus: goldCase.barcodeAliasStatus,
    humanGoldLabelDecision: {
      state: "missing",
      currentOutcome: null,
      allowedFutureOutcomes: [...HUMAN_GOLD_LABEL_FUTURE_OUTCOMES],
      recordedBy: null,
      recordedAt: null,
      evidenceRefs: [],
      notes: null,
    },
    sourceReviewDecision: {
      state: "missing",
      currentOutcome: null,
      allowedFutureOutcomes: [...goldCase.allowedOutcomes],
      disallowedOutcomes: [...goldCase.disallowedOutcomes],
      recordedBy: null,
      recordedAt: null,
      evidenceRefs: [],
      notes: null,
    },
    approvalFlags: {
      goldLabelApproved: false,
      sourceReviewAccepted: false,
      evaluatorReady: false,
      aliasActivationAllowed: false,
      autoAcceptAllowed: false,
      runtimeMatchAllowed: false,
      liveProofAllowed: false,
    },
    promotionAllowed: false,
    blockers: uniqueStrings([
      "human_gold_label_decision_missing",
      "source_review_decision_missing",
      "decision_intake_artifact_records_no_current_decisions",
      ...goldCase.blockers,
    ]),
    readinessFlags: { ...goldCase.readinessFlags },
  };
}

function collectInvalidReasons(input: {
  reviewDecisionContract: GoldSetReviewDecisionContractReport;
  currentDecisions?: unknown;
  decisionQueues: GoldSetDecisionIntakeQueue[];
  cases: GoldSetDecisionIntakeCase[];
  totals: GoldSetDecisionIntakeArtifactReport["totals"];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input.reviewDecisionContract, reasons);
  collectDecisionPresenceReasons(input.currentDecisions, reasons);
  collectCountReasons(input, reasons);
  collectOutcomeReasons(input, reasons);
  collectPromotionReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  reviewDecisionContract: GoldSetReviewDecisionContractReport,
  reasons: string[],
): void {
  if (
    reviewDecisionContract.status !== "blocked_gold_set_review_decision_contract"
  ) {
    reasons.push(
      `review_decision_contract_status:${reviewDecisionContract.status}`,
    );
  }

  if (
    reviewDecisionContract.exitPolicy.expectedCurrentState !==
    "blocked_valid_gold_set_review_decision_contract"
  ) {
    reasons.push(
      `review_decision_contract_expected_state:${reviewDecisionContract.exitPolicy.expectedCurrentState}`,
    );
  }

  if (reviewDecisionContract.exitPolicy.exitCode !== 0) {
    reasons.push(
      `review_decision_contract_exit_code:${reviewDecisionContract.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...reviewDecisionContract.invalidReasons.map(
      (reason) => `review_decision_contract_invalid:${reason}`,
    ),
    ...reviewDecisionContract.exitPolicy.failureReasons.map(
      (reason) => `review_decision_contract_failure:${reason}`,
    ),
  );
}

function collectDecisionPresenceReasons(
  currentDecisions: unknown,
  reasons: string[],
): void {
  if (currentDecisions === undefined || currentDecisions === null) {
    return;
  }

  if (Array.isArray(currentDecisions)) {
    if (currentDecisions.length > 0) {
      reasons.push(`decision_intake_records_present:${currentDecisions.length}`);
    }

    return;
  }

  if (typeof currentDecisions === "object") {
    const keys = Object.keys(currentDecisions);

    if (keys.length > 0) {
      reasons.push(`decision_intake_records_present:${keys.length}`);
    }

    return;
  }

  reasons.push("decision_intake_records_invalid_shape");
}

function collectCountReasons(
  input: {
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
    decisionQueues: GoldSetDecisionIntakeQueue[];
    cases: GoldSetDecisionIntakeCase[];
    totals: GoldSetDecisionIntakeArtifactReport["totals"];
  },
  reasons: string[],
): void {
  if (input.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    reasons.push(`decision_intake_case_count:${input.totals.cases}`);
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
      reasons.push(`decision_intake_total_drift:${name}`);
    }
  }

  if (input.decisionQueues.length !== STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS.length) {
    reasons.push(`decision_intake_queue_count:${input.decisionQueues.length}`);
  }

  const queueItemTotal = input.decisionQueues.reduce(
    (total, queue) => total + queue.itemCount,
    0,
  );

  if (queueItemTotal !== input.cases.length) {
    reasons.push(
      `decision_intake_queue_case_total_mismatch:${queueItemTotal}:${input.cases.length}`,
    );
  }

  if (
    input.totals.requiredHumanGoldLabelDecisions !== input.cases.length ||
    input.totals.requiredSourceReviewDecisions !== input.cases.length
  ) {
    reasons.push("decision_intake_required_decision_count_mismatch");
  }

  if (
    input.totals.missingHumanGoldLabelDecisions !== input.cases.length ||
    input.totals.missingSourceReviewDecisions !== input.cases.length
  ) {
    reasons.push("decision_intake_missing_decision_count_mismatch");
  }

  if (
    input.totals.recordedHumanGoldLabelDecisions !== 0 ||
    input.totals.recordedSourceReviewDecisions !== 0 ||
    input.totals.acceptedHumanGoldLabelDecisions !== 0 ||
    input.totals.rejectedHumanGoldLabelDecisions !== 0 ||
    input.totals.acceptedSourceReviewDecisions !== 0 ||
    input.totals.rejectedSourceReviewDecisions !== 0 ||
    input.totals.promotionAllowed !== 0
  ) {
    reasons.push("decision_intake_counts_promoted");
  }

  for (const queue of input.decisionQueues) {
    if (
      queue.missingHumanGoldLabelDecisions !== queue.itemCount ||
      queue.missingSourceReviewDecisions !== queue.itemCount
    ) {
      reasons.push(`decision_intake_queue_missing_count_mismatch:${queue.queueId}`);
    }

    if (
      queue.recordedHumanGoldLabelDecisions !== 0 ||
      queue.recordedSourceReviewDecisions !== 0
    ) {
      reasons.push(`decision_intake_queue_recorded:${queue.queueId}`);
    }
  }
}

function collectOutcomeReasons(
  input: {
    decisionQueues: GoldSetDecisionIntakeQueue[];
    cases: GoldSetDecisionIntakeCase[];
  },
  reasons: string[],
): void {
  for (const queue of input.decisionQueues) {
    if (queue.itemCount > 0 && queue.disallowedSourceReviewOutcomes.length === 0) {
      reasons.push(
        `decision_intake_queue_disallowed_outcomes_missing:${queue.queueId}`,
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
      goldCase.humanGoldLabelDecision.allowedFutureOutcomes.length !==
      HUMAN_GOLD_LABEL_FUTURE_OUTCOMES.length
    ) {
      reasons.push(`decision_intake_human_outcome_count:${goldCase.caseId}`);
    }

    if (goldCase.sourceReviewDecision.allowedFutureOutcomes.length === 0) {
      reasons.push(`decision_intake_source_outcomes_missing:${goldCase.caseId}`);
    }

    if (goldCase.sourceReviewDecision.disallowedOutcomes.length === 0) {
      reasons.push(
        `decision_intake_case_disallowed_outcomes_missing:${goldCase.caseId}`,
      );
    }

    collectOutcomeLeakage(
      goldCase.caseId,
      goldCase.sourceReviewDecision.allowedFutureOutcomes,
      goldCase.sourceReviewDecision.disallowedOutcomes,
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
      reasons.push(`decision_intake_outcome_contradiction:${scope}:${outcome}`);
    }
  }

  for (const required of REQUIRED_DISALLOWED_OUTCOMES) {
    if (disallowedOutcomes.length > 0 && !disallowedOutcomes.includes(required)) {
      reasons.push(`decision_intake_disallowed_outcome_missing:${scope}:${required}`);
    }
  }
}

function collectPromotionReasons(
  input: {
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
    cases: GoldSetDecisionIntakeCase[];
  },
  reasons: string[],
): void {
  collectTrueFlags(
    input.reviewDecisionContract.aggregateReadiness,
    "reviewDecisionContract.aggregateReadiness",
    reasons,
  );

  for (const goldCase of input.reviewDecisionContract.cases) {
    if (goldCase.currentDecisionState !== "missing" || goldCase.promotionAllowed) {
      reasons.push(`decision_intake_upstream_case_promoted:${goldCase.caseId}`);
    }

    collectTrueFlags(
      goldCase.readinessFlags,
      `reviewDecisionContract.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
  }

  for (const goldCase of input.cases) {
    if (
      goldCase.humanGoldLabelDecision.state !== "missing" ||
      goldCase.sourceReviewDecision.state !== "missing" ||
      goldCase.humanGoldLabelDecision.currentOutcome !== null ||
      goldCase.sourceReviewDecision.currentOutcome !== null ||
      goldCase.promotionAllowed
    ) {
      reasons.push(`decision_intake_case_promoted:${goldCase.caseId}`);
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
  queues: GoldSetDecisionIntakeQueue[],
  cases: GoldSetDecisionIntakeCase[],
): string[] {
  return uniqueStrings([
    "gold_set_decision_intake_missing",
    "human_gold_label_decisions_missing",
    "source_review_decisions_missing",
    ...queues.flatMap((queue) => queue.blockers),
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function uniqueStrings<T extends string>(values: readonly T[]): T[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
