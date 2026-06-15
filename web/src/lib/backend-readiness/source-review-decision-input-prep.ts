import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  type GoldSetReviewQueueId,
  type GoldSetSourceReviewDisallowedOutcome,
  type GoldSetSourceReviewPacket,
  type GoldSetSourceReviewQueueItem,
} from "../product-identity";
import { loadGoldSetArtifact } from "../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../product-identity/source-of-truth-artifact-node";
import { buildGoldSetEvaluatorReadyGateContract } from "./gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "./gold-set-review-decision-contract";
import { buildHumanGoldSetReviewIntakeReport } from "./human-gold-set-review-intake";
import { buildReceiptInputContractReadinessReport } from "./receipt-input-contract-report";
import {
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS,
  STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW,
  STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS,
} from "./static-readiness-contract";
import type {
  GoldSetReviewDecisionContractReport,
  HumanGoldSetReviewIntakeReport,
  SourceReviewDecisionInputPrepArtifactPaths,
  SourceReviewDecisionInputPrepCase,
  SourceReviewDecisionInputPrepQueue,
  SourceReviewDecisionInputPrepReport,
} from "./types";

const REQUIRED_DISALLOWED_OUTCOMES: GoldSetSourceReviewDisallowedOutcome[] = [
  "approve_gold_label",
  "auto_accept_match",
  "activate_alias",
  "run_runtime_match",
  "seed_database",
  "promote_live_proof",
];

const FALSE_AGGREGATE_READINESS = {
  mayRecordSourceReviewDecisions: false,
  mayAcceptSourceReviewDecisions: false,
  mayTreatAsSourceEvidence: false,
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

const FALSE_APPROVAL_FLAGS = {
  sourceReviewAccepted: false,
  evaluatorReady: false,
  aliasActivationAllowed: false,
  autoAcceptAllowed: false,
  runtimeMatchAllowed: false,
  liveProofAllowed: false,
} as const;

const REPORT_BLOCKERS = [
  "source_review_decisions_pending",
  "source_review_input_prep_records_no_decisions",
  "human_gold_label_review_is_context_only",
  "receipt_inputs_missing",
  "selected_product_source_evidence_gap_open",
  "barcode_scope_successor_blocked",
  "import_policy_missing",
  "false_positive_evaluator_not_run",
  "do_not_activate_aliases_from_source_review_prep",
] as const;

type SourceReviewAssignment = {
  queueId: GoldSetReviewQueueId;
  item: GoldSetSourceReviewQueueItem;
};

export interface SourceReviewDecisionInputPrepInput {
  sourceReviewPacket: GoldSetSourceReviewPacket;
  reviewDecisionContract: GoldSetReviewDecisionContractReport;
  humanGoldSetReviewIntake: HumanGoldSetReviewIntakeReport;
  currentSourceReviewDecisions?: unknown;
}

export function buildSourceReviewDecisionInputPrepReport(
  paths: SourceReviewDecisionInputPrepArtifactPaths = {},
): SourceReviewDecisionInputPrepReport {
  const goldSet = loadGoldSetArtifact(paths.goldSetPath);
  const sourceArtifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: paths.fixturePath,
    mappingContractPath: paths.mappingContractPath,
  });
  const sourceOfTruthIndex = buildStaticSourceOfTruthIndex(sourceArtifacts);
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(staticCoverageReport),
    sourceOfTruthIndex,
  );
  const receiptInputContract = buildReceiptInputContractReadinessReport({
    manifestPath: paths.manifestPath,
    surrogatesPath: paths.surrogatesPath,
    receiptLineFixturesPath: paths.receiptLineFixturesPath,
    sourceResolutionEvidencePath: paths.sourceResolutionEvidencePath,
    sourceResolutionSchemaPath: paths.sourceResolutionSchemaPath,
  });
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceOfTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract,
  });
  const reviewDecisionContract = buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
  const humanGoldSetReviewIntake = buildHumanGoldSetReviewIntakeReport({
    goldSetPath: paths.goldSetPath,
    humanReviewPath: paths.humanReviewPath,
  });

  return buildSourceReviewDecisionInputPrepReportFromReports({
    sourceReviewPacket,
    reviewDecisionContract,
    humanGoldSetReviewIntake,
  });
}

