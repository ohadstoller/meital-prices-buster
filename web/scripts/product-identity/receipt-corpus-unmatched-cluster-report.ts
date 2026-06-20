import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  matchRateReportPath: string;
  offlineFuzzyReportPath: string;
  sourceCoverageReportPath: string;
}

interface MatchRateReport {
  artifact: "receipt_corpus_match_rate_gate_report";
  counts: {
    accepted_parsed_rows: number;
    customer_facing_cheaper_rows: number;
    matched_but_not_cheaper_rows: number;
    minimum_match_rate_percent: number;
    rows_counted_as_matched: number;
    rows_counted_as_truly_unmatched: number;
  };
}

interface OfflineFuzzyReport {
  artifact: "offline_fuzzy_imported_catalog_report";
  input_counts: {
    parsed_rows: number;
  };
  row_candidates: OfflineFuzzyRow[];
}

interface OfflineFuzzyRow {
  code: string | null;
  code_shape: string | null;
  normalized_name: string;
  parsed_name: string;
  receipt_id: string;
  row_id: string;
  row_key: string;
  source_context_status: string | null;
  store_ref: string | null;
  top_candidates: OfflineFuzzyCandidate[];
}

interface OfflineFuzzyCandidate {
  barcode_aliases: string[];
  blockers: string[];
  canonical_key: string | null;
  canonical_name: string;
  current_price_count: number;
  hard_gates: string[];
  score: number;
  score_band: string;
  source_row_count: number;
}

interface SourceCoverageReport {
  artifact: "receipt_corpus_source_coverage_report";
  counts: {
    review_only_strict_source_candidates: number;
    source_price_not_cheaper_rows: number;
    unit_price_evidence_blocked_rows: number;
  };
  rows: SourceCoverageRow[];
}

interface SourceCoverageRow {
  decision: {
    blockers: string[];
    status: string;
  };
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  row_id: string;
  unmatched_reason: string | null;
}

type UnmatchedCluster =
  | "exact_global_code_missing_official_source"
  | "source_backed_not_customer_facing_price_evidence"
  | "private_or_chain_code_needs_source_context_or_scorer"
  | "no_code_name_only_needs_parser_or_scorer"
  | "exact_code_missing_unit_price_evidence"
  | "unknown_unmatched";

interface UnmatchedClusterReport {
  artifact: "receipt_corpus_unmatched_cluster_report";
  artifact_version: "1.0";
  blockers: string[];
  blocker_counts: Record<string, number>;
  capability_flags: FailClosedFlags;
  cluster_counts: Record<UnmatchedCluster | "already_located_not_cheaper", number>;
  counts: {
    accepted_parsed_rows: number;
    customer_facing_cheaper_rows: number;
    located_but_not_cheaper_rows: number;
    majority_target_rows: number;
    rows_counted_as_located: number;
    rows_needed_for_majority: number;
    true_unmatched_rows: number;
  };
  generated_at: string;
  input_consistency: {
    offline_fuzzy_count_delta_vs_source_rows: number;
    status: "aligned" | "warning_offline_fuzzy_input_drift";
  };
  input_refs: {
    match_rate_report_ref: string;
    offline_fuzzy_report_ref: string;
    source_coverage_report_ref: string;
  };
  located_not_cheaper_rows: LocatedNotCheaperRow[];
  next_actions: Array<{
    action:
      | "expand_official_source_rows_for_global_exact_code_misses"
      | "import_source_backed_not_cheaper_rows_for_located_coverage"
      | "improve_private_code_source_context_and_guarded_name_scorer"
      | "improve_ocr_name_only_parser_and_guarded_name_scorer"
      | "collect_unit_price_quantity_evidence_for_exact_code_rows"
      | "rerun_match_rate_gate_and_local_browser_smoke";
    expected_effect: string;
    priority: 1 | 2 | 3 | 4 | 5;
    row_count: number;
  }>;
  rows: UnmatchedClusterRow[];
  status: "blocked_unmatched_rows_remain" | "diagnostic_majority_target_met";
}

interface FailClosedFlags {
  mayActivateAliases: false;
  mayClaimArbitraryHebrewReceiptSupport: false;
  mayEnableBroadFuzzyMatching: false;
  mayEnableRuntimeCandidateMatching: false;
  mayPromoteLiveProof: false;
  mayWriteDb: false;
}

