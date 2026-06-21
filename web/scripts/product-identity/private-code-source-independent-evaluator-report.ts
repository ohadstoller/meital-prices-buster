import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  privateCodeCoveragePath: string;
  unsupportedCodeNameEvaluatorPath: string;
  maxRows: number;
}

interface PrivateCodeCoverageReport {
  artifact: "private_code_runtime_candidate_coverage_report";
  capability_flags: FailClosedFlags;
  rows: PrivateCodeCoverageRow[];
}

interface PrivateCodeCoverageRow {
  decision: {
    status: string;
  };
  offline_row_key: string;
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  source_context: {
    chain_context_available: boolean;
    receipt_chain_context_source: string | null;
    receipt_chain_key: string | null;
    receipt_store_ref: string | null;
    runtime_candidate_allowed_by_report: false;
    store_context_available: boolean;
  };
  top_candidates: PrivateCodeCandidate[];
}

interface PrivateCodeCandidate {
  barcode_aliases: string[];
  canonical_key: string | null;
  canonical_name: string;
  canonical_product_id: string;
  current_price_count: number;
  hard_gates: string[];
  may_activate_alias: false;
  may_auto_accept: false;
  may_enable_fuzzy_matching: false;
  may_match_runtime: false;
  score: number;
  score_band: string;
  source_row_count: number;
}

interface UnsupportedCodeNameEvaluatorReport {
  artifact: "unsupported_code_name_candidate_evaluator_report";
  capability_flags: FailClosedFlags;
  evaluated_rows: UnsupportedEvaluatorRow[];
  guardrail: {
    counts: {
      falseNegatives: number;
      falsePositives: number;
      totalCases: number;
      trueNegativeBlocks: number;
      truePositiveMatches: number;
      wrongCanonicalMatches: number;
    };
    status: string;
  };
  status: string;
}

interface UnsupportedEvaluatorRow {
  guardrail_case_ids: string[];
  offline_row_key: string;
  top_name_candidate: {
    canonical_key: string | null;
    canonical_name: string;
  };
}

interface FailClosedFlags {
  mayActivateAliases: false;
  mayClaimArbitraryHebrewReceiptSupport: false;
  mayEnableFuzzyMatching: false;
  mayEnableRuntimeCandidateMatching: false;
  mayPromoteLiveProof: false;
  mayWriteDb: false;
}

interface HandoffReport {
  artifact: "private_code_source_independent_evaluator_handoff_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: FailClosedFlags;
  counts: {
    evaluator_mapped_review_rows: number;
    evaluator_missing_review_rows: number;
    evaluator_wrong_candidate_rows: number;
    guardrail_cases: number;
    guardrail_false_negatives: number;
    guardrail_false_positives: number;
    guardrail_true_negative_blocks: number;
    guardrail_true_positive_matches: number;
    guardrail_wrong_canonical_matches: number;
    private_review_candidate_rows: number;
  };
  generated_at: string;
  input_refs: {
    private_code_coverage_ref: string;
    unsupported_code_name_evaluator_ref: string;
  };
  rows: HandoffRow[];
  status:
    | "blocked_no_private_review_candidates"
    | "blocked_evaluator_missing_private_review_candidates"
    | "blocked_evaluator_candidate_mismatch_present"
    | "blocked_guardrail_failures_present"
    | "blocked_evaluator_ready_runtime_smoke_required";
}

