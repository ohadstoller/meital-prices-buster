import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  privateCodeCoveragePath: string;
  maxRows: number;
}

interface CoverageReport {
  artifact: "private_code_runtime_candidate_coverage_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: FailClosedCoverageFlags;
  counts: CoverageCounts;
  decision_counts?: Record<string, number>;
  rows: CoverageRow[];
  status: string;
}

interface FailClosedCoverageFlags {
  mayActivateAliases: false;
  mayClaimArbitraryHebrewReceiptSupport: false;
  mayEnableFuzzyMatching: false;
  mayEnableRuntimeCandidateMatching: false;
  mayPromoteLiveProof: false;
  mayWriteDb: false;
}

interface CoverageCounts {
  candidate_pairs_listed: number;
  private_or_non_global_receipt_rows: number;
  rows_missing_store_context: number;
  rows_with_chain_context: number;
  rows_with_review_candidates: number;
  rows_with_store_context: number;
  rows_with_strong_review_candidates: number;
}

interface CoverageRow {
  decision: {
    blockers: string[];
    next_action: string;
    status: string;
  };
  offline_fuzzy_row_found: boolean;
  offline_row_key: string;
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  source_context: {
    chain_context_available: boolean;
    receipt_chain_code: string | null;
    receipt_chain_context_source: string | null;
    receipt_chain_key: string | null;
    receipt_store_ref: string | null;
    runtime_candidate_allowed_by_report: false;
    source_context_required: true;
    store_context_available: boolean;
  };
  top_candidates: CoverageCandidate[];
}

interface CoverageCandidate {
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

interface EvaluatorReport {
  artifact: "private_code_chain_only_evaluator_report";
  artifact_version: "1.0";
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
    candidate_pairs_listed: number;
    evaluator_ready_rows: number;
    negative_guardrail_cases: number;
    positive_guardrail_cases: number;
    private_or_non_global_receipt_rows: number;
    review_candidate_pairs: number;
    review_only_candidate_rows: number;
    rows_missing_store_context: number;
    rows_with_chain_context: number;
    rows_with_store_context: number;
    rows_with_strong_review_candidates: number;
  };
  generated_at: string;
  guardrail_requirements: string[];
  input_refs: {
    private_code_coverage_ref: string;
  };
  review_rows: EvaluatorReviewRow[];
  status:
    | "blocked_no_private_code_review_candidates"
    | "blocked_chain_only_private_code_candidates_require_store_context"
    | "blocked_private_code_review_candidates_require_guardrail_cases";
}

interface EvaluatorReviewRow {
  candidate_count: number;
  evaluator_status:
    | "blocked_missing_store_context"
    | "blocked_missing_positive_negative_guardrails";
  offline_row_key: string;
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  source_context: CoverageRow["source_context"];
  top_review_candidate: {
    barcode_aliases: string[];
    blockers: string[];
    canonical_key: string | null;
    canonical_name: string;
    current_price_count: number;
    score: number;
    score_band: string;
    source_row_count: number;
  } | null;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_PRIVATE_CODE_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/private-code-runtime-candidate-coverage-chain-only-private-context-2026-06-20.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    privateCodeCoveragePath: DEFAULT_PRIVATE_CODE_COVERAGE_PATH,
    maxRows: 20,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--private-code-coverage") {
      options.privateCodeCoveragePath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): EvaluatorReport {
  const coverageReport = normalizeCoverageReport(loadJson(options.privateCodeCoveragePath));
  const allReviewRows = coverageReport.rows
    .filter(hasReviewCandidate)
    .map(toReviewRow);
  const counts = buildCounts(coverageReport, allReviewRows);

  return {
    artifact: "private_code_chain_only_evaluator_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: failClosedOutputFlags(),
    counts,
    generated_at: new Date().toISOString(),
    guardrail_requirements: [
      "selected_store_context_required_for_private_codes",
      "positive_case_required_for_each_candidate_class",
      "near_miss_negative_case_required_for_each_candidate_class",
      "ambiguous_or_tied_candidate_must_fail_closed",
      "valid_global_barcode_misses_must_not_fallback_to_name_matching",
    ],
    input_refs: {
      private_code_coverage_ref: repoRelativeOrSanitized(options.privateCodeCoveragePath),
    },
    review_rows: allReviewRows.slice(0, options.maxRows),
    status: statusForCounts(counts),
  };
}

