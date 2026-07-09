#!/usr/bin/env tsx
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { GeneratedInsightImportableRow } from "../../src/lib/product-insights/insight-candidate-review";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_SOURCE_JSONL = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-expanded-2026-07-09/approved-canonical-importable-rows.jsonl",
);
const POINTER_SOURCE_KEY_PREFIX = "generated:v1:exact_product:";
const POINTER_COPY_TEMPLATE_HASH = "pointer_approved_copy_v1";
const BACKUP_TABLE_NAME = "insights_backup_before_pointer_52_import_20260709";
const UPSERT_BATCH_SIZE = 500;

interface PgClientConfig {
  connectionString: string;
  ssl?: {
    ca?: string;
    rejectUnauthorized: boolean;
  };
}

interface QueryResult<Row = Record<string, unknown>> {
  rowCount: number | null;
  rows: Row[];
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<Row>>;
}

interface CliOptions {
  allowNonLocalDb: boolean;
  databaseUrl: string | null;
  deactivateStale: boolean;
  format: "json";
  reportDetail: "summary" | "full";
  sourceJsonl: string;
  verifyOnly: boolean;
  write: boolean;
}

interface BlockedPointerImportRow {
  lineNumber: number;
  source_key: string | null;
  product_name: string | null;
  reasons: string[];
}

interface PersistedInsightRow {
  source_key: string;
  canonical_product_id: string | null;
  product_barcode: string | null;
  product_name: string;
  normalized_product_name: string;
  category: string;
  insight_text: string;
  reason_category: string | null;
  active: boolean;
  match_scope: string;
  metadata: Record<string, unknown> | null;
}