interface HandoffRow {
  evaluator_guardrail_case_ids: string[];
  evaluator_status:
    | "evaluator_guardrails_passed_runtime_smoke_required"
    | "missing_from_evaluator"
    | "wrong_evaluator_candidate";
  offline_row_key: string;
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  row_id: string;
  source_context: PrivateCodeCoverageRow["source_context"];
  top_source_independent_candidate: {
    barcode_aliases: string[];
    canonical_key: string;
    canonical_name: string;
    current_price_count: number;
    score: number;
    score_band: string;
    source_row_count: number;
  };
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_PRIVATE_CODE_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/private-code-runtime-candidate-coverage-current-corpus-2026-06-21.json",
);
const DEFAULT_UNSUPPORTED_CODE_NAME_EVALUATOR_PATH = path.join(
  REPO_ROOT,
  "docs/data/unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    maxRows: 20,
    privateCodeCoveragePath: DEFAULT_PRIVATE_CODE_COVERAGE_PATH,
    unsupportedCodeNameEvaluatorPath: DEFAULT_UNSUPPORTED_CODE_NAME_EVALUATOR_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--private-code-coverage") {
      options.privateCodeCoveragePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--unsupported-code-name-evaluator") {
      options.unsupportedCodeNameEvaluatorPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): HandoffReport {
  const coverageReport = normalizePrivateCodeCoverageReport(
    loadJson(options.privateCodeCoveragePath),
  );
  const evaluatorReport = normalizeUnsupportedEvaluatorReport(
    loadJson(options.unsupportedCodeNameEvaluatorPath),
  );
  const evaluatorRowsByKey = new Map(
    evaluatorReport.evaluated_rows.map((row) => [row.offline_row_key, row]),
  );
  const reviewRows = coverageReport.rows.filter(isReviewOnlyPrivateCandidateRow);
  const allHandoffRows = reviewRows.map((row) => toHandoffRow(row, evaluatorRowsByKey));
  const counts = buildCounts(reviewRows, allHandoffRows, evaluatorReport);
  const status = statusForCounts(counts, evaluatorReport);

  return {
    artifact: "private_code_source_independent_evaluator_handoff_report",
    artifact_version: "1.0",
    blockers: blockersForStatus(status),
    capability_flags: failClosedFlags(),
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      private_code_coverage_ref: repoRelativeOrSanitized(options.privateCodeCoveragePath),
      unsupported_code_name_evaluator_ref: repoRelativeOrSanitized(
        options.unsupportedCodeNameEvaluatorPath,
      ),
    },
    rows: allHandoffRows.slice(0, options.maxRows),
    status,
  };
}

function toHandoffRow(
  row: PrivateCodeCoverageRow,
  evaluatorRowsByKey: Map<string, UnsupportedEvaluatorRow>,
): HandoffRow {
  const candidate = firstReviewCandidate(row);
  const evaluatorRow = evaluatorRowsByKey.get(row.offline_row_key);
  const expectedCanonicalKey = canonicalKey(candidate);
  const evaluatorCanonicalKey = evaluatorRow?.top_name_candidate.canonical_key ?? null;
  return {
    evaluator_guardrail_case_ids: evaluatorRow?.guardrail_case_ids ?? [],
    evaluator_status:
      evaluatorRow === undefined
        ? "missing_from_evaluator"
        : evaluatorCanonicalKey === expectedCanonicalKey
          ? "evaluator_guardrails_passed_runtime_smoke_required"
          : "wrong_evaluator_candidate",
    offline_row_key: row.offline_row_key,
    parsed_name: row.parsed_name,
    receipt_code: row.receipt_code,
    receipt_code_shape: row.receipt_code_shape,
    receipt_id: row.receipt_id,
    row_id: row.row_id,
    source_context: row.source_context,
    top_source_independent_candidate: {
      barcode_aliases: candidate.barcode_aliases,
      canonical_key: expectedCanonicalKey,
      canonical_name: candidate.canonical_name,
      current_price_count: candidate.current_price_count,
      score: candidate.score,
      score_band: candidate.score_band,
      source_row_count: candidate.source_row_count,
    },
  };
}

function buildCounts(
  reviewRows: PrivateCodeCoverageRow[],
  handoffRows: HandoffRow[],
  evaluatorReport: UnsupportedCodeNameEvaluatorReport,
): HandoffReport["counts"] {
  return {
    evaluator_mapped_review_rows: handoffRows.filter(
      (row) => row.evaluator_status === "evaluator_guardrails_passed_runtime_smoke_required",
    ).length,
    evaluator_missing_review_rows: handoffRows.filter(
      (row) => row.evaluator_status === "missing_from_evaluator",
    ).length,
    evaluator_wrong_candidate_rows: handoffRows.filter(
      (row) => row.evaluator_status === "wrong_evaluator_candidate",
    ).length,
    guardrail_cases: evaluatorReport.guardrail.counts.totalCases,
    guardrail_false_negatives: evaluatorReport.guardrail.counts.falseNegatives,
    guardrail_false_positives: evaluatorReport.guardrail.counts.falsePositives,
    guardrail_true_negative_blocks: evaluatorReport.guardrail.counts.trueNegativeBlocks,
    guardrail_true_positive_matches: evaluatorReport.guardrail.counts.truePositiveMatches,
    guardrail_wrong_canonical_matches: evaluatorReport.guardrail.counts.wrongCanonicalMatches,
    private_review_candidate_rows: reviewRows.length,
  };
}

