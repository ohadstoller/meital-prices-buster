#!/usr/bin/env tsx
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  assertPromotionCandidatesMatchCorpus,
  assertPromotionEvidenceMatchesCorpus,
  assertPromotionLiveStateMatchesPacket,
  assertSemanticPointerPromotionPacket,
  buildSemanticPointerDatabaseIdentityHash,
  buildSemanticPointerPromotionDiff,
  candidateReleaseEvidence,
  readSemanticPointerCorpusEvidence,
  sha256FileContents,
  type SemanticPointerLiveState,
  type SemanticPointerPromotionPacket,
  type SemanticPointerPromotionTargetDatabase,
} from "../../src/lib/product-insights/semantic-pointer-promotion";
import {
  buildSemanticPointerQuarantineIndex,
  isSemanticPointerPairQuarantined,
  validateSemanticPointerQuarantineManifest,
  type SemanticPointerQuarantineIndex,
  type SemanticPointerQuarantineManifest,
} from "../../src/lib/product-insights/semantic-pointer-quarantine";
import {
  assertSemanticPointerCorpusEvaluationMatchesCases,
  buildSemanticPointerCorpusAttestationBinding,
  semanticCorpusHash,
  validateSemanticPointerCorpusHumanAttestation,
  type SemanticPointerCorpusCase,
  type SemanticPointerCorpusHumanAttestation,
} from "../../src/lib/product-insights/semantic-pointer-corpus";
import {
  buildInsightPointerCandidateClaimIndex,
  buildInsightPointerProof,
  INSIGHT_POINTER_PROOF_SPECS,
} from "../../src/lib/product-insights/insight-pointer-proof";
import type { SemanticPointerAggregateStatus } from "../../src/lib/product-insights/semantic-pointer-classifier";
import { classifySemanticPointerRowOwnership } from "../../src/lib/product-insights/semantic-pointer-provenance";
import {
  acquireGeneratedInsightPromotionEpoch,
  GENERATED_INSIGHT_TRANSACTION_LOCK_KEY,
  withGeneratedInsightPromotionEpoch,
} from "../../src/lib/product-insights/generated-insight-epoch";
import { queryOperationalCatalogEvidence } from "./generate-insight-pointer-proof";
import { readFrozenFishHumanAttestationFile } from "./generate-frozen-fish-gold-corpus";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PromotionPgClient;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_POINTER_ID = "frozen_fish";
const DEFAULT_PACKET_PATH = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12/promotion-packet.json",
);
const DEFAULT_CORPUS_MANIFEST_PATH = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/manifest.json",
);
const DEFAULT_CORPUS_EVALUATION_PATH = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/evaluation.json",
);
const DEFAULT_QUARANTINE_MANIFEST_PATH = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json",
);
const ALLOWED_DATABASE_ENV_NAMES = new Set([
  "DATABASE_URL",
  "DATABASE_PUBLIC_URL",
]);
const POINTER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/u;
const CANONICAL_PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/u;
const SHA256_PATTERN = /^sha256:[a-f0-9]{64}$/u;
const BACKUP_TABLE_PATTERN =
  /^insights_semantic_v2_backup_[0-9]{8}t[0-9]{9}z_[a-f0-9]{8}$/u;
const LOCAL_DATABASE_MARKER_PATTERN = /(?:^|_)(?:local|test)(?:_|$)/iu;

export type PromotionMode =
  | "dry-run"
  | "prove-rollback"
  | "rollback-disable"
  | "verify-only"
  | "write";

export interface PromotionCliOptions {
  allowNonLocalDb: boolean;
  corpusEvaluationPath: string;
  corpusManifestPath: string;
  databaseEnv: "DATABASE_URL" | "DATABASE_PUBLIC_URL" | null;
  databaseUrl: string;
  databaseUrlSource:
    | "ambient:DATABASE_URL"
    | "cli"
    | "env:DATABASE_PUBLIC_URL"
    | "env:DATABASE_URL";
  mode: PromotionMode;
  packetPath: string;
  pointerId: string;
  quarantineManifestPath: string;
}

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

export interface PromotionPgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<Row>>;
}

export interface PromotionInsightRow {
  active: boolean;
  canonical_product_id: string | null;
  id: string;
  metadata: Record<string, unknown> | null;
  row_snapshot: Record<string, unknown>;
  source_key: string | null;
}

export interface SemanticPointerPromotionCatalogSnapshotEntry {
  aggregateStatus: SemanticPointerAggregateStatus;
  canonicalResult: string;
  canonicalName: string;
  canonicalNameConflict: boolean;
  canonicalNameHash: string;
  canonicalNormalizedName: string;
  canonicalNormalizedNameHash: string;
  canonicalProductId: string;
  decisionHash: string;
  importable: boolean;
  quarantined: boolean;
  sourceSetHash: string;
  specHash: string;
  sourceAggregate: string;
  sourceEvidenceHashes: string[];
  unresolvedPointerConflict: boolean;
}

export interface SemanticPointerPromotionConflictIndexEntry {
  activeClaimPointerIds: string[];
  canonicalProductId: string;
  generatedCandidateClaims: Array<{
    candidateHash: string;
    canonicalEvidenceHash: string;
    pointerId: string;
    sourceEvidenceHash: string;
    specHash: string;
  }>;
}

export interface SemanticPointerPromotionCatalogSnapshot {
  conflictIndex: SemanticPointerPromotionConflictIndexEntry[];
  conflictIndexHash: string;
  entries: SemanticPointerPromotionCatalogSnapshotEntry[];
  hash: string;
  pointerId: string;
  sourceOnlyDiscoveryKeys: string[];
}

interface PromotionDatabaseState extends SemanticPointerLiveState {
  activeV1Rows: PromotionInsightRow[];
  activeV2Rows: PromotionInsightRow[];
  allRows: PromotionInsightRow[];
  pointerRows: PromotionInsightRow[];
  unexpiredAffectedSessionIds: string[];
  unrelatedRows: PromotionInsightRow[];
}

export interface PromotionScanSessionRow {
  expires_at: string;
  id: string;
  matched_products: unknown;
}

export interface PromotionAffectedSessionSnapshot {
  hash: string;
  ids: string[];
  maxExpiryAt: string | null;
  rows: PromotionScanSessionRow[];
}

interface LoadedPromotionArtifacts {
  attestationFileHash: string;
  casesFileHash: string;
  corpusEvaluationFileHash: string;
  corpusManifestFileHash: string;
  corpusCases: SemanticPointerCorpusCase[];
  packet: SemanticPointerPromotionPacket;
  packetFileHash: string;
  quarantineIndex: SemanticPointerQuarantineIndex;
  quarantineManifest: SemanticPointerQuarantineManifest;
  quarantineManifestFileHash: string;
}

export interface PromotionDatabaseIdentity extends SemanticPointerPromotionTargetDatabase {
  databaseName: string;
  serverAddress: string | null;
  serverPort: number | null;
}

interface PromotionReport {
  artifactKind: "semantic_pointer_v2_promotion_report";
  artifactVersion: "1.0";
  backup: {
    hash: string;
    persisted: boolean;
    rowCount: number;
    tableName: string;
  } | null;
  database: PromotionDatabaseIdentity;
  diff: ReturnType<typeof buildSemanticPointerPromotionDiff>;
  evidence: {
    attestationFileHash: string;
    casesFileHash: string;
    corpusEvaluationFileHash: string;
    corpusManifestFileHash: string;
    hostileCorpusHash: string;
    packetFileHash: string;
    packetHash: string;
    quarantineManifestFileHash: string;
    quarantineManifestHash: string;
  };
  lock: {
    acquired: true;
    key: typeof GENERATED_INSIGHT_TRANSACTION_LOCK_KEY;
  };
  mode: PromotionMode;
  operationId: string | null;
  pointerId: string;
  status:
    | "already_promoted"
    | "dry_run_ready"
    | "promoted"
    | "rollback_proved"
    | "verified";
  verification: {
    activeV1Count: number;
    activeV2Count: number;
    activeV1V2CanonicalOverlapCount: number;
    artifactsStableUnderLock: boolean;
    candidateRowsMatchPacket: boolean;
    unexpiredAffectedSessionCount: number;
    unrelatedInventoryUnchanged: boolean;
  };
}

export type PointerDisableStatus =
  | "data_disabled_stale_sessions_pending"
  | "pointer_disabled";

interface PointerDisableReport {
  artifactKind: "semantic_pointer_v2_fail_closed_rollback_report";
  artifactVersion: "1.0";
  database: PromotionDatabaseIdentity;
  disabledRowCount: number;
  lock: {
    acquired: true;
    key: typeof GENERATED_INSIGHT_TRANSACTION_LOCK_KEY;
    tableWriteLock: true;
  };
  packetFileHash: string;
  packetHash: string;
  pointerId: string;
  sessions: {
    customerVisibleRollbackComplete: boolean;
    unexpiredAffectedSessionCount: number;
    unexpiredAffectedSessionInventoryHash: string;
    unexpiredAffectedSessionMaxExpiryAt: string | null;
  };
  status: PointerDisableStatus;
  unrelatedInventoryHash: string;
}

async function main(): Promise<void> {
  const options = parsePromotionArgs(process.argv.slice(2));
  if (options.mode === "rollback-disable") {
    const rollback = await loadRollbackPacket(options);
    const client = createClient(options.databaseUrl);
    await client.connect();
    try {
      const database = await readDatabaseIdentity(client);
      assertPromotionDatabaseIdentityMatchesPacket(rollback.packet, database);
      const report = await executeFailClosedPointerDisable(
        client,
        options,
        rollback,
        database,
      );
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } finally {
      await client.end();
    }
    return;
  }
  const artifacts = await loadPromotionArtifacts(options);
  const client = createClient(options.databaseUrl);
  await client.connect();
  try {
    const database = await readDatabaseIdentity(client);
    assertPromotionDatabaseIdentityMatchesPacket(artifacts.packet, database);
    const report = await executePromotion(client, options, artifacts, database);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await client.end();
  }
}