interface ImportReport {
  acceptedRows: GeneratedInsightImportableRow[];
  artifactKind: "generated_pointer_insight_import_report";
  blockedRows: BlockedPointerImportRow[];
  capabilityFlags: {
    customerFacingPriceClaimsWritten: false;
    fuzzyPriceMatchingEnabled: false;
    storePricesWritten: false;
  };
  counts: {
    acceptedRows: number;
    blockedRows: number;
    exactCanonicalRows: number;
    sourceRows: number;
    deactivatedStaleRows: number;
    writtenRows: number;
  };
  mode: "dry-run" | "write" | "verify-only";
  persisted?: {
    activePointerRows: number;
    missingActiveSourceKeyCount: number;
    staleActiveSourceKeyCount: number;
    activeOverlappingCanonicalRowCount: number;
    mismatchedRowCount: number;
    missingActiveSourceKeys: string[];
    staleActiveSourceKeys: string[];
    activeOverlappingCanonicalRows: Array<{
      id: string;
      source_key: string | null;
      canonical_product_id: string | null;
      product_name: string | null;
    }>;
    mismatchedRows: Array<{ source_key: string; fields: string[] }>;
  };
  source: {
    sourceJsonl: string;
    sourceKeyPrefix: typeof POINTER_SOURCE_KEY_PREFIX;
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceRows = await readImportRows(options.sourceJsonl);
  const report = buildReport(sourceRows, options);

  if (options.write) {
    assertSafeWrite(report, options);
    const client = createClient(options);
    await client.connect();
    try {
      await client.query("BEGIN");
      await createBackupTable(client);
      await upsertInsights(client, report.acceptedRows);
      if (options.deactivateStale) {
        report.counts.deactivatedStaleRows = await deactivateStaleRows(
          client,
          report.acceptedRows,
        );
      }
      await client.query("COMMIT");
      report.mode = "write";
      report.counts.writtenRows = report.acceptedRows.length;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      await client.end();
    }
  }

  if (options.verifyOnly) {
    const client = createClient(options);
    await client.connect();
    try {
      report.mode = "verify-only";
      report.persisted = await verifyPersistedRows(client, report.acceptedRows);
    } finally {
      await client.end();
    }
  }

  process.stdout.write(`${JSON.stringify(outputReport(report, options), null, 2)}\n`);
}

async function readImportRows(
  sourceJsonl: string,
): Promise<Array<{ lineNumber: number; row: GeneratedInsightImportableRow }>> {
  const text = await readFile(sourceJsonl, "utf8");
  return text
    .split(/\n/u)
    .map((line, index) => ({ line, lineNumber: index + 1 }))
    .filter(({ line }) => line.trim().length > 0)
    .map(({ line, lineNumber }) => ({
      lineNumber,
      row: JSON.parse(line) as GeneratedInsightImportableRow,
    }));
}

function buildReport(
  sourceRows: Array<{ lineNumber: number; row: GeneratedInsightImportableRow }>,
  options: CliOptions,
): ImportReport {
  const acceptedRows: GeneratedInsightImportableRow[] = [];
  const blockedRows: BlockedPointerImportRow[] = [];
  const seenSourceKeys = new Set<string>();

  for (const { lineNumber, row } of sourceRows) {
    const reasons = pointerImportBlockReasons(row);
    if (row.source_key && seenSourceKeys.has(row.source_key)) {
      reasons.push("duplicate_source_key");
    }
    if (row.source_key) seenSourceKeys.add(row.source_key);

    if (reasons.length > 0) {
      blockedRows.push({
        lineNumber,
        product_name: typeof row.product_name === "string" ? row.product_name : null,
        reasons: Array.from(new Set(reasons)),
        source_key: typeof row.source_key === "string" ? row.source_key : null,
      });
      continue;
    }

    acceptedRows.push(row);
  }

  return {
    acceptedRows,
    artifactKind: "generated_pointer_insight_import_report",
    blockedRows,
    capabilityFlags: {
      customerFacingPriceClaimsWritten: false,
      fuzzyPriceMatchingEnabled: false,
      storePricesWritten: false,
    },
    counts: {
      acceptedRows: acceptedRows.length,
      blockedRows: blockedRows.length,
      exactCanonicalRows: acceptedRows.filter((row) => row.canonical_product_id).length,
      sourceRows: sourceRows.length,
      deactivatedStaleRows: 0,
      writtenRows: 0,
    },
    mode: options.write ? "write" : options.verifyOnly ? "verify-only" : "dry-run",
    source: {
      sourceJsonl: options.sourceJsonl,
      sourceKeyPrefix: POINTER_SOURCE_KEY_PREFIX,
    },
  };
}

function pointerImportBlockReasons(row: GeneratedInsightImportableRow): string[] {
  const reasons: string[] = [];
  if (!isNonEmptyText(row.source_key)) reasons.push("missing_source_key");
  if (!String(row.source_key ?? "").startsWith(POINTER_SOURCE_KEY_PREFIX)) {
    reasons.push("non_pointer_source_key");
  }
  if (!String(row.source_key ?? "").endsWith(POINTER_COPY_TEMPLATE_HASH)) {
    reasons.push("unexpected_copy_template_hash");
  }
  if (!isNonEmptyText(row.canonical_product_id)) {
    reasons.push("missing_canonical_product_id");
  }
  if (row.product_barcode !== null) reasons.push("unexpected_product_barcode");
  if (!isNonEmptyText(row.product_name)) reasons.push("missing_product_name");
  if (!isNonEmptyText(row.normalized_product_name)) {
    reasons.push("missing_normalized_product_name");
  }
  if (!isNonEmptyText(row.category)) reasons.push("missing_category");
  if (!isNonEmptyText(row.insight_text)) reasons.push("missing_insight_text");
  if (!isNonEmptyText(row.reason_category)) reasons.push("missing_reason_category");
  if (row.active !== true) reasons.push("inactive_row");
  if (row.match_scope !== "exact_only") reasons.push("non_exact_match_scope");
  if (!row.metadata || typeof row.metadata !== "object") reasons.push("missing_metadata");
  if ((row.metadata as Record<string, unknown> | undefined)?.scopeType !== "exact_product") {
    reasons.push("non_exact_product_scope");
  }
  return reasons;
}

async function createBackupTable(client: PgClient) {
  await client.query(
    `CREATE TABLE IF NOT EXISTS ${quoteIdentifier(BACKUP_TABLE_NAME)} AS TABLE insights WITH DATA`,
  );
}

async function upsertInsights(
  client: PgClient,
  rows: GeneratedInsightImportableRow[],
) {
  for (const batch of chunkRows(rows, UPSERT_BATCH_SIZE)) {
    await client.query(
      `
        WITH source_rows AS (
          SELECT *
          FROM jsonb_to_recordset($1::jsonb) AS row(
            source_key text,
            canonical_product_id bigint,
            product_barcode text,
            product_name text,
            normalized_product_name text,
            category text,
            insight_text text,
            reason_category text,
            active boolean,
            match_scope text,
            metadata jsonb
          )
        )
        INSERT INTO insights
          (
            source_key,
            canonical_product_id,
            product_barcode,
            product_name,
            normalized_product_name,
            category,
            insight_text,
            reason_category,
            active,
            match_scope,
            metadata,
            updated_at
          )
        SELECT
          source_key,
          canonical_product_id,
          product_barcode,
          product_name,
          normalized_product_name,
          category,
          insight_text,
          reason_category,
          active,
          match_scope,
          metadata,
          now()
        FROM source_rows
        ON CONFLICT (source_key) WHERE source_key IS NOT NULL
        DO UPDATE SET
          canonical_product_id = EXCLUDED.canonical_product_id,
          product_barcode = EXCLUDED.product_barcode,
          product_name = EXCLUDED.product_name,
          normalized_product_name = EXCLUDED.normalized_product_name,
          category = EXCLUDED.category,
          insight_text = EXCLUDED.insight_text,
          reason_category = EXCLUDED.reason_category,
          active = EXCLUDED.active,
          match_scope = EXCLUDED.match_scope,
          metadata = EXCLUDED.metadata,
          updated_at = now()
      `,
      [JSON.stringify(batch)],
    );
  }
}

function chunkRows<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}

