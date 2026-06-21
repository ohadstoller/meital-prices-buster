import { readFileSync } from "node:fs";
import path from "node:path";

import {
  classifySourceCode,
  equivalentGlobalSourceCodeVariants,
} from "../../src/lib/product-identity";

interface CliOptions {
  provenanceRef: string | null;
  scanResponsePath: string;
  stagingReportPath: string;
}

interface ApiRow {
  barcode: string | null;
  id: string;
  matchType: string | null;
  name: string;
  priceComparisonBasis: string | null;
  pricePaid: number | null;
  receiptLineTotal: number | null;
  receiptQuantity: number | null;
  receiptUnitPrice: number | null;
  reason: string | null;
  status: "customer_facing_cheaper" | "unmatched_or_filtered";
}

interface MatchDiagnostic {
  barcode?: string;
  canonicalProductId?: string;
  lineId?: string;
  matchKind?: string;
  reason?: string;
  receiptComparableUnitPrice?: number;
  receiptQuantity?: number;
  selectedPrice?: number;
  status?: string;
}

interface StagingRow {
  chain_code: string;
  chain_key: string;
  code_classification?: {
    barcodeKind?: string;
    isGlobalBarcode?: boolean;
    normalizedCode?: string | null;
  };
  item_code: string;
  item_name: string;
  item_price: number | null;
  price_update_date: string | null;
  snapshot_date: string | null;
  source_file: string;
  source_row_ref: string;
  store_code: string | null;
  unit_price: number | null;
}

type NextAction =
  | "keep_customer_facing_cheaper"
  | "keep_located_not_cheaper"
  | "refresh_store_prices_for_matched_source"
  | "refresh_store_prices_after_price_evidence"
  | "review_runtime_candidate_price_coverage"
  | "repair_receipt_price_evidence"
  | "consider_controlled_source_import_from_selected_staging"
  | "inspect_broader_official_catalog_or_name_candidate"
  | "review_private_code_or_header_context"
  | "keep_unmatched";

interface ReportRow {
  code_scope: {
    barcode_kind: string;
    is_global_barcode: boolean;
    reason: string;
  };
  diagnostics: {
    canonical_product_id: string | null;
    match_kind: string | null;
    runtime_status: string | null;
    selected_price: number | null;
  };
  line_id: string;
  next_action: NextAction;
  parsed_name: string;
  price_evidence: {
    basis: string | null;
    has_comparable_receipt_price: boolean;
    line_total: number | null;
    quantity: number | null;
    receipt_unit_price: number | null;
  };
  receipt_code: string | null;
  row_status: string;
  source_lookup: {
    lookup_codes: string[];
    selected_staging_row_count: number;
    status:
      | "matched_selected_staging"
      | "no_selected_staging_rows"
      | "not_lookup_eligible_private_or_missing";
  };
  staging_evidence: {
    chain_count: number;
    cheapest_unit_price: number | null;
    provided_staging_row_count: number;
    source_rows: Array<{
      chain_key: string;
      item_code: string;
      item_name: string;
      item_price: number | null;
      price_update_date: string | null;
      source_file: string;
      source_row_ref: string;
      store_code: string | null;
    }>;
    store_count: number;
  };
  unmatched_reason: string | null;
}

interface Report {
  artifact: "scan_source_price_gap_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayEnableBroadFuzzyMatching: false;
    mayPromoteArbitraryReceiptSupport: false;
    mayPromoteLiveProof: false;
    mayWriteCanonicalProducts: false;
    mayWriteProductAliases: false;
    mayWriteSourceProducts: false;
    mayWriteStorePrices: false;
  };
  counts: {
    ambiguous_or_blocked_price_rows: number;
    customer_facing_cheaper_rows: number;
    exact_code_selected_staging_candidates: number;
    global_code_rows: number;
    private_or_header_context_rows: number;
    located_but_not_cheaper_rows: number;
    matched_source_price_missing_rows: number;
    no_selected_staging_source_rows: number;
    runtime_candidate_price_missing_rows: number;
    rows_with_comparable_receipt_price: number;
    rows_with_provided_staging_evidence: number;
    total_scan_rows: number;
  };
  generated_at: string;
  input_refs: {
    provenance_ref: string | null;
    scan_response_ref: string;
    staging_report_ref: string;
  };
  next_actions: Record<NextAction, number>;
  rows: ReportRow[];
  status:
    | "diagnostic_only_source_or_price_gaps_remain"
    | "diagnostic_only_store_price_refresh_candidates_present"
    | "diagnostic_only_source_import_candidates_present"
    | "diagnostic_only_no_scan_rows";
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    provenanceRef: null,
    scanResponsePath: "",
    stagingReportPath: "",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--scan-response") {
      options.scanResponsePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--staging-report") {
      options.stagingReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--provenance-ref") {
      options.provenanceRef = requireNextArg(argv, index, arg);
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

  if (!options.scanResponsePath) throw new Error("--scan-response is required.");
  if (!options.stagingReportPath) throw new Error("--staging-report is required.");

  return options;
}

