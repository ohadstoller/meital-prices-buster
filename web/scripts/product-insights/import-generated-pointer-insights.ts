#!/usr/bin/env tsx
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { GeneratedInsightImportableRow } from "../../src/lib/product-insights/insight-candidate-review";
import {
  buildSemanticPointerPairKey,
  buildSemanticPointerQuarantineIndex,
  isSemanticPointerPairQuarantined,
  validateSemanticPointerQuarantineManifest,
  type SemanticPointerQuarantineIndex,
  type SemanticPointerQuarantineManifest,
} from "../../src/lib/product-insights/semantic-pointer-quarantine";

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
const DEFAULT_QUARANTINE_MANIFEST = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json",
);
const POINTER_SOURCE_KEY_PREFIX = "generated:v1:exact_product:";
const POINTER_COPY_TEMPLATE_HASH = "pointer_approved_copy_v1";
const QUARANTINE_BLOCK_REASON = "quarantined_pointer_canonical_pair";
const POINTER_WRITE_FREEZE_REASON =
  "Generated pointer insight writes are frozen while semantic pointer v2 is audit-only. Use dry-run or --verify-only; a dedicated migration must add a fresh backup, one global transaction lock, and post-write quarantine readback before writes can resume.";
const POINTER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/u;
const POINTER_EVIDENCE_REF_PATTERN = /^pointer:([a-z0-9][a-z0-9_-]*)$/u;
const CANONICAL_PRODUCT_ID_PATTERN = /^[1-9]\d*$/u;
const CANONICAL_EVIDENCE_REF_PATTERN = /^canonical_product:(\d+)$/u;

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
  quarantineManifest: string;
  reportDetail: "summary" | "full";
  sourceJsonl: string;
  verifyOnly: boolean;
  write: boolean;
}

interface QuarantineContext {
  index: SemanticPointerQuarantineIndex;
  manifest: SemanticPointerQuarantineManifest;
  manifestPath: string;
}