function statusForCounts(
  counts: HandoffReport["counts"],
  evaluatorReport: UnsupportedCodeNameEvaluatorReport,
): HandoffReport["status"] {
  if (counts.private_review_candidate_rows === 0) {
    return "blocked_no_private_review_candidates";
  }
  if (counts.evaluator_missing_review_rows > 0) {
    return "blocked_evaluator_missing_private_review_candidates";
  }
  if (counts.evaluator_wrong_candidate_rows > 0) {
    return "blocked_evaluator_candidate_mismatch_present";
  }
  if (
    evaluatorReport.guardrail.status !== "guardrail_passed" ||
    counts.guardrail_false_positives > 0 ||
    counts.guardrail_wrong_canonical_matches > 0
  ) {
    return "blocked_guardrail_failures_present";
  }
  return "blocked_evaluator_ready_runtime_smoke_required";
}

function blockersForStatus(status: HandoffReport["status"]): string[] {
  const blockers = [
    "private_code_source_independent_evaluator_handoff_is_read_only",
    "private_receipt_code_ignored_as_source_truth",
    "receipt_chain_or_store_context_not_product_identity",
    "runtime_candidate_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "local_ocr_browser_smoke_required_before_runtime_use",
  ];

  if (status === "blocked_no_private_review_candidates") {
    blockers.push("no_private_code_review_candidates");
  }
  if (status === "blocked_evaluator_missing_private_review_candidates") {
    blockers.push("private_review_candidates_missing_from_evaluator");
  }
  if (status === "blocked_evaluator_candidate_mismatch_present") {
    blockers.push("private_review_candidate_evaluator_mismatch");
  }
  if (status === "blocked_guardrail_failures_present") {
    blockers.push("guardrail_false_positive_or_wrong_canonical");
  }

  return blockers;
}

function isReviewOnlyPrivateCandidateRow(row: PrivateCodeCoverageRow): boolean {
  return (
    row.decision.status === "review_only_private_code_candidate_present" &&
    row.top_candidates.some(isReviewCandidate)
  );
}

function firstReviewCandidate(row: PrivateCodeCoverageRow): PrivateCodeCandidate {
  const candidate = row.top_candidates.find(isReviewCandidate);
  if (!candidate) {
    throw new Error(`Review row ${row.offline_row_key} is missing a review candidate.`);
  }
  return candidate;
}

function isReviewCandidate(candidate: PrivateCodeCandidate): boolean {
  return (
    (candidate.score_band === "review_candidate" ||
      candidate.score_band === "strong_review_candidate") &&
    candidate.hard_gates.length === 0 &&
    candidate.current_price_count > 0 &&
    candidate.source_row_count > 0
  );
}

