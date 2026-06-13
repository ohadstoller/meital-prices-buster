import type { GoldSetCaseType } from "./gold-set-evaluator";
import type {
  GoldSetReviewAction,
  GoldSetReviewQueueId,
  GoldSetReviewQueueItem,
  GoldSetReviewQueues,
  GoldSetReviewTriagePacket,
} from "./gold-set-review-triage";
import {
  inspectInactiveBarcodeAliasCandidate,
  lookupCanonicalProductByKey,
  type StaticBarcodeAliasInspectionResult,
  type StaticCanonicalLookupResult,
  type StaticSourceOfTruthIndex,
  type StaticSourceProductRow,
} from "./source-of-truth-evaluator";

export type GoldSetSourceReviewPacketStatus =
  | "blocked_gold_set_source_review_packet"
  | "invalid_gold_set_source_review_packet";

export type GoldSetSourceReviewEvidenceStatus =
  | "static_source_evidence_present"
  | "static_source_evidence_missing"
  | "static_source_evidence_not_required"
  | "invalid_static_source_evidence";

export type GoldSetSourceReviewAllowedOutcome =
  | "confirm_static_source_evidence_only"
  | "request_more_source_evidence"
  | "keep_missing_source_blocker"
  | "keep_barcode_live_proof_blocked"
  | "confirm_negative_must_remain_unmatched"
  | "keep_ambiguous_manual_review"
  | "fix_invalid_contract";

export type GoldSetSourceReviewDisallowedOutcome =
  | "approve_gold_label"
  | "auto_accept_match"
  | "activate_alias"
  | "run_runtime_match"
  | "seed_database"
  | "promote_live_proof";

export interface GoldSetSourceReviewRowEvidence {
  sourceRowRef: string;
  chainKey: string;
  storeRef: string;
  sourceCandidateId: string;
  sourceItemCode: string;
  barcodeKind: string;
  sourceItemName: string;
  normalizedSourceItemName: string;
  brand: string | null;
  manufacturerName: string | null;
  quantityValue: number | null;
  quantityUnit: string | null;
  packCount: number | null;
  priceUpdateDate: string | null;
  identityFieldStatus: "accepted";
  rowReadiness: "fixture_only_not_import_ready";
}

export interface GoldSetSourceReviewCanonicalEvidence {
  status: GoldSetSourceReviewEvidenceStatus;
  canonicalKey: string | null;
  canonicalName: string | null;
  normalizedName: string | null;
  category: string | null;
  sharedGlobalBarcode: string | null;
  sourceRowRefs: string[];
  sourceRows: GoldSetSourceReviewRowEvidence[];
  missingReason: string | null;
}

export interface GoldSetSourceReviewBarcodeAliasEvidence {
  resolvedBarcode: string | null;
  status:
    | "inactive_barcode_alias_present"
    | "inactive_barcode_alias_missing"
    | "inactive_barcode_alias_not_required";
  canonicalKey: string | null;
  supportingStoreRefs: string[];
  activationBlockers: string[];
  mayActivate: false;
  mayAutoAccept: false;
  mayMatchRuntime: false;
  mayPromoteLiveProof: false;
  missingReason: string | null;
}

export interface GoldSetSourceReviewPrompt {
  reviewMode: "manual_only";
  requiredReview: string;
  allowedOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedOutcomes: GoldSetSourceReviewDisallowedOutcome[];
}

export interface GoldSetSourceReviewQueueItem {
  caseId: string;
  caseType: GoldSetCaseType;
  expectedCanonicalKey: string | null;
  queueId: GoldSetReviewQueueId;
  coverageStatus: GoldSetReviewQueueItem["coverageStatus"];
  reviewAction: GoldSetReviewAction;
  reviewPrompt: GoldSetSourceReviewPrompt;
  evidenceSummary: GoldSetReviewQueueItem["evidenceSummary"];
  sourceEvidence: GoldSetSourceReviewCanonicalEvidence;
  barcodeAliasEvidence: GoldSetSourceReviewBarcodeAliasEvidence;
  blockers: string[];
  safetyFlags: GoldSetReviewQueueItem["safetyFlags"];
}

export type GoldSetSourceReviewQueues = Record<
  GoldSetReviewQueueId,
  GoldSetSourceReviewQueueItem[]
>;