export function buildSourceReviewDecisionInputPrepReportFromReports(
  input: SourceReviewDecisionInputPrepInput,
): SourceReviewDecisionInputPrepReport {
  const sourceAssignments = buildSourceAssignments(input.sourceReviewPacket);
  const humanLabelsById = new Map(
    input.humanGoldSetReviewIntake.cases.map((goldCase) => [
      goldCase.caseId,
      goldCase,
    ]),
  );
  const queues = input.reviewDecisionContract.decisionQueues.map(buildPrepQueue);
  const cases = input.reviewDecisionContract.cases.map((goldCase) =>
    buildPrepCase({
      goldCase,
      sourceAssignment: sourceAssignments.get(goldCase.caseId),
      humanLabel: humanLabelsById.get(goldCase.caseId),
    }),
  );
  const totals = buildTotals(input.reviewDecisionContract, cases);
  const invalidReasons = collectInvalidReasons({
    ...input,
    sourceAssignments,
    humanLabelsById,
    queues,
    cases,
    totals,
  });

  return {
    artifactKind: "db_independent_source_review_decision_input_prep",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_source_review_decision_input_prep"
        : "invalid_source_review_decision_input_prep",
    sourceReports: {
      sourceReviewPacketStatus: input.sourceReviewPacket.status,
      reviewDecisionContractStatus: input.reviewDecisionContract.status,
      humanGoldSetReviewIntakeStatus: input.humanGoldSetReviewIntake.status,
      humanGoldSetReviewRecordedLabels:
        input.humanGoldSetReviewIntake.totals.recordedHumanGoldLabelDecisions,
      humanGoldSetReviewRecordedSourceReviews:
        input.humanGoldSetReviewIntake.totals.recordedSourceReviewDecisions,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    queues,
    cases,
    blockers: [...REPORT_BLOCKERS],
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_source_review_decision_input_prep",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildPrepQueue(
  queue: GoldSetReviewDecisionContractReport["decisionQueues"][number],
): SourceReviewDecisionInputPrepQueue {
  return {
    queueId: queue.queueId,
    itemCount: queue.itemCount,
    pendingSourceReviewDecisions: queue.itemCount,
    recordedSourceReviewDecisions: 0,
    allowedSourceReviewOutcomes: [...queue.allowedOutcomes],
    disallowedSourceReviewOutcomes: [...queue.disallowedOutcomes],
    blockers: uniqueStrings([
      ...(queue.itemCount > 0
        ? [`${queue.queueId}_source_review_input_pending`]
        : []),
      ...queue.blockers,
    ]),
  };
}

function buildPrepCase(input: {
  goldCase: GoldSetReviewDecisionContractReport["cases"][number];
  sourceAssignment: SourceReviewAssignment | undefined;
  humanLabel: HumanGoldSetReviewIntakeReport["cases"][number] | undefined;
}): SourceReviewDecisionInputPrepCase {
  const sourceItem = input.sourceAssignment?.item;

  return {
    caseId: input.goldCase.caseId,
    caseType: input.goldCase.caseType,
    expectedCanonicalKey: input.goldCase.expectedCanonicalKey,
    reviewQueue: input.goldCase.reviewQueue,
    evaluatorBucket: input.goldCase.evaluatorBucket,
    sourceEvidenceStatus: input.goldCase.sourceEvidenceStatus,
    barcodeAliasStatus: input.goldCase.barcodeAliasStatus,
    humanGoldLabelDecision: input.humanLabel?.humanDecision ?? null,
    humanGoldLabelRecorded: input.humanLabel?.humanGoldLabelRecorded ?? false,
    sourceReviewPrompt: {
      reviewMode: "manual_only",
      requiredReview:
        sourceItem?.reviewPrompt.requiredReview ??
        "Source-review packet row is missing; fix upstream before decisions.",
    },
    sourceReviewInput: {
      state: "pending",
      currentOutcome: null,
      allowedOutcomes: [...input.goldCase.allowedOutcomes],
      disallowedOutcomes: [...input.goldCase.disallowedOutcomes],
      reviewerId: null,
      reviewedAt: null,
      evidenceRefs: [],
      notes: null,
    },
    sourceEvidenceSnapshot: {
      canonicalKey: sourceItem?.sourceEvidence.canonicalKey ?? null,
      sourceRowRefs: [...(sourceItem?.sourceEvidence.sourceRowRefs ?? [])],
      sourceRowCount: sourceItem?.sourceEvidence.sourceRows.length ?? 0,
      missingReason: sourceItem?.sourceEvidence.missingReason ?? null,
      resolvedBarcode: sourceItem?.barcodeAliasEvidence.resolvedBarcode ?? null,
      barcodeAliasEvidenceStatus:
        sourceItem?.barcodeAliasEvidence.status ?? "missing_source_review_case",
      barcodeActivationBlockers: [
        ...(sourceItem?.barcodeAliasEvidence.activationBlockers ?? []),
      ],
      supportingStoreRefs: [
        ...(sourceItem?.barcodeAliasEvidence.supportingStoreRefs ?? []),
      ],
    },
    approvalFlags: { ...FALSE_APPROVAL_FLAGS },
    promotionAllowed: false,
    blockers: uniqueStrings([
      "source_review_decision_pending",
      "source_review_input_prep_records_no_decisions",
      "human_gold_label_review_is_context_only",
      ...input.goldCase.blockers,
      ...(sourceItem?.blockers ?? ["source_review_packet_case_missing"]),
      ...(input.humanLabel ? [] : ["human_gold_label_context_missing"]),
    ]),
  };
}

function buildTotals(
  reviewDecisionContract: GoldSetReviewDecisionContractReport,
  cases: SourceReviewDecisionInputPrepCase[],
): SourceReviewDecisionInputPrepReport["totals"] {
  return {
    cases: cases.length,
    preparedSourceReviewInputs: cases.length,
    pendingSourceReviewDecisions: cases.filter(
      (goldCase) =>
        goldCase.sourceReviewInput.state === "pending" &&
        goldCase.sourceReviewInput.currentOutcome === null,
    ).length,
    recordedSourceReviewDecisions: 0,
    linkedHumanGoldLabelDecisions: cases.filter(
      (goldCase) => goldCase.humanGoldLabelRecorded,
    ).length,
    missingHumanGoldLabelContext: cases.filter(
      (goldCase) => !goldCase.humanGoldLabelRecorded,
    ).length,
    staticEvidenceReviewable:
      reviewDecisionContract.totals.staticEvidenceReviewable,
    sourceEvidenceMissing: reviewDecisionContract.totals.sourceEvidenceMissing,
    barcodeLiveProofBlocked:
      reviewDecisionContract.totals.barcodeLiveProofBlocked,
    negativeSafety: reviewDecisionContract.totals.negativeSafety,
    ambiguousManualReview: reviewDecisionContract.totals.ambiguousManualReview,
    invalidContracts: reviewDecisionContract.totals.invalidContracts,
    promotionAllowed: cases.filter((goldCase) => goldCase.promotionAllowed).length,
  };
}

function collectInvalidReasons(input: SourceReviewDecisionInputPrepInput & {
  sourceAssignments: Map<string, SourceReviewAssignment>;
  humanLabelsById: Map<string, HumanGoldSetReviewIntakeReport["cases"][number]>;
  queues: SourceReviewDecisionInputPrepQueue[];
  cases: SourceReviewDecisionInputPrepCase[];
  totals: SourceReviewDecisionInputPrepReport["totals"];
}): string[] {
  const reasons: string[] = [];

  collectUpstreamReasons(input, reasons);
  collectCurrentDecisionPresenceReasons(input.currentSourceReviewDecisions, reasons);
  collectCountReasons(input, reasons);
  collectOutcomeReasons(input, reasons);
  collectPromotionReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamReasons(
  input: SourceReviewDecisionInputPrepInput,
  reasons: string[],
): void {
  if (input.sourceReviewPacket.status !== "blocked_gold_set_source_review_packet") {
    reasons.push(
      `source_review_packet_status:${input.sourceReviewPacket.status}`,
    );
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
    input.reviewDecisionContract.status !==
    "blocked_gold_set_review_decision_contract"
  ) {
    reasons.push(
      `review_decision_contract_status:${input.reviewDecisionContract.status}`,
    );
  }
  if (
    input.reviewDecisionContract.exitPolicy.expectedCurrentState !==
    "blocked_valid_gold_set_review_decision_contract"
  ) {
    reasons.push(
      `review_decision_contract_expected_state:${input.reviewDecisionContract.exitPolicy.expectedCurrentState}`,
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

  if (
    input.humanGoldSetReviewIntake.status !==
    "blocked_human_gold_set_review_intake"
  ) {
    reasons.push(
      `human_gold_set_review_intake_status:${input.humanGoldSetReviewIntake.status}`,
    );
  }
  if (
    input.humanGoldSetReviewIntake.exitPolicy.expectedCurrentState !==
    "blocked_valid_human_gold_set_review_intake"
  ) {
    reasons.push(
      `human_gold_set_review_intake_expected_state:${input.humanGoldSetReviewIntake.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.humanGoldSetReviewIntake.exitPolicy.exitCode !== 0) {
    reasons.push(
      `human_gold_set_review_intake_exit_code:${input.humanGoldSetReviewIntake.exitPolicy.exitCode}`,
    );
  }
  reasons.push(
    ...input.humanGoldSetReviewIntake.invalidReasons.map(
      (reason) => `human_gold_set_review_intake_invalid:${reason}`,
    ),
    ...input.humanGoldSetReviewIntake.exitPolicy.failureReasons.map(
      (reason) => `human_gold_set_review_intake_failure:${reason}`,
    ),
  );
  if (
    input.humanGoldSetReviewIntake.totals.recordedHumanGoldLabelDecisions !==
    STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW.recordedHumanGoldLabelDecisions
  ) {
    reasons.push(
      `human_gold_set_review_recorded_labels:${input.humanGoldSetReviewIntake.totals.recordedHumanGoldLabelDecisions}`,
    );
  }
  if (input.humanGoldSetReviewIntake.totals.recordedSourceReviewDecisions !== 0) {
    reasons.push(
      `human_gold_set_review_recorded_source_reviews:${input.humanGoldSetReviewIntake.totals.recordedSourceReviewDecisions}`,
    );
  }
  if (input.humanGoldSetReviewIntake.totals.promotionAllowed !== 0) {
    reasons.push(
      `human_gold_set_review_promotion_allowed:${input.humanGoldSetReviewIntake.totals.promotionAllowed}`,
    );
  }
}

function collectCurrentDecisionPresenceReasons(
  currentSourceReviewDecisions: unknown,
  reasons: string[],
): void {
  if (
    currentSourceReviewDecisions === undefined ||
    currentSourceReviewDecisions === null
  ) {
    return;
  }

  if (Array.isArray(currentSourceReviewDecisions)) {
    if (currentSourceReviewDecisions.length > 0) {
      reasons.push(
        `source_review_decision_records_present:${currentSourceReviewDecisions.length}`,
      );
    }

    return;
  }

  if (typeof currentSourceReviewDecisions === "object") {
    const keys = Object.keys(currentSourceReviewDecisions);

    if (keys.length > 0) {
      reasons.push(`source_review_decision_records_present:${keys.length}`);
    }

    return;
  }

  reasons.push("source_review_decision_records_invalid_shape");
}

function collectCountReasons(
  input: {
    sourceReviewPacket: GoldSetSourceReviewPacket;
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
    sourceAssignments: Map<string, SourceReviewAssignment>;
    humanLabelsById: Map<string, HumanGoldSetReviewIntakeReport["cases"][number]>;
    queues: SourceReviewDecisionInputPrepQueue[];
    cases: SourceReviewDecisionInputPrepCase[];
    totals: SourceReviewDecisionInputPrepReport["totals"];
  },
  reasons: string[],
): void {
  if (input.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    reasons.push(`source_review_prep_case_count:${input.totals.cases}`);
  }
  if (
    input.totals.preparedSourceReviewInputs !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    reasons.push(
      `source_review_prep_prepared_inputs:${input.totals.preparedSourceReviewInputs}`,
    );
  }
  if (
    input.totals.pendingSourceReviewDecisions !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    reasons.push(
      `source_review_prep_pending_decisions:${input.totals.pendingSourceReviewDecisions}`,
    );
  }
  if (input.totals.recordedSourceReviewDecisions !== 0) {
    reasons.push(
      `source_review_prep_recorded_decisions:${input.totals.recordedSourceReviewDecisions}`,
    );
  }
  if (
    input.totals.linkedHumanGoldLabelDecisions !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    reasons.push(
      `source_review_prep_linked_human_labels:${input.totals.linkedHumanGoldLabelDecisions}`,
    );
  }
  if (input.totals.missingHumanGoldLabelContext !== 0) {
    reasons.push(
      `source_review_prep_missing_human_context:${input.totals.missingHumanGoldLabelContext}`,
    );
  }
  if (input.totals.promotionAllowed !== 0) {
    reasons.push(
      `source_review_prep_promotion_allowed:${input.totals.promotionAllowed}`,
    );
  }

  collectQueueTotalReasons(input, reasons);
  compareCaseIds(
    "source_review_packet",
    sourceReviewCaseIds(input.sourceReviewPacket),
    "review_decision_contract",
    input.reviewDecisionContract.cases.map((goldCase) => goldCase.caseId),
    reasons,
  );
  compareCaseIds(
    "review_decision_contract",
    input.reviewDecisionContract.cases.map((goldCase) => goldCase.caseId),
    "human_gold_set_review",
    [...input.humanLabelsById.keys()],
    reasons,
  );

  for (const goldCase of input.cases) {
    if (!input.sourceAssignments.has(goldCase.caseId)) {
      reasons.push(`source_review_prep_source_case_missing:${goldCase.caseId}`);
    }
    if (!input.humanLabelsById.has(goldCase.caseId)) {
      reasons.push(`source_review_prep_human_label_missing:${goldCase.caseId}`);
    }
  }
}

function collectQueueTotalReasons(
  input: {
    queues: SourceReviewDecisionInputPrepQueue[];
    totals: SourceReviewDecisionInputPrepReport["totals"];
  },
  reasons: string[],
): void {
  const expectedTotals = {
    staticEvidenceReviewable:
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.staticEvidenceReviewable,
    sourceEvidenceMissing:
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.sourceEvidenceMissing,
    barcodeLiveProofBlocked:
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.barcodeLiveProofBlocked,
    negativeSafety: STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.negativeSafety,
    ambiguousManualReview:
      STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.ambiguousManualReview,
    invalidContracts: STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.invalidContracts,
  } as const;

  for (const [name, expected] of Object.entries(expectedTotals)) {
    const actual = input.totals[name as keyof typeof expectedTotals];

    if (actual !== expected) {
      reasons.push(`source_review_prep_total_drift:${name}`);
    }
  }

  if (input.queues.length !== STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS.length) {
    reasons.push(`source_review_prep_queue_count:${input.queues.length}`);
  }

  for (const queueId of STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS) {
    const queue = input.queues.find((candidate) => candidate.queueId === queueId);
    const expected = queueTotalForId(queueId);

    if (!queue) {
      reasons.push(`source_review_prep_queue_missing:${queueId}`);
      continue;
    }
    if (queue.itemCount !== expected) {
      reasons.push(
        `source_review_prep_queue_total_drift:${queueId}:${queue.itemCount}`,
      );
    }
    if (queue.pendingSourceReviewDecisions !== queue.itemCount) {
      reasons.push(`source_review_prep_queue_pending_drift:${queueId}`);
    }
    if (queue.recordedSourceReviewDecisions !== 0) {
      reasons.push(`source_review_prep_queue_recorded_decisions:${queueId}`);
    }
  }
}

function collectOutcomeReasons(
  input: {
    queues: SourceReviewDecisionInputPrepQueue[];
    cases: SourceReviewDecisionInputPrepCase[];
  },
  reasons: string[],
): void {
  for (const queue of input.queues) {
    if (
      queue.itemCount === 0 &&
      queue.allowedSourceReviewOutcomes.length === 0 &&
      queue.disallowedSourceReviewOutcomes.length === 0
    ) {
      continue;
    }

    collectOutcomeLeakage(
      queue.queueId,
      queue.allowedSourceReviewOutcomes,
      queue.disallowedSourceReviewOutcomes,
      reasons,
    );
  }

  for (const goldCase of input.cases) {
    if (goldCase.sourceReviewInput.allowedOutcomes.length === 0) {
      reasons.push(`source_review_prep_allowed_outcomes_empty:${goldCase.caseId}`);
    }
    if (goldCase.sourceReviewInput.state !== "pending") {
      reasons.push(`source_review_prep_case_not_pending:${goldCase.caseId}`);
    }
    if (goldCase.sourceReviewInput.currentOutcome !== null) {
      reasons.push(`source_review_prep_case_outcome_recorded:${goldCase.caseId}`);
    }
    collectOutcomeLeakage(
      goldCase.caseId,
      goldCase.sourceReviewInput.allowedOutcomes,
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
    if (
      disallowedOutcomes.includes(outcome) ||
      REQUIRED_DISALLOWED_OUTCOMES.includes(
        outcome as GoldSetSourceReviewDisallowedOutcome,
      )
    ) {
      reasons.push(`source_review_prep_disallowed_outcome_allowed:${scope}:${outcome}`);
    }
  }

  for (const required of REQUIRED_DISALLOWED_OUTCOMES) {
    if (!disallowedOutcomes.includes(required)) {
      reasons.push(`source_review_prep_disallowed_outcome_missing:${scope}:${required}`);
    }
  }
}

function collectPromotionReasons(
  input: {
    sourceReviewPacket: GoldSetSourceReviewPacket;
    reviewDecisionContract: GoldSetReviewDecisionContractReport;
    humanGoldSetReviewIntake: HumanGoldSetReviewIntakeReport;
    queues: SourceReviewDecisionInputPrepQueue[];
    cases: SourceReviewDecisionInputPrepCase[];
    totals: SourceReviewDecisionInputPrepReport["totals"];
  },
  reasons: string[],
): void {
  collectTrueFlags(
    input.sourceReviewPacket.invariants,
    "sourceReviewPacket.invariants",
    reasons,
  );
  collectTrueFlags(
    input.reviewDecisionContract.aggregateReadiness,
    "reviewDecisionContract.aggregateReadiness",
    reasons,
  );
  collectTrueFlags(
    input.humanGoldSetReviewIntake.aggregateReadiness,
    "humanGoldSetReviewIntake.aggregateReadiness",
    reasons,
  );

  for (const queue of input.queues) {
    if (queue.recordedSourceReviewDecisions !== 0) {
      reasons.push(`source_review_prep_queue_promoted:${queue.queueId}`);
    }
  }

  for (const goldCase of input.cases) {
    if (!goldCase.humanGoldLabelRecorded) {
      reasons.push(`source_review_prep_case_missing_human_label:${goldCase.caseId}`);
    }
    if (goldCase.promotionAllowed) {
      reasons.push(`source_review_prep_case_promoted:${goldCase.caseId}`);
    }
    collectTrueFlags(
      goldCase.approvalFlags,
      `sourceReviewDecisionInputPrep.cases.${goldCase.caseId}.approvalFlags`,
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
      `source_review_prep_case_ids_missing_in_${rightName}:${missingInRight.join(",")}`,
    );
  }
  if (missingInLeft.length > 0) {
    reasons.push(
      `source_review_prep_case_ids_missing_in_${leftName}:${missingInLeft.join(",")}`,
    );
  }
  if (duplicateLeft.length > 0) {
    reasons.push(
      `source_review_prep_duplicate_${leftName}_case_ids:${duplicateLeft.join(",")}`,
    );
  }
  if (duplicateRight.length > 0) {
    reasons.push(
      `source_review_prep_duplicate_${rightName}_case_ids:${duplicateRight.join(",")}`,
    );
  }
}

function duplicateIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const id of ids) {
    if (seen.has(id)) {
      duplicates.add(id);
    }

    seen.add(id);
  }

  return [...duplicates].sort();
}

function queueTotalForId(queueId: GoldSetReviewQueueId): number {
  switch (queueId) {
    case "static_evidence_reviewable":
      return STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS
        .staticEvidenceReviewable;
    case "source_evidence_missing":
      return STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS
        .sourceEvidenceMissing;
    case "barcode_live_proof_blocked":
      return STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS
        .barcodeLiveProofBlocked;
    case "negative_safety":
      return STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.negativeSafety;
    case "ambiguous_manual_review":
      return STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS
        .ambiguousManualReview;
    case "invalid_contracts":
      return STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.invalidContracts;
  }
}

function collectTrueFlags(
  value: object,
  prefix: string,
  reasons: string[],
): void {
  for (const [key, child] of Object.entries(value)) {
    if (child === true) {
      reasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
