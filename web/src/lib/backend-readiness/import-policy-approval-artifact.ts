import { buildImportReadinessPreflightReport } from "./import-readiness-preflight-report";
import { STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL } from "./static-readiness-contract";
import type {
  ImportPolicyApprovalArtifactPaths as ImportPolicyApprovalArtifactPathsType,
  ImportPolicyApprovalArtifactReport,
  ImportPolicyApprovalTargetTablePolicy,
  ImportReadinessPreflightReport,
} from "./types";
import type { SeedImportDryRunTargetTable } from "../product-identity";

const EXPECTED_PREFLIGHT_STATE = "blocked_valid_import_readiness_preflight" as const;
const EXPECTED_POLICY_STATE = "blocked_valid_import_policy_approval_artifact" as const;
const EXPECTED_DRY_RUN_ARTIFACT_ROLE =
  "policy_resolution_artifact_not_seed_payload" as const;

const FALSE_DOWNSTREAM_CAPABILITY_FLAGS = {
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
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayPromoteLiveProof: false,
} as const satisfies ImportPolicyApprovalArtifactReport["downstreamCapabilityFlags"];

export type ImportPolicyApprovalArtifactPaths =
  ImportPolicyApprovalArtifactPathsType;

interface ImportPolicyApprovalArtifactOverrides {
  downstreamCapabilityFlags?: Partial<
    ImportPolicyApprovalArtifactReport["downstreamCapabilityFlags"]
  >;
  policyDecision?: Partial<ImportPolicyApprovalArtifactReport["policyDecision"]>;
}

export function buildImportPolicyApprovalArtifact(
  paths: ImportPolicyApprovalArtifactPaths = {},
): ImportPolicyApprovalArtifactReport {
  return buildImportPolicyApprovalArtifactFromPreflight(
    buildImportReadinessPreflightReport(paths),
  );
}

