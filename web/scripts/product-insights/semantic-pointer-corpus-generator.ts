#!/usr/bin/env node

// Generic semantic-pointer corpus generator; pointer wrappers supply frozen config.

import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildSemanticPointerCorpusAttestationBinding,
  buildSemanticPointerExpectedCoverage,
  evaluateSemanticPointerCorpus,
  selectSourceFamilyStratifiedSample,
  semanticCorpusHash,
  stableCorpusStringify,
  type SemanticPointerCorpusCase,
  type SemanticPointerCorpusLabel,
  type SemanticPointerCorpusReviewer,
  type SemanticPointerCorpusSampleContract,
} from "../../src/lib/product-insights/semantic-pointer-corpus";
import type {
  SemanticPointerEligibilityDecision,
} from "../../src/lib/product-insights/semantic-pointer-classifier";
import {
  FROZEN_FISH_CORPUS_CONFIG,
  FROZEN_FISH_LEGACY_SNAPSHOT_REPO_PATH,
  FROZEN_FISH_SEMANTIC_SNAPSHOT_REPO_PATH,
  FROZEN_FISH_UNIVERSE_MANIFEST_REPO_PATH,
  FROZEN_FISH_UNIVERSE_MANIFEST_SHA256,
  type SemanticPointerCorpusGeneratorConfig,
} from "./semantic-pointer-corpus-config";

const DEFAULT_LEGACY_PATH = FROZEN_FISH_LEGACY_SNAPSHOT_REPO_PATH;
const DEFAULT_SEMANTIC_PATH = FROZEN_FISH_SEMANTIC_SNAPSHOT_REPO_PATH;
const DEFAULT_OUTPUT_DIR =
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus";
const DEFAULT_REVIEW_LABELS_PATH =
  "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/review-labels.jsonl";
export const FROZEN_FISH_HUMAN_ATTESTATION_REPO_PATH =
  FROZEN_FISH_CORPUS_CONFIG.canonicalHumanAttestationRepoPath;
const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

interface LegacyImportRow {
  canonical_product_id: string;
  product_name: string;
  source_key: string;
}

interface SemanticDecisionRow {
  canonicalName: string;
  canonicalNameVariants: string[];
  canonicalProductId: string;
  decision: SemanticPointerEligibilityDecision;
  displayTerm: string;
  pointerId: string;
  sourceProductIds: string[];
}

export interface SemanticPointerCorpusGeneratorOptions {
  bootstrapReviewLabelsPath?: string;
  externalConfigSource?: {
    fileHash: string;
    inputPath: string;
  };
  humanAttestationPath?: string;
  legacyPath: string;
  outputDir: string;
  reviewLabelsPath: string;
  semanticPath: string;
  universeManifestPath: string;
  universeManifestSha256: string;
}

type FrozenFishCliOptions = Omit<
  SemanticPointerCorpusGeneratorOptions,
  "universeManifestPath" | "universeManifestSha256"
>;

type CliOptions = SemanticPointerCorpusGeneratorOptions;

interface ParsedCliOptions {
  configPath?: string;
  configSha256?: string;
  generatorOptions: Partial<CliOptions>;
}

interface SemanticPointerUniverseInputBinding {
  canonicalIdCount: number;
  canonicalIdsHash: string;
  fileHash: string;
  path: string;
  rawSource?: SemanticPointerRawSourceBinding;
  recordCount: number;
}

interface SemanticPointerRawSourceBinding {
  fileHash: string;
  path: string;
  recordCount: number;
  selection: string;
}

export interface SemanticPointerCorpusUniverseManifest {
  artifactKind: "semantic_pointer_corpus_universe_manifest";
  artifactVersion: "1.0";
  generationProvenance: {
    generatedAt: string;
    generatorId: string;
    sourceAuthority: string;
  };
  inputs: {
    legacyV1: SemanticPointerUniverseInputBinding;
    reviewLabels?: SemanticPointerUniverseInputBinding;
    semanticV2: SemanticPointerUniverseInputBinding;
  };
  pointerId: string;
  sourceSnapshotId: string;
  specHash: string;
  universe: {
    canonicalIdCount: number;
    canonicalIdsHash: string;
  };
}

interface LoadedSemanticPointerCorpusUniverseManifest {
  fileHash: string;
  inputPath: string;
  manifest: SemanticPointerCorpusUniverseManifest;
}

export type UnlabeledSemanticPointerCorpusCase = Omit<
  SemanticPointerCorpusCase,
  "label" | "reviewReason" | "reviewer"
>;

type UnlabeledCorpusCase = UnlabeledSemanticPointerCorpusCase;

export interface SemanticPointerReviewLabel {
  canonicalProductId: string;
  caseId: string;
  evidenceHash: string;
  label: SemanticPointerCorpusLabel;
  rationale: string;
  reviewer: SemanticPointerCorpusReviewer;
}

export interface SemanticPointerBootstrapReviewLabel
  extends Omit<SemanticPointerReviewLabel, "reviewer"> {
  reviewer: Omit<SemanticPointerCorpusReviewer, "reviewStatus"> & {
    reviewStatus: "machine_proposed_unreviewed";
  };
}

export type FrozenFishReviewLabel = SemanticPointerReviewLabel;

export interface SemanticPointerHumanAttestationPath {
  absolutePath: string;
  repoRelativePath: string;
}

export type FrozenFishHumanAttestationPath =
  SemanticPointerHumanAttestationPath;

