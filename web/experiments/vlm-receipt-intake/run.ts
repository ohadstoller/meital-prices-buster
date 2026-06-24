import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { buildRuntimeScanResponse } from "@/lib/backend/runtime-matcher";
import {
  loadActiveAliasCatalog,
  loadManualSeedDemoCatalog,
} from "@/lib/server/mvp-catalog-repository";
import type { MatchDiagnostic, ScanResponse, Store } from "@/types/api";

import { extractReceiptRowsWithOpenAiVlm } from "./lib/openai-vlm-extractor";
import {
  summarizeVlmValidation,
  validateVlmReceiptRows,
  vlmRowsToRuntimeReceiptLines,
  type VlmReceiptRow,
} from "./lib/validate-vlm-rows";

interface CliOptions {
  imagePath: string;
  rowsJsonPath: string | null;
  outputPath: string | null;
  model: string;
  databaseUrl: string | null;
  receiptStore: Store;
}

const DEFAULT_MODEL = "gpt-4.1-mini";
const DEFAULT_LOCAL_DATABASE_URL = "postgresql:///meital_runtime_candidate_e2e_20260619_2008";

async function main() {
  const options = parseArgs(process.argv.slice(2));
  loadEnvFile(path.resolve(process.cwd(), ".env.local"));

  if (options.databaseUrl) {
    process.env.DATABASE_URL = options.databaseUrl;
  } else if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = DEFAULT_LOCAL_DATABASE_URL;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey && !options.rowsJsonPath) {
    throw new Error("OPENAI_API_KEY is missing. Add it to web/.env.local before running.");
  }

  const imagePath = options.imagePath
    ? path.resolve(process.cwd(), options.imagePath)
    : null;
  const extraction = options.rowsJsonPath
    ? await loadExtractionRowsJson(options.rowsJsonPath, options.model)
    : await extractReceiptRowsWithOpenAiVlm({
        apiKey: apiKey as string,
        imagePath: imagePath as string,
        model: options.model,
      });
  const validation = validateVlmReceiptRows(extraction.rows);
  const receiptLines = vlmRowsToRuntimeReceiptLines(validation.acceptedRows);
  const [catalogRows, activeAliasRows] = await Promise.all([
    loadManualSeedDemoCatalog(),
    loadActiveAliasCatalog(),
  ]);
  const snapshotDate =
    latestSnapshotDate([...catalogRows, ...activeAliasRows]) ?? currentDate();
  const matcherResult = buildRuntimeScanResponse({
    receiptLines,
    catalogRows,
    activeAliasRows,
    receiptStore: options.receiptStore,
    snapshotDate,
    enableLivePriceComparison: true,
    enableRuntimeCandidateMatching: true,
    runtimeCandidateGuardrailAccepted: true,
    ocrExactCodeRuntimeFeedAccepted: true,
  });
  const matchDiagnostics = matcherResult.scanResponse.matchDiagnostics ?? [];
  const unmatchedProducts = matcherResult.scanResponse.unmatchedProducts ?? [];
  const unmatchedProductsWithDiagnostics =
    attachDiagnosticsToUnmatchedProducts(unmatchedProducts, matchDiagnostics);
  const locatedButNotCheaperRows = unmatchedProductsWithDiagnostics.filter(
    (row) => row.diagnostic?.status === "found_not_cheaper",
  );
  const staleOrNoComparablePriceRows = unmatchedProductsWithDiagnostics.filter(
    (row) => row.diagnostic?.status === "found_stale_or_no_comparable_price",
  );
  const ambiguousConflictRows = unmatchedProductsWithDiagnostics.filter(
    (row) => row.diagnostic?.status === "ambiguous_conflict",
  );
  const noSafeMatchRows = unmatchedProductsWithDiagnostics.filter(
    (row) => row.diagnostic?.status === "no_safe_match",
  );
  const report = {
    artifact: "vlm_receipt_intake_experiment",
    artifact_version: "0.1",
    status: "diagnostic_only_no_db_writes",
    image_ref: imagePath ? path.basename(imagePath) : null,
    model: extraction.model,
    provider: extraction.provider,
    receipt: {
      receipt_type: extraction.receiptType,
      store_name: extraction.storeName,
      warnings: extraction.warnings,
    },
    validation: summarizeVlmValidation(validation),
    matching: {
      cheaper_findings: matcherResult.scanResponse.products.length,
      located_but_not_cheaper: locatedButNotCheaperRows.length,
      stale_or_no_comparable_price: staleOrNoComparablePriceRows.length,
      ambiguous_conflicts: ambiguousConflictRows.length,
      no_safe_match: noSafeMatchRows.length,
      true_unmatched: noSafeMatchRows.length,
      display_suppressed_rows: unmatchedProducts.length,
      reason_counts: countBy(unmatchedProducts, (row) => row.reason),
      diagnostic_reason_counts: countBy(matchDiagnostics, (row) => row.reason),
      match_status_counts: countBy(matchDiagnostics, (row) => row.status),
      capability_flags: matcherResult.capabilityFlags,
      blockers: matcherResult.blockerCodes,
    },
    rows: {
      accepted: validation.acceptedRows,
      rejected: validation.rejectedRows.map((row) => ({
        reason: row.reason,
        row_index: row.row.rowIndex,
        name: row.row.name,
        code: row.row.code ?? null,
        line_total: row.row.lineTotal ?? null,
      })),
      matched_products: matcherResult.scanResponse.products,
      located_but_not_cheaper: locatedButNotCheaperRows,
      stale_or_no_comparable_price: staleOrNoComparablePriceRows,
      ambiguous_conflicts: ambiguousConflictRows,
      no_safe_match: noSafeMatchRows,
      display_suppressed_unmatched_products: unmatchedProductsWithDiagnostics,
      match_diagnostics: matchDiagnostics,
    },
  };

  const output = `${JSON.stringify(report, null, 2)}\n`;
  if (options.outputPath) {
    const outputPath = path.resolve(process.cwd(), options.outputPath);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, output, "utf8");
    console.log(`Wrote VLM receipt intake experiment report to ${outputPath}`);
  } else {
    console.log(output);
  }
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    imagePath: "",
    rowsJsonPath: null,
    outputPath: null,
    model: process.env.OPENAI_VLM_MODEL || DEFAULT_MODEL,
    databaseUrl: process.env.DATABASE_URL || null,
    receiptStore: {
      name: "unknown_receipt_store",
      chain: "unknown",
      city: "unknown",
    },
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--image") {
      options.imagePath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--rows-json") {
      options.rowsJsonPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--out") {
      options.outputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--model") {
      options.model = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--database-url") {
      options.databaseUrl = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--store-name") {
      options.receiptStore.name = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--store-chain") {
      options.receiptStore.chain = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--store-city") {
      options.receiptStore.city = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.imagePath && !options.rowsJsonPath) {
    throw new Error("--image or --rows-json is required.");
  }

  return options;
}

