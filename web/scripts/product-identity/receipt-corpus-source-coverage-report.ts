import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  corpusPath: string;
  sourceBackedReportPath: string;
}

interface ParsedCorpusRow {
  code: string | null;
  code_shape: string | null;
  line_total: number | null;
  matched_seed_source: boolean;
  name: string | null;
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  row_id: string;
  unmatched_reason: string | null;
}

interface SourceRowEvidence {
  chain_key: string;
  item_code: string;
  item_name: string;
  item_price: number | null;
  price_update_date: string | null;
  source_file: string;
  source_row_ref: string;
  store_code: string | null;
}

type CoverageDecisionStatus =
  | "already_customer_facing_cheaper_evidence"
  | "blocked_missing_official_exact_code_source_evidence"
  | "blocked_no_strictly_cheaper_official_price"
  | "blocked_unit_price_evidence_missing"
  | "review_only_strict_source_candidate";

interface CoverageRow {
  decision: {
    blockers: string[];
    next_action:
      | "controlled_import_and_evaluator_required"
      | "keep_current_customer_facing_match"
      | "keep_unmatched_or_filtered"
      | "preserve_unit_price_evidence_before_import";
    status: CoverageDecisionStatus;
  };
  matched_seed_source: boolean;
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  row_id: string;
  source_evidence: {
    cheaper_than_displayed_line_total: boolean | null;
    cheaper_than_receipt_unit_price: boolean | null;
    cheapest_official_source_row: SourceRowEvidence | null;
    cheapest_official_unit_price: number | null;
    exact_code_source_row_count: number;
  };
  unmatched_reason: string | null;
}

interface CorpusSourceCoverageReport {
  artifact: "receipt_corpus_source_coverage_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayWriteCanonicalProducts: false;
    mayWriteProductAliases: false;
    mayWriteSourceProducts: false;
    mayWriteStorePrices: false;
  };
  counts: {
    already_customer_facing_cheaper_rows: number;
    no_official_source_rows: number;
    parsed_rows: number;
    parsed_rows_with_code: number;
    parsed_rows_with_receipt_quantity: number;
    parsed_rows_with_receipt_unit_price: number;
    review_only_strict_source_candidates: number;
    source_backed_rows: number;
    source_backed_rows_without_unit_price: number;
    source_price_not_cheaper_rows: number;
    unit_price_evidence_blocked_rows: number;
  };
  generated_at: string;
  input_refs: {
    corpus_ref: string;
    source_backed_report_ref: string;
  };
  rows: CoverageRow[];
  status:
    | "blocked_no_corpus_rows"
    | "blocked_unit_price_evidence_missing_for_corpus_candidates"
    | "blocked_valid_no_new_strict_source_candidates"
    | "review_only_strict_source_candidates_present";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_CORPUS_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-unit-price-evidence-2026-06-19.json",
);
const DEFAULT_SOURCE_BACKED_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    corpusPath: DEFAULT_CORPUS_PATH,
    sourceBackedReportPath: DEFAULT_SOURCE_BACKED_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--corpus") {
      options.corpusPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--source-backed-report") {
      options.sourceBackedReportPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): CorpusSourceCoverageReport {
  const corpus = loadJson(options.corpusPath);
  const sourceBackedReport = loadJson(options.sourceBackedReportPath);
  const parsedRows = collectParsedRows(corpus);
  const sourceRowsByCode = collectSourceRowsByCode(sourceBackedReport);
  const rows = parsedRows.map((row) =>
    buildCoverageRow(row, sourceRowsByCode.get(row.code ?? "") ?? []),
  );
  const counts = {
    already_customer_facing_cheaper_rows: rows.filter(
      (row) => row.decision.status === "already_customer_facing_cheaper_evidence",
    ).length,
    no_official_source_rows: rows.filter(
      (row) => row.decision.status === "blocked_missing_official_exact_code_source_evidence",
    ).length,
    parsed_rows: rows.length,
    parsed_rows_with_code: rows.filter((row) => row.receipt_code !== null).length,
    parsed_rows_with_receipt_quantity: rows.filter((row) => row.receipt_quantity !== null).length,
    parsed_rows_with_receipt_unit_price: rows.filter((row) => row.receipt_unit_price !== null)
      .length,
    review_only_strict_source_candidates: rows.filter(
      (row) => row.decision.status === "review_only_strict_source_candidate",
    ).length,
    source_backed_rows: rows.filter((row) => row.source_evidence.exact_code_source_row_count > 0)
      .length,
    source_backed_rows_without_unit_price: rows.filter(
      (row) =>
        row.source_evidence.exact_code_source_row_count > 0 &&
        row.receipt_unit_price === null &&
        row.matched_seed_source !== true,
    ).length,
    source_price_not_cheaper_rows: rows.filter(
      (row) => row.decision.status === "blocked_no_strictly_cheaper_official_price",
    ).length,
    unit_price_evidence_blocked_rows: rows.filter(
      (row) => row.decision.status === "blocked_unit_price_evidence_missing",
    ).length,
  };

  return {
    artifact: "receipt_corpus_source_coverage_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: {
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      corpus_ref: repoRelativeOrSanitized(options.corpusPath),
      source_backed_report_ref: repoRelativeOrSanitized(options.sourceBackedReportPath),
    },
    rows,
    status: statusForCounts(counts),
  };
}

