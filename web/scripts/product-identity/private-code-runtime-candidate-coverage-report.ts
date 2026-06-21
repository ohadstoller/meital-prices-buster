import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  broaderSourceEvidencePath: string;
  offlineFuzzyReportPath: string;
  maxCandidatesPerRow: number;
}

interface ReceiptRow {
  code: string | null;
  code_shape: string | null;
  line_total: number | null;
  matched_seed_source: boolean;
  name: string | null;
  receipt_chain_code: string | null;
  receipt_chain_context_source: string | null;
  receipt_chain_key: string | null;
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_store_ref: string | null;
  receipt_unit_price: number | null;
  row_id: string;
  unmatched_reason: string | null;
}

interface OfflineCandidate {
  barcode_aliases: string[];
  blockers: string[];
  canonical_key: string | null;
  canonical_name: string;
  canonical_product_id: string;
  current_price_count: number;
  hard_gates: string[];
  may_activate_alias: false;
  may_auto_accept: false;
  may_enable_fuzzy_matching: false;
  may_match_runtime: false;
  pair_id: string;
  score: number;
  score_band: "blocked" | "review_candidate" | "strong_review_candidate" | string;
  source_row_count: number;
}

interface OfflineRow {
  chain_code: string | null;
  chain_key: string | null;
  code: string | null;
  code_shape: string | null;
  normalized_name: string;
  parsed_name: string;
  receipt_id: string;
  row_id: string;
  row_key: string;
  source_context_status: string | null;
  store_ref: string | null;
  top_candidates: OfflineCandidate[];
}

type PrivateCodeDecisionStatus =
  | "blocked_no_offline_fuzzy_row"
  | "blocked_no_top_candidates"
  | "blocked_no_evaluator_ready_candidate"
  | "review_only_private_code_candidate_present";

interface PrivateCodeCoverageRow {
  broader_source_decision_status: string;
  decision: {
    blockers: string[];
    next_action:
      | "keep_unmatched_or_filtered"
      | "regenerate_offline_fuzzy_report_for_same_corpus"
      | "separate_evaluator_review_required";
    status: PrivateCodeDecisionStatus;
  };
  next_required_data: {
    evidence_role:
      | "receipt_source_context_only_not_product_truth"
      | "offline_scoring_refresh_only"
      | "evaluator_packet_only"
      | "receipt_line_quality_only";
    required_input:
      | "same_corpus_offline_fuzzy_row"
      | "candidate_quality_improvement"
      | "receipt_source_context"
      | "source_review_evaluator_packet"
      | "composite_receipt_line_resolution";
    safe_next_action:
      | "collect_receipt_chain_or_store_context"
      | "prepare_separate_read_only_evaluator_packet"
      | "rerun_offline_fuzzy_for_same_corpus"
      | "improve_parser_or_source_context_before_runtime_use"
      | "split_or_filter_composite_receipt_line";
  };
  offline_fuzzy_row_found: boolean;
  offline_row_key: string;
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  source_context: {
    chain_context_available: boolean;
    receipt_chain_code: string | null;
    receipt_chain_context_source: string | null;
    receipt_chain_key: string | null;
    receipt_code_scope: "private_or_non_global_code";
    receipt_store_ref: string | null;
    runtime_candidate_allowed_by_report: false;
    source_context_required: true;
    store_context_available: boolean;
  };
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  row_id: string;
  top_candidates: OfflineCandidate[];
  unmatched_reason: string | null;
}

