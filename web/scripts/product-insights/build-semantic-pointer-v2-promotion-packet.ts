#!/usr/bin/env tsx
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildGeneratedInsightImportDryRun,
  type GeneratedInsightReviewCandidate,
} from "../../src/lib/product-insights/insight-candidate-review";
import {
  assertSemanticPointerCorpusEvaluationMatchesCases,
  buildSemanticPointerCorpusAttestationBinding,
  validateSemanticPointerCorpusHumanAttestation,
  type SemanticPointerCorpusCase,
} from "../../src/lib/product-insights/semantic-pointer-corpus";
import {
  buildSemanticPointerPromotionProposal,
  assertPromotionCandidatesMatchCorpus,
  finalizeSemanticPointerPromotionPacket,
  readSemanticPointerCorpusEvidence,
  sha256FileContents,
  type SemanticPointerPromotionApprovalRecord,
  type SemanticPointerPromotionPacket,
  type SemanticPointerPromotionProposal,
} from "../../src/lib/product-insights/semantic-pointer-promotion";
import {
  buildSemanticPointerQuarantineIndex,
  type SemanticPointerQuarantineIndex,
} from "../../src/lib/product-insights/semantic-pointer-quarantine";
import {
  assertNoCrossPointerCandidateOverlap,
  assertNoPointerRowAmbiguity,
  assertPromotionCatalogSnapshotMatchesCandidates,
  assertPromotionCatalogSnapshotMatchesCorpus,
  assertPromotionDatabaseTarget,
  hashInsightRows,
  readAffectedUnexpiredScanSessions,
  readDatabaseIdentity,
  readCurrentSemanticPointerCatalogSnapshot,
  rowClaimsPointer,
  type PromotionInsightRow,
  type PromotionPgClient,
} from "./promote-semantic-pointer-v2";
import { readFrozenFishHumanAttestationFile } from "./generate-frozen-fish-gold-corpus";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: {
    connectionString: string;
    ssl?: { ca?: string; rejectUnauthorized: boolean };
  }) => PromotionPgClient;
};
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const BASE = path.join(
  REPO_ROOT,
  "docs/data/insight-pointer-semantic-v2-2026-07-12",
);
const DATABASE_ENV_ALLOWLIST = new Set(["DATABASE_URL", "DATABASE_PUBLIC_URL"]);

interface BuilderOptions {
  allowNonLocalDb: boolean;
  approvalPath: string | null;
  approvalTemplateOutput: string;
  candidatePath: string;
  corpusEvaluationPath: string;
  corpusManifestPath: string;
  databaseUrl: string | null;
  mode: "finalize-packet" | "prepare-proposal";
  packetOutput: string;
  pointerId: string;
  proposalOutput: string;
  proposalPath: string | null;
  quarantineManifestPath: string;
}

export interface CorpusGate {
  attestationFileHash: string;
  cases: SemanticPointerCorpusCase[];
  casesFileHash: string;
  corpusHash: string;
  corpusManifestFileHash: string;
  evaluatedAt: string;
  evaluationFileHash: string;
  hostileCorpusHash: string;
}

async function main(): Promise<void> {
  const options = parseBuilderArgs(process.argv.slice(2));
  if (options.mode === "finalize-packet") {
    const packet = await finalizePacket(options);
    process.stdout.write(
      `${JSON.stringify({
        artifactKind: "semantic_pointer_v2_packet_build_report",
        mode: options.mode,
        packetHash: packet.packetHash,
        packetOutput: relativePath(options.packetOutput),
        payloadHash: packet.payloadHash,
        pointerId: packet.pointerId,
      }, null, 2)}\n`,
    );
    return;
  }
  await prepareProposal(options);
}