function collectParsedRows(corpus: unknown): ParsedCorpusRow[] {
  if (!isRecord(corpus) || corpus.artifact !== "live_ocr_corpus_smoke") {
    throw new Error("Corpus input must be live_ocr_corpus_smoke.");
  }
  if (corpus.parsed_rows_included !== true) {
    throw new Error("Corpus input must be generated with parsed rows included.");
  }

  const rows: ParsedCorpusRow[] = [];
  for (const scan of arrayOfRecords(corpus.scans)) {
    const receiptId = typeof scan.receipt_id === "string" ? scan.receipt_id : "unknown_receipt";
    for (const row of arrayOfRecords(scan.parsedRows)) {
      rows.push({
        code: typeof row.code === "string" ? row.code : null,
        code_shape: typeof row.code_shape === "string" ? row.code_shape : null,
        line_total: parseNullableNumber(row.line_total),
        matched_seed_source: row.matched_seed_source === true,
        name: typeof row.name === "string" ? row.name : null,
        receipt_id: receiptId,
        receipt_line_total: parseNullableNumber(row.receipt_line_total),
        receipt_quantity: parseNullableQuantity(row.receipt_quantity),
        receipt_unit_price: parseNullableNumber(row.receipt_unit_price),
        row_id: typeof row.row_id === "string" ? row.row_id : "unknown_row",
        unmatched_reason: typeof row.unmatched_reason === "string" ? row.unmatched_reason : null,
      });
    }
  }
  return rows;
}

function collectSourceRowsByCode(sourceBackedReport: unknown): Map<string, SourceRowEvidence[]> {
  if (
    !isRecord(sourceBackedReport) ||
    sourceBackedReport.artifact !== "source_backed_alias_candidate_report"
  ) {
    throw new Error("Source-backed input must be source_backed_alias_candidate_report.");
  }
  if (isRecord(sourceBackedReport.capability_flags)) {
    assertCapabilityFalse(sourceBackedReport.capability_flags, "mayActivateAliases");
    assertCapabilityFalse(sourceBackedReport.capability_flags, "mayEnableFuzzyMatching");
    assertCapabilityFalse(sourceBackedReport.capability_flags, "mayPromoteLiveProof");
    assertCapabilityFalse(sourceBackedReport.capability_flags, "mayWriteDb");
  }

  const rowsByCode = new Map<string, SourceRowEvidence[]>();
  for (const row of [
    ...arrayOfRecords(sourceBackedReport.coverage_gap_rows),
    ...arrayOfRecords(sourceBackedReport.candidates),
  ]) {
    if (typeof row.receipt_code !== "string") continue;
    const sourceRows = collectSourceRows(row.source_rows);
    const existing = rowsByCode.get(row.receipt_code) ?? [];
    rowsByCode.set(row.receipt_code, dedupeSourceRows([...existing, ...sourceRows]));
  }
  return rowsByCode;
}

function buildCoverageRow(row: ParsedCorpusRow, sourceRows: SourceRowEvidence[]): CoverageRow {
  const cheapestRow = sourceRows
    .filter((sourceRow) => sourceRow.item_price !== null)
    .sort(
      (left, right) =>
        (left.item_price as number) - (right.item_price as number) ||
        left.chain_key.localeCompare(right.chain_key) ||
        (left.store_code ?? "").localeCompare(right.store_code ?? ""),
    )[0];
  const cheapestOfficialUnitPrice = cheapestRow?.item_price ?? null;
  const cheaperThanReceiptUnitPrice =
    cheapestOfficialUnitPrice !== null && row.receipt_unit_price !== null
      ? cheapestOfficialUnitPrice < row.receipt_unit_price
      : null;
  const cheaperThanDisplayedLineTotal =
    cheapestOfficialUnitPrice !== null && row.line_total !== null
      ? cheapestOfficialUnitPrice < row.line_total
      : null;
  const decision = decisionForRow({
    cheapestOfficialUnitPrice,
    cheaperThanDisplayedLineTotal,
    cheaperThanReceiptUnitPrice,
    row,
  });

  return {
    decision,
    matched_seed_source: row.matched_seed_source,
    parsed_name: row.name,
    receipt_code: row.code,
    receipt_code_shape: row.code_shape,
    receipt_id: row.receipt_id,
    receipt_line_total: row.receipt_line_total,
    receipt_quantity: row.receipt_quantity,
    receipt_unit_price: row.receipt_unit_price,
    row_id: row.row_id,
    source_evidence: {
      cheaper_than_displayed_line_total: cheaperThanDisplayedLineTotal,
      cheaper_than_receipt_unit_price: cheaperThanReceiptUnitPrice,
      cheapest_official_source_row: cheapestRow ?? null,
      cheapest_official_unit_price: cheapestOfficialUnitPrice,
      exact_code_source_row_count: sourceRows.length,
    },
    unmatched_reason: row.unmatched_reason,
  };
}

