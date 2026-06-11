import type { GoldSetCaseType } from "./gold-set-evaluator";
import type {
  GoldSetStaticCaseCoverage,
  GoldSetStaticCoverageReport,
  GoldSetStaticCoverageStatus,
} from "./gold-set-static-coverage";

export type GoldSetReviewTriageStatus =
  | "blocked_gold_set_review_triage"
  | "invalid_gold_set_review_triage";

export type GoldSetReviewQueueId =
  | "static_evidence_reviewable"
  | "source_evidence_missing"
  | "barcode_live_proof_blocked"
  | "negative_safety"
  | "ambiguous_manual_review"
  | "invalid_contracts";

export type GoldSetReviewAction =
  | "review_static_source_evidence"
  | "collect_or_scope_source_evidence"
  | "resolve_barcode_or_live_proof_blocker"
  | "preserve_negative_unmatched"
  | "manual_ambiguity_review"
  | "fix_invalid_gold_case_contract";

export interface GoldSetReviewQueueItem {
  caseId: string;
  caseType: GoldSetCaseType;
  expectedCanonicalKey: string | null;
  coverageStatus: GoldSetStaticCoverageStatus;
  reviewAction: GoldSetReviewAction;
  evidenceSummary: {
    staticCanonicalCovered: boolean;
    staticSourceRowsCovered: number;
    inactiveBarcodeAliasCovered: boolean;
    resolvedBarcode: string | null;
  };
  blockers: string[];
  safetyFlags: {
    mayEvaluateRuntime: false;
    mayActivateAliases: false;
    mayPromoteLiveProof: false;
    mayAutoAccept: false;
  };
}

export type GoldSetReviewQueues = Record<
  GoldSetReviewQueueId,
  GoldSetReviewQueueItem[]
>;

