import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { normalizeProductName } from "../../src/lib/product-identity";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const WEB_ROOT = process.cwd();
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_ENV_PATH = path.join(WEB_ROOT, ".env.local");
const ALLOWED_LOCAL_ENV_KEYS = new Set([
  "DATABASE_SSL",
  "DATABASE_SSL_CA",
  "DATABASE_SSL_INSECURE",
  "DATABASE_URL",
  "PGSSLMODE",
  "TEST_DATABASE_URL",
]);

interface PgClientConfig {
  connectionString: string;
  ssl?: false | { ca?: string; rejectUnauthorized: boolean };
}

interface QueryResult<Row> {
  rowCount: number | null;
  rows: Row[];
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}

interface CliOptions {
  envPath: string;
  gateReportPath: string;
  mode: "dry-run" | "write";
}

interface ActivationGroup {
  alias_name: string;
  candidate_ids: string[];
  canonical_key: string;
  confidence: number;
  normalized_alias: string;
  receipt_code: string;
  source_evidence_refs: string[];
}

interface SourceProductRow {
  canonical_key: string;
  canonical_name: string;
  canonical_product_id: string;
  chain_code: string | null;
  chain_name: string;
  source_item_code: string;
  source_item_name: string;
  source_product_id: string;
}

interface ExistingAliasRow {
  canonical_product_id: string;
  id: string;
  normalized_alias: string;
}

interface ActivationReport {
  artifact: "approved_alias_activation_report";
  artifact_version: "1.0";
  generated_at: string;
  mode: "dry-run" | "write";
  status:
    | "dry_run_ready_for_write"
    | "blocked_database_config_missing"
    | "blocked_gate_not_approved"
    | "blocked_no_activation_candidates"
    | "blocked_source_products_missing"
    | "blocked_conflicting_active_aliases"
    | "activated_aliases";
  input_refs: {
    env_ref: "web/.env.local" | "process_env_only";
    gate_report_ref: string;
  };
  gate: {
    status: string;
    false_positive_count: number | null;
    wrong_canonical_count: number | null;
    ambiguous_alias_count: number | null;
  };
  plan: {
    activation_group_count: number;
    groups: ActivationGroup[];
  };
  db_effects: {
    existing_alias_rows: number;
    inserted_alias_rows: number;
    planned_source_product_rows: number | "requires_db_lookup";
    updated_alias_rows: number;
  };
  rolled_back_db_effects?: {
    existing_alias_rows: number;
    inserted_alias_rows: number;
    planned_source_product_rows: number | "requires_db_lookup";
    updated_alias_rows: number;
  };
  transaction_outcome:
    | "not_started"
    | "dry_run"
    | "committed"
    | "rolled_back";
  conflicts: Array<{
    existing_alias_id: string;
    existing_canonical_product_id: string;
    existing_normalized_alias: string;
    requested_normalized_alias: string;
    source_product_id: string;
  }>;
  source_product_lookup_failures: Array<{
    canonical_key: string;
    normalized_alias: string;
    receipt_code: string;
  }>;
  blockers: string[];
  capability_flags: {
    aliasesActivated: boolean;
    mayEnableFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: boolean;
  };
}