interface LocatedNotCheaperRow {
  decision_status: string;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  unmatched_reason: string | null;
}

interface UnmatchedClusterRow {
  cluster: UnmatchedCluster;
  decision_status: string;
  offline_row_key: string;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  source_decision_blockers: string[];
  top_candidate: {
    barcode_aliases: string[];
    blockers: string[];
    canonical_key: string | null;
    canonical_name: string;
    current_price_count: number;
    hard_gates: string[];
    score: number;
    score_band: string;
    source_row_count: number;
  } | null;
  unmatched_reason: string | null;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_MATCH_RATE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-match-rate-gate-2026-06-20.json",
);
const DEFAULT_SOURCE_COVERAGE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-source-coverage-after-private-code-guard-2026-06-20.json",
);
const DEFAULT_OFFLINE_FUZZY_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    matchRateReportPath: DEFAULT_MATCH_RATE_REPORT_PATH,
    offlineFuzzyReportPath: DEFAULT_OFFLINE_FUZZY_REPORT_PATH,
    sourceCoverageReportPath: DEFAULT_SOURCE_COVERAGE_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--match-rate-report") {
      options.matchRateReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--offline-fuzzy-report") {
      options.offlineFuzzyReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--source-coverage-report") {
      options.sourceCoverageReportPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): UnmatchedClusterReport {
  const matchRateReport = normalizeMatchRateReport(loadJson(options.matchRateReportPath));
  const sourceCoverageReport = normalizeSourceCoverageReport(
    loadJson(options.sourceCoverageReportPath),
  );
  const offlineFuzzyReport = normalizeOfflineFuzzyReport(loadJson(options.offlineFuzzyReportPath));

  const acceptedRows = matchRateReport.counts.accepted_parsed_rows;
  if (sourceCoverageReport.rows.length !== acceptedRows) {
    throw new Error("source coverage row count must equal accepted parsed rows.");
  }

  const offlineRowsByKey = new Map(
    offlineFuzzyReport.row_candidates.map((row) => [row.row_key, row]),
  );
  const locatedNotCheaperRows = sourceCoverageReport.rows
    .filter((row) => isLocatedNotCheaper(row.unmatched_reason))
    .map(toLocatedNotCheaperRow);
  const unmatchedRows = sourceCoverageReport.rows
    .filter((row) => !isCustomerFacingCheaper(row))
    .filter((row) => !isLocatedNotCheaper(row.unmatched_reason))
    .map((row) => toUnmatchedClusterRow(row, offlineRowsByKey.get(sourceRowKey(row))));

  if (locatedNotCheaperRows.length !== matchRateReport.counts.matched_but_not_cheaper_rows) {
    throw new Error(
      "located but not cheaper row count must equal matched_but_not_cheaper_rows.",
    );
  }
  if (unmatchedRows.length !== matchRateReport.counts.rows_counted_as_truly_unmatched) {
    throw new Error("clustered true unmatched rows must equal match-rate true unmatched rows.");
  }

  const clusterCounts = countClusters(unmatchedRows);
  const majorityTargetRows = Math.ceil(
    acceptedRows * (matchRateReport.counts.minimum_match_rate_percent / 100),
  );
  const rowsNeededForMajority = Math.max(
    0,
    majorityTargetRows - matchRateReport.counts.rows_counted_as_matched,
  );
  const offlineDelta = offlineFuzzyReport.input_counts.parsed_rows - acceptedRows;

  return {
    artifact: "receipt_corpus_unmatched_cluster_report",
    artifact_version: "1.0",
    blockers: blockersFor({
      exactImportCandidates:
        sourceCoverageReport.counts.review_only_strict_source_candidates,
      offlineDelta,
      rowsNeededForMajority,
      unmatchedRows: unmatchedRows.length,
    }),
    blocker_counts: blockerCounts(unmatchedRows),
    capability_flags: failClosedFlags(),
    cluster_counts: {
      ...clusterCounts,
      already_located_not_cheaper: locatedNotCheaperRows.length,
    },
    counts: {
      accepted_parsed_rows: acceptedRows,
      customer_facing_cheaper_rows: matchRateReport.counts.customer_facing_cheaper_rows,
      located_but_not_cheaper_rows: locatedNotCheaperRows.length,
      majority_target_rows: majorityTargetRows,
      rows_counted_as_located: matchRateReport.counts.rows_counted_as_matched,
      rows_needed_for_majority: rowsNeededForMajority,
      true_unmatched_rows: unmatchedRows.length,
    },
    generated_at: new Date().toISOString(),
    input_consistency: {
      offline_fuzzy_count_delta_vs_source_rows: offlineDelta,
      status: offlineDelta === 0 ? "aligned" : "warning_offline_fuzzy_input_drift",
    },
    input_refs: {
      match_rate_report_ref: repoRelativeOrSanitized(options.matchRateReportPath),
      offline_fuzzy_report_ref: repoRelativeOrSanitized(options.offlineFuzzyReportPath),
      source_coverage_report_ref: repoRelativeOrSanitized(options.sourceCoverageReportPath),
    },
    located_not_cheaper_rows: locatedNotCheaperRows,
    next_actions: nextActions(clusterCounts, rowsNeededForMajority),
    rows: unmatchedRows,
    status:
      rowsNeededForMajority === 0
        ? "diagnostic_majority_target_met"
        : "blocked_unmatched_rows_remain",
  };
}