async function deactivateStaleRows(
  client: PgClient,
  rows: GeneratedInsightImportableRow[],
): Promise<number> {
  const sourceKeys = rows.map((row) => row.source_key);
  const result = await client.query(
    `
      UPDATE insights
      SET
        active = false,
        metadata = metadata || jsonb_build_object(
          'deactivatedBy', 'import-generated-pointer-insights',
          'deactivatedReason', 'missing_from_current_generated_pointer_packet',
          'deactivatedAt', now()::text
        ),
        updated_at = now()
      WHERE source_key LIKE 'generated:v1:exact_product:%'
        AND source_key LIKE '%' || $2::text
        AND active = true
        AND NOT (source_key = ANY($1::text[]))
    `,
    [sourceKeys, POINTER_COPY_TEMPLATE_HASH],
  );
  return result.rowCount ?? 0;
}

async function verifyPersistedRows(
  client: PgClient,
  expectedRows: GeneratedInsightImportableRow[],
): Promise<NonNullable<ImportReport["persisted"]>> {
  const expectedSourceKeys = expectedRows.map((row) => row.source_key);
  const expectedCanonicalProductIds = Array.from(
    new Set(
      expectedRows
        .map((row) => row.canonical_product_id)
        .filter(isNonEmptyText),
    ),
  );
  const expectedSourceKeySet = new Set(expectedSourceKeys);
  const [persisted, overlappingRows] = await Promise.all([
    client.query<PersistedInsightRow>(
      `
        SELECT
          source_key,
          canonical_product_id::text AS canonical_product_id,
          product_barcode,
          product_name,
          normalized_product_name,
          category,
          insight_text,
          reason_category,
          active,
          match_scope,
          metadata
        FROM insights
        WHERE source_key LIKE 'generated:v1:exact_product:%'
          AND source_key LIKE '%' || $1::text
        ORDER BY source_key ASC
      `,
      [POINTER_COPY_TEMPLATE_HASH],
    ),
    expectedCanonicalProductIds.length > 0
      ? client.query<{
          id: string;
          source_key: string | null;
          canonical_product_id: string | null;
          product_name: string | null;
        }>(
            `
              SELECT
                id::text,
                source_key,
                canonical_product_id::text,
                product_name
              FROM insights
              WHERE active = true
                AND canonical_product_id = ANY($1::bigint[])
                AND NOT (
                  COALESCE(source_key, '') LIKE 'generated:v1:exact_product:%'
                  AND COALESCE(source_key, '') LIKE '%' || $2::text
                )
              ORDER BY canonical_product_id::text, source_key NULLS LAST, id
            `,
            [expectedCanonicalProductIds, POINTER_COPY_TEMPLATE_HASH],
          )
      : Promise.resolve({ rowCount: 0, rows: [] }),
  ]);
  const persistedRows = persisted.rows.filter(
    (row) => typeof row.source_key === "string",
  );
  const activeRows = persistedRows.filter((row) => row.active === true);
  const activeSourceKeys = activeRows.map((row) => row.source_key);
  const activeSourceKeySet = new Set(activeSourceKeys);
  const persistedRowsBySourceKey = new Map(
    persistedRows.map((row) => [row.source_key, row]),
  );
  const missingActiveSourceKeys = expectedSourceKeys.filter(
    (sourceKey) => !activeSourceKeySet.has(sourceKey),
  );
  const staleActiveSourceKeys = activeSourceKeys.filter(
    (sourceKey) => !expectedSourceKeySet.has(sourceKey),
  );
  const mismatchedRows = comparePersistedRows(
    expectedRows,
    persistedRowsBySourceKey,
  );

  return {
    activePointerRows: activeRows.length,
    activeOverlappingCanonicalRowCount: overlappingRows.rows.length,
    activeOverlappingCanonicalRows: overlappingRows.rows,
    mismatchedRowCount: mismatchedRows.length,
    mismatchedRows,
    missingActiveSourceKeyCount: missingActiveSourceKeys.length,
    missingActiveSourceKeys,
    staleActiveSourceKeyCount: staleActiveSourceKeys.length,
    staleActiveSourceKeys,
  };
}

