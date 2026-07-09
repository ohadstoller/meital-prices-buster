#!/usr/bin/env tsx
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildGeneratedInsightImportDryRun } from "../../src/lib/product-insights/insight-candidate-review";
import type { InsightCatalogEvidenceRow } from "../../src/lib/product-insights/insight-candidate-generator";
import {
  INSIGHT_POINTER_PROOF_SPECS,
  buildApprovedCanonicalPointerInsightCandidates,
  buildInsightPointerProof,
  type InsightPointerCanonicalActivationReport,
  type InsightPointerProofReport,
} from "../../src/lib/product-insights/insight-pointer-proof";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_DATABASE_URL = "postgresql:///meital_combined_top10_local_20260629";
const DEFAULT_OUTPUT_DIR = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-expanded-2026-07-09",
);
const READ_ONLY_GUARD = "BEGIN READ ONLY";
const POINTER_COPY_REVIEWER = "user_supplied_pointer_copy";
const DEFAULT_COMMAND_ARGS =
  "--database-url postgresql:///meital_combined_top10_local_20260629 --output-dir docs/data/insight-pointer-expanded-2026-07-09 --no-anchor-limit --example-limit 12 --format json";

interface PgClientConfig {
  connectionString: string;
  ssl?: {
    ca?: string;
    rejectUnauthorized: boolean;
  };
}

interface QueryResult<Row = Record<string, unknown>> {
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
  databaseUrl: string;
  databaseUrlSource: "default" | "cli" | "env";
  exampleLimit: number;
  format: "json";
  outputDir: string;
  perPointerLimit: number | null;
}

interface InsightPointerProofArtifactMetadata {
  commandArgs: string[];
  databaseName: string | null;
  databaseUrlRedacted: string;
  databaseUrlSource: "default" | "cli" | "env";
  generatedAt: string;
  mode: "read_only_pointer_proof";
  readOnlyGuard: typeof READ_ONLY_GUARD;
}

interface CatalogEvidenceDbRow {
  barcode_kind: string | null;
  brand: string | null;
  canonical_name: string | null;
  canonical_product_id: string | null;
  category: string | null;
  chain_count: string | number | null;
  latest_snapshot_date: string | null;
  manufacturer_name: string | null;
  max_price: string | number | null;
  min_price: string | number | null;
  normalized_name: string | null;
  price_row_count: string | number | null;
  source_item_code: string | null;
  source_item_name: string | null;
  source_product_id: string;
  store_count: string | number | null;
}

