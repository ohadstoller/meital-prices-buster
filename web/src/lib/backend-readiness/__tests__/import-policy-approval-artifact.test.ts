import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildImportPolicyApprovalArtifact,
  buildImportPolicyApprovalArtifactFromPreflight,
  buildImportReadinessPreflightReport,
  type ImportReadinessPreflightReport,
} from "../index";

const repoRoot = path.join(process.cwd(), "..");
const moduleRoot = path.join(repoRoot, "web/src/lib/backend-readiness");
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/import-policy-approval-artifact-report.ts",
);
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("import policy approval artifact", () => {
  it("records the current non-executable import policy shape and keeps all execution flags false", () => {
    const report = buildImportPolicyApprovalArtifact();

    expect(report).toMatchObject({
      artifactKind: "db_independent_import_policy_approval_artifact",
      artifactVersion: "1.0",
      status: "blocked_import_policy_approval_artifact",
      sourceReports: {
        importReadinessPreflightStatus:
          "blocked_valid_import_readiness_preflight",
        importReadinessPreflightExpectedState:
          "blocked_valid_import_readiness_preflight",
        importReadinessPreflightExitCode: 0,
        importReadinessPreflightFailureReasonCount: 0,
        dryRunArtifactRole: "policy_resolution_artifact_not_seed_payload",
      },
      policyDecision: {
        importPolicyShapeRecorded: true,
        strictDbPlanningHandoffAllowed: true,
        approvedOnlyForStrictPlanning: true,
        dryRunArtifactRoleAccepted: "policy_resolution_artifact_not_seed_payload",
        dryRunCanBecomeSeedPayload: false,
        executableImportApproved: false,
        importScriptMayReadSeedPayload: false,
        allowedFutureTargetTables: [
          "chains",
          "stores",
          "canonical_products",
          "source_products",
          "product_aliases",
        ],
        blockedCurrentTargetTables: ["store_prices"],
        futureSeedCandidateRows: 44,
        inactiveAliasRows: 10,
        storePriceRows: 0,
        reviewStatusPolicy: "blocked_requires_explicit_strict_lane_policy",
        importSnapshotDatePolicy: "blocked_requires_explicit_strict_lane_policy",
        aliasActivationPolicy: "inactive_only_until_evaluator_promotion",
        sourceResolutionPrerequisitePolicy:
          "blocked_requires_strict_lane_reverification",
        databaseTargetPolicy: "blocked_requires_test_db_url_verification",
      },
      downstreamCapabilityFlags: {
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
      },
      sourceCounts: {
        chainStorePrerequisites: 2,
        tableMappings: 6,
        canonicalProducts: 10,
        sourceProductRows: 20,
        inactiveBarcodeAliasCandidates: 10,
      },
      targetCounts: {
        chains: 2,
        stores: 2,
        canonicalProducts: 10,
        sourceProducts: 20,
        inactiveProductAliases: 10,
        storePrices: 0,
      },
      handoffToStrictLane: {
        nextTask: "real_db_verification_migrations",
        requiresTestDatabaseUrl: true,
        requiresRealDbVerification: true,
        requiresNonProductionTarget: true,
        requiresMigrationVerification: true,
        requiresImporterRejectDryRunAsSeedPayload: true,
        importExecutionAllowed: false,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_import_policy_approval_artifact",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.targetTablePolicies).toHaveLength(6);
    expect(report.targetTablePolicies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          targetTable: "product_aliases",
          projectedRows: 10,
          policyState: "strict_lane_candidate_blocked",
          aliasActivationAllowed: false,
          runtimeUseAllowed: false,
        }),
        expect.objectContaining({
          targetTable: "store_prices",
          projectedRows: 0,
          policyState: "blocked_current_mvp",
          futureWritePolicy: "blocked_until_store_price_import_available",
        }),
      ]),
    );
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "import_policy_artifact_is_non_executable",
        "strict_db_verification_required",
        "test_db_url_not_approved",
        "aliases_inactive_until_evaluator_promotion",
        "store_prices_blocked",
      ]),
    );
  });

  it("is deterministic and supports exact source artifact path overrides", () => {
    const first = buildImportPolicyApprovalArtifact();
    const second = buildImportPolicyApprovalArtifact();
    const overridden = buildImportPolicyApprovalArtifact({
      fixturePath,
      mappingContractPath,
    });

    expect(first).toEqual(second);
    expect(overridden).toEqual(first);
  });

  it("fails closed on preflight promotion, count drift, and missing store-price blocker", () => {
    const preflight = clone(buildImportReadinessPreflightReport());
    const mutable = preflight as unknown as {
      aggregateReadiness: { mayReadSeedPayload: boolean };
      prerequisiteGates: { testDatabaseUrlApproved: boolean };
      targetCounts: Record<string, number>;
      blockedTargets: ImportReadinessPreflightReport["blockedTargets"];
    };

    mutable.aggregateReadiness.mayReadSeedPayload = true;
    mutable.prerequisiteGates.testDatabaseUrlApproved = true;
    mutable.targetCounts = { ...mutable.targetCounts, storePrices: 1 };
    mutable.blockedTargets = mutable.blockedTargets.filter(
      (target) => target.targetTable !== "store_prices",
    );

    const report = buildImportPolicyApprovalArtifactFromPreflight(preflight);

    expect(report.status).toBe("invalid_import_policy_approval_artifact");
    expect(report.policyDecision.importPolicyShapeRecorded).toBe(false);
    expect(report.policyDecision.strictDbPlanningHandoffAllowed).toBe(false);
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "promoted_flag:importReadinessPreflight.aggregateReadiness.mayReadSeedPayload",
        "promoted_flag:importReadinessPreflight.prerequisiteGates.testDatabaseUrlApproved",
        "target_count:storePrices:1",
        "blocked_target:store_prices_missing",
        "target_policy:store_prices:projected_rows:1",
      ]),
    );
  });

  it("fails closed on downstream capability or policy promotion", () => {
    const report = buildImportPolicyApprovalArtifactFromPreflight(
      buildImportReadinessPreflightReport(),
      {
        downstreamCapabilityFlags: {
          mayConnectToDatabase: true as false,
          mayRunImportScript: true as false,
          mayUseDryRunAsSeedPayload: true as false,
        },
        policyDecision: {
          importPolicyShapeRecorded: false,
          strictDbPlanningHandoffAllowed: false,
          dryRunCanBecomeSeedPayload: true as false,
          executableImportApproved: true as false,
          importScriptMayReadSeedPayload: true as false,
          futureSeedCandidateRows: 41,
          inactiveAliasRows: 8,
          blockedCurrentTargetTables: [],
        },
      },
    );

    expect(report.status).toBe("invalid_import_policy_approval_artifact");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "promoted_flag:importPolicyApproval.downstreamCapabilityFlags.mayConnectToDatabase",
        "promoted_flag:importPolicyApproval.downstreamCapabilityFlags.mayRunImportScript",
        "promoted_flag:importPolicyApproval.downstreamCapabilityFlags.mayUseDryRunAsSeedPayload",
        "policy_decision:import_policy_shape_not_recorded",
        "policy_decision:strict_db_planning_handoff_not_allowed",
        "policy_decision:dry_run_can_become_seed_payload",
        "policy_decision:executable_import_approved",
        "policy_decision:import_script_may_read_seed_payload",
        "policy_decision:future_seed_candidate_rows:41",
        "policy_decision:inactive_alias_rows:8",
        "policy_decision:blocked_current_target_tables:length:0",
      ]),
    );
  });

  it("stays within the static backend-readiness boundary", () => {
    const sourceText = [
      "types.ts",
      "import-policy-approval-artifact.ts",
      "index.ts",
    ]
      .map((fileName) => readFileSync(path.join(moduleRoot, fileName), "utf8").toLowerCase())
      .concat(readFileSync(scriptPath, "utf8").toLowerCase())
      .join("\n");
    const forbiddenFragments = [
      "from \"pg\"",
      "require(\"pg\")",
      "process.env.database_url",
      "process.env.test_database_url",
      "process.env[\"database_url\"]",
      "process.env[\"test_database_url\"]",
      "scripts/db",
      "web/db",
      "db:migrate",
      "db:verify",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
      "mockserviceworker",
      "msw",
      "fetch(",
      "axios",
      "tesseract",
      "azure",
      "textract",
      "sharp",
      "exif",
      "hungarian",
      "munkres",
      "linear-sum-assignment",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
    expect(sourceText).toContain("requiresimporterrejectdryrunasseedpayload");
    expect(sourceText).toContain("dryruncanbecomeseedpayload");
  });
});
