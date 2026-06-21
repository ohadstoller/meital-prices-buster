import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  offlineFuzzyReportPath: string;
  maxRows: number;
}

interface OfflineFuzzyReport {
  artifact: "offline_fuzzy_imported_catalog_report";
  capability_flags: OfflineFuzzyFlags;
  input_counts: {
    parsed_rows: number;
  };
  row_candidates: OfflineFuzzyRow[];
}

interface OfflineFuzzyFlags {
  mayActivateAliases: false;
  mayAutoAcceptAliases: false;
  mayEnableFuzzyMatching: false;
  mayMatchRuntime: false;
  mayPromoteLiveProof: false;
  mayWriteDb: false;
}

interface OfflineFuzzyRow {
  chain_code: string | null;
  chain_key: string | null;
  code: string | null;
  code_shape: string | null;
  line_total: number | null;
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
  canonical_product_id: string;
  current_price_count: number;
  hard_gates: string[];
  may_activate_alias: false;
  may_auto_accept: false;
  may_enable_fuzzy_matching: false;
  may_match_runtime: false;
  pair_id: string;
  score: number;
  score_band: string;
  source_row_count: number;
}

interface UnsupportedCodeNameCandidateReport {
  artifact: "unsupported_code_name_candidate_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: FailClosedFlags;
  counts: {
    evaluator_ready_rows: 0;
    global_code_rows_excluded: number;
    input_rows: number;
    missing_code_rows: number;
    name_package_candidate_rows: number;
    private_code_global_suffix_candidate_rows: number;
    private_or_non_global_code_rows: number;
    unsupported_or_missing_code_rows: number;
  };
  generated_at: string;
  input_refs: {
    offline_fuzzy_report_ref: string;
  };
  rows: UnsupportedCodeNameCandidateRow[];
  status:
    | "blocked_no_unsupported_code_name_candidates"
    | "blocked_name_candidates_require_evaluator_guardrails";
}

interface FailClosedFlags {
  mayActivateAliases: false;
  mayClaimArbitraryHebrewReceiptSupport: false;
  mayEnableFuzzyMatching: false;
  mayEnableRuntimeCandidateMatching: false;
  mayPromoteLiveProof: false;
  mayWriteDb: false;
}

interface UnsupportedCodeNameCandidateRow {
  chain_code: string | null;
  chain_key: string | null;
  code_scope: "unsupported_or_missing_receipt_code";
  decision: {
    blockers: string[];
    next_action: "add_evaluator_positive_and_near_miss_cases_before_runtime_use";
    status:
      | "review_only_name_package_candidate"
      | "review_only_private_code_global_suffix_candidate";
  };
  line_total: number | null;
  normalized_name: string;
  offline_row_key: string;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  source_context_status: string | null;
  store_ref: string | null;
  top_name_candidate: {
    barcode_aliases: string[];
    blockers: string[];
    canonical_key: string | null;
    canonical_name: string;
    current_price_count: number;
    hard_gates: string[];
    score: number;
    score_band: string;
    score_gap_to_next: number | null;
    source_row_count: number;
  };
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_OFFLINE_FUZZY_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json",
);
const PRIVATE_CODE_GLOBAL_SUFFIX_REVIEW_BLOCKER =
  "private_code_global_suffix_review_only";

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    maxRows: 20,
    offlineFuzzyReportPath: DEFAULT_OFFLINE_FUZZY_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--offline-fuzzy-report") {
      options.offlineFuzzyReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--max-rows") {
      options.maxRows = parsePositiveInteger(requireNextArg(argv, index, arg), arg);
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