export interface GoldSetReviewTriagePacket {
  status: GoldSetReviewTriageStatus;
  artifactVersion: "1.0";
  sourceReport: {
    goldSetStaticCoverageStatus: GoldSetStaticCoverageReport["status"];
  };
  totals: {
    cases: number;
    staticEvidenceReviewable: number;
    sourceEvidenceMissing: number;
    barcodeLiveProofBlocked: number;
    negativeSafety: number;
    ambiguousManualReview: number;
    invalidContracts: number;
    evaluatorReady: 0;
    liveProofReady: 0;
    autoAcceptAllowed: 0;
  };
  queues: GoldSetReviewQueues;
  partition: {
    assignedCaseCount: number;
    duplicateCaseIds: string[];
    unassignedCaseIds: string[];
  };
  invariants: {
    mayEvaluateRuntime: false;
    mayActivateAliases: false;
    mayPromoteLiveProof: false;
    mayAutoAccept: false;
    mutatesArtifacts: false;
    usesDatabase: false;
  };
  blockers: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_gold_set_review_triage";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

interface QueueAssignment {
  queueId: GoldSetReviewQueueId;
  reviewAction: GoldSetReviewAction;
}

const QUEUE_IDS: GoldSetReviewQueueId[] = [
  "static_evidence_reviewable",
  "source_evidence_missing",
  "barcode_live_proof_blocked",
  "negative_safety",
  "ambiguous_manual_review",
  "invalid_contracts",
];

const FALSE_INVARIANTS = {
  mayEvaluateRuntime: false,
  mayActivateAliases: false,
  mayPromoteLiveProof: false,
  mayAutoAccept: false,
} as const;

const REPORT_INVARIANTS = {
  ...FALSE_INVARIANTS,
  mutatesArtifacts: false,
  usesDatabase: false,
} as const;

export function buildGoldSetReviewTriagePacket(
  coverageReport: GoldSetStaticCoverageReport,
): GoldSetReviewTriagePacket {
  const queues = emptyQueues();
  const unassignedCaseIds: string[] = [];

  for (const coverageCase of coverageReport.caseCoverage) {
    const assignment = assignQueue(coverageCase.status);

    if (!assignment) {
      unassignedCaseIds.push(coverageCase.caseId);
      continue;
    }

    queues[assignment.queueId].push(toQueueItem(coverageCase, assignment));
  }

  const partition = buildPartition(coverageReport.caseCoverage, queues, unassignedCaseIds);
  const failureReasons = collectFailureReasons(coverageReport, queues, partition);
  const status =
    failureReasons.length > 0
      ? "invalid_gold_set_review_triage"
      : "blocked_gold_set_review_triage";

  return {
    status,
    artifactVersion: "1.0",
    sourceReport: {
      goldSetStaticCoverageStatus: coverageReport.status,
    },
    totals: {
      cases: coverageReport.totals.cases,
      staticEvidenceReviewable: queues.static_evidence_reviewable.length,
      sourceEvidenceMissing: queues.source_evidence_missing.length,
      barcodeLiveProofBlocked: queues.barcode_live_proof_blocked.length,
      negativeSafety: queues.negative_safety.length,
      ambiguousManualReview: queues.ambiguous_manual_review.length,
      invalidContracts: queues.invalid_contracts.length,
      evaluatorReady: coverageReport.totals.runtimeEvaluatorReady,
      liveProofReady: coverageReport.totals.liveProofReady,
      autoAcceptAllowed: coverageReport.totals.autoAcceptAllowed,
    },
    queues,
    partition,
    invariants: { ...REPORT_INVARIANTS },
    blockers: [...coverageReport.coverageBlockers],
    exitPolicy: {
      expectedCurrentState: "blocked_valid_gold_set_review_triage",
      exitCode: failureReasons.length === 0 ? 0 : 1,
      failureReasons,
    },
  };
}

function emptyQueues(): GoldSetReviewQueues {
  return {
    static_evidence_reviewable: [],
    source_evidence_missing: [],
    barcode_live_proof_blocked: [],
    negative_safety: [],
    ambiguous_manual_review: [],
    invalid_contracts: [],
  };
}

function assignQueue(
  status: GoldSetStaticCoverageStatus,
): QueueAssignment | null {
  switch (status) {
    case "covered_static_positive":
      return {
        queueId: "static_evidence_reviewable",
        reviewAction: "review_static_source_evidence",
      };
    case "blocked_missing_static_canonical":
      return {
        queueId: "source_evidence_missing",
        reviewAction: "collect_or_scope_source_evidence",
      };
    case "blocked_missing_resolved_barcode":
    case "blocked_missing_inactive_barcode_alias":
    case "blocked_barcode_not_live_proof_allowed":
      return {
        queueId: "barcode_live_proof_blocked",
        reviewAction: "resolve_barcode_or_live_proof_blocker",
      };
    case "safe_unmatched_negative":
      return {
        queueId: "negative_safety",
        reviewAction: "preserve_negative_unmatched",
      };
    case "safe_review_only_ambiguous":
      return {
        queueId: "ambiguous_manual_review",
        reviewAction: "manual_ambiguity_review",
      };
    case "invalid_gold_case_contract":
      return {
        queueId: "invalid_contracts",
        reviewAction: "fix_invalid_gold_case_contract",
      };
    default:
      return null;
  }
}

function toQueueItem(
  coverageCase: GoldSetStaticCaseCoverage,
  assignment: QueueAssignment,
): GoldSetReviewQueueItem {
  return {
    caseId: coverageCase.caseId,
    caseType: coverageCase.caseType,
    expectedCanonicalKey: coverageCase.expectedCanonicalKey,
    coverageStatus: coverageCase.status,
    reviewAction: assignment.reviewAction,
    evidenceSummary: {
      staticCanonicalCovered: coverageCase.staticCanonicalCovered,
      staticSourceRowsCovered: coverageCase.staticSourceRowsCovered,
      inactiveBarcodeAliasCovered: coverageCase.inactiveBarcodeAliasCovered,
      resolvedBarcode: coverageCase.resolvedBarcode,
    },
    blockers: [...coverageCase.blockers],
    safetyFlags: {
      mayEvaluateRuntime: coverageCase.mayEvaluateRuntime,
      mayActivateAliases: coverageCase.mayActivateAliases,
      mayPromoteLiveProof: coverageCase.mayPromoteLiveProof,
      mayAutoAccept: coverageCase.mayAutoAccept,
    },
  };
}

function buildPartition(
  sourceCases: GoldSetStaticCaseCoverage[],
  queues: GoldSetReviewQueues,
  unassignedCaseIds: string[],
): GoldSetReviewTriagePacket["partition"] {
  const assignedCaseIds = QUEUE_IDS.flatMap((queueId) =>
    queues[queueId].map((item) => item.caseId),
  );
  const duplicateCaseIds = assignedCaseIds.filter(
    (caseId, index) => assignedCaseIds.indexOf(caseId) !== index,
  );
  const assignedCaseIdSet = new Set(assignedCaseIds);
  const missingCaseIds = sourceCases
    .map((coverageCase) => coverageCase.caseId)
    .filter((caseId) => !assignedCaseIdSet.has(caseId));

  return {
    assignedCaseCount: assignedCaseIds.length,
    duplicateCaseIds: uniqueStrings(duplicateCaseIds),
    unassignedCaseIds: uniqueStrings([...unassignedCaseIds, ...missingCaseIds]),
  };
}

function collectFailureReasons(
  coverageReport: GoldSetStaticCoverageReport,
  queues: GoldSetReviewQueues,
  partition: GoldSetReviewTriagePacket["partition"],
): string[] {
  const failureReasons: string[] = [];

  if (coverageReport.status === "invalid_static_gold_set_coverage") {
    failureReasons.push("invalid_static_gold_set_coverage");
  }

  if (
    coverageReport.totals.invalidGoldCaseContracts > 0 ||
    queues.invalid_contracts.length > 0
  ) {
    failureReasons.push("invalid_gold_case_contracts_present");
  }

  if (partition.duplicateCaseIds.length > 0) {
    failureReasons.push("partition_duplicate_case_ids");
  }

  if (partition.unassignedCaseIds.length > 0) {
    failureReasons.push("partition_unassigned_case_ids");
  }

  if (coverageReport.caseCoverage.length !== coverageReport.totals.cases) {
    failureReasons.push("partition_case_count_mismatch");
  }

  if (
    coverageReport.totals.runtimeEvaluatorReady > 0 ||
    coverageReport.totals.liveProofReady > 0 ||
    coverageReport.totals.autoAcceptAllowed > 0 ||
    hasPromotedReadinessBlocker(coverageReport.coverageBlockers)
  ) {
    failureReasons.push("readiness_counts_promoted");
  }

  collectPromotedFlags(
    {
      mayEvaluateRuntime: coverageReport.mayEvaluateRuntime,
      mayActivateAliases: coverageReport.mayActivateAliases,
      mayPromoteLiveProof: coverageReport.mayPromoteLiveProof,
      mayAutoAccept: coverageReport.mayAutoAccept,
    },
    "report",
    failureReasons,
  );

  for (const queueId of QUEUE_IDS) {
    for (const item of queues[queueId]) {
      collectPromotedFlags(
        item.safetyFlags,
        `${queueId}.${item.caseId}`,
        failureReasons,
      );
    }
  }

  return uniqueStrings(failureReasons);
}

function collectPromotedFlags(
  flags: Record<string, boolean>,
  prefix: string,
  failureReasons: string[],
): void {
  for (const [key, value] of Object.entries(flags)) {
    if (value) {
      failureReasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function hasPromotedReadinessBlocker(blockers: readonly string[]): boolean {
  return blockers.some(
    (blocker) =>
      blocker.includes("ready_for_evaluator must stay false") ||
      blocker.includes("ready_for_live_proof must stay false") ||
      blocker.includes("auto_accept_allowed must stay false"),
  );
}

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