async function loadExtractionRowsJson(
  rowsJsonPath: string,
  model: string,
): Promise<Awaited<ReturnType<typeof extractReceiptRowsWithOpenAiVlm>>> {
  const filePath = path.resolve(process.cwd(), rowsJsonPath);
  const parsed = JSON.parse(await readFile(filePath, "utf8")) as
    | {
        receipt_type?: string | null;
        store_name?: string | null;
        warnings?: string[];
        rows?: unknown[] | { accepted?: unknown[] };
      }
    | unknown[];
  const rows = extractRowsJsonRows(parsed);

  return {
    provider: "openai_responses",
    model,
    receiptType: Array.isArray(parsed) ? null : parsed.receipt_type ?? null,
    storeName: Array.isArray(parsed) ? null : parsed.store_name ?? null,
    rows: rows.map((row, index) => normalizeRowsJsonRow(row, index + 1)),
    warnings: Array.isArray(parsed) ? [] : parsed.warnings ?? [],
  };
}

function extractRowsJsonRows(
  parsed:
    | {
        rows?: unknown[] | { accepted?: unknown[] };
      }
    | unknown[],
): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed.rows)) return parsed.rows;
  if (
    parsed.rows &&
    typeof parsed.rows === "object" &&
    !Array.isArray(parsed.rows) &&
    Array.isArray(parsed.rows.accepted)
  ) {
    return parsed.rows.accepted;
  }
  return [];
}

