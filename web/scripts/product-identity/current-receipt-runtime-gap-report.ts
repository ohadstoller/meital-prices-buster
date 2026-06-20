import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  scanResponsePath: string;
  sourceBackedReportPath: string;
}

interface ScanProduct {
  barcode: string | null;
  diff: number | null;
  fairUnitPrice: number | null;
  id: string;
  matchType: string | null;
  name: string;
  pricePaid: number | null;
  receiptLineTotal: number | null;
  receiptQuantity: number | null;
  receiptUnitPrice: number | null;
}

interface UnmatchedProduct {
  barcode: string | null;
  id: string;
  name: string;
  pricePaid: number | null;
  reason: string;
  receiptLineTotal: number | null;
  receiptQuantity: number | null;
  receiptUnitPrice: number | null;
}

interface ScanLine {
  api_status: "matched_cheaper" | "unmatched_or_filtered";
  line_id: string;
  match_type: string | null;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_scope: ReceiptCodeScope;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  unmatched_reason: string | null;
}

type ReceiptCodeScope =
  | "global_or_source_code"
  | "no_code"
  | "private_or_non_global_code";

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

interface CoverageGapRow {
  receipt_code: string;
  receipt_refs: Array<{
    line_total: number | null;
    parsed_name: string | null;
    receipt_id: string;
    row_id: string;
  }>;
  source_rows: SourceRowEvidence[];
}

interface RuntimeGapRow {
  api_status: ScanLine["api_status"];
  decision: {
    blockers: string[];
    next_action:
      | "controlled_broader_store_exact_code_import"
      | "expose_or_parse_receipt_unit_price_before_import"
      | "generate_guarded_runtime_candidate_source_context"
      | "regenerate_private_code_source_context"
      | "keep_current_customer_facing_match"
      | "keep_unmatched_or_filtered";
    status:
      | "already_customer_facing_cheaper_evidence"
      | "blocked_name_only_source_context_required"
      | "blocked_no_official_source_evidence"
      | "blocked_no_strictly_cheaper_official_price"
      | "blocked_private_code_source_context_required"
      | "blocked_unit_price_evidence_missing"
      | "candidate_for_broader_store_exact_code_import"
      | "filtered_existing_source_not_cheaper";
  };
  line_id: string;
  match_type: string | null;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_scope: ReceiptCodeScope;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  source_evidence: {
    broader_source_rows: SourceRowEvidence[];
    cheaper_than_displayed_line_total: boolean | null;
    cheaper_than_receipt_unit_price: boolean | null;
    cheapest_official_source_row: SourceRowEvidence | null;
    cheapest_official_unit_price: number | null;
    estimated_line_savings: number | null;
    estimated_unit_savings: number | null;
    exact_code_source_row_count: number;
    receipt_refs: CoverageGapRow["receipt_refs"];
  };
  unmatched_reason: string | null;
}

interface RuntimeGapReport {
  artifact: "current_receipt_runtime_gap_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayEnableRuntimeFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayWriteCanonicalProducts: false;
    mayWriteProductAliases: false;
    mayWriteSourceProducts: false;
    mayWriteStorePrices: false;
  };
  counts: {
    already_customer_facing_cheaper_rows: number;
    broader_source_exact_code_rows: number;
    matched_source_not_cheaper_rows: number;
    no_official_source_rows: number;
    no_code_rows: number;
    no_seed_source_match_rows: number;
    name_or_private_code_context_blocked_rows: number;
    private_or_non_global_code_rows: number;
    no_strictly_cheaper_official_source_rows: number;
    safe_broader_store_exact_code_import_candidates: number;
    total_scan_rows: number;
    unit_price_evidence_blocked_rows: number;
    unmatched_or_filtered_rows: number;
  };
  generated_at: string;
  input_refs: {
    scan_response_ref: string;
    source_backed_report_ref: string;
  };
  rows: RuntimeGapRow[];
  status:
    | "blocked_no_current_scan_rows"
    | "blocked_no_additional_broader_source_candidates"
    | "blocked_name_or_private_code_source_context_required"
    | "blocked_unit_price_evidence_missing_for_broader_source_candidates"
    | "review_only_broader_store_exact_code_candidates_present";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_SCAN_RESPONSE_PATH = path.join(REPO_ROOT, ".omx/tmp/local-api-scan-current.json");
