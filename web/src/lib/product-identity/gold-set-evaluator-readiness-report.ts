import {
  evaluateGoldSetReadiness,
  type GoldSetArtifact,
  type GoldSetCase,
  type GoldSetCaseType,
  type GoldSetEvaluationReport,
} from "./gold-set-evaluator";
import {
  evaluateGoldSetStaticCoverage,
  type GoldSetStaticCaseCoverage,
  type GoldSetStaticCoverageReport,
  type GoldSetStaticCoverageStatus,
} from "./gold-set-static-coverage";
import {
  buildGoldSetReviewTriagePacket,
  type GoldSetReviewQueueId,
  type GoldSetReviewQueueItem,
  type GoldSetReviewTriagePacket,
} from "./gold-set-review-triage";
import {
  evaluateStaticSourceOfTruthReadiness,
  type StaticSourceOfTruthIndex,
  type StaticSourceOfTruthReadinessReport,
} from "./source-of-truth-evaluator";

export type GoldSetEvaluatorReadinessStatus =
  | "blocked_static_gold_set_evaluator_readiness"
  | "invalid_static_gold_set_evaluator_readiness";

export type GoldSetEvaluatorReadinessBucket =
  | "static_evidence_reviewable_not_evaluator_ready"
  | "source_evidence_missing"
  | "barcode_live_proof_blocked"
  | "negative_safety_not_evaluator_ready"
  | "ambiguous_manual_review_not_evaluator_ready"
  | "invalid_contract";

export type GoldSetOfflineScorerReadiness =
  | "metadata_only_available"
  | "metadata_only_not_applicable"
  | "metadata_only_blocked_missing_static_evidence"
  | "metadata_only_blocked_barcode_live_proof"
  | "metadata_only_manual_review_required";

export interface GoldSetEvaluatorReadinessCase {
  caseId: string;
  caseType: GoldSetCaseType;
  expectedCanonicalKey: string | null;
  bucket: GoldSetEvaluatorReadinessBucket;
  coverageStatus: GoldSetStaticCoverageStatus;
  reviewQueue: GoldSetReviewQueueId;
  staticEvidence: {
    staticCanonicalCovered: boolean;
    staticSourceRowsCovered: number;
    inactiveBarcodeAliasCovered: boolean;
    resolvedBarcode: string | null;
  };
  offlineScorerReadiness: {
    status: GoldSetOfflineScorerReadiness;
    scorerContractAvailable: true;
    candidateScoringExecuted: false;
    scoreBand: null;
    strongReviewCandidateAccepted: false;
    reasons: string[];
  };
  readinessFlags: {
    readyForEvaluator: false;
    readyForLiveProof: false;
    mayEvaluateRuntime: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayAutoAccept: false;
    mayPromoteGoldSet: false;
  };
  blockers: string[];
}