interface PrivateCodeCoverageReport {
  artifact: "private_code_runtime_candidate_coverage_report";
  artifact_version: "1.1";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  counts: {
    ambiguous_score_tie_candidate_pairs: number;
    blocked_candidate_pairs: number;
    candidate_pairs_listed: number;
    composite_receipt_line_rows: number;
    offline_rows_found: number;
    offline_rows_missing: number;
    private_code_hard_gate_candidate_pairs: number;
    private_code_missing_store_context_candidate_pairs: number;
    private_or_non_global_candidate_codes: number;
    private_or_non_global_receipt_rows: number;
    rows_missing_chain_context: number;
    rows_missing_store_context: number;
    rows_with_chain_context: number;
    rows_with_store_context: number;
    rows_with_all_candidates_blocked: number;
    rows_with_review_candidates: number;
    rows_with_strong_review_candidates: number;
    rows_with_top_candidates: number;
    token_overlap_too_low_candidate_pairs: number;
  };
  decision_counts: Record<PrivateCodeDecisionStatus, number>;
  generated_at: string;
  input_refs: {
    broader_source_evidence_ref: string;
    offline_fuzzy_report_ref: string;
  };
  next_required_data: {
    blocked_rows_by_required_input: Record<PrivateCodeCoverageRow["next_required_data"]["required_input"], number>;
    largest_blocker_bucket:
      | "none_no_private_code_rows"
      | PrivateCodeCoverageRow["next_required_data"]["required_input"];
    primary_unlock:
      | "none_no_private_code_rows"
      | "same_corpus_offline_fuzzy_row"
      | "candidate_quality_improvement"
      | "receipt_source_context"
      | "source_review_evaluator_packet"
      | "composite_receipt_line_resolution";
    safe_next_actions: Array<PrivateCodeCoverageRow["next_required_data"]["safe_next_action"]>;
    must_not_do: string[];
  };
  rows: PrivateCodeCoverageRow[];
  status:
    | "blocked_no_private_code_rows"
    | "blocked_no_evaluator_ready_private_code_candidates"
    | "review_only_private_code_candidates_present";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_BROADER_SOURCE_EVIDENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json",
);
const DEFAULT_OFFLINE_FUZZY_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-19.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    broaderSourceEvidencePath: DEFAULT_BROADER_SOURCE_EVIDENCE_PATH,
    offlineFuzzyReportPath: DEFAULT_OFFLINE_FUZZY_REPORT_PATH,
    maxCandidatesPerRow: 5,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--broader-source-evidence") {
      options.broaderSourceEvidencePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--offline-fuzzy-report") {
      options.offlineFuzzyReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--max-candidates-per-row") {
      options.maxCandidatesPerRow = parsePositiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
        index += 1;
      }
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function run(options: CliOptions): PrivateCodeCoverageReport {
  const broaderSourceEvidence = loadJson(options.broaderSourceEvidencePath);
  const offlineFuzzyReport = loadJson(options.offlineFuzzyReportPath);
  assertBroaderSourceEvidenceInput(broaderSourceEvidence);
  assertOfflineFuzzyReportInput(offlineFuzzyReport);

  const privateRows = collectPrivateOrNonGlobalReceiptRows(broaderSourceEvidence);
  const offlineRowsByKey = collectOfflineRowsByKey(offlineFuzzyReport);
  const rows = privateRows.map(({ broaderDecisionStatus, receiptRow }) =>
    buildPrivateCodeCoverageRow({
      broaderDecisionStatus,
      maxCandidatesPerRow: options.maxCandidatesPerRow,
      offlineRow: offlineRowsByKey.get(rowKeyForReceiptRow(receiptRow)),
      receiptRow,
    }),
  );
  const counts = buildCounts(rows, privateRows);
  const decisionCounts = countBy(rows, (row) => row.decision.status);
  const nextRequiredData = buildNextRequiredData(rows, counts);

  return {
    artifact: "private_code_runtime_candidate_coverage_report",
    artifact_version: "1.1",
    blockers: blockersForCounts(counts),
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts,
    decision_counts: decisionCounts,
    generated_at: new Date().toISOString(),
    input_refs: {
      broader_source_evidence_ref: repoRelativeOrSanitized(options.broaderSourceEvidencePath),
      offline_fuzzy_report_ref: repoRelativeOrSanitized(options.offlineFuzzyReportPath),
    },
    next_required_data: nextRequiredData,
    rows,
    status: statusForCounts(counts),
  };
}

function collectPrivateOrNonGlobalReceiptRows(
  broaderSourceEvidence: unknown,
): Array<{ broaderDecisionStatus: string; receiptRow: ReceiptRow }> {
  const rows: Array<{ broaderDecisionStatus: string; receiptRow: ReceiptRow }> = [];
  for (const candidate of arrayOfRecords(fieldValue(broaderSourceEvidence, "candidates"))) {
    const decision = recordField(candidate, "decision");
    const status = typeof decision.status === "string" ? decision.status : "unknown_status";
    if (status !== "blocked_private_or_non_global_code") continue;
    for (const receiptRow of arrayOfRecords(candidate.receipt_rows)) {
      rows.push({
        broaderDecisionStatus: status,
        receiptRow: normalizeReceiptRow(receiptRow),
      });
    }
  }
  return rows.sort(
    (left, right) =>
      left.receiptRow.receipt_id.localeCompare(right.receiptRow.receipt_id) ||
      left.receiptRow.row_id.localeCompare(right.receiptRow.row_id) ||
      (left.receiptRow.code ?? "").localeCompare(right.receiptRow.code ?? ""),
  );
}