function comparePersistedRows(
  expectedRows: GeneratedInsightImportableRow[],
  persistedRowsBySourceKey: Map<string, PersistedInsightRow>,
): Array<{ source_key: string; fields: string[] }> {
  const mismatches: Array<{ source_key: string; fields: string[] }> = [];

  for (const expectedRow of expectedRows) {
    const persistedRow = persistedRowsBySourceKey.get(expectedRow.source_key);
    if (!persistedRow) {
      mismatches.push({
        fields: ["missing_row"],
        source_key: expectedRow.source_key,
      });
      continue;
    }

    const expected = persistedComparableRow(expectedRow);
    const persisted = persistedComparableRow(persistedRow);
    const fields = Object.keys(expected).filter(
      (field) =>
        !sameComparableValue(
          expected[field as keyof typeof expected],
          persisted[field as keyof typeof persisted],
        ),
    );
    if (fields.length > 0) {
      mismatches.push({
        fields,
        source_key: expectedRow.source_key,
      });
    }
  }

  return mismatches;
}

function persistedComparableRow(
  row: GeneratedInsightImportableRow | PersistedInsightRow,
) {
  return {
    active: row.active === true,
    canonical_product_id: row.canonical_product_id ?? null,
    category: row.category,
    insight_text: row.insight_text,
    match_scope: row.match_scope,
    metadata: row.metadata ?? {},
    normalized_product_name: row.normalized_product_name,
    product_barcode: row.product_barcode ?? null,
    product_name: row.product_name,
    reason_category: row.reason_category ?? null,
  };
}

function outputReport(report: ImportReport, options: CliOptions): ImportReport {
  if (options.reportDetail === "full") return report;
  return {
    ...report,
    acceptedRows: [],
    blockedRows: [],
  };
}

function assertSafeWrite(report: ImportReport, options: CliOptions) {
  if (!options.write) return;
  databaseUrl(options);
  if (report.blockedRows.length > 0) {
    throw new Error(
      `Refusing to write generated pointer insights with ${report.blockedRows.length} blocked rows.`,
    );
  }
  if (report.acceptedRows.length === 0) {
    throw new Error("Refusing to write an empty generated pointer insight import.");
  }
}

function createClient(options: CliOptions): PgClient {
  return new Client({
    connectionString: databaseUrl(options),
    ssl: pgSslConfig(),
  });
}

function databaseUrl(options: CliOptions): string {
  const url = options.databaseUrl;
  if (!url) {
    throw new Error(
      "Pass --database-url or set DATABASE_URL before writing or verifying.",
    );
  }
  assertPostgresDatabaseUrl(url);
  if (!options.allowNonLocalDb) assertLocalDatabaseUrl(url);
  return url;
}

