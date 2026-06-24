import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { queryDatabase } from "@/lib/server/db";

import {
  buildCanonicalIdentityIndex,
  matchCanonicalIdentity,
  summarizeCanonicalIdentityExperiment,
  type CanonicalIdentityCatalogRow,
  type CanonicalIdentityReceiptLine,
} from "./lib/canonical-identity-index";

interface CliOptions {
  inputPath: string;
  outputPath: string | null;
  databaseUrl: string | null;
  scope: "no_safe_match" | "accepted";
}

const DEFAULT_LOCAL_DATABASE_URL = "postgresql:///meital_runtime_candidate_e2e_20260619_2008";
const DEFAULT_INPUT =
  "experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json";
const DEFAULT_CHAIN_CODES = ["7290027600007", "7290058140886"];

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.databaseUrl) {
    process.env.DATABASE_URL = options.databaseUrl;
  } else if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = DEFAULT_LOCAL_DATABASE_URL;
  }

  const inputPath = path.resolve(process.cwd(), options.inputPath);
  const sourceReport = JSON.parse(await readFile(inputPath, "utf8")) as Record<
    string,
    unknown
  >;
  const receiptLines = extractReceiptLines(sourceReport, options.scope);
  const catalogRows = await loadCanonicalIdentityCatalogRows();
  const index = buildCanonicalIdentityIndex(catalogRows);
  const summary = summarizeCanonicalIdentityExperiment(receiptLines, index);
  const matches = receiptLines.map((line) => matchCanonicalIdentity(line, index));
  const report = {
    artifact: "canonical_identity_index_experiment",
    artifact_version: "0.1",
    status: "diagnostic_only_no_db_writes",
    source_report: path.basename(inputPath),
    input_scope: options.scope,
    catalog: {
      source_rows: catalogRows.length,
      aliases_indexed: index.aliases.length,
      token_keys: index.aliasesByToken.size,
      exact_code_keys: index.aliasesByExactCode.size,
      code_suffix_keys: index.aliasesByCodeSuffix.size,
    },
    baseline_matching:
      typeof sourceReport.matching === "object" && sourceReport.matching !== null
        ? sourceReport.matching
        : null,
    summary: {
      receiptRows: summary.receiptRows,
      candidateFoundRows: summary.candidateFoundRows,
      activeRuntimeSafeRows: summary.activeRuntimeSafeRows,
      needsReviewRows: summary.needsReviewRows,
      blockedRows: summary.blockedRows,
      noCandidateRows: summary.noCandidateRows,
      statusCounts: summary.statusCounts,
      blockerCounts: summary.blockerCounts,
    },
    rows: {
      active_runtime_safe: summarizeMatches(matches, "active_runtime_safe"),
      needs_review: summarizeMatches(matches, "needs_review"),
      blocked: summarizeMatches(matches, "blocked"),
      no_candidate: summarizeMatches(matches, "no_candidate"),
    },
  };
  const output = `${JSON.stringify(report, null, 2)}\n`;

  if (options.outputPath) {
    const outputPath = path.resolve(process.cwd(), options.outputPath);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, output, "utf8");
    console.log(`Wrote canonical identity index experiment report to ${outputPath}`);
    return;
  }

  console.log(output);
}

async function loadCanonicalIdentityCatalogRows(): Promise<
  CanonicalIdentityCatalogRow[]
> {
  const result = await queryDatabase<{
    source_product_id: string;
    source_item_code: string | null;
    source_item_name: string;
    barcode_kind: string | null;
    canonical_product_id: string;
    canonical_name: string;
    brand: string | null;
    manufacturer_name: string | null;
    quantity_value: string | null;
    quantity_unit: string | null;
    pack_count: number | null;
  }>(
    `
      SELECT
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.source_item_name,
        sp.barcode_kind,
        cp.id::text AS canonical_product_id,
        cp.canonical_name,
        sp.brand,
        sp.manufacturer_name,
        sp.quantity_value::text AS quantity_value,
        sp.quantity_unit,
        sp.pack_count
      FROM source_products sp
      JOIN chains ON chains.id = sp.chain_id
      JOIN product_aliases pa
        ON pa.normalized_alias = sp.source_item_code
       AND pa.alias_type = 'barcode'
       AND pa.alias_creation_method = 'barcode_global'
       AND pa.active = false
       AND pa.source_product_id IS NULL
      JOIN canonical_products cp ON cp.id = pa.canonical_product_id
      WHERE chains.chain_code = ANY($1::text[])
      ORDER BY cp.canonical_name ASC, sp.source_item_name ASC
    `,
    [DEFAULT_CHAIN_CODES],
  );

  return result.rows.map((row) => ({
    sourceProductId: row.source_product_id,
    sourceItemCode: row.source_item_code,
    sourceItemName: row.source_item_name,
    barcodeKind: row.barcode_kind,
    canonicalProductId: row.canonical_product_id,
    canonicalName: row.canonical_name,
    brand: row.brand,
    manufacturerName: row.manufacturer_name,
    quantityValue: parseNullableNumber(row.quantity_value),
    quantityUnit: row.quantity_unit,
    packCount: row.pack_count,
  }));
}