async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);
  const metadata = buildArtifactMetadata(options, args);
  const client = new Client({
    connectionString: options.databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();

  let readOnlyTransactionOpen = false;
  try {
    await client.query(READ_ONLY_GUARD);
    readOnlyTransactionOpen = true;

    const catalogEvidence = await queryOperationalCatalogEvidence(client);
    await client.query("COMMIT");
    readOnlyTransactionOpen = false;

    const report = buildInsightPointerProof({
      catalogEvidence,
      exampleLimit: options.exampleLimit,
      generatedAt: metadata.generatedAt,
      perPointerLimit: options.perPointerLimit,
      pointerSpecs: INSIGHT_POINTER_PROOF_SPECS,
      source: {
        databaseName: metadata.databaseName,
        databaseUrlRedacted: metadata.databaseUrlRedacted,
        readOnlyGuard: metadata.readOnlyGuard,
      },
    });
    const dryRun = buildGeneratedInsightImportDryRun({
      candidates: report.anchors,
      sourcePath: path.join(options.outputDir, "summary.json"),
    });
    const approvedCanonicalActivation =
      buildApprovedCanonicalPointerInsightCandidates({
        anchors: report.anchors,
        approvedAt: metadata.generatedAt,
        reviewer: POINTER_COPY_REVIEWER,
      });
    const approvedCanonicalDryRun = buildGeneratedInsightImportDryRun({
      candidates: approvedCanonicalActivation.candidates,
      sourcePath: path.join(
        options.outputDir,
        "approved-canonical-candidates.jsonl",
      ),
    });

    await writeReportArtifacts(
      options.outputDir,
      report,
      metadata,
      dryRun,
      approvedCanonicalActivation,
      approvedCanonicalDryRun,
    );

    process.stdout.write(
      `${JSON.stringify(
        {
          artifactDir: options.outputDir,
          approvedCanonicalActivation:
            approvedCanonicalActivation.summary,
          approvedCanonicalImportDryRun: approvedCanonicalDryRun.counts,
          metadata,
          pointerSummaries: report.pointerSummaries,
          summary: report.summary,
          importDryRun: dryRun.counts,
        },
        null,
        2,
      )}\n`,
    );
  } catch (error) {
    if (readOnlyTransactionOpen) {
      await client.query("ROLLBACK").catch(() => undefined);
    }
    throw error;
  } finally {
    await client.end();
  }
}

async function queryOperationalCatalogEvidence(
  client: PgClient,
): Promise<InsightCatalogEvidenceRow[]> {
  const result = await client.query<CatalogEvidenceDbRow>(
    `
      WITH price_stats AS (
        SELECT
          effective_store_prices.source_product_id,
          COUNT(*) AS price_row_count,
          COUNT(DISTINCT effective_store_prices.store_id) AS store_count,
          COUNT(DISTINCT stores.chain_id) AS chain_count,
          MAX(effective_store_prices.snapshot_date)::text AS latest_snapshot_date,
          MIN(effective_store_prices.effective_price)::text AS min_price,
          MAX(effective_store_prices.effective_price)::text AS max_price
        FROM effective_store_prices
        JOIN stores ON stores.id = effective_store_prices.store_id
        GROUP BY effective_store_prices.source_product_id
      ),
      canonical_votes AS (
        SELECT DISTINCT ON (effective_store_prices.source_product_id)
          effective_store_prices.source_product_id,
          effective_store_prices.canonical_product_id::text AS canonical_product_id,
          canonical_products.canonical_name
        FROM effective_store_prices
        JOIN canonical_products
          ON canonical_products.id = effective_store_prices.canonical_product_id
        WHERE
          effective_store_prices.canonical_product_id IS NOT NULL
        GROUP BY
          effective_store_prices.source_product_id,
          effective_store_prices.canonical_product_id,
          canonical_products.canonical_name
        ORDER BY effective_store_prices.source_product_id, COUNT(*) DESC
      )
      SELECT
        source_products.id::text AS source_product_id,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.normalized_name,
        source_products.brand,
        source_products.manufacturer_name,
        source_products.category,
        source_products.barcode_kind,
        canonical_votes.canonical_product_id,
        canonical_votes.canonical_name,
        price_stats.chain_count::text AS chain_count,
        price_stats.store_count::text AS store_count,
        price_stats.price_row_count::text AS price_row_count,
        price_stats.latest_snapshot_date,
        price_stats.min_price,
        price_stats.max_price
      FROM price_stats
      JOIN source_products ON source_products.id = price_stats.source_product_id
      LEFT JOIN canonical_votes ON canonical_votes.source_product_id = source_products.id
      ORDER BY
        price_stats.chain_count DESC,
        price_stats.store_count DESC,
        price_stats.price_row_count DESC,
        source_products.normalized_name ASC,
        source_products.id ASC
    `,
  );

  return result.rows.map((row) => {
    const normalizedName =
      row.normalized_name ??
      row.source_item_name ??
      row.source_item_code ??
      row.source_product_id;
    const sourceItemName = row.source_item_name ?? normalizedName;
    const sourceItemCode = row.source_item_code ?? row.source_product_id;

    return {
      barcodeKind: row.barcode_kind ?? "unknown",
      brand: row.brand,
      canonicalName: row.canonical_name,
      canonicalProductId: row.canonical_product_id,
      category: row.category,
      chainCount: numberValue(row.chain_count),
      latestSnapshotDate: row.latest_snapshot_date,
      manufacturerName: row.manufacturer_name,
      maxPrice: nullableNumber(row.max_price),
      minPrice: nullableNumber(row.min_price),
      normalizedName,
      priceRowCount: numberValue(row.price_row_count),
      seedRank: 0,
      sourceItemCode,
      sourceItemName,
      sourceProductId: row.source_product_id,
      storeCount: numberValue(row.store_count),
    };
  });
}

async function writeReportArtifacts(
  outputDir: string,
  report: InsightPointerProofReport,
  metadata: InsightPointerProofArtifactMetadata,
  dryRun: ReturnType<typeof buildGeneratedInsightImportDryRun>,
  approvedCanonicalActivation: InsightPointerCanonicalActivationReport,
  approvedCanonicalDryRun: ReturnType<typeof buildGeneratedInsightImportDryRun>,
) {
  await mkdir(outputDir, { recursive: true });
  await Promise.all([
    writeFile(
      path.join(outputDir, "README.md"),
      renderReadme(
        report,
        metadata,
        dryRun,
        approvedCanonicalActivation,
        approvedCanonicalDryRun,
      ),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "pointer-specs.json"),
      `${JSON.stringify(report.pointerSpecs, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "anchors.jsonl"),
      serializeJsonl(report.anchors),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "examples.jsonl"),
      serializeJsonl(report.examples),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "summary.json"),
      `${JSON.stringify({ metadata, ...report }, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "import-dry-run-summary.json"),
      `${JSON.stringify(dryRun, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "approved-pointer-copy.json"),
      `${JSON.stringify(approvedCanonicalActivation.pointerCopy, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "approved-canonical-candidates.jsonl"),
      serializeJsonl(approvedCanonicalActivation.candidates),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "approved-canonical-importable-rows.jsonl"),
      serializeJsonl(approvedCanonicalDryRun.importableRows),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "approved-canonical-import-dry-run-summary.json"),
      `${JSON.stringify(
        {
          activation: approvedCanonicalActivation,
          importDryRun: approvedCanonicalDryRun,
        },
        null,
        2,
      )}\n`,
      "utf8",
    ),
  ]);
}

