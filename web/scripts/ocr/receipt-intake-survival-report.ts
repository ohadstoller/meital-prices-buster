import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  corpusPath: string;
}

interface IntakeSurvivalReport {
  artifact: "receipt_intake_survival_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableBroadFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayUseAsMatchingEvidence: false;
    mayWriteDb: false;
  };
  counts: {
    accepted_corpus_rows_from_scan_response: number;
    images_uploaded: number;
    normalized_candidate_count_total: number;
    ocr_attempted_count: number;
    ocr_line_count_total: number;
    parsed_line_count_total: number;
    parsed_rows_blocked_by_quantity_price: number;
    parsed_rows_with_blocked_receipt_price: number;
    parsed_rows_with_code: number;
    parsed_rows_with_comparable_receipt_price: number;
    parsed_rows_with_receipt_line_total: number;
    parsed_rows_with_receipt_quantity: number;
    parsed_rows_with_receipt_unit_price: number;
    parsed_rows_without_code: number;
    rejected_row_count_total: number;
    scans_with_diagnostics: number;
    scans_with_layout_tokens: number;
    scans_with_rejected_rows: number;
    total_images_discovered: number;
  };
  generated_at: string;
  input_refs: {
    corpus_ref: string;
  };
  metrics: {
    normalized_candidates_per_ocr_attempt: number | null;
    parsed_lines_per_ocr_attempt: number | null;
    parsed_to_normalized_candidate_rate_percent: number | null;
    receipt_price_comparable_row_rate_percent: number | null;
    receipt_unit_price_row_rate_percent: number | null;
    rejected_to_observed_intake_row_rate_percent: number | null;
  };
  status:
    | "blocked_missing_intake_diagnostics"
    | "blocked_no_normalized_candidates"
    | "diagnostic_intake_survival_measured";
  strategy_counts: Record<string, number>;
}

interface LiveOcrCorpusSmoke {
  aggregate: {
    intake_diagnostics?: unknown;
    ocr_attempted_count?: unknown;
    parsed_row_shape?: unknown;
  };
  artifact: "live_ocr_corpus_smoke";
  images_uploaded?: unknown;
  status?: unknown;
  total_images_discovered?: unknown;
}

interface IntakeDiagnosticsAggregate {
  scans_with_diagnostics: number;
  ocr_line_count_total: number;
  normalized_candidate_count_total: number;
  rejected_row_count_total: number;
  parsed_line_count_total: number;
  strategy_counts: Record<string, number>;
  layout_counters: {
    pages: number;
    blocks: number;
    tokens: number;
  };
  scans_with_layout_tokens: number;
  scans_with_rejected_rows: number;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_CORPUS_PATH = path.join(
  REPO_ROOT,
  "docs/data/local-corpus-located-counters-smoke-2026-06-21.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    corpusPath: DEFAULT_CORPUS_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--corpus") {
      options.corpusPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): IntakeSurvivalReport {
  const corpus = normalizeCorpus(loadJson(options.corpusPath));
  const diagnostics = normalizeIntakeDiagnostics(corpus.aggregate.intake_diagnostics);
  const parsedRowShape = normalizeParsedRowShape(corpus.aggregate.parsed_row_shape);
  const acceptedCorpusRows = parsedRowShape.total_rows;
  const ocrAttemptedCount = nonNegativeInteger(
    corpus.aggregate.ocr_attempted_count,
    "aggregate.ocr_attempted_count",
  );
  const status = statusForDiagnostics(diagnostics);

  return {
    artifact: "receipt_intake_survival_report",
    artifact_version: "1.0",
    blockers: blockersForStatus(status),
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayUseAsMatchingEvidence: false,
      mayWriteDb: false,
    },
    counts: {
      accepted_corpus_rows_from_scan_response: acceptedCorpusRows,
      images_uploaded: nonNegativeInteger(corpus.images_uploaded, "images_uploaded"),
      normalized_candidate_count_total: diagnostics.normalized_candidate_count_total,
      ocr_attempted_count: ocrAttemptedCount,
      ocr_line_count_total: diagnostics.ocr_line_count_total,
      parsed_line_count_total: diagnostics.parsed_line_count_total,
      parsed_rows_blocked_by_quantity_price: parsedRowShape.rows_blocked_by_quantity_price,
      parsed_rows_with_blocked_receipt_price: parsedRowShape.rows_with_blocked_receipt_price,
      parsed_rows_with_code: parsedRowShape.rows_with_code,
      parsed_rows_with_comparable_receipt_price:
        parsedRowShape.rows_with_comparable_receipt_price,
      parsed_rows_with_receipt_line_total: parsedRowShape.rows_with_receipt_line_total,
      parsed_rows_with_receipt_quantity: parsedRowShape.rows_with_receipt_quantity,
      parsed_rows_with_receipt_unit_price: parsedRowShape.rows_with_receipt_unit_price,
      parsed_rows_without_code: parsedRowShape.rows_without_code,
      rejected_row_count_total: diagnostics.rejected_row_count_total,
      scans_with_diagnostics: diagnostics.scans_with_diagnostics,
      scans_with_layout_tokens: diagnostics.scans_with_layout_tokens,
      scans_with_rejected_rows: diagnostics.scans_with_rejected_rows,
      total_images_discovered: nonNegativeInteger(
        corpus.total_images_discovered,
        "total_images_discovered",
      ),
    },
    generated_at: new Date().toISOString(),
    input_refs: {
      corpus_ref: repoRelativeOrSanitized(options.corpusPath),
    },
    metrics: {
      normalized_candidates_per_ocr_attempt: ratioOrNull(
        diagnostics.normalized_candidate_count_total,
        ocrAttemptedCount,
      ),
      parsed_lines_per_ocr_attempt: ratioOrNull(
        diagnostics.parsed_line_count_total,
        ocrAttemptedCount,
      ),
      parsed_to_normalized_candidate_rate_percent: percentOrNull(
        diagnostics.parsed_line_count_total,
        diagnostics.normalized_candidate_count_total,
      ),
      receipt_price_comparable_row_rate_percent: percentOrNull(
        parsedRowShape.rows_with_comparable_receipt_price,
        acceptedCorpusRows,
      ),
      receipt_unit_price_row_rate_percent: percentOrNull(
        parsedRowShape.rows_with_receipt_unit_price,
        acceptedCorpusRows,
      ),
      rejected_to_observed_intake_row_rate_percent: percentOrNull(
        diagnostics.rejected_row_count_total,
        diagnostics.normalized_candidate_count_total + diagnostics.rejected_row_count_total,
      ),
    },
    status,
    strategy_counts: diagnostics.strategy_counts,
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
    status: input.status,
    total_images_discovered: input.total_images_discovered,
  };
}

