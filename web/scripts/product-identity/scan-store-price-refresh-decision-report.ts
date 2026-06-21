import { readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  gapReportPath: string;
  provenanceRef: string | null;
}

interface SourceRow {
  chain_key: string;
  item_code: string;
  item_name: string;
  item_price: number | null;
  price_update_date: string | null;
  source_file: string;
  source_row_ref: string;
  store_code: string | null;
}

interface GapRow {
  line_id: string;
  next_action: string;
  parsed_name: string;
  price_evidence?: {
    basis?: string | null;
    has_comparable_receipt_price?: boolean;
    line_total?: number | null;
    quantity?: number | null;
    receipt_unit_price?: number | null;
  };
  receipt_code: string | null;
  staging_evidence?: {
    provided_staging_row_count?: number;
    source_rows?: SourceRow[];
  };
  unmatched_reason?: string | null;
}

interface AcceptedRefreshCandidate {
  identity_authority: "official_source_row";
  duplicate_receipt_line_count: number;
  line_id: string;
  parsed_name_role: "diagnostic_only";
  parsed_name: string;
  refresh_keys: Array<{
    chain_key: string;
    item_code: string;
    source_row_ref: string;
    store_code: string;
  }>;
  receipt_code: string;
  receipt_line_refs: string[];
  receipt_price_evidence: NonNullable<GapRow["price_evidence"]>;
  source_rows: SourceRow[];
}

interface BlockedRow {
  blocker: string;
  line_id: string;
  next_action: string;
  parsed_name: string;
  receipt_code: string | null;
}

interface Report {
  accepted_refresh_candidates: AcceptedRefreshCandidate[];
  artifact: "scan_store_price_refresh_decision_report";
  artifact_version: "1.0";
  blocked_rows: BlockedRow[];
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
    accepted_refresh_candidate_rows: number;
    blocked_refresh_candidate_rows: number;
    blocked_until_price_evidence_rows: number;
    ignored_rows: number;
    total_rows: number;
    unique_blocked_item_codes: number;
    unique_item_codes: number;
  };
  generated_at: string;
  ignored_rows: Array<Pick<GapRow, "line_id" | "next_action" | "parsed_name" | "receipt_code">>;
  input_refs: {
    gap_report_ref: string;
    provenance_ref: string | null;
  };
  status: "refresh_candidates_present" | "all_rows_blocked_or_ignored";
}

const REQUIRED_FALSE_GAP_FLAGS = [
  "mayActivateAliases",
  "mayEnableBroadFuzzyMatching",
  "mayPromoteArbitraryReceiptSupport",
  "mayPromoteLiveProof",
  "mayWriteCanonicalProducts",
  "mayWriteProductAliases",
  "mayWriteSourceProducts",
  "mayWriteStorePrices",
] as const;

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    gapReportPath: "",
    provenanceRef: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--gap-report") {
      options.gapReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--provenance-ref") {
      options.provenanceRef = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.gapReportPath) throw new Error("--gap-report is required.");
  return options;
}

function buildReport(gapReport: unknown, options: CliOptions): Report {
  validateGapReport(gapReport);
  const rows = collectGapRows(gapReport);
  const accepted = groupAcceptedRefreshCandidates(rows.filter(isAcceptedRefreshCandidate));
  const blockedRows = rows
    .map((row) => buildBlockedRow(row))
    .filter((row): row is BlockedRow => Boolean(row));
  const ignoredRows = rows
    .filter(
      (row) =>
        row.next_action !== "refresh_store_prices_for_matched_source" &&
        row.next_action !== "refresh_store_prices_after_price_evidence",
    )
    .map((row) => ({
      line_id: row.line_id,
      next_action: row.next_action,
      parsed_name: row.parsed_name,
      receipt_code: row.receipt_code,
    }));
  const uniqueItemCodes = new Set(accepted.map((row) => row.receipt_code)).size;
  const uniqueBlockedItemCodes = new Set(
    blockedRows
      .map((row) => row.receipt_code)
      .filter((code): code is string => typeof code === "string" && code.length > 0),
  ).size;

  return {
    accepted_refresh_candidates: accepted,
    artifact: "scan_store_price_refresh_decision_report",
    artifact_version: "1.0",
    blocked_rows: blockedRows,
    blockers: [
      "decision_report_is_read_only",
      "store_price_writes_require_controlled_db_refresh_and_evaluator",
      "aliases_and_broad_fuzzy_matching_remain_disabled",
      "arbitrary_hebrew_receipt_support_not_claimed",
      ...(blockedRows.length > 0
        ? ["receipt_price_evidence_repair_required_before_some_refreshes"]
        : []),
    ],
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
    counts: {
      accepted_refresh_candidate_rows: accepted.length,
      blocked_refresh_candidate_rows: blockedRows.filter(
        (row) => row.next_action === "refresh_store_prices_for_matched_source",
      ).length,
      blocked_until_price_evidence_rows: blockedRows.length,
      ignored_rows: ignoredRows.length,
      total_rows: rows.length,
      unique_blocked_item_codes: uniqueBlockedItemCodes,
      unique_item_codes: uniqueItemCodes,
    },
    generated_at: new Date().toISOString(),
    ignored_rows: ignoredRows,
    input_refs: {
      gap_report_ref: sanitizedInputRef(options.gapReportPath),
      provenance_ref: options.provenanceRef,
    },
    status: accepted.length > 0 ? "refresh_candidates_present" : "all_rows_blocked_or_ignored",
  };
}