function normalizeCoverageReport(value: unknown): CoverageReport {
  if (!isRecord(value) || value.artifact !== "private_code_runtime_candidate_coverage_report") {
    throw new Error("Input must be private_code_runtime_candidate_coverage_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayActivateAliases",
    "mayClaimArbitraryHebrewReceiptSupport",
    "mayEnableFuzzyMatching",
    "mayEnableRuntimeCandidateMatching",
    "mayPromoteLiveProof",
    "mayWriteDb",
  ]);

  const rows = arrayOfRecords(value.rows, "rows").map(normalizeCoverageRow);
  return {
    artifact: "private_code_runtime_candidate_coverage_report",
    artifact_version: "1.0",
    blockers: stringArray(value.blockers),
    capability_flags: failClosedCoverageFlags(),
    counts: normalizeCounts(recordField(value, "counts")),
    decision_counts: normalizeDecisionCounts(value.decision_counts),
    rows,
    status: stringField(value.status, "status"),
  };
}

function normalizeCounts(value: Record<string, unknown>): CoverageCounts {
  return {
    candidate_pairs_listed: numberField(value.candidate_pairs_listed, "candidate_pairs_listed"),
    private_or_non_global_receipt_rows: numberField(
      value.private_or_non_global_receipt_rows,
      "private_or_non_global_receipt_rows",
    ),
    rows_missing_store_context: numberField(
      value.rows_missing_store_context,
      "rows_missing_store_context",
    ),
    rows_with_chain_context: numberField(value.rows_with_chain_context, "rows_with_chain_context"),
    rows_with_review_candidates: numberField(
      value.rows_with_review_candidates,
      "rows_with_review_candidates",
    ),
    rows_with_store_context: numberField(value.rows_with_store_context, "rows_with_store_context"),
    rows_with_strong_review_candidates: numberField(
      value.rows_with_strong_review_candidates,
      "rows_with_strong_review_candidates",
    ),
  };
}

function normalizeDecisionCounts(value: unknown): Record<string, number> | undefined {
  if (!isRecord(value)) return undefined;
  return Object.entries(value).reduce<Record<string, number>>((counts, [key, count]) => {
    if (typeof count === "number" && Number.isFinite(count)) {
      counts[key] = count;
    }
    return counts;
  }, {});
}

function normalizeCoverageRow(row: Record<string, unknown>): CoverageRow {
  const sourceContext = recordField(row, "source_context");
  if (sourceContext.runtime_candidate_allowed_by_report !== false) {
    throw new Error("runtime_candidate_allowed_by_report must be false for chain-only evaluation.");
  }
  if (sourceContext.source_context_required !== true) {
    throw new Error("source_context_required must be true for private-code rows.");
  }

  return {
    decision: {
      blockers: stringArray(recordField(row, "decision").blockers),
      next_action: stringField(recordField(row, "decision").next_action, "decision.next_action"),
      status: stringField(recordField(row, "decision").status, "decision.status"),
    },
    offline_fuzzy_row_found: row.offline_fuzzy_row_found === true,
    offline_row_key: stringField(row.offline_row_key, "offline_row_key"),
    parsed_name: nullableString(row.parsed_name),
    receipt_code: nullableString(row.receipt_code),
    receipt_code_shape: nullableString(row.receipt_code_shape),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    row_id: stringField(row.row_id, "row_id"),
    source_context: {
      chain_context_available: sourceContext.chain_context_available === true,
      receipt_chain_code: nullableString(sourceContext.receipt_chain_code),
      receipt_chain_context_source: nullableString(
        sourceContext.receipt_chain_context_source,
      ),
      receipt_chain_key: nullableString(sourceContext.receipt_chain_key),
      receipt_store_ref: nullableString(sourceContext.receipt_store_ref),
      runtime_candidate_allowed_by_report: false,
      source_context_required: true,
      store_context_available: sourceContext.store_context_available === true,
    },
    top_candidates: arrayOfRecords(row.top_candidates, "top_candidates").map(
      normalizeCoverageCandidate,
    ),
  };
}