function buildReport(scanResponse: unknown, stagingReport: unknown, options: CliOptions): Report {
  validateStagingReport(stagingReport);
  const stagingIndex = buildStagingIndex(stagingReport);
  const diagnosticsByLineId = new Map(
    collectMatchDiagnostics(scanResponse).map((diagnostic) => [
      diagnostic.lineId ?? "",
      diagnostic,
    ]),
  );
  const rows = collectApiRows(scanResponse).map((row) =>
    buildReportRow(row, diagnosticsByLineId.get(row.id) ?? null, stagingIndex),
  );
  const nextActions = countBy(rows, (row) => row.next_action, NEXT_ACTIONS);
  const counts = {
    ambiguous_or_blocked_price_rows: rows.filter(
      (row) => row.next_action === "repair_receipt_price_evidence",
    ).length,
    customer_facing_cheaper_rows: rows.filter(
      (row) => row.row_status === "customer_facing_cheaper",
    ).length,
    exact_code_selected_staging_candidates: rows.filter(
      (row) => row.next_action === "consider_controlled_source_import_from_selected_staging",
    ).length,
    global_code_rows: rows.filter((row) => row.code_scope.is_global_barcode).length,
    private_or_header_context_rows: rows.filter(
      (row) => row.next_action === "review_private_code_or_header_context",
    ).length,
    located_but_not_cheaper_rows: rows.filter(
      (row) => row.next_action === "keep_located_not_cheaper",
    ).length,
    matched_source_price_missing_rows: rows.filter(
      (row) =>
        row.next_action === "refresh_store_prices_for_matched_source" ||
        row.next_action === "refresh_store_prices_after_price_evidence",
    ).length,
    no_selected_staging_source_rows: rows.filter(
      (row) => row.next_action === "inspect_broader_official_catalog_or_name_candidate",
    ).length,
    runtime_candidate_price_missing_rows: rows.filter(
      (row) => row.next_action === "review_runtime_candidate_price_coverage",
    ).length,
    rows_with_comparable_receipt_price: rows.filter(
      (row) => row.price_evidence.has_comparable_receipt_price,
    ).length,
    rows_with_provided_staging_evidence: rows.filter(
      (row) => row.staging_evidence.provided_staging_row_count > 0,
    ).length,
    total_scan_rows: rows.length,
  };

  return {
    artifact: "scan_source_price_gap_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: {
      mayActivateAliases: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteArbitraryReceiptSupport: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      provenance_ref: options.provenanceRef,
      scan_response_ref: sanitizedInputRef(options.scanResponsePath),
      staging_report_ref: sanitizedInputRef(options.stagingReportPath),
    },
    next_actions: nextActions,
    rows,
    status: statusForCounts(counts),
  };
}

