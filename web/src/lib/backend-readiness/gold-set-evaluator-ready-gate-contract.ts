import type {
  GoldSetEvaluatorReadinessCase,
  GoldSetEvaluatorReadinessReport,
  GoldSetReviewQueueId,
  GoldSetSourceReviewPacket,
  GoldSetSourceReviewQueueItem,
} from "../product-identity";
import type {
  GoldSetEvaluatorReadyGate,
  GoldSetEvaluatorReadyGateContractArtifactPaths,
  GoldSetEvaluatorReadyGateContractReport,
  GoldSetEvaluatorReadyGateId,
  GoldSetEvaluatorReadyGateStatus,
  ReceiptInputContractReadinessReport,
} from "./types";

const QUEUE_IDS: GoldSetReviewQueueId[] = [
  "static_evidence_reviewable",
  "source_evidence_missing",
  "barcode_live_proof_blocked",
  "negative_safety",
  "ambiguous_manual_review",
  "invalid_contracts",
];

const GATE_IDS: GoldSetEvaluatorReadyGateId[] = [
  "human_gold_label_review_recorded",
  "source_review_decisions_recorded",
  "static_source_evidence_complete_or_scoped",
  "receipt_inputs_accepted_for_matching_demo",
  "barcode_placeholders_resolved_or_scoped",
  "import_readiness_policy_approved",
  "false_positive_evaluator_target_defined",
];

const QUEUE_BUCKET_ALIGNMENT: Record<
  GoldSetReviewQueueId,
  GoldSetEvaluatorReadinessCase["bucket"]
> = {
  static_evidence_reviewable: "static_evidence_reviewable_not_evaluator_ready",
  source_evidence_missing: "source_evidence_missing",
  barcode_live_proof_blocked: "barcode_live_proof_blocked",
  negative_safety: "negative_safety_not_evaluator_ready",
  ambiguous_manual_review: "ambiguous_manual_review_not_evaluator_ready",
  invalid_contracts: "invalid_contract",
};

const FALSE_AGGREGATE_READINESS: GoldSetEvaluatorReadyGateContractReport["aggregateReadiness"] = {
  mayPromoteEvaluatorReady: false,
  mayWriteGoldSet: false,
  mayActivateAliases: false,
  mayRunRuntimeMatcher: false,
  mayUseDatabase: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayRunImport: false,
  mayPromoteLiveProof: false,
};

const FALSE_CASE_READINESS_FLAGS: GoldSetEvaluatorReadyGateContractReport["cases"][number]["readinessFlags"] = {
  readyForEvaluator: false,
  readyForLiveProof: false,
  mayEvaluateRuntime: false,
  mayActivateAliases: false,
  mayMatchRuntime: false,
  mayAutoAccept: false,
  mayPromoteGoldSet: false,
};

export interface GoldSetEvaluatorReadyGateContractInput {
  evaluatorReadinessReport: GoldSetEvaluatorReadinessReport;
  sourceReviewPacket: GoldSetSourceReviewPacket;
  receiptInputContract: ReceiptInputContractReadinessReport;
}

type SourceReviewAssignment = {
  queueId: GoldSetReviewQueueId;
  item: GoldSetSourceReviewQueueItem;
};