function collectOfflineRowsByKey(offlineFuzzyReport: unknown): Map<string, OfflineRow> {
  const rowsByKey = new Map<string, OfflineRow>();
  for (const row of arrayOfRecords(fieldValue(offlineFuzzyReport, "row_candidates"))) {
    const offlineRow = normalizeOfflineRow(row);
    rowsByKey.set(offlineRow.row_key, offlineRow);
  }
  return rowsByKey;
}

function buildPrivateCodeCoverageRow({
  broaderDecisionStatus,
  maxCandidatesPerRow,
  offlineRow,
  receiptRow,
}: {
  broaderDecisionStatus: string;
  maxCandidatesPerRow: number;
  offlineRow: OfflineRow | undefined;
  receiptRow: ReceiptRow;
}): PrivateCodeCoverageRow {
  const rowKey = rowKeyForReceiptRow(receiptRow);
  const topCandidates = (offlineRow?.top_candidates ?? []).slice(0, maxCandidatesPerRow);
  const sourceContext = sourceContextForRow({ offlineRow, receiptRow });
  return {
    broader_source_decision_status: broaderDecisionStatus,
    decision: decisionForRow({ offlineRow, receiptRow, sourceContext, topCandidates }),
    next_required_data: nextRequiredDataForRow({
      offlineRow,
      receiptRow,
      sourceContext,
      topCandidates,
    }),
    offline_fuzzy_row_found: offlineRow !== undefined,
    offline_row_key: rowKey,
    parsed_name: receiptRow.name,
    receipt_code: receiptRow.code,
    receipt_code_shape: receiptRow.code_shape,
    source_context: {
      chain_context_available: sourceContext.chainContextAvailable,
      receipt_chain_code: sourceContext.receiptChainCode,
      receipt_chain_context_source: sourceContext.receiptChainContextSource,
      receipt_chain_key: sourceContext.receiptChainKey,
      receipt_code_scope: "private_or_non_global_code",
      receipt_store_ref: sourceContext.receiptStoreRef,
      runtime_candidate_allowed_by_report: false,
      source_context_required: true,
      store_context_available: sourceContext.storeContextAvailable,
    },
    receipt_id: receiptRow.receipt_id,
    receipt_line_total: receiptRow.receipt_line_total,
    receipt_quantity: receiptRow.receipt_quantity,
    receipt_unit_price: receiptRow.receipt_unit_price,
    row_id: receiptRow.row_id,
    top_candidates: topCandidates,
    unmatched_reason: receiptRow.unmatched_reason,
  };
}

function nextRequiredDataForRow({
  offlineRow,
  receiptRow,
  sourceContext,
  topCandidates,
}: {
  offlineRow: OfflineRow | undefined;
  receiptRow: ReceiptRow;
  sourceContext: ReturnType<typeof sourceContextForRow>;
  topCandidates: OfflineCandidate[];
}): PrivateCodeCoverageRow["next_required_data"] {
  if (!offlineRow) {
    return {
      evidence_role: "offline_scoring_refresh_only",
      required_input: "same_corpus_offline_fuzzy_row",
      safe_next_action: "rerun_offline_fuzzy_for_same_corpus",
    };
  }

  if (isCompositeOrOptionReceiptLine(receiptRow, offlineRow)) {
    return {
      evidence_role: "receipt_line_quality_only",
      required_input: "composite_receipt_line_resolution",
      safe_next_action: "split_or_filter_composite_receipt_line",
    };
  }

  if (topCandidates.some(isReviewCandidate)) {
    return {
      evidence_role: "evaluator_packet_only",
      required_input: "source_review_evaluator_packet",
      safe_next_action: "prepare_separate_read_only_evaluator_packet",
    };
  }

  if (!sourceContext.chainContextAvailable) {
    return {
      evidence_role: "receipt_source_context_only_not_product_truth",
      required_input: "receipt_source_context",
      safe_next_action: "collect_receipt_chain_or_store_context",
    };
  }

  return {
    evidence_role: "offline_scoring_refresh_only",
    required_input: "candidate_quality_improvement",
    safe_next_action: "improve_parser_or_source_context_before_runtime_use",
  };
}