function normalizeIntakeDiagnostics(value: unknown): IntakeDiagnosticsAggregate {
  if (value === undefined) {
    return {
      scans_with_diagnostics: 0,
      ocr_line_count_total: 0,
      normalized_candidate_count_total: 0,
      rejected_row_count_total: 0,
      parsed_line_count_total: 0,
      strategy_counts: {},
      layout_counters: {
        pages: 0,
        blocks: 0,
        tokens: 0,
      },
      scans_with_layout_tokens: 0,
      scans_with_rejected_rows: 0,
    };
  }
  if (!isRecord(value)) {
    throw new Error("aggregate.intake_diagnostics must be an object.");
  }
  const layoutCounters = isRecord(value.layout_counters) ? value.layout_counters : {};
  return {
    scans_with_diagnostics: nonNegativeInteger(
      value.scans_with_diagnostics,
      "aggregate.intake_diagnostics.scans_with_diagnostics",
    ),
    ocr_line_count_total: nonNegativeInteger(
      value.ocr_line_count_total,
      "aggregate.intake_diagnostics.ocr_line_count_total",
    ),
    normalized_candidate_count_total: nonNegativeInteger(
      value.normalized_candidate_count_total,
      "aggregate.intake_diagnostics.normalized_candidate_count_total",
    ),
    rejected_row_count_total: nonNegativeInteger(
      value.rejected_row_count_total,
      "aggregate.intake_diagnostics.rejected_row_count_total",
    ),
    parsed_line_count_total: nonNegativeInteger(
      value.parsed_line_count_total,
      "aggregate.intake_diagnostics.parsed_line_count_total",
    ),
    strategy_counts: normalizeCountRecord(value.strategy_counts, "aggregate.intake_diagnostics.strategy_counts"),
    layout_counters: {
      pages: nonNegativeInteger(
        layoutCounters.pages,
        "aggregate.intake_diagnostics.layout_counters.pages",
      ),
      blocks: nonNegativeInteger(
        layoutCounters.blocks,
        "aggregate.intake_diagnostics.layout_counters.blocks",
      ),
      tokens: nonNegativeInteger(
        layoutCounters.tokens,
        "aggregate.intake_diagnostics.layout_counters.tokens",
      ),
    },
    scans_with_layout_tokens: nonNegativeInteger(
      value.scans_with_layout_tokens,
      "aggregate.intake_diagnostics.scans_with_layout_tokens",
    ),
    scans_with_rejected_rows: nonNegativeInteger(
      value.scans_with_rejected_rows,
      "aggregate.intake_diagnostics.scans_with_rejected_rows",
    ),
  };
}

interface ParsedRowShapeAggregate {
  total_rows: number;
  rows_blocked_by_quantity_price: number;
  rows_with_blocked_receipt_price: number;
  rows_with_code: number;
  rows_with_comparable_receipt_price: number;
  rows_with_receipt_line_total: number;
  rows_with_receipt_quantity: number;
  rows_with_receipt_unit_price: number;
  rows_without_code: number;
}

