import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  broaderSourceEvidencePath: string;
  unmatchedClusterReportPath: string;
}

interface ClusterReport {
  artifact: "receipt_corpus_unmatched_cluster_report";
  cluster_counts: Record<string, number>;
  rows: ClusterRow[];
}

interface ClusterRow {
  cluster: string;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
}

interface BroaderSourceEvidenceReport {
  artifact: "broader_source_evidence_inspection_report";
  candidates: BroaderCandidate[];
}

interface BroaderCandidate {
  broader_source_matches: BroaderSourceMatch[];
  code: string;
  code_shape: string | null;
  selected_store_readiness: {
    decision_reason: string;
    decision_status: string;
    found_selected_store_rows: number;
    readiness_bucket: string;
    selected_store_rows_required: number;
  };
}

interface BroaderSourceMatch {
  chain_key: string | null;
  external_store_id: string | null;
  found: boolean;
  item_name: string | null;
  price: number | null;
  source_file: string | null;
  source_row_ref: string | null;
}

type DecisionStatus =
  | "blocked_not_found_in_broader_sample"
  | "blocked_missing_selected_store_source_price_proof"
  | "review_only_selected_store_import_candidate";

interface DecisionRow {
  code: string;
  code_shape: string | null;
  decision: {
    blockers: string[];
    next_action:
      | "move_to_private_code_or_name_scorer_work"
      | "refresh_official_source_evidence_before_import"
      | "run_controlled_selected_store_import";
    status: DecisionStatus;
  };
  found_broader_chain_count: number;
  found_broader_rows: number;
  receipt_rows: Array<{
    parsed_name: string;
    receipt_id: string;
    row_id: string;
  }>;
  selected_store_readiness: BroaderCandidate["selected_store_readiness"] | null;
}

interface DecisionReport {
  artifact: "receipt_corpus_global_exact_source_decision_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableBroadFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  counts: {
    blocked_missing_selected_store_source_price_proof_codes: number;
    blocked_not_found_in_broader_sample_codes: number;
    exact_global_cluster_rows: number;
    exact_global_unique_codes: number;
    private_or_chain_code_rows_waiting_after_this_decision: number;
    review_only_selected_store_import_candidate_codes: number;
  };
  generated_at: string;
  input_refs: {
    broader_source_evidence_ref: string;
    unmatched_cluster_report_ref: string;
  };
  next_actions: Array<{
    action:
      | "skip_global_exact_import_for_current_cluster"
      | "move_to_private_code_source_context_and_guarded_scorer"
      | "move_to_no_code_parser_and_guarded_scorer"
      | "controlled_import_then_match_rate_gate";
    row_count: number;
  }>;
  rows: DecisionRow[];
  status:
    | "blocked_no_global_exact_import_candidates"
    | "review_only_global_exact_import_candidates_present";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_UNMATCHED_CLUSTER_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-unmatched-clusters-2026-06-21.json",
);
const DEFAULT_BROADER_SOURCE_EVIDENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    broaderSourceEvidencePath: DEFAULT_BROADER_SOURCE_EVIDENCE_PATH,
    unmatchedClusterReportPath: DEFAULT_UNMATCHED_CLUSTER_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--unmatched-cluster-report") {
      options.unmatchedClusterReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--broader-source-evidence") {
      options.broaderSourceEvidencePath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): DecisionReport {
  const clusterReport = normalizeClusterReport(loadJson(options.unmatchedClusterReportPath));
  const broaderReport = normalizeBroaderSourceReport(loadJson(options.broaderSourceEvidencePath));
  const candidatesByCode = new Map(broaderReport.candidates.map((candidate) => [candidate.code, candidate]));
  const rowsByCode = groupExactGlobalRowsByCode(clusterReport.rows);
  const rows = [...rowsByCode].map(([code, clusterRows]) =>
    buildDecisionRow(code, clusterRows, candidatesByCode.get(code)),
  );
  const counts = buildCounts(rows, clusterReport);

  return {
    artifact: "receipt_corpus_global_exact_source_decision_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: failClosedFlags(),
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      broader_source_evidence_ref: repoRelativeOrSanitized(options.broaderSourceEvidencePath),
      unmatched_cluster_report_ref: repoRelativeOrSanitized(options.unmatchedClusterReportPath),
    },
    next_actions: nextActions(counts, clusterReport),
    rows,
    status:
      counts.review_only_selected_store_import_candidate_codes > 0
        ? "review_only_global_exact_import_candidates_present"
        : "blocked_no_global_exact_import_candidates",
  };
}