function toUnmatchedClusterRow(
  row: SourceCoverageRow,
  offlineRow: OfflineFuzzyRow | undefined,
): UnmatchedClusterRow {
  const topCandidate = offlineRow?.top_candidates[0] ?? null;
  return {
    cluster: clusterFor(row),
    decision_status: row.decision.status,
    offline_row_key: sourceRowKey(row),
    parsed_name: row.parsed_name,
    receipt_code: row.receipt_code,
    receipt_code_shape: row.receipt_code_shape,
    receipt_id: row.receipt_id,
    row_id: row.row_id,
    source_decision_blockers: row.decision.blockers,
    top_candidate: topCandidate
      ? {
          barcode_aliases: topCandidate.barcode_aliases,
          blockers: topCandidate.blockers,
          canonical_key: topCandidate.canonical_key,
          canonical_name: topCandidate.canonical_name,
          current_price_count: topCandidate.current_price_count,
          hard_gates: topCandidate.hard_gates,
          score: topCandidate.score,
          score_band: topCandidate.score_band,
          source_row_count: topCandidate.source_row_count,
        }
      : null,
    unmatched_reason: row.unmatched_reason,
  };
}

function toLocatedNotCheaperRow(row: SourceCoverageRow): LocatedNotCheaperRow {
  return {
    decision_status: row.decision.status,
    parsed_name: row.parsed_name,
    receipt_code: row.receipt_code,
    receipt_code_shape: row.receipt_code_shape,
    receipt_id: row.receipt_id,
    row_id: row.row_id,
    unmatched_reason: row.unmatched_reason,
  };
}

function clusterFor(row: SourceCoverageRow): UnmatchedCluster {
  if (
    row.decision.blockers.includes("missing_receipt_unit_price_evidence") ||
    row.decision.status.includes("unit_price")
  ) {
    return "exact_code_missing_unit_price_evidence";
  }

  if (
    row.decision.status === "blocked_no_strictly_cheaper_official_price" ||
    row.decision.blockers.includes(
      "official_source_price_is_not_strictly_cheaper_than_receipt_unit_price",
    )
  ) {
    return "source_backed_not_customer_facing_price_evidence";
  }

  if (isGlobalCodeShape(row.receipt_code_shape)) {
    return "exact_global_code_missing_official_source";
  }

  if (!row.receipt_code || row.receipt_code_shape === "missing_code") {
    return "no_code_name_only_needs_parser_or_scorer";
  }

  if (row.receipt_code_shape === "other_numeric_shape") {
    return "private_or_chain_code_needs_source_context_or_scorer";
  }

  return "unknown_unmatched";
}

function countClusters(rows: UnmatchedClusterRow[]) {
  const counts: Record<UnmatchedCluster, number> = {
    exact_code_missing_unit_price_evidence: 0,
    exact_global_code_missing_official_source: 0,
    no_code_name_only_needs_parser_or_scorer: 0,
    private_or_chain_code_needs_source_context_or_scorer: 0,
    source_backed_not_customer_facing_price_evidence: 0,
    unknown_unmatched: 0,
  };
  for (const row of rows) {
    counts[row.cluster] += 1;
  }
  return counts;
}