function decisionForRow({
  offlineRow,
  receiptRow,
  sourceContext,
  topCandidates,
}: {
  offlineRow: OfflineRow | undefined;
  receiptRow: ReceiptRow;
  sourceContext: ReturnType<typeof sourceContextForRow>;
  topCandidates: OfflineCandidate[];
}): PrivateCodeCoverageRow["decision"] {
  if (!offlineRow) {
    return {
      blockers: ["offline_fuzzy_report_missing_matching_receipt_row"],
      next_action: "regenerate_offline_fuzzy_report_for_same_corpus",
      status: "blocked_no_offline_fuzzy_row",
    };
  }

  if (isCompositeOrOptionReceiptLine(receiptRow, offlineRow)) {
    return {
      blockers: [
        "composite_or_option_receipt_line",
        "runtime_matching_not_enabled_by_this_report",
      ],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_no_evaluator_ready_candidate",
    };
  }

  if (topCandidates.length === 0) {
    return {
      blockers: ["offline_fuzzy_report_has_no_candidates_for_receipt_row"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_no_top_candidates",
    };
  }

  if (topCandidates.some(isReviewCandidate)) {
    return {
      blockers: [
        "private_code_candidate_is_review_only",
        "runtime_candidate_evaluator_required",
        "source_identity_and_price_evidence_required",
      ],
      next_action: "separate_evaluator_review_required",
      status: "review_only_private_code_candidate_present",
    };
  }

  return {
    blockers: blockedCandidateDecisionBlockers(sourceContext),
    next_action: "keep_unmatched_or_filtered",
    status: "blocked_no_evaluator_ready_candidate",
  };
}

function blockedCandidateDecisionBlockers(
  sourceContext: ReturnType<typeof sourceContextForRow>,
): string[] {
  const blockers = ["no_evaluator_ready_private_code_candidate"];
  if (!sourceContext.chainContextAvailable) {
    blockers.push("private_code_without_chain_context");
  }
  blockers.push("runtime_matching_not_enabled_by_this_report");
  return blockers;
}

function sourceContextForRow({
  offlineRow,
  receiptRow,
}: {
  offlineRow: OfflineRow | undefined;
  receiptRow: ReceiptRow;
}): {
  chainContextAvailable: boolean;
  receiptChainCode: string | null;
  receiptChainContextSource: string | null;
  receiptChainKey: string | null;
  receiptStoreRef: string | null;
  storeContextAvailable: boolean;
} {
  const receiptChainCode = receiptRow.receipt_chain_code ?? offlineRow?.chain_code ?? null;
  const receiptChainKey = receiptRow.receipt_chain_key ?? offlineRow?.chain_key ?? null;
  const receiptStoreRef = receiptRow.receipt_store_ref ?? offlineRow?.store_ref ?? null;
  return {
    chainContextAvailable: Boolean(receiptChainCode || receiptChainKey),
    receiptChainCode,
    receiptChainContextSource:
      receiptRow.receipt_chain_context_source ?? offlineRow?.source_context_status ?? null,
    receiptChainKey,
    receiptStoreRef,
    storeContextAvailable: receiptStoreRef !== null,
  };
}

function buildCounts(
  rows: PrivateCodeCoverageRow[],
  privateRows: Array<{ receiptRow: ReceiptRow }>,
): PrivateCodeCoverageReport["counts"] {
  const listedCandidates = rows.flatMap((row) => row.top_candidates);
  return {
    ambiguous_score_tie_candidate_pairs: listedCandidates.filter((candidate) =>
      candidate.hard_gates.includes("ambiguous_score_tie"),
    ).length,
    blocked_candidate_pairs: listedCandidates.filter((candidate) => candidate.score_band === "blocked")
      .length,
    candidate_pairs_listed: listedCandidates.length,
    composite_receipt_line_rows: rows.filter(
      (row) =>
        row.next_required_data.required_input === "composite_receipt_line_resolution",
    ).length,
    offline_rows_found: rows.filter((row) => row.offline_fuzzy_row_found).length,
    offline_rows_missing: rows.filter((row) => !row.offline_fuzzy_row_found).length,
    private_code_hard_gate_candidate_pairs: listedCandidates.filter((candidate) =>
      candidate.hard_gates.includes("private_code_without_chain_context"),
    ).length,
    private_code_missing_store_context_candidate_pairs: listedCandidates.filter((candidate) =>
      candidate.hard_gates.includes("private_code_without_store_context"),
    ).length,
    private_or_non_global_candidate_codes: new Set(
      privateRows.map((row) => row.receiptRow.code).filter(Boolean),
    ).size,
    private_or_non_global_receipt_rows: rows.length,
    rows_missing_chain_context: rows.filter(
      (row) => row.source_context.chain_context_available === false,
    ).length,
    rows_missing_store_context: rows.filter(
      (row) => row.source_context.store_context_available === false,
    ).length,
    rows_with_chain_context: rows.filter(
      (row) => row.source_context.chain_context_available === true,
    ).length,
    rows_with_store_context: rows.filter(
      (row) => row.source_context.store_context_available === true,
    ).length,
    rows_with_all_candidates_blocked: rows.filter(
      (row) =>
        row.top_candidates.length > 0 &&
        row.top_candidates.every((candidate) => candidate.score_band === "blocked"),
    ).length,
    rows_with_review_candidates: rows.filter((row) => row.top_candidates.some(isReviewCandidate))
      .length,
    rows_with_strong_review_candidates: rows.filter((row) =>
      row.top_candidates.some((candidate) => candidate.score_band === "strong_review_candidate"),
    ).length,
    rows_with_top_candidates: rows.filter((row) => row.top_candidates.length > 0).length,
    token_overlap_too_low_candidate_pairs: listedCandidates.filter((candidate) =>
      candidate.hard_gates.includes("token_overlap_too_low"),
    ).length,
  };
}

function statusForCounts(counts: PrivateCodeCoverageReport["counts"]): PrivateCodeCoverageReport["status"] {
  if (counts.private_or_non_global_receipt_rows === 0) return "blocked_no_private_code_rows";
  if (counts.rows_with_review_candidates > 0) {
    return "review_only_private_code_candidates_present";
  }
  return "blocked_no_evaluator_ready_private_code_candidates";
}

function blockersForCounts(counts: PrivateCodeCoverageReport["counts"]): string[] {
  const blockers = [
    "private_code_runtime_candidate_coverage_is_read_only",
    "db_writes_not_allowed_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "runtime_candidate_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.offline_rows_missing > 0) {
    blockers.push("offline_fuzzy_report_must_cover_same_receipt_corpus");
  }
  if (counts.rows_with_review_candidates > 0) {
    blockers.push("separate_evaluator_gate_required_for_review_candidates");
  }
  if (counts.rows_with_all_candidates_blocked > 0) {
    blockers.push("blocked_candidates_are_not_customer_facing_matches");
  }
  if (counts.composite_receipt_line_rows > 0) {
    blockers.push("composite_receipt_lines_require_parser_split_or_filter");
  }
  if (counts.rows_missing_chain_context > 0) {
    blockers.push("private_code_rows_require_chain_or_source_context");
  }
  return blockers;
}

function buildNextRequiredData(
  rows: PrivateCodeCoverageRow[],
  counts: PrivateCodeCoverageReport["counts"],
): PrivateCodeCoverageReport["next_required_data"] {
  const blockedRowsByRequiredInput = {
    same_corpus_offline_fuzzy_row: 0,
    candidate_quality_improvement: 0,
    composite_receipt_line_resolution: 0,
    receipt_source_context: 0,
    source_review_evaluator_packet: 0,
  } satisfies Record<PrivateCodeCoverageRow["next_required_data"]["required_input"], number>;

  for (const row of rows) {
    blockedRowsByRequiredInput[row.next_required_data.required_input] += 1;
  }

  return {
    blocked_rows_by_required_input: blockedRowsByRequiredInput,
    largest_blocker_bucket: largestBlockerBucketForRows(blockedRowsByRequiredInput, counts),
    primary_unlock: primaryUnlockForRows(blockedRowsByRequiredInput, counts),
    safe_next_actions: uniqueValues(
      rows.map((row) => row.next_required_data.safe_next_action),
    ) as PrivateCodeCoverageReport["next_required_data"]["safe_next_actions"],
    must_not_do: [
      "do_not_manually_enter_private_receipt_codes_as_product_truth",
      "do_not_treat_receipt_chain_or_store_context_as_product_identity",
      "do_not_activate_aliases_from_this_report",
      "do_not_enable_runtime_matching_from_this_report",
      "do_not_enable_fuzzy_matching_from_this_report",
      "do_not_write_db_rows_from_this_report",
      "do_not_claim_arbitrary_hebrew_receipt_support",
    ],
  };
}

function largestBlockerBucketForRows(
  blockedRowsByRequiredInput: Record<PrivateCodeCoverageRow["next_required_data"]["required_input"], number>,
  counts: PrivateCodeCoverageReport["counts"],
): PrivateCodeCoverageReport["next_required_data"]["largest_blocker_bucket"] {
  if (counts.private_or_non_global_receipt_rows === 0) {
    return "none_no_private_code_rows";
  }

  const entries = Object.entries(blockedRowsByRequiredInput) as Array<
    [PrivateCodeCoverageRow["next_required_data"]["required_input"], number]
  >;
  const [largestBucket] = entries.reduce((largest, current) =>
    current[1] > largest[1] ? current : largest,
  );
  return largestBucket;
}

function primaryUnlockForRows(
  blockedRowsByRequiredInput: Record<PrivateCodeCoverageRow["next_required_data"]["required_input"], number>,
  counts: PrivateCodeCoverageReport["counts"],
): PrivateCodeCoverageReport["next_required_data"]["primary_unlock"] {
  if (counts.private_or_non_global_receipt_rows === 0) {
    return "none_no_private_code_rows";
  }
  if (blockedRowsByRequiredInput.source_review_evaluator_packet > 0) {
    return "source_review_evaluator_packet";
  }
  if (blockedRowsByRequiredInput.same_corpus_offline_fuzzy_row > 0) {
    return "same_corpus_offline_fuzzy_row";
  }
  if (blockedRowsByRequiredInput.composite_receipt_line_resolution > 0) {
    return "composite_receipt_line_resolution";
  }
  if (blockedRowsByRequiredInput.receipt_source_context > 0) {
    return "receipt_source_context";
  }
  return "candidate_quality_improvement";
}

function isCompositeOrOptionReceiptLine(
  receiptRow: ReceiptRow,
  offlineRow: OfflineRow | undefined,
): boolean {
  const labels = [receiptRow.name, offlineRow?.parsed_name, offlineRow?.normalized_name]
    .filter((value): value is string => Boolean(value && value.trim()));
  return labels.some(hasSlashSeparatedHebrewOption);
}

function hasSlashSeparatedHebrewOption(value: string): boolean {
  const normalized = value.trim();
  if (!normalized.includes("/")) return false;
  return /[\p{Script=Hebrew}][^/\n]*\/(?:[^/\n]*[\p{Script=Hebrew}]|$)/u.test(
    normalized,
  );
}

function uniqueValues<T extends string>(values: T[]): T[] {
  return [...new Set(values)];
}

function normalizeReceiptRow(row: Record<string, unknown>): ReceiptRow {
  return {
    code: nullableString(row.code),
    code_shape: nullableString(row.code_shape),
    line_total: nullableNumber(row.line_total),
    matched_seed_source: row.matched_seed_source === true,
    name: nullableString(row.name),
    receipt_chain_code: nullableString(row.receipt_chain_code ?? row.chain_code),
    receipt_chain_context_source: nullableString(
      row.receipt_chain_context_source ?? row.source_context_status,
    ),
    receipt_chain_key: nullableString(row.receipt_chain_key ?? row.chain_key),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    receipt_line_total: nullableNumber(row.receipt_line_total),
    receipt_quantity: nullableNumber(row.receipt_quantity),
    receipt_store_ref: nullableString(row.receipt_store_ref ?? row.store_ref),
    receipt_unit_price: nullableNumber(row.receipt_unit_price),
    row_id: stringField(row.row_id, "row_id"),
    unmatched_reason: nullableString(row.unmatched_reason),
  };
}

function normalizeOfflineRow(row: Record<string, unknown>): OfflineRow {
  return {
    chain_code: nullableString(row.chain_code),
    chain_key: nullableString(row.chain_key),
    code: nullableString(row.code),
    code_shape: nullableString(row.code_shape),
    normalized_name: stringField(row.normalized_name, "normalized_name"),
    parsed_name: stringField(row.parsed_name, "parsed_name"),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    row_id: stringField(row.row_id, "row_id"),
    row_key: stringField(row.row_key, "row_key"),
    source_context_status: nullableString(row.source_context_status),
    store_ref: nullableString(row.store_ref),
    top_candidates: arrayOfRecords(row.top_candidates).map(normalizeOfflineCandidate),
  };
}

function normalizeOfflineCandidate(candidate: Record<string, unknown>): OfflineCandidate {
  assertCapabilityFlagsFalse(candidate, [
    "may_auto_accept",
    "may_activate_alias",
    "may_match_runtime",
    "may_enable_fuzzy_matching",
  ]);

  return {
    barcode_aliases: stringArray(candidate.barcode_aliases),
    blockers: stringArray(candidate.blockers),
    canonical_key: nullableString(candidate.canonical_key),
    canonical_name: stringField(candidate.canonical_name, "canonical_name"),
    canonical_product_id: stringField(candidate.canonical_product_id, "canonical_product_id"),
    current_price_count: numberField(candidate.current_price_count, "current_price_count"),
    hard_gates: stringArray(candidate.hard_gates),
    may_activate_alias: false,
    may_auto_accept: false,
    may_enable_fuzzy_matching: false,
    may_match_runtime: false,
    pair_id: stringField(candidate.pair_id, "pair_id"),
    score: numberField(candidate.score, "score"),
    score_band: stringField(candidate.score_band, "score_band"),
    source_row_count: numberField(candidate.source_row_count, "source_row_count"),
  };
}

function assertBroaderSourceEvidenceInput(value: unknown): void {
  if (!isRecord(value) || value.artifact !== "broader_source_evidence_inspection_report") {
    throw new Error("Broader source evidence input must be broader_source_evidence_inspection_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "aliasActivationAllowed",
    "broadLiveProofAllowed",
    "dbWritesAllowed",
    "evaluatorPromotionAllowed",
    "fuzzyMatchingAllowed",
    "manualProductEntryUsed",
    "sourceRowsAcceptedByThisReport",
    "storePriceImportAllowed",
  ]);
}

function assertOfflineFuzzyReportInput(value: unknown): void {
  if (!isRecord(value) || value.artifact !== "offline_fuzzy_imported_catalog_report") {
    throw new Error("Offline fuzzy input must be offline_fuzzy_imported_catalog_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayAutoAcceptAliases",
    "mayActivateAliases",
    "mayMatchRuntime",
    "mayEnableFuzzyMatching",
    "mayWriteDb",
    "mayPromoteLiveProof",
  ]);
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] === true) {
      throw new Error(`${key} must be false for private-code runtime candidate coverage reporting.`);
    }
  }
}