function renderReadme(
  report: InsightPointerProofReport,
  metadata: InsightPointerProofArtifactMetadata,
  dryRun: ReturnType<typeof buildGeneratedInsightImportDryRun>,
  approvedCanonicalActivation: InsightPointerCanonicalActivationReport,
  approvedCanonicalDryRun: ReturnType<typeof buildGeneratedInsightImportDryRun>,
): string {
  const pointerRows = report.pointerSummaries
    .map(
      (summary) =>
        `| ${summary.displayTerm} | ${summary.pointerId} | ${summary.matchedSourceProductCount} | ${summary.matchedCanonicalProductCount} | ${summary.ambiguousRows} | ${summary.rejectedRows} | ${summary.sourceFamilyAnchorCount} | ${summary.canonicalProductAnchorCount} | ${summary.anchorCount} |`,
    )
    .join("\n");

  return `# Insight Pointer Expansion

This directory is a local proof and activation-readiness artifact for
${report.pointerSpecs.length} Hebrew product-name pointers. It does not import
insights, activate insight rows in a database, write store prices, change
runtime matching, or call an LLM during scan.

The source-family anchors remain review-only. The exact canonical-product
activation packet uses the approved pointer copy in the catalog at generation
time (${metadata.generatedAt.slice(0, 10)}) and is
importable through the existing generated-insight dry-run contract, but still
requires a separate explicit DB import before any customer sees it.

## Command

\`\`\`bash
pnpm --dir web insights:proof:pointers -- ${metadata.commandArgs.length > 0 ? metadata.commandArgs.join(" ") : DEFAULT_COMMAND_ARGS}
\`\`\`

## Source

- Mode: \`${metadata.mode}\`
- Generated at: \`${metadata.generatedAt}\`
- Database: \`${metadata.databaseName ?? "(unknown)"}\`
- Read-only guard: \`${metadata.readOnlyGuard}\`

## Files

- \`pointer-specs.json\`: reviewed pointer definitions and token gates.
- \`anchors.jsonl\`: review-only generated candidate anchors, including
  source-product-family anchors and exact canonical-product anchors.
- \`examples.jsonl\`: matched, ambiguous, and rejected catalog examples.
- \`summary.json\`: full proof report with metadata and safety flags.
- \`import-dry-run-summary.json\`: existing generated-insight import dry run.
- \`approved-pointer-copy.json\`: the approved Hebrew pointer texts.
- \`approved-canonical-candidates.jsonl\`: approved exact canonical-product
  generated candidates, deduped to one row per canonical product.
- \`approved-canonical-importable-rows.jsonl\`: rows that a later importer can
  write to \`insights\`.
- \`approved-canonical-import-dry-run-summary.json\`: dry run proving the
  approved canonical rows are importable and replay against catalog evidence.
- \`fake-receipt-e2e-summary.json\`: local fake-receipt scan smoke plus full
  local catalog pointer coverage counts, when generated separately.

Git tracking note: this directory commits only \`README.md\` and \`.gitignore\`.
The JSON/JSONL files are local operational import artifacts; regenerate them
with the command above when a fresh import packet is needed.

## Counts

| Pointer | ID | Matched source products | Matched canonical products | Ambiguous rows | Rejected rows | Source-family anchors | Canonical anchors | Total anchors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${pointerRows}

- Source-family anchors: ${report.summary.sourceFamilyAnchorCount}
- Exact canonical-product anchors: ${report.summary.canonicalProductAnchorCount}
- Matched source products represented: ${report.summary.matchedSourceProductCount}
- Matched canonical products represented: ${report.summary.matchedCanonicalProductCount}

## Import Dry Run

- Source candidates: ${dryRun.counts.sourceCandidates}
- Importable rows: ${dryRun.counts.importableRows}
- Blocked rows: ${dryRun.counts.blockedRows}
- Review-only blocked rows: ${dryRun.counts.reviewOnlyBlockedRows}
- Needs-fact-check blocked rows: ${dryRun.counts.needsFactCheckBlockedRows}
- Missing-copy blocked rows: ${dryRun.counts.missingCopyBlockedRows}

The original proof anchors in \`anchors.jsonl\` are intentionally
\`reviewStatus=candidate\`, \`claimLevel=needs_fact_check\`, and have no
\`insightText\`. The proof dry run must therefore keep \`importableRows=0\`.

## Approved Canonical Activation Dry Run

- Reviewer: \`${approvedCanonicalActivation.reviewer}\`
- Approved at: \`${approvedCanonicalActivation.approvedAt}\`
- Approved canonical candidates: ${approvedCanonicalActivation.summary.approvedCanonicalCandidateCount}
- Source canonical anchors: ${approvedCanonicalActivation.summary.sourceCanonicalAnchorCount}
- Duplicate canonical anchors skipped: ${approvedCanonicalActivation.summary.duplicateCanonicalAnchorCount}
- Importable rows: ${approvedCanonicalDryRun.counts.importableRows}
- Blocked rows: ${approvedCanonicalDryRun.counts.blockedRows}
- Replay matched candidates: ${approvedCanonicalDryRun.replay.replayedMatchedCandidates}
- Replay no-match candidates: ${approvedCanonicalDryRun.replay.replayedNoMatchCandidates}

The approved canonical rows use \`scopeType=exact_product\`,
\`matchScope=exact_only\`, and a populated \`canonicalProductId\`. If those rows
are later imported into the \`insights\` table, the existing runtime matcher's
canonical exact-match path will return the approved pointer text for safely
matched receipt products. No raw OCR substring pointer matching is introduced.

## Fake Receipt E2E

\`fake-receipt-e2e-summary.json\`, when present, records a local scan smoke using
representative rows from the generated operational import packet.
`;
}