function normalizeRowsJsonRow(row: unknown, fallbackIndex: number): VlmReceiptRow {
  if (!row || typeof row !== "object") {
    return {
      rowIndex: fallbackIndex,
      name: "",
    };
  }
  const record = row as Record<string, unknown>;
  return {
    rowIndex: numberOrFallback(record.rowIndex ?? record.row_index, fallbackIndex),
    name: stringOrEmpty(record.name ?? record.name_he),
    code: nullableString(record.code),
    quantity: nullableNumber(record.quantity),
    unitPrice: nullableNumber(record.unitPrice ?? record.unit_price),
    lineTotal: nullableNumber(record.lineTotal ?? record.line_total),
    confidence: nullableNumber(record.confidence),
    rawText: nullableString(record.rawText ?? record.raw_text),
    notes: nullableString(record.notes),
  };
}

function loadEnvFile(envPath: string): void {
  let text: string;
  try {
    text = readFileSyncUtf8(envPath);
  } catch {
    return;
  }

  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/u);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;
    process.env[key] = unquoteEnvValue(rawValue);
  }
}

function readFileSyncUtf8(filePath: string): string {
  return readFileSync(filePath, "utf8");
}

function unquoteEnvValue(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("\"") && trimmed.endsWith("\"")) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function latestSnapshotDate(rows: Array<{ snapshotDate: string | null }>) {
  return rows
    .map((row) => row.snapshotDate)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
}

function currentDate() {
  return new Date().toISOString().slice(0, 10);
}

type UnmatchedProduct = NonNullable<ScanResponse["unmatchedProducts"]>[number];

function attachDiagnosticsToUnmatchedProducts(
  unmatchedProducts: UnmatchedProduct[],
  diagnostics: MatchDiagnostic[],
): Array<UnmatchedProduct & { diagnostic: MatchDiagnostic | null }> {
  const diagnosticsByLineId = new Map(
    diagnostics.map((diagnostic) => [diagnostic.lineId, diagnostic]),
  );

  return unmatchedProducts.map((row) => ({
    ...row,
    diagnostic: diagnosticsByLineId.get(row.id) ?? null,
  }));
}

function countBy<T>(rows: T[], keyFn: (row: T) => string): Record<string, number> {
  return rows.reduce<Record<string, number>>((counts, row) => {
    const key = keyFn(row);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function requireNext(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value) throw new Error(`${flag} requires a value.`);
  return value;
}

function stringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function numberOrFallback(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

function printHelp(): void {
  console.log(`Usage:
pnpm --dir web exec tsx experiments/vlm-receipt-intake/run.ts \\
  --image ../receipts/example.jpg \\
  --out ../docs/data/vlm-receipt-intake-example.json

Options:
  --image PATH          Receipt image path. Required unless --rows-json is used.
  --rows-json PATH      Pre-extracted rows JSON; skips the VLM call.
  --out PATH            JSON report output path. Defaults to stdout.
  --model MODEL         OpenAI vision model. Defaults to OPENAI_VLM_MODEL or ${DEFAULT_MODEL}.
  --database-url URL    Database URL. Defaults to DATABASE_URL or local E2E DB.
  --store-name NAME     Receipt store label for matcher context.
  --store-chain CHAIN   Receipt chain label for matcher context.
  --store-city CITY     Receipt city label for matcher context.

This experiment is diagnostic-only. It writes no database rows and does not change /api/scan.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