function buildReportRow(
  row: ApiRow,
  diagnostic: MatchDiagnostic | null,
  stagingIndex: Map<string, StagingRow[]>,
): ReportRow {
  const classified = classifySourceCode(row.barcode);
  const lookupCodes = sourceLookupCodes(row.barcode);
  const stagingRows = lookupStagingRows(lookupCodes, stagingIndex);
  const sourceRows = stagingRows.map((sourceRow) => ({
    chain_key: sourceRow.chain_key,
    item_code: sourceRow.item_code,
    item_name: sourceRow.item_name,
    item_price: sourceRow.item_price,
    price_update_date: sourceRow.price_update_date,
    source_file: sourceRow.source_file,
    source_row_ref: sourceRow.source_row_ref,
    store_code: sourceRow.store_code,
  }));
  const cheapestUnitPrice = sourceRows
    .map((sourceRow) => sourceRow.item_price)
    .filter((price): price is number => typeof price === "number")
    .sort((left, right) => left - right)[0] ?? null;
  const chainCount = new Set(sourceRows.map((sourceRow) => sourceRow.chain_key)).size;
  const storeCount = new Set(
    sourceRows.map((sourceRow) => `${sourceRow.chain_key}:${sourceRow.store_code ?? ""}`),
  ).size;
  const priceEvidence = {
    basis: row.priceComparisonBasis,
    has_comparable_receipt_price: hasComparableReceiptPrice(row),
    line_total: row.receiptLineTotal,
    quantity: row.receiptQuantity,
    receipt_unit_price: row.receiptUnitPrice,
  };

  return {
    code_scope: {
      barcode_kind: classified.barcodeKind,
      is_global_barcode: classified.isGlobalBarcode,
      reason: classified.reason,
    },
    diagnostics: {
      canonical_product_id: diagnostic?.canonicalProductId ?? null,
      match_kind: diagnostic?.matchKind ?? row.matchType,
      runtime_status: diagnostic?.status ?? null,
      selected_price:
        typeof diagnostic?.selectedPrice === "number" ? diagnostic.selectedPrice : null,
    },
    line_id: row.id,
    next_action: nextActionForRow({
      classified,
      hasSelectedStoreStagingRows: sourceRows.length > 0,
      priceEvidence,
      row,
    }),
    parsed_name: row.name,
    price_evidence: priceEvidence,
    receipt_code: row.barcode,
    row_status: row.status,
    source_lookup: {
      lookup_codes: lookupCodes,
      selected_staging_row_count: sourceRows.length,
      status: sourceLookupStatus(classified, lookupCodes, sourceRows.length),
    },
    staging_evidence: {
      chain_count: chainCount,
      cheapest_unit_price: cheapestUnitPrice,
      provided_staging_row_count: sourceRows.length,
      source_rows: sourceRows,
      store_count: storeCount,
    },
    unmatched_reason: row.reason,
  };
}

function nextActionForRow({
  classified,
  hasSelectedStoreStagingRows,
  priceEvidence,
  row,
}: {
  classified: ReturnType<typeof classifySourceCode>;
  hasSelectedStoreStagingRows: boolean;
  priceEvidence: ReportRow["price_evidence"];
  row: ApiRow;
}): NextAction {
  if (row.status === "customer_facing_cheaper") return "keep_customer_facing_cheaper";
  if (row.reason === "matched_source_not_cheaper") return "keep_located_not_cheaper";
  if (row.reason === "ambiguous_receipt_unit_price") return "repair_receipt_price_evidence";

  if (row.reason === "matched_source_price_missing") {
    return priceEvidence.has_comparable_receipt_price
      ? "refresh_store_prices_for_matched_source"
      : "refresh_store_prices_after_price_evidence";
  }

  if (row.reason === "matched_runtime_candidate_price_missing") {
    return "review_runtime_candidate_price_coverage";
  }

  if (!classified.isGlobalBarcode) return "review_private_code_or_header_context";

  if (row.reason === "no_seed_source_match" && hasSelectedStoreStagingRows) {
    return "consider_controlled_source_import_from_selected_staging";
  }

  if (row.reason === "no_seed_source_match") {
    return "inspect_broader_official_catalog_or_name_candidate";
  }

  return "keep_unmatched";
}

function hasComparableReceiptPrice(row: ApiRow): boolean {
  if (
    row.priceComparisonBasis === "blocked_columnar_price" ||
    row.priceComparisonBasis === "blocked_multiplier"
  ) {
    return false;
  }
  return row.receiptUnitPrice !== null || row.receiptLineTotal !== null || (row.pricePaid ?? 0) > 0;
}

function sourceLookupCodes(code: string | null): string[] {
  if (!code) return [];
  const lookupCodes = equivalentGlobalSourceCodeVariants(code);
  if (lookupCodes.length === 0) lookupCodes.push(code);
  return [...new Set(lookupCodes)];
}

function sourceLookupStatus(
  classified: ReturnType<typeof classifySourceCode>,
  lookupCodes: string[],
  selectedStagingRowCount: number,
): ReportRow["source_lookup"]["status"] {
  if (!classified.isGlobalBarcode || lookupCodes.length === 0) {
    return "not_lookup_eligible_private_or_missing";
  }
  return selectedStagingRowCount > 0
    ? "matched_selected_staging"
    : "no_selected_staging_rows";
}