function groupAcceptedRefreshCandidates(rows: GapRow[]): AcceptedRefreshCandidate[] {
  const candidatesByKey = new Map<string, AcceptedRefreshCandidate>();

  for (const row of rows) {
    const sourceRows = row.staging_evidence?.source_rows ?? [];
    const refreshKeys = sourceRows.map((sourceRow) => ({
      chain_key: sourceRow.chain_key,
      item_code: sourceRow.item_code,
      source_row_ref: sourceRow.source_row_ref,
      store_code: sourceRow.store_code as string,
    }));
    const groupKey = acceptedRefreshGroupKey(row.receipt_code as string, refreshKeys);
    const existing = candidatesByKey.get(groupKey);
    if (existing) {
      existing.receipt_line_refs.push(row.line_id);
      existing.duplicate_receipt_line_count = existing.receipt_line_refs.length;
      continue;
    }

    candidatesByKey.set(groupKey, {
      identity_authority: "official_source_row",
      duplicate_receipt_line_count: 1,
      line_id: row.line_id,
      parsed_name_role: "diagnostic_only",
      parsed_name: row.parsed_name,
      refresh_keys: refreshKeys,
      receipt_code: row.receipt_code as string,
      receipt_line_refs: [row.line_id],
      receipt_price_evidence: row.price_evidence ?? {},
      source_rows: sourceRows,
    });
  }

  return [...candidatesByKey.values()];
}

function acceptedRefreshGroupKey(
  receiptCode: string,
  refreshKeys: AcceptedRefreshCandidate["refresh_keys"],
) {
  return JSON.stringify({
    receipt_code: receiptCode,
    refresh_keys: [...refreshKeys].sort((left, right) =>
      `${left.chain_key}:${left.store_code}:${left.source_row_ref}`.localeCompare(
        `${right.chain_key}:${right.store_code}:${right.source_row_ref}`,
      ),
    ),
  });
}

function isAcceptedRefreshCandidate(row: GapRow): boolean {
  return (
    row.next_action === "refresh_store_prices_for_matched_source" &&
    row.unmatched_reason === "matched_source_price_missing" &&
    typeof row.receipt_code === "string" &&
    row.receipt_code.length > 0 &&
    row.price_evidence?.has_comparable_receipt_price === true &&
    Array.isArray(row.staging_evidence?.source_rows) &&
    row.staging_evidence.source_rows.length > 0 &&
    row.staging_evidence.source_rows.every((sourceRow) =>
      isOfficialSourceRowForReceiptCode(sourceRow, row.receipt_code as string),
    )
  );
}

function buildBlockedRow(row: GapRow): BlockedRow | null {
  if (row.next_action === "refresh_store_prices_after_price_evidence") {
    return {
      blocker: "receipt_price_evidence_not_comparable",
      line_id: row.line_id,
      next_action: row.next_action,
      parsed_name: row.parsed_name,
      receipt_code: row.receipt_code,
    };
  }

  if (
    row.next_action === "refresh_store_prices_for_matched_source" &&
    !isAcceptedRefreshCandidate(row)
  ) {
    const sourceRows = row.staging_evidence?.source_rows ?? [];
    return {
      blocker:
        row.unmatched_reason !== "matched_source_price_missing"
          ? "source_price_missing_reason_required"
          : sourceRows.length === 0
            ? "official_source_row_missing_from_available_staging"
          : "official_source_row_identity_invariant_failed",
      line_id: row.line_id,
      next_action: row.next_action,
      parsed_name: row.parsed_name,
      receipt_code: row.receipt_code,
    };
  }

  return null;
}