function run(options: CliOptions): UnsupportedCodeNameCandidateReport {
  const offlineFuzzyReport = normalizeOfflineFuzzyReport(loadJson(options.offlineFuzzyReportPath));
  const unsupportedRows = offlineFuzzyReport.row_candidates.filter(isUnsupportedOrMissingCodeRow);
  const candidateRows = unsupportedRows
    .map(toNameCandidateRow)
    .filter((row): row is UnsupportedCodeNameCandidateRow => row !== null);
  const rows = candidateRows.slice(0, options.maxRows);
  const privateCodeGlobalSuffixCandidateRows = candidateRows.filter((row) =>
    row.top_name_candidate.blockers.includes(PRIVATE_CODE_GLOBAL_SUFFIX_REVIEW_BLOCKER),
  ).length;
  const counts = {
    evaluator_ready_rows: 0 as const,
    global_code_rows_excluded: offlineFuzzyReport.row_candidates.filter(isGlobalCodeRow).length,
    input_rows: offlineFuzzyReport.row_candidates.length,
    missing_code_rows: unsupportedRows.filter((row) => !row.code || row.code_shape === "missing_code").length,
    name_package_candidate_rows: candidateRows.length,
    private_code_global_suffix_candidate_rows: privateCodeGlobalSuffixCandidateRows,
    private_or_non_global_code_rows: unsupportedRows.filter(
      (row) => row.code && row.code_shape !== "missing_code",
    ).length,
    unsupported_or_missing_code_rows: unsupportedRows.length,
  };

  return {
    artifact: "unsupported_code_name_candidate_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts.name_package_candidate_rows),
    capability_flags: failClosedFlags(),
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      offline_fuzzy_report_ref: repoRelativeOrSanitized(options.offlineFuzzyReportPath),
    },
    rows,
    status:
      candidateRows.length > 0
        ? "blocked_name_candidates_require_evaluator_guardrails"
        : "blocked_no_unsupported_code_name_candidates",
  };
}

function toNameCandidateRow(
  row: OfflineFuzzyRow,
): UnsupportedCodeNameCandidateRow | null {
  const topCandidate = row.top_candidates.find(isReviewCandidate);
  if (!topCandidate) return null;

  const nextCandidate = row.top_candidates.find(
    (candidate) => candidate.pair_id !== topCandidate.pair_id,
  );
  const suffixCandidate = isPrivateCodeGlobalSuffixReviewCandidate(topCandidate);

  return {
    chain_code: row.chain_code,
    chain_key: row.chain_key,
    code_scope: "unsupported_or_missing_receipt_code",
    decision: {
      blockers: [
        "unsupported_receipt_code_ignored_as_source_truth",
        suffixCandidate
          ? "private_code_global_suffix_candidate_is_review_only"
          : "name_package_candidate_is_review_only",
        "evaluator_guardrails_required_before_runtime_use",
        "runtime_candidate_matching_not_enabled_by_this_report",
        "fuzzy_matching_not_enabled_by_this_report",
        "db_writes_not_allowed_by_this_report",
        "live_proof_not_promoted_by_this_report",
      ],
      next_action: "add_evaluator_positive_and_near_miss_cases_before_runtime_use",
      status: suffixCandidate
        ? "review_only_private_code_global_suffix_candidate"
        : "review_only_name_package_candidate",
    },
    line_total: row.line_total,
    normalized_name: row.normalized_name,
    offline_row_key: row.row_key,
    parsed_name: row.parsed_name,
    receipt_code: row.code,
    receipt_code_shape: row.code_shape,
    receipt_id: row.receipt_id,
    row_id: row.row_id,
    source_context_status: row.source_context_status,
    store_ref: row.store_ref,
    top_name_candidate: {
      barcode_aliases: topCandidate.barcode_aliases,
      blockers: topCandidate.blockers,
      canonical_key: topCandidate.canonical_key,
      canonical_name: topCandidate.canonical_name,
      current_price_count: topCandidate.current_price_count,
      hard_gates: topCandidate.hard_gates,
      score: topCandidate.score,
      score_band: topCandidate.score_band,
      score_gap_to_next: nextCandidate
        ? roundScore(topCandidate.score - nextCandidate.score)
        : null,
      source_row_count: topCandidate.source_row_count,
    },
  };
}

function normalizeOfflineFuzzyReport(value: unknown): OfflineFuzzyReport {
  if (!isRecord(value) || value.artifact !== "offline_fuzzy_imported_catalog_report") {
    throw new Error("Input must be offline_fuzzy_imported_catalog_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayAutoAcceptAliases",
    "mayActivateAliases",
    "mayMatchRuntime",
    "mayEnableFuzzyMatching",
    "mayWriteDb",
    "mayPromoteLiveProof",
  ]);

  return {
    artifact: "offline_fuzzy_imported_catalog_report",
    capability_flags: failClosedOfflineFuzzyFlags(),
    input_counts: {
      parsed_rows: numberField(recordField(value, "input_counts").parsed_rows, "parsed_rows"),
    },
    row_candidates: arrayOfRecords(value.row_candidates, "row_candidates").map(
      normalizeOfflineFuzzyRow,
    ),
  };
}