function parseArgs(argv: string[]): CliOptions {
  const options: Partial<CliOptions> = {
    envPath: DEFAULT_ENV_PATH,
    mode: "dry-run",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--gate-report") {
      options.gateReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--env-file") {
      options.envPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--dry-run") {
      options.mode = "dry-run";
      continue;
    }

    if (arg === "--write") {
      options.mode = "write";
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

  if (!options.gateReportPath) {
    throw new Error("--gate-report is required for approved alias activation.");
  }

  return options as CliOptions;
}

async function run(options: CliOptions): Promise<ActivationReport> {
  const gateReport = loadJson(options.gateReportPath);
  const gateBlockers = gateActivationBlockers(gateReport);
  const groups = collectActivationGroups(gateReport);
  const base = buildBaseReport(options, gateReport, groups);

  if (gateBlockers.length > 0) {
    return finishReport(base, "blocked_gate_not_approved", gateBlockers);
  }

  if (groups.length === 0) {
    return finishReport(base, "blocked_no_activation_candidates", [
      "approved_gate_contains_no_promotion_candidates",
    ]);
  }

  if (options.mode === "dry-run") {
    return finishReport(base, "dry_run_ready_for_write", []);
  }

  loadAllowedLocalEnv(options.envPath);
  const connectionString = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    return finishReport(base, "blocked_database_config_missing", [
      "set_TEST_DATABASE_URL_or_DATABASE_URL_before_alias_activation_write",
    ]);
  }

  const client = new Client({
    connectionString,
    ssl: pgSslConfig(),
  });

  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query("SET LOCAL statement_timeout = '2min'");

    const writeReport = await applyActivationGroups(client, base, groups);
    if (writeReport.conflicts.length > 0) {
      await client.query("ROLLBACK");
      return finishReport(rolledBackReport(writeReport), "blocked_conflicting_active_aliases", [
        "conflicting_active_alias_for_source_product",
      ]);
    }
    if (writeReport.source_product_lookup_failures.length > 0) {
      await client.query("ROLLBACK");
      return finishReport(rolledBackReport(writeReport), "blocked_source_products_missing", [
        "approved_alias_source_products_missing_from_db",
      ]);
    }

    await client.query("COMMIT");
    return finishReport(writeReport, "activated_aliases", []);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

function collectActivationGroups(gateReport: unknown): ActivationGroup[] {
  if (!isRecord(gateReport) || !Array.isArray(gateReport.promotion_candidates)) {
    return [];
  }

  const byKey = new Map<string, ActivationGroup>();
  for (const candidate of arrayOfRecords(gateReport.promotion_candidates)) {
    const receiptCode = typeof candidate.receipt_code === "string" ? candidate.receipt_code : "";
    const canonicalKey =
      typeof candidate.canonical_key === "string" ? candidate.canonical_key : "";
    const canonicalName =
      typeof candidate.canonical_name === "string" ? candidate.canonical_name : "";
    if (!receiptCode || !canonicalKey) continue;

    const aliases = Array.isArray(candidate.normalized_aliases)
      ? candidate.normalized_aliases
          .filter((value): value is string => typeof value === "string" && value.length > 0)
          .map((value) => normalizeProductName(value))
          .filter((value) => value && !isNumericAlias(value))
      : [];
    if (aliases.length === 0) continue;

    const canonicalAlias = normalizeProductName(canonicalName);
    const alias = canonicalAlias && aliases.includes(canonicalAlias) ? canonicalAlias : aliases[0];
    const key = `${canonicalKey}\u0000${receiptCode}\u0000${alias}`;
    const group = byKey.get(key) ?? {
      alias_name: alias,
      candidate_ids: [],
      canonical_key: canonicalKey,
      confidence: 1,
      normalized_alias: alias,
      receipt_code: receiptCode,
      source_evidence_refs: [],
    };

    if (typeof candidate.candidate_id === "string") {
      group.candidate_ids.push(candidate.candidate_id);
    }
    if (typeof candidate.score === "number") {
      group.confidence = Math.min(group.confidence, candidate.score);
    }
    if (Array.isArray(candidate.source_evidence_refs)) {
      group.source_evidence_refs.push(
        ...candidate.source_evidence_refs.filter(
          (value): value is string => typeof value === "string" && value.length > 0,
        ),
      );
    }
    group.candidate_ids = [...new Set(group.candidate_ids)].sort();
    group.source_evidence_refs = [...new Set(group.source_evidence_refs)].sort();
    byKey.set(key, group);
  }

  return [...byKey.values()].sort((left, right) =>
    left.normalized_alias.localeCompare(right.normalized_alias),
  );
}

async function applyActivationGroups(
  client: PgClient,
  report: ActivationReport,
  groups: ActivationGroup[],
): Promise<ActivationReport> {
  const nextReport = structuredClone(report) as ActivationReport;

  for (const group of groups) {
    const sourceRows = await findSourceProducts(client, group);
    nextReport.db_effects.planned_source_product_rows =
      numberValue(nextReport.db_effects.planned_source_product_rows) + sourceRows.length;
    if (sourceRows.length === 0) {
      nextReport.source_product_lookup_failures.push({
        canonical_key: group.canonical_key,
        normalized_alias: group.normalized_alias,
        receipt_code: group.receipt_code,
      });
      continue;
    }

    for (const sourceRow of sourceRows) {
      const existing = await client.query<ExistingAliasRow>(
        `
          SELECT id::text, canonical_product_id::text, normalized_alias
          FROM product_aliases
          WHERE source_product_id = $1
            AND active = true
          ORDER BY id ASC
        `,
        [sourceRow.source_product_id],
      );

      if (existing.rows.length > 0) {
        nextReport.db_effects.existing_alias_rows += existing.rows.length;
        const existingAlias = existing.rows[0];
        if (
          existingAlias.canonical_product_id !== sourceRow.canonical_product_id ||
          existingAlias.normalized_alias !== group.normalized_alias
        ) {
          nextReport.conflicts.push({
            existing_alias_id: existingAlias.id,
            existing_canonical_product_id: existingAlias.canonical_product_id,
            existing_normalized_alias: existingAlias.normalized_alias,
            requested_normalized_alias: group.normalized_alias,
            source_product_id: sourceRow.source_product_id,
          });
          continue;
        }

        await client.query(
          `
            UPDATE product_aliases
            SET
              alias_name = $1,
              confidence = $2,
              reasons = $3::jsonb,
              reviewed_at = now()
            WHERE id = $4
          `,
          [
            group.alias_name,
            group.confidence,
            JSON.stringify(buildReasons(group, sourceRow)),
            existingAlias.id,
          ],
        );
        nextReport.db_effects.updated_alias_rows += 1;
        continue;
      }

      await client.query(
        `
          INSERT INTO product_aliases
            (
              canonical_product_id,
              source_product_id,
              alias_name,
              normalized_alias,
              alias_type,
              alias_creation_method,
              confidence,
              active,
              reasons,
              reviewed_at
            )
          VALUES ($1, $2, $3, $4, 'receipt_name', 'manual_review', $5, true, $6::jsonb, now())
        `,
        [
          sourceRow.canonical_product_id,
          sourceRow.source_product_id,
          group.alias_name,
          group.normalized_alias,
          group.confidence,
          JSON.stringify(buildReasons(group, sourceRow)),
        ],
      );
      nextReport.db_effects.inserted_alias_rows += 1;
    }
  }

  return nextReport;
}

async function findSourceProducts(
  client: PgClient,
  group: ActivationGroup,
): Promise<SourceProductRow[]> {
  const result = await client.query<SourceProductRow>(
    `
      SELECT
        cp.id::text AS canonical_product_id,
        cp.canonical_name,
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.source_item_name,
        sp.raw->>'canonical_key' AS canonical_key,
        chains.chain_code,
        chains.name AS chain_name
      FROM source_products sp
      JOIN product_aliases barcode_alias
        ON barcode_alias.normalized_alias = sp.source_item_code
       AND barcode_alias.source_product_id IS NULL
       AND barcode_alias.alias_type = 'barcode'
       AND barcode_alias.alias_creation_method = 'barcode_global'
       AND barcode_alias.active = false
      JOIN canonical_products cp
        ON cp.id = barcode_alias.canonical_product_id
      JOIN chains
        ON chains.id = sp.chain_id
      WHERE sp.raw->>'canonical_key' = $1
        AND sp.source_item_code = $2
      ORDER BY chains.chain_code ASC, sp.id ASC
    `,
    [group.canonical_key, group.receipt_code],
  );

  return result.rows.filter((row) => row.canonical_key === group.canonical_key);
}

function buildReasons(group: ActivationGroup, sourceRow: SourceProductRow) {
  return {
    activation_policy: "source_backed_gold_gate_exact_alias_only_2026_06_18",
    activation_scope: "runtime_exact_alias_only_no_fuzzy",
    candidate_ids: group.candidate_ids,
    canonical_key: group.canonical_key,
    receipt_code: group.receipt_code,
    source_evidence_refs: group.source_evidence_refs,
    source_product: {
      chain_code: sourceRow.chain_code,
      chain_name: sourceRow.chain_name,
      source_item_code: sourceRow.source_item_code,
      source_item_name: sourceRow.source_item_name,
      source_product_id: sourceRow.source_product_id,
    },
  };
}

function buildBaseReport(
  options: CliOptions,
  gateReport: unknown,
  groups: ActivationGroup[],
): ActivationReport {
  return {
    artifact: "approved_alias_activation_report",
    artifact_version: "1.0",
    generated_at: new Date().toISOString(),
    mode: options.mode,
    status: "dry_run_ready_for_write",
    input_refs: {
      env_ref: existsSync(options.envPath) ? "web/.env.local" : "process_env_only",
      gate_report_ref: repoRelativeOrSanitized(options.gateReportPath),
    },
    gate: {
      status: stringValue(gateReport, "status"),
      false_positive_count: nestedNumberValue(gateReport, ["evaluation", "false_positive_count"]),
      wrong_canonical_count: nestedNumberValue(gateReport, ["evaluation", "wrong_canonical_count"]),
      ambiguous_alias_count: nestedNumberValue(gateReport, [
        "evaluation",
        "ambiguous_alias_count",
      ]),
    },
    plan: {
      activation_group_count: groups.length,
      groups,
    },
    db_effects: {
      existing_alias_rows: 0,
      inserted_alias_rows: 0,
      planned_source_product_rows: options.mode === "write" ? 0 : "requires_db_lookup",
      updated_alias_rows: 0,
    },
    transaction_outcome: options.mode === "dry-run" ? "dry_run" : "not_started",
    conflicts: [],
    source_product_lookup_failures: [],
    blockers: [],
    capability_flags: {
      aliasesActivated: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: options.mode === "write",
    },
  };
}

function finishReport(
  report: ActivationReport,
  status: ActivationReport["status"],
  blockers: string[],
): ActivationReport {
  const transaction_outcome =
    status === "activated_aliases"
      ? "committed"
      : report.transaction_outcome;
  return {
    ...report,
    status,
    transaction_outcome,
    blockers,
    capability_flags: {
      ...report.capability_flags,
      aliasesActivated:
        status === "activated_aliases" &&
        report.db_effects.inserted_alias_rows + report.db_effects.updated_alias_rows > 0,
      mayWriteDb: status === "activated_aliases",
    },
  };
}

function rolledBackReport(report: ActivationReport): ActivationReport {
  return {
    ...report,
    rolled_back_db_effects: report.db_effects,
    transaction_outcome: "rolled_back",
    db_effects: {
      ...report.db_effects,
      inserted_alias_rows: 0,
      updated_alias_rows: 0,
    },
  };
}

function loadAllowedLocalEnv(envPath: string): void {
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;
    const key = trimmed.slice(0, separatorIndex).trim();
    if (!ALLOWED_LOCAL_ENV_KEYS.has(key) || process.env[key]) continue;
    process.env[key] = unquoteEnvValue(trimmed.slice(separatorIndex + 1).trim());
  }
}