function rowKeyForReceiptRow(row: ReceiptRow): string {
  return `${row.receipt_id}:${row.row_id}:${row.code ?? "no_code"}`;
}

function isReviewCandidate(candidate: OfflineCandidate): boolean {
  return (
    candidate.score_band === "review_candidate" ||
    candidate.score_band === "strong_review_candidate"
  );
}

function countBy<T, K extends string>(values: T[], getKey: (value: T) => K): Record<K, number> {
  return values.reduce<Record<K, number>>(
    (counts, value) => {
      const key = getKey(value);
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    },
    {} as Record<K, number>,
  );
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function recordField(value: unknown, fieldName: string): Record<string, unknown> {
  const field = fieldValue(value, fieldName);
  if (!isRecord(field)) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return field;
}

function fieldValue(value: unknown, fieldName: string): unknown {
  if (!isRecord(value)) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return value[fieldName];
}

function arrayOfRecords(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return String(value);
}

function numberField(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Input is missing numeric ${fieldName}.`);
  }
  return Math.round(value * 10000) / 10000;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value * 1000) / 1000;
  }
  return null;
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, path.resolve(filePath));
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) return relative;
  return path.basename(filePath);
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function printHelp(): void {
  process.stdout.write(`Usage:
  pnpm --dir web identity:private-code-runtime-candidates -- \\
    --broader-source-evidence docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json \\
    --offline-fuzzy-report docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-19.json

Reports whether private or non-global receipt-code rows have any offline fuzzy
runtime-candidate coverage. This is read-only and never enables aliases, fuzzy
matching, runtime candidates, live proof, or DB writes.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