export interface GoldSetSourceReviewPacket {
  status: GoldSetSourceReviewPacketStatus;
  artifactVersion: "1.0";
  sourceReports: {
    goldSetReviewTriageStatus: GoldSetReviewTriagePacket["status"];
    goldSetStaticCoverageStatus: GoldSetReviewTriagePacket["sourceReport"]["goldSetStaticCoverageStatus"];
    staticSourceOfTruthIntegrityFailures: string[];
  };
  dataOwnership: {
    queueTruth: "gold_set_review_triage_packet";
    sourceEvidenceTruth: "static_source_of_truth_index";
    evaluatorReadinessTruth: "gold_set_evaluator_readiness_report";
  };
  totals: GoldSetReviewTriagePacket["totals"] & {
    staticSourceEvidencePresent: number;
    staticSourceEvidenceMissing: number;
    staticSourceEvidenceNotRequired: number;
    invalidSourceEvidence: number;
  };
  queues: GoldSetSourceReviewQueues;
  invariants: GoldSetReviewTriagePacket["invariants"] & {
    approvesGoldLabels: false;
    mutatesSourceTruth: false;
  };
  blockers: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_gold_set_source_review_packet";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

const QUEUE_IDS: GoldSetReviewQueueId[] = [
  "static_evidence_reviewable",
  "source_evidence_missing",
  "barcode_live_proof_blocked",
  "negative_safety",
  "ambiguous_manual_review",
  "invalid_contracts",
];

const DISALLOWED_OUTCOMES: GoldSetSourceReviewDisallowedOutcome[] = [
  "approve_gold_label",
  "auto_accept_match",
  "activate_alias",
  "run_runtime_match",
  "seed_database",
  "promote_live_proof",
];

const PACKET_INVARIANTS = {
  mayEvaluateRuntime: false,
  mayActivateAliases: false,
  mayPromoteLiveProof: false,
  mayAutoAccept: false,
  mutatesArtifacts: false,
  usesDatabase: false,
  approvesGoldLabels: false,
  mutatesSourceTruth: false,
} as const;

const REVIEW_RULES: Record<
  GoldSetReviewQueueId,
  {
    requiredReview: string;
    allowedOutcomes: GoldSetSourceReviewAllowedOutcome[];
  }
> = {
  static_evidence_reviewable: {
    requiredReview:
      "Inspect static canonical and source rows; keep runtime and evaluator gates blocked.",
    allowedOutcomes: [
      "confirm_static_source_evidence_only",
      "request_more_source_evidence",
    ],
  },
  source_evidence_missing: {
    requiredReview:
      "Collect accepted source evidence or keep the case out of evaluator scope.",
    allowedOutcomes: ["request_more_source_evidence", "keep_missing_source_blocker"],
  },
  barcode_live_proof_blocked: {
    requiredReview:
      "Inspect non-live barcode evidence and keep alias/live-proof promotion blocked.",
    allowedOutcomes: [
      "confirm_static_source_evidence_only",
      "keep_barcode_live_proof_blocked",
      "request_more_source_evidence",
    ],
  },
  negative_safety: {
    requiredReview:
      "Confirm this near-miss case must remain unmatched and cannot create an alias.",
    allowedOutcomes: ["confirm_negative_must_remain_unmatched"],
  },
  ambiguous_manual_review: {
    requiredReview:
      "Confirm this ambiguous case stays manual-review-only with no automatic match.",
    allowedOutcomes: ["keep_ambiguous_manual_review"],
  },
  invalid_contracts: {
    requiredReview:
      "Fix the gold-set or static-source contract before any downstream use.",
    allowedOutcomes: ["fix_invalid_contract"],
  },
};

export function buildGoldSetSourceReviewPacket(
  triagePacket: GoldSetReviewTriagePacket,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetSourceReviewPacket {
  const queues = mapQueues(triagePacket.queues, sourceOfTruthIndex);
  const sourceEvidenceCounts = summarizeSourceEvidence(queues);
  const failureReasons = collectFailureReasons(
    triagePacket,
    sourceOfTruthIndex,
    queues,
    sourceEvidenceCounts.invalidSourceEvidence,
  );
  const status =
    failureReasons.length > 0
      ? "invalid_gold_set_source_review_packet"
      : "blocked_gold_set_source_review_packet";

  return {
    status,
    artifactVersion: "1.0",
    sourceReports: {
      goldSetReviewTriageStatus: triagePacket.status,
      goldSetStaticCoverageStatus:
        triagePacket.sourceReport.goldSetStaticCoverageStatus,
      staticSourceOfTruthIntegrityFailures: [
        ...sourceOfTruthIndex.integrityFailures,
      ],
    },
    dataOwnership: {
      queueTruth: "gold_set_review_triage_packet",
      sourceEvidenceTruth: "static_source_of_truth_index",
      evaluatorReadinessTruth: "gold_set_evaluator_readiness_report",
    },
    totals: {
      ...triagePacket.totals,
      ...sourceEvidenceCounts,
    },
    queues,
    invariants: { ...PACKET_INVARIANTS },
    blockers: uniqueStrings([
      ...triagePacket.blockers,
      "gold_set_human_review_pending",
      "source_review_packet_manual_only",
      "evaluator_readiness_not_promoted_by_source_review_packet",
    ]),
    exitPolicy: {
      expectedCurrentState: "blocked_valid_gold_set_source_review_packet",
      exitCode: failureReasons.length === 0 ? 0 : 1,
      failureReasons,
    },
  };
}

function mapQueues(
  queues: GoldSetReviewQueues,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetSourceReviewQueues {
  return {
    static_evidence_reviewable: mapQueue(
      "static_evidence_reviewable",
      queues.static_evidence_reviewable,
      sourceOfTruthIndex,
    ),
    source_evidence_missing: mapQueue(
      "source_evidence_missing",
      queues.source_evidence_missing,
      sourceOfTruthIndex,
    ),
    barcode_live_proof_blocked: mapQueue(
      "barcode_live_proof_blocked",
      queues.barcode_live_proof_blocked,
      sourceOfTruthIndex,
    ),
    negative_safety: mapQueue(
      "negative_safety",
      queues.negative_safety,
      sourceOfTruthIndex,
    ),
    ambiguous_manual_review: mapQueue(
      "ambiguous_manual_review",
      queues.ambiguous_manual_review,
      sourceOfTruthIndex,
    ),
    invalid_contracts: mapQueue(
      "invalid_contracts",
      queues.invalid_contracts,
      sourceOfTruthIndex,
    ),
  };
}

function mapQueue(
  queueId: GoldSetReviewQueueId,
  queue: GoldSetReviewQueueItem[],
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetSourceReviewQueueItem[] {
  return queue.map((item) =>
    toSourceReviewItem(queueId, item, sourceOfTruthIndex),
  );
}

function toSourceReviewItem(
  queueId: GoldSetReviewQueueId,
  item: GoldSetReviewQueueItem,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetSourceReviewQueueItem {
  return {
    caseId: item.caseId,
    caseType: item.caseType,
    expectedCanonicalKey: item.expectedCanonicalKey,
    queueId,
    coverageStatus: item.coverageStatus,
    reviewAction: item.reviewAction,
    reviewPrompt: {
      reviewMode: "manual_only",
      requiredReview: REVIEW_RULES[queueId].requiredReview,
      allowedOutcomes: [...REVIEW_RULES[queueId].allowedOutcomes],
      disallowedOutcomes: [...DISALLOWED_OUTCOMES],
    },
    evidenceSummary: { ...item.evidenceSummary },
    sourceEvidence: buildSourceEvidence(item, sourceOfTruthIndex),
    barcodeAliasEvidence: buildBarcodeAliasEvidence(item, sourceOfTruthIndex),
    blockers: [...item.blockers],
    safetyFlags: { ...item.safetyFlags },
  };
}

function buildSourceEvidence(
  item: GoldSetReviewQueueItem,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetSourceReviewCanonicalEvidence {
  if (!item.expectedCanonicalKey) {
    return emptySourceEvidence({
      status:
        item.caseType === "negative_near_miss" ||
        item.caseType === "ambiguous_no_auto_match"
          ? "static_source_evidence_not_required"
          : "static_source_evidence_missing",
      canonicalKey: null,
      missingReason: "expected_canonical_key_missing",
    });
  }

  const canonicalResult = lookupCanonicalProductByKey(
    sourceOfTruthIndex,
    item.expectedCanonicalKey,
  );

  if (canonicalResult.status !== "found") {
    return emptySourceEvidence({
      status: expectedStaticEvidence(item)
        ? "invalid_static_source_evidence"
        : "static_source_evidence_missing",
      canonicalKey: item.expectedCanonicalKey,
      missingReason: canonicalResult.reason,
    });
  }

  return sourceEvidenceFromCanonicalResult(canonicalResult);
}

function buildBarcodeAliasEvidence(
  item: GoldSetReviewQueueItem,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
): GoldSetSourceReviewBarcodeAliasEvidence {
  const resolvedBarcode = item.evidenceSummary.resolvedBarcode;

  if (!resolvedBarcode) {
    return emptyBarcodeAliasEvidence({
      resolvedBarcode,
      status: "inactive_barcode_alias_not_required",
      missingReason: "resolved_barcode_missing_or_not_applicable",
    });
  }

  const aliasResult = inspectInactiveBarcodeAliasCandidate(
    sourceOfTruthIndex,
    resolvedBarcode,
  );

  if (aliasResult.status !== "found") {
    return emptyBarcodeAliasEvidence({
      resolvedBarcode,
      status: "inactive_barcode_alias_missing",
      missingReason: aliasResult.reason,
    });
  }

  return barcodeAliasEvidenceFromInspection(resolvedBarcode, aliasResult);
}

function sourceEvidenceFromCanonicalResult(
  canonicalResult: Extract<StaticCanonicalLookupResult, { status: "found" }>,
): GoldSetSourceReviewCanonicalEvidence {
  const { canonicalProduct, sourceRows } = canonicalResult;

  return {
    status: "static_source_evidence_present",
    canonicalKey: canonicalProduct.canonical_key,
    canonicalName: canonicalProduct.canonical_name,
    normalizedName: canonicalProduct.normalized_name,
    category: canonicalProduct.category,
    sharedGlobalBarcode: canonicalProduct.shared_global_barcode,
    sourceRowRefs: [...canonicalProduct.source_row_refs],
    sourceRows: sourceRows.map(toRowEvidence),
    missingReason: null,
  };
}

function barcodeAliasEvidenceFromInspection(
  resolvedBarcode: string,
  aliasResult: Extract<StaticBarcodeAliasInspectionResult, { status: "found" }>,
): GoldSetSourceReviewBarcodeAliasEvidence {
  return {
    resolvedBarcode,
    status: "inactive_barcode_alias_present",
    canonicalKey: aliasResult.canonicalProduct.canonical_key,
    supportingStoreRefs: [...aliasResult.aliasCandidate.supporting_store_refs],
    activationBlockers: [...aliasResult.blockedReasons],
    mayActivate: aliasResult.mayActivate,
    mayAutoAccept: aliasResult.mayAutoAccept,
    mayMatchRuntime: aliasResult.mayMatchRuntime,
    mayPromoteLiveProof: aliasResult.mayPromoteLiveProof,
    missingReason: null,
  };
}

function emptySourceEvidence({
  status,
  canonicalKey,
  missingReason,
}: {
  status: GoldSetSourceReviewEvidenceStatus;
  canonicalKey: string | null;
  missingReason: string;
}): GoldSetSourceReviewCanonicalEvidence {
  return {
    status,
    canonicalKey,
    canonicalName: null,
    normalizedName: null,
    category: null,
    sharedGlobalBarcode: null,
    sourceRowRefs: [],
    sourceRows: [],
    missingReason,
  };
}

function emptyBarcodeAliasEvidence({
  resolvedBarcode,
  status,
  missingReason,
}: {
  resolvedBarcode: string | null;
  status: GoldSetSourceReviewBarcodeAliasEvidence["status"];
  missingReason: string;
}): GoldSetSourceReviewBarcodeAliasEvidence {
  return {
    resolvedBarcode,
    status,
    canonicalKey: null,
    supportingStoreRefs: [],
    activationBlockers: [],
    mayActivate: false,
    mayAutoAccept: false,
    mayMatchRuntime: false,
    mayPromoteLiveProof: false,
    missingReason,
  };
}

function toRowEvidence(
  row: StaticSourceProductRow,
): GoldSetSourceReviewRowEvidence {
  return {
    sourceRowRef: row.source_row_ref,
    chainKey: row.chain_key,
    storeRef: row.store_ref,
    sourceCandidateId: row.source_candidate_id,
    sourceItemCode: row.source_item_code,
    barcodeKind: row.barcode_kind,
    sourceItemName: row.source_item_name,
    normalizedSourceItemName: row.normalized_source_item_name,
    brand: row.brand,
    manufacturerName: row.manufacturer_name,
    quantityValue: row.quantity_value,
    quantityUnit: row.quantity_unit,
    packCount: row.pack_count,
    priceUpdateDate: row.price_update_date,
    identityFieldStatus: row.identity_field_status,
    rowReadiness: row.row_readiness,
  };
}

function expectedStaticEvidence(item: GoldSetReviewQueueItem): boolean {
  return item.evidenceSummary.staticCanonicalCovered;
}

function summarizeSourceEvidence(queues: GoldSetSourceReviewQueues): {
  staticSourceEvidencePresent: number;
  staticSourceEvidenceMissing: number;
  staticSourceEvidenceNotRequired: number;
  invalidSourceEvidence: number;
} {
  const allItems = QUEUE_IDS.flatMap((queueId) => queues[queueId]);

  return {
    staticSourceEvidencePresent: allItems.filter(
      (item) => item.sourceEvidence.status === "static_source_evidence_present",
    ).length,
    staticSourceEvidenceMissing: allItems.filter(
      (item) => item.sourceEvidence.status === "static_source_evidence_missing",
    ).length,
    staticSourceEvidenceNotRequired: allItems.filter(
      (item) =>
        item.sourceEvidence.status === "static_source_evidence_not_required",
    ).length,
    invalidSourceEvidence: allItems.filter(
      (item) => item.sourceEvidence.status === "invalid_static_source_evidence",
    ).length,
  };
}

function collectFailureReasons(
  triagePacket: GoldSetReviewTriagePacket,
  sourceOfTruthIndex: StaticSourceOfTruthIndex,
  queues: GoldSetSourceReviewQueues,
  invalidSourceEvidence: number,
): string[] {
  const failureReasons = [...triagePacket.exitPolicy.failureReasons];

  if (triagePacket.status === "invalid_gold_set_review_triage") {
    failureReasons.push("invalid_gold_set_review_triage");
  }

  if (sourceOfTruthIndex.integrityFailures.length > 0) {
    failureReasons.push("static_source_truth_integrity_failed");
  }

  if (invalidSourceEvidence > 0) {
    failureReasons.push("invalid_static_source_evidence_present");
  }

  collectPromotedFlags(triagePacket.invariants, "triagePacket.invariants", failureReasons);

  for (const queueId of QUEUE_IDS) {
    for (const item of queues[queueId]) {
      collectItemFailureReasons(queueId, item, failureReasons);
    }
  }

  return uniqueStrings(failureReasons);
}

function collectItemFailureReasons(
  queueId: GoldSetReviewQueueId,
  item: GoldSetSourceReviewQueueItem,
  failureReasons: string[],
): void {
  if (
    item.evidenceSummary.staticSourceRowsCovered !==
    item.sourceEvidence.sourceRows.length
  ) {
    failureReasons.push(`source_row_count_mismatch:${item.caseId}`);
  }

  if (
    expectedStaticEvidence(item) &&
    item.sourceEvidence.status !== "static_source_evidence_present"
  ) {
    failureReasons.push(`expected_static_source_evidence_missing:${item.caseId}`);
  }

  if (
    queueId === "source_evidence_missing" &&
    item.sourceEvidence.status === "static_source_evidence_present"
  ) {
    failureReasons.push(`source_evidence_missing_queue_has_evidence:${item.caseId}`);
  }

  if (
    item.coverageStatus === "blocked_barcode_not_live_proof_allowed" &&
    item.barcodeAliasEvidence.status !== "inactive_barcode_alias_present"
  ) {
    failureReasons.push(`inactive_barcode_alias_missing:${item.caseId}`);
  }

  collectPromotedFlags(
    item.safetyFlags,
    `${queueId}.${item.caseId}`,
    failureReasons,
  );
  collectPromotedFlags(
    {
      mayActivate: item.barcodeAliasEvidence.mayActivate,
      mayAutoAccept: item.barcodeAliasEvidence.mayAutoAccept,
      mayMatchRuntime: item.barcodeAliasEvidence.mayMatchRuntime,
      mayPromoteLiveProof: item.barcodeAliasEvidence.mayPromoteLiveProof,
    },
    `${queueId}.${item.caseId}.barcodeAliasEvidence`,
    failureReasons,
  );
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

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