function normalizeCoverageCandidate(candidate: Record<string, unknown>): CoverageCandidate {
  assertCapabilityFlagsFalse(candidate, [
    "may_activate_alias",
    "may_auto_accept",
    "may_enable_fuzzy_matching",
    "may_match_runtime",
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

function buildCounts(
  coverageReport: CoverageReport,
  reviewRows: EvaluatorReviewRow[],
): EvaluatorReport["counts"] {
  const reviewCandidatePairs = coverageReport.rows
    .flatMap((row) => row.top_candidates)
    .filter(isReviewCandidate).length;
  const evaluatorReadyRows = reviewRows.filter(
    (row) => row.evaluator_status === "blocked_missing_positive_negative_guardrails",
  ).length;

  return {
    candidate_pairs_listed: coverageReport.counts.candidate_pairs_listed,
    evaluator_ready_rows: evaluatorReadyRows,
    negative_guardrail_cases: 0,
    positive_guardrail_cases: 0,
    private_or_non_global_receipt_rows:
      coverageReport.counts.private_or_non_global_receipt_rows,
    review_candidate_pairs: reviewCandidatePairs,
    review_only_candidate_rows: reviewRows.length,
    rows_missing_store_context: coverageReport.counts.rows_missing_store_context,
    rows_with_chain_context: coverageReport.counts.rows_with_chain_context,
    rows_with_store_context: coverageReport.counts.rows_with_store_context,
    rows_with_strong_review_candidates:
      coverageReport.counts.rows_with_strong_review_candidates,
  };
}

function toReviewRow(row: CoverageRow): EvaluatorReviewRow {
  const topReviewCandidate = row.top_candidates.find(isReviewCandidate) ?? null;
  return {
    candidate_count: row.top_candidates.length,
    evaluator_status: row.source_context.store_context_available
      ? "blocked_missing_positive_negative_guardrails"
      : "blocked_missing_store_context",
    offline_row_key: row.offline_row_key,
    parsed_name: row.parsed_name,
    receipt_code: row.receipt_code,
    receipt_code_shape: row.receipt_code_shape,
    receipt_id: row.receipt_id,
    row_id: row.row_id,
    source_context: row.source_context,
    top_review_candidate: topReviewCandidate
      ? {
          barcode_aliases: topReviewCandidate.barcode_aliases,
          blockers: topReviewCandidate.blockers,
          canonical_key: topReviewCandidate.canonical_key,
          canonical_name: topReviewCandidate.canonical_name,
          current_price_count: topReviewCandidate.current_price_count,
          score: topReviewCandidate.score,
          score_band: topReviewCandidate.score_band,
          source_row_count: topReviewCandidate.source_row_count,
        }
      : null,
  };
}

function statusForCounts(counts: EvaluatorReport["counts"]): EvaluatorReport["status"] {
  if (counts.review_only_candidate_rows === 0) return "blocked_no_private_code_review_candidates";
  if (counts.evaluator_ready_rows === 0) {
    return "blocked_chain_only_private_code_candidates_require_store_context";
  }
  return "blocked_private_code_review_candidates_require_guardrail_cases";
}

function blockersForCounts(counts: EvaluatorReport["counts"]): string[] {
  const blockers = [
    "private_code_chain_only_evaluator_is_read_only",
    "runtime_candidate_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "positive_negative_guardrail_cases_required",
  ];

  if (counts.review_only_candidate_rows === 0) {
    blockers.push("no_private_code_review_candidates");
  }

  if (counts.rows_missing_store_context > 0) {
    blockers.push("private_code_rows_require_selected_store_context");
  }

  if (counts.evaluator_ready_rows === 0 && counts.review_only_candidate_rows > 0) {
    blockers.push("no_store_context_private_code_review_candidates_are_evaluator_ready");
  }

  return blockers;
}

function hasReviewCandidate(row: CoverageRow): boolean {
  return row.top_candidates.some(isReviewCandidate);
}

function isReviewCandidate(candidate: CoverageCandidate): boolean {
  return (
    candidate.score_band === "review_candidate" ||
    candidate.score_band === "strong_review_candidate"
  );
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] !== false) {
      throw new Error(`${key} must be false for private-code chain-only evaluation.`);
    }
  }
}

function failClosedCoverageFlags(): FailClosedCoverageFlags {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function failClosedOutputFlags(): EvaluatorReport["capability_flags"] {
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
  return Math.round(value * 10000) / 10000;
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
  pnpm --dir web identity:private-code-chain-only-evaluator -- \\
    --private-code-coverage docs/data/private-code-runtime-candidate-coverage-chain-only-private-context-2026-06-20.json \\
    --format=json

Evaluates whether chain-only private-code review candidates have enough source
context and guardrail coverage to become runtime candidates. This is read-only
and never enables aliases, fuzzy matching, runtime candidates, live proof, or DB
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