const DEFAULT_SOURCE_BACKED_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    scanResponsePath: DEFAULT_SCAN_RESPONSE_PATH,
    sourceBackedReportPath: DEFAULT_SOURCE_BACKED_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--scan-response") {
      options.scanResponsePath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): RuntimeGapReport {
  const scanResponse = loadJson(options.scanResponsePath);
  const sourceBackedReport = loadJson(options.sourceBackedReportPath);
  const scanLines = collectScanLines(scanResponse);
  const coverageGapsByCode = groupCoverageGapsByCode(collectCoverageGapRows(sourceBackedReport));
  const rows = scanLines.map((line) =>
    buildRuntimeGapRow(line, coverageGapsByCode.get(line.receipt_code ?? "") ?? []),
  );

  const counts = {
    already_customer_facing_cheaper_rows: rows.filter(
      (row) => row.decision.status === "already_customer_facing_cheaper_evidence",
    ).length,
    broader_source_exact_code_rows: rows.filter(
      (row) => row.source_evidence.exact_code_source_row_count > 0,
    ).length,
    matched_source_not_cheaper_rows: rows.filter(
      (row) => row.unmatched_reason === "matched_source_not_cheaper",
    ).length,
    no_official_source_rows: rows.filter(
      (row) => row.decision.status === "blocked_no_official_source_evidence",
    ).length,
    no_code_rows: rows.filter(
      (row) =>
        row.api_status === "unmatched_or_filtered" &&
        row.receipt_code_scope === "no_code",
    ).length,
    no_seed_source_match_rows: rows.filter(
      (row) => row.unmatched_reason === "no_seed_source_match",
    ).length,
    name_or_private_code_context_blocked_rows: rows.filter(
      (row) =>
        row.decision.status === "blocked_name_only_source_context_required" ||
        row.decision.status === "blocked_private_code_source_context_required",
    ).length,
    private_or_non_global_code_rows: rows.filter(
      (row) =>
        row.api_status === "unmatched_or_filtered" &&
        row.receipt_code_scope === "private_or_non_global_code",
    ).length,
    no_strictly_cheaper_official_source_rows: rows.filter(
      (row) => row.decision.status === "blocked_no_strictly_cheaper_official_price",
    ).length,
    safe_broader_store_exact_code_import_candidates: rows.filter(
      (row) => row.decision.status === "candidate_for_broader_store_exact_code_import",
    ).length,
    total_scan_rows: rows.length,
    unit_price_evidence_blocked_rows: rows.filter(
      (row) => row.decision.status === "blocked_unit_price_evidence_missing",
    ).length,
    unmatched_or_filtered_rows: rows.filter((row) => row.api_status === "unmatched_or_filtered")
      .length,
  };

  return {
    artifact: "current_receipt_runtime_gap_report",
    artifact_version: "1.0",
    blockers: blockersForReport(counts),
    capability_flags: {
      mayActivateAliases: false,
      mayEnableRuntimeFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      scan_response_ref: repoRelativeOrSanitized(options.scanResponsePath),
      source_backed_report_ref: repoRelativeOrSanitized(options.sourceBackedReportPath),
    },
    rows,
    status: statusForReport(counts),
  };
}

