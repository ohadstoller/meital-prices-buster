#!/usr/bin/env tsx
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildSemanticPointerPairKey,
  buildSemanticPointerQuarantineEntryHash,
  validateSemanticPointerQuarantineManifest,
  type SemanticPointerQuarantineEntry,
  type SemanticPointerQuarantineManifest,
} from "../../src/lib/product-insights/semantic-pointer-quarantine";
import { classifySemanticPointerRowOwnership } from "../../src/lib/product-insights/semantic-pointer-provenance";
import { GENERATED_INSIGHT_TRANSACTION_LOCK_KEY } from "../../src/lib/product-insights/generated-insight-epoch";

export { GENERATED_INSIGHT_TRANSACTION_LOCK_KEY } from "../../src/lib/product-insights/generated-insight-epoch";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_QUARANTINE_MANIFEST = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json",
);
const CONTAINMENT_ARTIFACT_KIND =
  "semantic_pointer_quarantine_containment_report" as const;
const CONTAINMENT_ARTIFACT_VERSION = "1.0" as const;
const CONTAINMENT_SCRIPT_VERSION =
  "semantic_pointer_quarantine_containment_v1" as const;

const POINTER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/u;
const CANONICAL_PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/u;
const BACKUP_TABLE_PATTERN =
  /^insights_semantic_q_backup_[0-9]{8}t[0-9]{9}z_[a-f0-9]{12}$/u;
const POSTGRES_IDENTIFIER_MAX_BYTES = 63;
const LOCAL_DATABASE_MARKER_PATTERN = /(?:^|_)(?:local|test)(?:_|$)/iu;
const PRODUCTION_DATABASE_MARKER_PATTERN =
  /(?:^|_)(?:prod|production|railway)(?:_|$)/iu;
const LOCAL_SERVER_ADDRESSES = new Set(["127.0.0.1", "::1"]);

export type ContainmentMode =
  | "dry-run"
  | "prove-rollback"
  | "verify-only"
  | "write";

export interface ContainmentCliOptions {
  databaseUrl: string | null;
  manifestPath: string;
  mode: ContainmentMode;
}