function buildDecisionRow(
  code: string,
  clusterRows: ClusterRow[],
  candidate: BroaderCandidate | undefined,
): DecisionRow {
  const foundRows = candidate?.broader_source_matches.filter((row) => row.found) ?? [];
  const selectedStoreReadiness = candidate?.selected_store_readiness ?? null;
  const foundChainCount = new Set(foundRows.map((row) => row.chain_key).filter(Boolean)).size;
  const decision = decisionForCandidate(candidate, foundRows);

  return {
    code,
    code_shape: clusterRows[0]?.receipt_code_shape ?? candidate?.code_shape ?? null,
    decision,
    found_broader_chain_count: foundChainCount,
    found_broader_rows: foundRows.length,
    receipt_rows: clusterRows.map((row) => ({
      parsed_name: row.parsed_name,
      receipt_id: row.receipt_id,
      row_id: row.row_id,
    })),
    selected_store_readiness: selectedStoreReadiness,
  };
}

function decisionForCandidate(
  candidate: BroaderCandidate | undefined,
  foundRows: BroaderSourceMatch[],
): DecisionRow["decision"] {
  if (!candidate || foundRows.length === 0) {
    return {
      blockers: ["official_source_evidence_not_found_for_code"],
      next_action: "move_to_private_code_or_name_scorer_work",
      status: "blocked_not_found_in_broader_sample",
    };
  }

  if (candidate.selected_store_readiness.decision_status === "strict_import_candidate") {
    return {
      blockers: ["controlled_import_and_evaluator_required_before_runtime_use"],
      next_action: "run_controlled_selected_store_import",
      status: "review_only_selected_store_import_candidate",
    };
  }

  return {
    blockers: [
      "selected_store_source_price_proof_missing",
      candidate.selected_store_readiness.decision_reason,
    ],
    next_action: "refresh_official_source_evidence_before_import",
    status: "blocked_missing_selected_store_source_price_proof",
  };
}

function buildCounts(rows: DecisionRow[], clusterReport: ClusterReport): DecisionReport["counts"] {
  return {
    blocked_missing_selected_store_source_price_proof_codes: rows.filter(
      (row) => row.decision.status === "blocked_missing_selected_store_source_price_proof",
    ).length,
    blocked_not_found_in_broader_sample_codes: rows.filter(
      (row) => row.decision.status === "blocked_not_found_in_broader_sample",
    ).length,
    exact_global_cluster_rows: rows.reduce((count, row) => count + row.receipt_rows.length, 0),
    exact_global_unique_codes: rows.length,
    private_or_chain_code_rows_waiting_after_this_decision: nonNegativeInteger(
      clusterReport.cluster_counts.private_or_chain_code_needs_source_context_or_scorer,
      "private_or_chain_code_needs_source_context_or_scorer",
    ),
    review_only_selected_store_import_candidate_codes: rows.filter(
      (row) => row.decision.status === "review_only_selected_store_import_candidate",
    ).length,
  };
}

function blockersForCounts(counts: DecisionReport["counts"]): string[] {
  const blockers = [
    "report_is_diagnostic_only",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "broad_fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "arbitrary_hebrew_receipt_support_not_claimed",
  ];

  if (counts.review_only_selected_store_import_candidate_codes === 0) {
    blockers.push("no_global_exact_selected_store_import_candidates");
  }
  if (counts.blocked_not_found_in_broader_sample_codes > 0) {
    blockers.push("global_exact_codes_not_found_in_broader_source_evidence");
  }
  if (counts.blocked_missing_selected_store_source_price_proof_codes > 0) {
    blockers.push("global_exact_codes_missing_selected_store_source_price_proof");
  }
  return blockers;
}

function nextActions(
  counts: DecisionReport["counts"],
  clusterReport: ClusterReport,
): DecisionReport["next_actions"] {
  const actions: DecisionReport["next_actions"] = [];
  if (counts.review_only_selected_store_import_candidate_codes === 0) {
    actions.push({
      action: "skip_global_exact_import_for_current_cluster",
      row_count: counts.exact_global_cluster_rows,
    });
  } else {
    actions.push({
      action: "controlled_import_then_match_rate_gate",
      row_count: counts.review_only_selected_store_import_candidate_codes,
    });
  }
  const privateRows = nonNegativeInteger(
    clusterReport.cluster_counts.private_or_chain_code_needs_source_context_or_scorer,
    "private_or_chain_code_needs_source_context_or_scorer",
  );
  const noCodeRows = nonNegativeInteger(
    clusterReport.cluster_counts.no_code_name_only_needs_parser_or_scorer,
    "no_code_name_only_needs_parser_or_scorer",
  );
  if (privateRows > 0) {
    actions.push({
      action: "move_to_private_code_source_context_and_guarded_scorer",
      row_count: privateRows,
    });
  }
  if (noCodeRows > 0) {
    actions.push({
      action: "move_to_no_code_parser_and_guarded_scorer",
      row_count: noCodeRows,
    });
  }
  return actions;
}

function groupExactGlobalRowsByCode(rows: ClusterRow[]): Map<string, ClusterRow[]> {
  const grouped = new Map<string, ClusterRow[]>();
  for (const row of rows) {
    if (row.cluster !== "exact_global_code_missing_official_source") continue;
    if (!row.receipt_code) {
      throw new Error("exact global cluster row must include receipt_code.");
    }
    grouped.set(row.receipt_code, [...(grouped.get(row.receipt_code) ?? []), row]);
  }
  return grouped;
}