function collectScanLines(scanResponse: unknown): ScanLine[] {
  if (!isRecord(scanResponse)) {
    throw new Error("Scan response input must be a JSON object.");
  }

  const products = arrayOfRecords(scanResponse.products).map(toScanProduct);
  const unmatchedProducts = arrayOfRecords(scanResponse.unmatchedProducts).map(
    toUnmatchedProduct,
  );

  return [
    ...products.map((product): ScanLine => ({
      api_status: "matched_cheaper",
      line_id: product.id,
      match_type: product.matchType,
      parsed_name: product.name,
      receipt_code: product.barcode,
      receipt_code_scope: classifyReceiptCodeScope(product.barcode),
      receipt_line_total: product.receiptLineTotal ?? product.pricePaid,
      receipt_quantity: product.receiptQuantity,
      receipt_unit_price: product.receiptUnitPrice,
      unmatched_reason: null,
    })),
    ...unmatchedProducts.map((product): ScanLine => ({
      api_status: "unmatched_or_filtered",
      line_id: product.id,
      match_type: null,
      parsed_name: product.name,
      receipt_code: product.barcode,
      receipt_code_scope: classifyReceiptCodeScope(product.barcode),
      receipt_line_total: product.receiptLineTotal ?? product.pricePaid,
      receipt_quantity: product.receiptQuantity,
      receipt_unit_price: product.receiptUnitPrice,
      unmatched_reason: product.reason,
    })),
  ];
}

function toScanProduct(row: Record<string, unknown>): ScanProduct {
  return {
    barcode: typeof row.barcode === "string" ? row.barcode : null,
    diff: parseNullableNumber(row.diff),
    fairUnitPrice: parseNullableNumber(row.fairUnitPrice),
    id: typeof row.id === "string" ? row.id : "unknown_product",
    matchType: typeof row.matchType === "string" ? row.matchType : null,
    name: typeof row.name === "string" ? row.name : "unknown_product",
    pricePaid: parseNullableNumber(row.pricePaid),
    receiptLineTotal: parseNullableNumber(row.receiptLineTotal),
    receiptQuantity: parseNullableNumber(row.receiptQuantity),
    receiptUnitPrice: parseNullableNumber(row.receiptUnitPrice),
  };
}

function toUnmatchedProduct(row: Record<string, unknown>): UnmatchedProduct {
  return {
    barcode: typeof row.barcode === "string" ? row.barcode : null,
    id: typeof row.id === "string" ? row.id : "unknown_unmatched_product",
    name: typeof row.name === "string" ? row.name : "unknown_unmatched_product",
    pricePaid: parseNullableNumber(row.pricePaid),
    reason: typeof row.reason === "string" ? row.reason : "unknown_unmatched_reason",
    receiptLineTotal: parseNullableNumber(row.receiptLineTotal),
    receiptQuantity: parseNullableNumber(row.receiptQuantity),
    receiptUnitPrice: parseNullableNumber(row.receiptUnitPrice),
  };
}

