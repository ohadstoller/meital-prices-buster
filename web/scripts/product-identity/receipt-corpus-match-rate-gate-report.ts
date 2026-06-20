import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  corpusPath: string;
  minimumMatchRate: number;
}

interface LiveOcrCorpusSmoke {
  aggregate: {
    matched_product_count?: unknown;
    unmatched_product_count?: unknown;
    unmatched_reason_counts?: unknown;
    parsed_row_shape?: unknown;
  };
  artifact: "live_ocr_corpus_smoke";
  images_uploaded?: unknown;
  parsed_rows_included?: unknown;
  status?: unknown;
  total_images_discovered?: unknown;
}

interface MatchRateGateReport {
  artifact: "receipt_corpus_match_rate_gate_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableBroadFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayUseAsProductTruth: false;
    mayWriteDb: false;
  };
  counts: {
    accepted_parsed_rows: number;
    customer_facing_cheaper_rows: number;
    images_uploaded: number;
    matched_but_not_cheaper_rows: number;
    minimum_match_rate_percent: number;
    rows_counted_as_matched: number;
    rows_counted_as_truly_unmatched: number;
    total_images_discovered: number;
  };
  generated_at: string;
  input_refs: {
    corpus_ref: string;
  };
  metrics: {
    customer_facing_cheaper_rate_percent: number;
    match_rate_percent: number;
    true_unmatched_rate_percent: number;
  };
  status:
    | "blocked_below_majority_match_rate"
    | "blocked_no_accepted_parsed_rows"
    | "diagnostic_majority_match_rate_met";
  unmatched_reason_counts: Record<string, number>;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_CORPUS_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json",
);
const DEFAULT_MINIMUM_MATCH_RATE = 0.6;

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    corpusPath: DEFAULT_CORPUS_PATH,
    minimumMatchRate: DEFAULT_MINIMUM_MATCH_RATE,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--corpus") {
      options.corpusPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--minimum-match-rate") {
      options.minimumMatchRate = parseMinimumMatchRate(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): MatchRateGateReport {
  const corpus = normalizeCorpus(loadJson(options.corpusPath));
  const aggregate = corpus.aggregate;
  const unmatchedReasonCounts = normalizeCountRecord(aggregate.unmatched_reason_counts);
  const parsedRowShape = normalizeParsedRowShape(aggregate.parsed_row_shape);
  const acceptedParsedRows = parsedRowShape.total_rows;
  const customerFacingCheaperRows = nonNegativeInteger(
    aggregate.matched_product_count,
    "aggregate.matched_product_count",
  );
  const unmatchedRows = nonNegativeInteger(
    aggregate.unmatched_product_count,
    "aggregate.unmatched_product_count",
  );
  const matchedButNotCheaperRows =
    (unmatchedReasonCounts.matched_source_not_cheaper ?? 0) +
    (unmatchedReasonCounts.matched_runtime_candidate_not_cheaper ?? 0);
  const rowsCountedAsMatched = customerFacingCheaperRows + matchedButNotCheaperRows;
  validateAggregateCounts({
    acceptedParsedRows,
    customerFacingCheaperRows,
    matchedButNotCheaperRows,
    unmatchedRows,
  });
  const rowsCountedAsTrulyUnmatched = Math.max(0, unmatchedRows - matchedButNotCheaperRows);
  const matchRate = acceptedParsedRows > 0 ? rowsCountedAsMatched / acceptedParsedRows : 0;
  const customerFacingCheaperRate =
    acceptedParsedRows > 0 ? customerFacingCheaperRows / acceptedParsedRows : 0;
  const trueUnmatchedRate =
    acceptedParsedRows > 0 ? rowsCountedAsTrulyUnmatched / acceptedParsedRows : 0;
  const counts = {
    accepted_parsed_rows: acceptedParsedRows,
    customer_facing_cheaper_rows: customerFacingCheaperRows,
    images_uploaded: nonNegativeInteger(corpus.images_uploaded, "images_uploaded"),
    matched_but_not_cheaper_rows: matchedButNotCheaperRows,
    minimum_match_rate_percent: percent(options.minimumMatchRate),
    rows_counted_as_matched: rowsCountedAsMatched,
    rows_counted_as_truly_unmatched: rowsCountedAsTrulyUnmatched,
    total_images_discovered: nonNegativeInteger(
      corpus.total_images_discovered,
      "total_images_discovered",
    ),
  };

  return {
    artifact: "receipt_corpus_match_rate_gate_report",
    artifact_version: "1.0",
    blockers: blockersForGate({
      acceptedParsedRows,
      matchRate,
      minimumMatchRate: options.minimumMatchRate,
    }),
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableBroadFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayUseAsProductTruth: false,
      mayWriteDb: false,
    },
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      corpus_ref: repoRelativeOrSanitized(options.corpusPath),
    },
    metrics: {
      customer_facing_cheaper_rate_percent: percent(customerFacingCheaperRate),
      match_rate_percent: percent(matchRate),
      true_unmatched_rate_percent: percent(trueUnmatchedRate),
    },
    status: statusForGate({
      acceptedParsedRows,
      matchRate,
      minimumMatchRate: options.minimumMatchRate,
    }),
    unmatched_reason_counts: unmatchedReasonCounts,
  };
}