function normalizePrivateCodeCoverageReport(value: unknown): PrivateCodeCoverageReport {
  if (!isRecord(value) || value.artifact !== "private_code_runtime_candidate_coverage_report") {
    throw new Error("Input must be private_code_runtime_candidate_coverage_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  return {
    artifact: "private_code_runtime_candidate_coverage_report",
    capability_flags: failClosedFlags(),
    rows: arrayOfRecords(value.rows, "rows").map(normalizePrivateCodeCoverageRow),
  };
}

function normalizePrivateCodeCoverageRow(row: Record<string, unknown>): PrivateCodeCoverageRow {
  const sourceContext = recordField(row, "source_context");
  if (sourceContext.runtime_candidate_allowed_by_report !== false) {
    throw new Error("runtime_candidate_allowed_by_report must be false.");
  }
  return {
    decision: {
      status: stringField(recordField(row, "decision").status, "decision.status"),
    },
    offline_row_key: stringField(row.offline_row_key, "offline_row_key"),
    parsed_name: nullableString(row.parsed_name),
    receipt_code: nullableString(row.receipt_code),
    receipt_code_shape: nullableString(row.receipt_code_shape),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    row_id: stringField(row.row_id, "row_id"),
    source_context: {
      chain_context_available: sourceContext.chain_context_available === true,
      receipt_chain_context_source: nullableString(sourceContext.receipt_chain_context_source),
      receipt_chain_key: nullableString(sourceContext.receipt_chain_key),
      receipt_store_ref: nullableString(sourceContext.receipt_store_ref),
      runtime_candidate_allowed_by_report: false,
      store_context_available: sourceContext.store_context_available === true,
    },
    top_candidates: arrayOfRecords(row.top_candidates, "top_candidates").map(
      normalizePrivateCodeCandidate,
    ),
  };
}

function normalizePrivateCodeCandidate(candidate: Record<string, unknown>): PrivateCodeCandidate {
  assertCandidateCapabilityFlagsFalse(candidate);
  return {
    barcode_aliases: stringArray(candidate.barcode_aliases),
    canonical_key: nullableString(candidate.canonical_key),
    canonical_name: stringField(candidate.canonical_name, "canonical_name"),
    canonical_product_id: stringField(candidate.canonical_product_id, "canonical_product_id"),
    current_price_count: numberField(candidate.current_price_count, "current_price_count"),
    hard_gates: stringArray(candidate.hard_gates),
    may_activate_alias: false,
    may_auto_accept: false,
    may_enable_fuzzy_matching: false,
    may_match_runtime: false,
    score: numberField(candidate.score, "score"),
    score_band: stringField(candidate.score_band, "score_band"),
    source_row_count: numberField(candidate.source_row_count, "source_row_count"),
  };
}

function normalizeUnsupportedEvaluatorReport(value: unknown): UnsupportedCodeNameEvaluatorReport {
  if (!isRecord(value) || value.artifact !== "unsupported_code_name_candidate_evaluator_report") {
    throw new Error("Input must be unsupported_code_name_candidate_evaluator_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const guardrail = recordField(value, "guardrail");
  const guardrailCounts = recordField(guardrail, "counts");
  return {
    artifact: "unsupported_code_name_candidate_evaluator_report",
    capability_flags: failClosedFlags(),
    evaluated_rows: arrayOfRecords(value.evaluated_rows, "evaluated_rows").map(
      normalizeUnsupportedEvaluatorRow,
    ),
    guardrail: {
      counts: {
        falseNegatives: numberField(guardrailCounts.falseNegatives, "falseNegatives"),
        falsePositives: numberField(guardrailCounts.falsePositives, "falsePositives"),
        totalCases: numberField(guardrailCounts.totalCases, "totalCases"),
        trueNegativeBlocks: numberField(guardrailCounts.trueNegativeBlocks, "trueNegativeBlocks"),
        truePositiveMatches: numberField(guardrailCounts.truePositiveMatches, "truePositiveMatches"),
        wrongCanonicalMatches: numberField(
          guardrailCounts.wrongCanonicalMatches,
          "wrongCanonicalMatches",
        ),
      },
      status: stringField(guardrail.status, "guardrail.status"),
    },
    status: stringField(value.status, "status"),
  };
}

function normalizeUnsupportedEvaluatorRow(row: Record<string, unknown>): UnsupportedEvaluatorRow {
  return {
    guardrail_case_ids: stringArray(row.guardrail_case_ids),
    offline_row_key: stringField(row.offline_row_key, "offline_row_key"),
    top_name_candidate: {
      canonical_key: nullableString(recordField(row, "top_name_candidate").canonical_key),
      canonical_name: stringField(
        recordField(row, "top_name_candidate").canonical_name,
        "top_name_candidate.canonical_name",
      ),
    },
  };
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>): void {
  for (const key of [
    "mayActivateAliases",
    "mayClaimArbitraryHebrewReceiptSupport",
    "mayEnableFuzzyMatching",
    "mayEnableRuntimeCandidateMatching",
    "mayPromoteLiveProof",
    "mayWriteDb",
  ]) {
    if (flags[key] !== false) {
      throw new Error(`${key} must be false for source-independent private-code evaluator handoff.`);
    }
  }
}

function assertCandidateCapabilityFlagsFalse(candidate: Record<string, unknown>): void {
  for (const key of [
    "may_auto_accept",
    "may_activate_alias",
    "may_match_runtime",
    "may_enable_fuzzy_matching",
  ]) {
    if (candidate[key] !== false) {
      throw new Error(`${key} must be false for source-independent private-code evaluator handoff.`);
    }
  }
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
  return value;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function canonicalKey(candidate: PrivateCodeCandidate): string {
  return candidate.canonical_key ?? candidate.canonical_product_id;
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
  pnpm --dir web identity:private-code-source-independent-evaluator -- \\
    --private-code-coverage docs/data/private-code-runtime-candidate-coverage-current-corpus-2026-06-21.json \\
    --unsupported-code-name-evaluator docs/data/unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json \\
    --format=json

Checks that source-independent private-code review candidates are covered by the
read-only unsupported-code/name evaluator. It never enables runtime matching,
broad fuzzy matching, alias activation, DB writes, or live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