function isOfficialSourceRowForReceiptCode(sourceRow: SourceRow, receiptCode: string): boolean {
  return (
    sourceRow.item_code === receiptCode &&
    typeof sourceRow.chain_key === "string" &&
    sourceRow.chain_key.length > 0 &&
    typeof sourceRow.store_code === "string" &&
    sourceRow.store_code.length > 0 &&
    typeof sourceRow.source_row_ref === "string" &&
    sourceRow.source_row_ref.length > 0 &&
    typeof sourceRow.item_price === "number" &&
    Number.isFinite(sourceRow.item_price)
  );
}

function validateGapReport(gapReport: unknown): void {
  if (!isRecord(gapReport)) throw new Error("Gap report input must be a JSON object.");
  if (gapReport.artifact !== "scan_source_price_gap_report") {
    throw new Error("Gap report input must be scan_source_price_gap_report.");
  }
  if (gapReport.artifact_version !== "1.0") {
    throw new Error("Unsupported scan source/price gap report version.");
  }
  if (!isRecord(gapReport.capability_flags)) {
    throw new Error("Gap report capability_flags must be a JSON object.");
  }
  for (const flag of REQUIRED_FALSE_GAP_FLAGS) {
    if (gapReport.capability_flags[flag] !== false) {
      throw new Error(`Gap report capability flag must be present and false: ${flag}`);
    }
  }
  if (!Array.isArray(gapReport.rows)) throw new Error("Gap report must include rows[].");
}

function collectGapRows(gapReport: unknown): GapRow[] {
  if (!isRecord(gapReport) || !Array.isArray(gapReport.rows)) return [];
  return gapReport.rows.filter(isRecord).map((row) => ({
    line_id: stringValue(row.line_id) ?? "unknown_line",
    next_action: stringValue(row.next_action) ?? "unknown_next_action",
    parsed_name: stringValue(row.parsed_name) ?? "unknown_product",
    price_evidence: isRecord(row.price_evidence)
      ? {
          basis: stringValue(row.price_evidence.basis),
          has_comparable_receipt_price:
            typeof row.price_evidence.has_comparable_receipt_price === "boolean"
              ? row.price_evidence.has_comparable_receipt_price
              : false,
          line_total: numberValue(row.price_evidence.line_total),
          quantity: numberValue(row.price_evidence.quantity),
          receipt_unit_price: numberValue(row.price_evidence.receipt_unit_price),
        }
      : undefined,
    receipt_code: stringValue(row.receipt_code),
    staging_evidence: isRecord(row.staging_evidence)
      ? {
          provided_staging_row_count: numberValue(
            row.staging_evidence.provided_staging_row_count,
          ) ?? 0,
          source_rows: Array.isArray(row.staging_evidence.source_rows)
            ? row.staging_evidence.source_rows.filter(isRecord).map(toSourceRow)
            : [],
        }
      : undefined,
    unmatched_reason: stringValue(row.unmatched_reason),
  }));
}

function toSourceRow(row: Record<string, unknown>): SourceRow {
  return {
    chain_key: stringValue(row.chain_key) ?? "unknown_chain",
    item_code: stringValue(row.item_code) ?? "unknown_item_code",
    item_name: stringValue(row.item_name) ?? "unknown_item",
    item_price: numberValue(row.item_price),
    price_update_date: stringValue(row.price_update_date),
    source_file: stringValue(row.source_file) ?? "unknown_source_file",
    source_row_ref: stringValue(row.source_row_ref) ?? "unknown_source_row",
    store_code: stringValue(row.store_code),
  };
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function sanitizedInputRef(filePath: string): string {
  const normalized = filePath.split(path.sep).join("/");
  const marker = "/docs/data/";
  if (normalized.includes(marker)) {
    return `docs/data/${normalized.split(marker)[1]}`;
  }
  return `local_artifact:${path.basename(filePath)}`;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
  return value;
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
  process.stdout.write(`Usage: tsx scripts/product-identity/scan-store-price-refresh-decision-report.ts \\
  --gap-report <scan-source-price-gap-report.json> \\
  [--provenance-ref <safe evidence ref>]

Produces a read-only decision report for controlled store-price refresh inputs.
It does not write DB truth, activate aliases, enable broad fuzzy matching, or
promote live proof.
`);
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const report = buildReport(readJson(options.gapReportPath), options);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
}