function normalizeCorpus(input: unknown): LiveOcrCorpusSmoke {
  if (!isRecord(input) || input.artifact !== "live_ocr_corpus_smoke") {
    throw new Error("Corpus input must be live_ocr_corpus_smoke.");
  }
  if (!isRecord(input.aggregate)) {
    throw new Error("Corpus input must include aggregate.");
  }
  return {
    aggregate: input.aggregate,
    artifact: "live_ocr_corpus_smoke",
    images_uploaded: input.images_uploaded,
    parsed_rows_included: input.parsed_rows_included,
    status: input.status,
    total_images_discovered: input.total_images_discovered,
  };
}

function normalizeParsedRowShape(value: unknown): { total_rows: number } {
  if (!isRecord(value)) {
    throw new Error("aggregate.parsed_row_shape is required.");
  }
  return {
    total_rows: nonNegativeInteger(value.total_rows, "aggregate.parsed_row_shape.total_rows"),
  };
}

function normalizeCountRecord(value: unknown): Record<string, number> {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new Error("aggregate.unmatched_reason_counts must be an object.");
  const counts: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    counts[key] = nonNegativeInteger(count, `aggregate.unmatched_reason_counts.${key}`);
  }
  return counts;
}

function validateAggregateCounts({
  acceptedParsedRows,
  customerFacingCheaperRows,
  matchedButNotCheaperRows,
  unmatchedRows,
}: {
  acceptedParsedRows: number;
  customerFacingCheaperRows: number;
  matchedButNotCheaperRows: number;
  unmatchedRows: number;
}): void {
  if (matchedButNotCheaperRows > unmatchedRows) {
    throw new Error(
      "Matched-but-not-cheaper reason counts cannot exceed aggregate.unmatched_product_count.",
    );
  }

  if (customerFacingCheaperRows + unmatchedRows !== acceptedParsedRows) {
    throw new Error(
      "aggregate.matched_product_count plus aggregate.unmatched_product_count must equal aggregate.parsed_row_shape.total_rows.",
    );
  }
}

function statusForGate({
  acceptedParsedRows,
  matchRate,
  minimumMatchRate,
}: {
  acceptedParsedRows: number;
  matchRate: number;
  minimumMatchRate: number;
}): MatchRateGateReport["status"] {
  if (acceptedParsedRows === 0) return "blocked_no_accepted_parsed_rows";
  if (matchRate >= minimumMatchRate) return "diagnostic_majority_match_rate_met";
  return "blocked_below_majority_match_rate";
}

function blockersForGate({
  acceptedParsedRows,
  matchRate,
  minimumMatchRate,
}: {
  acceptedParsedRows: number;
  matchRate: number;
  minimumMatchRate: number;
}): string[] {
  const blockers = [
    "match_rate_gate_is_diagnostic_only",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "broad_fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "arbitrary_hebrew_receipt_support_not_claimed",
  ];
  if (acceptedParsedRows === 0) {
    blockers.push("no_accepted_parsed_rows");
  } else if (matchRate < minimumMatchRate) {
    blockers.push("receipt_corpus_majority_match_rate_not_met");
  }
  return blockers;
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonNegativeInteger(value: unknown, fieldName: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
  }
  return Number(value);
}

function parseMinimumMatchRate(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    throw new Error("--minimum-match-rate must be a number from 0 to 1.");
  }
  return parsed;
}

function percent(value: number): number {
  return Number((value * 100).toFixed(2));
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
  pnpm --dir web identity:receipt-corpus-match-rate-gate -- \\
    --corpus docs/data/receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json \\
    --minimum-match-rate 0.6

Computes the diagnostic receipt-corpus match-rate gate from a sanitized OCR
corpus report. It counts customer-facing cheaper rows plus matched-but-not-
cheaper rows as matches, and keeps all write/runtime/fuzzy/live-proof flags
false.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