function gateActivationBlockers(gateReport: unknown): string[] {
  const blockers = [];
  if (stringValue(gateReport, "status") !== "approved_for_separate_alias_activation_slice") {
    blockers.push("alias_promotion_gate_not_approved");
  }
  if (nestedBooleanValue(gateReport, ["capability_flags", "mayActivateAliases"]) !== true) {
    blockers.push("alias_promotion_gate_does_not_allow_activation");
  }
  if (nestedBooleanValue(gateReport, ["capability_flags", "mayWriteDb"]) !== false) {
    blockers.push("alias_promotion_gate_must_not_write_db");
  }
  if ((nestedNumberValue(gateReport, ["evaluation", "false_positive_count"]) ?? 1) !== 0) {
    blockers.push("alias_promotion_gate_false_positives_not_zero");
  }
  if ((nestedNumberValue(gateReport, ["evaluation", "wrong_canonical_count"]) ?? 1) !== 0) {
    blockers.push("alias_promotion_gate_wrong_canonical_count_not_zero");
  }
  if ((nestedNumberValue(gateReport, ["evaluation", "ambiguous_alias_count"]) ?? 1) !== 0) {
    blockers.push("alias_promotion_gate_ambiguous_alias_count_not_zero");
  }
  return blockers;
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

function isNumericAlias(value: string): boolean {
  return /^\d{6,14}$/u.test(value);
}

function unquoteEnvValue(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function stringValue(value: unknown, key: string): string {
  return isRecord(value) && typeof value[key] === "string" ? value[key] : "";
}

function nestedNumberValue(value: unknown, pathParts: string[]): number | null {
  let cursor = value;
  for (const part of pathParts) {
    if (!isRecord(cursor)) return null;
    cursor = cursor[part];
  }
  return typeof cursor === "number" ? cursor : null;
}

function nestedBooleanValue(value: unknown, pathParts: string[]): boolean | null {
  let cursor = value;
  for (const part of pathParts) {
    if (!isRecord(cursor)) return null;
    cursor = cursor[part];
  }
  return typeof cursor === "boolean" ? cursor : null;
}

function numberValue(value: number | "requires_db_lookup"): number {
  return typeof value === "number" ? value : 0;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function loadJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function repoRelativeOrSanitized(filePath: string): string {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function printHelp(): void {
  process.stdout.write(`Usage: pnpm --dir web identity:activate-approved-aliases -- --gate-report FILE [--dry-run|--write]

Activates source-backed exact receipt-name aliases only after the alias
promotion gate returns approved_for_separate_alias_activation_slice. It never
enables fuzzy matching or live-proof promotion.
`);
}

async function main(): Promise<void> {
  try {
    const report = await run(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

void main();