function collectCoverageGapRows(sourceBackedReport: unknown): CoverageGapRow[] {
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

  return arrayOfRecords(sourceBackedReport.coverage_gap_rows)
    .filter((row) => typeof row.receipt_code === "string")
    .map((row) => ({
      receipt_code: row.receipt_code as string,
      receipt_refs: arrayOfRecords(row.receipt_refs).map((ref) => ({
        line_total: parseNullableNumber(ref.line_total),
        parsed_name: typeof ref.parsed_name === "string" ? ref.parsed_name : null,
        receipt_id: typeof ref.receipt_id === "string" ? ref.receipt_id : "unknown_receipt",
        row_id: typeof ref.row_id === "string" ? ref.row_id : "unknown_row",
      })),
      source_rows: collectSourceRows(row.source_rows),
    }));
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

function groupCoverageGapsByCode(rows: CoverageGapRow[]): Map<string, CoverageGapRow[]> {
  const grouped = new Map<string, CoverageGapRow[]>();
  for (const row of rows) {
    const existing = grouped.get(row.receipt_code) ?? [];
    existing.push(row);
    grouped.set(row.receipt_code, existing);
  }
  return grouped;
}

function buildRuntimeGapRow(line: ScanLine, coverageGaps: CoverageGapRow[]): RuntimeGapRow {
  const sourceRows = dedupeSourceRows(coverageGaps.flatMap((gap) => gap.source_rows));
  const cheapestRow = sourceRows
    .filter((row) => row.item_price !== null)
    .sort(
      (left, right) =>
        (left.item_price as number) - (right.item_price as number) ||
        left.chain_key.localeCompare(right.chain_key) ||
        (left.store_code ?? "").localeCompare(right.store_code ?? ""),
    )[0];
  const cheapestOfficialUnitPrice = cheapestRow?.item_price ?? null;
  const cheaperThanReceiptUnitPrice =
    cheapestOfficialUnitPrice !== null && line.receipt_unit_price !== null
      ? cheapestOfficialUnitPrice < line.receipt_unit_price
      : null;
  const cheaperThanDisplayedLineTotal =
    cheapestOfficialUnitPrice !== null && line.receipt_line_total !== null
      ? cheapestOfficialUnitPrice < line.receipt_line_total
      : null;
  const estimatedUnitSavings =
    cheaperThanReceiptUnitPrice === true
      ? roundMoney((line.receipt_unit_price as number) - (cheapestOfficialUnitPrice as number))
      : null;
  const estimatedLineSavings =
    estimatedUnitSavings !== null
      ? roundMoney(estimatedUnitSavings * (line.receipt_quantity ?? 1))
      : null;
  const decision = decisionForLine({
    cheapestOfficialUnitPrice,
    cheaperThanDisplayedLineTotal,
    cheaperThanReceiptUnitPrice,
    line,
  });

  return {
    api_status: line.api_status,
    decision,
    line_id: line.line_id,
    match_type: line.match_type,
    parsed_name: line.parsed_name,
    receipt_code: line.receipt_code,
    receipt_code_scope: line.receipt_code_scope,
    receipt_line_total: line.receipt_line_total,
    receipt_quantity: line.receipt_quantity,
    receipt_unit_price: line.receipt_unit_price,
    source_evidence: {
      broader_source_rows: sourceRows,
      cheaper_than_displayed_line_total: cheaperThanDisplayedLineTotal,
      cheaper_than_receipt_unit_price: cheaperThanReceiptUnitPrice,
      cheapest_official_source_row: cheapestRow ?? null,
      cheapest_official_unit_price: cheapestOfficialUnitPrice,
      estimated_line_savings: estimatedLineSavings,
      estimated_unit_savings: estimatedUnitSavings,
      exact_code_source_row_count: sourceRows.length,
      receipt_refs: coverageGaps.flatMap((gap) => gap.receipt_refs),
    },
    unmatched_reason: line.unmatched_reason,
  };
}

function decisionForLine({
  cheapestOfficialUnitPrice,
  cheaperThanDisplayedLineTotal,
  cheaperThanReceiptUnitPrice,
  line,
}: {
  cheapestOfficialUnitPrice: number | null;
  cheaperThanDisplayedLineTotal: boolean | null;
  cheaperThanReceiptUnitPrice: boolean | null;
  line: ScanLine;
}): RuntimeGapRow["decision"] {
  if (line.api_status === "matched_cheaper") {
    return {
      blockers: [],
      next_action: "keep_current_customer_facing_match",
      status: "already_customer_facing_cheaper_evidence",
    };
  }

  if (line.unmatched_reason === "matched_source_not_cheaper") {
    return {
      blockers: ["existing_source_match_is_not_strictly_cheaper"],
      next_action: "keep_unmatched_or_filtered",
      status: "filtered_existing_source_not_cheaper",
    };
  }

  if (!line.receipt_code) {
    return {
      blockers: [
        "receipt_line_has_no_code",
        "guarded_runtime_candidate_source_context_required",
        "runtime_name_candidate_must_stay_evaluator_guarded",
      ],
      next_action: "generate_guarded_runtime_candidate_source_context",
      status: "blocked_name_only_source_context_required",
    };
  }

  if (line.receipt_code_scope === "private_or_non_global_code") {
    return {
      blockers: [
        "receipt_code_is_private_or_non_global",
        "private_code_requires_chain_or_source_context",
        "runtime_name_candidate_must_stay_evaluator_guarded",
      ],
      next_action: "regenerate_private_code_source_context",
      status: "blocked_private_code_source_context_required",
    };
  }

  if (!line.receipt_code || cheapestOfficialUnitPrice === null) {
    return {
      blockers: ["missing_broader_official_exact_code_source_evidence"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_no_official_source_evidence",
    };
  }

  if (cheaperThanReceiptUnitPrice === true) {
    return {
      blockers: ["separate_controlled_broader_store_import_required"],
      next_action: "controlled_broader_store_exact_code_import",
      status: "candidate_for_broader_store_exact_code_import",
    };
  }

  if (line.receipt_unit_price === null && cheaperThanDisplayedLineTotal === true) {
    return {
      blockers: [
        "receipt_unit_price_missing",
        "line_total_may_include_quantity",
        "controlled_import_blocked_until_unit_price_evidence_exists",
      ],
      next_action: "expose_or_parse_receipt_unit_price_before_import",
      status: "blocked_unit_price_evidence_missing",
    };
  }

  return {
    blockers: ["official_source_price_is_not_strictly_cheaper_than_receipt_unit_price"],
    next_action: "keep_unmatched_or_filtered",
    status: "blocked_no_strictly_cheaper_official_price",
  };
}

function statusForReport(counts: RuntimeGapReport["counts"]): RuntimeGapReport["status"] {
  if (counts.total_scan_rows === 0) return "blocked_no_current_scan_rows";
  if (counts.safe_broader_store_exact_code_import_candidates > 0) {
    return "review_only_broader_store_exact_code_candidates_present";
  }
  if (counts.unit_price_evidence_blocked_rows > 0) {
    return "blocked_unit_price_evidence_missing_for_broader_source_candidates";
  }
  if (counts.name_or_private_code_context_blocked_rows > 0) {
    return "blocked_name_or_private_code_source_context_required";
  }
  return "blocked_no_additional_broader_source_candidates";
}

function blockersForReport(counts: RuntimeGapReport["counts"]): string[] {
  const blockers = [
    "db_writes_not_allowed_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "runtime_fuzzy_promotion_not_allowed_by_this_report",
    "live_proof_promotion_not_allowed_by_this_report",
  ];
  if (counts.unit_price_evidence_blocked_rows > 0) {
    blockers.push("receipt_unit_price_evidence_required_before_broader_store_import");
  }
  if (counts.name_or_private_code_context_blocked_rows > 0) {
    blockers.push("name_or_private_code_rows_require_guarded_runtime_candidate_context");
  }
  if (counts.safe_broader_store_exact_code_import_candidates > 0) {
    blockers.push("separate_controlled_import_and_evaluator_required");
  }
  return blockers;
}

function classifyReceiptCodeScope(code: string | null): ReceiptCodeScope {
  if (!code) return "no_code";
  const digitsOnly = code.replace(/\D/g, "");
  if (digitsOnly.length !== code.length) return "private_or_non_global_code";
  if ([8, 12, 13, 14].includes(digitsOnly.length)) return "global_or_source_code";
  return "private_or_non_global_code";
}

function dedupeSourceRows(rows: SourceRowEvidence[]): SourceRowEvidence[] {
  const seen = new Set<string>();
  const deduped: SourceRowEvidence[] = [];
  for (const row of rows) {
    const key = row.source_row_ref;
    if (seen.has(key)) continue;
    seen.add(key);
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
    throw new Error(`${key} must be false for current receipt runtime gap reporting.`);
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
  return roundMoney(value);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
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
  pnpm --dir web identity:current-receipt-runtime-gaps -- \\
    --scan-response .omx/tmp/local-api-scan-current.json \\
    --source-backed-report docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json

Reads the current /api/scan response and source-backed official evidence, then
classifies why receipt rows are matched, filtered, or still blocked. This report
is read-only and never enables aliases, fuzzy matching, live proof, or DB writes.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