function normalizeOfflineFuzzyRow(row: Record<string, unknown>): OfflineFuzzyRow {
  return {
    chain_code: nullableString(row.chain_code),
    chain_key: nullableString(row.chain_key),
    code: nullableString(row.code),
    code_shape: nullableString(row.code_shape) ?? "missing_code",
    line_total: nullableNumber(row.line_total),
    normalized_name: stringField(row.normalized_name, "normalized_name"),
    parsed_name: stringField(row.parsed_name, "parsed_name"),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    row_id: stringField(row.row_id, "row_id"),
    row_key: stringField(row.row_key, "row_key"),
    source_context_status: nullableString(row.source_context_status),
    store_ref: nullableString(row.store_ref),
    top_candidates: arrayOfRecords(row.top_candidates, "top_candidates").map(
      normalizeOfflineFuzzyCandidate,
    ),
  };
}

function normalizeOfflineFuzzyCandidate(
  candidate: Record<string, unknown>,
): OfflineFuzzyCandidate {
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

function isUnsupportedOrMissingCodeRow(row: OfflineFuzzyRow): boolean {
  return !isGlobalCodeRow(row);
}

function isGlobalCodeRow(row: OfflineFuzzyRow): boolean {
  return (
    isGlobalCodeValue(row.code) ||
    row.code_shape === "global_ean13_shape" ||
    row.code_shape === "global_upca_shape" ||
    row.code_shape === "global_ean8_shape"
  );
}

function isGlobalCodeValue(code: string | null): boolean {
  return typeof code === "string" && /^(\d{8}|\d{12}|\d{13})$/u.test(code);
}

function isReviewCandidate(candidate: OfflineFuzzyCandidate): boolean {
  const noHardGateReviewCandidate =
    (candidate.score_band === "review_candidate" ||
      candidate.score_band === "strong_review_candidate") &&
    candidate.hard_gates.length === 0 &&
    candidate.current_price_count > 0 &&
    candidate.source_row_count > 0;

  return noHardGateReviewCandidate || isPrivateCodeGlobalSuffixReviewCandidate(candidate);
}

function isPrivateCodeGlobalSuffixReviewCandidate(
  candidate: OfflineFuzzyCandidate,
): boolean {
  return (
    candidate.score_band === "review_candidate" &&
    candidate.blockers.includes(PRIVATE_CODE_GLOBAL_SUFFIX_REVIEW_BLOCKER) &&
    candidate.current_price_count > 0 &&
    candidate.source_row_count > 0
  );
}

function blockersForCounts(namePackageCandidateRows: number): string[] {
  const blockers = [
    "unsupported_code_name_candidate_report_is_read_only",
    "unsupported_receipt_code_ignored_as_source_truth",
    "evaluator_guardrails_required_before_runtime_use",
    "runtime_candidate_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];

  if (namePackageCandidateRows === 0) {
    blockers.push("no_unsupported_code_name_candidates");
  }

  return blockers;
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] !== false) {
      throw new Error(`${key} must be false for unsupported-code name-candidate evaluation.`);
    }
  }
}

function failClosedOfflineFuzzyFlags(): OfflineFuzzyFlags {
  return {
    mayActivateAliases: false,
    mayAutoAcceptAliases: false,
    mayEnableFuzzyMatching: false,
    mayMatchRuntime: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function failClosedFlags(): FailClosedFlags {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableFuzzyMatching: false,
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

function arrayOfRecords(value: unknown, fieldName: string): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) {
    throw new Error(`Input ${fieldName} must be an array.`);
  }

  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`Input ${fieldName}[${index}] must be an object.`);
    }
    return entry;
  });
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
  return roundScore(value);
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? roundScore(value) : null;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

function roundScore(value: number): number {
  return Math.round(value * 10000) / 10000;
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
  pnpm --dir web identity:unsupported-code-name-candidates -- \\
    --offline-fuzzy-report docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json \\
    --format=json

Builds a read-only report for receipt rows with missing, private, or otherwise
unsupported codes that still have offline name/package candidates. It never
enables runtime matching, fuzzy matching, alias activation, live proof, or DB
writes.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