function lookupStagingRows(lookupCodes: string[], stagingIndex: Map<string, StagingRow[]>): StagingRow[] {
  const rows = lookupCodes.flatMap((lookupCode) => stagingIndex.get(lookupCode) ?? []);
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = row.source_row_ref;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildStagingIndex(stagingReport: unknown): Map<string, StagingRow[]> {
  if (!isRecord(stagingReport) || !Array.isArray(stagingReport.stagingRows)) {
    throw new Error("Staging report must include stagingRows[].");
  }

  const index = new Map<string, StagingRow[]>();
  for (const rawRow of stagingReport.stagingRows) {
    if (!isRecord(rawRow) || typeof rawRow.item_code !== "string") continue;
    const stagingRow: StagingRow = {
      chain_code: stringValue(rawRow.chain_code) ?? "unknown_chain_code",
      chain_key: stringValue(rawRow.chain_key) ?? "unknown_chain",
      code_classification: isRecord(rawRow.code_classification)
        ? {
            barcodeKind: stringValue(rawRow.code_classification.barcodeKind) ?? undefined,
            isGlobalBarcode:
              typeof rawRow.code_classification.isGlobalBarcode === "boolean"
                ? rawRow.code_classification.isGlobalBarcode
                : undefined,
            normalizedCode: stringValue(rawRow.code_classification.normalizedCode),
          }
        : undefined,
      item_code: rawRow.item_code,
      item_name: stringValue(rawRow.item_name) ?? "unknown_item",
      item_price: numberValue(rawRow.item_price),
      price_update_date: stringValue(rawRow.price_update_date),
      snapshot_date: stringValue(rawRow.snapshot_date),
      source_file: stringValue(rawRow.source_file) ?? "unknown_source_file",
      source_row_ref: stringValue(rawRow.source_row_ref) ?? `${rawRow.item_code}:unknown_row`,
      store_code: stringValue(rawRow.store_code),
      unit_price: numberValue(rawRow.unit_price),
    };
    const keys = [
      stagingRow.item_code,
      stagingRow.code_classification?.normalizedCode,
      ...equivalentGlobalSourceCodeVariants(stagingRow.item_code),
    ].filter((value): value is string => Boolean(value));
    for (const key of new Set(keys)) {
      const rows = index.get(key) ?? [];
      rows.push(stagingRow);
      index.set(key, rows);
    }
  }
  return index;
}

function validateStagingReport(stagingReport: unknown): void {
  if (!isRecord(stagingReport)) throw new Error("Staging report input must be a JSON object.");
  if (
    stagingReport.artifactKind !== "official_catalog_staging_report" &&
    stagingReport.artifact !== "official_catalog_staging_report"
  ) {
    throw new Error("Staging input must be official_catalog_staging_report.");
  }
  if (!isRecord(stagingReport.capabilityFlags)) {
    throw new Error("Staging report capabilityFlags must be a JSON object.");
  }
  const flags = stagingReport.capabilityFlags;
  const requiredFalseFlags = [
    "aliasActivationAllowed",
    "canonicalWritesAllowed",
    "fuzzyMatchingAllowed",
    "liveProofPromoted",
    "productAliasesWritten",
    "sourceProductsWritten",
    "sourceTruthWritesAllowed",
    "stagingRowsWritten",
    "storePricesWritten",
  ];
  for (const flag of requiredFalseFlags) {
    if (flags[flag] !== false) {
      throw new Error(
        `Staging report capability flag must be present and false: ${flag}`,
      );
    }
  }
}

function collectApiRows(scanResponse: unknown): ApiRow[] {
  if (!isRecord(scanResponse)) throw new Error("Scan response input must be a JSON object.");
  return [
    ...arrayOfRecords(scanResponse.products).map((row) => ({
      barcode: stringValue(row.barcode),
      id: stringValue(row.id) ?? "unknown_product",
      matchType: stringValue(row.matchType),
      name: stringValue(row.name) ?? "unknown_product",
      priceComparisonBasis: stringValue(row.priceComparisonBasis),
      pricePaid: numberValue(row.pricePaid),
      receiptLineTotal: numberValue(row.receiptLineTotal),
      receiptQuantity: numberValue(row.receiptQuantity),
      receiptUnitPrice: numberValue(row.receiptUnitPrice),
      reason: null,
      status: "customer_facing_cheaper" as const,
    })),
    ...arrayOfRecords(scanResponse.unmatchedProducts).map((row) => ({
      barcode: stringValue(row.barcode),
      id: stringValue(row.id) ?? "unknown_unmatched_product",
      matchType: null,
      name: stringValue(row.name) ?? "unknown_unmatched_product",
      priceComparisonBasis: stringValue(row.priceComparisonBasis),
      pricePaid: numberValue(row.pricePaid),
      receiptLineTotal: numberValue(row.receiptLineTotal),
      receiptQuantity: numberValue(row.receiptQuantity),
      receiptUnitPrice: numberValue(row.receiptUnitPrice),
      reason: stringValue(row.reason) ?? "unknown_unmatched_reason",
      status: "unmatched_or_filtered" as const,
    })),
  ];
}

function collectMatchDiagnostics(scanResponse: unknown): MatchDiagnostic[] {
  if (!isRecord(scanResponse)) return [];
  return arrayOfRecords(scanResponse.matchDiagnostics).map((row) => ({
    barcode: stringValue(row.barcode) ?? undefined,
    canonicalProductId: stringValue(row.canonicalProductId) ?? undefined,
    lineId: stringValue(row.lineId) ?? undefined,
    matchKind: stringValue(row.matchKind) ?? undefined,
    reason: stringValue(row.reason) ?? undefined,
    receiptComparableUnitPrice: numberValue(row.receiptComparableUnitPrice) ?? undefined,
    receiptQuantity: numberValue(row.receiptQuantity) ?? undefined,
    selectedPrice: numberValue(row.selectedPrice) ?? undefined,
    status: stringValue(row.status) ?? undefined,
  }));
}

function blockersForCounts(counts: Report["counts"]): string[] {
  const blockers = [
    "diagnostic_report_is_read_only",
    "source_or_store_price_writes_require_separate_controlled_import",
    "aliases_and_broad_fuzzy_matching_remain_disabled",
    "arbitrary_hebrew_receipt_support_not_claimed",
  ];
  if (counts.ambiguous_or_blocked_price_rows > 0) {
    blockers.push("receipt_price_evidence_repair_required_for_some_located_rows");
  }
  if (counts.matched_source_price_missing_rows > 0) {
    blockers.push("store_price_refresh_required_for_existing_source_matches");
  }
  if (counts.exact_code_selected_staging_candidates > 0) {
    blockers.push("controlled_source_import_required_for_selected_staging_exact_code_rows");
  }
  if (counts.no_selected_staging_source_rows > 0) {
    blockers.push("broader_official_catalog_or_guarded_name_candidate_work_required");
  }
  return blockers;
}

function statusForCounts(counts: Report["counts"]): Report["status"] {
  if (counts.total_scan_rows === 0) return "diagnostic_only_no_scan_rows";
  if (counts.matched_source_price_missing_rows > 0) {
    return "diagnostic_only_store_price_refresh_candidates_present";
  }
  if (counts.exact_code_selected_staging_candidates > 0) {
    return "diagnostic_only_source_import_candidates_present";
  }
  return "diagnostic_only_source_or_price_gaps_remain";
}

const NEXT_ACTIONS: NextAction[] = [
  "keep_customer_facing_cheaper",
  "keep_located_not_cheaper",
  "refresh_store_prices_for_matched_source",
  "refresh_store_prices_after_price_evidence",
  "review_runtime_candidate_price_coverage",
  "repair_receipt_price_evidence",
  "consider_controlled_source_import_from_selected_staging",
  "inspect_broader_official_catalog_or_name_candidate",
  "review_private_code_or_header_context",
  "keep_unmatched",
];

function countBy<T extends string>(
  rows: ReportRow[],
  getKey: (row: ReportRow) => T,
  allKeys: readonly T[],
): Record<T, number> {
  const counts = Object.fromEntries(allKeys.map((key) => [key, 0])) as Record<T, number>;
  for (const row of rows) counts[getKey(row)] += 1;
  return counts;
}

function sanitizedInputRef(filePath: string): string {
  const normalized = filePath.split(path.sep).join("/");
  const marker = "/docs/data/";
  if (normalized.includes(marker)) {
    return `docs/data/${normalized.split(marker)[1]}`;
  }
  return `local_artifact:${path.basename(filePath)}`;
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
  return value;
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function printHelp(): void {
  process.stdout.write(`Usage: tsx scripts/product-identity/scan-source-price-gap-report.ts \\
  --scan-response <scan-response.json> \\
  --staging-report <official-catalog-staging-report.json> \\
  [--provenance-ref <safe evidence ref>]

Produces a read-only, fail-closed scan source/price gap report. The report does
not write DB truth, activate aliases, enable broad fuzzy matching, or promote
live proof.
`);
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const report = buildReport(readJson(options.scanResponsePath), readJson(options.stagingReportPath), options);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
}