function decisionForRow({
  cheapestOfficialUnitPrice,
  cheaperThanDisplayedLineTotal,
  cheaperThanReceiptUnitPrice,
  row,
}: {
  cheapestOfficialUnitPrice: number | null;
  cheaperThanDisplayedLineTotal: boolean | null;
  cheaperThanReceiptUnitPrice: boolean | null;
  row: ParsedCorpusRow;
}): CoverageRow["decision"] {
  if (row.matched_seed_source === true) {
    return {
      blockers: [],
      next_action: "keep_current_customer_facing_match",
      status: "already_customer_facing_cheaper_evidence",
    };
  }

  if (!row.code || cheapestOfficialUnitPrice === null) {
    return {
      blockers: ["missing_official_exact_code_source_evidence"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_missing_official_exact_code_source_evidence",
    };
  }

  if (cheaperThanReceiptUnitPrice === true) {
    return {
      blockers: ["separate_controlled_import_and_evaluator_required"],
      next_action: "controlled_import_and_evaluator_required",
      status: "review_only_strict_source_candidate",
    };
  }

  if (row.receipt_unit_price === null && cheaperThanDisplayedLineTotal === true) {
    return {
      blockers: [
        "receipt_unit_price_missing",
        "line_total_may_include_quantity",
        "controlled_import_blocked_until_unit_price_evidence_exists",
      ],
      next_action: "preserve_unit_price_evidence_before_import",
      status: "blocked_unit_price_evidence_missing",
    };
  }

  return {
    blockers: ["official_source_price_is_not_strictly_cheaper_than_receipt_unit_price"],
    next_action: "keep_unmatched_or_filtered",
    status: "blocked_no_strictly_cheaper_official_price",
  };
}

function statusForCounts(counts: CorpusSourceCoverageReport["counts"]): CorpusSourceCoverageReport["status"] {
  if (counts.parsed_rows === 0) return "blocked_no_corpus_rows";
  if (counts.review_only_strict_source_candidates > 0) {
    return "review_only_strict_source_candidates_present";
  }
  if (counts.unit_price_evidence_blocked_rows > 0) {
    return "blocked_unit_price_evidence_missing_for_corpus_candidates";
  }
  return "blocked_valid_no_new_strict_source_candidates";
}

function blockersForCounts(counts: CorpusSourceCoverageReport["counts"]): string[] {
  const blockers = [
    "db_writes_not_allowed_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "runtime_candidate_matching_not_allowed_by_this_report",
    "fuzzy_matching_not_allowed_by_this_report",
    "live_proof_promotion_not_allowed_by_this_report",
  ];
  if (counts.unit_price_evidence_blocked_rows > 0) {
    blockers.push("receipt_unit_price_evidence_required_before_import_candidates");
  }
  if (counts.review_only_strict_source_candidates > 0) {
    blockers.push("separate_controlled_import_and_evaluator_required");
  }
  return blockers;
}

function collectSourceRows(value: unknown): SourceRowEvidence[] {
  return arrayOfRecords(value)
    .filter(
      (row) =>
        typeof row.chain_key === "string" &&
        typeof row.item_code === "string" &&
        typeof row.item_name === "string" &&
        typeof row.source_row_ref === "string",
    )
    .map((row) => ({
      chain_key: row.chain_key as string,
      item_code: row.item_code as string,
      item_name: row.item_name as string,
      item_price: parseNullableNumber(row.item_price),
      price_update_date:
        typeof row.price_update_date === "string" ? row.price_update_date : null,
      source_file: typeof row.source_file === "string" ? row.source_file : "unknown_source_file",
      source_row_ref: row.source_row_ref as string,
      store_code: typeof row.store_code === "string" ? row.store_code : null,
    }));
}

function dedupeSourceRows(rows: SourceRowEvidence[]): SourceRowEvidence[] {
  const seen = new Set<string>();
  const deduped: SourceRowEvidence[] = [];
  for (const row of rows) {
    if (seen.has(row.source_row_ref)) continue;
    seen.add(row.source_row_ref);
    deduped.push(row);
  }
  return deduped.sort(
    (left, right) =>
      left.chain_key.localeCompare(right.chain_key) ||
      (left.store_code ?? "").localeCompare(right.store_code ?? "") ||
      left.source_row_ref.localeCompare(right.source_row_ref),
  );
}

function assertCapabilityFalse(flags: Record<string, unknown>, key: string): void {
  if (flags[key] === true) {
    throw new Error(`${key} must be false for corpus source coverage reporting.`);
  }
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function arrayOfRecords(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseNullableNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

function parseNullableQuantity(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(value * 1000) / 1000;
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, filePath);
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
  console.log(`Usage:
  pnpm --dir web identity:receipt-corpus-source-coverage -- \\
    --corpus docs/data/receipt-corpus-unit-price-evidence-2026-06-19.json \\
    --source-backed-report docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json

Reads sanitized OCR corpus rows plus official source-backed evidence and reports
whether any corpus rows can become strict import/evaluator candidates. The report
is read-only and never enables aliases, fuzzy matching, runtime candidates, live
proof, or DB writes.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