export function parsePromotionArgs(
  argv: string[],
  env: Readonly<Record<string, string | undefined>> = process.env,
): PromotionCliOptions {
  let allowNonLocalDb = false;
  let corpusEvaluationPath = DEFAULT_CORPUS_EVALUATION_PATH;
  let corpusManifestPath = DEFAULT_CORPUS_MANIFEST_PATH;
  let databaseEnv: PromotionCliOptions["databaseEnv"] = null;
  let databaseUrl: string | null = null;
  let databaseUrlSource: PromotionCliOptions["databaseUrlSource"] | null = null;
  let packetPath = DEFAULT_PACKET_PATH;
  let pointerId = DEFAULT_POINTER_ID;
  let quarantineManifestPath = DEFAULT_QUARANTINE_MANIFEST_PATH;
  const modes: PromotionMode[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;
    if (arg === "--database-url") {
      if (databaseEnv) {
        throw new Error("--database-url and --database-env are mutually exclusive.");
      }
      databaseUrl = requireValue(argv, index, arg);
      databaseUrlSource = "cli";
      index += 1;
    } else if (arg === "--database-env") {
      if (databaseUrlSource === "cli") {
        throw new Error("--database-url and --database-env are mutually exclusive.");
      }
      const envName = requireValue(argv, index, arg);
      if (!ALLOWED_DATABASE_ENV_NAMES.has(envName)) {
        throw new Error(
          "--database-env must be DATABASE_URL or DATABASE_PUBLIC_URL.",
        );
      }
      const selected = env[envName];
      if (!selected) {
        throw new Error(`Selected database environment variable is unset: ${envName}`);
      }
      databaseEnv = envName as PromotionCliOptions["databaseEnv"];
      databaseUrl = selected;
      databaseUrlSource = `env:${envName}` as
        PromotionCliOptions["databaseUrlSource"];
      index += 1;
    } else if (arg === "--allow-non-local-db") {
      allowNonLocalDb = true;
    } else if (arg === "--packet") {
      packetPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--corpus-manifest") {
      corpusManifestPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--corpus-evaluation") {
      corpusEvaluationPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--quarantine-manifest") {
      quarantineManifestPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--pointer") {
      pointerId = requireValue(argv, index, arg);
      index += 1;
    } else if (arg === "--dry-run") {
      modes.push("dry-run");
    } else if (arg === "--prove-rollback") {
      modes.push("prove-rollback");
    } else if (arg === "--rollback-disable") {
      modes.push("rollback-disable");
    } else if (arg === "--verify-only") {
      modes.push("verify-only");
    } else if (arg === "--write") {
      modes.push("write");
    } else if (arg === "--format") {
      const format = requireValue(argv, index, arg);
      if (format !== "json") throw new Error("Only --format json is supported.");
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (modes.length > 1) {
    throw new Error("Promotion modes are mutually exclusive.");
  }
  if (!POINTER_ID_PATTERN.test(pointerId)) {
    throw new Error("--pointer must be a lowercase colon-free identifier.");
  }
  if (!databaseUrl) {
    const ambient = env.DATABASE_URL;
    if (!ambient) {
      throw new Error(
        "A database target is required via --database-url, --database-env, or ambient DATABASE_URL.",
      );
    }
    databaseUrl = ambient;
    databaseUrlSource = "ambient:DATABASE_URL";
  }
  assertPromotionDatabaseTarget(databaseUrl, allowNonLocalDb);

  return {
    allowNonLocalDb,
    corpusEvaluationPath,
    corpusManifestPath,
    databaseEnv,
    databaseUrl,
    databaseUrlSource: databaseUrlSource ?? "ambient:DATABASE_URL",
    mode: modes[0] ?? "dry-run",
    packetPath,
    pointerId,
    quarantineManifestPath,
  };
}

export function assertPromotionDatabaseTarget(
  value: string,
  allowNonLocalDb: boolean,
): void {
  const parsed = parsePostgresUrl(value);
  if (allowNonLocalDb || isExplicitLocalTarget(parsed)) return;
  throw new Error(
    "Non-local promotion databases require explicit --allow-non-local-db.",
  );
}

export async function acquireGeneratedInsightPromotionLock(
  client: PromotionPgClient,
): Promise<void> {
  await acquireGeneratedInsightPromotionEpoch(client);
}

export async function withGeneratedInsightPromotionLock<Value>(
  client: PromotionPgClient,
  operation: () => Promise<Value>,
): Promise<Value> {
  return withGeneratedInsightPromotionEpoch(client, operation);
}

export async function readCurrentSemanticPointerCatalogSnapshot(
  client: PromotionPgClient,
  pointerId: string,
  context: {
    activeInsightRows: PromotionInsightRow[];
    catalogSnapshotCache?: Map<
      string,
      SemanticPointerPromotionCatalogSnapshot
    >;
    catalogProofMode?: "full-spec-reference" | "target-scoped";
    hostileCorpusHash: string;
    quarantineIndex: SemanticPointerQuarantineIndex;
  },
): Promise<SemanticPointerPromotionCatalogSnapshot> {
  const catalogEvidence = await queryOperationalCatalogEvidence(client);
  const targetPointerSpecs = INSIGHT_POINTER_PROOF_SPECS.filter(
    (spec) => spec.pointerId === pointerId,
  );
  if (targetPointerSpecs.length !== 1 || !targetPointerSpecs[0]?.semanticV2) {
    throw new Error(
      `Promotion requires exactly one semantic-v2 pointer spec for ${pointerId}.`,
    );
  }
  const catalogProofMode = context.catalogProofMode ?? "target-scoped";
  const globalProofSpecsHash = sha256FileContents(
    stableJson(INSIGHT_POINTER_PROOF_SPECS),
  );
  const targetProofSpecsHash = sha256FileContents(
    stableJson(targetPointerSpecs),
  );
  const activeClaims = activeGeneratedPointerClaimIndex(
    context.activeInsightRows,
  );
  const activeConflictClaims = Array.from(activeClaims.entries())
    .map(([canonicalProductId, claimedPointerIds]) => ({
      canonicalProductId,
      claimedPointerIds: sortedText(
        Array.from(claimedPointerIds).filter(
          (claimedPointerId) => claimedPointerId !== pointerId,
        ),
      ),
    }))
    .filter(({ claimedPointerIds }) => claimedPointerIds.length > 0)
    .sort((left, right) =>
      compareBigintText(left.canonicalProductId, right.canonicalProductId),
    );
  const quarantineRevision = `${context.quarantineIndex.revision}:${context.quarantineIndex.manifestHash}`;
  const snapshotCacheKey = sha256FileContents(
    stableJson({
      activeConflictClaims,
      catalogEvidence,
      catalogProofMode,
      globalProofSpecsHash,
      hostileCorpusHash: context.hostileCorpusHash,
      pointerId,
      quarantineRevision,
      targetProofSpecsHash,
    }),
  );
  const cachedSnapshot = context.catalogSnapshotCache?.get(snapshotCacheKey);
  if (cachedSnapshot) return structuredClone(cachedSnapshot);
  const buildReport = (
    proofCatalogEvidence: typeof catalogEvidence,
    pointerSpecs: typeof INSIGHT_POINTER_PROOF_SPECS,
    generatedClaims: ReadonlyMap<string, ReadonlySet<string>>,
  ) =>
    buildInsightPointerProof({
      catalogEvidence: proofCatalogEvidence,
      exampleLimit: 1,
      generatedAt: "1970-01-01T00:00:00.000Z",
      perPointerLimit: null,
      pointerSpecs,
      semanticSafetyContext: {
        hostileCorpusHash: context.hostileCorpusHash,
        hasUnresolvedConflict: (candidatePointerId, canonicalProductId) =>
          [generatedClaims, activeClaims].some((claims) =>
            Array.from(claims.get(canonicalProductId) ?? []).some(
              (claimedPointerId) => claimedPointerId !== candidatePointerId,
            ),
          ),
        isQuarantined: (
          candidatePointerId,
          canonicalProductId,
          currentEvidenceHashes,
        ) =>
          isSemanticPointerPairQuarantined(
            context.quarantineIndex,
            candidatePointerId,
            canonicalProductId,
            currentEvidenceHashes,
          ),
        quarantineRevision,
      },
      source: {
        databaseName: null,
        databaseUrlRedacted: "promotion-current-catalog",
        readOnlyGuard: "promotion-transaction-snapshot",
      },
    });
  let generatedCandidateClaims: ReadonlyMap<string, ReadonlySet<string>>;
  let currentDecisions: ReturnType<typeof buildReport>["semanticDecisions"];
  if (catalogProofMode === "full-spec-reference") {
    generatedCandidateClaims = buildInsightPointerCandidateClaimIndex(
      catalogEvidence,
      INSIGHT_POINTER_PROOF_SPECS,
    );
    currentDecisions = buildReport(
      catalogEvidence,
      INSIGHT_POINTER_PROOF_SPECS,
      new Map(),
    ).semanticDecisions.filter((decision) => decision.pointerId === pointerId);
  } else {
    const discoveryReport = buildReport(
      catalogEvidence,
      targetPointerSpecs,
      new Map(),
    );
    const targetCanonicalIds = new Set(
      discoveryReport.semanticDecisions.flatMap((decision) =>
        decision.canonicalProductId ? [decision.canonicalProductId] : [],
      ),
    );
    const targetSourceOnlyProductIds = new Set(
      discoveryReport.semanticDecisions.flatMap((decision) =>
        decision.canonicalProductId ? [] : decision.sourceProductIds,
      ),
    );
    const targetCatalogEvidence = catalogEvidence.filter(
      (row) =>
        (row.canonicalProductId &&
          targetCanonicalIds.has(row.canonicalProductId)) ||
        (!row.canonicalProductId &&
          targetSourceOnlyProductIds.has(row.sourceProductId)),
    );
    generatedCandidateClaims = buildInsightPointerCandidateClaimIndex(
      targetCatalogEvidence,
      INSIGHT_POINTER_PROOF_SPECS,
    );
    currentDecisions = buildReport(
      targetCatalogEvidence,
      targetPointerSpecs,
      generatedCandidateClaims,
    ).semanticDecisions;
  }
  const sourceOnlyDiscoveryKeys = sortedText(
    currentDecisions.flatMap((item) =>
      item.canonicalProductId
        ? []
        : item.sourceProductIds.map((id) => `source:${id}`),
    ),
  );
  const entries = currentDecisions.flatMap(
    (item): SemanticPointerPromotionCatalogSnapshotEntry[] => {
      const canonicalProductId = item.canonicalProductId;
      if (!canonicalProductId) return [];
      const decision = item.decision;
      return [
        {
          aggregateStatus: decision.aggregateStatus,
          canonicalResult: decision.canonical.result,
          canonicalName: item.canonicalName ?? "",
          canonicalNameConflict: decision.canonicalNameConflict,
          canonicalNameHash: decision.canonicalNameHash,
          canonicalNormalizedName: decision.canonical.normalizedName,
          canonicalNormalizedNameHash: decision.canonicalNormalizedNameHash,
          canonicalProductId,
          decisionHash: semanticCorpusHash("semantic_v2_decision", decision),
          importable: decision.importable,
          quarantined: decision.quarantined,
          sourceSetHash: decision.sourceSetHash,
          specHash: decision.specHash,
          sourceAggregate: decision.sourceAggregate,
          sourceEvidenceHashes: sortedText(
            decision.sourceAliases.map((alias) => alias.evidenceHash),
          ),
          unresolvedPointerConflict: decision.unresolvedPointerConflict,
        },
      ];
    },
  ).sort((left, right) =>
    compareBigintText(left.canonicalProductId, right.canonicalProductId),
  );
  const evidenceByCanonicalId = new Map<string, typeof catalogEvidence>();
  for (const row of catalogEvidence) {
    if (!row.canonicalProductId) continue;
    const rows = evidenceByCanonicalId.get(row.canonicalProductId) ?? [];
    rows.push(row);
    evidenceByCanonicalId.set(row.canonicalProductId, rows);
  }
  const conflictIndex = entries.map((entry) => ({
    activeClaimPointerIds: sortedText([
      ...(activeClaims.get(entry.canonicalProductId) ?? []),
    ]).filter((claimedPointerId) => claimedPointerId !== pointerId),
    canonicalProductId: entry.canonicalProductId,
    generatedCandidateClaims: sortedText([
      ...(generatedCandidateClaims.get(entry.canonicalProductId) ?? []),
    ]).map((claimPointerId) =>
      buildGeneratedCandidateClaimEvidence(
        claimPointerId,
        entry.canonicalProductId,
        evidenceByCanonicalId.get(entry.canonicalProductId) ?? [],
      ),
    ),
  }));
  const conflictIndexHash = sha256FileContents(
    stableJson({ conflictIndex, pointerId }),
  );
  const snapshotPayload = {
    conflictIndex,
    conflictIndexHash,
    entries,
    pointerId,
    sourceOnlyDiscoveryKeys,
  };
  const snapshot = {
    ...snapshotPayload,
    hash: sha256FileContents(stableJson(snapshotPayload)),
  };
  context.catalogSnapshotCache?.set(snapshotCacheKey, structuredClone(snapshot));
  return snapshot;
}

function buildGeneratedCandidateClaimEvidence(
  pointerId: string,
  canonicalProductId: string,
  rows: Awaited<ReturnType<typeof queryOperationalCatalogEvidence>>,
): SemanticPointerPromotionConflictIndexEntry["generatedCandidateClaims"][number] {
  const spec = INSIGHT_POINTER_PROOF_SPECS.find(
    (candidate) => candidate.pointerId === pointerId,
  );
  if (!spec) {
    throw new Error(`Generated candidate claim references unknown pointer ${pointerId}.`);
  }
  const canonicalEvidenceHash = sha256FileContents(
    stableJson(
      rows.map((row) => ({
        canonicalAssignmentConflict: row.canonicalAssignmentConflict ?? false,
        canonicalName: row.canonicalName,
        canonicalProductId: row.canonicalProductId,
      })),
    ),
  );
  const sourceEvidenceHash = sha256FileContents(
    stableJson(
      rows
        .map((row) => ({
          brand: row.brand,
          category: row.category,
          manufacturerName: row.manufacturerName,
          normalizedName: row.normalizedName,
          sourceChainId: row.sourceChainId,
          sourceItemCode: row.sourceItemCode,
          sourceItemName: row.sourceItemName,
          sourceProductId: row.sourceProductId,
        }))
        .sort((left, right) =>
          compareText(stableJson(left), stableJson(right)),
        ),
    ),
  );
  const specHash = sha256FileContents(stableJson(spec));
  return {
    candidateHash: sha256FileContents(
      stableJson({
        canonicalEvidenceHash,
        canonicalProductId,
        pointerId,
        sourceEvidenceHash,
        specHash,
      }),
    ),
    canonicalEvidenceHash,
    pointerId,
    sourceEvidenceHash,
    specHash,
  };
}

function activeGeneratedPointerClaimIndex(
  rows: PromotionInsightRow[],
): ReadonlyMap<string, ReadonlySet<string>> {
  const claims = new Map<string, Set<string>>();
  for (const row of rows) {
    if (
      !row.active ||
      !row.canonical_product_id ||
      !row.source_key?.match(/^generated:v[12]:exact_product:/u)
    ) {
      continue;
    }
    const pointers = claims.get(row.canonical_product_id) ?? new Set<string>();
    pointers.add(
      pointerIdFromGeneratedClaim(row) ?? "__invalid_generated_pointer_claim__",
    );
    claims.set(row.canonical_product_id, pointers);
  }
  return claims;
}

export function assertPromotionCatalogSnapshotMatchesCandidates(
  packet: Pick<
    SemanticPointerPromotionPacket,
    "candidateRows" | "evidence" | "pointerId"
  >,
  snapshot: SemanticPointerPromotionCatalogSnapshot,
): void {
  if (
    snapshot.pointerId !== packet.pointerId ||
    snapshot.hash !== packet.evidence.catalogSnapshotHash ||
    snapshot.conflictIndexHash !== packet.evidence.conflictIndexHash
  ) {
    throw new Error(
      "Current catalog or generated-claim conflict snapshot drifted from the promotion packet.",
    );
  }
  const entries = new Map(
    snapshot.entries.map((entry) => [entry.canonicalProductId, entry]),
  );
  for (const row of packet.candidateRows) {
    const entry = row.canonical_product_id
      ? entries.get(row.canonical_product_id)
      : undefined;
    const semanticPointer = isRecord(row.metadata.semanticPointer)
      ? row.metadata.semanticPointer
      : null;
    const decision = isRecord(semanticPointer?.decision)
      ? semanticPointer.decision
      : null;
    if (!entry || entry.canonicalName !== row.product_name) {
      throw new Error(`Current canonical name drifted for ${row.source_key}.`);
    }
    if (
      entry.aggregateStatus !== "eligible" ||
      entry.canonicalNameConflict ||
      entry.canonicalNormalizedName !== row.normalized_product_name ||
      entry.canonicalNameHash !== decision?.canonicalNameHash ||
      entry.canonicalNormalizedNameHash !== decision?.canonicalNormalizedNameHash
    ) {
      throw new Error(`Current canonical-name evidence drifted for ${row.source_key}.`);
    }
    if (entry.sourceSetHash !== decision?.sourceSetHash) {
      throw new Error(`Current source-alias set drifted for ${row.source_key}.`);
    }
    if (entry.specHash !== decision?.specHash || entry.specHash !== packet.evidence.specHash) {
      throw new Error(`Current semantic spec drifted for ${row.source_key}.`);
    }
  }
}

export function assertPromotionCatalogSnapshotMatchesCorpus(
  snapshot: SemanticPointerPromotionCatalogSnapshot,
  cases: SemanticPointerCorpusCase[],
): void {
  const corpusCases = cases.filter(
    (corpusCase) => corpusCase.pointerId === snapshot.pointerId,
  );
  const caseIds = sortedText(
    corpusCases.map((corpusCase) => corpusCase.canonicalProductId),
  );
  const snapshotIds = sortedText(
    snapshot.entries.map((entry) => entry.canonicalProductId),
  );
  if (
    snapshot.sourceOnlyDiscoveryKeys.length > 0 ||
    !sameTextSet(caseIds, snapshotIds)
  ) {
    throw new Error(
      "Current semantic discovery universe does not exactly equal the complete reviewed corpus.",
    );
  }
  const byCanonical = new Map(
    snapshot.entries.map((entry) => [entry.canonicalProductId, entry]),
  );
  for (const corpusCase of corpusCases) {
    const entry = byCanonical.get(corpusCase.canonicalProductId);
    if (
      !entry ||
      entry.canonicalName !== corpusCase.canonicalName ||
      entry.canonicalNameHash !== corpusCase.evidence.canonicalNameHash ||
      entry.canonicalNormalizedNameHash !==
        corpusCase.evidence.canonicalNormalizedNameHash ||
      entry.sourceSetHash !== corpusCase.evidence.sourceSetHash ||
      entry.specHash !== corpusCase.evidence.specHash ||
      entry.decisionHash !== corpusCase.evidence.decisionHash ||
      entry.canonicalResult !== corpusCase.canonicalResult ||
      entry.sourceAggregate !== corpusCase.sourceAggregate ||
      entry.aggregateStatus !== corpusCase.expectedStatus ||
      entry.importable !== corpusCase.expectedImportable ||
      !sameTextSet(
        entry.sourceEvidenceHashes,
        corpusCase.evidence.sourceEvidenceHashes,
      )
    ) {
      throw new Error(
        `Current catalog/gate decision drifted from reviewed corpus case ${corpusCase.caseId}.`,
      );
    }
  }
}

async function lockInsightWritesForMigration(
  client: PromotionPgClient,
): Promise<void> {
  await client.query(
    "LOCK TABLE canonical_products, effective_store_prices, insights, scan_sessions, source_products, stores IN SHARE ROW EXCLUSIVE MODE",
  );
}

async function loadRollbackPacket(options: PromotionCliOptions): Promise<{
  packet: SemanticPointerPromotionPacket;
  packetFileHash: string;
}> {
  const packetRaw = await readFile(options.packetPath, "utf8");
  const packet = assertSemanticPointerPromotionPacket(
    parseJson(packetRaw, "promotion rollback packet"),
    { requiredPointerId: options.pointerId },
  );
  if (packet.rollbackPolicy.action !== "disable_pointer") {
    throw new Error("Promotion packet does not approve fail-closed pointer disable.");
  }
  return { packet, packetFileHash: sha256FileContents(packetRaw) };
}

async function executeFailClosedPointerDisable(
  client: PromotionPgClient,
  options: PromotionCliOptions,
  initial: Awaited<ReturnType<typeof loadRollbackPacket>>,
  database: PromotionDatabaseIdentity,
): Promise<PointerDisableReport> {
  return withGeneratedInsightPromotionLock(client, async () => {
    let transactionOpen = false;
    try {
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    transactionOpen = true;
    await lockInsightWritesForMigration(client);
    const lockedPacket = await loadRollbackPacket(options);
    if (
      lockedPacket.packetFileHash !== initial.packetFileHash ||
      lockedPacket.packet.packetHash !== initial.packet.packetHash
    ) {
      throw new Error("Rollback packet drifted before pointer disable.");
    }
    const packetCanonicalProductIds = initial.packet.candidateRows.flatMap(
      (row) => row.canonical_product_id ? [row.canonical_product_id] : [],
    );
    const locked = await capturePointerStateUnchecked(
      client,
      initial.packet.pointerId,
      packetCanonicalProductIds,
    );
    await lockPointerRows(client, locked.pointerRows.map((row) => row.id));
    const activePointerIds = locked.pointerRows
      .filter((row) => row.active)
      .map((row) => row.id)
      .sort(compareText);
    const disabledIds = await disablePointerRows(
      client,
      activePointerIds,
      initial.packet,
    );
    assertExactSourceKeys(disabledIds, activePointerIds, "fail-closed pointer disable");
    const disabled = await capturePointerStateUnchecked(
      client,
      initial.packet.pointerId,
      packetCanonicalProductIds,
    );
    assertPointerDisabled(disabled, locked.unrelatedInventoryHash);
    await client.query("COMMIT");
    transactionOpen = false;
    const committed = await capturePointerStateUnchecked(
      client,
      initial.packet.pointerId,
      packetCanonicalProductIds,
    );
    assertPointerDisabled(committed, locked.unrelatedInventoryHash);
    const status = pointerDisableStatusForSessions(committed);
    return {
      artifactKind: "semantic_pointer_v2_fail_closed_rollback_report",
      artifactVersion: "1.0",
      database,
      disabledRowCount: activePointerIds.length,
      lock: {
        acquired: true,
        key: GENERATED_INSIGHT_TRANSACTION_LOCK_KEY,
        tableWriteLock: true,
      },
      packetFileHash: initial.packetFileHash,
      packetHash: initial.packet.packetHash,
      pointerId: initial.packet.pointerId,
      sessions: {
        customerVisibleRollbackComplete: status === "pointer_disabled",
        unexpiredAffectedSessionCount:
          committed.unexpiredAffectedSessionCount,
        unexpiredAffectedSessionInventoryHash:
          committed.unexpiredAffectedSessionInventoryHash,
        unexpiredAffectedSessionMaxExpiryAt:
          committed.unexpiredAffectedSessionMaxExpiryAt,
      },
      status,
      unrelatedInventoryHash: committed.unrelatedInventoryHash,
    };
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
  });
}

async function executePromotion(
  client: PromotionPgClient,
  options: PromotionCliOptions,
  initialArtifacts: LoadedPromotionArtifacts,
  database: PromotionDatabaseIdentity,
): Promise<PromotionReport> {
  const catalogSnapshotCache = new Map<
    string,
    SemanticPointerPromotionCatalogSnapshot
  >();
  const preflight = await capturePromotionState(
    client,
    initialArtifacts.packet,
    initialArtifacts.quarantineIndex,
    initialArtifacts.corpusCases,
    catalogSnapshotCache,
  );
  let transactionOpen = false;
  const operationId = randomUUID();
  let backup: PromotionReport["backup"] = null;

  return withGeneratedInsightPromotionLock(client, async () => {
    try {
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    transactionOpen = true;
    await lockInsightWritesForMigration(client);
    const lockedArtifacts = await loadPromotionArtifacts(options);
    assertArtifactsUnchanged(initialArtifacts, lockedArtifacts);
    const locked = await capturePromotionState(
      client,
      lockedArtifacts.packet,
      lockedArtifacts.quarantineIndex,
      lockedArtifacts.corpusCases,
      catalogSnapshotCache,
    );
    assertSameCapturedState(preflight, locked);
    await lockPointerRows(client, locked.pointerRows.map((row) => row.id));
    const relocked = await capturePromotionState(
      client,
      lockedArtifacts.packet,
      lockedArtifacts.quarantineIndex,
      lockedArtifacts.corpusCases,
      catalogSnapshotCache,
    );
    assertSameCapturedState(locked, relocked);

    if (options.mode === "dry-run") {
      assertPromotionLiveStateMatchesPacket(lockedArtifacts.packet, locked);
      await assertArtifactsStillUnchanged(options, initialArtifacts);
      await client.query("ROLLBACK");
      transactionOpen = false;
      return buildReport({
        artifacts: lockedArtifacts,
        backup: null,
        database,
        mode: options.mode,
        operationId: null,
        packet: lockedArtifacts.packet,
        state: locked,
        status: "dry_run_ready",
        unrelatedInventoryUnchanged: true,
      });
    }

    if (options.mode === "verify-only") {
      assertFinalPromotionState(lockedArtifacts.packet, locked);
      assertNoUnexpiredAffectedSessions(locked);
      await assertArtifactsStillUnchanged(options, initialArtifacts);
      await client.query("ROLLBACK");
      transactionOpen = false;
      return buildReport({
        artifacts: lockedArtifacts,
        backup: await readAndVerifyPromotionBackup(
          client,
          locked,
          lockedArtifacts.packet,
        ),
        database,
        mode: options.mode,
        operationId: null,
        packet: lockedArtifacts.packet,
        state: locked,
        status: "verified",
        unrelatedInventoryUnchanged: true,
      });
    }

    if (isFinalPromotionState(lockedArtifacts.packet, locked)) {
      if (options.mode === "prove-rollback") {
        throw new Error(
          "--prove-rollback requires the exact pre-promotion v1/v2 inventory.",
        );
      }
      assertNoUnexpiredAffectedSessions(locked);
      await assertArtifactsStillUnchanged(options, initialArtifacts);
      await client.query("COMMIT");
      transactionOpen = false;
      return buildReport({
        artifacts: lockedArtifacts,
        backup: await readAndVerifyPromotionBackup(
          client,
          locked,
          lockedArtifacts.packet,
        ),
        database,
        mode: options.mode,
        operationId: null,
        packet: lockedArtifacts.packet,
        state: locked,
        status: "already_promoted",
        unrelatedInventoryUnchanged: true,
      });
    }

    assertPromotionLiveStateMatchesPacket(lockedArtifacts.packet, locked);
    const backupTableName = buildPromotionBackupTableName();
    await createPointerBackup(client, backupTableName, locked.pointerRows);
    const backupRows = await fetchBackupRows(client, backupTableName);
    const backupHash = hashInsightRows(backupRows);
    if (
      backupRows.length !== locked.pointerRows.length ||
      backupHash !== locked.pointerInventoryHash
    ) {
      throw new Error("Promotion backup count/hash does not match locked pointer inventory.");
    }
    backup = {
      hash: backupHash,
      persisted: options.mode === "write",
      rowCount: backupRows.length,
      tableName: backupTableName,
    };

    await enforcePromotionSessionPolicy(
      client,
      lockedArtifacts.packet,
      locked,
    );

    await runSemanticPointerPromotionMutationSequence({
      activateV2: () =>
        activateExactV2Rows(client, lockedArtifacts.packet, {
          backupHash,
          backupRowCount: backupRows.length,
          backupTableName,
          operationId,
        }),
      prepareV2Inactive: () =>
        prepareCandidateRowsInactive(client, lockedArtifacts.packet, {
          backupHash,
          backupRowCount: backupRows.length,
          backupTableName,
          operationId,
        }),
      retireStaleV2: () =>
        retireStaleV2Rows(client, lockedArtifacts.packet, operationId),
      retireV1: () =>
        retireExactV1Rows(client, lockedArtifacts.packet, operationId),
    });

    const post = await capturePromotionState(
      client,
      lockedArtifacts.packet,
      lockedArtifacts.quarantineIndex,
      lockedArtifacts.corpusCases,
      catalogSnapshotCache,
    );
    assertFinalPromotionState(lockedArtifacts.packet, post);
    assertNoUnexpiredAffectedSessions(post);
    if (post.unrelatedInventoryHash !== locked.unrelatedInventoryHash) {
      throw new Error("Unrelated insight inventory changed during promotion.");
    }
    await assertArtifactsStillUnchanged(options, initialArtifacts);

    if (options.mode === "prove-rollback") {
      await client.query("ROLLBACK");
      transactionOpen = false;
      const restored = await capturePromotionState(
        client,
        initialArtifacts.packet,
        initialArtifacts.quarantineIndex,
        initialArtifacts.corpusCases,
        catalogSnapshotCache,
      );
      assertSameCapturedState(preflight, restored);
      if (await tableExists(client, backupTableName)) {
        throw new Error("Rollback proof unexpectedly persisted its backup table.");
      }
      return buildReport({
        artifacts: lockedArtifacts,
        backup: { ...backup, persisted: false },
        database,
        mode: options.mode,
        operationId,
        packet: lockedArtifacts.packet,
        state: restored,
        status: "rollback_proved",
        unrelatedInventoryUnchanged: true,
      });
    }

    await client.query("COMMIT");
    transactionOpen = false;
    const committed = await capturePromotionState(
      client,
      initialArtifacts.packet,
      initialArtifacts.quarantineIndex,
      initialArtifacts.corpusCases,
      catalogSnapshotCache,
    );
    assertFinalPromotionState(initialArtifacts.packet, committed);
    assertNoUnexpiredAffectedSessions(committed);
    if (committed.unrelatedInventoryHash !== preflight.unrelatedInventoryHash) {
      throw new Error("Post-commit unrelated insight inventory changed.");
    }
    const committedBackup = await readAndVerifyPromotionBackup(
      client,
      committed,
      initialArtifacts.packet,
    );
    if (
      committedBackup.tableName !== backup.tableName ||
      committedBackup.rowCount !== backup.rowCount ||
      committedBackup.hash !== backup.hash
    ) {
      throw new Error("Persisted promotion backup marker drifted after commit.");
    }
    return buildReport({
      artifacts: initialArtifacts,
      backup,
      database,
      mode: options.mode,
      operationId,
      packet: initialArtifacts.packet,
      state: committed,
      status: "promoted",
      unrelatedInventoryUnchanged: true,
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
  });
}

export async function runSemanticPointerPromotionMutationSequence(steps: {
  activateV2(): Promise<void>;
  prepareV2Inactive(): Promise<void>;
  retireStaleV2(): Promise<void>;
  retireV1(): Promise<void>;
}): Promise<void> {
  await steps.prepareV2Inactive();
  await steps.retireV1();
  await steps.retireStaleV2();
  await steps.activateV2();
}

async function loadPromotionArtifacts(
  options: PromotionCliOptions,
): Promise<LoadedPromotionArtifacts> {
  const [packetRaw, corpusManifestRaw, corpusEvaluationRaw, quarantineRaw] =
    await Promise.all([
      readFile(options.packetPath, "utf8"),
      readFile(options.corpusManifestPath, "utf8"),
      readFile(options.corpusEvaluationPath, "utf8"),
      readFile(options.quarantineManifestPath, "utf8"),
    ]);
  const packetUnknown = parseJson(packetRaw, "promotion packet");
  const corpusManifest = parseJson(corpusManifestRaw, "corpus manifest");
  const corpusEvaluation = parseJson(corpusEvaluationRaw, "corpus evaluation");
  const quarantineUnknown = parseJson(quarantineRaw, "quarantine manifest");
  const quarantineValidation =
    validateSemanticPointerQuarantineManifest(quarantineUnknown);
  if (!quarantineValidation.valid || !quarantineValidation.manifest) {
    throw new Error(
      `Invalid quarantine manifest: ${quarantineValidation.errors.join("; ")}`,
    );
  }
  const quarantineIndex = buildSemanticPointerQuarantineIndex(
    quarantineValidation.manifest,
  );
  const packet = assertSemanticPointerPromotionPacket(packetUnknown, {
    quarantineIndex,
    requiredPointerId: options.pointerId,
  });
  const corpusManifestFileHash = sha256FileContents(corpusManifestRaw);
  const corpus = readSemanticPointerCorpusEvidence(
    corpusManifest,
    corpusManifestFileHash,
  );
  assertPromotionEvidenceMatchesCorpus(packet, corpus);
  const corpusBinding = await loadAndValidateCorpusBinding(
    options.corpusManifestPath,
    corpusManifest,
  );
  const attestation = await loadAndValidateCorpusAttestation(
    corpusManifest,
    corpusBinding.binding,
  );
  if (
    packet.evidence.corpusCasesFileHash !== corpusBinding.casesFileHash ||
    packet.evidence.corpusAttestationFileHash !== attestation.fileHash
  ) {
    throw new Error(
      "Promotion packet corpus cases or human attestation evidence drifted.",
    );
  }
  assertPromotionCandidatesMatchCorpus(packet, corpusBinding.cases);
  assertCorpusEvaluationReady(
    corpusEvaluation,
    packet,
    corpusEvaluationRaw,
    attestation.attestation,
    corpusBinding.binding,
    corpusBinding.cases,
  );
  if (
    packet.evidence.quarantineManifestHash !== quarantineIndex.manifestHash ||
    packet.evidence.quarantineRevision !== quarantineIndex.revision
  ) {
    throw new Error("Promotion packet quarantine evidence drifted.");
  }
  return {
    attestationFileHash: attestation.fileHash,
    casesFileHash: corpusBinding.casesFileHash,
    corpusCases: corpusBinding.cases,
    corpusEvaluationFileHash: sha256FileContents(corpusEvaluationRaw),
    corpusManifestFileHash,
    packet,
    packetFileHash: sha256FileContents(packetRaw),
    quarantineIndex,
    quarantineManifest: quarantineValidation.manifest,
    quarantineManifestFileHash: sha256FileContents(quarantineRaw),
  };
}

async function loadAndValidateCorpusBinding(
  manifestPath: string,
  manifest: unknown,
): Promise<{
  binding: ReturnType<typeof buildSemanticPointerCorpusAttestationBinding>;
  cases: SemanticPointerCorpusCase[];
  casesFileHash: string;
}> {
  if (!isRecord(manifest) || !isRecord(manifest.hashes)) {
    throw new Error("Corpus manifest is missing hashes.");
  }
  const casesPath = path.join(path.dirname(manifestPath), "cases.jsonl");
  const casesRaw = await readFile(casesPath, "utf8");
  const cases = casesRaw
    .split(/\n/u)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as SemanticPointerCorpusCase);
  const binding = buildSemanticPointerCorpusAttestationBinding(cases);
  const casesFileHash = sha256FileContents(casesRaw);
  if (
    binding.casesFileHash !== casesFileHash ||
    binding.casesFileHash !== manifest.hashes.casesFileHash ||
    binding.corpusHash !== manifest.hashes.corpusHash ||
    binding.hostileCorpusHash !== manifest.hashes.hostileCorpusHash
  ) {
    throw new Error("Corpus cases file or deterministic binding drifted from manifest.");
  }
  return { binding, cases, casesFileHash };
}

async function loadAndValidateCorpusAttestation(
  manifest: unknown,
  binding: ReturnType<typeof buildSemanticPointerCorpusAttestationBinding>,
): Promise<{
  attestation: SemanticPointerCorpusHumanAttestation;
  fileHash: string;
}> {
  const humanAttestation =
    isRecord(manifest) && isRecord(manifest.humanAttestation)
      ? manifest.humanAttestation
      : null;
  const attestationPath = humanAttestation?.attestationPath;
  if (
    humanAttestation?.currentStatus !== "approved" ||
    typeof attestationPath !== "string" ||
    attestationPath.trim().length === 0
  ) {
    throw new Error(
      "Corpus manifest requires an approved, path-bound human attestation.",
    );
  }
  const attestationSource = await readFrozenFishHumanAttestationFile(
    attestationPath,
  );
  const raw = attestationSource.raw;
  const validation = validateSemanticPointerCorpusHumanAttestation(
    attestationSource.value,
    binding,
  );
  if (!validation.valid || !validation.attestation) {
    throw new Error(
      `Invalid corpus human attestation: ${validation.errors.join("; ")}`,
    );
  }
  const reviewProvenance =
    isRecord(manifest) && isRecord(manifest.reviewProvenance)
      ? manifest.reviewProvenance
      : null;
  if (
    !reviewProvenance ||
    reviewProvenance.humanReviewComplete !== true ||
    reviewProvenance.humanReviewerId !== validation.attestation.reviewerId
  ) {
    throw new Error("Corpus manifest human-review provenance is incomplete or stale.");
  }
  return {
    attestation: validation.attestation,
    fileHash: sha256FileContents(raw),
  };
}

function assertCorpusEvaluationReady(
  evaluation: unknown,
  packet: SemanticPointerPromotionPacket,
  evaluationRaw: string,
  attestation: SemanticPointerCorpusHumanAttestation,
  binding: ReturnType<typeof buildSemanticPointerCorpusAttestationBinding>,
  cases: SemanticPointerCorpusCase[],
): void {
  const claimedResult =
    isRecord(evaluation) && isRecord(evaluation.evaluation)
      ? evaluation.evaluation
      : null;
  const result = assertSemanticPointerCorpusEvaluationMatchesCases({
    attestation,
    binding,
    cases,
    evaluation: claimedResult,
  });
  const gates = result && isRecord(result.gates) ? result.gates : null;
  if (!result || gates?.promotionReady !== true) {
    throw new Error("Corpus evaluation must set promotionReady=true.");
  }
  const evaluationHash = sha256FileContents(evaluationRaw);
  if (packet.evidence.metricsHash !== evaluationHash) {
    throw new Error("Promotion packet metricsHash does not match evaluation file.");
  }
  const metrics = isRecord(result.metrics) ? result.metrics : null;
  if (
    !metrics ||
    metrics.precision !== 1 ||
    metrics.recall !== 1 ||
    !isPositiveNumber(metrics.precisionDenominator) ||
    !isPositiveNumber(metrics.recallDenominator)
  ) {
    throw new Error(
      "Corpus evaluation requires precision=1, recall=1, and non-zero positive/negative denominators.",
    );
  }
  const review = isRecord(result.review) ? result.review : null;
  if (
    !review ||
    review.attestationProvided !== true ||
    review.attestedBy !== attestation.reviewerId ||
    review.humanReviewedCount !== result.deduplicatedCaseCount ||
    review.requiredHumanReviewCount !== 0 ||
    !Array.isArray(review.attestationErrors) ||
    review.attestationErrors.length !== 0
  ) {
    throw new Error(
      "Corpus evaluation does not prove complete machine-validated human attestation.",
    );
  }
  if (
    !isRecord(evaluation) ||
    evaluation.corpusHash !== packet.evidence.corpusHash ||
    evaluation.hostileCorpusHash !== packet.evidence.hostileCorpusHash ||
    evaluation.pointerId !== packet.pointerId
  ) {
    throw new Error("Corpus evaluation identity/hashes drifted from the packet.");
  }
}

async function capturePromotionState(
  client: PromotionPgClient,
  packet: SemanticPointerPromotionPacket,
  quarantineIndex: SemanticPointerQuarantineIndex,
  corpusCases: SemanticPointerCorpusCase[],
  catalogSnapshotCache?: Map<
    string,
    SemanticPointerPromotionCatalogSnapshot
  >,
): Promise<PromotionDatabaseState> {
  const allRows = await fetchAllInsightRows(client);
  const catalogSnapshot = await readCurrentSemanticPointerCatalogSnapshot(
    client,
    packet.pointerId,
    {
      activeInsightRows: allRows,
      catalogSnapshotCache,
      hostileCorpusHash: packet.evidence.hostileCorpusHash,
      quarantineIndex,
    },
  );
  assertPromotionCatalogSnapshotMatchesCorpus(catalogSnapshot, corpusCases);
  assertPromotionCatalogSnapshotMatchesCandidates(packet, catalogSnapshot);
  const pointerRows: PromotionInsightRow[] = [];
  const unrelatedRows: PromotionInsightRow[] = [];
  for (const row of allRows) {
    if (rowClaimsPointer(row, packet.pointerId)) pointerRows.push(row);
    else unrelatedRows.push(row);
  }
  const activeV1Rows = pointerRows.filter(
    (row) => row.active && sourceKeyVersion(row.source_key) === "v1",
  );
  const activeV2Rows = pointerRows.filter(
    (row) => row.active && sourceKeyVersion(row.source_key) === "v2",
  );
  const affectedCanonicalProductIds = sortedText([
    ...new Set(
      [...pointerRows, ...packet.candidateRows].flatMap((row) =>
        row.canonical_product_id ? [row.canonical_product_id] : [],
      ),
    ),
  ]);
  const affectedSessions = requiresPrePromotionSessionGate(
    packet,
    activeV1Rows.map(requireSourceKey),
    activeV2Rows.map(requireSourceKey),
  )
    ? await readAffectedUnexpiredScanSessions(
        client,
        affectedCanonicalProductIds,
      )
    : emptyAffectedSessionSnapshot();
  const state: PromotionDatabaseState = {
    activeV1Rows,
    activeV1SourceKeys: sortedText(activeV1Rows.map(requireSourceKey)),
    activeV2Rows,
    activeV2SourceKeys: sortedText(activeV2Rows.map(requireSourceKey)),
    allRows,
    catalogSnapshotHash: catalogSnapshot.hash,
    pointerInventoryHash: hashInsightRows(pointerRows),
    pointerRows,
    unexpiredAffectedSessionCount: affectedSessions.ids.length,
    unexpiredAffectedSessionIds: affectedSessions.ids,
    unexpiredAffectedSessionInventoryHash: affectedSessions.hash,
    unexpiredAffectedSessionMaxExpiryAt: affectedSessions.maxExpiryAt,
    unrelatedInventoryHash: hashInsightRows(unrelatedRows),
    unrelatedRows,
  };
  assertNoPointerRowAmbiguity(pointerRows, packet.pointerId);
  assertNoCrossPointerCandidateOverlap(unrelatedRows, packet);
  assertCandidateQuarantineState(packet, quarantineIndex);
  return state;
}

export function requiresPrePromotionSessionGate(
  packet: Pick<SemanticPointerPromotionPacket, "candidateRows">,
  activeV1SourceKeys: string[],
  activeV2SourceKeys: string[],
): boolean {
  return !(
    activeV1SourceKeys.length === 0 &&
    sameTextSet(
      activeV2SourceKeys,
      packet.candidateRows.map((row) => row.source_key),
    )
  );
}

function emptyAffectedSessionSnapshot(): PromotionAffectedSessionSnapshot {
  return {
    hash: hashAffectedScanSessions([]),
    ids: [],
    maxExpiryAt: null,
    rows: [],
  };
}

export async function capturePointerStateUnchecked(
  client: PromotionPgClient,
  pointerId: string,
  additionalAffectedCanonicalProductIds: string[] = [],
): Promise<PromotionDatabaseState> {
  const allRows = await fetchAllInsightRows(client);
  const pointerRows = allRows.filter((row) => rowClaimsPointer(row, pointerId));
  const unrelatedRows = allRows.filter((row) => !rowClaimsPointer(row, pointerId));
  const activeV1Rows = pointerRows.filter(
    (row) => row.active && sourceKeyVersion(row.source_key) === "v1",
  );
  const activeV2Rows = pointerRows.filter(
    (row) => row.active && sourceKeyVersion(row.source_key) === "v2",
  );
  const affectedCanonicalProductIds = sortedText([
    ...new Set([
      ...additionalAffectedCanonicalProductIds,
      ...pointerRows.flatMap((row) =>
        row.canonical_product_id ? [row.canonical_product_id] : [],
      ),
    ]),
  ]);
  const affectedSessions = await readAffectedUnexpiredScanSessions(
    client,
    affectedCanonicalProductIds,
  );
  return {
    activeV1Rows,
    activeV1SourceKeys: sortedText(activeV1Rows.map(requireSourceKey)),
    activeV2Rows,
    activeV2SourceKeys: sortedText(activeV2Rows.map(requireSourceKey)),
    allRows,
    catalogSnapshotHash: "rollback_not_evaluated",
    pointerInventoryHash: hashInsightRows(pointerRows),
    pointerRows,
    unexpiredAffectedSessionCount: affectedSessions.ids.length,
    unexpiredAffectedSessionIds: affectedSessions.ids,
    unexpiredAffectedSessionInventoryHash: affectedSessions.hash,
    unexpiredAffectedSessionMaxExpiryAt: affectedSessions.maxExpiryAt,
    unrelatedInventoryHash: hashInsightRows(unrelatedRows),
    unrelatedRows,
  };
}

export function pointerDisableStatusForSessions(
  state: Pick<SemanticPointerLiveState, "unexpiredAffectedSessionCount">,
): PointerDisableStatus {
  return state.unexpiredAffectedSessionCount === 0
    ? "pointer_disabled"
    : "data_disabled_stale_sessions_pending";
}

export function assertPointerDisabled(
  state: {
    pointerRows: PromotionInsightRow[];
    unrelatedInventoryHash: string;
  },
  expectedUnrelatedInventoryHash: string,
): void {
  const activeRows = state.pointerRows.filter((row) => row.active);
  if (activeRows.length > 0) {
    throw new Error(
      `Fail-closed rollback left active pointer rows: ${activeRows
        .map((row) => row.id)
        .join(",")}`,
    );
  }
  if (state.unrelatedInventoryHash !== expectedUnrelatedInventoryHash) {
    throw new Error("Fail-closed rollback changed unrelated insight inventory.");
  }
}

async function fetchAllInsightRows(
  client: PromotionPgClient,
): Promise<PromotionInsightRow[]> {
  const result = await client.query<PromotionInsightRow>(`
    SELECT
      id::text AS id,
      canonical_product_id::text AS canonical_product_id,
      source_key,
      active,
      metadata,
      to_jsonb(insights) - 'id' AS row_snapshot
    FROM insights
    ORDER BY id
  `);
  return result.rows;
}

export async function readAffectedUnexpiredScanSessions(
  client: PromotionPgClient,
  affectedCanonicalProductIds: string[],
): Promise<PromotionAffectedSessionSnapshot> {
  const canonicalIds = new Set(affectedCanonicalProductIds);
  const result = await client.query<PromotionScanSessionRow>(`
    SELECT
      id::text AS id,
      expires_at::text AS expires_at,
      matched_products
    FROM scan_sessions
    WHERE expires_at > now()
    ORDER BY id
  `);
  const rows = result.rows.filter((row) =>
    scanSessionCarriesAffectedInsight(row, canonicalIds),
  );
  return {
    hash: hashAffectedScanSessions(rows),
    ids: sortedText(rows.map((row) => row.id)),
    maxExpiryAt: maxSessionExpiry(rows),
    rows,
  };
}

function maxSessionExpiry(rows: PromotionScanSessionRow[]): string | null {
  if (rows.length === 0) return null;
  const timestamps = rows.map((row) => Date.parse(row.expires_at));
  if (timestamps.some((value) => !Number.isFinite(value))) {
    throw new Error("Affected scan-session inventory has an invalid expiry timestamp.");
  }
  return new Date(Math.max(...timestamps)).toISOString();
}

export function scanSessionCarriesAffectedInsight(
  row: PromotionScanSessionRow,
  affectedCanonicalProductIds: ReadonlySet<string>,
): boolean {
  if (!Array.isArray(row.matched_products)) return false;
  return row.matched_products.some((product) => {
    if (!isRecord(product)) return false;
    const explicitCanonicalId =
      typeof product.canonicalProductId === "string"
        ? product.canonicalProductId
        : null;
    const idMatch =
      typeof product.id === "string"
        ? /^mvp_[0-9]+_([1-9][0-9]*)$/u.exec(product.id)
        : null;
    const canonicalProductId = explicitCanonicalId ?? idMatch?.[1] ?? null;
    return Boolean(
      canonicalProductId &&
        affectedCanonicalProductIds.has(canonicalProductId),
    );
  });
}

export function hashAffectedScanSessions(
  rows: PromotionScanSessionRow[],
): string {
  return sha256FileContents(
    stableJson(
      [...rows]
        .sort((left, right) => compareText(left.id, right.id))
        .map((row) => ({
          expiresAt: row.expires_at,
          id: row.id,
          matchedProducts: row.matched_products,
        })),
    ),
  );
}

export function rowClaimsPointer(row: PromotionInsightRow, pointerId: string): boolean {
  return classifySemanticPointerRowOwnership(row, pointerId) !== "unrelated";
}

export function pointerIdFromGeneratedClaim(
  row: PromotionInsightRow,
): string | null {
  const provenance = promotionRowProvenance(row);
  if (
    !row.canonical_product_id ||
    provenance.invalidClaims ||
    provenance.pointerIds.size !== 1 ||
    !provenance.canonicalProductIds.has(row.canonical_product_id)
  ) {
    return null;
  }
  return [...provenance.pointerIds][0] ?? null;
}

export function assertNoPointerRowAmbiguity(
  rows: PromotionInsightRow[],
  pointerId: string,
): void {
  for (const row of rows) {
    const version = sourceKeyVersion(row.source_key);
    const metadata = isRecord(row.metadata) ? row.metadata : null;
    const provenance = promotionRowProvenance(row);
    const sourceClaim = parseGeneratedExactSourceKey(row.source_key);
    const anchorPresent = metadata?.anchorFamilyKey !== undefined;
    const anchorClaim = anchorPresent
      ? parseAnchorFamilyKey(metadata?.anchorFamilyKey)
      : null;
    const expectedPair = row.canonical_product_id
      ? { canonicalProductId: row.canonical_product_id, pointerId }
      : null;
    if (
      !version ||
      !samePointerPair(sourceClaim, expectedPair) ||
      (anchorPresent && !samePointerPair(anchorClaim, expectedPair)) ||
      provenance.invalidClaims ||
      provenance.pointerIds.size !== 1 ||
      !provenance.pointerIds.has(pointerId) ||
      provenance.canonicalProductIds.size !== 1 ||
      !row.canonical_product_id ||
      !provenance.canonicalProductIds.has(row.canonical_product_id)
    ) {
      throw new Error(`Pointer row ${row.id} has malformed or ambiguous provenance.`);
    }
  }
}

interface ParsedPointerPair {
  canonicalProductId: string;
  pointerId: string;
}

interface PromotionRowProvenance {
  canonicalProductIds: Set<string>;
  invalidClaims: boolean;
  pointerIds: Set<string>;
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
  const canonicalSeparator = value.lastIndexOf("_");
  if (canonicalSeparator <= 2) return null;
  const pointerId = value.slice(3, canonicalSeparator);
  const canonicalProductId = value.slice(canonicalSeparator + 1);
  return POINTER_ID_PATTERN.test(pointerId) &&
    CANONICAL_PRODUCT_ID_PATTERN.test(canonicalProductId)
    ? { canonicalProductId, pointerId }
    : null;
}

function promotionRowProvenance(
  row: PromotionInsightRow,
): PromotionRowProvenance {
  const pointerIds = new Set<string>();
  const canonicalProductIds = new Set<string>();
  let invalidClaims = false;
  const metadata = isRecord(row.metadata) ? row.metadata : null;
  const semanticPointer = isRecord(metadata?.semanticPointer)
    ? metadata.semanticPointer
    : null;
  const pairs = [
    parseGeneratedExactSourceKey(row.source_key),
    parseAnchorFamilyKey(metadata?.anchorFamilyKey),
  ];
  for (const pair of pairs) {
    if (!pair) continue;
    pointerIds.add(pair.pointerId);
    canonicalProductIds.add(pair.canonicalProductId);
  }
  invalidClaims =
    addCanonicalProvenance(row.canonical_product_id, canonicalProductIds) ||
    invalidClaims;
  invalidClaims =
    addPointerProvenance(metadata?.pointerId, pointerIds) || invalidClaims;
  invalidClaims =
    addPointerProvenance(semanticPointer?.pointerId, pointerIds) || invalidClaims;
  if (
    metadata &&
    "semanticPointer" in metadata &&
    !isRecord(metadata.semanticPointer)
  ) {
    invalidClaims = true;
  }
  if (Array.isArray(metadata?.evidenceRefs)) {
    for (const evidenceRef of metadata.evidenceRefs) {
      if (typeof evidenceRef !== "string") {
        invalidClaims = true;
        continue;
      }
      if (evidenceRef.startsWith("pointer:")) {
        invalidClaims =
          addPointerProvenance(
            evidenceRef.slice("pointer:".length),
            pointerIds,
          ) || invalidClaims;
      } else if (evidenceRef.startsWith("canonical_product:")) {
        invalidClaims =
          addCanonicalProvenance(
            evidenceRef.slice("canonical_product:".length),
            canonicalProductIds,
          ) || invalidClaims;
      }
    }
  }
  return { canonicalProductIds, invalidClaims, pointerIds };
}

function addPointerProvenance(
  value: unknown,
  pointerIds: Set<string>,
): boolean {
  if (value === undefined) return false;
  if (typeof value !== "string" || !POINTER_ID_PATTERN.test(value)) return true;
  pointerIds.add(value);
  return false;
}

function addCanonicalProvenance(
  value: unknown,
  canonicalProductIds: Set<string>,
): boolean {
  if (value === null || value === undefined) return false;
  if (
    typeof value !== "string" ||
    !CANONICAL_PRODUCT_ID_PATTERN.test(value)
  ) {
    return true;
  }
  canonicalProductIds.add(value);
  return false;
}

function samePointerPair(
  left: ParsedPointerPair | null,
  right: ParsedPointerPair | null,
): boolean {
  return Boolean(
    left &&
      right &&
      left.pointerId === right.pointerId &&
      left.canonicalProductId === right.canonicalProductId,
  );
}

export function assertNoCrossPointerCandidateOverlap(
  unrelatedRows: PromotionInsightRow[],
  packet: SemanticPointerPromotionPacket,
): void {
  const canonicalIds = new Set(
    packet.candidateRows.map((row) => row.canonical_product_id),
  );
  const overlaps = unrelatedRows.filter(
    (row) =>
      row.active &&
      canonicalIds.has(row.canonical_product_id) &&
      !isExactExpectedPointerCandidate(row, packet),
  );
  if (overlaps.length > 0) {
    throw new Error(
      `Active canonical-scoped insight overlap blocks promotion: ${overlaps
        .map((row) => row.id)
        .join(",")}`,
    );
  }
}

function isExactExpectedPointerCandidate(
  row: PromotionInsightRow,
  packet: SemanticPointerPromotionPacket,
): boolean {
  const candidate = packet.candidateRows.find(
    (item) => item.source_key === row.source_key,
  );
  if (
    !candidate ||
    candidate.canonical_product_id !== row.canonical_product_id
  ) {
    return false;
  }
  try {
    assertNoPointerRowAmbiguity([row], packet.pointerId);
    return true;
  } catch {
    return false;
  }
}

export function assertCandidateQuarantineState(
  packet: SemanticPointerPromotionPacket,
  index: SemanticPointerQuarantineIndex,
): void {
  for (const row of packet.candidateRows) {
    const evidence = candidateReleaseEvidence(
      row,
      packet.evidence.hostileCorpusHash,
    );
    if (!evidence) {
      throw new Error(`Candidate lacks current release evidence: ${row.source_key}`);
    }
    if (
      isSemanticPointerPairQuarantined(
        index,
        evidence.pointerId,
        evidence.canonicalProductId,
        evidence.hashes,
      )
    ) {
      throw new Error(
        `Candidate remains quarantined: ${evidence.pointerId}:${evidence.canonicalProductId}`,
      );
    }
  }
}

async function lockPointerRows(
  client: PromotionPgClient,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const result = await client.query<{ id: string }>(
    `
      SELECT id::text AS id
      FROM insights
      WHERE id = ANY($1::bigint[])
      ORDER BY id
      FOR UPDATE
    `,
    [ids],
  );
  if (!sameTextSet(result.rows.map((row) => row.id), ids)) {
    throw new Error("Unable to row-lock the complete pointer inventory.");
  }
}

async function createPointerBackup(
  client: PromotionPgClient,
  tableName: string,
  rows: PromotionInsightRow[],
): Promise<void> {
  const table = quoteBackupTable(tableName);
  await client.query(
    `CREATE TABLE ${table} AS SELECT * FROM insights WHERE id = ANY($1::bigint[]) ORDER BY id`,
    [rows.map((row) => row.id)],
  );
}

async function fetchBackupRows(
  client: PromotionPgClient,
  tableName: string,
): Promise<PromotionInsightRow[]> {
  const table = quoteBackupTable(tableName);
  const result = await client.query<PromotionInsightRow>(`
    SELECT
      id::text AS id,
      canonical_product_id::text AS canonical_product_id,
      source_key,
      active,
      metadata,
      to_jsonb(item) - 'id' AS row_snapshot
    FROM ${table} AS item
    ORDER BY id
  `);
  return result.rows;
}

async function prepareCandidateRowsInactive(
  client: PromotionPgClient,
  packet: SemanticPointerPromotionPacket,
  context: {
    backupHash: string;
    backupRowCount: number;
    backupTableName: string;
    operationId: string;
  },
): Promise<void> {
  const rows = packet.candidateRows.map((row) => ({
    ...row,
    active: false,
    metadata: promotionMetadata(row.metadata, packet, context, "prepared_inactive"),
  }));
  const result = await client.query<{ source_key: string }>(
    `
      INSERT INTO insights (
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
        candidate.source_key,
        candidate.canonical_product_id::bigint,
        candidate.product_barcode,
        candidate.product_name,
        candidate.normalized_product_name,
        candidate.category,
        candidate.insight_text,
        candidate.reason_category,
        false,
        candidate.match_scope,
        candidate.metadata,
        CURRENT_TIMESTAMP
      FROM jsonb_to_recordset($1::jsonb) AS candidate(
        source_key text,
        canonical_product_id text,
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
      ON CONFLICT (source_key) WHERE source_key IS NOT NULL
      DO UPDATE SET
        canonical_product_id = EXCLUDED.canonical_product_id,
        product_barcode = EXCLUDED.product_barcode,
        product_name = EXCLUDED.product_name,
        normalized_product_name = EXCLUDED.normalized_product_name,
        category = EXCLUDED.category,
        insight_text = EXCLUDED.insight_text,
        reason_category = EXCLUDED.reason_category,
        active = false,
        match_scope = EXCLUDED.match_scope,
        metadata = EXCLUDED.metadata,
        updated_at = CURRENT_TIMESTAMP
      RETURNING source_key
    `,
    [JSON.stringify(rows)],
  );
  assertExactSourceKeys(
    result.rows.map((row) => row.source_key),
    packet.candidateRows.map((row) => row.source_key),
    "candidate preparation",
  );
}

async function retireExactV1Rows(
  client: PromotionPgClient,
  packet: SemanticPointerPromotionPacket,
  operationId: string,
): Promise<void> {
  const result = await client.query<{ source_key: string }>(
    `
      UPDATE insights
      SET
        active = false,
        updated_at = CURRENT_TIMESTAMP,
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
          'semanticPromotionRetirement',
          jsonb_build_object(
            'operationId', $2::text,
            'packetHash', $3::text,
            'pointerId', $4::text,
            'reason', 'retired_v1_before_v2_activation'
          )
        )
      WHERE active = true
        AND source_key = ANY($1::text[])
      RETURNING source_key
    `,
    [
      packet.expectedActiveV1SourceKeys,
      operationId,
      packet.packetHash,
      packet.pointerId,
    ],
  );
  assertExactSourceKeys(
    result.rows.map((row) => row.source_key),
    packet.expectedActiveV1SourceKeys,
    "v1 retirement",
  );
}

async function disablePointerRows(
  client: PromotionPgClient,
  ids: string[],
  packet: SemanticPointerPromotionPacket,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const result = await client.query<{ id: string }>(
    `
      UPDATE insights
      SET
        active = false,
        updated_at = CURRENT_TIMESTAMP,
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
          'semanticPromotionRollback',
          jsonb_build_object(
            'action', 'disable_pointer',
            'packetHash', $2::text,
            'pointerId', $3::text,
            'rolledBackAt', CURRENT_TIMESTAMP
          )
        )
      WHERE active = true
        AND id = ANY($1::bigint[])
      RETURNING id::text AS id
    `,
    [ids, packet.packetHash, packet.pointerId],
  );
  return result.rows.map((row) => row.id).sort(compareText);
}

async function enforcePromotionSessionPolicy(
  client: PromotionPgClient,
  packet: SemanticPointerPromotionPacket,
  locked: PromotionDatabaseState,
): Promise<void> {
  if (packet.sessionPolicy.action !== "require_zero") {
    throw new Error("Promotion session policy must remain require_zero.");
  }
  const affectedCanonicalProductIds = sortedText([
    ...new Set(
      [...locked.pointerRows, ...packet.candidateRows].flatMap((row) =>
        row.canonical_product_id ? [row.canonical_product_id] : [],
      ),
    ),
  ]);
  const remaining = await readAffectedUnexpiredScanSessions(
    client,
    affectedCanonicalProductIds,
  );
  assertNoUnexpiredAffectedSessions({
    unexpiredAffectedSessionIds: remaining.ids,
  });
}

export function assertNoUnexpiredAffectedSessions(state: {
  unexpiredAffectedSessionCount?: number;
  unexpiredAffectedSessionIds?: string[];
}): void {
  const ids = state.unexpiredAffectedSessionIds ?? [];
  const count = state.unexpiredAffectedSessionCount ?? ids.length;
  if (count > 0) {
    throw new Error(
      `Unexpired scan sessions can still serve stale pointer output: ${ids.join(",")}`,
    );
  }
}

async function retireStaleV2Rows(
  client: PromotionPgClient,
  packet: SemanticPointerPromotionPacket,
  operationId: string,
): Promise<void> {
  if (packet.expectedStaleV2SourceKeys.length === 0) return;
  const result = await client.query<{ source_key: string }>(
    `
      UPDATE insights
      SET
        active = false,
        updated_at = CURRENT_TIMESTAMP,
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
          'semanticPromotionRetirement',
          jsonb_build_object(
            'operationId', $2::text,
            'packetHash', $3::text,
            'pointerId', $4::text,
            'reason', 'stale_same_pointer_v2'
          )
        )
      WHERE active = true
        AND source_key = ANY($1::text[])
      RETURNING source_key
    `,
    [
      packet.expectedStaleV2SourceKeys,
      operationId,
      packet.packetHash,
      packet.pointerId,
    ],
  );
  assertExactSourceKeys(
    result.rows.map((row) => row.source_key),
    packet.expectedStaleV2SourceKeys,
    "stale v2 retirement",
  );
}

async function activateExactV2Rows(
  client: PromotionPgClient,
  packet: SemanticPointerPromotionPacket,
  context: {
    backupHash: string;
    backupRowCount: number;
    backupTableName: string;
    operationId: string;
  },
): Promise<void> {
  const payload = packet.candidateRows.map((row) => ({
    metadata: promotionMetadata(row.metadata, packet, context, "active"),
    source_key: row.source_key,
  }));
  const result = await client.query<{ source_key: string }>(
    `
      UPDATE insights AS insight
      SET
        active = true,
        updated_at = CURRENT_TIMESTAMP,
        metadata = candidate.metadata
      FROM jsonb_to_recordset($1::jsonb) AS candidate(
        source_key text,
        metadata jsonb
      )
      WHERE insight.source_key = candidate.source_key
        AND insight.active = false
      RETURNING insight.source_key
    `,
    [JSON.stringify(payload)],
  );
  assertExactSourceKeys(
    result.rows.map((row) => row.source_key),
    packet.candidateRows.map((row) => row.source_key),
    "v2 activation",
  );
}

function promotionMetadata(
  metadata: Record<string, unknown>,
  packet: SemanticPointerPromotionPacket,
  context: {
    backupHash: string;
    backupRowCount: number;
    backupTableName: string;
    operationId: string;
  },
  state: "active" | "prepared_inactive",
): Record<string, unknown> {
  return {
    ...metadata,
    semanticPromotion: {
      backupHash: context.backupHash,
      backupRowCount: context.backupRowCount,
      backupTable: context.backupTableName,
      operationId: context.operationId,
      packetHash: packet.packetHash,
      payloadHash: packet.payloadHash,
      pointerId: packet.pointerId,
      state,
    },
  };
}

function assertFinalPromotionState(
  packet: SemanticPointerPromotionPacket,
  state: PromotionDatabaseState,
): void {
  if (state.activeV1Rows.length !== 0) {
    throw new Error("Final promotion state still has active v1 rows.");
  }
  assertExactSourceKeys(
    state.activeV2SourceKeys,
    packet.candidateRows.map((row) => row.source_key),
    "final active v2 inventory",
  );
  assertCandidateRowsMatchPacket(packet, state.activeV2Rows);
  if (activeCanonicalOverlapCount(state) !== 0) {
    throw new Error("Final promotion state has active v1/v2 canonical overlap.");
  }
  if (state.unrelatedInventoryHash !== packet.evidence.unrelatedInventoryHash) {
    throw new Error("Final unrelated inventory hash does not match the packet.");
  }
}

function isFinalPromotionState(
  packet: SemanticPointerPromotionPacket,
  state: PromotionDatabaseState,
): boolean {
  try {
    assertFinalPromotionState(packet, state);
    return true;
  } catch {
    return false;
  }
}

function assertCandidateRowsMatchPacket(
  packet: SemanticPointerPromotionPacket,
  rows: PromotionInsightRow[],
): void {
  const bySourceKey = new Map(rows.map((row) => [row.source_key, row]));
  for (const candidate of packet.candidateRows) {
    const row = bySourceKey.get(candidate.source_key);
    if (!row || !row.active || row.canonical_product_id !== candidate.canonical_product_id) {
      throw new Error(`Persisted candidate mismatch: ${candidate.source_key}`);
    }
    const persisted = stripOperationalPromotionMetadata(row.row_snapshot);
    const expected = candidateComparableSnapshot(candidate);
    if (stableJson(persisted) !== stableJson(expected)) {
      throw new Error(`Persisted candidate fields drifted: ${candidate.source_key}`);
    }
  }
}

function candidateComparableSnapshot(
  row: SemanticPointerPromotionPacket["candidateRows"][number],
): Record<string, unknown> {
  return {
    active: true,
    canonical_product_id: row.canonical_product_id,
    category: row.category,
    insight_text: row.insight_text,
    match_scope: row.match_scope,
    metadata: row.metadata,
    normalized_product_name: row.normalized_product_name,
    product_barcode: row.product_barcode,
    product_name: row.product_name,
    reason_category: row.reason_category,
    source_key: row.source_key,
  };
}

function stripOperationalPromotionMetadata(
  snapshot: Record<string, unknown>,
): Record<string, unknown> {
  const comparableFields = [
    "active",
    "canonical_product_id",
    "category",
    "insight_text",
    "match_scope",
    "metadata",
    "normalized_product_name",
    "product_barcode",
    "product_name",
    "reason_category",
    "source_key",
  ];
  const result: Record<string, unknown> = {};
  for (const field of comparableFields) result[field] = snapshot[field] ?? null;
  if (isRecord(result.metadata)) {
    const metadata = { ...result.metadata };
    delete metadata.semanticPromotion;
    result.metadata = metadata;
  }
  if (typeof result.canonical_product_id === "number") {
    result.canonical_product_id = String(result.canonical_product_id);
  }
  return result;
}

function activeCanonicalOverlapCount(state: PromotionDatabaseState): number {
  const v1 = new Set(
    state.activeV1Rows.map((row) => row.canonical_product_id).filter(Boolean),
  );
  return new Set(
    state.activeV2Rows
      .map((row) => row.canonical_product_id)
      .filter((id): id is string => Boolean(id) && v1.has(id)),
  ).size;
}

export async function readAndVerifyPromotionBackup(
  client: PromotionPgClient,
  state: Pick<PromotionDatabaseState, "activeV2Rows">,
  packet: SemanticPointerPromotionPacket,
): Promise<NonNullable<PromotionReport["backup"]>> {
  if (state.activeV2Rows.length === 0) {
    throw new Error("Final promotion state has no active v2 rows to bind a backup.");
  }
  const references = new Map<
    string,
    { hash: string; rowCount: number; tableName: string }
  >();
  for (const row of state.activeV2Rows) {
    const marker = isRecord(row.metadata?.semanticPromotion)
      ? row.metadata.semanticPromotion
      : null;
    if (
      marker?.packetHash !== packet.packetHash ||
      marker?.payloadHash !== packet.payloadHash ||
      marker?.pointerId !== packet.pointerId ||
      marker?.state !== "active" ||
      typeof marker.operationId !== "string" ||
      marker.operationId.length === 0 ||
      typeof marker.backupTable !== "string" ||
      !BACKUP_TABLE_PATTERN.test(marker.backupTable) ||
      typeof marker.backupHash !== "string" ||
      !SHA256_PATTERN.test(marker.backupHash) ||
      !Number.isInteger(marker.backupRowCount) ||
      Number(marker.backupRowCount) < 0
    ) {
      throw new Error(
        `Active v2 row ${row.id} has a missing or malformed persisted backup marker.`,
      );
    }
    const reference = {
      hash: marker.backupHash,
      rowCount: Number(marker.backupRowCount),
      tableName: marker.backupTable,
    };
    references.set(stableJson(reference), reference);
  }
  if (references.size !== 1) {
    throw new Error("Active v2 rows disagree on the persisted promotion backup.");
  }
  const reference = [...references.values()][0]!;
  if (reference.hash !== packet.evidence.inventoryHash) {
    throw new Error(
      "Persisted promotion backup is not bound to the packet's approved pre-migration inventory hash.",
    );
  }
  if (!(await tableExists(client, reference.tableName))) {
    throw new Error("Persisted promotion backup table is missing.");
  }
  const rows = await fetchBackupRows(client, reference.tableName);
  const actualHash = hashInsightRows(rows);
  if (
    rows.length !== reference.rowCount ||
    actualHash !== reference.hash
  ) {
    throw new Error("Persisted promotion backup count/hash failed readback.");
  }
  return {
    hash: actualHash,
    persisted: true,
    rowCount: rows.length,
    tableName: reference.tableName,
  };
}

function assertSameCapturedState(
  expected: PromotionDatabaseState,
  actual: PromotionDatabaseState,
): void {
  const fields: Array<keyof SemanticPointerLiveState> = [
    "activeV1SourceKeys",
    "activeV2SourceKeys",
    "catalogSnapshotHash",
    "pointerInventoryHash",
    "unexpiredAffectedSessionCount",
    "unexpiredAffectedSessionInventoryHash",
    "unexpiredAffectedSessionMaxExpiryAt",
    "unrelatedInventoryHash",
  ];
  const drift = fields.filter((field) => {
    const left = expected[field];
    const right = actual[field];
    return Array.isArray(left)
      ? !sameTextSet(left, right as string[])
      : left !== right;
  });
  if (drift.length > 0) {
    throw new Error(`Promotion state drifted under lock: ${drift.join(", ")}`);
  }
}

function assertArtifactsUnchanged(
  expected: LoadedPromotionArtifacts,
  actual: LoadedPromotionArtifacts,
): void {
  const fields: Array<keyof Pick<
    LoadedPromotionArtifacts,
    | "attestationFileHash"
    | "casesFileHash"
    | "corpusEvaluationFileHash"
    | "corpusManifestFileHash"
    | "packetFileHash"
    | "quarantineManifestFileHash"
  >> = [
    "attestationFileHash",
    "casesFileHash",
    "corpusEvaluationFileHash",
    "corpusManifestFileHash",
    "packetFileHash",
    "quarantineManifestFileHash",
  ];
  const drift = fields.filter((field) => expected[field] !== actual[field]);
  if (drift.length > 0) {
    throw new Error(`Promotion artifacts drifted under lock: ${drift.join(", ")}`);
  }
}

async function assertArtifactsStillUnchanged(
  options: PromotionCliOptions,
  expected: LoadedPromotionArtifacts,
): Promise<void> {
  assertArtifactsUnchanged(expected, await loadPromotionArtifacts(options));
}

function buildReport(input: {
  artifacts: LoadedPromotionArtifacts;
  backup: PromotionReport["backup"];
  database: PromotionDatabaseIdentity;
  mode: PromotionMode;
  operationId: string | null;
  packet: SemanticPointerPromotionPacket;
  state: PromotionDatabaseState;
  status: PromotionReport["status"];
  unrelatedInventoryUnchanged: boolean;
}): PromotionReport {
  return {
    artifactKind: "semantic_pointer_v2_promotion_report",
    artifactVersion: "1.0",
    backup: input.backup,
    database: input.database,
    diff: buildSemanticPointerPromotionDiff(input.packet),
    evidence: {
      attestationFileHash: input.artifacts.attestationFileHash,
      casesFileHash: input.artifacts.casesFileHash,
      corpusEvaluationFileHash: input.artifacts.corpusEvaluationFileHash,
      corpusManifestFileHash: input.artifacts.corpusManifestFileHash,
      hostileCorpusHash: input.packet.evidence.hostileCorpusHash,
      packetFileHash: input.artifacts.packetFileHash,
      packetHash: input.packet.packetHash,
      quarantineManifestFileHash: input.artifacts.quarantineManifestFileHash,
      quarantineManifestHash: input.artifacts.quarantineIndex.manifestHash,
    },
    lock: {
      acquired: true,
      key: GENERATED_INSIGHT_TRANSACTION_LOCK_KEY,
    },
    mode: input.mode,
    operationId: input.operationId,
    pointerId: input.packet.pointerId,
    status: input.status,
    verification: {
      activeV1Count: input.state.activeV1Rows.length,
      activeV2Count: input.state.activeV2Rows.length,
      activeV1V2CanonicalOverlapCount: activeCanonicalOverlapCount(input.state),
      artifactsStableUnderLock: true,
      candidateRowsMatchPacket:
        input.status === "dry_run_ready" || input.status === "rollback_proved"
          ? false
          : isFinalPromotionState(input.packet, input.state),
      unexpiredAffectedSessionCount:
        input.state.unexpiredAffectedSessionCount,
      unrelatedInventoryUnchanged: input.unrelatedInventoryUnchanged,
    },
  };
}

export async function readDatabaseIdentity(
  client: PromotionPgClient,
): Promise<PromotionDatabaseIdentity> {
  const result = await client.query<{
    database_name: string;
    server_address: string | null;
    server_port: number | null;
    system_identifier: string;
  }>(`
    SELECT
      current_database() AS database_name,
      inet_server_addr()::text AS server_address,
      inet_server_port() AS server_port,
      control.system_identifier::text AS system_identifier
    FROM pg_control_system() AS control
  `);
  const row = result.rows[0];
  if (!row) throw new Error("Unable to read database identity.");
  return {
    databaseName: row.database_name,
    identityHash: buildSemanticPointerDatabaseIdentityHash({
      databaseName: row.database_name,
      systemIdentifier: row.system_identifier,
    }),
    serverAddress: row.server_address,
    serverPort: row.server_port,
    systemIdentifier: row.system_identifier,
  };
}

export function assertPromotionDatabaseIdentityMatchesPacket(
  packet: Pick<SemanticPointerPromotionPacket, "targetDatabase">,
  actual: SemanticPointerPromotionTargetDatabase,
): void {
  if (
    packet.targetDatabase.databaseName !== actual.databaseName ||
    packet.targetDatabase.systemIdentifier !== actual.systemIdentifier ||
    packet.targetDatabase.identityHash !== actual.identityHash
  ) {
    throw new Error(
      "Connected database does not match the human-approved promotion target identity.",
    );
  }
}

function createClient(databaseUrl: string): PromotionPgClient {
  return new Client({ connectionString: databaseUrl, ssl: pgSslConfig() });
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
  return { ...(ca ? { ca } : {}), rejectUnauthorized: !insecure };
}

function parsePostgresUrl(value: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Database URL must be a valid PostgreSQL URL.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("Database URL must use postgres:// or postgresql://.");
  }
  return parsed;
}

function isExplicitLocalTarget(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  const localHost =
    host === "" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1";
  const database = decodeURIComponent(parsed.pathname.replace(/^\//u, ""));
  return localHost && LOCAL_DATABASE_MARKER_PATTERN.test(database);
}

function buildPromotionBackupTableName(now = new Date()): string {
  const timestamp = now
    .toISOString()
    .replace(/[-:.]/gu, "")
    .replace("T", "t")
    .replace("Z", "z");
  return `insights_semantic_v2_backup_${timestamp}_${randomUUID().replace(/-/gu, "").slice(0, 8)}`;
}

function quoteBackupTable(tableName: string): string {
  if (!BACKUP_TABLE_PATTERN.test(tableName)) {
    throw new Error("Invalid promotion backup table name.");
  }
  return `"${tableName}"`;
}

async function tableExists(
  client: PromotionPgClient,
  tableName: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    "SELECT to_regclass($1)::text IS NOT NULL AS exists",
    [tableName],
  );
  return result.rows[0]?.exists === true;
}

export function hashInsightRows(rows: PromotionInsightRow[]): string {
  return sha256FileContents(
    stableJson(
      [...rows]
        .sort((left, right) => compareBigintText(left.id, right.id))
        .map((row) => ({ id: row.id, row_snapshot: row.row_snapshot })),
    ),
  );
}

function sourceKeyVersion(value: string | null): "v1" | "v2" | null {
  if (value?.startsWith("generated:v1:exact_product:")) return "v1";
  if (value?.startsWith("generated:v2:exact_product:")) return "v2";
  return null;
}

function requireSourceKey(row: PromotionInsightRow): string {
  if (!row.source_key) throw new Error(`Insight ${row.id} has no source key.`);
  return row.source_key;
}

function assertExactSourceKeys(
  actual: string[],
  expected: string[],
  operation: string,
): void {
  if (!sameTextSet(actual, expected)) {
    throw new Error(`${operation} did not affect exactly the packet source keys.`);
  }
}

function sameTextSet(left: string[], right: string[]): boolean {
  const a = sortedText(left);
  const b = sortedText(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sortedText(values: string[]): string[] {
  return [...values].sort(compareText);
}

function compareBigintText(left: string, right: string): number {
  const a = BigInt(left);
  const b = BigInt(right);
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort(compareText)
      .map((key) => `${JSON.stringify(key)}:${stableJson(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function parseJson(value: string, label: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new Error(`Invalid ${label} JSON.`);
  }
}

function isPositiveNumber(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return value;
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function printHelp(): void {
  process.stdout.write(`Semantic pointer v2 promotion migration

Usage:
  pnpm insights:promote:pointer-v2 -- --database-env DATABASE_PUBLIC_URL --allow-non-local-db

Modes (mutually exclusive; default is dry-run):
  --dry-run             Validate packet, evidence, target DB, diff, lock, and drift checks without mutation.
  --prove-rollback      Execute the complete transition in a transaction, roll it back, and prove restoration.
  --rollback-disable    Post-commit fail-closed rollback: disable every row owned by this pointer.
  --write               Back up the pointer inventory and atomically retire v1 before activating v2.
  --verify-only         Verify the exact final v2 state, quarantine releases, overlaps, and unrelated inventory.

Session safety:
  Packets bind count/hash/max-expiry for affected pre-migration scan sessions and require
  zero after the 30-minute TTL. The migration never mutates sessions; it rechecks zero
  under the scan_sessions table lock before mutation. Fresh final-v2 sessions are safe.

Database target:
  --database-url <url>  Explicit URL. Never printed in reports.
  --database-env <name> Read an injected URL. Allowlist: DATABASE_URL or DATABASE_PUBLIC_URL.
  --allow-non-local-db  Required for every non-local target, including Railway/production.

Evidence:
  --packet <path>
  --corpus-manifest <path>
  --corpus-evaluation <path>
  --quarantine-manifest <path>
  --pointer <id>        Defaults to frozen_fish.
  --format json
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