export interface GoldSetEvaluatorReadinessReport {
  artifactKind: "db_independent_static_gold_set_evaluator_readiness";
  artifactVersion: "1.0";
  status: GoldSetEvaluatorReadinessStatus;
  sourceReports: {
    goldSetStatus: GoldSetEvaluationReport["status"];
    staticCoverageStatus: GoldSetStaticCoverageReport["status"];
    reviewTriageStatus: GoldSetReviewTriagePacket["status"];
    sourceOfTruthStatus: StaticSourceOfTruthReadinessReport["status"];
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
    runtimeMatchReady: 0;
    aliasActivationReady: 0;
    offlineScorerCandidateScoresExecuted: 0;
  };
  cases: GoldSetEvaluatorReadinessCase[];
  aggregateReadiness: {
    mayConnectToDatabase: false;
    maySeedDb: false;
    mayRunImportScript: false;
    mayReadSeedPayload: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayEvaluateRuntime: false;
    mayAutoAccept: false;
    mayPromoteGoldSet: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayDownloadSources: false;
  };
  offlineScorerContract: {
    module: "offline-match-scorer";
    availableForMetadata: true;
    candidateScoringExecuted: false;
    strongReviewCandidateIsAcceptance: false;
    mayAutoAccept: false;
    mayActivateAlias: false;
    mayMatchRuntime: false;
    mayPromoteGoldSet: false;
    blockedUntil: string[];
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_static_gold_set_evaluator_readiness";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

type QueueAssignmentByCaseId = ReadonlyMap<
  string,
  {
    queueId: GoldSetReviewQueueId;
    item: GoldSetReviewQueueItem;
  }
>;

const REVIEW_QUEUE_IDS: GoldSetReviewQueueId[] = [
  "static_evidence_reviewable",
  "source_evidence_missing",
  "barcode_live_proof_blocked",
  "negative_safety",
  "ambiguous_manual_review",
  "invalid_contracts",
];

const EXPECTED_GOLD_SET_CASE_COUNTS: Record<GoldSetCaseType, number> = {
  positive_alias: 30,
  barcode_positive: 8,
  negative_near_miss: 12,
  ambiguous_no_auto_match: 2,
};

const EXPECTED_GOLD_SET_CASES = Object.values(
  EXPECTED_GOLD_SET_CASE_COUNTS,
).reduce((total, count) => total + count, 0);

const BUCKET_BY_QUEUE: Record<
  GoldSetReviewQueueId,
  GoldSetEvaluatorReadinessBucket
> = {
  static_evidence_reviewable: "static_evidence_reviewable_not_evaluator_ready",
  source_evidence_missing: "source_evidence_missing",
  barcode_live_proof_blocked: "barcode_live_proof_blocked",
  negative_safety: "negative_safety_not_evaluator_ready",
  ambiguous_manual_review: "ambiguous_manual_review_not_evaluator_ready",
  invalid_contracts: "invalid_contract",
};

const FALSE_CASE_READINESS_FLAGS: GoldSetEvaluatorReadinessCase["readinessFlags"] = {
  readyForEvaluator: false,
  readyForLiveProof: false,
  mayEvaluateRuntime: false,
  mayActivateAliases: false,
  mayMatchRuntime: false,
  mayAutoAccept: false,
  mayPromoteGoldSet: false,
};

const FALSE_AGGREGATE_READINESS: GoldSetEvaluatorReadinessReport["aggregateReadiness"] = {
  mayConnectToDatabase: false,
  maySeedDb: false,
  mayRunImportScript: false,
  mayReadSeedPayload: false,
  mayActivateAliases: false,
  mayMatchRuntime: false,
  mayEvaluateRuntime: false,
  mayAutoAccept: false,
  mayPromoteGoldSet: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayDownloadSources: false,
};

const OFFLINE_SCORER_BLOCKED_UNTIL = [
  "gold_set_human_review_complete",
  "static_source_evidence_reviewed",
  "barcode_live_proof_complete",
  "runtime_matcher_slice_approved",
  "alias_activation_policy_approved",
] as const;

export function buildGoldSetEvaluatorReadinessReport(
  goldSet: GoldSetArtifact,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetEvaluatorReadinessReport {
  const goldSetReport = evaluateGoldSetReadiness(goldSet);
  const sourceOfTruthReport =
    evaluateStaticSourceOfTruthReadiness(sourceOfTruthIndex);
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );
  const reviewTriagePacket =
    buildGoldSetReviewTriagePacket(staticCoverageReport);
  const queueAssignments = buildQueueAssignments(reviewTriagePacket);
  const goldCasesById = new Map(goldSet.cases.map((goldCase) => [goldCase.case_id, goldCase]));
  const evaluationCasesById = new Map(
    goldSetReport.cases.map((goldCase) => [goldCase.caseId, goldCase]),
  );
  const cases = staticCoverageReport.caseCoverage.map((coverageCase) =>
    buildReadinessCase({
      coverageCase,
      queueAssignments,
      goldCase: goldCasesById.get(coverageCase.caseId),
      evaluationCase: evaluationCasesById.get(coverageCase.caseId),
    }),
  );
  const invalidReasons = collectInvalidReasons({
    goldSet,
    goldSetReport,
    sourceOfTruthReport,
    staticCoverageReport,
    reviewTriagePacket,
    cases,
  });
  const failureReasons = [...invalidReasons];
  const status =
    failureReasons.length > 0
      ? "invalid_static_gold_set_evaluator_readiness"
      : "blocked_static_gold_set_evaluator_readiness";

  return {
    artifactKind: "db_independent_static_gold_set_evaluator_readiness",
    artifactVersion: "1.0",
    status,
    sourceReports: {
      goldSetStatus: goldSetReport.status,
      staticCoverageStatus: staticCoverageReport.status,
      reviewTriageStatus: reviewTriagePacket.status,
      sourceOfTruthStatus: sourceOfTruthReport.status,
    },
    totals: summarizeCases(cases),
    cases,
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    offlineScorerContract: {
      module: "offline-match-scorer",
      availableForMetadata: true,
      candidateScoringExecuted: false,
      strongReviewCandidateIsAcceptance: false,
      mayAutoAccept: false,
      mayActivateAlias: false,
      mayMatchRuntime: false,
      mayPromoteGoldSet: false,
      blockedUntil: [...OFFLINE_SCORER_BLOCKED_UNTIL],
    },
    blockers: collectReportBlockers({
      goldSet,
      sourceOfTruthReport,
      staticCoverageReport,
      reviewTriagePacket,
    }),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_static_gold_set_evaluator_readiness",
      exitCode: failureReasons.length === 0 ? 0 : 1,
      failureReasons,
    },
  };
}

function buildReadinessCase(input: {
  coverageCase: GoldSetStaticCaseCoverage;
  queueAssignments: QueueAssignmentByCaseId;
  goldCase: GoldSetCase | undefined;
  evaluationCase: GoldSetEvaluationReport["cases"][number] | undefined;
}): GoldSetEvaluatorReadinessCase {
  const { coverageCase, evaluationCase, goldCase, queueAssignments } = input;
  const assignment = queueAssignments.get(coverageCase.caseId);
  const reviewQueue = assignment?.queueId ?? "invalid_contracts";
  const bucket = BUCKET_BY_QUEUE[reviewQueue];
  const blockers = uniqueStrings([
    ...(goldCase?.blockers ?? ["gold_case_missing_from_artifact"]),
    ...(evaluationCase?.blockedReasons ?? []),
    ...coverageCase.blockers,
    ...(assignment?.item.blockers ?? []),
  ]);

  return {
    caseId: coverageCase.caseId,
    caseType: coverageCase.caseType,
    expectedCanonicalKey: coverageCase.expectedCanonicalKey,
    bucket,
    coverageStatus: coverageCase.status,
    reviewQueue,
    staticEvidence: {
      staticCanonicalCovered: coverageCase.staticCanonicalCovered,
      staticSourceRowsCovered: coverageCase.staticSourceRowsCovered,
      inactiveBarcodeAliasCovered: coverageCase.inactiveBarcodeAliasCovered,
      resolvedBarcode: coverageCase.resolvedBarcode,
    },
    offlineScorerReadiness: buildOfflineScorerReadiness(bucket),
    readinessFlags: { ...FALSE_CASE_READINESS_FLAGS },
    blockers,
  };
}

function buildOfflineScorerReadiness(
  bucket: GoldSetEvaluatorReadinessBucket,
): GoldSetEvaluatorReadinessCase["offlineScorerReadiness"] {
  switch (bucket) {
    case "static_evidence_reviewable_not_evaluator_ready":
      return offlineScorerReadiness("metadata_only_available", [
        "static_source_evidence_available_for_future_review",
        "candidate_scoring_not_executed",
        "human_gold_label_review_required_before_evaluator_use",
      ]);
    case "source_evidence_missing":
      return offlineScorerReadiness(
        "metadata_only_blocked_missing_static_evidence",
        [
          "static_source_evidence_missing",
          "candidate_scoring_not_executed",
          "source_evidence_required_before_scorer_review",
        ],
      );
    case "barcode_live_proof_blocked":
      return offlineScorerReadiness("metadata_only_blocked_barcode_live_proof", [
        "barcode_live_proof_required",
        "candidate_scoring_not_executed",
        "barcode_alias_activation_blocked",
      ]);
    case "negative_safety_not_evaluator_ready":
      return offlineScorerReadiness("metadata_only_not_applicable", [
        "negative_case_expected_to_remain_unmatched",
        "candidate_scoring_not_executed",
        "false_positive_prevention_case",
      ]);
    case "ambiguous_manual_review_not_evaluator_ready":
      return offlineScorerReadiness("metadata_only_manual_review_required", [
        "ambiguous_case_requires_manual_review",
        "candidate_scoring_not_executed",
        "no_auto_match_allowed",
      ]);
    case "invalid_contract":
      return offlineScorerReadiness("metadata_only_manual_review_required", [
        "invalid_gold_case_contract",
        "candidate_scoring_not_executed",
        "contract_must_be_fixed_before_scorer_review",
      ]);
  }
}

function offlineScorerReadiness(
  status: GoldSetOfflineScorerReadiness,
  reasons: string[],
): GoldSetEvaluatorReadinessCase["offlineScorerReadiness"] {
  return {
    status,
    scorerContractAvailable: true,
    candidateScoringExecuted: false,
    scoreBand: null,
    strongReviewCandidateAccepted: false,
    reasons,
  };
}

function buildQueueAssignments(
  packet: GoldSetReviewTriagePacket,
): QueueAssignmentByCaseId {
  const assignments = new Map<
    string,
    {
      queueId: GoldSetReviewQueueId;
      item: GoldSetReviewQueueItem;
    }
  >();

  for (const queueId of REVIEW_QUEUE_IDS) {
    for (const item of packet.queues[queueId]) {
      assignments.set(item.caseId, { queueId, item });
    }
  }

  return assignments;
}

function summarizeCases(
  cases: GoldSetEvaluatorReadinessCase[],
): GoldSetEvaluatorReadinessReport["totals"] {
  return {
    cases: cases.length,
    staticEvidenceReviewable: countBucket(
      cases,
      "static_evidence_reviewable_not_evaluator_ready",
    ),
    sourceEvidenceMissing: countBucket(cases, "source_evidence_missing"),
    barcodeLiveProofBlocked: countBucket(cases, "barcode_live_proof_blocked"),
    negativeSafety: countBucket(cases, "negative_safety_not_evaluator_ready"),
    ambiguousManualReview: countBucket(
      cases,
      "ambiguous_manual_review_not_evaluator_ready",
    ),
    invalidContracts: countBucket(cases, "invalid_contract"),
    evaluatorReady: 0,
    liveProofReady: 0,
    autoAcceptAllowed: 0,
    runtimeMatchReady: 0,
    aliasActivationReady: 0,
    offlineScorerCandidateScoresExecuted: 0,
  };
}

function countBucket(
  cases: GoldSetEvaluatorReadinessCase[],
  bucket: GoldSetEvaluatorReadinessBucket,
): number {
  return cases.filter((goldCase) => goldCase.bucket === bucket).length;
}

function collectInvalidReasons(input: {
  goldSet: GoldSetArtifact;
  goldSetReport: GoldSetEvaluationReport;
  sourceOfTruthReport: StaticSourceOfTruthReadinessReport;
  staticCoverageReport: GoldSetStaticCoverageReport;
  reviewTriagePacket: GoldSetReviewTriagePacket;
  cases: GoldSetEvaluatorReadinessCase[];
}): string[] {
  const {
    cases,
    goldSet,
    goldSetReport,
    reviewTriagePacket,
    sourceOfTruthReport,
    staticCoverageReport,
  } = input;
  const reasons: string[] = [];

  reasons.push(...collectGoldSetLedgerInvariantReasons(goldSet, goldSetReport));

  if (goldSetReport.failures.length > 0) {
    reasons.push("invalid_gold_set_readiness");
    reasons.push(...goldSetReport.failures.map((failure) => `gold_set:${failure}`));
  }

  if (sourceOfTruthReport.status === "invalid_fixture") {
    reasons.push("invalid_static_source_of_truth_readiness");
    reasons.push(
      ...sourceOfTruthReport.integrityFailures.map(
        (failure) => `source_truth:${failure}`,
      ),
    );
  }

  if (staticCoverageReport.status === "invalid_static_gold_set_coverage") {
    reasons.push("invalid_static_gold_set_coverage");
  }

  if (reviewTriagePacket.status === "invalid_gold_set_review_triage") {
    reasons.push("invalid_gold_set_review_triage");
  }

  reasons.push(...reviewTriagePacket.exitPolicy.failureReasons);

  if (cases.length !== staticCoverageReport.totals.cases) {
    reasons.push("partition_case_count_mismatch");
  }

  if (reviewTriagePacket.partition.duplicateCaseIds.length > 0) {
    reasons.push("partition_duplicate_case_ids");
  }

  if (reviewTriagePacket.partition.unassignedCaseIds.length > 0) {
    reasons.push("partition_unassigned_case_ids");
  }

  if (
    goldSetReport.totals.evaluatorReady > 0 ||
    goldSetReport.totals.liveProofReady > 0 ||
    goldSetReport.totals.autoAcceptAllowed > 0 ||
    staticCoverageReport.totals.runtimeEvaluatorReady > 0 ||
    staticCoverageReport.totals.liveProofReady > 0 ||
    staticCoverageReport.totals.autoAcceptAllowed > 0 ||
    reviewTriagePacket.totals.evaluatorReady > 0 ||
    reviewTriagePacket.totals.liveProofReady > 0 ||
    reviewTriagePacket.totals.autoAcceptAllowed > 0
  ) {
    reasons.push("readiness_counts_promoted");
  }

  return uniqueStrings(reasons);
}

function collectGoldSetLedgerInvariantReasons(
  goldSet: GoldSetArtifact,
  goldSetReport: GoldSetEvaluationReport,
): string[] {
  const reasons: string[] = [];
  const actualTypeCounts = countGoldSetCaseTypes(goldSet.cases);
  const summary = goldSet.validation_summary;

  if (goldSet.cases.length !== EXPECTED_GOLD_SET_CASES) {
    reasons.push(
      `gold_set_case_count_mismatch:expected_${EXPECTED_GOLD_SET_CASES}_actual_${goldSet.cases.length}`,
    );
  }

  if (summary.case_count !== goldSet.cases.length) {
    reasons.push(
      `gold_set_summary_case_count_mismatch:summary_${summary.case_count}_actual_${goldSet.cases.length}`,
    );
  }

  if (summary.case_count !== EXPECTED_GOLD_SET_CASES) {
    reasons.push(
      `gold_set_summary_expected_case_count_mismatch:expected_${EXPECTED_GOLD_SET_CASES}_summary_${summary.case_count}`,
    );
  }

  for (const caseType of Object.keys(
    EXPECTED_GOLD_SET_CASE_COUNTS,
  ) as GoldSetCaseType[]) {
    const expected = EXPECTED_GOLD_SET_CASE_COUNTS[caseType];
    const actual = actualTypeCounts[caseType];
    const declared = summary.case_type_counts[caseType];

    if (actual !== expected) {
      reasons.push(
        `gold_set_case_type_count_mismatch:${caseType}:expected_${expected}_actual_${actual}`,
      );
    }

    if (declared !== actual) {
      reasons.push(
        `gold_set_summary_case_type_count_mismatch:${caseType}:summary_${declared}_actual_${actual}`,
      );
    }
  }

  if (summary.ready_for_evaluator_count !== goldSetReport.totals.evaluatorReady) {
    reasons.push(
      `gold_set_summary_ready_for_evaluator_count_mismatch:summary_${summary.ready_for_evaluator_count}_actual_${goldSetReport.totals.evaluatorReady}`,
    );
  }

  if (summary.ready_for_live_proof_count !== goldSetReport.totals.liveProofReady) {
    reasons.push(
      `gold_set_summary_ready_for_live_proof_count_mismatch:summary_${summary.ready_for_live_proof_count}_actual_${goldSetReport.totals.liveProofReady}`,
    );
  }

  if (summary.auto_accept_allowed_count !== goldSetReport.totals.autoAcceptAllowed) {
    reasons.push(
      `gold_set_summary_auto_accept_allowed_count_mismatch:summary_${summary.auto_accept_allowed_count}_actual_${goldSetReport.totals.autoAcceptAllowed}`,
    );
  }

  return reasons;
}

function countGoldSetCaseTypes(
  cases: readonly GoldSetCase[],
): Record<GoldSetCaseType, number> {
  const counts: Record<GoldSetCaseType, number> = {
    positive_alias: 0,
    barcode_positive: 0,
    negative_near_miss: 0,
    ambiguous_no_auto_match: 0,
  };

  for (const goldCase of cases) {
    counts[goldCase.case_type] += 1;
  }

  return counts;
}

function collectReportBlockers(input: {
  goldSet: GoldSetArtifact;
  sourceOfTruthReport: StaticSourceOfTruthReadinessReport;
  staticCoverageReport: GoldSetStaticCoverageReport;
  reviewTriagePacket: GoldSetReviewTriagePacket;
}): string[] {
  const { goldSet, reviewTriagePacket, sourceOfTruthReport, staticCoverageReport } =
    input;

  return uniqueStrings([
    ...goldSet.blocked_next_steps.map((blocker) => `gold_set:${blocker}`),
    ...sourceOfTruthReport.blockedReasons.map(
      (blocker) => `source_truth:${blocker}`,
    ),
    ...staticCoverageReport.coverageBlockers.map(
      (blocker) => `static_coverage:${blocker}`,
    ),
    ...reviewTriagePacket.blockers.map((blocker) => `review_triage:${blocker}`),
    ...OFFLINE_SCORER_BLOCKED_UNTIL.map(
      (blocker) => `offline_scorer:${blocker}`,
    ),
  ]);
}

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