function blockerCounts(rows: UnmatchedClusterRow[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const blockers = new Set([
      ...row.source_decision_blockers,
      ...(row.top_candidate?.blockers ?? ["missing_offline_candidate_row"]),
      ...(row.top_candidate?.hard_gates ?? []),
    ]);
    for (const blocker of blockers) {
      counts[blocker] = (counts[blocker] ?? 0) + 1;
    }
  }
  return sortCountRecord(counts);
}

function nextActions(
  clusterCounts: Record<UnmatchedCluster, number>,
  rowsNeededForMajority: number,
): UnmatchedClusterReport["next_actions"] {
  const actions: UnmatchedClusterReport["next_actions"] = [];
  if (clusterCounts.exact_global_code_missing_official_source > 0) {
    actions.push({
      action: "expand_official_source_rows_for_global_exact_code_misses",
      expected_effect:
        "Inspect official source evidence for global exact-code misses and import only rows with verified selected-store coverage.",
      priority: 1,
      row_count: clusterCounts.exact_global_code_missing_official_source,
    });
  }
  if (clusterCounts.source_backed_not_customer_facing_price_evidence > 0) {
    actions.push({
      action: "import_source_backed_not_cheaper_rows_for_located_coverage",
      expected_effect:
        "Import source-backed exact-code rows as located-but-not-cheaper coverage only; keep them out of customer-facing cheaper findings.",
      priority: 2,
      row_count: clusterCounts.source_backed_not_customer_facing_price_evidence,
    });
  }
  if (clusterCounts.private_or_chain_code_needs_source_context_or_scorer > 0) {
    actions.push({
      action: "improve_private_code_source_context_and_guarded_name_scorer",
      expected_effect:
        "Use receipt chain/store context plus fail-closed name/package scoring for private-code rows after exact lookup misses.",
      priority: 3,
      row_count: clusterCounts.private_or_chain_code_needs_source_context_or_scorer,
    });
  }
  if (clusterCounts.no_code_name_only_needs_parser_or_scorer > 0) {
    actions.push({
      action: "improve_ocr_name_only_parser_and_guarded_name_scorer",
      expected_effect:
        "Improve safe OCR name-only extraction and guarded catalog candidate evaluation for rows without usable source codes.",
      priority: 4,
      row_count: clusterCounts.no_code_name_only_needs_parser_or_scorer,
    });
  }
  if (clusterCounts.exact_code_missing_unit_price_evidence > 0) {
    actions.push({
      action: "collect_unit_price_quantity_evidence_for_exact_code_rows",
      expected_effect:
        "Avoid false savings by requiring receipt unit-price or quantity evidence before price comparison.",
      priority: 5,
      row_count: clusterCounts.exact_code_missing_unit_price_evidence,
    });
  }
  actions.push({
    action: "rerun_match_rate_gate_and_local_browser_smoke",
    expected_effect:
      "Remeasure majority located-row coverage and browser UX only after a safe import or scorer gate moves.",
    priority: 5,
    row_count: rowsNeededForMajority,
  });
  return actions;
}

function blockersFor({
  exactImportCandidates,
  offlineDelta,
  rowsNeededForMajority,
  unmatchedRows,
}: {
  exactImportCandidates: number;
  offlineDelta: number;
  rowsNeededForMajority: number;
  unmatchedRows: number;
}) {
  const blockers = [
    "report_is_diagnostic_only",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "broad_fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "arbitrary_hebrew_receipt_support_not_claimed",
  ];
  if (rowsNeededForMajority > 0) {
    blockers.push("receipt_corpus_majority_match_rate_not_met");
  }
  if (unmatchedRows > 0) {
    blockers.push("true_unmatched_rows_remain");
  }
  if (offlineDelta !== 0) {
    blockers.push("offline_fuzzy_report_input_drift");
  }
  if (exactImportCandidates === 0) {
    blockers.push("no_strict_exact_code_import_candidates");
  }
  return blockers;
}