interface PgClientConfig {
  database: string;
  host: string;
  password?: string;
  port: number;
  ssl: false;
  user?: string;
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

interface LocalDatabaseTarget {
  database: string;
  host: string;
  password?: string;
  port: number;
  user?: string;
}

interface DatabaseIdentity {
  database: string;
  localOnlyEnforced: true;
  serverAddress: string | null;
  serverPort: number | null;
  transport: "local_tcp" | "local_unix_socket";
}

interface LoadedManifest {
  artifactFileHash: string;
  manifest: SemanticPointerQuarantineManifest;
  manifestPath: string;
}

export interface GeneratedInsightCandidateRow {
  active: boolean;
  canonical_product_id: string | null;
  id: string;
  match_scope: string | null;
  metadata: Record<string, unknown> | null;
  product_name: string | null;
  row_snapshot: Record<string, unknown>;
  source_key: string | null;
}

export interface QuarantineTargetRow extends GeneratedInsightCandidateRow {
  entry: SemanticPointerQuarantineEntry;
  entryHash: string;
  pairKey: string;
  pointerId: string;
}

interface RowSnapshot {
  count: number;
  hash: string;
  rows: Array<{
    id: string;
    row_snapshot: Record<string, unknown>;
  }>;
}

interface CapturedContainmentState {
  activeTargets: QuarantineTargetRow[];
  targetSnapshot: RowSnapshot;
  unrelatedSnapshot: RowSnapshot;
}

interface BackupReport {
  hash: string;
  persisted: boolean;
  rowCount: number;
  tableName: string;
}

interface ContainmentReport {
  artifactKind: typeof CONTAINMENT_ARTIFACT_KIND;
  artifactVersion: typeof CONTAINMENT_ARTIFACT_VERSION;
  backup: BackupReport | null;
  database: DatabaseIdentity;
  lock: {
    acquired: true;
    key: typeof GENERATED_INSIGHT_TRANSACTION_LOCK_KEY;
  };
  manifest: {
    artifactFileHash: string;
    entryCount: number;
    manifestHash: string;
    manifestPath: string;
    releaseRecordCount: number;
    revision: number;
  };
  mode: ContainmentMode;
  mutation: {
    attempted: boolean;
    operationId: string | null;
    updatedIds: string[];
    updatedRowCount: number;
  };
  preflight: {
    activeTargetCount: number;
    targetIds: string[];
    targetPairs: string[];
    targetSnapshotHash: string;
    unrelatedInventoryCount: number;
    unrelatedInventoryHash: string;
  };
  status:
    | "already_contained"
    | "contained"
    | "dry_run_ready"
    | "rollback_proved"
    | "verified";
  verification: {
    activeQuarantinedRowCountInTransaction: number;
    exactChangedIds: boolean;
    manifestStableUnderLock: boolean;
    postTransactionActiveQuarantinedRowCount: number;
    postTransactionTargetHash: string;
    rollbackRestoredOriginalTargetHash: boolean | null;
    unrelatedInventoryUnchanged: boolean;
  };
}

interface ParsedPointerPair {
  canonicalProductId: string;
  pointerId: string;
}

async function main(): Promise<void> {
  const options = parseContainmentArgs(process.argv.slice(2));
  const databaseTarget = assertLocalContainmentDatabaseUrl(options.databaseUrl);
  const initialManifest = await loadManifest(options.manifestPath);
  const client = createClient(databaseTarget);
  await client.connect();

  try {
    const identity = await readAndValidateDatabaseIdentity(
      client,
      databaseTarget,
    );
    const report = await executeContainment(
      client,
      options,
      identity,
      initialManifest,
    );
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await client.end();
  }
}

export function parseContainmentArgs(argv: string[]): ContainmentCliOptions {
  let databaseUrl: string | null = null;
  let manifestPath = DEFAULT_QUARANTINE_MANIFEST;
  const selectedModes: ContainmentMode[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      continue;
    }
    if (arg === "--database-url") {
      databaseUrl = requireValue(argv, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--quarantine-manifest") {
      manifestPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
      continue;
    }
    if (arg === "--prove-rollback") {
      selectedModes.push("prove-rollback");
      continue;
    }
    if (arg === "--verify-only") {
      selectedModes.push("verify-only");
      continue;
    }
    if (arg === "--write") {
      selectedModes.push("write");
      continue;
    }
    if (arg === "--format") {
      const format = requireValue(argv, index, arg);
      if (format !== "json") {
        throw new Error("Only --format json is supported.");
      }
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (selectedModes.length > 1) {
    throw new Error(
      "Use only one of --prove-rollback, --verify-only, or --write.",
    );
  }

  return {
    databaseUrl,
    manifestPath,
    mode: selectedModes[0] ?? "dry-run",
  };
}

export function assertLocalContainmentDatabaseUrl(
  databaseUrl: string | null,
): LocalDatabaseTarget {
  if (!databaseUrl) {
    throw new Error(
      "Pass --database-url explicitly. Semantic-pointer containment never uses ambient DATABASE_URL.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(
      "--database-url must be a valid postgres:// or postgresql:// URL.",
    );
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      "--database-url must use postgres:// or postgresql://.",
    );
  }
  if (Array.from(parsed.searchParams.keys()).length > 0) {
    throw new Error(
      "Refusing database URL query parameters or target overrides. Use a plain local Postgres URL.",
    );
  }

  const host = parsed.hostname;
  if (!["", "localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    throw new Error(
      "Refusing semantic-pointer containment against a non-local database.",
    );
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (!database) {
    throw new Error("--database-url must include a database name.");
  }
  if (PRODUCTION_DATABASE_MARKER_PATTERN.test(database)) {
    throw new Error(
      "Refusing semantic-pointer containment against a production-like database name.",
    );
  }
  if (!LOCAL_DATABASE_MARKER_PATTERN.test(database)) {
    throw new Error(
      "Refusing semantic-pointer containment unless the database name contains a local or test marker.",
    );
  }

  const port = parsed.port ? Number(parsed.port) : 5432;
  if (!Number.isSafeInteger(port) || port <= 0 || port > 65535) {
    throw new Error("--database-url has an invalid Postgres port.");
  }

  return {
    database,
    host: host === "" || host === "localhost" ? "127.0.0.1" : host.replace(/^\[|\]$/gu, ""),
    ...(parsed.password
      ? { password: decodeURIComponent(parsed.password) }
      : {}),
    port,
    ...(parsed.username ? { user: decodeURIComponent(parsed.username) } : {}),
  };
}

export function isLoopbackPostgresServerAddress(
  serverAddress: string | null,
): boolean {
  if (serverAddress === null) return true;
  const address = serverAddress.split("/", 1)[0] ?? "";
  return LOCAL_SERVER_ADDRESSES.has(address);
}

export function selectQuarantineTargets(
  rows: GeneratedInsightCandidateRow[],
  manifest: SemanticPointerQuarantineManifest,
): QuarantineTargetRow[] {
  const entriesByPair = new Map(
    manifest.entries.map((entry) => [
      buildSemanticPointerPairKey(
        entry.pointerId,
        entry.canonicalProductId,
      ),
      entry,
    ]),
  );
  const targets: QuarantineTargetRow[] = [];

  for (const row of rows) {
    const sourcePair = parseGeneratedExactSourceKey(row.source_key);
    const metadata = isRecord(row.metadata) ? row.metadata : null;
    const anchorPair = parseAnchorFamilyKey(metadata?.anchorFamilyKey);
    const evidenceRefs = Array.isArray(metadata?.evidenceRefs)
      ? metadata.evidenceRefs
      : [];
    const pointerIds = new Set<string>();
    const canonicalProductIds = new Set<string>();

    addPairClaims(sourcePair, pointerIds, canonicalProductIds);
    addPairClaims(anchorPair, pointerIds, canonicalProductIds);
    addCanonicalClaim(row.canonical_product_id, canonicalProductIds);
    addPointerClaim(metadata?.pointerId, pointerIds);
    if (isRecord(metadata?.semanticPointer)) {
      addPointerClaim(metadata.semanticPointer.pointerId, pointerIds);
    }
    for (const evidenceRef of evidenceRefs) {
      if (typeof evidenceRef !== "string") continue;
      if (evidenceRef.startsWith("pointer:")) {
        addPointerClaim(evidenceRef.slice("pointer:".length), pointerIds);
      }
      if (evidenceRef.startsWith("canonical_product:")) {
        addCanonicalClaim(
          evidenceRef.slice("canonical_product:".length),
          canonicalProductIds,
        );
      }
    }

    const relevantEntries = manifest.entries.filter((entry) => {
      const pairKey = buildSemanticPointerPairKey(
        entry.pointerId,
        entry.canonicalProductId,
      );
      return (
        (classifySemanticPointerRowOwnership(row, entry.pointerId) !==
          "unrelated" &&
          canonicalProductIds.has(entry.canonicalProductId)) ||
        pairKeyOf(sourcePair) === pairKey ||
        pairKeyOf(anchorPair) === pairKey ||
        (pointerIds.has(entry.pointerId) &&
          canonicalProductIds.has(entry.canonicalProductId))
      );
    });

    if (relevantEntries.length === 0) continue;
    if (relevantEntries.length !== 1) {
      throw new Error(
        `Generated insight row ${row.id} claims multiple quarantined pairs.`,
      );
    }

    const entry = relevantEntries[0];
    const expectedPair: ParsedPointerPair = {
      canonicalProductId: entry.canonicalProductId,
      pointerId: entry.pointerId,
    };
    const errors: string[] = [];

    if (!row.active) errors.push("row_is_not_active");
    if (row.match_scope !== "exact_only") errors.push("non_exact_match_scope");
    if (!samePair(sourcePair, expectedPair)) {
      errors.push("source_key_pair_mismatch");
    }
    if (row.canonical_product_id !== entry.canonicalProductId) {
      errors.push("row_canonical_product_id_mismatch");
    }
    if (row.product_name !== entry.canonicalName) {
      errors.push("canonical_name_mismatch");
    }
    if (!metadata) {
      errors.push("missing_metadata");
    } else {
      if (metadata.scopeType !== "exact_product") {
        errors.push("metadata_scope_mismatch");
      }
      if (
        "pointerId" in metadata &&
        (typeof metadata.pointerId !== "string" ||
          !POINTER_ID_PATTERN.test(metadata.pointerId))
      ) {
        errors.push("invalid_metadata_pointer_id");
      }
      if (
        "semanticPointer" in metadata &&
        !isRecord(metadata.semanticPointer)
      ) {
        errors.push("invalid_semantic_pointer_metadata");
      } else if (
        isRecord(metadata.semanticPointer) &&
        "pointerId" in metadata.semanticPointer &&
        (typeof metadata.semanticPointer.pointerId !== "string" ||
          !POINTER_ID_PATTERN.test(metadata.semanticPointer.pointerId))
      ) {
        errors.push("invalid_semantic_pointer_id");
      }
      if (!samePair(anchorPair, expectedPair)) {
        errors.push("anchor_family_pair_mismatch");
      }
      if (!Array.isArray(metadata.evidenceRefs)) {
        errors.push("missing_evidence_refs");
      } else if (metadata.evidenceRefs.some((value) => typeof value !== "string")) {
        errors.push("invalid_evidence_refs");
      }
      if (!evidenceRefs.includes(`pointer:${entry.pointerId}`)) {
        errors.push("missing_pointer_evidence");
      }
      if (
        !evidenceRefs.includes(
          `canonical_product:${entry.canonicalProductId}`,
        )
      ) {
        errors.push("missing_canonical_product_evidence");
      }
      if (
        evidenceRefs.some(
          (evidenceRef) =>
            typeof evidenceRef === "string" &&
            evidenceRef.startsWith("pointer:") &&
            !POINTER_ID_PATTERN.test(evidenceRef.slice("pointer:".length)),
        )
      ) {
        errors.push("invalid_pointer_evidence");
      }
      if (
        evidenceRefs.some(
          (evidenceRef) =>
            typeof evidenceRef === "string" &&
            evidenceRef.startsWith("canonical_product:") &&
            !CANONICAL_PRODUCT_ID_PATTERN.test(
              evidenceRef.slice("canonical_product:".length),
            ),
        )
      ) {
        errors.push("invalid_canonical_product_evidence");
      }
      if (metadata.semanticQuarantine !== undefined) {
        errors.push("active_row_already_has_quarantine_marker");
      }
    }
    if (
      Array.from(pointerIds).some(
        (pointerId) => pointerId !== entry.pointerId,
      )
    ) {
      errors.push("pointer_provenance_conflict");
    }
    if (
      Array.from(canonicalProductIds).some(
        (canonicalProductId) =>
          canonicalProductId !== entry.canonicalProductId,
      )
    ) {
      errors.push("canonical_product_provenance_conflict");
    }

    if (errors.length > 0) {
      throw new Error(
        `Refusing to quarantine generated insight row ${row.id}: ${Array.from(new Set(errors)).join(",")}`,
      );
    }

    const pairKey = buildSemanticPointerPairKey(
      entry.pointerId,
      entry.canonicalProductId,
    );
    if (!entriesByPair.has(pairKey)) {
      throw new Error(`Quarantine pair disappeared while selecting ${pairKey}.`);
    }
    targets.push({
      ...row,
      entry,
      entryHash: buildSemanticPointerQuarantineEntryHash(entry),
      pairKey,
      pointerId: entry.pointerId,
    });
  }

  return targets.sort((left, right) => compareBigintText(left.id, right.id));
}

async function executeContainment(
  client: PgClient,
  options: ContainmentCliOptions,
  identity: DatabaseIdentity,
  initialManifest: LoadedManifest,
): Promise<ContainmentReport> {
  const preflight = await captureStableState(client, initialManifest.manifest);
  const operationId = randomUUID();
  let transactionOpen = false;
  let backup: BackupReport | null = null;

  try {
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    transactionOpen = true;
    await acquireGeneratedInsightLock(client);

    const lockedManifest = await loadManifest(initialManifest.manifestPath);
    assertManifestUnchanged(initialManifest, lockedManifest);

    const locked = await captureCurrentState(
      client,
      lockedManifest.manifest,
      preflight.activeTargets.map((row) => row.id),
    );
    assertCapturedStateUnchanged(preflight, locked);
    await lockExactTargetRows(client, locked.activeTargets);
    const lockedTargetRows = await fetchRowsByIds(
      client,
      locked.activeTargets.map((row) => row.id),
    );
    if (hashSnapshotRows(lockedTargetRows).hash !== locked.targetSnapshot.hash) {
      throw new Error("Target rows drifted while acquiring row locks.");
    }

    if (options.mode === "dry-run") {
      await assertManifestStillUnchanged(initialManifest);
      await client.query("ROLLBACK");
      transactionOpen = false;
      return buildReport({
        backup: null,
        identity,
        initialManifest,
        mode: options.mode,
        mutationAttempted: false,
        operationId: null,
        postActiveCount: locked.activeTargets.length,
        postTargetHash: locked.targetSnapshot.hash,
        preflight,
        rollbackRestored: null,
        status: "dry_run_ready",
        updatedIds: [],
        unrelatedUnchanged: true,
      });
    }

    if (options.mode === "verify-only") {
      if (locked.activeTargets.length > 0) {
        throw new Error(
          `Semantic-pointer quarantine verification failed: ${locked.activeTargets.length} active quarantined generated insight row(s) remain.`,
        );
      }
      await assertManifestStillUnchanged(initialManifest);
      await client.query("ROLLBACK");
      transactionOpen = false;
      return buildReport({
        backup: null,
        identity,
        initialManifest,
        mode: options.mode,
        mutationAttempted: false,
        operationId: null,
        postActiveCount: 0,
        postTargetHash: locked.targetSnapshot.hash,
        preflight,
        rollbackRestored: null,
        status: "verified",
        updatedIds: [],
        unrelatedUnchanged: true,
      });
    }

    if (locked.activeTargets.length === 0) {
      if (options.mode === "prove-rollback") {
        throw new Error(
          "--prove-rollback requires at least one active quarantined row to exercise and restore.",
        );
      }
      await assertManifestStillUnchanged(initialManifest);
      await client.query("COMMIT");
      transactionOpen = false;
      return buildReport({
        backup: null,
        identity,
        initialManifest,
        mode: options.mode,
        mutationAttempted: false,
        operationId: null,
        postActiveCount: 0,
        postTargetHash: locked.targetSnapshot.hash,
        preflight,
        rollbackRestored: null,
        status: "already_contained",
        updatedIds: [],
        unrelatedUnchanged: true,
      });
    }

    const backupTableName = buildBackupTableName();
    await createBackupTable(
      client,
      backupTableName,
      locked.activeTargets.map((row) => row.id),
    );
    const backupSnapshot = await fetchTableSnapshot(client, backupTableName);
    if (
      backupSnapshot.count !== locked.targetSnapshot.count ||
      backupSnapshot.hash !== locked.targetSnapshot.hash
    ) {
      throw new Error("Backup count or hash does not match the locked targets.");
    }
    backup = {
      hash: backupSnapshot.hash,
      persisted: options.mode === "write",
      rowCount: backupSnapshot.count,
      tableName: backupTableName,
    };

    const appliedAt = new Date().toISOString();
    const updatedIds = await deactivateExactTargets(client, {
      appliedAt,
      manifest: lockedManifest.manifest,
      mode: options.mode,
      operationId,
      targets: locked.activeTargets,
    });
    const expectedIds = sortedIds(locked.activeTargets.map((row) => row.id));
    if (!sameStringArray(updatedIds, expectedIds)) {
      throw new Error("The update did not change exactly the locked target IDs.");
    }

    const postRows = await fetchRowsByIds(client, expectedIds);
    assertContainedMarkers(
      postRows,
      locked.activeTargets,
      lockedManifest.manifest,
      operationId,
    );
    const postActiveTargets = selectQuarantineTargets(
      await fetchActiveQuarantineCandidates(client),
      lockedManifest.manifest,
    );
    if (postActiveTargets.length !== 0) {
      throw new Error(
        `${postActiveTargets.length} active quarantined generated insight row(s) remain after the update.`,
      );
    }
    const postUnrelated = await fetchInventorySnapshot(client, expectedIds);
    const unrelatedUnchanged =
      postUnrelated.count === locked.unrelatedSnapshot.count &&
      postUnrelated.hash === locked.unrelatedSnapshot.hash;
    if (!unrelatedUnchanged) {
      throw new Error("Unrelated insight inventory changed during containment.");
    }
    await assertManifestStillUnchanged(initialManifest);

    if (options.mode === "prove-rollback") {
      await client.query("ROLLBACK");
      transactionOpen = false;
      const rollbackReadback = await withReadOnlySnapshot(client, async () => {
        const restored = await captureCurrentState(
          client,
          initialManifest.manifest,
          expectedIds,
        );
        const restoredTargetHash = hashSnapshotRows(
          await fetchRowsByIds(client, expectedIds),
        ).hash;
        return {
          backupExists: await tableExists(client, backupTableName),
          restored,
          restoredTargetHash,
        };
      });
      const { restored, restoredTargetHash } = rollbackReadback;
      const rollbackRestored =
        restoredTargetHash === preflight.targetSnapshot.hash &&
        restored.unrelatedSnapshot.count === preflight.unrelatedSnapshot.count &&
        restored.unrelatedSnapshot.hash === preflight.unrelatedSnapshot.hash &&
        sameStringArray(
          sortedIds(restored.activeTargets.map((row) => row.id)),
          expectedIds,
        );
      if (!rollbackRestored) {
        throw new Error("Rollback proof did not restore the original inventory hashes.");
      }
      if (rollbackReadback.backupExists) {
        throw new Error("Rollback proof unexpectedly persisted its backup table.");
      }
      return buildReport({
        backup: { ...backup, persisted: false },
        identity,
        initialManifest,
        mode: options.mode,
        mutationAttempted: true,
        operationId,
        postActiveCount: restored.activeTargets.length,
        postTargetHash: restoredTargetHash,
        preflight,
        rollbackRestored,
        status: "rollback_proved",
        updatedIds,
        unrelatedUnchanged: true,
      });
    }

    await client.query("COMMIT");
    transactionOpen = false;
    const committedReadback = await withReadOnlySnapshot(client, async () => {
      const readback = await captureCurrentState(
        client,
        initialManifest.manifest,
        expectedIds,
      );
      const readbackRows = await fetchRowsByIds(client, expectedIds);
      const readbackBackup = await fetchTableSnapshot(client, backupTableName);
      return { readback, readbackBackup, readbackRows };
    });
    const { readback, readbackBackup, readbackRows } = committedReadback;
    assertContainedMarkers(
      readbackRows,
      locked.activeTargets,
      initialManifest.manifest,
      operationId,
    );
    if (
      readbackBackup.count !== backup.rowCount ||
      readbackBackup.hash !== backup.hash
    ) {
      throw new Error("Persisted backup failed post-commit readback.");
    }
    if (readback.activeTargets.length !== 0) {
      throw new Error("Post-commit readback found active quarantined rows.");
    }
    const readbackUnrelatedUnchanged =
      readback.unrelatedSnapshot.count === preflight.unrelatedSnapshot.count &&
      readback.unrelatedSnapshot.hash === preflight.unrelatedSnapshot.hash;
    if (!readbackUnrelatedUnchanged) {
      throw new Error("Post-commit unrelated-inventory readback changed.");
    }

    return buildReport({
      backup,
      identity,
      initialManifest,
      mode: options.mode,
      mutationAttempted: true,
      operationId,
      postActiveCount: 0,
      postTargetHash: hashSnapshotRows(readbackRows).hash,
      preflight,
      rollbackRestored: null,
      status: "contained",
      updatedIds,
      unrelatedUnchanged: true,
    });
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original fail-closed error.
      }
    }
    throw error;
  }
}

async function captureStableState(
  client: PgClient,
  manifest: SemanticPointerQuarantineManifest,
  excludedTargetIds?: string[],
): Promise<CapturedContainmentState> {
  return withReadOnlySnapshot(client, () =>
    captureCurrentState(client, manifest, excludedTargetIds),
  );
}

async function withReadOnlySnapshot<Value>(
  client: PgClient,
  action: () => Promise<Value>,
): Promise<Value> {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    const value = await action();
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function captureCurrentState(
  client: PgClient,
  manifest: SemanticPointerQuarantineManifest,
  excludedTargetIds?: string[],
): Promise<CapturedContainmentState> {
  const activeTargets = selectQuarantineTargets(
    await fetchActiveQuarantineCandidates(client),
    manifest,
  );
  const targetIds = excludedTargetIds ?? activeTargets.map((row) => row.id);
  return {
    activeTargets,
    targetSnapshot: hashSnapshotRows(activeTargets),
    unrelatedSnapshot: await fetchInventorySnapshot(client, targetIds),
  };
}

async function fetchActiveQuarantineCandidates(
  client: PgClient,
): Promise<GeneratedInsightCandidateRow[]> {
  const result = await client.query<GeneratedInsightCandidateRow>(
    `
      SELECT
        insight.id::text AS id,
        insight.canonical_product_id::text AS canonical_product_id,
        insight.source_key,
        insight.match_scope,
        insight.active,
        insight.metadata,
        insight.product_name,
        to_jsonb(insight) - 'id' AS row_snapshot
      FROM insights AS insight
      WHERE insight.active = true
      ORDER BY insight.id::text
    `,
  );
  return result.rows;
}

async function fetchRowsByIds(
  client: PgClient,
  ids: string[],
): Promise<GeneratedInsightCandidateRow[]> {
  if (ids.length === 0) return [];
  const result = await client.query<GeneratedInsightCandidateRow>(
    `
      SELECT
        insight.id::text AS id,
        insight.canonical_product_id::text AS canonical_product_id,
        insight.source_key,
        insight.match_scope,
        insight.active,
        insight.metadata,
        insight.product_name,
        to_jsonb(insight) - 'id' AS row_snapshot
      FROM insights AS insight
      WHERE insight.id = ANY($1::bigint[])
      ORDER BY insight.id
    `,
    [ids],
  );
  return result.rows;
}

async function fetchInventorySnapshot(
  client: PgClient,
  excludedIds: string[],
): Promise<RowSnapshot> {
  const result = await client.query<{
    id: string;
    row_snapshot: Record<string, unknown>;
  }>(
    `
      SELECT
        insight.id::text AS id,
        to_jsonb(insight) - 'id' AS row_snapshot
      FROM insights AS insight
      WHERE NOT (insight.id = ANY($1::bigint[]))
      ORDER BY insight.id
    `,
    [excludedIds],
  );
  return hashSnapshotRows(result.rows);
}

async function fetchTableSnapshot(
  client: PgClient,
  tableName: string,
): Promise<RowSnapshot> {
  const table = quoteBackupTableName(tableName);
  const result = await client.query<{
    id: string;
    row_snapshot: Record<string, unknown>;
  }>(`
    SELECT
      item.id::text AS id,
      to_jsonb(item) - 'id' AS row_snapshot
    FROM ${table} AS item
    ORDER BY item.id
  `);
  return hashSnapshotRows(result.rows);
}

async function acquireGeneratedInsightLock(client: PgClient): Promise<void> {
  const result = await client.query<{ acquired: boolean }>(
    "SELECT pg_try_advisory_xact_lock($1::bigint) AS acquired",
    [GENERATED_INSIGHT_TRANSACTION_LOCK_KEY],
  );
  if (result.rows[0]?.acquired !== true) {
    throw new Error(
      "Another generated-insight migration currently holds the global transaction lock.",
    );
  }
}

async function lockExactTargetRows(
  client: PgClient,
  targets: QuarantineTargetRow[],
): Promise<void> {
  if (targets.length === 0) return;
  const result = await client.query<{ id: string }>(
    `
      SELECT id::text AS id
      FROM insights
      WHERE id = ANY($1::bigint[])
      ORDER BY id
      FOR UPDATE
    `,
    [targets.map((row) => row.id)],
  );
  if (
    !sameStringArray(
      sortedIds(result.rows.map((row) => row.id)),
      sortedIds(targets.map((row) => row.id)),
    )
  ) {
    throw new Error("Unable to row-lock exactly the quarantine targets.");
  }
}

async function createBackupTable(
  client: PgClient,
  tableName: string,
  targetIds: string[],
): Promise<void> {
  const table = quoteBackupTableName(tableName);
  await client.query(
    `
      CREATE TABLE ${table} AS
      SELECT *
      FROM insights
      WHERE id = ANY($1::bigint[])
      ORDER BY id
    `,
    [targetIds],
  );
}

async function deactivateExactTargets(
  client: PgClient,
  input: {
    appliedAt: string;
    manifest: SemanticPointerQuarantineManifest;
    mode: "prove-rollback" | "write";
    operationId: string;
    targets: QuarantineTargetRow[];
  },
): Promise<string[]> {
  const targetPayload = input.targets.map((target) => ({
    canonical_product_id: target.entry.canonicalProductId,
    entry_hash: target.entryHash,
    id: target.id,
    pointer_id: target.entry.pointerId,
  }));
  const result = await client.query<{ id: string }>(
    `
      UPDATE insights AS insight
      SET
        active = false,
        updated_at = CURRENT_TIMESTAMP,
        metadata = COALESCE(insight.metadata, '{}'::jsonb) ||
          jsonb_build_object(
            'semanticQuarantine',
            jsonb_build_object(
              'appliedAt', $2::text,
              'canonicalProductId', target.canonical_product_id,
              'containedBy', $3::text,
              'entryHash', target.entry_hash,
              'manifestHash', $4::text,
              'manifestRevision', $5::integer,
              'mode', $6::text,
              'operationId', $7::text,
              'pointerId', target.pointer_id
            )
          )
      FROM jsonb_to_recordset($1::jsonb) AS target(
        id text,
        pointer_id text,
        canonical_product_id text,
        entry_hash text
      )
      WHERE insight.id = target.id::bigint
        AND insight.active = true
        AND insight.canonical_product_id = target.canonical_product_id::bigint
      RETURNING insight.id::text AS id
    `,
    [
      JSON.stringify(targetPayload),
      input.appliedAt,
      CONTAINMENT_SCRIPT_VERSION,
      input.manifest.manifestHash,
      input.manifest.revision,
      input.mode,
      input.operationId,
    ],
  );
  return sortedIds(result.rows.map((row) => row.id));
}

function assertContainedMarkers(
  rows: GeneratedInsightCandidateRow[],
  targets: QuarantineTargetRow[],
  manifest: SemanticPointerQuarantineManifest,
  operationId: string,
): void {
  const targetsById = new Map(targets.map((target) => [target.id, target]));
  if (rows.length !== targets.length) {
    throw new Error("Contained-row readback count does not match target count.");
  }

  for (const row of rows) {
    const target = targetsById.get(row.id);
    const marker = isRecord(row.metadata?.semanticQuarantine)
      ? row.metadata.semanticQuarantine
      : null;
    if (
      !target ||
      row.active !== false ||
      !marker ||
      marker.canonicalProductId !== target.entry.canonicalProductId ||
      marker.containedBy !== CONTAINMENT_SCRIPT_VERSION ||
      marker.entryHash !== target.entryHash ||
      marker.manifestHash !== manifest.manifestHash ||
      marker.manifestRevision !== manifest.revision ||
      marker.operationId !== operationId ||
      marker.pointerId !== target.entry.pointerId
    ) {
      throw new Error(`Contained-row readback failed for insight ${row.id}.`);
    }
  }
}

async function readAndValidateDatabaseIdentity(
  client: PgClient,
  target: LocalDatabaseTarget,
): Promise<DatabaseIdentity> {
  const result = await client.query<{
    database: string;
    server_address: string | null;
    server_port: number | null;
  }>(`
    SELECT
      current_database() AS database,
      inet_server_addr()::text AS server_address,
      inet_server_port() AS server_port
  `);
  const row = result.rows[0];
  if (!row || row.database !== target.database) {
    throw new Error("Connected database identity does not match the local URL.");
  }
  if (
    !isLoopbackPostgresServerAddress(row.server_address)
  ) {
    throw new Error("Connected Postgres server is not loopback-local.");
  }
  if (
    PRODUCTION_DATABASE_MARKER_PATTERN.test(row.database) ||
    !LOCAL_DATABASE_MARKER_PATTERN.test(row.database)
  ) {
    throw new Error("Connected database does not satisfy the local-only name gate.");
  }
  return {
    database: row.database,
    localOnlyEnforced: true,
    serverAddress: row.server_address,
    serverPort: row.server_port,
    transport: row.server_address === null ? "local_unix_socket" : "local_tcp",
  };
}

function createClient(target: LocalDatabaseTarget): PgClient {
  return new Client({
    database: target.database,
    host: target.host,
    ...(target.password ? { password: target.password } : {}),
    port: target.port,
    ssl: false,
    ...(target.user ? { user: target.user } : {}),
  });
}

async function loadManifest(manifestPath: string): Promise<LoadedManifest> {
  let raw: string;
  let parsed: unknown;
  try {
    raw = await readFile(manifestPath, "utf8");
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `Unable to read semantic pointer quarantine manifest: ${errorMessage(error)}`,
    );
  }
  const validation = validateSemanticPointerQuarantineManifest(parsed);
  if (!validation.valid || !validation.manifest) {
    throw new Error(
      `Invalid semantic pointer quarantine manifest: ${validation.errors.join("; ")}`,
    );
  }
  return {
    artifactFileHash: sha256(raw),
    manifest: validation.manifest,
    manifestPath,
  };
}

function assertManifestUnchanged(
  expected: LoadedManifest,
  actual: LoadedManifest,
): void {
  if (
    actual.artifactFileHash !== expected.artifactFileHash ||
    actual.manifest.manifestHash !== expected.manifest.manifestHash ||
    actual.manifest.revision !== expected.manifest.revision
  ) {
    throw new Error("Quarantine manifest drifted before the locked mutation.");
  }
}

async function assertManifestStillUnchanged(
  expected: LoadedManifest,
): Promise<void> {
  assertManifestUnchanged(expected, await loadManifest(expected.manifestPath));
}

function assertCapturedStateUnchanged(
  expected: CapturedContainmentState,
  actual: CapturedContainmentState,
): void {
  if (
    expected.targetSnapshot.count !== actual.targetSnapshot.count ||
    expected.targetSnapshot.hash !== actual.targetSnapshot.hash ||
    expected.unrelatedSnapshot.count !== actual.unrelatedSnapshot.count ||
    expected.unrelatedSnapshot.hash !== actual.unrelatedSnapshot.hash
  ) {
    throw new Error(
      "Insight inventory drifted between preflight and the locked transaction.",
    );
  }
}

function buildReport(input: {
  backup: BackupReport | null;
  identity: DatabaseIdentity;
  initialManifest: LoadedManifest;
  mode: ContainmentMode;
  mutationAttempted: boolean;
  operationId: string | null;
  postActiveCount: number;
  postTargetHash: string;
  preflight: CapturedContainmentState;
  rollbackRestored: boolean | null;
  status: ContainmentReport["status"];
  unrelatedUnchanged: boolean;
  updatedIds: string[];
}): ContainmentReport {
  const targetIds = sortedIds(input.preflight.activeTargets.map((row) => row.id));
  const targetPairs = Array.from(
    new Set(input.preflight.activeTargets.map((row) => row.pairKey)),
  ).sort(compareText);
  return {
    artifactKind: CONTAINMENT_ARTIFACT_KIND,
    artifactVersion: CONTAINMENT_ARTIFACT_VERSION,
    backup: input.backup,
    database: input.identity,
    lock: {
      acquired: true,
      key: GENERATED_INSIGHT_TRANSACTION_LOCK_KEY,
    },
    manifest: {
      artifactFileHash: input.initialManifest.artifactFileHash,
      entryCount: input.initialManifest.manifest.entries.length,
      manifestHash: input.initialManifest.manifest.manifestHash,
      manifestPath: input.initialManifest.manifestPath,
      releaseRecordCount:
        input.initialManifest.manifest.releaseRecords.length,
      revision: input.initialManifest.manifest.revision,
    },
    mode: input.mode,
    mutation: {
      attempted: input.mutationAttempted,
      operationId: input.operationId,
      updatedIds: input.updatedIds,
      updatedRowCount: input.updatedIds.length,
    },
    preflight: {
      activeTargetCount: targetIds.length,
      targetIds,
      targetPairs,
      targetSnapshotHash: input.preflight.targetSnapshot.hash,
      unrelatedInventoryCount: input.preflight.unrelatedSnapshot.count,
      unrelatedInventoryHash: input.preflight.unrelatedSnapshot.hash,
    },
    status: input.status,
    verification: {
      activeQuarantinedRowCountInTransaction:
        input.mutationAttempted ? 0 : input.preflight.activeTargets.length,
      exactChangedIds:
        !input.mutationAttempted ||
        sameStringArray(input.updatedIds, targetIds),
      manifestStableUnderLock: true,
      postTransactionActiveQuarantinedRowCount: input.postActiveCount,
      postTransactionTargetHash: input.postTargetHash,
      rollbackRestoredOriginalTargetHash: input.rollbackRestored,
      unrelatedInventoryUnchanged: input.unrelatedUnchanged,
    },
  };
}

function parseGeneratedExactSourceKey(
  sourceKey: string | null,
): ParsedPointerPair | null {
  if (typeof sourceKey !== "string") return null;
  const segments = sourceKey.split(":");
  if (
    segments.length !== 6 ||
    segments[0] !== "generated" ||
    !/^v[1-9][0-9]*$/u.test(segments[1] ?? "") ||
    segments[2] !== "exact_product"
  ) {
    return null;
  }
  return parseAnchorFamilyKey(segments[3]);
}

function parseAnchorFamilyKey(value: unknown): ParsedPointerPair | null {
  if (typeof value !== "string" || !value.startsWith("cp_")) return null;
  const lastSeparator = value.lastIndexOf("_");
  if (lastSeparator <= 3) return null;
  const pointerId = value.slice(3, lastSeparator);
  const canonicalProductId = value.slice(lastSeparator + 1);
  if (
    !POINTER_ID_PATTERN.test(pointerId) ||
    !CANONICAL_PRODUCT_ID_PATTERN.test(canonicalProductId)
  ) {
    return null;
  }
  return { canonicalProductId, pointerId };
}

function addPairClaims(
  pair: ParsedPointerPair | null,
  pointerIds: Set<string>,
  canonicalProductIds: Set<string>,
): void {
  if (!pair) return;
  pointerIds.add(pair.pointerId);
  canonicalProductIds.add(pair.canonicalProductId);
}

function addPointerClaim(value: unknown, claims: Set<string>): void {
  if (typeof value === "string" && POINTER_ID_PATTERN.test(value)) {
    claims.add(value);
  }
}

function addCanonicalClaim(value: unknown, claims: Set<string>): void {
  if (
    typeof value === "string" &&
    CANONICAL_PRODUCT_ID_PATTERN.test(value)
  ) {
    claims.add(value);
  }
}

function samePair(
  left: ParsedPointerPair | null,
  right: ParsedPointerPair,
): boolean {
  return (
    left?.pointerId === right.pointerId &&
    left.canonicalProductId === right.canonicalProductId
  );
}

function pairKeyOf(pair: ParsedPointerPair | null): string | null {
  return pair
    ? buildSemanticPointerPairKey(pair.pointerId, pair.canonicalProductId)
    : null;
}

function hashSnapshotRows(
  rows: Array<{
    id: string;
    row_snapshot: Record<string, unknown>;
  }>,
): RowSnapshot {
  const sorted = [...rows].sort((left, right) =>
    compareBigintText(left.id, right.id),
  );
  const hash = createHash("sha256");
  for (const row of sorted) {
    hash.update(row.id);
    hash.update("\0");
    hash.update(stableJson(row.row_snapshot));
    hash.update("\n");
  }
  return {
    count: sorted.length,
    hash: `sha256:${hash.digest("hex")}`,
    rows: sorted.map((row) => ({
      id: row.id,
      row_snapshot: row.row_snapshot,
    })),
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (!isRecord(value)) {
    return value === undefined ? "null" : JSON.stringify(value);
  }
  return `{${Object.keys(value)
    .sort(compareText)
    .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
    .join(",")}}`;
}

export function buildBackupTableName(): string {
  const timestamp = new Date()
    .toISOString()
    .replace(/[-:.]/gu, "")
    .toLowerCase();
  const tableName =
    `insights_semantic_q_backup_${timestamp}_${randomUUID().replace(/-/gu, "").slice(0, 12)}`;
  if (Buffer.byteLength(tableName, "utf8") > POSTGRES_IDENTIFIER_MAX_BYTES) {
    throw new Error("Semantic-quarantine backup table name exceeds PostgreSQL's identifier limit.");
  }
  return tableName;
}

function quoteBackupTableName(tableName: string): string {
  if (!BACKUP_TABLE_PATTERN.test(tableName)) {
    throw new Error("Unsafe semantic-quarantine backup table identifier.");
  }
  return `"${tableName}"`;
}

async function tableExists(client: PgClient, tableName: string): Promise<boolean> {
  quoteBackupTableName(tableName);
  const result = await client.query<{ relation: string | null }>(
    "SELECT to_regclass($1)::text AS relation",
    [tableName],
  );
  return typeof result.rows[0]?.relation === "string";
}

function sortedIds(ids: string[]): string[] {
  return [...ids].sort(compareBigintText);
}

function compareBigintText(left: string, right: string): number {
  const leftValue = BigInt(left);
  const rightValue = BigInt(right);
  return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
}

function compareText(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

function sameStringArray(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sha256(value: string): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function printHelp(): void {
  process.stdout.write(`Local semantic-pointer quarantine containment

Usage:
  pnpm insights:quarantine:pointers -- --database-url postgresql:///meital_combined_top10_local_20260629

Modes (mutually exclusive; default is dry-run):
  --prove-rollback       Back up and deactivate targets inside a transaction, then roll back and prove restoration.
  --write                Back up and deactivate only exact quarantined generated-insight rows.
  --verify-only          Exit non-zero if any quarantined generated-insight row remains active.

Options:
  --database-url <url>   Required plain local Postgres URL. Ambient DATABASE_URL and non-local overrides are ignored.
  --quarantine-manifest <path>
                         Validated exact-pair quarantine manifest.
  --format json          Emit the JSON report (the only supported format).
`);
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  main().catch((error: unknown) => {
    process.stderr.write(`${errorMessage(error)}\n`);
    process.exitCode = 1;
  });
}
