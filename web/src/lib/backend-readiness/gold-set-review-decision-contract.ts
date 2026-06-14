import type {
  GoldSetReviewQueueId,
  GoldSetSourceReviewDisallowedOutcome,
  GoldSetSourceReviewPacket,
  GoldSetSourceReviewQueueItem,
} from "../product-identity";
import type {
  GoldSetEvaluatorReadyGateContractReport,
  GoldSetReviewDecisionContractCase,
  GoldSetReviewDecisionContractQueue,
  GoldSetReviewDecisionContractReport,
} from "./types";
import {
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS,
  STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS,
} from "./static-readiness-contract";

const REQUIRED_DISALLOWED_OUTCOMES: GoldSetSourceReviewDisallowedOutcome[] = [
  "approve_gold_label",
  "auto_accept_match",
  "activate_alias",
  "run_runtime_match",
  "seed_database",
  "promote_live_proof",
];

const FALSE_AGGREGATE_READINESS = {
  mayRecordHumanDecisions: false,
  mayApproveGoldLabels: false,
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

export interface GoldSetReviewDecisionContractInput {
  sourceReviewPacket: GoldSetSourceReviewPacket;
  evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
  currentDecisions?: unknown;
}

type SourceReviewAssignment = {
  queueId: GoldSetReviewQueueId;
  item: GoldSetSourceReviewQueueItem;
};

export function buildGoldSetReviewDecisionContract(
  input: GoldSetReviewDecisionContractInput,
): GoldSetReviewDecisionContractReport {
  const sourceAssignments = buildSourceAssignments(input.sourceReviewPacket);
  const cases = input.evaluatorReadyGateContract.cases.map((gateCase) =>
    buildDecisionCase(gateCase, sourceAssignments.get(gateCase.caseId)),
  );
  const decisionQueues = buildDecisionQueues(input.sourceReviewPacket);
  const totals = {
    cases: cases.length,
    requiredHumanGoldLabelDecisions: cases.length,
    recordedHumanGoldLabelDecisions: 0,
    requiredSourceReviewDecisions: cases.length,
    recordedSourceReviewDecisions: 0,
    staticEvidenceReviewable:
      input.sourceReviewPacket.totals.staticEvidenceReviewable,
    sourceEvidenceMissing: input.sourceReviewPacket.totals.sourceEvidenceMissing,
    barcodeLiveProofBlocked:
      input.sourceReviewPacket.totals.barcodeLiveProofBlocked,
    negativeSafety: input.sourceReviewPacket.totals.negativeSafety,
    ambiguousManualReview: input.sourceReviewPacket.totals.ambiguousManualReview,
    invalidContracts: input.sourceReviewPacket.totals.invalidContracts,
    promotionAllowed: cases.filter((goldCase) => goldCase.promotionAllowed).length,
  };
  const invalidReasons = collectInvalidReasons({
    ...input,
    sourceAssignments,
    decisionQueues,
    cases,
    totals,
  });

  return {
    artifactKind: "db_independent_gold_set_review_decision_contract",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_gold_set_review_decision_contract"
        : "invalid_gold_set_review_decision_contract",
    sourceReports: {
      sourceReviewPacketStatus: input.sourceReviewPacket.status,
      evaluatorReadyGateContractStatus: input.evaluatorReadyGateContract.status,
      evaluatorGateBlockedCount:
        input.evaluatorReadyGateContract.totals.gatesBlocked,
      evaluatorGateInvalidCount:
        input.evaluatorReadyGateContract.totals.gatesInvalid,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    decisionQueues,
    cases,
    blockers: collectBlockers(decisionQueues, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_gold_set_review_decision_contract",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildDecisionQueues(
  sourceReviewPacket: GoldSetSourceReviewPacket,
): GoldSetReviewDecisionContractQueue[] {
  return STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS.map((queueId) => {
    const items = sourceReviewPacket.queues[queueId];

    return {
      queueId,
      itemCount: items.length,
      requiredDecisionState: "missing",
      allowedOutcomes: uniqueStrings(
        items.flatMap((item) => item.reviewPrompt.allowedOutcomes),
      ),
      disallowedOutcomes: uniqueStrings(
        items.flatMap((item) => item.reviewPrompt.disallowedOutcomes),
      ),
      blockers: uniqueStrings([
        `${queueId}_review_decisions_missing`,
        ...items.flatMap((item) => item.blockers),
      ]),
    };
  });
}

function buildDecisionCase(
  gateCase: GoldSetEvaluatorReadyGateContractReport["cases"][number],
  sourceAssignment: SourceReviewAssignment | undefined,
): GoldSetReviewDecisionContractCase {
  const sourceItem = sourceAssignment?.item;

  return {
    caseId: gateCase.caseId,
    caseType: gateCase.caseType,
    expectedCanonicalKey: gateCase.expectedCanonicalKey,
    reviewQueue: sourceAssignment?.queueId ?? "missing_from_source_review_packet",
    evaluatorBucket: gateCase.evaluatorBucket,
    sourceEvidenceStatus: gateCase.sourceEvidenceStatus,
    barcodeAliasStatus: gateCase.barcodeAliasStatus,
    requiredDecisionState: "missing",
    currentDecisionState: "missing",
    allowedOutcomes: sourceItem ? [...sourceItem.reviewPrompt.allowedOutcomes] : [],
    disallowedOutcomes: sourceItem
      ? [...sourceItem.reviewPrompt.disallowedOutcomes]
      : [],
    requiredGates: [...gateCase.requiredGates],
    promotionAllowed: false,
    blockers: uniqueStrings([
      "human_gold_label_decision_missing",
      "source_review_decision_missing",
      ...gateCase.blockers,
      ...(sourceItem?.blockers ?? ["source_review_case_missing"]),
    ]),
    readinessFlags: { ...gateCase.readinessFlags },
  };
}

function collectInvalidReasons(input: {
  sourceReviewPacket: GoldSetSourceReviewPacket;
  evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
  currentDecisions?: unknown;
  sourceAssignments: Map<string, SourceReviewAssignment>;
  decisionQueues: GoldSetReviewDecisionContractQueue[];
  cases: GoldSetReviewDecisionContractCase[];
  totals: GoldSetReviewDecisionContractReport["totals"];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamInvalidReasons(input, reasons);
  collectCountAndCoherenceReasons(input, reasons);
  collectOutcomeReasons(input, reasons);
  collectDecisionPresenceReasons(input.currentDecisions, reasons);
  collectPromotionReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamInvalidReasons(
  input: {
    sourceReviewPacket: GoldSetSourceReviewPacket;
    evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
  },
  reasons: string[],
): void {
  if (input.sourceReviewPacket.status !== "blocked_gold_set_source_review_packet") {
    reasons.push(`source_review_packet_status:${input.sourceReviewPacket.status}`);
  }

  if (
    input.sourceReviewPacket.exitPolicy.expectedCurrentState !==
    "blocked_valid_gold_set_source_review_packet"
  ) {
    reasons.push(
      `source_review_packet_expected_state:${input.sourceReviewPacket.exitPolicy.expectedCurrentState}`,
    );
  }

  if (input.sourceReviewPacket.exitPolicy.exitCode !== 0) {
    reasons.push(
      `source_review_packet_exit_code:${input.sourceReviewPacket.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...input.sourceReviewPacket.exitPolicy.failureReasons.map(
      (reason) => `source_review_packet_failure:${reason}`,
    ),
  );

  if (
    input.evaluatorReadyGateContract.status !==
    "blocked_gold_set_evaluator_ready_gate_contract"
  ) {
    reasons.push(
      `evaluator_ready_gate_contract_status:${input.evaluatorReadyGateContract.status}`,
    );
  }

  if (
    input.evaluatorReadyGateContract.exitPolicy.expectedCurrentState !==
    "blocked_valid_gold_set_evaluator_ready_gate_contract"
  ) {
    reasons.push(
      `evaluator_ready_gate_contract_expected_state:${input.evaluatorReadyGateContract.exitPolicy.expectedCurrentState}`,
    );
  }

  if (input.evaluatorReadyGateContract.exitPolicy.exitCode !== 0) {
    reasons.push(
      `evaluator_ready_gate_contract_exit_code:${input.evaluatorReadyGateContract.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...input.evaluatorReadyGateContract.exitPolicy.failureReasons.map(
      (reason) => `evaluator_ready_gate_contract_failure:${reason}`,
    ),
  );
  reasons.push(
    ...input.evaluatorReadyGateContract.invalidReasons.map(
      (reason) => `evaluator_ready_gate_contract_invalid:${reason}`,
    ),
  );
}

function collectCountAndCoherenceReasons(
  input: {
    sourceReviewPacket: GoldSetSourceReviewPacket;
    evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
    sourceAssignments: Map<string, SourceReviewAssignment>;
    decisionQueues: GoldSetReviewDecisionContractQueue[];
    cases: GoldSetReviewDecisionContractCase[];
    totals: GoldSetReviewDecisionContractReport["totals"];
  },
  reasons: string[],
): void {
  const sourceIds = sourceReviewCaseIds(input.sourceReviewPacket);
  const gateIds = input.evaluatorReadyGateContract.cases.map((goldCase) => goldCase.caseId);

  if (input.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    reasons.push(`review_decision_case_count:${input.totals.cases}`);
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
      reasons.push(`review_decision_total_drift:${name}`);
    }
  }

  compareCaseIds("source_review", sourceIds, "evaluator_gate", gateIds, reasons);

  for (const gateCase of input.evaluatorReadyGateContract.cases) {
    const assignment = input.sourceAssignments.get(gateCase.caseId);

    if (!assignment) {
      reasons.push(`review_decision_source_case_missing:${gateCase.caseId}`);
      continue;
    }

    if (gateCase.reviewQueue !== assignment.queueId) {
      reasons.push(
        `review_decision_queue_mismatch:${gateCase.caseId}:gate_${gateCase.reviewQueue}:source_${assignment.queueId}`,
      );
    }
  }

  if (input.decisionQueues.length !== STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS.length) {
    reasons.push(`review_decision_queue_count:${input.decisionQueues.length}`);
  }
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
      `review_decision_case_ids_missing_in_${rightName}:${missingInRight.join(",")}`,
    );
  }

  if (missingInLeft.length > 0) {
    reasons.push(
      `review_decision_case_ids_missing_in_${leftName}:${missingInLeft.join(",")}`,
    );
  }

  if (duplicateLeft.length > 0) {
    reasons.push(`review_decision_duplicate_${leftName}_case_ids:${duplicateLeft.join(",")}`);
  }

  if (duplicateRight.length > 0) {
    reasons.push(`review_decision_duplicate_${rightName}_case_ids:${duplicateRight.join(",")}`);
  }
}

function collectOutcomeReasons(
  input: {
    sourceReviewPacket: GoldSetSourceReviewPacket;
    decisionQueues: GoldSetReviewDecisionContractQueue[];
    cases: GoldSetReviewDecisionContractCase[];
  },
  reasons: string[],
): void {
  const decisionCaseById = new Map(input.cases.map((goldCase) => [goldCase.caseId, goldCase]));

  for (const queueId of STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS) {
    for (const sourceItem of input.sourceReviewPacket.queues[queueId]) {
      const decisionCase = decisionCaseById.get(sourceItem.caseId);

      if (!decisionCase) {
        continue;
      }

      compareStringSets(
        sourceItem.reviewPrompt.allowedOutcomes,
        decisionCase.allowedOutcomes,
        `review_decision_allowed_outcome_drift:${sourceItem.caseId}`,
        reasons,
      );
      compareStringSets(
        sourceItem.reviewPrompt.disallowedOutcomes,
        decisionCase.disallowedOutcomes,
        `review_decision_disallowed_outcome_drift:${sourceItem.caseId}`,
        reasons,
      );
      collectOutcomeLeakage(
        sourceItem.caseId,
        sourceItem.reviewPrompt.allowedOutcomes,
        sourceItem.reviewPrompt.disallowedOutcomes,
        reasons,
      );
    }
  }

  for (const queue of input.decisionQueues) {
    collectOutcomeLeakage(
      queue.queueId,
      queue.allowedOutcomes,
      queue.disallowedOutcomes,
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
    if (
      disallowedOutcomes.includes(outcome) ||
      REQUIRED_DISALLOWED_OUTCOMES.includes(outcome as GoldSetSourceReviewDisallowedOutcome)
    ) {
      reasons.push(`review_decision_disallowed_outcome_allowed:${scope}:${outcome}`);
    }
  }

  for (const required of REQUIRED_DISALLOWED_OUTCOMES) {
    if (disallowedOutcomes.length > 0 && !disallowedOutcomes.includes(required)) {
      reasons.push(`review_decision_disallowed_outcome_missing:${scope}:${required}`);
    }
  }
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
      reasons.push(`review_decision_records_present:${currentDecisions.length}`);
    }

    return;
  }

  if (typeof currentDecisions === "object") {
    const keys = Object.keys(currentDecisions);

    if (keys.length > 0) {
      reasons.push(`review_decision_records_present:${keys.length}`);
    }

    return;
  }

  reasons.push("review_decision_records_invalid_shape");
}

function collectPromotionReasons(
  input: {
    sourceReviewPacket: GoldSetSourceReviewPacket;
    evaluatorReadyGateContract: GoldSetEvaluatorReadyGateContractReport;
    cases: GoldSetReviewDecisionContractCase[];
    totals: GoldSetReviewDecisionContractReport["totals"];
  },
  reasons: string[],
): void {
  collectTrueFlags(
    input.sourceReviewPacket.invariants,
    "sourceReviewPacket.invariants",
    reasons,
  );
  collectTrueFlags(
    input.evaluatorReadyGateContract.aggregateReadiness,
    "evaluatorReadyGateContract.aggregateReadiness",
    reasons,
  );

  if (
    input.totals.recordedHumanGoldLabelDecisions !== 0 ||
    input.totals.recordedSourceReviewDecisions !== 0 ||
    input.totals.promotionAllowed !== 0
  ) {
    reasons.push("review_decision_counts_promoted");
  }

  for (const goldCase of input.evaluatorReadyGateContract.cases) {
    if (goldCase.promotionAllowed) {
      reasons.push(`review_decision_gate_case_promoted:${goldCase.caseId}`);
    }
  }

  for (const goldCase of input.cases) {
    if (goldCase.promotionAllowed || goldCase.currentDecisionState !== "missing") {
      reasons.push(`review_decision_case_promoted:${goldCase.caseId}`);
    }

    collectTrueFlags(
      goldCase.readinessFlags,
      `reviewDecisionContract.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
  }
}

function buildSourceAssignments(
  packet: GoldSetSourceReviewPacket,
): Map<string, SourceReviewAssignment> {
  const assignments = new Map<string, SourceReviewAssignment>();

  for (const queueId of STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS) {
    for (const item of packet.queues[queueId]) {
      assignments.set(item.caseId, { queueId, item });
    }
  }

  return assignments;
}

function sourceReviewCaseIds(packet: GoldSetSourceReviewPacket): string[] {
  return STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS.flatMap((queueId) =>
    packet.queues[queueId].map((item) => item.caseId),
  );
}

function compareStringSets(
  expected: readonly string[],
  actual: readonly string[],
  reasonPrefix: string,
  reasons: string[],
): void {
  const missing = expected.filter((value) => !actual.includes(value));
  const extra = actual.filter((value) => !expected.includes(value));

  if (missing.length > 0) {
    reasons.push(`${reasonPrefix}:missing_${missing.join(",")}`);
  }

  if (extra.length > 0) {
    reasons.push(`${reasonPrefix}:extra_${extra.join(",")}`);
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

function collectBlockers(
  queues: GoldSetReviewDecisionContractQueue[],
  cases: GoldSetReviewDecisionContractCase[],
): string[] {
  return uniqueStrings([
    "gold_set_review_decisions_missing",
    "human_gold_label_review_recorded",
    "source_review_decisions_recorded",
    ...queues.flatMap((queue) => queue.blockers),
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function uniqueStrings<T extends string>(values: readonly T[]): T[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