function normalizeParsedRowShape(value: unknown): ParsedRowShapeAggregate {
  if (!isRecord(value)) {
    throw new Error("aggregate.parsed_row_shape is required.");
  }
  const totalRows = nonNegativeInteger(value.total_rows, "aggregate.parsed_row_shape.total_rows");
  const rowsWithReceiptLineTotal = optionalNonNegativeInteger(
    value.rows_with_receipt_line_total,
    "aggregate.parsed_row_shape.rows_with_receipt_line_total",
  );
  const rowsWithReceiptQuantity = optionalNonNegativeInteger(
    value.rows_with_receipt_quantity,
    "aggregate.parsed_row_shape.rows_with_receipt_quantity",
  );
  const rowsWithReceiptUnitPrice = optionalNonNegativeInteger(
    value.rows_with_receipt_unit_price,
    "aggregate.parsed_row_shape.rows_with_receipt_unit_price",
  );

  return {
    total_rows: totalRows,
    rows_blocked_by_quantity_price: optionalNonNegativeInteger(
      value.rows_blocked_by_quantity_price,
      "aggregate.parsed_row_shape.rows_blocked_by_quantity_price",
    ),
    rows_with_blocked_receipt_price: optionalNonNegativeInteger(
      value.rows_with_blocked_receipt_price,
      "aggregate.parsed_row_shape.rows_with_blocked_receipt_price",
    ),
    rows_with_code: optionalNonNegativeInteger(
      value.rows_with_code,
      "aggregate.parsed_row_shape.rows_with_code",
    ),
    rows_with_comparable_receipt_price:
      value.rows_with_comparable_receipt_price === undefined
        ? inferComparableReceiptPriceRows({
            rowsWithReceiptLineTotal,
            rowsWithReceiptQuantity,
            rowsWithReceiptUnitPrice,
            totalRows,
          })
        : nonNegativeInteger(
            value.rows_with_comparable_receipt_price,
            "aggregate.parsed_row_shape.rows_with_comparable_receipt_price",
          ),
    rows_with_receipt_line_total: rowsWithReceiptLineTotal,
    rows_with_receipt_quantity: rowsWithReceiptQuantity,
    rows_with_receipt_unit_price: rowsWithReceiptUnitPrice,
    rows_without_code: optionalNonNegativeInteger(
      value.rows_without_code,
      "aggregate.parsed_row_shape.rows_without_code",
    ),
  };
}

function inferComparableReceiptPriceRows({
  rowsWithReceiptLineTotal,
  rowsWithReceiptQuantity,
  rowsWithReceiptUnitPrice,
  totalRows,
}: {
  rowsWithReceiptLineTotal: number;
  rowsWithReceiptQuantity: number;
  rowsWithReceiptUnitPrice: number;
  totalRows: number;
}): number {
  if (rowsWithReceiptLineTotal === 0 && rowsWithReceiptUnitPrice === 0) return 0;
  const blockedQuantityRows = Math.max(0, rowsWithReceiptQuantity - rowsWithReceiptUnitPrice);
  return Math.min(totalRows, Math.max(0, rowsWithReceiptLineTotal - blockedQuantityRows));
}

function normalizeCountRecord(value: unknown, fieldName: string): Record<string, number> {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new Error(`${fieldName} must be an object.`);
  const counts: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    counts[key] = nonNegativeInteger(count, `${fieldName}.${key}`);
  }
  return counts;
}

function statusForDiagnostics(
  diagnostics: IntakeDiagnosticsAggregate,
): IntakeSurvivalReport["status"] {
  if (diagnostics.scans_with_diagnostics === 0) return "blocked_missing_intake_diagnostics";
  if (diagnostics.normalized_candidate_count_total === 0) {
    return "blocked_no_normalized_candidates";
  }
  return "diagnostic_intake_survival_measured";
}

function blockersForStatus(status: IntakeSurvivalReport["status"]): string[] {
  const base = [
    "intake_survival_gate_is_diagnostic_only",
    "ground_truth_row_recall_not_scored",
    "matching_source_evidence_still_required",
  ];
  if (status === "blocked_missing_intake_diagnostics") {
    return ["missing_intake_diagnostics", ...base];
  }
  if (status === "blocked_no_normalized_candidates") {
    return ["no_normalized_receipt_candidates", ...base];
  }
  return base;
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file does not exist: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function requireNextArg(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function nonNegativeInteger(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
  }
  return value;
}

function optionalNonNegativeInteger(value: unknown, fieldName: string): number {
  if (value === undefined) return 0;
  return nonNegativeInteger(value, fieldName);
}

function ratioOrNull(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 100) / 100;
}

function percentOrNull(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 10_000) / 100;
}

function repoRelativeOrSanitized(filePath: string): string {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function printHelp(): void {
  console.log(`Usage: pnpm --dir web ocr:intake-survival-report [--corpus FILE]

Builds a read-only receipt-intake survival report from sanitized live OCR corpus
smoke output. This report measures OCR/parser row survival before matching. It
does not accept OCR, write DB rows, activate aliases, enable fuzzy matching, or
promote live proof.`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