interface QuarantinedExactPair {
  pointerId: string;
  canonicalProductId: string;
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
    deactivatedQuarantinedRows: number;
    deactivatedStaleRows: number;
    quarantineBlockedRows: number;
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
    activeQuarantinedPairCount: number;
    activeQuarantinedRows: Array<{
      id: string;
      source_key: string | null;
      canonical_product_id: string | null;
      product_name: string | null;
      pointer_id: string;
    }>;
    mismatchedRows: Array<{ source_key: string; fields: string[] }>;
  };
  quarantine: {
    blockedSourceRowCount: number;
    exactPairCount: number;
    manifestHash: string;
    manifestPath: string;
    releaseRecordCount: number;
    revision: number;
    stillQuarantinedExactPairCount: number;
    stillQuarantinedExactPairs: QuarantinedExactPair[];
  };
  source: {
    sourceJsonl: string;
    sourceKeyPrefix: typeof POINTER_SOURCE_KEY_PREFIX;
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const quarantine = await readQuarantineContext(options.quarantineManifest);
  const sourceRows = await readImportRows(options.sourceJsonl);
  const report = buildReport(sourceRows, options, quarantine);

  if (options.write) {
    assertGeneratedPointerWriteIsFrozen(options);
  }

  if (options.verifyOnly) {
    const client = createClient(options);
    await client.connect();
    try {
      report.mode = "verify-only";
      report.persisted = await verifyPersistedRows(
        client,
        report.acceptedRows,
        quarantine,
      );
      assertPersistedVerificationPassed(report.persisted);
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

async function readQuarantineContext(
  manifestPath: string,
): Promise<QuarantineContext> {
  let manifest: unknown;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8")) as unknown;
  } catch (error) {
    throw new Error(
      `Unable to read semantic pointer quarantine manifest ${manifestPath}: ${errorMessage(error)}`,
    );
  }

  const validation = validateSemanticPointerQuarantineManifest(manifest);
  if (!validation.valid || !validation.manifest) {
    throw new Error(
      `Invalid semantic pointer quarantine manifest ${manifestPath}: ${validation.errors.join("; ")}`,
    );
  }

  return {
    index: buildSemanticPointerQuarantineIndex(validation.manifest),
    manifest: validation.manifest,
    manifestPath,
  };
}

function buildReport(
  sourceRows: Array<{ lineNumber: number; row: GeneratedInsightImportableRow }>,
  options: CliOptions,
  quarantine: QuarantineContext,
): ImportReport {
  const acceptedRows: GeneratedInsightImportableRow[] = [];
  const blockedRows: BlockedPointerImportRow[] = [];
  const seenSourceKeys = new Set<string>();

  for (const { lineNumber, row } of sourceRows) {
    const reasons = pointerImportBlockReasons(row, quarantine.index);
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

  const stillQuarantinedExactPairs =
    determineStillQuarantinedExactPairs(quarantine);
  const quarantineBlockedRows = blockedRows.filter((row) =>
    row.reasons.includes(QUARANTINE_BLOCK_REASON),
  ).length;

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
      deactivatedQuarantinedRows: 0,
      deactivatedStaleRows: 0,
      quarantineBlockedRows,
      writtenRows: 0,
    },
    mode: options.write ? "write" : options.verifyOnly ? "verify-only" : "dry-run",
    quarantine: {
      blockedSourceRowCount: quarantineBlockedRows,
      exactPairCount: quarantine.manifest.entries.length,
      manifestHash: quarantine.manifest.manifestHash,
      manifestPath: quarantine.manifestPath,
      releaseRecordCount: quarantine.manifest.releaseRecords.length,
      revision: quarantine.manifest.revision,
      stillQuarantinedExactPairCount: stillQuarantinedExactPairs.length,
      stillQuarantinedExactPairs,
    },
    source: {
      sourceJsonl: options.sourceJsonl,
      sourceKeyPrefix: POINTER_SOURCE_KEY_PREFIX,
    },
  };
}

function pointerImportBlockReasons(
  row: GeneratedInsightImportableRow,
  quarantineIndex: SemanticPointerQuarantineIndex,
): string[] {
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
  const provenance = derivePointerProvenance(row);
  reasons.push(...provenance.reasons);
  if (
    provenance.canonicalProductId &&
    provenance.claimedPointerIds.some((pointerId) =>
      isSemanticPointerPairQuarantined(
        quarantineIndex,
        pointerId,
        provenance.canonicalProductId ?? "",
      ),
    )
  ) {
    reasons.push(QUARANTINE_BLOCK_REASON);
  }
  return reasons;
}

function derivePointerProvenance(row: GeneratedInsightImportableRow): {
  canonicalProductId: string | null;
  claimedCanonicalProductIds: string[];
  claimedPointerIds: string[];
  pointerId: string | null;
  reasons: string[];
} {
  const canonicalProductIds = new Set<string>();
  const metadataCanonicalProductIds = new Set<string>();
  const pointerIds = new Set<string>();
  const metadataPointerIds = new Set<string>();
  const reasons: string[] = [];
  const metadata = isPlainRecord(row.metadata) ? row.metadata : null;
  addCanonicalProductId(
    row.canonical_product_id,
    canonicalProductIds,
    reasons,
  );
  const sourceKey = provenanceFromSourceKey(row, reasons);
  if (sourceKey) {
    pointerIds.add(sourceKey.pointerId);
    canonicalProductIds.add(sourceKey.canonicalProductId);
  }

  if (metadata && "pointerId" in metadata) {
    addPointerId(metadata.pointerId, metadataPointerIds, reasons);
  }

  const semanticPointer =
    metadata && isPlainRecord(metadata.semanticPointer)
      ? metadata.semanticPointer
      : null;
  if (semanticPointer && "pointerId" in semanticPointer) {
    addPointerId(semanticPointer.pointerId, metadataPointerIds, reasons);
  }

  if (metadata && "anchorFamilyKey" in metadata) {
    const anchorFamily = provenanceFromFamilyKey(
      metadata.anchorFamilyKey,
      "invalid_anchor_family_key",
      reasons,
    );
    if (anchorFamily) {
      metadataPointerIds.add(anchorFamily.pointerId);
      metadataCanonicalProductIds.add(anchorFamily.canonicalProductId);
    }
  } else {
    reasons.push("missing_anchor_family_key");
  }

  if (metadata && Array.isArray(metadata.evidenceRefs)) {
    for (const evidenceRef of metadata.evidenceRefs) {
      if (typeof evidenceRef !== "string") {
        continue;
      }
      if (evidenceRef.startsWith("pointer:")) {
        const pointerMatch = POINTER_EVIDENCE_REF_PATTERN.exec(evidenceRef);
        if (pointerMatch?.[1]) {
          metadataPointerIds.add(pointerMatch[1]);
        } else {
          reasons.push("invalid_pointer_provenance");
        }
      }
      if (evidenceRef.startsWith("canonical_product:")) {
        const canonicalMatch = CANONICAL_EVIDENCE_REF_PATTERN.exec(evidenceRef);
        if (canonicalMatch?.[1]) {
          addCanonicalProductId(
            canonicalMatch[1],
            metadataCanonicalProductIds,
            reasons,
          );
        } else {
          reasons.push("invalid_canonical_product_provenance");
        }
      }
    }
  }

  if (metadataPointerIds.size === 0) {
    reasons.push("missing_pointer_provenance");
  }
  for (const pointerId of metadataPointerIds) pointerIds.add(pointerId);
  if (metadataCanonicalProductIds.size === 0) {
    reasons.push("missing_canonical_product_provenance");
  }
  for (const canonicalProductId of metadataCanonicalProductIds) {
    canonicalProductIds.add(canonicalProductId);
  }
  if (canonicalProductIds.size > 1) {
    reasons.push("canonical_product_provenance_mismatch");
  }

  if (pointerIds.size === 0) {
    return {
      canonicalProductId:
        canonicalProductIds.size === 1
          ? Array.from(canonicalProductIds)[0] ?? null
          : null,
      claimedCanonicalProductIds: Array.from(canonicalProductIds).sort(compareText),
      claimedPointerIds: [],
      pointerId: null,
      reasons: Array.from(new Set(reasons)),
    };
  }
  if (pointerIds.size > 1) {
    reasons.push("ambiguous_pointer_provenance");
    reasons.push("pointer_provenance_mismatch");
    return {
      canonicalProductId:
        canonicalProductIds.size === 1
          ? Array.from(canonicalProductIds)[0] ?? null
          : null,
      claimedCanonicalProductIds: Array.from(canonicalProductIds).sort(compareText),
      claimedPointerIds: Array.from(pointerIds).sort(compareText),
      pointerId: null,
      reasons: Array.from(new Set(reasons)),
    };
  }

  return {
    canonicalProductId:
      canonicalProductIds.size === 1
        ? Array.from(canonicalProductIds)[0] ?? null
        : null,
    claimedCanonicalProductIds: Array.from(canonicalProductIds).sort(compareText),
    claimedPointerIds: Array.from(pointerIds),
    pointerId: Array.from(pointerIds)[0] ?? null,
    reasons: Array.from(new Set(reasons)),
  };
}

function provenanceFromSourceKey(
  row: GeneratedInsightImportableRow,
  reasons: string[],
): { canonicalProductId: string; pointerId: string } | null {
  if (!isNonEmptyText(row.source_key)) return null;
  const segments = row.source_key.split(":");
  if (
    segments.length !== 6 ||
    segments[0] !== "generated" ||
    !/^v\d+$/u.test(segments[1] ?? "") ||
    segments[2] !== "exact_product"
  ) {
    reasons.push("invalid_source_key_provenance");
    return null;
  }

  const provenance = provenanceFromFamilyKey(
    segments[3],
    "invalid_source_key_provenance",
    reasons,
  );
  if (!provenance) return null;
  if (
    canonicalizeCanonicalProductId(row.canonical_product_id) !==
    provenance.canonicalProductId
  ) {
    reasons.push("source_key_canonical_product_id_mismatch");
  }
  if (
    !isNonEmptyText(row.reason_category) ||
    (segments[4] ?? "") !== row.reason_category
  ) {
    reasons.push("source_key_reason_category_mismatch");
  }
  if ((segments[5] ?? "") !== POINTER_COPY_TEMPLATE_HASH) {
    reasons.push("source_key_copy_template_mismatch");
  }
  return provenance;
}

function provenanceFromFamilyKey(
  value: unknown,
  invalidReason: string,
  reasons: string[],
): { canonicalProductId: string; pointerId: string } | null {
  if (typeof value !== "string") {
    reasons.push(invalidReason);
    return null;
  }
  const lastSeparator = value.lastIndexOf("_");
  if (!value.startsWith("cp_") || lastSeparator <= 2) {
    reasons.push(invalidReason);
    return null;
  }
  const pointerId = value.slice(3, lastSeparator);
  const rawCanonicalProductId = value.slice(lastSeparator + 1);
  const canonicalProductId = canonicalizeCanonicalProductId(
    rawCanonicalProductId,
  );
  if (!POINTER_ID_PATTERN.test(pointerId) || !canonicalProductId) {
    reasons.push(invalidReason);
    return null;
  }
  if (rawCanonicalProductId !== canonicalProductId) {
    reasons.push("non_canonical_canonical_product_id");
  }
  return { canonicalProductId, pointerId };
}

function addCanonicalProductId(
  value: unknown,
  canonicalProductIds: Set<string>,
  reasons: string[],
): void {
  const canonicalProductId = canonicalizeCanonicalProductId(value);
  if (!canonicalProductId) {
    reasons.push("invalid_canonical_product_provenance");
    return;
  }
  if (value !== canonicalProductId) {
    reasons.push("non_canonical_canonical_product_id");
  }
  canonicalProductIds.add(canonicalProductId);
}

function canonicalizeCanonicalProductId(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d+$/u.test(value)) return null;
  try {
    const canonicalProductId = BigInt(value).toString();
    return CANONICAL_PRODUCT_ID_PATTERN.test(canonicalProductId)
      ? canonicalProductId
      : null;
  } catch {
    return null;
  }
}