export function parseBuilderArgs(
  argv: string[],
  env: Readonly<Record<string, string | undefined>> = process.env,
): BuilderOptions {
  let mode: BuilderOptions["mode"] | null = null;
  let databaseUrl: string | null = null;
  let explicitDatabase = false;
  const options: Omit<BuilderOptions, "databaseUrl" | "mode"> = {
    allowNonLocalDb: false,
    approvalPath: null,
    approvalTemplateOutput: path.join(BASE, "promotion-approval.template.json"),
    candidatePath: path.join(BASE, "generated/approved-canonical-candidates.jsonl"),
    corpusEvaluationPath: path.join(BASE, "corpus/evaluation.json"),
    corpusManifestPath: path.join(BASE, "corpus/manifest.json"),
    packetOutput: path.join(BASE, "promotion-packet.json"),
    pointerId: "frozen_fish",
    proposalOutput: path.join(BASE, "promotion-proposal.json"),
    proposalPath: null,
    quarantineManifestPath: path.join(BASE, "quarantine-manifest.json"),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;
    if (arg === "--prepare-proposal" || arg === "--finalize-packet") {
      if (mode) throw new Error("Builder modes are mutually exclusive.");
      mode = arg.slice(2) as BuilderOptions["mode"];
    } else if (arg === "--database-url") {
      if (explicitDatabase) throw new Error("Select only one database source.");
      databaseUrl = requireValue(argv, index, arg);
      explicitDatabase = true;
      index += 1;
    } else if (arg === "--database-env") {
      if (explicitDatabase) throw new Error("Select only one database source.");
      const name = requireValue(argv, index, arg);
      if (!DATABASE_ENV_ALLOWLIST.has(name)) {
        throw new Error("--database-env must be DATABASE_URL or DATABASE_PUBLIC_URL.");
      }
      databaseUrl = env[name] ?? null;
      if (!databaseUrl) throw new Error(`Selected database environment variable is unset: ${name}`);
      explicitDatabase = true;
      index += 1;
    } else if (arg === "--allow-non-local-db") {
      options.allowNonLocalDb = true;
    } else if (arg === "--candidate-jsonl") {
      options.candidatePath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--corpus-manifest") {
      options.corpusManifestPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--corpus-evaluation") {
      options.corpusEvaluationPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--quarantine-manifest") {
      options.quarantineManifestPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--proposal-output") {
      options.proposalOutput = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--approval-template-output") {
      options.approvalTemplateOutput = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--proposal") {
      options.proposalPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--approval") {
      options.approvalPath = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--packet-output") {
      options.packetOutput = resolveRepoPath(requireValue(argv, index, arg));
      index += 1;
    } else if (arg === "--pointer") {
      options.pointerId = requireValue(argv, index, arg);
      index += 1;
    } else if (arg === "--format") {
      if (requireValue(argv, index, arg) !== "json") {
        throw new Error("Only --format json is supported.");
      }
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!mode) throw new Error("Select --prepare-proposal or --finalize-packet.");
  if (mode === "prepare-proposal") {
    databaseUrl ??= env.DATABASE_URL ?? null;
    if (!databaseUrl) throw new Error("Proposal preparation requires a database target.");
    assertPromotionDatabaseTarget(databaseUrl, options.allowNonLocalDb);
  } else if (!options.proposalPath || !options.approvalPath) {
    throw new Error("--finalize-packet requires --proposal and --approval.");
  }
  return { ...options, databaseUrl, mode };
}

async function prepareProposal(options: BuilderOptions): Promise<void> {
  if (!options.databaseUrl) throw new Error("Missing proposal database target.");
  const [corpus, quarantineIndex, reviewCandidates] = await Promise.all([
    loadCorpusGate(options),
    loadQuarantineIndex(options.quarantineManifestPath),
    readReviewCandidates(options.candidatePath, options.pointerId),
  ]);
  const client = new Client({
    connectionString: options.databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  let transactionOpen = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    transactionOpen = true;
    const databaseIdentity = await readDatabaseIdentity(client);
    const allRows = await fetchAllRows(client);
    const pointerRows = allRows.filter((row) => rowClaimsPointer(row, options.pointerId));
    const unrelatedRows = allRows.filter((row) => !rowClaimsPointer(row, options.pointerId));
    const activeV1SourceKeys = sourceKeys(pointerRows, "v1");
    const activeV2SourceKeys = sourceKeys(pointerRows, "v2");
    assertNoPointerRowAmbiguity(pointerRows, options.pointerId);
    if (activeV1SourceKeys.length === 0) {
      throw new Error("Proposal requires a complete non-empty active v1 inventory.");
    }
    const inventoryHash = hashInsightRows(pointerRows);
    const unrelatedInventoryHash = hashInsightRows(unrelatedRows);
    const catalogSnapshot = await readCurrentSemanticPointerCatalogSnapshot(
      client,
      options.pointerId,
      {
        activeInsightRows: allRows,
        hostileCorpusHash: corpus.hostileCorpusHash,
        quarantineIndex,
      },
    );
    const conflictIndexHash = catalogSnapshot.conflictIndexHash;
    const quarantineRevision = `${quarantineIndex.revision}:${quarantineIndex.manifestHash}`;
    const corpusCases = new Map(
      corpus.cases.map((corpusCase) => [corpusCase.canonicalProductId, corpusCase]),
    );
    const gatedCandidates = reviewCandidates.map((candidate) => {
      const canonicalProductId = candidate.candidate.canonicalProductId;
      if (!canonicalProductId) {
        throw new Error(`Candidate lacks canonical identity: ${candidate.candidate.sourceKey}`);
      }
      const corpusCase = corpusCases.get(canonicalProductId);
      if (
        !corpusCase ||
        corpusCase.label !== "accept" ||
        corpusCase.expectedStatus !== "eligible" ||
        !corpusCase.expectedImportable
      ) {
        throw new Error(
          `Candidate lacks an exact human-attested corpus accept case: ${candidate.candidate.sourceKey}`,
        );
      }
      return {
        ...candidate,
        semanticReview: candidate.semanticReview
          ? {
              ...candidate.semanticReview,
              promotionGate: {
                catalogSnapshotHash: catalogSnapshot.hash,
                conflictChecked: true as const,
                conflictIndexHash,
                corpusCaseEvidenceHash: corpusCase.evidenceHash,
                corpusCaseId: corpusCase.caseId,
                corpusDecisionHash: corpusCase.evidence.decisionHash,
                hostileCorpusHash: corpus.hostileCorpusHash,
                inventoryHash,
                quarantineChecked: true as const,
                quarantineRevision,
              },
            }
          : undefined,
      };
    });
    const dryRun = buildGeneratedInsightImportDryRun({
      candidates: gatedCandidates,
      sourcePath: relativePath(options.candidatePath),
    });
    if (dryRun.blockedRows.length > 0 || dryRun.importableRows.length === 0) {
      throw new Error(
        `Promotion candidates are incomplete: ${dryRun.blockedRows.length} blocked, ${dryRun.importableRows.length} importable.`,
      );
    }
    const candidateCanonicalIds = new Set(
      dryRun.importableRows.map((row) => row.canonical_product_id),
    );
    const crossPointerOverlaps = unrelatedRows.filter(
      (row) => row.active && candidateCanonicalIds.has(row.canonical_product_id),
    );
    if (crossPointerOverlaps.length > 0) {
      assertNoCrossPointerCandidateOverlap(
        crossPointerOverlaps,
        // Only candidateRows is used by this assertion.
        { candidateRows: dryRun.importableRows } as never,
      );
    }
    const specHashes = new Set(
      gatedCandidates.flatMap((candidate) => {
        const hash = candidate.semanticReview?.decision.specHash;
        return hash ? [hash] : [];
      }),
    );
    if (specHashes.size !== 1) throw new Error("Candidates must share one semantic spec hash.");
    const staleV2 = activeV2SourceKeys.filter(
      (key) => !dryRun.importableRows.some((row) => row.source_key === key),
    );
    const affectedCanonicalProductIds = [
      ...new Set(
        [...pointerRows, ...dryRun.importableRows].flatMap((row) =>
          row.canonical_product_id ? [row.canonical_product_id] : [],
        ),
      ),
    ].sort();
    const affectedSessions = await readAffectedUnexpiredScanSessions(
      client,
      affectedCanonicalProductIds,
    );
    if (affectedSessions.ids.length > 0) {
      throw new Error(
        `Unexpired affected scan sessions exist (count=${affectedSessions.ids.length}, hash=${affectedSessions.hash}, maxExpiryAt=${affectedSessions.maxExpiryAt ?? "unknown"}). Wait for the 30-minute TTL and rebuild; this release never mutates sessions.`,
      );
    }
    const proposal = buildSemanticPointerPromotionProposal({
      artifactKind: "semantic_pointer_v2_promotion_packet",
      artifactVersion: "1.0",
      candidateRows: dryRun.importableRows,
      evidence: {
        catalogSnapshotHash: catalogSnapshot.hash,
        conflictIndexHash,
        corpusAttestationFileHash: corpus.attestationFileHash,
        corpusCasesFileHash: corpus.casesFileHash,
        corpusHash: corpus.corpusHash,
        corpusManifestFileHash: corpus.corpusManifestFileHash,
        hostileCorpusHash: corpus.hostileCorpusHash,
        inventoryHash,
        metricsHash: corpus.evaluationFileHash,
        quarantineManifestHash: quarantineIndex.manifestHash,
        quarantineRevision: quarantineIndex.revision,
        specHash: [...specHashes][0]!,
        unrelatedInventoryHash,
      },
      expectedActiveV1SourceKeys: activeV1SourceKeys,
      expectedActiveV2SourceKeys: activeV2SourceKeys,
      expectedStaleV2SourceKeys: staleV2,
      generatedAt: corpus.evaluatedAt,
      pointerId: options.pointerId,
      rollbackPolicy: {
        action: "disable_pointer",
        expectedPostPromotionV2SourceKeys: dryRun.importableRows
          .map((row) => row.source_key)
          .sort(),
        preserveUnrelatedInventoryHash: unrelatedInventoryHash,
      },
      sessionPolicy: {
        action: "require_zero",
        expectedUnexpiredAffectedSessionCount: 0,
        expectedUnexpiredAffectedSessionInventoryHash: affectedSessions.hash,
        expectedUnexpiredAffectedSessionMaxExpiryAt: null,
        naturalExpiryTtlMinutes: 30,
      },
      targetDatabase: {
        databaseName: databaseIdentity.databaseName,
        identityHash: databaseIdentity.identityHash,
        systemIdentifier: databaseIdentity.systemIdentifier,
      },
    });
    assertPromotionCatalogSnapshotMatchesCorpus(catalogSnapshot, corpus.cases);
    assertPromotionCatalogSnapshotMatchesCandidates(proposal, catalogSnapshot);
    assertPromotionCandidatesMatchCorpus(proposal, corpus.cases);
    await client.query("COMMIT");
    transactionOpen = false;
    const approvalTemplate = {
      artifactKind: "semantic_pointer_v2_promotion_approval",
      artifactVersion: "1.0",
      decision: "pending_replace_with_approve_after_review",
      expectedPayloadHash: proposal.payloadHash,
      expectedTargetDatabaseIdentityHash:
        proposal.targetDatabase.identityHash,
      pointerId: proposal.pointerId,
      rationale: "",
      reviewedAt: "",
      reviewedBy: "",
    };
    await Promise.all([
      writeJson(options.proposalOutput, proposal),
      writeJson(options.approvalTemplateOutput, approvalTemplate),
    ]);
    process.stdout.write(
      `${JSON.stringify({
        activeV1Count: activeV1SourceKeys.length,
        activeV2Count: activeV2SourceKeys.length,
        approvalTemplateOutput: relativePath(options.approvalTemplateOutput),
        artifactKind: "semantic_pointer_v2_packet_build_report",
        candidateCount: proposal.candidateRows.length,
        mode: options.mode,
        payloadHash: proposal.payloadHash,
        proposalOutput: relativePath(options.proposalOutput),
        sessionPolicyAction: proposal.sessionPolicy.action,
        unexpiredAffectedSessionCount:
          proposal.sessionPolicy.expectedUnexpiredAffectedSessionCount,
        unexpiredAffectedSessionInventoryHash:
          proposal.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash,
        unexpiredAffectedSessionMaxExpiryAt:
          proposal.sessionPolicy.expectedUnexpiredAffectedSessionMaxExpiryAt,
        staleV2Count: staleV2.length,
        targetDatabase: proposal.targetDatabase,
      }, null, 2)}\n`,
    );
  } catch (error) {
    if (transactionOpen) await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function finalizePacket(
  options: BuilderOptions,
): Promise<SemanticPointerPromotionPacket> {
  if (!options.proposalPath || !options.approvalPath) {
    throw new Error("Finalization paths are missing.");
  }
  const [corpus, proposal, approval, quarantineIndex] = await Promise.all([
    loadCorpusGate(options),
    readJson(options.proposalPath) as Promise<SemanticPointerPromotionProposal>,
    readJson(options.approvalPath) as Promise<SemanticPointerPromotionApprovalRecord>,
    loadQuarantineIndex(options.quarantineManifestPath),
  ]);
  const packet = finalizeSemanticPointerPromotionPacket(proposal, approval, {
    quarantineIndex,
    requiredPointerId: options.pointerId,
  });
  assertPromotionProposalMatchesCurrentGates(
    packet,
    corpus,
    quarantineIndex,
  );
  await writeJson(options.packetOutput, packet);
  return packet;
}

export function assertPromotionProposalMatchesCurrentGates(
  proposal: Pick<
    SemanticPointerPromotionProposal,
    "candidateRows" | "evidence" | "generatedAt" | "pointerId"
  >,
  corpus: CorpusGate,
  quarantine: Pick<
    SemanticPointerQuarantineIndex,
    "manifestHash" | "revision"
  >,
): void {
  const currentSpecHashes = new Set(
    corpus.cases
      .filter((corpusCase) => corpusCase.pointerId === proposal.pointerId)
      .map((corpusCase) => corpusCase.evidence.specHash),
  );
  if (currentSpecHashes.size !== 1) {
    throw new Error(
      "Current corpus must bind exactly one semantic specification hash.",
    );
  }
  const currentSpecHash = [...currentSpecHashes][0]!;
  const mismatches = [
    [
      "corpusAttestationFileHash",
      proposal.evidence.corpusAttestationFileHash,
      corpus.attestationFileHash,
    ],
    [
      "corpusCasesFileHash",
      proposal.evidence.corpusCasesFileHash,
      corpus.casesFileHash,
    ],
    ["corpusHash", proposal.evidence.corpusHash, corpus.corpusHash],
    [
      "corpusManifestFileHash",
      proposal.evidence.corpusManifestFileHash,
      corpus.corpusManifestFileHash,
    ],
    [
      "hostileCorpusHash",
      proposal.evidence.hostileCorpusHash,
      corpus.hostileCorpusHash,
    ],
    ["metricsHash", proposal.evidence.metricsHash, corpus.evaluationFileHash],
    ["specHash", proposal.evidence.specHash, currentSpecHash],
    [
      "quarantineManifestHash",
      proposal.evidence.quarantineManifestHash,
      quarantine.manifestHash,
    ],
    [
      "quarantineRevision",
      proposal.evidence.quarantineRevision,
      quarantine.revision,
    ],
    ["generatedAt", proposal.generatedAt, corpus.evaluatedAt],
  ].filter(([, actual, expected]) => actual !== expected);
  if (mismatches.length > 0) {
    throw new Error(
      `Promotion proposal drifted from current finalization gates: ${mismatches
        .map(([field]) => field)
        .join(", ")}`,
    );
  }
  assertPromotionCandidatesMatchCorpus(proposal, corpus.cases);
}

async function loadCorpusGate(options: BuilderOptions): Promise<CorpusGate> {
  const manifestRaw = await readFile(options.corpusManifestPath, "utf8");
  const manifest = JSON.parse(manifestRaw) as unknown;
  const corpus = readSemanticPointerCorpusEvidence(
    manifest,
    sha256FileContents(manifestRaw),
  );
  if (!isRecord(manifest) || !isRecord(manifest.hashes)) {
    throw new Error("Corpus manifest is invalid.");
  }
  const casesRaw = await readFile(
    path.join(path.dirname(options.corpusManifestPath), "cases.jsonl"),
    "utf8",
  );
  const cases = casesRaw
    .split(/\n/u)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SemanticPointerCorpusCase);
  const binding = buildSemanticPointerCorpusAttestationBinding(cases);
  if (
    binding.casesFileHash !== sha256FileContents(casesRaw) ||
    binding.casesFileHash !== manifest.hashes.casesFileHash ||
    binding.corpusHash !== corpus.corpusHash ||
    binding.hostileCorpusHash !== corpus.hostileCorpusHash
  ) {
    throw new Error("Corpus cases/manifest binding drifted.");
  }
  const attestationMetadata = isRecord(manifest.humanAttestation)
    ? manifest.humanAttestation
    : null;
  if (
    attestationMetadata?.currentStatus !== "approved" ||
    typeof attestationMetadata.attestationPath !== "string"
  ) {
    throw new Error("Corpus human attestation is not approved.");
  }
  const attestationSource = await readFrozenFishHumanAttestationFile(
    attestationMetadata.attestationPath,
  );
  const attestationRaw = attestationSource.raw;
  const attestation = attestationSource.value;
  const attestationValidation = validateSemanticPointerCorpusHumanAttestation(
    attestation,
    binding,
  );
  if (!attestationValidation.valid || !attestationValidation.attestation) {
    throw new Error(`Corpus attestation invalid: ${attestationValidation.errors.join("; ")}`);
  }
  const reviewProvenance = isRecord(manifest.reviewProvenance)
    ? manifest.reviewProvenance
    : null;
  if (
    reviewProvenance?.humanReviewComplete !== true ||
    reviewProvenance.humanReviewerId !==
      attestationValidation.attestation.reviewerId
  ) {
    throw new Error("Corpus manifest human-review provenance is incomplete or stale.");
  }
  const evaluationRaw = await readFile(options.corpusEvaluationPath, "utf8");
  const evaluation = JSON.parse(evaluationRaw) as unknown;
  const claimedResult = isRecord(evaluation) && isRecord(evaluation.evaluation)
    ? evaluation.evaluation
    : null;
  const result = assertSemanticPointerCorpusEvaluationMatchesCases({
    attestation: attestationValidation.attestation,
    binding,
    cases,
    evaluation: claimedResult,
  });
  const gates = result && isRecord(result.gates) ? result.gates : null;
  const metrics = result && isRecord(result.metrics) ? result.metrics : null;
  const review = result && isRecord(result.review) ? result.review : null;
  const evaluatedAt = isRecord(evaluation) ? evaluation.evaluatedAt : null;
  if (
    !isRecord(evaluation) ||
    evaluation.pointerId !== options.pointerId ||
    evaluation.corpusHash !== corpus.corpusHash ||
    evaluation.hostileCorpusHash !== corpus.hostileCorpusHash ||
    gates?.promotionReady !== true ||
    metrics?.precision !== 1 ||
    metrics?.recall !== 1 ||
    Number(metrics?.precisionDenominator ?? 0) <= 0 ||
    Number(metrics?.recallDenominator ?? 0) <= 0 ||
    review?.attestedBy !== attestationValidation.attestation.reviewerId ||
    review?.attestationProvided !== true ||
    review?.humanReviewedCount !== cases.length ||
    review?.requiredHumanReviewCount !== 0 ||
    !Array.isArray(review?.attestationErrors) ||
    review.attestationErrors.length !== 0 ||
    typeof evaluatedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(evaluatedAt)
  ) {
    throw new Error("Corpus evaluation is not human-approved and promotion-ready.");
  }
  return {
    attestationFileHash: sha256FileContents(attestationRaw),
    cases,
    casesFileHash: binding.casesFileHash,
    corpusHash: corpus.corpusHash,
    corpusManifestFileHash: corpus.manifestFileHash,
    evaluatedAt,
    evaluationFileHash: sha256FileContents(evaluationRaw),
    hostileCorpusHash: corpus.hostileCorpusHash,
  };
}

async function loadQuarantineIndex(pathname: string): Promise<SemanticPointerQuarantineIndex> {
  return buildSemanticPointerQuarantineIndex(await readJson(pathname));
}

async function readReviewCandidates(
  pathname: string,
  pointerId: string,
): Promise<GeneratedInsightReviewCandidate[]> {
  const raw = await readFile(pathname, "utf8");
  return raw
    .split(/\n/u)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as GeneratedInsightReviewCandidate)
    .filter(
      (candidate) =>
        candidate.candidate.sourceKeyVersion === "v2" &&
        candidate.semanticReview?.pointerId === pointerId &&
        candidate.semanticReview.decision.aggregateStatus === "eligible" &&
        candidate.semanticReview.decision.importable,
    );
}

async function fetchAllRows(client: PromotionPgClient): Promise<PromotionInsightRow[]> {
  const result = await client.query<PromotionInsightRow>(`
    SELECT id::text AS id, canonical_product_id::text AS canonical_product_id,
      source_key, active, metadata, to_jsonb(insights) - 'id' AS row_snapshot
    FROM insights ORDER BY id
  `);
  return result.rows;
}

function sourceKeys(rows: PromotionInsightRow[], version: "v1" | "v2"): string[] {
  return rows
    .filter(
      (row) =>
        row.active &&
        row.source_key?.startsWith(`generated:${version}:exact_product:`),
    )
    .map((row) => row.source_key!)
    .sort();
}

async function readJson(pathname: string): Promise<unknown> {
  return JSON.parse(await readFile(pathname, "utf8")) as unknown;
}

async function writeJson(pathname: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(pathname), { recursive: true });
  await writeFile(pathname, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function pgSslConfig() {
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    ["require", "verify-ca", "verify-full"].includes(process.env.PGSSLMODE ?? "");
  if (!sslRequested) return undefined;
  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return { ...(ca ? { ca } : {}), rejectUnauthorized: !insecure };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}.`);
  return value;
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function relativePath(value: string): string {
  return path.relative(REPO_ROOT, value);
}

function printHelp(): void {
  process.stdout.write(`Build a target-bound semantic pointer v2 promotion packet

Prepare an unsigned, read-only proposal and hash-bound approval template:
  pnpm insights:build:pointer-v2-packet -- --prepare-proposal --database-env DATABASE_PUBLIC_URL --allow-non-local-db

Session safety (scan_sessions have a 30-minute TTL):
  Proposal preparation requires zero affected unexpired sessions. Wait for their TTL and rebuild;
  this release never updates or deletes scan sessions.

Finalize after a human reviews the exact payloadHash and supplies a separate approval file:
  pnpm insights:build:pointer-v2-packet -- --finalize-packet --proposal <proposal.json> --approval <approval.json>
`);
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