function extractReceiptLines(
  sourceReport: Record<string, unknown>,
  scope: CliOptions["scope"],
): CanonicalIdentityReceiptLine[] {
  const rowsValue =
    getNestedArray(sourceReport, ["rows", scope]) ??
    (scope === "no_safe_match"
      ? getNestedArray(sourceReport, ["rows", "unmatched_products"])
      : null);

  return (rowsValue ?? []).map((row, index) => {
    const record = isRecord(row) ? row : {};
    return {
      id: stringOrFallback(record.id, `receipt_row_${String(index + 1).padStart(3, "0")}`),
      rawName: stringOrFallback(record.name, ""),
      itemCode: nullableString(record.barcode ?? record.code),
    };
  });
}

function summarizeMatches(
  matches: ReturnType<typeof matchCanonicalIdentity>[],
  status: ReturnType<typeof matchCanonicalIdentity>["status"],
) {
  return matches
    .filter((match) => match.status === status)
    .map((match) => ({
      lineId: match.lineId,
      rawName: match.rawName,
      itemCode: match.itemCode,
      blockers: match.blockers,
      selected: match.selected
        ? {
            canonicalProductId: match.selected.canonicalProductId,
            canonicalName: match.selected.canonicalName,
            sourceProductId: match.selected.sourceProductId,
            sourceItemCode: match.selected.sourceItemCode,
            sourceItemName: match.selected.sourceItemName,
            alias: match.selected.alias,
            score: match.selected.score,
            evidenceKinds: match.selected.evidenceKinds,
            tokenContainment: match.selected.tokenContainment,
            tokenJaccard: match.selected.tokenJaccard,
          }
        : null,
      candidates: match.candidates.slice(0, 3).map((candidate) => ({
        canonicalProductId: candidate.canonicalProductId,
        canonicalName: candidate.canonicalName,
        sourceItemCode: candidate.sourceItemCode,
        sourceItemName: candidate.sourceItemName,
        score: candidate.score,
        blockers: candidate.blockers,
        evidenceKinds: candidate.evidenceKinds,
      })),
    }));
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    inputPath: DEFAULT_INPUT,
    outputPath: null,
    databaseUrl: process.env.DATABASE_URL ?? null,
    scope: "no_safe_match",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--input") {
      options.inputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--out") {
      options.outputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--database-url") {
      options.databaseUrl = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--scope") {
      options.scope = parseScope(requireNext(argv, ++index, arg));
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

function parseScope(value: string): CliOptions["scope"] {
  if (value === "no_safe_match" || value === "accepted") return value;
  throw new Error("--scope must be no_safe_match or accepted.");
}

function getNestedArray(
  record: Record<string, unknown>,
  pathParts: string[],
): unknown[] | null {
  let cursor: unknown = record;
  for (const part of pathParts) {
    if (!isRecord(cursor)) return null;
    cursor = cursor[part];
  }
  return Array.isArray(cursor) ? cursor : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringOrFallback(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function parseNullableNumber(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function requireNext(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value) throw new Error(`${flag} requires a value.`);
  return value;
}

function printHelp(): void {
  console.log(`Usage:
pnpm --dir web exec tsx experiments/canonical-identity-index/run.ts \\
  --input experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json \\
  --out experiments/canonical-identity-index/output/shufersal-online-85900705011-page1.json

Options:
  --input PATH        VLM receipt-intake experiment report. Defaults to the Shufersal side report.
  --out PATH          JSON report output path. Defaults to stdout.
  --database-url URL  Database URL. Defaults to DATABASE_URL or local E2E DB.
  --scope SCOPE       no_safe_match or accepted. Defaults to no_safe_match.

This experiment is diagnostic-only. It writes no database rows and does not change /api/scan.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