function normalizeMatchRateReport(value: unknown): MatchRateReport {
  if (!isRecord(value) || value.artifact !== "receipt_corpus_match_rate_gate_report") {
    throw new Error("Input must be receipt_corpus_match_rate_gate_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  const acceptedRows = nonNegativeInteger(counts.accepted_parsed_rows, "accepted_parsed_rows");
  const matchedRows = nonNegativeInteger(
    counts.rows_counted_as_matched,
    "rows_counted_as_matched",
  );
  const trueUnmatchedRows = nonNegativeInteger(
    counts.rows_counted_as_truly_unmatched,
    "rows_counted_as_truly_unmatched",
  );
  if (matchedRows + trueUnmatchedRows !== acceptedRows) {
    throw new Error(
      "rows_counted_as_matched plus rows_counted_as_truly_unmatched must equal accepted_parsed_rows.",
    );
  }
  return {
    artifact: "receipt_corpus_match_rate_gate_report",
    counts: {
      accepted_parsed_rows: acceptedRows,
      customer_facing_cheaper_rows: nonNegativeInteger(
        counts.customer_facing_cheaper_rows,
        "customer_facing_cheaper_rows",
      ),
      matched_but_not_cheaper_rows: nonNegativeInteger(
        counts.matched_but_not_cheaper_rows,
        "matched_but_not_cheaper_rows",
      ),
      minimum_match_rate_percent: finiteNumber(
        counts.minimum_match_rate_percent,
        "minimum_match_rate_percent",
      ),
      rows_counted_as_matched: matchedRows,
      rows_counted_as_truly_unmatched: trueUnmatchedRows,
    },
  };
}

function normalizeSourceCoverageReport(value: unknown): SourceCoverageReport {
  if (!isRecord(value) || value.artifact !== "receipt_corpus_source_coverage_report") {
    throw new Error("Input must be receipt_corpus_source_coverage_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  const rowsValue = value.rows;
  if (!Array.isArray(rowsValue)) throw new Error("source coverage rows must be an array.");
  return {
    artifact: "receipt_corpus_source_coverage_report",
    counts: {
      review_only_strict_source_candidates: nonNegativeInteger(
        counts.review_only_strict_source_candidates,
        "review_only_strict_source_candidates",
      ),
      source_price_not_cheaper_rows: nonNegativeInteger(
        counts.source_price_not_cheaper_rows,
        "source_price_not_cheaper_rows",
      ),
      unit_price_evidence_blocked_rows: nonNegativeInteger(
        counts.unit_price_evidence_blocked_rows,
        "unit_price_evidence_blocked_rows",
      ),
    },
    rows: rowsValue.map(normalizeSourceCoverageRow),
  };
}

function normalizeSourceCoverageRow(value: unknown): SourceCoverageRow {
  if (!isRecord(value)) throw new Error("source coverage row must be an object.");
  const decision = recordField(value, "decision");
  const blockers = decision.blockers;
  if (!Array.isArray(blockers) || !blockers.every((blocker) => typeof blocker === "string")) {
    throw new Error("source coverage row decision.blockers must be a string array.");
  }
  return {
    decision: {
      blockers,
      status: stringField(decision.status, "decision.status"),
    },
    parsed_name: stringField(value.parsed_name, "parsed_name"),
    receipt_code: nullableString(value.receipt_code, "receipt_code"),
    receipt_code_shape: nullableString(value.receipt_code_shape, "receipt_code_shape"),
    receipt_id: stringField(value.receipt_id, "receipt_id"),
    receipt_line_total: nullableNumber(value.receipt_line_total, "receipt_line_total"),
    receipt_quantity: nullableNumber(value.receipt_quantity, "receipt_quantity"),
    receipt_unit_price: nullableNumber(value.receipt_unit_price, "receipt_unit_price"),
    row_id: stringField(value.row_id, "row_id"),
    unmatched_reason: nullableString(value.unmatched_reason, "unmatched_reason"),
  };
}

function normalizeOfflineFuzzyReport(value: unknown): OfflineFuzzyReport {
  if (!isRecord(value) || value.artifact !== "offline_fuzzy_imported_catalog_report") {
    throw new Error("Input must be offline_fuzzy_imported_catalog_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const inputCounts = recordField(value, "input_counts");
  const rowsValue = value.row_candidates;
  if (!Array.isArray(rowsValue)) throw new Error("offline fuzzy row_candidates must be an array.");
  return {
    artifact: "offline_fuzzy_imported_catalog_report",
    input_counts: {
      parsed_rows: nonNegativeInteger(inputCounts.parsed_rows, "parsed_rows"),
    },
    row_candidates: rowsValue.map(normalizeOfflineFuzzyRow),
  };
}

function normalizeOfflineFuzzyRow(value: unknown): OfflineFuzzyRow {
  if (!isRecord(value)) throw new Error("offline fuzzy row must be an object.");
  const topCandidates = value.top_candidates;
  if (!Array.isArray(topCandidates)) {
    throw new Error("offline fuzzy row top_candidates must be an array.");
  }
  return {
    code: nullableString(value.code, "code"),
    code_shape: nullableString(value.code_shape, "code_shape"),
    normalized_name: stringField(value.normalized_name, "normalized_name"),
    parsed_name: stringField(value.parsed_name, "parsed_name"),
    receipt_id: stringField(value.receipt_id, "receipt_id"),
    row_id: stringField(value.row_id, "row_id"),
    row_key: stringField(value.row_key, "row_key"),
    source_context_status: nullableString(
      value.source_context_status,
      "source_context_status",
    ),
    store_ref: nullableString(value.store_ref, "store_ref"),
    top_candidates: topCandidates.map(normalizeOfflineFuzzyCandidate),
  };
}

function normalizeOfflineFuzzyCandidate(value: unknown): OfflineFuzzyCandidate {
  if (!isRecord(value)) throw new Error("offline fuzzy candidate must be an object.");
  const aliases = value.barcode_aliases;
  const blockers = value.blockers;
  const hardGates = value.hard_gates;
  if (!Array.isArray(aliases) || !aliases.every((alias) => typeof alias === "string")) {
    throw new Error("offline fuzzy candidate barcode_aliases must be a string array.");
  }
  if (!Array.isArray(blockers) || !blockers.every((blocker) => typeof blocker === "string")) {
    throw new Error("offline fuzzy candidate blockers must be a string array.");
  }
  if (!Array.isArray(hardGates) || !hardGates.every((gate) => typeof gate === "string")) {
    throw new Error("offline fuzzy candidate hard_gates must be a string array.");
  }
  return {
    barcode_aliases: aliases,
    blockers,
    canonical_key: nullableString(value.canonical_key, "canonical_key"),
    canonical_name: stringField(value.canonical_name, "canonical_name"),
    current_price_count: nonNegativeInteger(value.current_price_count, "current_price_count"),
    hard_gates: hardGates,
    score: finiteNumber(value.score, "score"),
    score_band: stringField(value.score_band, "score_band"),
    source_row_count: nonNegativeInteger(value.source_row_count, "source_row_count"),
  };
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>): void {
  let mayFlagCount = 0;
  for (const [key, value] of Object.entries(flags)) {
    if (!key.startsWith("may")) continue;
    mayFlagCount += 1;
    if (value !== false) {
      throw new Error(`${key} must be false for unmatched cluster aggregation.`);
    }
  }
  if (mayFlagCount === 0) {
    throw new Error("Input capability_flags must include explicit may* fail-closed flags.");
  }
}

function failClosedFlags(): FailClosedFlags {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableBroadFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function sourceRowKey(row: SourceCoverageRow): string {
  return `${row.receipt_id}:${row.row_id}:${row.receipt_code ?? "no_code"}`;
}

function isCustomerFacingCheaper(row: SourceCoverageRow): boolean {
  return row.decision.status === "already_customer_facing_cheaper_evidence";
}

function isLocatedNotCheaper(reason: string | null): boolean {
  return reason === "matched_source_not_cheaper" || reason === "matched_runtime_candidate_not_cheaper";
}

function isGlobalCodeShape(value: string | null): boolean {
  return value === "global_ean13_shape" || value === "global_upca_shape";
}

function sortCountRecord(value: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)));
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function recordField(value: unknown, fieldName: string): Record<string, unknown> {
  if (!isRecord(value) || !isRecord(value[fieldName])) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return value[fieldName];
}

function finiteNumber(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a finite number.`);
  }
  return value;
}

function nonNegativeInteger(value: unknown, fieldName: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
  }
  return Number(value);
}

function nullableNumber(value: unknown, fieldName: string): number | null {
  if (value === null || value === undefined) return null;
  return finiteNumber(value, fieldName);
}

function nullableString(value: unknown, fieldName: string): string | null {
  if (value === null || value === undefined) return null;
  return stringField(value, fieldName);
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value !== "string") throw new Error(`${fieldName} must be a string.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
  pnpm --dir web identity:receipt-corpus-unmatched-clusters -- --format=json

Clusters current receipt-corpus rows that remain truly unmatched after exact
code, approved-alias, and guarded-runtime-candidate lookup. It is read-only and
never writes database rows, activates aliases, enables broad fuzzy matching, or
promotes live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
