import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildImportReadinessPreflightReport,
  buildImportReadinessPreflightReportFromDryRun,
} from "../import-readiness-preflight-report";
import {
  buildSeedImportDryRunReport,
  type SeedImportDryRunReport,
  type StaticSourceOfTruthArtifacts,
} from "../../product-identity";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const moduleRoot = path.join(repoRoot, "web/src/lib/backend-readiness");
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/import-readiness-preflight-report.ts",
);
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const artifacts = loadStaticSourceOfTruthArtifacts();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function cloneArtifacts(): StaticSourceOfTruthArtifacts {
  return clone(artifacts);
}

function buildDryRun(): SeedImportDryRunReport {
  return buildSeedImportDryRunReport(cloneArtifacts());
}

describe("import readiness preflight report", () => {
  it("emits the current blocked-valid preflight with all import gates false", () => {
    const report = buildImportReadinessPreflightReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_import_readiness_preflight",
      artifactVersion: "1.0",
      status: "blocked_valid_import_readiness_preflight",
      consumedArtifact: {
        artifactKind: "db_independent_seed_import_dry_run",
        artifactVersion: "1.0",
        artifactRole: "policy_resolution_artifact_not_seed_payload",
        expectedCurrentState: "blocked_valid_seed_import_dry_run",
        executable: false,
      },
      aggregateReadiness: {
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
      },
      prerequisiteGates: {
        testDatabaseUrlApproved: false,
        reviewStatusPolicyApproved: false,
        importSnapshotDatePolicyApproved: false,
        aliasActivationPolicyApproved: false,
        sourceResolutionPrerequisitesAccepted: false,
        storePriceImportAvailable: false,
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
      dryRunReadiness: {
        readyForDbSeed: false,
        readyForImportScript: false,
        readyForAliasActivation: false,
        readyForRuntimeMatching: false,
        readyForEvaluator: false,
        readyForLiveProof: false,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_import_readiness_preflight",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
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
      ]),
    );
    expect(
      report.blockedTargets.find((target) => target.targetTable === "store_prices"),
    ).toMatchObject({
      expectedRows: 0,
      actualRows: 0,
    });
  });

  it("is deterministic and supports exact source artifact path overrides", () => {
    const first = buildImportReadinessPreflightReport();
    const second = buildImportReadinessPreflightReport();
    const overridden = buildImportReadinessPreflightReport({
      fixturePath,
      mappingContractPath,
    });

    expect(first).toEqual(second);
    expect(overridden).toEqual(first);
  });

  it("invalidates dry-run artifact and readiness promotion drift", () => {
    const promoted = buildDryRun();
    const mutable = promoted as unknown as {
      artifactRole: string;
      executable: boolean;
      mayConnectToDatabase: boolean;
      maySeedDb: boolean;
      mayRunImportScript: boolean;
      readiness: { readyForDbSeed: boolean; readyForImportScript: boolean };
      exitPolicy: {
        expectedCurrentState: string;
        exitCode: 0 | 1;
        failureReasons: string[];
      };
    };

    mutable.artifactRole = "seed_payload";
    mutable.executable = true;
    mutable.mayConnectToDatabase = true;
    mutable.maySeedDb = true;
    mutable.mayRunImportScript = true;
    mutable.readiness.readyForDbSeed = true;
    mutable.readiness.readyForImportScript = true;
    mutable.exitPolicy.expectedCurrentState = "ready_to_seed";
    mutable.exitPolicy.exitCode = 1;
    mutable.exitPolicy.failureReasons = ["synthetic dry-run failure"];

    const report = buildImportReadinessPreflightReportFromDryRun(promoted);

    expect(report.status).toBe("invalid_import_readiness_preflight");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "dry_run_artifact_role:seed_payload",
        "dry_run_executable:true",
        "promoted_flag:dryRun.executable",
        "promoted_flag:dryRun.mayConnectToDatabase",
        "promoted_flag:dryRun.maySeedDb",
        "promoted_flag:dryRun.mayRunImportScript",
        "promoted_flag:dryRun.readiness.readyForDbSeed",
        "promoted_flag:dryRun.readiness.readyForImportScript",
        "dry_run_exit_policy_expected_state:ready_to_seed",
        "dry_run_exit_policy_exit_code:1",
        "dry_run_exit_policy_failure:synthetic dry-run failure",
      ]),
    );
  });

  it("invalidates preflight gate promotion, target-count drift, and missing store-price blocker", () => {
    const dryRun = buildDryRun();
    const mutable = dryRun as unknown as {
      targetCounts: Record<string, number>;
      blockedTargets: SeedImportDryRunReport["blockedTargets"];
    };

    mutable.targetCounts = { ...mutable.targetCounts, storePrices: 1 };
    mutable.blockedTargets = mutable.blockedTargets.filter(
      (target) => target.targetTable !== "store_prices",
    );

    const report = buildImportReadinessPreflightReportFromDryRun(dryRun, {
      aggregateReadiness: {
        mayReadSeedPayload: true as false,
        mayUseDryRunAsSeedPayload: true as false,
      },
      prerequisiteGates: {
        testDatabaseUrlApproved: true as false,
        storePriceImportAvailable: true as false,
      },
    });

    expect(report.status).toBe("invalid_import_readiness_preflight");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "promoted_flag:importReadinessPreflight.aggregateReadiness.mayReadSeedPayload",
        "promoted_flag:importReadinessPreflight.aggregateReadiness.mayUseDryRunAsSeedPayload",
        "promoted_flag:importReadinessPreflight.prerequisiteGates.testDatabaseUrlApproved",
        "promoted_flag:importReadinessPreflight.prerequisiteGates.storePriceImportAvailable",
        "target_count:storePrices:1",
        "blocked_target:store_prices_missing",
      ]),
    );
  });

  it("turns dry-run invalid fixture state into semantic invalid JSON", () => {
    const activeAlias = cloneArtifacts();
    activeAlias.fixture.barcode_alias_candidates[0].runtime_active = true as false;
    const dryRun = buildSeedImportDryRunReport(activeAlias);
    const report = buildImportReadinessPreflightReportFromDryRun(dryRun);

    expect(dryRun.status).toBe("invalid_fixture");
    expect(report.status).toBe("invalid_import_readiness_preflight");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining(["dry_run_status:invalid_fixture"]),
    );
    expect(
      report.invalidReasons.some((reason) =>
        reason.startsWith("dry_run_integrity:"),
      ),
    ).toBe(true);
  });

  it("does not import DB, OCR provider, API, frontend, network, or matching implementation surfaces", () => {
    const sourceText = [
      "types.ts",
      "import-readiness-preflight-report.ts",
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
    expect(sourceText).toContain("mayusedryrunasseedpayload");
    expect(sourceText).toContain("mayreadseedpayload");
  });
});