function serializeJsonl(values: unknown[]): string {
  if (values.length === 0) return "";
  return `${values.map((value) => JSON.stringify(value)).join("\n")}\n`;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    databaseUrl: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    databaseUrlSource: process.env.DATABASE_URL ? "env" : "default",
    exampleLimit: 12,
    format: "json",
    outputDir: DEFAULT_OUTPUT_DIR,
    perPointerLimit: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      continue;
    } else if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(argv, index, arg);
      options.databaseUrlSource = "cli";
      index += 1;
    } else if (arg === "--output-dir") {
      options.outputDir = resolveRepoPath(requireNextArg(argv, index, arg));
      index += 1;
    } else if (arg === "--per-pointer-limit") {
      options.perPointerLimit = positiveInteger(
        requireNextArg(argv, index, arg),
        arg,
      );
      index += 1;
    } else if (arg === "--no-anchor-limit") {
      options.perPointerLimit = null;
    } else if (arg === "--example-limit") {
      options.exampleLimit = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
    } else if (arg === "--format") {
      const format = requireNextArg(argv, index, arg);
      if (format !== "json") throw new Error("Only --format json is supported.");
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function buildArtifactMetadata(
  options: CliOptions,
  commandArgs: string[],
): InsightPointerProofArtifactMetadata {
  return {
    commandArgs: redactCommandArgs(commandArgs.filter((arg) => arg !== "--")),
    databaseName: databaseNameFromUrl(options.databaseUrl),
    databaseUrlRedacted: redactDatabaseUrl(options.databaseUrl),
    databaseUrlSource: options.databaseUrlSource,
    generatedAt: new Date().toISOString(),
    mode: "read_only_pointer_proof",
    readOnlyGuard: READ_ONLY_GUARD,
  };
}

function redactCommandArgs(args: string[]): string[] {
  return args.map((arg, index) => {
    if (arg === "--database-url") return arg;
    if (args[index - 1] === "--database-url") return redactDatabaseUrl(arg);
    if (arg.startsWith("--database-url=")) {
      return `--database-url=${redactDatabaseUrl(arg.slice("--database-url=".length))}`;
    }
    return arg;
  });
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function numberValue(value: string | number | null): number {
  return nullableNumber(value) ?? 0;
}

function nullableNumber(value: string | number | null): number | null {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function positiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer.`);
  }
  return parsed;
}

function databaseNameFromUrl(value: string): string | null {
  const localUrlMatch = value.match(/^postgres(?:ql)?:\/\/\/([^/?#]+)/u);
  if (localUrlMatch?.[1]) return decodeURIComponent(localUrlMatch[1]);

  try {
    const parsed = new URL(value);
    const pathname = parsed.pathname.replace(/^\//u, "");
    return pathname ? decodeURIComponent(pathname) : null;
  } catch {
    return null;
  }
}

function redactDatabaseUrl(value: string): string {
  const localUrlMatch = value.match(/^(postgres(?:ql)?:\/\/\/)([^?#]+)(.*)$/u);
  if (localUrlMatch) return value;

  try {
    const parsed = new URL(value);
    if (parsed.username) parsed.username = "user";
    if (parsed.password) parsed.password = "redacted";
    return parsed.toString();
  } catch {
    return "(unparseable database url)";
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

function printHelp() {
  process.stdout.write(`Insight pointer proof generator

Usage:
  pnpm insights:proof:pointers -- --database-url postgresql:///meital_combined_top10_local_20260629

Options:
  --database-url <url>      Read-only catalog database URL. Defaults to DATABASE_URL, then the local proof DB.
  --output-dir <path>       Directory for README.md, pointer-specs.json, anchors.jsonl, examples.jsonl, summary.json, import-dry-run-summary.json.
  --per-pointer-limit <n>   Candidate anchors to emit per pointer.
  --no-anchor-limit         Emit every matching anchor found in the candidate query.
  --example-limit <n>       Examples to emit per pointer/status.
  --format json             Emit JSON summary to stdout.

This command opens a BEGIN READ ONLY transaction before catalog reads. It does
not import insights, activate rows, write prices, change scan matching, or call
an LLM.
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
