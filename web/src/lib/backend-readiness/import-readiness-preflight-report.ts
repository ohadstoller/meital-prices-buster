import {
  buildSeedImportDryRunReport,
  type SeedImportDryRunReport,
} from "../product-identity";
import { loadStaticSourceOfTruthArtifacts } from "../product-identity/source-of-truth-artifact-node";
import type {
  ImportReadinessPreflightArtifactPaths,
  ImportReadinessPreflightReport,
} from "./types";

const EXPECTED_DRY_RUN_ARTIFACT_KIND = "db_independent_seed_import_dry_run" as const;
const EXPECTED_DRY_RUN_ARTIFACT_VERSION = "1.0" as const;
const EXPECTED_DRY_RUN_ARTIFACT_ROLE =
  "policy_resolution_artifact_not_seed_payload" as const;
const EXPECTED_DRY_RUN_STATUS = "blocked_valid_dry_run" as const;
const EXPECTED_DRY_RUN_STATE = "blocked_valid_seed_import_dry_run" as const;
const EXPECTED_PREFLIGHT_STATE = "blocked_valid_import_readiness_preflight" as const;

const EXPECTED_TARGET_COUNTS = {
  chains: 2,
  stores: 2,
  canonicalProducts: 11,
  sourceProducts: 22,
  inactiveProductAliases: 11,
  storePrices: 0,
} as const;

const BLOCKED_AGGREGATE_READINESS = {
  mayConnectToDatabase: false,
  maySeedDb: false,
  mayRunImportScript: false,
  mayReadSeedPayload: false,
  mayUseDryRunAsSeedPayload: false,
  mayActivateAliases: false,
  mayWriteStorePrices: false,
  mayMatchRuntime: false,
  mayEvaluateRuntime: false,
  mayRunOcr: false,
  mayPromoteLiveProof: false,
} as const satisfies ImportReadinessPreflightReport["aggregateReadiness"];

const BLOCKED_PREREQUISITE_GATES = {
  testDatabaseUrlApproved: false,
  reviewStatusPolicyApproved: false,
  importSnapshotDatePolicyApproved: false,
  aliasActivationPolicyApproved: false,
  sourceResolutionPrerequisitesAccepted: false,
  storePriceImportAvailable: false,
} as const satisfies ImportReadinessPreflightReport["prerequisiteGates"];

const REQUIRED_BLOCKERS = [
  "dry_run_artifact_not_seed_payload",
  "db_seed_not_implemented",
  "import_script_not_implemented",
  "test_database_url_not_approved",
  "review_status_policy_not_approved",
  "import_snapshot_date_policy_not_approved",
  "alias_activation_policy_not_approved",
  "source_resolution_prerequisites_not_accepted",
  "store_prices_blocked",
  "runtime_matching_blocked",
  "ocr_blocked",
  "evaluator_and_live_proof_blocked",
];

interface ImportReadinessPreflightOverrides {
  aggregateReadiness?: Partial<ImportReadinessPreflightReport["aggregateReadiness"]>;
  prerequisiteGates?: Partial<ImportReadinessPreflightReport["prerequisiteGates"]>;
}

export function buildImportReadinessPreflightReport(
  paths: ImportReadinessPreflightArtifactPaths = {},
): ImportReadinessPreflightReport {
  const artifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: paths.fixturePath,
    mappingContractPath: paths.mappingContractPath,
  });
  const seedImportDryRun = buildSeedImportDryRunReport(artifacts);

  return buildImportReadinessPreflightReportFromDryRun(seedImportDryRun);
}

export function buildImportReadinessPreflightReportFromDryRun(
  seedImportDryRun: SeedImportDryRunReport,
  overrides: ImportReadinessPreflightOverrides = {},
): ImportReadinessPreflightReport {
  const aggregateReadiness = {
    ...BLOCKED_AGGREGATE_READINESS,
    ...overrides.aggregateReadiness,
  };
  const prerequisiteGates = {
    ...BLOCKED_PREREQUISITE_GATES,
    ...overrides.prerequisiteGates,
  };
  const invalidReasons = collectInvalidReasons({
    seedImportDryRun,
    aggregateReadiness,
    prerequisiteGates,
  });
  const status: ImportReadinessPreflightReport["status"] =
    invalidReasons.length === 0
      ? "blocked_valid_import_readiness_preflight"
      : "invalid_import_readiness_preflight";

  return {
    artifactKind: "db_independent_import_readiness_preflight",
    artifactVersion: "1.0",
    status,
    consumedArtifact: {
      artifactKind: EXPECTED_DRY_RUN_ARTIFACT_KIND,
      artifactVersion: EXPECTED_DRY_RUN_ARTIFACT_VERSION,
      artifactRole: EXPECTED_DRY_RUN_ARTIFACT_ROLE,
      expectedCurrentState: EXPECTED_DRY_RUN_STATE,
      executable: false,
    },
    aggregateReadiness,
    prerequisiteGates,
    sourceCounts: seedImportDryRun.sourceCounts,
    targetCounts: seedImportDryRun.targetCounts,
    dryRunReadiness: seedImportDryRun.readiness,
    blockedTargets: seedImportDryRun.blockedTargets,
    blockers: collectBlockers(seedImportDryRun),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: EXPECTED_PREFLIGHT_STATE,
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: invalidReasons,
    },
  };
}