export async function readSemanticPointerCorpusGeneratorConfig(
  inputPath: string,
  expectedFileHash: string,
): Promise<{
  config: SemanticPointerCorpusGeneratorConfig;
  fileHash: string;
  inputPath: string;
}> {
  if (!/^sha256:[0-9a-f]{64}$/u.test(expectedFileHash)) {
    throw new Error(
      "--config-sha256 must be an independent lowercase sha256:<64 lowercase hex> binding",
    );
  }
  const configBytes = await readFile(resolveRepoInputPath(inputPath));
  const fileHash = sha256Bytes(configBytes);
  if (fileHash !== expectedFileHash) {
    throw new Error(
      `Semantic pointer corpus config hash mismatch: expected ${expectedFileHash}, received ${fileHash}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(configBytes.toString("utf8"));
  } catch (error) {
    throw new Error(
      `Semantic pointer corpus config is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  assertCorpusGeneratorConfig(parsed);
  return { config: parsed, fileHash, inputPath };
}

export async function readSemanticPointerCorpusUniverseManifest(
  inputPath: string,
  expectedFileHash: string,
): Promise<LoadedSemanticPointerCorpusUniverseManifest> {
  assertIndependentSha256Binding(expectedFileHash, "--universe-manifest-sha256");
  const manifestBytes = await readFile(resolveRepoInputPath(inputPath));
  const fileHash = sha256Bytes(manifestBytes);
  if (fileHash !== expectedFileHash) {
    throw new Error(
      `Semantic pointer universe manifest hash mismatch: expected ${expectedFileHash}, received ${fileHash}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestBytes.toString("utf8"));
  } catch (error) {
    throw new Error(
      `Semantic pointer universe manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  assertSemanticPointerCorpusUniverseManifest(parsed);
  return { fileHash, inputPath, manifest: parsed };
}

export function resolveSemanticPointerHumanAttestationPath(
  config: SemanticPointerCorpusGeneratorConfig,
  inputPath: string,
): SemanticPointerHumanAttestationPath {
  assertCorpusGeneratorConfig(config);
  if (path.isAbsolute(inputPath) || path.win32.isAbsolute(inputPath)) {
    throw new Error(
      `--human-attestation must be the repo-relative canonical path ${config.canonicalHumanAttestationRepoPath}; absolute paths are not durable`,
    );
  }

  const absolutePath = path.resolve(REPO_ROOT, inputPath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("--human-attestation must stay inside the repository");
  }

  const repoRelativePath = relativePath.split(path.sep).join("/");
  if (repoRelativePath !== config.canonicalHumanAttestationRepoPath) {
    throw new Error(
      `--human-attestation must use the canonical tracked location ${config.canonicalHumanAttestationRepoPath}`,
    );
  }

  return { absolutePath, repoRelativePath };
}

export function resolveFrozenFishHumanAttestationPath(
  inputPath: string,
): FrozenFishHumanAttestationPath {
  return resolveSemanticPointerHumanAttestationPath(
    FROZEN_FISH_CORPUS_CONFIG,
    inputPath,
  );
}

export async function generateSemanticPointerGoldCorpus(
  config: SemanticPointerCorpusGeneratorConfig,
  options: SemanticPointerCorpusGeneratorOptions,
): Promise<{ evaluation: unknown; manifest: Record<string, unknown> }> {
  assertCorpusGeneratorConfig(config);
  const [legacyText, reviewLabelsText, semanticText, universeManifestSource] =
    await Promise.all([
      readFile(resolveRepoInputPath(options.legacyPath), "utf8"),
      readFile(resolveRepoInputPath(options.reviewLabelsPath), "utf8"),
      readFile(resolveRepoInputPath(options.semanticPath), "utf8"),
      readSemanticPointerCorpusUniverseManifest(
        options.universeManifestPath,
        options.universeManifestSha256,
      ),
    ]);
  const legacyRows = parseJsonLines<LegacyImportRow>(legacyText).filter((row) =>
    legacyRowClaimsPointer(row, config.pointerId),
  );
  const semanticRows = parseJsonLines<SemanticDecisionRow>(semanticText).filter(
    (row) => row.pointerId === config.pointerId,
  );
  const legacyByCanonical = new Map<string, LegacyImportRow[]>();
  for (const row of legacyRows) {
    const rows = legacyByCanonical.get(row.canonical_product_id) ?? [];
    rows.push(row);
    legacyByCanonical.set(row.canonical_product_id, rows);
  }
  const reviewLabels =
    parseJsonLines<SemanticPointerReviewLabel>(reviewLabelsText);
  assertInputUniverse(config, legacyRows, semanticRows, legacyByCanonical);
  assertUniverseManifestMatchesInputs({
    config,
    legacyRows,
    legacyText,
    options,
    reviewLabels,
    reviewLabelsText,
    semanticRows,
    semanticText,
    source: universeManifestSource,
  });
  let cases = applySemanticPointerReviewLabels(
    config,
    semanticRows
      .map((row) =>
        buildUnlabeledCorpusCase(
          config,
          row,
          legacyByCanonical.get(row.canonicalProductId) ?? [],
        ),
      )
      .sort((left, right) => compareCodePoints(left.caseId, right.caseId)),
    reviewLabels,
  )
    .sort((left, right) => compareCodePoints(left.caseId, right.caseId));
  const unchangedCases = cases.filter((corpusCase) =>
    corpusCase.coverageBuckets.includes("v1_v2_unchanged"),
  );
  const sampleContract: SemanticPointerCorpusSampleContract = {
    ...config.sampleContract,
  };
  const selectedSampleCaseIds = selectSourceFamilyStratifiedSample(
    unchangedCases,
    sampleContract,
  );
  const selectedSample = new Set(selectedSampleCaseIds);
  cases = cases.map((corpusCase) =>
    selectedSample.has(corpusCase.caseId)
      ? {
          ...corpusCase,
          coverageBuckets: uniqueSorted([
            ...corpusCase.coverageBuckets,
            "unchanged_sample",
          ]),
        }
      : corpusCase,
  );

  const expectedCoverage = buildSemanticPointerExpectedCoverage(cases);
  const corpusHash = semanticCorpusHash(`${config.pointerId}_gold_corpus`, cases);
  const hostileCases = cases.filter((corpusCase) =>
    corpusCase.coverageBuckets.includes("hostile"),
  );
  const hostileCorpusHash = semanticCorpusHash(
    `${config.pointerId}_hostile_corpus`,
    hostileCases.map((corpusCase) => ({
      caseId: corpusCase.caseId,
      evidenceHash: corpusCase.evidenceHash,
      label: corpusCase.label,
      reasonCodes: corpusCase.reasonCodes,
    })),
  );
  const casesJsonl = `${cases.map((corpusCase) => stableCorpusStringify(corpusCase)).join("\n")}\n`;
  const casesFileHash = sha256Text(casesJsonl);
  const attestationBinding = buildSemanticPointerCorpusAttestationBinding(cases);
  const allCaseIdsHash = attestationBinding.caseIdsHash;
  if (
    attestationBinding.casesFileHash !== casesFileHash ||
    attestationBinding.corpusHash !== corpusHash ||
    attestationBinding.hostileCorpusHash !== hostileCorpusHash
  ) {
    throw new Error("Attestation binding drifted from the generated corpus hashes.");
  }
  const humanAttestationSource = options.humanAttestationPath
    ? await readSemanticPointerHumanAttestationFile(
        config,
        options.humanAttestationPath,
      )
    : undefined;
  const humanAttestation = humanAttestationSource?.value;
  const evaluation = evaluateSemanticPointerCorpus(
    cases,
    expectedCoverage,
    options.humanAttestationPath
      ? { binding: attestationBinding, value: humanAttestation }
      : undefined,
  );
  if (options.humanAttestationPath && !evaluation.gates.humanReviewComplete) {
    throw new Error(
      `Human corpus attestation rejected: ${evaluation.review.attestationErrors.join("; ") || "complete human approval was not established"}`,
    );
  }
  const humanAttestationTemplate = {
    artifactKind: "semantic_pointer_corpus_human_attestation",
    artifactVersion: config.artifactVersion,
    decision: "pending_replace_with_approve_after_review",
    evidenceRefs: [...config.humanAttestationEvidenceRefs],
    hashes: {
      casesFileHash,
      corpusHash,
      hostileCorpusHash,
    },
    pointerId: config.pointerId,
    rationale: "",
    reviewedAt: "",
    reviewerId: "",
    scope: {
      caseCount: cases.length,
      caseIdsHash: allCaseIdsHash,
      scope: "all_cases",
    },
  };
  const humanAttestationSchema = buildHumanAttestationSchema(config, {
    allCaseIdsHash,
    caseCount: cases.length,
    casesFileHash,
    corpusHash,
    hostileCorpusHash,
  });
  const humanAttestationTemplateText = `${JSON.stringify(humanAttestationTemplate, null, 2)}\n`;
  const humanAttestationSchemaText = `${JSON.stringify(humanAttestationSchema, null, 2)}\n`;
  const coverage = Object.fromEntries(
    Object.entries(expectedCoverage)
      .sort(([left], [right]) => compareCodePoints(left, right))
      .map(([bucket, caseIds]) => [
        bucket,
        {
          caseCount: caseIds.length,
          caseIdsHash: semanticCorpusHash(`${bucket}_case_ids`, caseIds),
        },
      ]),
  );
  const canonicalCorpusRepoDir = path.posix.dirname(
    config.canonicalHumanAttestationRepoPath,
  );
  const manifest = {
    artifactKind: "semantic_pointer_gold_corpus_manifest",
    artifactVersion: config.artifactVersion,
    pointerId: config.pointerId,
    frozenAt: config.frozenAt,
    sourceSnapshots: {
      universeManifest: {
        authority:
          universeManifestSource.manifest.generationProvenance.sourceAuthority,
        fileHash: universeManifestSource.fileHash,
        path: durableSourceReference(
          universeManifestSource.inputPath,
          universeManifestSource.fileHash,
        ),
        sourceSnapshotId: universeManifestSource.manifest.sourceSnapshotId,
        specHash: universeManifestSource.manifest.specHash,
        canonicalIdCount:
          universeManifestSource.manifest.universe.canonicalIdCount,
        canonicalIdsHash:
          universeManifestSource.manifest.universe.canonicalIdsHash,
      },
      ...(options.externalConfigSource
        ? {
            externalConfig: {
              authority:
                "caller-supplied independent lowercase SHA-256 binding",
              fileHash: options.externalConfigSource.fileHash,
              path: durableSourceReference(
                options.externalConfigSource.inputPath,
                options.externalConfigSource.fileHash,
              ),
            },
          }
        : {}),
      legacyV1: {
        path: universeManifestSource.manifest.inputs.legacyV1.path,
        fileHash: sha256Text(legacyText),
        activeRowCount: legacyRows.length,
        canonicalIdsHash: semanticCorpusHash(
          "legacy_v1_canonical_ids",
          uniqueSorted(legacyRows.map((row) => row.canonical_product_id)),
        ),
        authority: config.legacySnapshotAuthority,
        ...(universeManifestSource.manifest.inputs.legacyV1.rawSource
          ? {
              rawSource:
                universeManifestSource.manifest.inputs.legacyV1.rawSource,
            }
          : {}),
      },
      semanticV2: {
        path: universeManifestSource.manifest.inputs.semanticV2.path,
        fileHash: sha256Text(semanticText),
        candidateCount: semanticRows.length,
        canonicalIdsHash: semanticCorpusHash(
          "semantic_v2_canonical_ids",
          uniqueSorted(semanticRows.map((row) => row.canonicalProductId)),
        ),
        ...(universeManifestSource.manifest.inputs.semanticV2.rawSource
          ? {
              rawSource:
                universeManifestSource.manifest.inputs.semanticV2.rawSource,
            }
          : {}),
      },
      reviewLabels: {
        path: universeManifestSource.manifest.inputs.reviewLabels!.path,
        fileHash: sha256Text(reviewLabelsText),
        recordCount: reviewLabels.length,
        caseIdsHash: semanticCorpusHash(
          `${config.pointerId}_review_label_case_ids`,
          reviewLabels.map((label) => label.caseId).sort(compareCodePoints),
        ),
        authority: config.reviewLabelsAuthority,
      },
    },
    reviewProvenance: {
      reviewerId: config.reviewer.reviewerId,
      reviewerKind: config.reviewer.reviewerKind,
      reviewMethod: config.reviewer.reviewMethod,
      reviewStatus: config.reviewer.reviewStatus,
      reviewedAt: config.reviewer.reviewedAt,
      reviewLabelsPath:
        universeManifestSource.manifest.inputs.reviewLabels!.path,
      reviewLabelsFileHash: sha256Text(reviewLabelsText),
      requiredPromotionReviewerKind: "human",
      humanReviewComplete: evaluation.gates.humanReviewComplete,
      humanReviewerId: evaluation.review.attestedBy,
      humanReviewWarning:
        "Agent-authored labels are not human approval; promotion is fail-closed unless a valid human attestation binds this exact corpusHash and hostileCorpusHash.",
    },
    humanAttestation: {
      schemaPath: path.posix.join(
        canonicalCorpusRepoDir,
        "human-attestation.schema.json",
      ),
      schemaFileHash: sha256Text(humanAttestationSchemaText),
      templatePath: path.posix.join(
        canonicalCorpusRepoDir,
        "human-attestation.template.json",
      ),
      templateFileHash: sha256Text(humanAttestationTemplateText),
      caseCount: cases.length,
      caseIdsHash: allCaseIdsHash,
      attestationPath: humanAttestationSource?.repoRelativePath ?? null,
      currentStatus: evaluation.gates.humanReviewComplete
        ? "approved"
        : options.humanAttestationPath
          ? "provided_but_invalid"
          : "unsigned_unapproved",
      validationErrors: evaluation.review.attestationErrors,
    },
    sampleContract: {
      ...sampleContract,
      eligibleUnchangedPoolCount: unchangedCases.length,
      selectedCaseCount: selectedSampleCaseIds.length,
      selectedCaseIds: selectedSampleCaseIds,
      sampleHash: semanticCorpusHash(
        `${config.pointerId}_unchanged_sample`,
        selectedSampleCaseIds,
      ),
    },
    coverage,
    hashes: {
      casesFileHash,
      corpusHash,
      hostileCorpusHash,
    },
    counts: {
      caseCount: cases.length,
      legacyV1BaselineCount: legacyRows.length,
      semanticV2CandidateCount: semanticRows.length,
      v2OnlyCount: expectedCoverage.v2_only_candidate?.length ?? 0,
      v1V2ChangedCount: expectedCoverage.v1_v2_changed?.length ?? 0,
      sourceDependentCount: expectedCoverage.source_dependent?.length ?? 0,
      conflictCount: expectedCoverage.conflict?.length ?? 0,
      hostileCount: hostileCases.length,
      mustKeepCount: expectedCoverage.must_keep?.length ?? 0,
      unchangedSampleCount: selectedSampleCaseIds.length,
    },
  };
  const evaluationArtifact = {
    artifactKind: "semantic_pointer_corpus_evaluation",
    artifactVersion: config.artifactVersion,
    pointerId: config.pointerId,
    evaluatedAt: config.frozenAt,
    corpusHash,
    hostileCorpusHash,
    evaluation,
  };

  const physicalOutputDir = resolveRepoInputPath(options.outputDir);
  await mkdir(physicalOutputDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(physicalOutputDir, "cases.jsonl"), casesJsonl, "utf8"),
    writeFile(
      path.join(physicalOutputDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(physicalOutputDir, "evaluation.json"),
      `${JSON.stringify(evaluationArtifact, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      path.join(physicalOutputDir, "human-attestation.schema.json"),
      humanAttestationSchemaText,
      "utf8",
    ),
    writeFile(
      path.join(physicalOutputDir, "human-attestation.template.json"),
      humanAttestationTemplateText,
      "utf8",
    ),
  ]);
  return { evaluation: evaluationArtifact, manifest };
}

export async function generateFrozenFishGoldCorpus(
  options: FrozenFishCliOptions,
): Promise<{ evaluation: unknown; manifest: Record<string, unknown> }> {
  return generateSemanticPointerGoldCorpus(FROZEN_FISH_CORPUS_CONFIG, {
    ...options,
    universeManifestPath: FROZEN_FISH_UNIVERSE_MANIFEST_REPO_PATH,
    universeManifestSha256: FROZEN_FISH_UNIVERSE_MANIFEST_SHA256,
  });
}

export async function readSemanticPointerHumanAttestationFile(
  config: SemanticPointerCorpusGeneratorConfig,
  inputPath: string,
): Promise<{
  raw: string;
  repoRelativePath: string;
  value: unknown;
}> {
  const resolved = resolveSemanticPointerHumanAttestationPath(config, inputPath);
  const fileStats = await lstat(resolved.absolutePath);
  if (!fileStats.isFile() || fileStats.isSymbolicLink()) {
    throw new Error(
      `Human corpus attestation must be a regular repository file at ${resolved.repoRelativePath}`,
    );
  }

  const [realRepoRoot, realAttestationPath] = await Promise.all([
    realpath(REPO_ROOT),
    realpath(resolved.absolutePath),
  ]);
  const realRelativePath = path.relative(realRepoRoot, realAttestationPath);
  if (
    realRelativePath === ".." ||
    realRelativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(realRelativePath)
  ) {
    throw new Error("Human corpus attestation resolved outside the repository");
  }

  const raw = await readFile(realAttestationPath, "utf8");
  return {
    raw,
    repoRelativePath: resolved.repoRelativePath,
    value: JSON.parse(raw),
  };
}

export async function readFrozenFishHumanAttestationFile(
  inputPath: string,
): Promise<{
  raw: string;
  repoRelativePath: string;
  value: unknown;
}> {
  return readSemanticPointerHumanAttestationFile(
    FROZEN_FISH_CORPUS_CONFIG,
    inputPath,
  );
}

export async function bootstrapSemanticPointerReviewLabels(
  config: SemanticPointerCorpusGeneratorConfig,
  options: Pick<
    CliOptions,
    | "legacyPath"
    | "semanticPath"
    | "universeManifestPath"
    | "universeManifestSha256"
  > & {
    outputPath: string;
  },
): Promise<{ count: number; fileHash: string; outputPath: string }> {
  assertCorpusGeneratorConfig(config);
  const [legacyText, semanticText, universeManifestSource] = await Promise.all([
    readFile(resolveRepoInputPath(options.legacyPath), "utf8"),
    readFile(resolveRepoInputPath(options.semanticPath), "utf8"),
    readSemanticPointerCorpusUniverseManifest(
      options.universeManifestPath,
      options.universeManifestSha256,
    ),
  ]);
  const legacyRows = parseJsonLines<LegacyImportRow>(legacyText).filter((row) =>
    legacyRowClaimsPointer(row, config.pointerId),
  );
  const semanticRows = parseJsonLines<SemanticDecisionRow>(semanticText).filter(
    (row) => row.pointerId === config.pointerId,
  );
  const legacyByCanonical = new Map<string, LegacyImportRow[]>();
  for (const row of legacyRows) {
    const rows = legacyByCanonical.get(row.canonical_product_id) ?? [];
    rows.push(row);
    legacyByCanonical.set(row.canonical_product_id, rows);
  }
  assertInputUniverse(config, legacyRows, semanticRows, legacyByCanonical);
  assertUniverseManifestMatchesInputs({
    config,
    legacyRows,
    legacyText,
    options,
    semanticRows,
    semanticText,
    source: universeManifestSource,
  });
  const labels = semanticRows
    .map((row) =>
      bootstrapReviewLabel(
        config,
        buildUnlabeledCorpusCase(
          config,
          row,
          legacyByCanonical.get(row.canonicalProductId) ?? [],
        ),
      ),
    )
    .sort((left, right) => compareCodePoints(left.caseId, right.caseId));
  const text = `${labels.map((label) => stableCorpusStringify(label)).join("\n")}\n`;
  const physicalOutputPath = resolveRepoInputPath(options.outputPath);
  await mkdir(path.dirname(physicalOutputPath), { recursive: true });
  await writeFile(physicalOutputPath, text, "utf8");
  return {
    count: labels.length,
    fileHash: sha256Text(text),
    outputPath: options.outputPath,
  };
}

export async function bootstrapFrozenFishReviewLabels(
  options: Pick<FrozenFishCliOptions, "legacyPath" | "semanticPath"> & {
    outputPath: string;
  },
): ReturnType<typeof bootstrapSemanticPointerReviewLabels> {
  return bootstrapSemanticPointerReviewLabels(
    FROZEN_FISH_CORPUS_CONFIG,
    {
      ...options,
      universeManifestPath: FROZEN_FISH_UNIVERSE_MANIFEST_REPO_PATH,
      universeManifestSha256: FROZEN_FISH_UNIVERSE_MANIFEST_SHA256,
    },
  );
}

export function applySemanticPointerReviewLabels(
  config: SemanticPointerCorpusGeneratorConfig,
  cases: UnlabeledCorpusCase[],
  labels: SemanticPointerReviewLabel[],
): SemanticPointerCorpusCase[] {
  assertCorpusGeneratorConfig(config);
  const wrongPointerCase = cases.find(
    (corpusCase) =>
      corpusCase.pointerId !== config.pointerId ||
      !corpusCase.caseId.startsWith(`${config.pointerId}:`),
  );
  if (wrongPointerCase) {
    throw new Error(
      `${sentenceCase(config.errorLabel)} corpus case belongs to a different pointer: ${wrongPointerCase.caseId}.`,
    );
  }
  const caseById = new Map(cases.map((corpusCase) => [corpusCase.caseId, corpusCase]));
  if (caseById.size !== cases.length) {
    throw new Error(
      `${sentenceCase(config.errorLabel)} corpus contains duplicate case IDs.`,
    );
  }
  const labelById = new Map<string, SemanticPointerReviewLabel>();
  for (const label of labels) {
    validateReviewLabel(config, label);
    if (labelById.has(label.caseId)) {
      throw new Error(
        `Duplicate ${config.errorLabel} review label: ${label.caseId}.`,
      );
    }
    if (!caseById.has(label.caseId)) {
      throw new Error(`Extra ${config.errorLabel} review label: ${label.caseId}.`);
    }
    labelById.set(label.caseId, label);
  }
  const missing = cases
    .map((corpusCase) => corpusCase.caseId)
    .filter((caseId) => !labelById.has(caseId));
  if (missing.length > 0) {
    throw new Error(
      `Missing ${config.errorLabel} review labels: ${missing.join(", ")}.`,
    );
  }

  return cases.map((corpusCase) => {
    const label = labelById.get(corpusCase.caseId)!;
    if (label.canonicalProductId !== corpusCase.canonicalProductId) {
      throw new Error(`Review label canonical ID drift: ${corpusCase.caseId}.`);
    }
    if (label.evidenceHash !== corpusCase.evidenceHash) {
      throw new Error(`Review label evidence hash drift: ${corpusCase.caseId}.`);
    }
    return {
      ...corpusCase,
      coverageBuckets: uniqueSorted([
        ...corpusCase.coverageBuckets,
        ...(label.label === "accept" ? ["must_keep"] : []),
      ]),
      label: label.label,
      reviewReason: label.rationale,
      reviewer: label.reviewer,
    };
  });
}

export function applyFrozenFishReviewLabels(
  cases: UnlabeledCorpusCase[],
  labels: FrozenFishReviewLabel[],
): SemanticPointerCorpusCase[] {
  return applySemanticPointerReviewLabels(
    FROZEN_FISH_CORPUS_CONFIG,
    cases,
    labels,
  );
}

function validateReviewLabel(
  config: SemanticPointerCorpusGeneratorConfig,
  label: SemanticPointerReviewLabel,
): void {
  if (!label.caseId.startsWith(`${config.pointerId}:`)) {
    throw new Error(
      `Invalid ${config.errorLabel} review label caseId: ${label.caseId}.`,
    );
  }
  if (!/^[1-9][0-9]*$/u.test(label.canonicalProductId)) {
    throw new Error(
      `Invalid ${config.errorLabel} review label canonical ID: ${label.caseId}.`,
    );
  }
  if (!/^sha256:[a-f0-9]{64}$/u.test(label.evidenceHash)) {
    throw new Error(
      `Invalid ${config.errorLabel} review label evidence hash: ${label.caseId}.`,
    );
  }
  if (!["accept", "ambiguous", "reject"].includes(label.label)) {
    throw new Error(
      `Invalid ${config.errorLabel} review label value: ${label.caseId}.`,
    );
  }
  if (label.rationale.trim().length < 10) {
    throw new Error(
      `${sentenceCase(config.errorLabel)} review rationale is too short: ${label.caseId}.`,
    );
  }
  const reviewer = label.reviewer;
  const reviewStatus = (reviewer as { reviewStatus?: unknown } | undefined)
    ?.reviewStatus;
  if (reviewStatus === "machine_proposed_unreviewed") {
    throw new Error(
      `Machine-proposed ${config.errorLabel} bootstrap label must be independently reviewed before corpus generation: ${label.caseId}.`,
    );
  }
  if (
    reviewer?.reviewerId.startsWith("machine:") ||
    reviewer?.reviewMethod === "classifier_projection_bootstrap_v1"
  ) {
    throw new Error(
      `Bootstrap provenance cannot be promoted by changing only its status; an independent reviewer must replace the ${config.errorLabel} label provenance: ${label.caseId}.`,
    );
  }
  if (
    !reviewer ||
    !reviewer.reviewerId.trim() ||
    !["agent", "human"].includes(reviewer.reviewerKind) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(
      reviewer.reviewedAt,
    ) ||
    !reviewer.reviewMethod.trim() ||
    !["reviewed", "agent_reviewed"].includes(String(reviewStatus))
  ) {
    throw new Error(
      `Incomplete ${config.errorLabel} review provenance: ${label.caseId}.`,
    );
  }
}

function bootstrapReviewLabel(
  config: SemanticPointerCorpusGeneratorConfig,
  corpusCase: UnlabeledCorpusCase,
): SemanticPointerBootstrapReviewLabel {
  const label = proposedLabelForBootstrap(corpusCase.expectedStatus);
  return {
    canonicalProductId: corpusCase.canonicalProductId,
    caseId: corpusCase.caseId,
    evidenceHash: corpusCase.evidenceHash,
    label,
    rationale: bootstrapReviewReason(config, label, corpusCase.reasonCodes),
    reviewer: {
      reviewedAt: config.frozenAt,
      reviewerId: `machine:${config.pointerId}_bootstrap`,
      reviewerKind: "agent",
      reviewMethod: "classifier_projection_bootstrap_v1",
      reviewStatus: "machine_proposed_unreviewed",
    },
  };
}

function buildHumanAttestationSchema(
  config: SemanticPointerCorpusGeneratorConfig,
  binding: {
    allCaseIdsHash: string;
    caseCount: number;
    casesFileHash: string;
    corpusHash: string;
    hostileCorpusHash: string;
  },
) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "semantic-pointer-corpus-human-attestation-1.0",
    title: "Semantic pointer corpus human attestation",
    type: "object",
    additionalProperties: false,
    required: [
      "artifactKind",
      "artifactVersion",
      "decision",
      "evidenceRefs",
      "hashes",
      "pointerId",
      "rationale",
      "reviewedAt",
      "reviewerId",
      "scope",
    ],
    properties: {
      artifactKind: { const: "semantic_pointer_corpus_human_attestation" },
      artifactVersion: { const: config.artifactVersion },
      decision: { const: "approve" },
      evidenceRefs: {
        type: "array",
        minItems: 1,
        items: { type: "string", minLength: 1 },
      },
      hashes: {
        type: "object",
        additionalProperties: false,
        required: ["casesFileHash", "corpusHash", "hostileCorpusHash"],
        properties: {
          casesFileHash: { const: binding.casesFileHash },
          corpusHash: { const: binding.corpusHash },
          hostileCorpusHash: { const: binding.hostileCorpusHash },
        },
      },
      pointerId: { const: config.pointerId },
      rationale: { type: "string", minLength: 10 },
      reviewedAt: {
        type: "string",
        pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$",
      },
      reviewerId: {
        type: "string",
        pattern: "^human:[a-z0-9][a-z0-9._@-]{2,}$",
      },
      scope: {
        type: "object",
        additionalProperties: false,
        required: ["caseCount", "caseIdsHash", "scope"],
        properties: {
          caseCount: { const: binding.caseCount },
          caseIdsHash: { const: binding.allCaseIdsHash },
          scope: { const: "all_cases" },
        },
      },
    },
    note:
      "The TypeScript validator additionally rejects reviewer IDs containing ai, agent, automation, bot, model, or system tokens.",
  };
}

function buildUnlabeledCorpusCase(
  config: SemanticPointerCorpusGeneratorConfig,
  row: SemanticDecisionRow,
  legacyRows: LegacyImportRow[],
): UnlabeledCorpusCase {
  const decision = row.decision;
  const legacyV1SourceKeys = uniqueSorted(legacyRows.map((legacy) => legacy.source_key));
  const sourceFamilyKeys = uniqueSorted(
    decision.sourceAliases.map((alias) => alias.sourceFamilyKey),
  );
  const negativeClauseIds = uniqueSorted([
    ...decision.canonical.matchedNegativeClauseIds,
    ...decision.sourceAliases.flatMap(
      (alias) => alias.fieldDecision.matchedNegativeClauseIds,
    ),
  ]);
  const matchedTerms = uniqueSorted([
    ...decision.canonical.matchedTerms,
    ...decision.sourceAliases.flatMap((alias) => alias.fieldDecision.matchedTerms),
  ]);
  const reasonCodes = uniqueSorted([
    ...decision.reasons,
    ...decision.canonical.reasons,
    ...negativeClauseIds.map((clauseId) => `negative_clause:${clauseId}`),
    ...(decision.quarantined ? ["quarantined"] : []),
    ...(decision.unresolvedPointerConflict
      ? ["unresolved_cross_pointer_conflict"]
      : []),
  ]);
  const evidence = {
    canonicalNameHash: decision.canonicalNameHash,
    canonicalNormalizedNameHash: decision.canonicalNormalizedNameHash,
    classifierVersion: decision.classifierVersion,
    decisionHash: semanticCorpusHash("semantic_v2_decision", decision),
    legacyV1SourceKeys,
    sourceEvidenceHashes: uniqueSorted(
      decision.sourceAliases.map((alias) => alias.evidenceHash),
    ),
    sourceSetHash: decision.sourceSetHash,
    specHash: decision.specHash,
  };
  const coverageBuckets = ["semantic_v2_candidate"];
  const wasLegacyV1 = legacyRows.length > 0;
  if (wasLegacyV1) coverageBuckets.push("active_legacy_v1_baseline");
  else coverageBuckets.push("v2_only_candidate", "v1_v2_changed");
  if (wasLegacyV1 && decision.aggregateStatus !== "eligible") {
    coverageBuckets.push("v1_v2_changed");
  }
  if (wasLegacyV1 && decision.aggregateStatus === "eligible") {
    coverageBuckets.push("v1_v2_unchanged");
  }
  if (decision.sourceAggregate === "support" || decision.sourceAggregate === "conflict") {
    coverageBuckets.push("source_dependent");
  }
  if (decision.unresolvedPointerConflict) coverageBuckets.push("conflict");
  const hostile =
    negativeClauseIds.length > 0 ||
    decision.quarantined ||
    config.knownHostileCanonicalIds.includes(row.canonicalProductId);
  if (hostile) coverageBuckets.push("hostile");
  if (
    negativeClauseIds.some((clauseId) =>
      config.containedTokenNegativeClauseIds.includes(clauseId),
    )
  ) {
    coverageBuckets.push("contained_token");
  }
  if (
    matchedTerms.some((term) =>
      config.explicitPrefixNegativeTerms.includes(term),
    )
  ) {
    coverageBuckets.push("prefix_negative");
  }
  if (decision.quarantined) coverageBuckets.push("quarantined");

  const evidenceHash = semanticCorpusHash(`${config.pointerId}_case_evidence`, {
    canonicalProductId: row.canonicalProductId,
    evidence,
    pointerId: row.pointerId,
  });
  return {
    canonicalName: row.canonicalName,
    canonicalProductId: row.canonicalProductId,
    caseId: `${config.pointerId}:${row.canonicalProductId}`,
    canonicalResult: decision.canonical.result,
    coverageBuckets: uniqueSorted(coverageBuckets),
    evidence,
    evidenceHash,
    expectedImportable: decision.importable,
    expectedStatus: decision.aggregateStatus,
    pointerId: row.pointerId,
    reasonCodes,
    sourceAggregate: decision.sourceAggregate,
    sourceFamilyKeys,
  };
}

function proposedLabelForBootstrap(status: SemanticPointerEligibilityDecision["aggregateStatus"]): SemanticPointerCorpusLabel {
  if (status === "eligible") return "accept";
  if (status === "review_required") return "ambiguous";
  return "reject";
}

function bootstrapReviewReason(
  config: SemanticPointerCorpusGeneratorConfig,
  label: SemanticPointerCorpusLabel,
  reasonCodes: string[],
): string {
  if (label === "accept") {
    return config.bootstrapAcceptRationale;
  }
  if (label === "ambiguous") {
    return `Canonical evidence is insufficient or source evidence conflicts; keep non-importable for human review (${reasonCodes.join(", ")}).`;
  }
  return `Canonical or policy evidence is contradictory, hostile, quarantined, or globally conflicted; reject (${reasonCodes.join(", ")}).`;
}

function assertInputUniverse(
  config: SemanticPointerCorpusGeneratorConfig,
  legacyRows: LegacyImportRow[],
  semanticRows: SemanticDecisionRow[],
  legacyByCanonical: Map<string, LegacyImportRow[]>,
) {
  const duplicatedLegacyIds = [...legacyByCanonical.entries()]
    .filter(([, rows]) => rows.length !== 1)
    .map(([canonicalProductId]) => canonicalProductId);
  if (duplicatedLegacyIds.length > 0) {
    throw new Error(
      `Legacy baseline must have one row per canonical ID: ${duplicatedLegacyIds.join(", ")}.`,
    );
  }
  const semanticIds = new Set(semanticRows.map((row) => row.canonicalProductId));
  const missingLegacyIds = [...legacyByCanonical.keys()].filter(
    (canonicalProductId) => !semanticIds.has(canonicalProductId),
  );
  if (missingLegacyIds.length > 0) {
    throw new Error(
      `Semantic candidate inventory omits legacy IDs: ${missingLegacyIds.join(", ")}.`,
    );
  }
  const duplicateSemanticIds = semanticRows
    .map((row) => row.canonicalProductId)
    .filter((canonicalProductId, index, ids) => ids.indexOf(canonicalProductId) !== index);
  if (duplicateSemanticIds.length > 0) {
    throw new Error(
      `Semantic candidate inventory contains duplicate canonical IDs: ${uniqueSorted(duplicateSemanticIds).join(", ")}.`,
    );
  }
}

function assertUniverseManifestMatchesInputs(input: {
  config: SemanticPointerCorpusGeneratorConfig;
  legacyRows: LegacyImportRow[];
  legacyText: string;
  options: Pick<CliOptions, "legacyPath" | "semanticPath"> &
    Partial<Pick<CliOptions, "reviewLabelsPath">>;
  reviewLabels?: SemanticPointerReviewLabel[];
  reviewLabelsText?: string;
  semanticRows: SemanticDecisionRow[];
  semanticText: string;
  source: LoadedSemanticPointerCorpusUniverseManifest;
}): void {
  const { config, source } = input;
  const manifest = source.manifest;
  if (manifest.pointerId !== config.pointerId) {
    throw new Error(
      `Universe manifest pointer mismatch: expected ${config.pointerId}, received ${manifest.pointerId}.`,
    );
  }

  const specHashes = uniqueSorted(
    input.semanticRows.map((row) => row.decision.specHash),
  );
  if (specHashes.length !== 1 || specHashes[0] !== manifest.specHash) {
    throw new Error(
      `Universe manifest spec hash mismatch: expected ${manifest.specHash}, received ${specHashes.join(", ") || "no semantic candidates"}.`,
    );
  }
  const decisionPointerMismatch = input.semanticRows.find(
    (row) => row.decision.pointerId !== config.pointerId,
  );
  if (decisionPointerMismatch) {
    throw new Error(
      `Semantic candidate decision belongs to a different pointer: ${decisionPointerMismatch.canonicalProductId}.`,
    );
  }

  assertUniverseInputBinding({
    binding: manifest.inputs.legacyV1,
    canonicalIds: input.legacyRows.map((row) => row.canonical_product_id),
    fileText: input.legacyText,
    label: "legacy v1",
    pointerId: config.pointerId,
    recordCount: input.legacyRows.length,
  });
  assertUniverseInputBinding({
    binding: manifest.inputs.semanticV2,
    canonicalIds: input.semanticRows.map((row) => row.canonicalProductId),
    fileText: input.semanticText,
    label: "semantic v2",
    pointerId: config.pointerId,
    recordCount: input.semanticRows.length,
  });

  const semanticCanonicalIds = uniqueSorted(
    input.semanticRows.map((row) => row.canonicalProductId),
  );
  assertCanonicalUniverseBinding(
    config.pointerId,
    semanticCanonicalIds,
    manifest.universe,
    "complete semantic universe",
  );
  if (
    manifest.inputs.semanticV2.canonicalIdCount !==
      manifest.universe.canonicalIdCount ||
    manifest.inputs.semanticV2.canonicalIdsHash !==
      manifest.universe.canonicalIdsHash
  ) {
    throw new Error(
      "Universe manifest semantic-v2 inventory must exactly equal the declared complete universe.",
    );
  }

  if (input.reviewLabels || input.reviewLabelsText !== undefined) {
    if (
      !input.reviewLabels ||
      input.reviewLabelsText === undefined ||
      !input.options.reviewLabelsPath
    ) {
      throw new Error("Review-label universe validation inputs are incomplete.");
    }
    if (!manifest.inputs.reviewLabels) {
      throw new Error(
        "Universe manifest must bind reviewLabels before final corpus generation.",
      );
    }
    assertUniverseInputBinding({
      binding: manifest.inputs.reviewLabels,
      canonicalIds: input.reviewLabels.map((label) => label.canonicalProductId),
      fileText: input.reviewLabelsText,
      label: "review labels",
      pointerId: config.pointerId,
      recordCount: input.reviewLabels.length,
    });
    if (
      manifest.inputs.reviewLabels.canonicalIdCount !==
        manifest.universe.canonicalIdCount ||
      manifest.inputs.reviewLabels.canonicalIdsHash !==
        manifest.universe.canonicalIdsHash
    ) {
      throw new Error(
        "Universe manifest review-label inventory must exactly equal the declared complete universe.",
      );
    }
  }
}

function assertUniverseInputBinding(input: {
  binding: SemanticPointerUniverseInputBinding;
  canonicalIds: string[];
  fileText: string;
  label: string;
  pointerId: string;
  recordCount: number;
}): void {
  const fileHash = sha256Text(input.fileText);
  if (input.binding.fileHash !== fileHash) {
    throw new Error(
      `Universe manifest ${input.label} file hash mismatch: expected ${input.binding.fileHash}, received ${fileHash}.`,
    );
  }
  if (input.binding.recordCount !== input.recordCount) {
    throw new Error(
      `Universe manifest ${input.label} record count mismatch: expected ${input.binding.recordCount}, received ${input.recordCount}.`,
    );
  }
  assertCanonicalUniverseBinding(
    input.pointerId,
    uniqueSorted(input.canonicalIds),
    input.binding,
    input.label,
  );
}

function assertCanonicalUniverseBinding(
  pointerId: string,
  canonicalIds: string[],
  binding: { canonicalIdCount: number; canonicalIdsHash: string },
  label: string,
): void {
  const canonicalIdsHash = semanticCorpusHash(
    `${pointerId}_canonical_id_set`,
    canonicalIds,
  );
  if (
    binding.canonicalIdCount !== canonicalIds.length ||
    binding.canonicalIdsHash !== canonicalIdsHash
  ) {
    throw new Error(
      `Universe manifest ${label} canonical ID-set drift: expected ${binding.canonicalIdCount}/${binding.canonicalIdsHash}, received ${canonicalIds.length}/${canonicalIdsHash}.`,
    );
  }
}

function resolveRepoInputPath(inputPath: string): string {
  return path.normalize(
    path.isAbsolute(inputPath)
      ? inputPath
      : path.resolve(REPO_ROOT, inputPath),
  );
}

function durableSourceReference(inputPath: string, fileHash: string): string {
  const absolutePath = resolveRepoInputPath(inputPath);
  const repoRelativePath = path.relative(REPO_ROOT, absolutePath);
  if (
    repoRelativePath !== ".." &&
    !repoRelativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(repoRelativePath)
  ) {
    return repoRelativePath.split(path.sep).join("/");
  }
  return `hash-bound:${fileHash}`;
}

function parseJsonLines<T>(text: string): T[] {
  return text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

function legacyRowClaimsPointer(
  row: LegacyImportRow,
  pointerId: string,
): boolean {
  return row.source_key.includes(
    `:cp_${pointerId}_${row.canonical_product_id}:`,
  );
}

export function assertCorpusGeneratorConfig(
  value: unknown,
): asserts value is SemanticPointerCorpusGeneratorConfig {
  const shapeErrors = validateCorpusGeneratorConfigShape(value);
  if (shapeErrors.length > 0) {
    throw new Error(
      `Invalid semantic pointer corpus config: ${shapeErrors.join("; ")}`,
    );
  }
  const config = value as SemanticPointerCorpusGeneratorConfig;
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9_-]*$/u.test(config.pointerId)) {
    errors.push("pointerId must be a stable lowercase identifier");
  }
  if (config.artifactVersion !== "1.0") {
    errors.push("artifactVersion must be 1.0");
  }
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(
      config.frozenAt,
    )
  ) {
    errors.push("frozenAt must be an ISO UTC timestamp");
  }
  if (config.errorLabel.trim().length === 0) {
    errors.push("errorLabel must not be blank");
  }
  if (config.bootstrapAcceptRationale.trim().length < 10) {
    errors.push("bootstrapAcceptRationale must be substantive");
  }
  if (
    config.legacySnapshotAuthority.trim().length === 0 ||
    config.reviewLabelsAuthority.trim().length === 0
  ) {
    errors.push("snapshot and review-label authorities must not be blank");
  }
  if (
    path.isAbsolute(config.canonicalHumanAttestationRepoPath) ||
    path.win32.isAbsolute(config.canonicalHumanAttestationRepoPath) ||
    config.canonicalHumanAttestationRepoPath === "." ||
    config.canonicalHumanAttestationRepoPath !==
      path.posix.normalize(config.canonicalHumanAttestationRepoPath) ||
    config.canonicalHumanAttestationRepoPath.startsWith("../")
  ) {
    errors.push(
      "canonicalHumanAttestationRepoPath must be a normalized repo-relative path",
    );
  }
  if (config.humanAttestationEvidenceRefs.length === 0) {
    errors.push("humanAttestationEvidenceRefs must not be empty");
  }
  if (
    config.humanAttestationEvidenceRefs.some(
      (reference) => reference.trim().length === 0,
    )
  ) {
    errors.push("humanAttestationEvidenceRefs must not contain blanks");
  }
  if (
    config.knownHostileCanonicalIds.some(
      (canonicalProductId) => !/^[1-9][0-9]*$/u.test(canonicalProductId),
    )
  ) {
    errors.push("knownHostileCanonicalIds must contain canonical numeric IDs");
  }
  for (const [name, values] of [
    ["knownHostileCanonicalIds", config.knownHostileCanonicalIds],
    ["containedTokenNegativeClauseIds", config.containedTokenNegativeClauseIds],
    ["explicitPrefixNegativeTerms", config.explicitPrefixNegativeTerms],
  ] as const) {
    if (values.some((value) => value.trim().length === 0)) {
      errors.push(`${name} must not contain blanks`);
    }
    if (new Set(values).size !== values.length) {
      errors.push(`${name} must not contain duplicates`);
    }
  }
  if (
    config.reviewer.reviewerKind !== "agent" ||
    config.reviewer.reviewStatus !== "agent_reviewed" ||
    config.reviewer.reviewerId.trim().length === 0 ||
    config.reviewer.reviewMethod.trim().length === 0 ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(
      config.reviewer.reviewedAt,
    )
  ) {
    errors.push("reviewer must contain complete agent-review provenance");
  }
  if (
    config.sampleContract.algorithm !== "sha256_per_source_family_v1" ||
    !isPositiveInteger(config.sampleContract.minimumPerSourceFamily) ||
    !Number.isFinite(config.sampleContract.rate) ||
    config.sampleContract.rate <= 0 ||
    config.sampleContract.rate > 1 ||
    config.sampleContract.seed.trim().length === 0
  ) {
    errors.push("sampleContract must be complete and bounded");
  }
  if (errors.length > 0) {
    throw new Error(`Invalid semantic pointer corpus config: ${errors.join("; ")}`);
  }
}

export function assertSemanticPointerCorpusUniverseManifest(
  value: unknown,
): asserts value is SemanticPointerCorpusUniverseManifest {
  if (!isRecord(value)) {
    throw new Error(
      "Invalid semantic pointer universe manifest: manifest must be an object",
    );
  }
  const errors: string[] = [];
  assertExactKeys(
    value,
    [
      "artifactKind",
      "artifactVersion",
      "generationProvenance",
      "inputs",
      "pointerId",
      "sourceSnapshotId",
      "specHash",
      "universe",
    ],
    "manifest",
    errors,
  );
  if (value.artifactKind !== "semantic_pointer_corpus_universe_manifest") {
    errors.push("artifactKind is invalid");
  }
  if (value.artifactVersion !== "1.0") {
    errors.push("artifactVersion must be 1.0");
  }
  if (
    typeof value.pointerId !== "string" ||
    !/^[a-z0-9][a-z0-9_-]*$/u.test(value.pointerId)
  ) {
    errors.push("pointerId must be a stable lowercase identifier");
  }
  if (
    typeof value.sourceSnapshotId !== "string" ||
    value.sourceSnapshotId.trim().length < 8
  ) {
    errors.push(
      "sourceSnapshotId must identify an independently frozen snapshot",
    );
  }
  if (
    typeof value.specHash !== "string" ||
    !/^spec_sha256_[a-f0-9]{64}$/u.test(value.specHash)
  ) {
    errors.push("specHash must be a semantic spec_sha256 binding");
  }

  if (!isRecord(value.generationProvenance)) {
    errors.push("generationProvenance must be an object");
  } else {
    assertExactKeys(
      value.generationProvenance,
      ["generatedAt", "generatorId", "sourceAuthority"],
      "generationProvenance",
      errors,
    );
    if (
      typeof value.generationProvenance.generatedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(
        value.generationProvenance.generatedAt,
      )
    ) {
      errors.push(
        "generationProvenance.generatedAt must be an ISO UTC timestamp",
      );
    }
    for (const field of ["generatorId", "sourceAuthority"] as const) {
      if (
        typeof value.generationProvenance[field] !== "string" ||
        value.generationProvenance[field].trim().length < 8
      ) {
        errors.push(`generationProvenance.${field} must be substantive`);
      }
    }
  }

  if (!isRecord(value.inputs)) {
    errors.push("inputs must be an object");
  } else {
    assertExactKeys(
      value.inputs,
      ["legacyV1", "reviewLabels", "semanticV2"],
      "inputs",
      errors,
      ["reviewLabels"],
    );
    validateUniverseInputBinding(
      value.inputs.legacyV1,
      "inputs.legacyV1",
      errors,
    );
    validateUniverseInputBinding(
      value.inputs.semanticV2,
      "inputs.semanticV2",
      errors,
    );
    if (value.inputs.reviewLabels !== undefined) {
      validateUniverseInputBinding(
        value.inputs.reviewLabels,
        "inputs.reviewLabels",
        errors,
      );
    }
  }
  if (isRecord(value.universe)) {
    assertExactKeys(
      value.universe,
      ["canonicalIdCount", "canonicalIdsHash"],
      "universe",
      errors,
    );
  }
  validateCanonicalIdSetBinding(value.universe, "universe", errors, true);
  if (errors.length > 0) {
    throw new Error(
      `Invalid semantic pointer universe manifest: ${errors.join("; ")}`,
    );
  }
}

function validateUniverseInputBinding(
  value: unknown,
  label: string,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${label} must be an object`);
    return;
  }
  assertExactKeys(
    value,
    [
      "canonicalIdCount",
      "canonicalIdsHash",
      "fileHash",
      "path",
      "rawSource",
      "recordCount",
    ],
    label,
    errors,
    ["rawSource"],
  );
  validateCanonicalIdSetBinding(value, label, errors, false);
  if (
    typeof value.path !== "string" ||
    !isNormalizedRepoLogicalPath(value.path)
  ) {
    errors.push(`${label}.path must be a normalized repo-relative logical path`);
  }
  if (typeof value.fileHash !== "string" || !isSha256Binding(value.fileHash)) {
    errors.push(`${label}.fileHash must be a lowercase sha256 binding`);
  }
  if (!isNonNegativeInteger(value.recordCount)) {
    errors.push(`${label}.recordCount must be a non-negative integer`);
  }
  if (value.rawSource !== undefined) {
    validateRawSourceBinding(value.rawSource, `${label}.rawSource`, errors);
  }
}

function validateRawSourceBinding(
  value: unknown,
  label: string,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${label} must be an object`);
    return;
  }
  assertExactKeys(
    value,
    ["fileHash", "path", "recordCount", "selection"],
    label,
    errors,
  );
  if (
    typeof value.path !== "string" ||
    !isNormalizedRepoLogicalPath(value.path)
  ) {
    errors.push(`${label}.path must be a normalized repo-relative logical path`);
  }
  if (typeof value.fileHash !== "string" || !isSha256Binding(value.fileHash)) {
    errors.push(`${label}.fileHash must be a lowercase sha256 binding`);
  }
  if (!isNonNegativeInteger(value.recordCount)) {
    errors.push(`${label}.recordCount must be a non-negative integer`);
  }
  if (
    typeof value.selection !== "string" ||
    value.selection.trim().length < 8
  ) {
    errors.push(`${label}.selection must describe the snapshot selection`);
  }
}

function isNormalizedRepoLogicalPath(value: string): boolean {
  return (
    value.length > 0 &&
    value === value.trim() &&
    !path.isAbsolute(value) &&
    !path.win32.isAbsolute(value) &&
    !value.includes("\\") &&
    value === path.posix.normalize(value) &&
    value !== "." &&
    value !== ".." &&
    !value.startsWith("../")
  );
}

function validateCanonicalIdSetBinding(
  value: unknown,
  label: string,
  errors: string[],
  requirePositive: boolean,
): void {
  if (!isRecord(value)) {
    errors.push(`${label} must be an object`);
    return;
  }
  if (
    !isNonNegativeInteger(value.canonicalIdCount) ||
    (requirePositive && value.canonicalIdCount === 0)
  ) {
    errors.push(
      `${label}.canonicalIdCount must be a ${requirePositive ? "positive" : "non-negative"} integer`,
    );
  }
  if (
    typeof value.canonicalIdsHash !== "string" ||
    !isSha256Binding(value.canonicalIdsHash)
  ) {
    errors.push(`${label}.canonicalIdsHash must be a lowercase sha256 binding`);
  }
}

function assertExactKeys(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
  label: string,
  errors: string[],
  optionalKeys: readonly string[] = [],
): void {
  const allowed = new Set(allowedKeys);
  const optional = new Set(optionalKeys);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  const missing = allowedKeys.filter(
    (key) =>
      !optional.has(key) && !Object.prototype.hasOwnProperty.call(value, key),
  );
  if (unknown.length > 0) {
    errors.push(
      `${label} has unknown fields: ${unknown.sort(compareCodePoints).join(", ")}`,
    );
  }
  if (missing.length > 0) {
    errors.push(`${label} is missing fields: ${missing.join(", ")}`);
  }
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isSha256Binding(value: string): boolean {
  return /^sha256:[0-9a-f]{64}$/u.test(value);
}

function assertIndependentSha256Binding(value: string, flag: string): void {
  if (!isSha256Binding(value)) {
    throw new Error(
      `${flag} must be an independent lowercase sha256:<64 lowercase hex> binding`,
    );
  }
}

function validateCorpusGeneratorConfigShape(value: unknown): string[] {
  if (!isRecord(value)) return ["config must be a JSON object"];
  const errors: string[] = [];
  const allowedKeys = new Set([
    "artifactVersion",
    "bootstrapAcceptRationale",
    "canonicalHumanAttestationRepoPath",
    "containedTokenNegativeClauseIds",
    "errorLabel",
    "explicitPrefixNegativeTerms",
    "frozenAt",
    "humanAttestationEvidenceRefs",
    "knownHostileCanonicalIds",
    "legacySnapshotAuthority",
    "pointerId",
    "reviewLabelsAuthority",
    "reviewer",
    "sampleContract",
  ]);
  const unknownKeys = Object.keys(value).filter((key) => !allowedKeys.has(key));
  if (unknownKeys.length > 0) {
    errors.push(
      `unknown fields: ${unknownKeys.sort(compareCodePoints).join(", ")}`,
    );
  }
  for (const key of [
    "artifactVersion",
    "bootstrapAcceptRationale",
    "canonicalHumanAttestationRepoPath",
    "errorLabel",
    "frozenAt",
    "legacySnapshotAuthority",
    "pointerId",
    "reviewLabelsAuthority",
  ]) {
    if (typeof value[key] !== "string") errors.push(`${key} must be a string`);
  }
  for (const key of [
    "containedTokenNegativeClauseIds",
    "explicitPrefixNegativeTerms",
    "humanAttestationEvidenceRefs",
    "knownHostileCanonicalIds",
  ]) {
    if (!isStringArray(value[key])) errors.push(`${key} must be a string array`);
  }
  errors.push(
    ...validateExactRecord(value.reviewer, "reviewer", {
      reviewedAt: "string",
      reviewerId: "string",
      reviewerKind: "string",
      reviewMethod: "string",
      reviewStatus: "string",
    }),
    ...validateExactRecord(value.sampleContract, "sampleContract", {
      algorithm: "string",
      minimumPerSourceFamily: "number",
      rate: "number",
      seed: "string",
    }),
  );
  return errors;
}

function validateExactRecord(
  value: unknown,
  label: string,
  fields: Record<string, "number" | "string">,
): string[] {
  if (!isRecord(value)) return [`${label} must be an object`];
  const errors: string[] = [];
  const unknownKeys = Object.keys(value).filter(
    (key) => !Object.prototype.hasOwnProperty.call(fields, key),
  );
  if (unknownKeys.length > 0) {
    errors.push(
      `${label} has unknown fields: ${unknownKeys.sort(compareCodePoints).join(", ")}`,
    );
  }
  for (const [field, expectedType] of Object.entries(fields)) {
    if (typeof value[field] !== expectedType) {
      errors.push(`${label}.${field} must be a ${expectedType}`);
    }
  }
  return errors;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((entry) => typeof entry === "string")
  );
}

function sha256Bytes(value: Uint8Array): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function sha256Text(text: string): string {
  return `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sentenceCase(value: string): string {
  return value.length === 0 ? value : `${value[0]!.toUpperCase()}${value.slice(1)}`;
}

function parseArgs(
  argv: string[],
  allowExternalConfig: boolean,
): ParsedCliOptions {
  const parsed: ParsedCliOptions = {
    generatorOptions: allowExternalConfig
      ? {}
      : {
          legacyPath: DEFAULT_LEGACY_PATH,
          outputDir: DEFAULT_OUTPUT_DIR,
          reviewLabelsPath: DEFAULT_REVIEW_LABELS_PATH,
          semanticPath: DEFAULT_SEMANTIC_PATH,
          universeManifestPath: FROZEN_FISH_UNIVERSE_MANIFEST_REPO_PATH,
          universeManifestSha256: FROZEN_FISH_UNIVERSE_MANIFEST_SHA256,
        },
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = argv[index + 1];
    if (arg === "--legacy" && value) parsed.generatorOptions.legacyPath = value;
    else if (arg === "--semantic" && value) {
      parsed.generatorOptions.semanticPath = value;
    }
    else if (arg === "--output-dir" && value) {
      parsed.generatorOptions.outputDir = value;
    }
    else if (arg === "--review-labels" && value) {
      parsed.generatorOptions.reviewLabelsPath = value;
    }
    else if (arg === "--bootstrap-review-labels" && value) {
      parsed.generatorOptions.bootstrapReviewLabelsPath = value;
    }
    else if (arg === "--human-attestation" && value) {
      parsed.generatorOptions.humanAttestationPath = value;
    }
    else if (allowExternalConfig && arg === "--config" && value) {
      parsed.configPath = value;
    }
    else if (allowExternalConfig && arg === "--config-sha256" && value) {
      parsed.configSha256 = value;
    }
    else if (allowExternalConfig && arg === "--universe-manifest" && value) {
      parsed.generatorOptions.universeManifestPath = value;
    }
    else if (
      allowExternalConfig &&
      arg === "--universe-manifest-sha256" &&
      value
    ) {
      parsed.generatorOptions.universeManifestSha256 = value;
    }
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
    index += 1;
  }
  if (allowExternalConfig && !parsed.configPath) {
    throw new Error("--config is required for the generic corpus generator");
  }
  if (parsed.configPath && !parsed.configSha256) {
    throw new Error(
      "--config-sha256 is required whenever --config supplies an external profile",
    );
  }
  if (parsed.configSha256 && !parsed.configPath) {
    throw new Error("--config is required whenever --config-sha256 is supplied");
  }
  if (allowExternalConfig) {
    for (const [field, flag] of [
      [parsed.generatorOptions.legacyPath, "--legacy"],
      [parsed.generatorOptions.semanticPath, "--semantic"],
      [parsed.generatorOptions.universeManifestPath, "--universe-manifest"],
      [
        parsed.generatorOptions.universeManifestSha256,
        "--universe-manifest-sha256",
      ],
    ] as const) {
      if (!field) {
        throw new Error(`${flag} is required for the generic corpus generator`);
      }
    }
    if (parsed.generatorOptions.bootstrapReviewLabelsPath) {
      if (
        parsed.generatorOptions.reviewLabelsPath ||
        parsed.generatorOptions.outputDir ||
        parsed.generatorOptions.humanAttestationPath
      ) {
        throw new Error(
          "Bootstrap mode accepts only its explicit source inputs and --bootstrap-review-labels output",
        );
      }
    } else {
      if (!parsed.generatorOptions.reviewLabelsPath) {
        throw new Error(
          "--review-labels is required for final generic corpus generation",
        );
      }
      if (!parsed.generatorOptions.outputDir) {
        throw new Error(
          "--output-dir is required for final generic corpus generation",
        );
      }
    }
  }
  return parsed;
}

async function executeSemanticPointerCorpusCli(
  config: SemanticPointerCorpusGeneratorConfig,
  options: CliOptions,
): Promise<unknown> {
  if (options.bootstrapReviewLabelsPath) {
    return bootstrapSemanticPointerReviewLabels(config, {
      legacyPath: options.legacyPath,
      outputPath: options.bootstrapReviewLabelsPath,
      semanticPath: options.semanticPath,
      universeManifestPath: options.universeManifestPath,
      universeManifestSha256: options.universeManifestSha256,
    });
  }
  return generateSemanticPointerGoldCorpus(config, options);
}

export async function runSemanticPointerGoldCorpusCli(
  argv: string[],
): Promise<void> {
  const parsed = parseArgs(argv, true);
  const externalConfig = await readSemanticPointerCorpusGeneratorConfig(
    parsed.configPath!,
    parsed.configSha256!,
  );
  const result = await executeSemanticPointerCorpusCli(
    externalConfig.config,
    {
      ...(parsed.generatorOptions as CliOptions),
      externalConfigSource: {
        fileHash: externalConfig.fileHash,
        inputPath: externalConfig.inputPath,
      },
    },
  );
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

export async function runFrozenFishGoldCorpusCli(argv: string[]): Promise<void> {
  const parsed = parseArgs(argv, false);
  const result = await executeSemanticPointerCorpusCli(
    FROZEN_FISH_CORPUS_CONFIG,
    parsed.generatorOptions as CliOptions,
  );
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  runSemanticPointerGoldCorpusCli(process.argv.slice(2)).catch((error) => {
    process.stderr.write(
      `${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