function addPointerId(
  value: unknown,
  pointerIds: Set<string>,
  reasons: string[],
): void {
  if (typeof value === "string" && POINTER_ID_PATTERN.test(value)) {
    pointerIds.add(value);
  } else {
    reasons.push("invalid_pointer_provenance");
  }
}

function determineStillQuarantinedExactPairs(
  quarantine: QuarantineContext,
): QuarantinedExactPair[] {
  return Array.from(quarantine.index.entriesByPairKey.entries())
    .map(([, entry]) => ({
      canonicalProductId: entry.canonicalProductId,
      pointerId: entry.pointerId,
    }))
    .sort((left, right) =>
      compareText(
        buildSemanticPointerPairKey(left.pointerId, left.canonicalProductId),
        buildSemanticPointerPairKey(right.pointerId, right.canonicalProductId),
      ),
    );
}

async function verifyPersistedRows(
  client: PgClient,
  expectedRows: GeneratedInsightImportableRow[],
  quarantine: QuarantineContext,
): Promise<NonNullable<ImportReport["persisted"]>> {
  const expectedSourceKeys = expectedRows.map((row) => row.source_key);
  const expectedPairs = Array.from(
    new Map(
      expectedRows.flatMap((row) => {
        const provenance = derivePointerProvenance(row);
        if (!provenance.pointerId || !provenance.canonicalProductId) return [];
        const pair = {
          anchor_family_key:
            `cp_${provenance.pointerId}_${provenance.canonicalProductId}`,
          canonical_product_id: provenance.canonicalProductId,
          pointer_id: provenance.pointerId,
        };
        return [[buildSemanticPointerPairKey(
          provenance.pointerId,
          provenance.canonicalProductId,
        ), pair] as const];
      }),
    ).values(),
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
    expectedPairs.length > 0
      ? client.query<{
          id: string;
          source_key: string | null;
          canonical_product_id: string | null;
          product_name: string | null;
        }>(
            `
              WITH expected_pairs AS (
                SELECT
                  pair.pointer_id,
                  pair.canonical_product_id,
                  pair.anchor_family_key
                FROM jsonb_to_recordset($1::jsonb) AS pair(
                  pointer_id text,
                  canonical_product_id text,
                  anchor_family_key text
                )
              )
              SELECT
                insight.id::text,
                insight.source_key,
                insight.canonical_product_id::text,
                insight.product_name
              FROM insights AS insight
              JOIN expected_pairs AS pair
                ON insight.canonical_product_id =
                  pair.canonical_product_id::bigint
               AND (
                 COALESCE(insight.source_key, '') LIKE
                   '%' || pair.anchor_family_key || '%'
                 OR COALESCE(
                   insight.metadata->>'anchorFamilyKey',
                   ''
                 ) = pair.anchor_family_key
               )
              WHERE insight.active = true
                AND NOT (
                  COALESCE(insight.source_key, '') = ANY($2::text[])
                )
              ORDER BY
                insight.canonical_product_id::text,
                insight.source_key NULLS LAST,
                insight.id
            `,
            [JSON.stringify(expectedPairs), expectedSourceKeys],
          )
      : Promise.resolve({ rowCount: 0, rows: [] }),
  ]);
  const activeQuarantinedRows = await findActiveQuarantinedRows(
    client,
    quarantine.manifest,
  );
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
    activeQuarantinedPairCount: activeQuarantinedRows.length,
    activeQuarantinedRows,
    mismatchedRowCount: mismatchedRows.length,
    mismatchedRows,
    missingActiveSourceKeyCount: missingActiveSourceKeys.length,
    missingActiveSourceKeys,
    staleActiveSourceKeyCount: staleActiveSourceKeys.length,
    staleActiveSourceKeys,
  };
}