function assertPostgresDatabaseUrl(value: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("--database-url must be a valid postgres connection string.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("--database-url must use postgres:// or postgresql://.");
  }
  return parsed;
}

function assertLocalDatabaseUrl(value: string) {
  const parsed = assertPostgresDatabaseUrl(value);
  const localHosts = new Set(["", "localhost", "127.0.0.1", "::1", "[::1]"]);
  if (!localHosts.has(parsed.hostname)) {
    throw new Error(
      "Refusing to import generated pointer insights into a non-local database. Pass --allow-non-local-db for an intentional production publish.",
    );
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//u, ""));
  if (!databaseName) throw new Error("--database-url must include a database name.");
  if (/(?:prod|production|railway)/iu.test(databaseName)) {
    throw new Error("Refusing to import into a production-like database name.");
  }
  if (!/(^|_)(?:local|test)(?:_|$)/iu.test(databaseName)) {
    throw new Error("Refusing to import unless the DB name contains _local_ or _test_.");
  }
}

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) return undefined;

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    allowNonLocalDb: false,
    databaseUrl: process.env.DATABASE_URL ?? null,
    deactivateStale: false,
    format: "json",
    reportDetail: "summary",
    sourceJsonl: DEFAULT_SOURCE_JSONL,
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      continue;
    } else if (arg === "--allow-non-local-db") {
      options.allowNonLocalDb = true;
    } else if (arg === "--database-url") {
      options.databaseUrl = requireValue(argv, index, arg);
      index += 1;
    } else if (arg === "--source-jsonl") {
      options.sourceJsonl = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--report-detail") {
      const reportDetail = requireValue(argv, index, arg);
      if (reportDetail !== "summary" && reportDetail !== "full") {
        throw new Error("--report-detail must be summary or full.");
      }
      options.reportDetail = reportDetail;
      index += 1;
    } else if (arg === "--format") {
      const format = requireValue(argv, index, arg);
      if (format !== "json") throw new Error("Only --format json is supported.");
      options.format = format;
      index += 1;
    } else if (arg === "--write") {
      options.write = true;
    } else if (arg === "--deactivate-stale") {
      options.deactivateStale = true;
    } else if (arg === "--verify-only") {
      options.verifyOnly = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.write && options.verifyOnly) {
    throw new Error("Use either --write or --verify-only, not both.");
  }
  if (options.deactivateStale && !options.write) {
    throw new Error("--deactivate-stale is only valid with --write.");
  }

  return options;
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function quoteIdentifier(value: string): string {
  return `"${value.replace(/"/gu, '""')}"`;
}

function sameComparableValue(left: unknown, right: unknown): boolean {
  if (isJsonObject(left) || isJsonObject(right)) {
    return stableJson(left ?? {}) === stableJson(right ?? {});
  }
  return left === right;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (!isJsonObject(value)) {
    return JSON.stringify(value);
  }
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
    .join(",")}}`;
}

function printHelp() {
  process.stdout.write(`Generated pointer insight importer

Usage:
  pnpm insights:import:pointers -- --database-url postgresql:///meital_combined_top10_local_20260629 --source-jsonl docs/data/insight-pointer-expanded-2026-07-08/approved-canonical-importable-rows.jsonl --write

Options:
  --database-url <url>      Operational catalog database URL. Defaults to DATABASE_URL.
  --source-jsonl <path>     Approved canonical importable rows JSONL.
  --write                   Upsert generated exact canonical pointer insights.
  --deactivate-stale        Deactivate generated pointer rows missing from the JSONL source.
  --verify-only             Verify persisted rows against the JSONL source.
  --allow-non-local-db      Allow an intentional Railway/production DB write or verify.
  --report-detail <mode>    summary or full.
  --format json             Emit JSON report to stdout.
`);
}

main().catch((error: unknown) => {
  process.stderr.write(
    error instanceof Error
      ? `${process.env.DEBUG_STACK ? (error.stack ?? error.message) : error.message}\n`
      : `${error}\n`,
  );
  process.exitCode = 1;
});
