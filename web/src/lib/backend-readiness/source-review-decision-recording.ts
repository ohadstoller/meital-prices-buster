import type {
  GoldSetReviewQueueId,
  GoldSetSourceReviewAllowedOutcome,
} from "../product-identity";
import {
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS,
  STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS,
} from "./static-readiness-contract";
import { buildSourceReviewDecisionInputPrepReport } from "./source-review-decision-input-prep";
import type {
  SourceReviewDecisionInputPrepCase,
  SourceReviewDecisionInputPrepReport,
  SourceReviewDecisionRecordingArtifactPaths,
  SourceReviewDecisionRecordingCase,
  SourceReviewDecisionRecordingQueue,
  SourceReviewDecisionRecordingReport,
} from "./types";

const RECORDED_AT = "2026-06-15";
const REVIEWER_ID = "system_conservative_source_review";

const FALSE_APPROVAL_FLAGS = {
  sourceReviewAcceptedForPromotion: false,
  evaluatorReady: false,
  aliasActivationAllowed: false,
  autoAcceptAllowed: false,
  runtimeMatchAllowed: false,
  databaseImportAllowed: false,
  liveProofAllowed: false,
} as const;

const FALSE_DOWNSTREAM_FLAGS = {
  mayAcceptSourceReviewForPromotion: false,
  mayTreatAsCompleteSourceEvidence: false,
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

const REPORT_BLOCKERS = [
  "source_review_decisions_recorded_conservatively_only",
  "source_review_recording_does_not_approve_gold_labels",
  "selected_product_source_evidence_gap_open",
  "barcode_scope_successor_blocked",
  "receipt_inputs_missing",
  "import_policy_missing",
  "false_positive_evaluator_not_run",
  "do_not_activate_aliases_from_source_review_recording",
] as const;

export function buildSourceReviewDecisionRecordingReport(
  paths: SourceReviewDecisionRecordingArtifactPaths = {},
): SourceReviewDecisionRecordingReport {
  return buildSourceReviewDecisionRecordingReportFromPrep(
    buildSourceReviewDecisionInputPrepReport(paths),
  );
}

export function buildSourceReviewDecisionRecordingReportFromPrep(
  prep: SourceReviewDecisionInputPrepReport,
): SourceReviewDecisionRecordingReport {
  const queues = prep.queues.map((queue) => buildQueue(queue.queueId, queue.itemCount));
  const cases = prep.cases.map(buildCase);
  const totals = buildTotals(cases);
  const invalidReasons = collectInvalidReasons({ prep, queues, cases, totals });

  return {
    artifactKind: "db_independent_source_review_decision_recording",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_source_review_decisions_recorded"
        : "invalid_source_review_decisions_recorded",
    sourceReports: {
      sourceReviewDecisionInputPrepStatus: prep.status,
      sourceReviewDecisionInputPrepExpectedState:
        prep.exitPolicy.expectedCurrentState,
      sourceReviewDecisionInputPrepExitCode: prep.exitPolicy.exitCode,
      humanGoldLabelContextRows: prep.totals.linkedHumanGoldLabelDecisions,
    },
    aggregateReadiness: {
      sourceReviewDecisionsRecorded: invalidReasons.length === 0,
      ...FALSE_DOWNSTREAM_FLAGS,
    },
    totals,
    queues,
    cases,
    blockers: [...REPORT_BLOCKERS],
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_source_review_decisions_recorded",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildQueue(
  queueId: GoldSetReviewQueueId,
  itemCount: number,
): SourceReviewDecisionRecordingQueue {
  return {
    queueId,
    itemCount,
    recordedSourceReviewDecisions: itemCount,
    selectedOutcome: itemCount > 0 ? outcomeForQueue(queueId) : null,
    blockers: uniqueStrings([
      ...(itemCount > 0 ? [`${queueId}_source_review_decision_recorded`] : []),
      "source_review_recording_keeps_downstream_gates_blocked",
    ]),
  };
}

function buildCase(
  goldCase: SourceReviewDecisionInputPrepCase,
): SourceReviewDecisionRecordingCase {
  const outcome = outcomeForQueue(goldCase.reviewQueue);

  return {
    caseId: goldCase.caseId,
    caseType: goldCase.caseType,
    expectedCanonicalKey: goldCase.expectedCanonicalKey,
    reviewQueue: goldCase.reviewQueue,
    sourceEvidenceStatus: goldCase.sourceEvidenceStatus,
    barcodeAliasStatus: goldCase.barcodeAliasStatus,
    humanGoldLabelDecision: goldCase.humanGoldLabelDecision,
    sourceReviewDecision: {
      state: "recorded_conservative",
      outcome,
      reviewerId: REVIEWER_ID,
      reviewedAt: RECORDED_AT,
      evidenceRefs: [...goldCase.sourceEvidenceSnapshot.sourceRowRefs],
      notes: notesForOutcome(outcome),
    },
    sourceEvidenceSnapshot: { ...goldCase.sourceEvidenceSnapshot },
    approvalFlags: { ...FALSE_APPROVAL_FLAGS },
    promotionAllowed: false,
    blockers: uniqueStrings([
      "source_review_decision_recorded_conservatively_only",
      "source_review_recording_does_not_clear_promotion_gates",
      ...goldCase.blockers.filter(
        (blocker) =>
          blocker !== "source_review_decision_pending" &&
          blocker !== "source_review_decisions_recorded",
      ),
    ]),
  };
}

function outcomeForQueue(
  queueId: SourceReviewDecisionInputPrepCase["reviewQueue"],
): GoldSetSourceReviewAllowedOutcome {
  switch (queueId) {
    case "static_evidence_reviewable":
      return "confirm_static_source_evidence_only";
    case "source_evidence_missing":
      return "keep_missing_source_blocker";
    case "barcode_live_proof_blocked":
      return "keep_barcode_live_proof_blocked";
    case "negative_safety":
      return "confirm_negative_must_remain_unmatched";
    case "ambiguous_manual_review":
      return "keep_ambiguous_manual_review";
    case "invalid_contracts":
    case "missing_from_source_review_packet":
      return "fix_invalid_contract";
  }
}

function notesForOutcome(outcome: GoldSetSourceReviewAllowedOutcome): string {
  switch (outcome) {
    case "confirm_static_source_evidence_only":
      return "Static source rows are confirmed for review context only; this does not approve evaluator, alias, import, runtime, or live-proof readiness.";
    case "keep_missing_source_blocker":
      return "Required source evidence is missing; keep the case blocked.";
    case "keep_barcode_live_proof_blocked":
      return "Barcode evidence remains non-live or incomplete; keep alias activation and live proof blocked.";
    case "confirm_negative_must_remain_unmatched":
      return "Negative near-miss case must remain unmatched and cannot create an alias.";
    case "keep_ambiguous_manual_review":
      return "Ambiguous case remains manual-review-only with no automatic match.";
    case "request_more_source_evidence":
    case "fix_invalid_contract":
      return "The case cannot be accepted in this conservative source-review recording.";
  }
}

function buildTotals(
  cases: SourceReviewDecisionRecordingCase[],
): SourceReviewDecisionRecordingReport["totals"] {
  return {
    cases: cases.length,
    recordedSourceReviewDecisions: cases.length,
    missingSourceReviewDecisions: 0,
    linkedHumanGoldLabelDecisions: cases.filter(
      (goldCase) => goldCase.humanGoldLabelDecision !== null,
    ).length,
    confirmedStaticSourceEvidenceOnly: countOutcome(
      cases,
      "confirm_static_source_evidence_only",
    ),
    keptMissingSourceBlocker: countOutcome(cases, "keep_missing_source_blocker"),
    keptBarcodeLiveProofBlocked: countOutcome(
      cases,
      "keep_barcode_live_proof_blocked",
    ),
    confirmedNegativeNoAutoMatch: countOutcome(
      cases,
      "confirm_negative_must_remain_unmatched",
    ),
    keptAmbiguousManualReview: countOutcome(
      cases,
      "keep_ambiguous_manual_review",
    ),
    acceptedSourceReviewForPromotion: 0,
    promotionAllowed: cases.filter((goldCase) => goldCase.promotionAllowed).length,
  };
}

function collectInvalidReasons(input: {
  prep: SourceReviewDecisionInputPrepReport;
  queues: SourceReviewDecisionRecordingQueue[];
  cases: SourceReviewDecisionRecordingCase[];
  totals: SourceReviewDecisionRecordingReport["totals"];
}): string[] {
  const reasons: string[] = [];

  if (input.prep.status !== "blocked_source_review_decision_input_prep") {
    reasons.push(`source_review_prep_status:${input.prep.status}`);
  }
  if (
    input.prep.exitPolicy.expectedCurrentState !==
    "blocked_valid_source_review_decision_input_prep"
  ) {
    reasons.push(
      `source_review_prep_expected_state:${input.prep.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.prep.exitPolicy.exitCode !== 0) {
    reasons.push(`source_review_prep_exit_code:${input.prep.exitPolicy.exitCode}`);
  }
  reasons.push(
    ...input.prep.exitPolicy.failureReasons.map(
      (reason) => `source_review_prep_failure:${reason}`,
    ),
  );

  collectCountReasons(input, reasons);
  collectOutcomeReasons(input, reasons);
  collectPromotionReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectCountReasons(
  input: {
    queues: SourceReviewDecisionRecordingQueue[];
    cases: SourceReviewDecisionRecordingCase[];
    totals: SourceReviewDecisionRecordingReport["totals"];
  },
  reasons: string[],
): void {
  if (input.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    reasons.push(`source_review_recording_case_count:${input.totals.cases}`);
  }
  if (
    input.totals.recordedSourceReviewDecisions !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    reasons.push(
      `source_review_recording_recorded_count:${input.totals.recordedSourceReviewDecisions}`,
    );
  }
  if (input.totals.missingSourceReviewDecisions !== 0) {
    reasons.push(
      `source_review_recording_missing_count:${input.totals.missingSourceReviewDecisions}`,
    );
  }
  if (
    input.totals.linkedHumanGoldLabelDecisions !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    reasons.push(
      `source_review_recording_human_context:${input.totals.linkedHumanGoldLabelDecisions}`,
    );
  }
  if (
    input.totals.confirmedStaticSourceEvidenceOnly !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.staticEvidenceReviewable
  ) {
    reasons.push("source_review_recording_static_evidence_total_drift");
  }
  if (
    input.totals.keptMissingSourceBlocker !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.sourceEvidenceMissing
  ) {
    reasons.push("source_review_recording_missing_source_total_drift");
  }
  if (
    input.totals.keptBarcodeLiveProofBlocked !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.barcodeLiveProofBlocked
  ) {
    reasons.push("source_review_recording_barcode_total_drift");
  }
  if (
    input.totals.confirmedNegativeNoAutoMatch !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.negativeSafety
  ) {
    reasons.push("source_review_recording_negative_total_drift");
  }
  if (
    input.totals.keptAmbiguousManualReview !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_QUEUE_TOTALS.ambiguousManualReview
  ) {
    reasons.push("source_review_recording_ambiguous_total_drift");
  }
  if (input.totals.acceptedSourceReviewForPromotion !== 0) {
    reasons.push(
      `source_review_recording_accepted_for_promotion:${input.totals.acceptedSourceReviewForPromotion}`,
    );
  }
  if (input.totals.promotionAllowed !== 0) {
    reasons.push(
      `source_review_recording_promotion_allowed:${input.totals.promotionAllowed}`,
    );
  }

  for (const queueId of STATIC_MVP_GOLD_SET_REVIEW_QUEUE_IDS) {
    const queue = input.queues.find((candidate) => candidate.queueId === queueId);
    const expected = queueTotalForId(queueId);

    if (!queue) {
      reasons.push(`source_review_recording_queue_missing:${queueId}`);
      continue;
    }
    if (queue.itemCount !== expected) {
      reasons.push(`source_review_recording_queue_total:${queueId}`);
    }
    if (queue.recordedSourceReviewDecisions !== queue.itemCount) {
      reasons.push(`source_review_recording_queue_recorded:${queueId}`);
    }
  }
}

function collectOutcomeReasons(
  input: {
    cases: SourceReviewDecisionRecordingCase[];
  },
  reasons: string[],
): void {
  for (const goldCase of input.cases) {
    const expected = outcomeForQueue(goldCase.reviewQueue);

    if (goldCase.sourceReviewDecision.state !== "recorded_conservative") {
      reasons.push(`source_review_recording_state:${goldCase.caseId}`);
    }
    if (goldCase.sourceReviewDecision.outcome !== expected) {
      reasons.push(`source_review_recording_outcome:${goldCase.caseId}`);
    }
    if (goldCase.humanGoldLabelDecision === null) {
      reasons.push(`source_review_recording_missing_human_context:${goldCase.caseId}`);
    }
    if (goldCase.sourceReviewDecision.reviewerId !== REVIEWER_ID) {
      reasons.push(`source_review_recording_reviewer:${goldCase.caseId}`);
    }
    if (goldCase.sourceReviewDecision.reviewedAt !== RECORDED_AT) {
      reasons.push(`source_review_recording_reviewed_at:${goldCase.caseId}`);
    }
  }
}

function collectPromotionReasons(
  input: {
    cases: SourceReviewDecisionRecordingCase[];
  },
  reasons: string[],
): void {
  for (const goldCase of input.cases) {
    if (goldCase.promotionAllowed) {
      reasons.push(`source_review_recording_case_promoted:${goldCase.caseId}`);
    }

    for (const [key, value] of Object.entries(goldCase.approvalFlags)) {
      if (value) {
        reasons.push(
          `source_review_recording_promoted_flag:${goldCase.caseId}.${key}`,
        );
      }
    }
  }
}

function countOutcome(
  cases: SourceReviewDecisionRecordingCase[],
  outcome: GoldSetSourceReviewAllowedOutcome,
): number {
  return cases.filter((goldCase) => goldCase.sourceReviewDecision.outcome === outcome)
    .length;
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

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