function collectInvalidReasons(input: {
  seedImportDryRun: SeedImportDryRunReport;
  aggregateReadiness: ImportReadinessPreflightReport["aggregateReadiness"];
  prerequisiteGates: ImportReadinessPreflightReport["prerequisiteGates"];
}): string[] {
  const invalidReasons: string[] = [];
  const { seedImportDryRun } = input;

  if (seedImportDryRun.artifactKind !== EXPECTED_DRY_RUN_ARTIFACT_KIND) {
    invalidReasons.push(`dry_run_artifact_kind:${seedImportDryRun.artifactKind}`);
  }

  if (seedImportDryRun.artifactVersion !== EXPECTED_DRY_RUN_ARTIFACT_VERSION) {
    invalidReasons.push(`dry_run_artifact_version:${seedImportDryRun.artifactVersion}`);
  }

  if (seedImportDryRun.artifactRole !== EXPECTED_DRY_RUN_ARTIFACT_ROLE) {
    invalidReasons.push(`dry_run_artifact_role:${seedImportDryRun.artifactRole}`);
  }

  if (seedImportDryRun.status !== EXPECTED_DRY_RUN_STATUS) {
    invalidReasons.push(`dry_run_status:${seedImportDryRun.status}`);
  }

  if (seedImportDryRun.executable !== false) {
    invalidReasons.push("dry_run_executable:true");
  }

  collectPromotedFlags(seedImportDryRun, "dryRun", invalidReasons);
  collectPromotedFlags(seedImportDryRun.readiness, "dryRun.readiness", invalidReasons);
  collectPromotedFlags(
    input.aggregateReadiness,
    "importReadinessPreflight.aggregateReadiness",
    invalidReasons,
  );
  collectPromotedFlags(
    input.prerequisiteGates,
    "importReadinessPreflight.prerequisiteGates",
    invalidReasons,
  );

  if (seedImportDryRun.exitPolicy.expectedCurrentState !== EXPECTED_DRY_RUN_STATE) {
    invalidReasons.push(
      `dry_run_exit_policy_expected_state:${seedImportDryRun.exitPolicy.expectedCurrentState}`,
    );
  }

  if (seedImportDryRun.exitPolicy.exitCode !== 0) {
    invalidReasons.push(`dry_run_exit_policy_exit_code:${seedImportDryRun.exitPolicy.exitCode}`);
  }

  invalidReasons.push(
    ...seedImportDryRun.exitPolicy.failureReasons.map(
      (reason) => `dry_run_exit_policy_failure:${reason}`,
    ),
  );
  invalidReasons.push(
    ...seedImportDryRun.integrityFailures.map((reason) => `dry_run_integrity:${reason}`),
  );

  for (const [key, expected] of Object.entries(EXPECTED_TARGET_COUNTS)) {
    const actual = seedImportDryRun.targetCounts[
      key as keyof typeof EXPECTED_TARGET_COUNTS
    ];

    if (actual !== expected) {
      invalidReasons.push(`target_count:${key}:${actual}`);
    }
  }

  const storePricesTarget = seedImportDryRun.blockedTargets.find(
    (target) => target.targetTable === "store_prices",
  );

  if (!storePricesTarget) {
    invalidReasons.push("blocked_target:store_prices_missing");
  } else if (
    storePricesTarget.expectedRows !== 0 ||
    storePricesTarget.actualRows !== 0
  ) {
    invalidReasons.push(
      `blocked_target:store_prices_expected_${storePricesTarget.expectedRows}_actual_${storePricesTarget.actualRows}`,
    );
  }

  return uniqueStrings(invalidReasons);
}

function collectBlockers(seedImportDryRun: SeedImportDryRunReport): string[] {
  return uniqueStrings([
    ...REQUIRED_BLOCKERS,
    ...seedImportDryRun.blockedReasons.map((reason) => `dry_run:${reason}`),
    ...seedImportDryRun.blockedTargets.flatMap((target) =>
      target.blockedReasons.map(
        (reason) => `dry_run_target:${target.targetTable}:${reason}`,
      ),
    ),
  ]);
}

function collectPromotedFlags(
  value: object,
  prefix: string,
  invalidReasons: string[],
): void {
  for (const [key, candidate] of Object.entries(value)) {
    if (candidate === true) {
      invalidReasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}