export async function findActiveQuarantinedRows(
  client: PgClient,
  manifest: SemanticPointerQuarantineManifest,
): Promise<
  Array<{
    id: string;
    source_key: string | null;
    canonical_product_id: string | null;
    product_name: string | null;
    pointer_id: string;
  }>
> {
  const result = await client.query<ActiveQuarantineVerificationRow>(
    `
      SELECT
        id::text,
        source_key,
        canonical_product_id::text,
        product_name,
        metadata
      FROM insights
      WHERE active = true
      ORDER BY id
    `,
  );
  const rows = new Map<
    string,
    {
      id: string;
      source_key: string | null;
      canonical_product_id: string | null;
      product_name: string | null;
      pointer_id: string;
    }
  >();

  for (const entry of manifest.entries) {
    for (const row of result.rows) {
      if (!rowClaimsSemanticQuarantineEntry(row, entry)) continue;
      rows.set(row.id, { ...row, pointer_id: entry.pointerId });
    }
  }

  return Array.from(rows.values()).sort((left, right) =>
    compareText(`${left.pointer_id}:${left.id}`, `${right.pointer_id}:${right.id}`),
  );
}

export interface ActiveQuarantineVerificationRow {
  id: string;
  source_key: string | null;
  canonical_product_id: string | null;
  product_name: string | null;
  metadata: Record<string, unknown> | null;
}