function normalizeClusterReport(value: unknown): ClusterReport {
  if (!isRecord(value) || value.artifact !== "receipt_corpus_unmatched_cluster_report") {
    throw new Error("Input must be receipt_corpus_unmatched_cluster_report.");
  }
  assertMayFlagsFalse(recordField(value, "capability_flags"));
  if (!Array.isArray(value.rows)) throw new Error("cluster report rows must be an array.");
  return {
    artifact: "receipt_corpus_unmatched_cluster_report",
    cluster_counts: recordField(value, "cluster_counts") as Record<string, number>,
    rows: value.rows.map(normalizeClusterRow),
  };
}

function normalizeClusterRow(value: unknown): ClusterRow {
  if (!isRecord(value)) throw new Error("cluster row must be an object.");
  return {
    cluster: stringField(value.cluster, "cluster"),
    parsed_name: stringField(value.parsed_name, "parsed_name"),
    receipt_code: nullableString(value.receipt_code, "receipt_code"),
    receipt_code_shape: nullableString(value.receipt_code_shape, "receipt_code_shape"),
    receipt_id: stringField(value.receipt_id, "receipt_id"),
    row_id: stringField(value.row_id, "row_id"),
  };
}

function normalizeBroaderSourceReport(value: unknown): BroaderSourceEvidenceReport {
  if (!isRecord(value) || value.artifact !== "broader_source_evidence_inspection_report") {
    throw new Error("Input must be broader_source_evidence_inspection_report.");
  }
  assertBooleanCapabilityFlagsFalse(recordField(value, "capability_flags"));
  if (!Array.isArray(value.candidates)) throw new Error("broader source candidates must be an array.");
  return {
    artifact: "broader_source_evidence_inspection_report",
    candidates: value.candidates.map(normalizeBroaderCandidate),
  };
}

function normalizeBroaderCandidate(value: unknown): BroaderCandidate {
  if (!isRecord(value)) throw new Error("broader source candidate must be an object.");
  const matches = value.broader_source_matches;
  if (!Array.isArray(matches)) {
    throw new Error("broader source candidate broader_source_matches must be an array.");
  }
  return {
    broader_source_matches: matches.map(normalizeBroaderSourceMatch),
    code: stringField(value.code, "code"),
    code_shape: nullableString(value.code_shape, "code_shape"),
    selected_store_readiness: normalizeSelectedStoreReadiness(
      recordField(value, "selected_store_readiness"),
    ),
  };
}

function normalizeSelectedStoreReadiness(value: Record<string, unknown>): BroaderCandidate["selected_store_readiness"] {
  return {
    decision_reason: stringField(value.decision_reason, "decision_reason"),
    decision_status: stringField(value.decision_status, "decision_status"),
    found_selected_store_rows: nonNegativeInteger(
      value.found_selected_store_rows,
      "found_selected_store_rows",
    ),
    readiness_bucket: stringField(value.readiness_bucket, "readiness_bucket"),
    selected_store_rows_required: nonNegativeInteger(
      value.selected_store_rows_required,
      "selected_store_rows_required",
    ),
  };
}

function normalizeBroaderSourceMatch(value: unknown): BroaderSourceMatch {
  if (!isRecord(value)) throw new Error("broader source match must be an object.");
  return {
    chain_key: nullableString(value.chain_key, "chain_key"),
    external_store_id: nullableString(value.external_store_id, "external_store_id"),
    found: value.found === true,
    item_name: nullableString(value.item_name, "item_name"),
    price: nullableNumber(value.price, "price"),
    source_file: nullableString(value.source_file, "source_file"),
    source_row_ref: nullableString(value.source_row_ref, "source_row_ref"),
  };
}

function assertMayFlagsFalse(flags: Record<string, unknown>): void {
  let mayFlagCount = 0;
  for (const [key, value] of Object.entries(flags)) {
    if (!key.startsWith("may")) continue;
    mayFlagCount += 1;
    if (value !== false) {
      throw new Error(`${key} must be false for global exact source decisions.`);
    }
  }
  if (mayFlagCount === 0) {
    throw new Error("Input capability_flags must include explicit may* fail-closed flags.");
  }
}

function assertBooleanCapabilityFlagsFalse(flags: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(flags)) {
    if (value !== false) {
      throw new Error(`${key} must be false for global exact source decisions.`);
    }
  }
}

function failClosedFlags(): DecisionReport["capability_flags"] {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableBroadFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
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

function nonNegativeInteger(value: unknown, fieldName: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
  }
  return Number(value);
}

function nullableNumber(value: unknown, fieldName: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a finite number.`);
  }
  return value;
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
  pnpm --dir web identity:receipt-corpus-global-exact-source-decision -- --format=json

Decides whether the current exact-global unmatched receipt cluster has any
selected-store source-backed import candidates. It is read-only and cannot
write database rows or enable runtime matching.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