export function buildGoldSetEvaluatorReadyGateContract(
  input: GoldSetEvaluatorReadyGateContractInput,
): GoldSetEvaluatorReadyGateContractReport {
  const sourceReviewAssignments = buildSourceReviewAssignments(
    input.sourceReviewPacket,
  );
  const invalidReasons = collectInvalidReasons(input, sourceReviewAssignments);
  const gateStatus: GoldSetEvaluatorReadyGateStatus =
    invalidReasons.length > 0 ? "invalid" : "blocked";
  const gates = buildGates(gateStatus);
  const cases = input.evaluatorReadinessReport.cases.map((evaluatorCase) =>
    buildGateCase(evaluatorCase, sourceReviewAssignments.get(evaluatorCase.caseId)),
  );

  return {
    artifactKind: "db_independent_gold_set_evaluator_ready_gate_contract",
    artifactVersion: "1.0",
    status:
      invalidReasons.length > 0
        ? "invalid_gold_set_evaluator_ready_gate_contract"
        : "blocked_gold_set_evaluator_ready_gate_contract",
    sourceReports: {
      evaluatorReadinessStatus: input.evaluatorReadinessReport.status,
      sourceReviewPacketStatus: input.sourceReviewPacket.status,
      receiptInputContractStatus: input.receiptInputContract.status,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals: {
      cases: cases.length,
      promotionAllowed: 0,
      gatesBlocked: gates.filter((gate) => gate.status === "blocked").length,
      gatesInvalid: gates.filter((gate) => gate.status === "invalid").length,
      staticEvidenceReviewable:
        input.evaluatorReadinessReport.totals.staticEvidenceReviewable,
      sourceEvidenceMissing:
        input.evaluatorReadinessReport.totals.sourceEvidenceMissing,
      barcodeLiveProofBlocked:
        input.evaluatorReadinessReport.totals.barcodeLiveProofBlocked,
      negativeSafety: input.evaluatorReadinessReport.totals.negativeSafety,
      ambiguousManualReview:
        input.evaluatorReadinessReport.totals.ambiguousManualReview,
      invalidContracts: input.evaluatorReadinessReport.totals.invalidContracts,
    },
    gates,
    cases,
    blockers: collectBlockers(gates, cases),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState:
        "blocked_valid_gold_set_evaluator_ready_gate_contract",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

export type { GoldSetEvaluatorReadyGateContractArtifactPaths };

function buildGates(
  status: GoldSetEvaluatorReadyGateStatus,
): GoldSetEvaluatorReadyGate[] {
  return [
    gate("human_gold_label_review_recorded", status, [
      "human-reviewed gold-label decision artifact for all 52 cases",
    ]),
    gate("source_review_decisions_recorded", status, [
      "manual source-review decisions recorded for all source-review queues",
    ]),
    gate("static_source_evidence_complete_or_scoped", status, [
      "accepted static source evidence or explicit out-of-scope decision per positive case",
    ]),
    gate("receipt_inputs_accepted_for_matching_demo", status, [
      "four official matching-demo receipt inputs accepted after privacy/redaction review",
    ]),
    gate("barcode_placeholders_resolved_or_scoped", status, [
      "proof-only barcode placeholders replaced, resolved, or explicitly scoped out",
    ]),
    gate("import_readiness_policy_approved", status, [
      "seed/import dry-run policy approved for evaluator use without DB writes",
    ]),
    gate("false_positive_evaluator_target_defined", status, [
      "false-positive evaluator target and near-miss handling policy approved",
    ]),
  ];
}

function gate(
  gateId: GoldSetEvaluatorReadyGateId,
  status: GoldSetEvaluatorReadyGateStatus,
  requiredEvidence: string[],
): GoldSetEvaluatorReadyGate {
  return {
    gateId,
    status,
    requiredEvidence,
    currentEvidence: [],
    blockers: [gateId],
  };
}

function buildGateCase(
  evaluatorCase: GoldSetEvaluatorReadinessCase,
  sourceReviewAssignment: SourceReviewAssignment | undefined,
): GoldSetEvaluatorReadyGateContractReport["cases"][number] {
  const requiredGates = requiredGatesForCase(evaluatorCase);

  return {
    caseId: evaluatorCase.caseId,
    caseType: evaluatorCase.caseType,
    expectedCanonicalKey: evaluatorCase.expectedCanonicalKey,
    reviewQueue:
      sourceReviewAssignment?.queueId ?? "missing_from_source_review_packet",
    evaluatorBucket: evaluatorCase.bucket,
    sourceEvidenceStatus:
      sourceReviewAssignment?.item.sourceEvidence.status ??
      "missing_source_review_case",
    barcodeAliasStatus:
      sourceReviewAssignment?.item.barcodeAliasEvidence.status ??
      "missing_source_review_case",
    promotionAllowed: false,
    requiredGates,
    blockers: caseBlockers(evaluatorCase, sourceReviewAssignment, requiredGates),
    readinessFlags: { ...FALSE_CASE_READINESS_FLAGS },
  };
}

function requiredGatesForCase(
  evaluatorCase: GoldSetEvaluatorReadinessCase,
): GoldSetEvaluatorReadyGateId[] {
  switch (evaluatorCase.bucket) {
    case "static_evidence_reviewable_not_evaluator_ready":
      return [
        "human_gold_label_review_recorded",
        "source_review_decisions_recorded",
        "receipt_inputs_accepted_for_matching_demo",
        "import_readiness_policy_approved",
        "false_positive_evaluator_target_defined",
      ];
    case "source_evidence_missing":
      return [
        "human_gold_label_review_recorded",
        "source_review_decisions_recorded",
        "static_source_evidence_complete_or_scoped",
        "false_positive_evaluator_target_defined",
      ];
    case "barcode_live_proof_blocked":
      return [
        "human_gold_label_review_recorded",
        "source_review_decisions_recorded",
        "barcode_placeholders_resolved_or_scoped",
        "receipt_inputs_accepted_for_matching_demo",
        "import_readiness_policy_approved",
        "false_positive_evaluator_target_defined",
      ];
    case "negative_safety_not_evaluator_ready":
      return [
        "human_gold_label_review_recorded",
        "false_positive_evaluator_target_defined",
      ];
    case "ambiguous_manual_review_not_evaluator_ready":
      return [
        "human_gold_label_review_recorded",
        "false_positive_evaluator_target_defined",
      ];
    case "invalid_contract":
      return GATE_IDS;
  }
}

function caseBlockers(
  evaluatorCase: GoldSetEvaluatorReadinessCase,
  sourceReviewAssignment: SourceReviewAssignment | undefined,
  requiredGates: GoldSetEvaluatorReadyGateId[],
): string[] {
  const blockers: string[] = [...requiredGates];

  if (!sourceReviewAssignment) {
    blockers.push("cross_report_coherence_required");
  }

  if (evaluatorCase.bucket === "negative_safety_not_evaluator_ready") {
    blockers.push("negative_safety_manual_review_required");
  }

  if (evaluatorCase.bucket === "ambiguous_manual_review_not_evaluator_ready") {
    blockers.push("ambiguous_manual_review_required");
  }

  return uniqueStrings(blockers);
}

function buildSourceReviewAssignments(
  packet: GoldSetSourceReviewPacket,
): Map<string, SourceReviewAssignment> {
  const assignments = new Map<string, SourceReviewAssignment>();

  for (const queueId of QUEUE_IDS) {
    for (const item of packet.queues[queueId]) {
      assignments.set(item.caseId, { queueId, item });
    }
  }

  return assignments;
}

function collectInvalidReasons(
  input: GoldSetEvaluatorReadyGateContractInput,
  sourceReviewAssignments: Map<string, SourceReviewAssignment>,
): string[] {
  const reasons: string[] = [];

  collectUpstreamStatusReasons(input, reasons);
  collectPromotedFlagReasons(input, reasons);
  collectCoherenceReasons(input, sourceReviewAssignments, reasons);

  return uniqueStrings(reasons);
}

function collectUpstreamStatusReasons(
  input: GoldSetEvaluatorReadyGateContractInput,
  reasons: string[],
): void {
  const {
    evaluatorReadinessReport,
    receiptInputContract,
    sourceReviewPacket,
  } = input;

  if (
    evaluatorReadinessReport.status !==
    "blocked_static_gold_set_evaluator_readiness"
  ) {
    reasons.push(`evaluator_readiness_status:${evaluatorReadinessReport.status}`);
  }
  if (
    evaluatorReadinessReport.exitPolicy.expectedCurrentState !==
    "blocked_valid_static_gold_set_evaluator_readiness"
  ) {
    reasons.push(
      `evaluator_readiness_expected_state:${evaluatorReadinessReport.exitPolicy.expectedCurrentState}`,
    );
  }
  if (evaluatorReadinessReport.exitPolicy.exitCode !== 0) {
    reasons.push(
      `evaluator_readiness_exit_code:${evaluatorReadinessReport.exitPolicy.exitCode}`,
    );
  }
  reasons.push(
    ...evaluatorReadinessReport.exitPolicy.failureReasons.map(
      (reason) => `evaluator_readiness_failure:${reason}`,
    ),
  );
  reasons.push(
    ...evaluatorReadinessReport.invalidReasons.map(
      (reason) => `evaluator_readiness_invalid:${reason}`,
    ),
  );

  if (sourceReviewPacket.status !== "blocked_gold_set_source_review_packet") {
    reasons.push(`source_review_packet_status:${sourceReviewPacket.status}`);
  }
  if (
    sourceReviewPacket.exitPolicy.expectedCurrentState !==
    "blocked_valid_gold_set_source_review_packet"
  ) {
    reasons.push(
      `source_review_packet_expected_state:${sourceReviewPacket.exitPolicy.expectedCurrentState}`,
    );
  }
  if (sourceReviewPacket.exitPolicy.exitCode !== 0) {
    reasons.push(
      `source_review_packet_exit_code:${sourceReviewPacket.exitPolicy.exitCode}`,
    );
  }
  reasons.push(
    ...sourceReviewPacket.exitPolicy.failureReasons.map(
      (reason) => `source_review_packet_failure:${reason}`,
    ),
  );

  if (
    receiptInputContract.status !== "blocked_receipt_input_contract_readiness"
  ) {
    reasons.push(`receipt_input_contract_status:${receiptInputContract.status}`);
  }
  if (
    receiptInputContract.exitPolicy.expectedCurrentState !==
    "blocked_valid_receipt_input_contract_readiness"
  ) {
    reasons.push(
      `receipt_input_contract_expected_state:${receiptInputContract.exitPolicy.expectedCurrentState}`,
    );
  }
  if (receiptInputContract.exitPolicy.exitCode !== 0) {
    reasons.push(
      `receipt_input_contract_exit_code:${receiptInputContract.exitPolicy.exitCode}`,
    );
  }
  reasons.push(
    ...receiptInputContract.exitPolicy.failureReasons.map(
      (reason) => `receipt_input_contract_failure:${reason}`,
    ),
  );
  reasons.push(
    ...receiptInputContract.invalidReasons.map(
      (reason) => `receipt_input_contract_invalid:${reason}`,
    ),
  );
}

function collectPromotedFlagReasons(
  input: GoldSetEvaluatorReadyGateContractInput,
  reasons: string[],
): void {
  const { evaluatorReadinessReport, receiptInputContract, sourceReviewPacket } =
    input;

  collectTrueFlags(
    evaluatorReadinessReport.aggregateReadiness,
    "evaluatorReadinessReport.aggregateReadiness",
    reasons,
  );
  collectTrueFlags(
    evaluatorReadinessReport.offlineScorerContract,
    "evaluatorReadinessReport.offlineScorerContract",
    reasons,
    ["availableForMetadata"],
  );

  if (
    evaluatorReadinessReport.totals.evaluatorReady > 0 ||
    evaluatorReadinessReport.totals.liveProofReady > 0 ||
    evaluatorReadinessReport.totals.autoAcceptAllowed > 0 ||
    evaluatorReadinessReport.totals.runtimeMatchReady > 0 ||
    evaluatorReadinessReport.totals.aliasActivationReady > 0 ||
    evaluatorReadinessReport.totals.offlineScorerCandidateScoresExecuted > 0
  ) {
    reasons.push("evaluator_readiness_counts_promoted");
  }

  for (const goldCase of evaluatorReadinessReport.cases) {
    collectTrueFlags(
      goldCase.readinessFlags,
      `evaluatorReadinessReport.cases.${goldCase.caseId}.readinessFlags`,
      reasons,
    );
    if (
      goldCase.offlineScorerReadiness.candidateScoringExecuted ||
      goldCase.offlineScorerReadiness.strongReviewCandidateAccepted
    ) {
      reasons.push(`evaluator_case_promoted:${goldCase.caseId}`);
    }
  }

  collectTrueFlags(
    sourceReviewPacket.invariants,
    "sourceReviewPacket.invariants",
    reasons,
  );

  for (const queueId of QUEUE_IDS) {
    for (const item of sourceReviewPacket.queues[queueId]) {
      collectTrueFlags(
        item.safetyFlags,
        `sourceReviewPacket.queues.${queueId}.${item.caseId}.safetyFlags`,
        reasons,
      );
      collectTrueFlags(
        {
          mayActivate: item.barcodeAliasEvidence.mayActivate,
          mayAutoAccept: item.barcodeAliasEvidence.mayAutoAccept,
          mayMatchRuntime: item.barcodeAliasEvidence.mayMatchRuntime,
          mayPromoteLiveProof: item.barcodeAliasEvidence.mayPromoteLiveProof,
        },
        `sourceReviewPacket.queues.${queueId}.${item.caseId}.barcodeAliasEvidence`,
        reasons,
      );
    }
  }

  collectTrueFlags(
    receiptInputContract.aggregateReadiness,
    "receiptInputContract.aggregateReadiness",
    reasons,
  );
}

function collectCoherenceReasons(
  input: GoldSetEvaluatorReadyGateContractInput,
  sourceReviewAssignments: Map<string, SourceReviewAssignment>,
  reasons: string[],
): void {
  const evaluatorCases = input.evaluatorReadinessReport.cases;
  const evaluatorIds = evaluatorCases.map((goldCase) => goldCase.caseId);
  const sourceIds = sourceReviewCaseIds(input.sourceReviewPacket);

  collectCaseIdMismatchReasons(evaluatorIds, sourceIds, reasons);
  collectQueueBucketMismatchReasons(
    evaluatorCases,
    sourceReviewAssignments,
    reasons,
  );
  collectTotalsMismatchReasons(input, reasons);
}

function collectCaseIdMismatchReasons(
  evaluatorIds: string[],
  sourceIds: string[],
  reasons: string[],
): void {
  const evaluatorIdSet = new Set(evaluatorIds);
  const sourceIdSet = new Set(sourceIds);
  const missingInSource = evaluatorIds.filter((caseId) => !sourceIdSet.has(caseId));
  const missingInEvaluator = sourceIds.filter((caseId) => !evaluatorIdSet.has(caseId));
  const duplicateEvaluatorIds = duplicateIds(evaluatorIds);
  const duplicateSourceIds = duplicateIds(sourceIds);

  if (evaluatorIds.length !== 52) {
    reasons.push(`coherence_evaluator_case_count:${evaluatorIds.length}`);
  }

  if (sourceIds.length !== 52) {
    reasons.push(`coherence_source_review_case_count:${sourceIds.length}`);
  }

  if (duplicateEvaluatorIds.length > 0) {
    reasons.push(
      `coherence_duplicate_evaluator_case_ids:${duplicateEvaluatorIds.join(",")}`,
    );
  }

  if (duplicateSourceIds.length > 0) {
    reasons.push(
      `coherence_duplicate_source_review_case_ids:${duplicateSourceIds.join(",")}`,
    );
  }

  if (missingInSource.length > 0) {
    reasons.push(`coherence_case_ids_missing_in_source:${missingInSource.join(",")}`);
  }

  if (missingInEvaluator.length > 0) {
    reasons.push(
      `coherence_case_ids_missing_in_evaluator:${missingInEvaluator.join(",")}`,
    );
  }
}

function sourceReviewCaseIds(packet: GoldSetSourceReviewPacket): string[] {
  return QUEUE_IDS.flatMap((queueId) =>
    packet.queues[queueId].map((item) => item.caseId),
  );
}

function duplicateIds(ids: readonly string[]): string[] {
  return uniqueStrings(ids.filter((caseId, index) => ids.indexOf(caseId) !== index));
}

function collectQueueBucketMismatchReasons(
  evaluatorCases: GoldSetEvaluatorReadinessCase[],
  sourceReviewAssignments: Map<string, SourceReviewAssignment>,
  reasons: string[],
): void {
  for (const evaluatorCase of evaluatorCases) {
    const assignment = sourceReviewAssignments.get(evaluatorCase.caseId);

    if (!assignment) {
      continue;
    }

    if (assignment.item.queueId !== assignment.queueId) {
      reasons.push(
        `coherence_source_review_item_queue_mismatch:${evaluatorCase.caseId}:container_${assignment.queueId}:item_${assignment.item.queueId}`,
      );
    }

    const expectedBucket = QUEUE_BUCKET_ALIGNMENT[assignment.queueId];

    if (evaluatorCase.bucket !== expectedBucket) {
      reasons.push(
        `coherence_queue_bucket_mismatch:${evaluatorCase.caseId}:queue_${assignment.queueId}:bucket_${evaluatorCase.bucket}`,
      );
    }
  }
}

function collectTotalsMismatchReasons(
  input: GoldSetEvaluatorReadyGateContractInput,
  reasons: string[],
): void {
  const evaluatorTotals = input.evaluatorReadinessReport.totals;
  const sourceTotals = input.sourceReviewPacket.totals;

  compareTotal("cases", evaluatorTotals.cases, sourceTotals.cases, reasons);
  compareTotal(
    "staticEvidenceReviewable",
    evaluatorTotals.staticEvidenceReviewable,
    sourceTotals.staticEvidenceReviewable,
    reasons,
  );
  compareTotal(
    "sourceEvidenceMissing",
    evaluatorTotals.sourceEvidenceMissing,
    sourceTotals.sourceEvidenceMissing,
    reasons,
  );
  compareTotal(
    "barcodeLiveProofBlocked",
    evaluatorTotals.barcodeLiveProofBlocked,
    sourceTotals.barcodeLiveProofBlocked,
    reasons,
  );
  compareTotal(
    "negativeSafety",
    evaluatorTotals.negativeSafety,
    sourceTotals.negativeSafety,
    reasons,
  );
  compareTotal(
    "ambiguousManualReview",
    evaluatorTotals.ambiguousManualReview,
    sourceTotals.ambiguousManualReview,
    reasons,
  );
  compareTotal(
    "invalidContracts",
    evaluatorTotals.invalidContracts,
    sourceTotals.invalidContracts,
    reasons,
  );
}

function compareTotal(
  totalName: string,
  evaluatorTotal: number,
  sourceReviewTotal: number,
  reasons: string[],
): void {
  if (evaluatorTotal !== sourceReviewTotal) {
    reasons.push(
      `coherence_total_mismatch:${totalName}:evaluator_${evaluatorTotal}:source_${sourceReviewTotal}`,
    );
  }
}

function collectBlockers(
  gates: GoldSetEvaluatorReadyGate[],
  cases: GoldSetEvaluatorReadyGateContractReport["cases"],
): string[] {
  return uniqueStrings([
    ...gates.flatMap((gateItem) => gateItem.blockers),
    ...cases.flatMap((goldCase) => goldCase.blockers),
  ]);
}

function collectTrueFlags(
  value: Record<string, unknown>,
  prefix: string,
  reasons: string[],
  allowedTrueKeys: readonly string[] = [],
): void {
  for (const [key, child] of Object.entries(value)) {
    if (child === true && !allowedTrueKeys.includes(key)) {
      reasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