export function rowClaimsSemanticQuarantineEntry(
  row: ActiveQuarantineVerificationRow,
  entry: SemanticPointerQuarantineManifest["entries"][number],
): boolean {
  const anchorFamilyKey = `cp_${entry.pointerId}_${entry.canonicalProductId}`;
  const sourceKey = row.source_key ?? "";
  const sourceProvenance = provenanceFromFamilyKey(
    sourceKey.split(":")[3],
    "invalid_source_key_provenance",
    [],
  );
  const metadata = isJsonObject(row.metadata) ? row.metadata : null;
  const semanticPointer = isJsonObject(metadata?.semanticPointer)
    ? metadata.semanticPointer
    : null;
  const evidenceRefs = Array.isArray(metadata?.evidenceRefs)
    ? metadata.evidenceRefs.filter(
        (value): value is string => typeof value === "string",
      )
    : [];
  const canonicalMatches =
    row.canonical_product_id === entry.canonicalProductId;
  const pointerEvidence = `pointer:${entry.pointerId}`;
  const canonicalEvidence =
    `canonical_product:${entry.canonicalProductId}`;
  const sourceClaimsExactPair =
    sourceProvenance?.pointerId === entry.pointerId &&
    sourceProvenance.canonicalProductId === entry.canonicalProductId;
  const sourceClaimsPointer = sourceProvenance?.pointerId === entry.pointerId;

  return (
    sourceClaimsExactPair ||
    metadata?.anchorFamilyKey === anchorFamilyKey ||
    (canonicalMatches &&
      (sourceClaimsPointer ||
        metadata?.pointerId === entry.pointerId ||
        semanticPointer?.pointerId === entry.pointerId ||
        evidenceRefs.includes(pointerEvidence))) ||
    (evidenceRefs.includes(pointerEvidence) &&
      evidenceRefs.includes(canonicalEvidence))
  );
}