export function buildImportPolicyApprovalArtifactFromPreflight(
  preflight: ImportReadinessPreflightReport,
  overrides: ImportPolicyApprovalArtifactOverrides = {},
): ImportPolicyApprovalArtifactReport {
  const downstreamCapabilityFlags = {
    ...FALSE_DOWNSTREAM_CAPABILITY_FLAGS,
    ...overrides.downstreamCapabilityFlags,
  };
  const targetTablePolicies = buildTargetTablePolicies(preflight);
  const basePolicyDecision: ImportPolicyApprovalArtifactReport["policyDecision"] = {
    importPolicyShapeRecorded: true,
    strictDbPlanningHandoffAllowed: true,
    approvedOnlyForStrictPlanning: true,
    dryRunArtifactRoleAccepted: EXPECTED_DRY_RUN_ARTIFACT_ROLE,
    dryRunCanBecomeSeedPayload: false,
    executableImportApproved: false,
    importScriptMayReadSeedPayload: false,
    allowedFutureTargetTables: [
      ...STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.allowedFutureTargetTables,
    ] as SeedImportDryRunTargetTable[],
    blockedCurrentTargetTables: [
      ...STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.blockedCurrentTargetTables,
    ] as SeedImportDryRunTargetTable[],
    futureSeedCandidateRows:
      STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.futureSeedCandidateRows,
    inactiveAliasRows: STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.inactiveAliasRows,
    storePriceRows: STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.storePriceRows,
    reviewStatusPolicy: "blocked_requires_explicit_strict_lane_policy",
    importSnapshotDatePolicy: "blocked_requires_explicit_strict_lane_policy",
    aliasActivationPolicy: "inactive_only_until_evaluator_promotion",
    sourceResolutionPrerequisitePolicy:
      "blocked_requires_strict_lane_reverification",
    databaseTargetPolicy: "blocked_requires_test_db_url_verification",
  };
  const policyDecision = {
    ...basePolicyDecision,
    ...overrides.policyDecision,
  };
  const invalidReasons = collectInvalidReasons({
    preflight,
    downstreamCapabilityFlags,
    policyDecision,
    targetTablePolicies,
  });

  if (invalidReasons.length > 0) {
    policyDecision.importPolicyShapeRecorded = false;
    policyDecision.strictDbPlanningHandoffAllowed = false;
  }

  return {
    artifactKind: "db_independent_import_policy_approval_artifact",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_import_policy_approval_artifact"
        : "invalid_import_policy_approval_artifact",
    sourceReports: {
      importReadinessPreflightStatus: preflight.status,
      importReadinessPreflightExpectedState:
        preflight.exitPolicy.expectedCurrentState,
      importReadinessPreflightExitCode: preflight.exitPolicy.exitCode,
      importReadinessPreflightFailureReasonCount:
        preflight.exitPolicy.failureReasons.length,
      dryRunArtifactRole: preflight.consumedArtifact.artifactRole,
    },
    policyDecision,
    downstreamCapabilityFlags,
    sourceCounts: preflight.sourceCounts,
    targetCounts: preflight.targetCounts,
    targetTablePolicies,
    handoffToStrictLane: {
      nextTask: "real_db_verification_migrations",
      requiresTestDatabaseUrl: true,
      requiresRealDbVerification: true,
      requiresNonProductionTarget: true,
      requiresMigrationVerification: true,
      requiresImporterRejectDryRunAsSeedPayload: true,
      importExecutionAllowed: false,
    },
    blockers: collectBlockers(preflight),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: EXPECTED_POLICY_STATE,
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildTargetTablePolicies(
  preflight: ImportReadinessPreflightReport,
): ImportPolicyApprovalTargetTablePolicy[] {
  return [
    buildStrictCandidatePolicy("chains", preflight.targetCounts.chains),
    buildStrictCandidatePolicy("stores", preflight.targetCounts.stores),
    buildStrictCandidatePolicy(
      "canonical_products",
      preflight.targetCounts.canonicalProducts,
    ),
    buildStrictCandidatePolicy(
      "source_products",
      preflight.targetCounts.sourceProducts,
    ),
    {
      ...buildStrictCandidatePolicy(
        "product_aliases",
        preflight.targetCounts.inactiveProductAliases,
      ),
      blockers: [
        "strict_db_verification_required",
        "dry_run_artifact_not_seed_payload",
        "aliases_must_import_inactive_only",
        "alias_activation_blocked_until_evaluator_promotion",
      ],
    },
    {
      targetTable: "store_prices",
      projectedRows: preflight.targetCounts.storePrices,
      policyState: "blocked_current_mvp",
      futureWritePolicy: "blocked_until_store_price_import_available",
      aliasActivationAllowed: false,
      runtimeUseAllowed: false,
      blockers: [
        "store_prices_zero_row_policy",
        "store_price_import_not_available",
        "runtime_price_reads_blocked",
      ],
    },
  ];
}

function buildStrictCandidatePolicy(
  targetTable: SeedImportDryRunTargetTable,
  projectedRows: number,
): ImportPolicyApprovalTargetTablePolicy {
  return {
    targetTable,
    projectedRows,
    policyState: "strict_lane_candidate_blocked",
    futureWritePolicy: "candidate_after_strict_db_verification",
    aliasActivationAllowed: false,
    runtimeUseAllowed: false,
    blockers: [
      "strict_db_verification_required",
      "dry_run_artifact_not_seed_payload",
    ],
  };
}

function collectInvalidReasons(input: {
  preflight: ImportReadinessPreflightReport;
  downstreamCapabilityFlags: ImportPolicyApprovalArtifactReport["downstreamCapabilityFlags"];
  policyDecision: ImportPolicyApprovalArtifactReport["policyDecision"];
  targetTablePolicies: ImportPolicyApprovalTargetTablePolicy[];
}): string[] {
  const reasons: string[] = [];

  collectPreflightReasons(input.preflight, reasons);
  collectPromotedFlags(
    input.downstreamCapabilityFlags,
    "importPolicyApproval.downstreamCapabilityFlags",
    reasons,
  );
  collectPolicyDecisionReasons(input.policyDecision, reasons);
  collectTargetPolicyReasons(input.targetTablePolicies, reasons);

  return uniqueStrings(reasons);
}

function collectPreflightReasons(
  report: ImportReadinessPreflightReport,
  reasons: string[],
): void {
  if (report.status !== "blocked_valid_import_readiness_preflight") {
    reasons.push(`import_readiness_preflight_status:${report.status}`);
  }

  if (report.exitPolicy.expectedCurrentState !== EXPECTED_PREFLIGHT_STATE) {
    reasons.push(
      `import_readiness_preflight_expected_state:${report.exitPolicy.expectedCurrentState}`,
    );
  }

  if (report.exitPolicy.exitCode !== 0) {
    reasons.push(
      `import_readiness_preflight_exit_code:${report.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...report.exitPolicy.failureReasons.map(
      (reason) => `import_readiness_preflight_failure:${reason}`,
    ),
  );

  if (report.consumedArtifact.artifactRole !== EXPECTED_DRY_RUN_ARTIFACT_ROLE) {
    reasons.push(`dry_run_artifact_role:${report.consumedArtifact.artifactRole}`);
  }

  collectPromotedFlags(
    report.aggregateReadiness,
    "importReadinessPreflight.aggregateReadiness",
    reasons,
  );
  collectPromotedFlags(
    report.prerequisiteGates,
    "importReadinessPreflight.prerequisiteGates",
    reasons,
  );
  collectExpectedCounts(
    report.sourceCounts,
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.sourceCounts,
    "source_count",
    reasons,
  );
  collectExpectedCounts(
    report.targetCounts,
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts,
    "target_count",
    reasons,
  );

  const storePricesTarget = report.blockedTargets.find(
    (target) => target.targetTable === "store_prices",
  );

  if (!storePricesTarget) {
    reasons.push("blocked_target:store_prices_missing");
  } else if (
    storePricesTarget.expectedRows !== 0 ||
    storePricesTarget.actualRows !== 0
  ) {
    reasons.push(
      `blocked_target:store_prices_expected_${storePricesTarget.expectedRows}_actual_${storePricesTarget.actualRows}`,
    );
  }
}

function collectPolicyDecisionReasons(
  policyDecision: ImportPolicyApprovalArtifactReport["policyDecision"],
  reasons: string[],
): void {
  if (policyDecision.importPolicyShapeRecorded !== true) {
    reasons.push("policy_decision:import_policy_shape_not_recorded");
  }

  if (policyDecision.strictDbPlanningHandoffAllowed !== true) {
    reasons.push("policy_decision:strict_db_planning_handoff_not_allowed");
  }

  if (policyDecision.approvedOnlyForStrictPlanning !== true) {
    reasons.push("policy_decision:approved_only_for_strict_planning_not_true");
  }

  if (policyDecision.dryRunArtifactRoleAccepted !== EXPECTED_DRY_RUN_ARTIFACT_ROLE) {
    reasons.push(
      `policy_decision:dry_run_artifact_role:${policyDecision.dryRunArtifactRoleAccepted}`,
    );
  }

  if (policyDecision.dryRunCanBecomeSeedPayload !== false) {
    reasons.push("policy_decision:dry_run_can_become_seed_payload");
  }

  if (policyDecision.executableImportApproved !== false) {
    reasons.push("policy_decision:executable_import_approved");
  }

  if (policyDecision.importScriptMayReadSeedPayload !== false) {
    reasons.push("policy_decision:import_script_may_read_seed_payload");
  }

  collectArrayMismatchReasons(
    policyDecision.allowedFutureTargetTables,
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.allowedFutureTargetTables,
    "policy_decision:allowed_future_target_tables",
    reasons,
  );
  collectArrayMismatchReasons(
    policyDecision.blockedCurrentTargetTables,
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.blockedCurrentTargetTables,
    "policy_decision:blocked_current_target_tables",
    reasons,
  );

  if (
    policyDecision.futureSeedCandidateRows !==
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.futureSeedCandidateRows
  ) {
    reasons.push(
      `policy_decision:future_seed_candidate_rows:${policyDecision.futureSeedCandidateRows}`,
    );
  }

  if (
    policyDecision.inactiveAliasRows !==
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.inactiveAliasRows
  ) {
    reasons.push(`policy_decision:inactive_alias_rows:${policyDecision.inactiveAliasRows}`);
  }

  if (
    policyDecision.storePriceRows !==
    STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.storePriceRows
  ) {
    reasons.push(`policy_decision:store_price_rows:${policyDecision.storePriceRows}`);
  }
}

function collectTargetPolicyReasons(
  targetTablePolicies: ImportPolicyApprovalTargetTablePolicy[],
  reasons: string[],
): void {
  const projectedRowsByTable = new Map(
    targetTablePolicies.map((policy) => [policy.targetTable, policy.projectedRows]),
  );

  const expectedRows: Record<SeedImportDryRunTargetTable, number> = {
    chains: STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts.chains,
    stores: STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts.stores,
    canonical_products:
      STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts.canonicalProducts,
    source_products:
      STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts.sourceProducts,
    product_aliases:
      STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts.inactiveProductAliases,
    store_prices: STATIC_MVP_EXPECTED_IMPORT_POLICY_APPROVAL.targetCounts.storePrices,
  };

  for (const [targetTable, expected] of Object.entries(expectedRows)) {
    const actual = projectedRowsByTable.get(targetTable as SeedImportDryRunTargetTable);

    if (actual !== expected) {
      reasons.push(`target_policy:${targetTable}:projected_rows:${actual ?? "missing"}`);
    }
  }

  for (const policy of targetTablePolicies) {
    if (policy.aliasActivationAllowed !== false) {
      reasons.push(`target_policy:${policy.targetTable}:alias_activation_allowed`);
    }
    if (policy.runtimeUseAllowed !== false) {
      reasons.push(`target_policy:${policy.targetTable}:runtime_use_allowed`);
    }
    if (
      policy.targetTable === "store_prices" &&
      policy.policyState !== "blocked_current_mvp"
    ) {
      reasons.push(`target_policy:store_prices:policy_state:${policy.policyState}`);
    }
    if (
      policy.targetTable !== "store_prices" &&
      policy.policyState !== "strict_lane_candidate_blocked"
    ) {
      reasons.push(`target_policy:${policy.targetTable}:policy_state:${policy.policyState}`);
    }
  }
}

function collectBlockers(report: ImportReadinessPreflightReport): string[] {
  return uniqueStrings([
    "import_policy_artifact_is_non_executable",
    "strict_db_verification_required",
    "test_db_url_not_approved",
    "review_status_policy_requires_strict_lane_decision",
    "import_snapshot_date_policy_requires_strict_lane_decision",
    "aliases_inactive_until_evaluator_promotion",
    "store_prices_blocked",
    "runtime_matching_blocked",
    "ocr_blocked",
    "api_frontend_blocked_until_backend_source_of_truth_proven",
    "live_proof_blocked",
    ...report.blockers.map((blocker) => `preflight:${blocker}`),
  ]);
}

function collectExpectedCounts<T extends Record<string, number>>(
  actual: T,
  expected: T,
  prefix: string,
  reasons: string[],
): void {
  for (const [key, expectedValue] of Object.entries(expected)) {
    const actualValue = actual[key as keyof T];

    if (actualValue !== expectedValue) {
      reasons.push(`${prefix}:${key}:${String(actualValue)}`);
    }
  }
}

function collectArrayMismatchReasons(
  actual: readonly string[],
  expected: readonly string[],
  prefix: string,
  reasons: string[],
): void {
  if (actual.length !== expected.length) {
    reasons.push(`${prefix}:length:${actual.length}`);
    return;
  }

  for (let index = 0; index < expected.length; index += 1) {
    if (actual[index] !== expected[index]) {
      reasons.push(`${prefix}:${index}:${actual[index] ?? "<missing>"}`);
    }
  }
}

function collectPromotedFlags(
  value: object,
  prefix: string,
  reasons: string[],
): void {
  for (const [key, candidate] of Object.entries(value)) {
    if (candidate === true) {
      reasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}
