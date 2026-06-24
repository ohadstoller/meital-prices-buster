import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  buildCanonicalIdentityDiagnosticReport,
  buildCanonicalIdentityIndex,
  type CanonicalIdentityCatalogRow,
  type CanonicalIdentityReceiptLine,
} from "../../src/lib/product-identity/canonical-identity-index";
import {
  DEFAULT_DIAGNOSTIC_CHAIN_CODES,
  DEFAULT_LOCAL_DIAGNOSTIC_DATABASE_URL,
} from "./diagnostic-config";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

interface PgClientConfig {
  connectionString: string;
  ssl?: false | { ca?: string; rejectUnauthorized: boolean };
}

interface PgQueryResult<Row> {
  rows: Row[];
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<PgQueryResult<Row>>;
}

interface CliOptions {
  databaseUrl: string | null;
  inputPath: string;
  outputPath: string | null;
  scope: "accepted" | "no_safe_match";
}

interface CliReport {
  artifact: "canonical_identity_index_diagnostic_cli";
  artifact_version: "0.1";
  generated_at: string;
  input_refs: {
    source_report_ref: string;
  };
  report: ReturnType<typeof buildCanonicalIdentityDiagnosticReport>;
}

const WEB_ROOT = process.cwd();
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_CHAIN_CODES = [...DEFAULT_DIAGNOSTIC_CHAIN_CODES];

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const databaseUrl =
    options.databaseUrl ?? process.env.DATABASE_URL ?? DEFAULT_LOCAL_DIAGNOSTIC_DATABASE_URL;
  const inputPath = path.resolve(WEB_ROOT, options.inputPath);
  const input = loadJson(inputPath);
  const receiptLines = extractReceiptLines(input, options.scope);
  const client = new Client(buildPgClientConfig(databaseUrl));

  await client.connect();
  try {
    const catalogRows = await loadCatalogRows(client);
    const index = buildCanonicalIdentityIndex(catalogRows);
    const report: CliReport = {
      artifact: "canonical_identity_index_diagnostic_cli",
      artifact_version: "0.1",
      generated_at: new Date().toISOString(),
      input_refs: {
        source_report_ref: repoRelativeOrSanitized(inputPath),
      },
      report: buildCanonicalIdentityDiagnosticReport({
        artifactRef: repoRelativeOrSanitized(inputPath),
        catalogRowCount: catalogRows.length,
        index,
        receiptLines,
      }),
    };
    const json = `${JSON.stringify(report, null, 2)}\n`;

    if (options.outputPath) {
      const outputPath = path.resolve(WEB_ROOT, options.outputPath);
      mkdirSync(path.dirname(outputPath), { recursive: true });
      writeFileSync(outputPath, json, "utf8");
      process.stdout.write(
        `Wrote canonical identity index diagnostic report to ${outputPath}\n`,
      );
      return;
    }

    process.stdout.write(json);
  } finally {
    await client.end();
  }
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    databaseUrl: process.env.DATABASE_URL ?? null,
    inputPath: "",
    outputPath: null,
    scope: "accepted",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--input") {
      options.inputPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--out") {
      options.outputPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--scope") {
      options.scope = parseScope(requireNextArg(argv, index, arg));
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

  if (!options.inputPath) {
    throw new Error("--input is required.");
  }

  return options;
}

async function loadCatalogRows(client: PgClient): Promise<CanonicalIdentityCatalogRow[]> {
  const result = await client.query<{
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
  input: unknown,
  scope: CliOptions["scope"],
): CanonicalIdentityReceiptLine[] {
  const rows = extractRowsArray(input, scope);
  return rows.map((row, index) => {
    const record = isRecord(row) ? row : {};
    const rowIndex = integerOrFallback(record.rowIndex ?? record.row_index, index + 1);
    return {
      id: stringOrFallback(
        record.id,
        `vlm_row_${String(rowIndex).padStart(3, "0")}`,
      ),
      rawName: stringOrFallback(record.name ?? record.rawName, ""),
      itemCode: nullableString(record.code ?? record.receiptCode ?? record.barcode),
    };
  });
}

function extractRowsArray(input: unknown, scope: CliOptions["scope"]): unknown[] {
  if (Array.isArray(input)) return input;
  if (!isRecord(input)) return [];
  if (Array.isArray(input.rows)) return input.rows;
  if (!isRecord(input.rows)) return [];

  if (scope === "accepted" && Array.isArray(input.rows.accepted)) {
    return input.rows.accepted;
  }
  if (scope === "no_safe_match" && Array.isArray(input.rows.no_safe_match)) {
    return input.rows.no_safe_match;
  }
  return [];
}

function buildPgClientConfig(connectionString: string): PgClientConfig {
  const config: PgClientConfig = { connectionString };
  if (/sslmode=require/u.test(connectionString)) {
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

function parseScope(value: string): CliOptions["scope"] {
  if (value === "accepted" || value === "no_safe_match") return value;
  throw new Error("--scope must be accepted or no_safe_match.");
}

function loadJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, filePath);
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
    return relative;
  }
  return path.basename(filePath);
}

function parseNullableNumber(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integerOrFallback(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

function stringOrFallback(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function printHelp() {
  process.stdout.write(`Canonical identity index diagnostic report

Usage:
  pnpm --dir web identity:canonical-identity-index -- --format=json

Options:
  --input <path>         VLM structured intake report JSON. Required.
  --scope <scope>        accepted or no_safe_match. Defaults to accepted.
  --database-url <url>   Postgres URL. Defaults to DATABASE_URL or local E2E DB.
  --out <path>           Write report JSON.
  --format json          Accepted for script consistency.

This report is read-only. It writes no DB rows, activates no aliases, and does
not enable broad fuzzy matching or customer-facing VLM claims.
`);
}

main().catch((error) => {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
});