function assertPersistedVerificationPassed(
  persisted: NonNullable<ImportReport["persisted"]>,
): void {
  const failures = {
    activeOverlappingCanonicalRowCount:
      persisted.activeOverlappingCanonicalRowCount,
    activeQuarantinedPairCount: persisted.activeQuarantinedPairCount,
    mismatchedRowCount: persisted.mismatchedRowCount,
    missingActiveSourceKeyCount: persisted.missingActiveSourceKeyCount,
    staleActiveSourceKeyCount: persisted.staleActiveSourceKeyCount,
  };
  if (Object.values(failures).every((count) => count === 0)) return;
  throw new Error(
    `Persisted generated-pointer verification failed: ${JSON.stringify(failures)}`,
  );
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

function assertGeneratedPointerWriteIsFrozen(options: CliOptions): never {
  databaseUrl(options);
  throw new Error(POINTER_WRITE_FREEZE_REASON);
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
    quarantineManifest: DEFAULT_QUARANTINE_MANIFEST,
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
    } else if (arg === "--quarantine-manifest") {
      options.quarantineManifest = resolveRepoPath(
        requireValue(argv, index, arg),
      );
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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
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
  pnpm insights:import:pointers -- --source-jsonl docs/data/insight-pointer-expanded-2026-07-09/approved-canonical-importable-rows.jsonl

Options:
  --database-url <url>      Operational catalog database URL. Defaults to DATABASE_URL.
  --source-jsonl <path>     Approved canonical importable rows JSONL.
  --quarantine-manifest <path>
                           Exact-pair semantic quarantine manifest.
  --write                   Disabled while semantic pointer v2 remains audit-only.
  --deactivate-stale        Disabled with --write until the scoped migration is implemented.
  --verify-only             Verify persisted rows against the JSONL source.
  --allow-non-local-db      Allow an intentional Railway/production DB write or verify.
  --report-detail <mode>    summary or full.
  --format json             Emit JSON report to stdout.
`);
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  main().catch((error: unknown) => {
    process.stderr.write(
      error instanceof Error
        ? `${process.env.DEBUG_STACK ? (error.stack ?? error.message) : error.message}\n`
        : `${error}\n`,
    );
    process.exitCode = 1;
  });
}
