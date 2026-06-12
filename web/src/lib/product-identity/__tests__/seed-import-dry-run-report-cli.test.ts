import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type {
  SeedImportDryRunReport,
  StaticCanonicalSeedFixture,
  StaticSourceOfTruthMappingContract,
} from "..";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

const artifacts = loadStaticSourceOfTruthArtifacts();

function runCli(
  args: string[] = [],
  envOverrides: Record<string, string | undefined> = {},
): SpawnSyncReturns<string> {
  const env = { ...process.env, ...envOverrides };

  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === undefined) {
      delete env[key];
    }
  }

  return spawnSync(
    "pnpm",
    [
      "--silent",
      "exec",
      "tsx",
      "scripts/product-identity/seed-import-dry-run-report.ts",
      ...args,
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env,
    },
  );
}

function parseReport(stdout: string): SeedImportDryRunReport {
  return JSON.parse(stdout) as SeedImportDryRunReport;
}

function cloneFixture(): StaticCanonicalSeedFixture {
  return JSON.parse(JSON.stringify(artifacts.fixture)) as StaticCanonicalSeedFixture;
}

function cloneMappingContract(): StaticSourceOfTruthMappingContract {
  return JSON.parse(
    JSON.stringify(artifacts.mappingContract),
  ) as StaticSourceOfTruthMappingContract;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "seed-import-dry-run-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("seed/import dry-run report CLI", () => {
  it("emits blocked-valid deterministic JSON with exit zero", () => {
    const first = runCli();
    const second = runCli();

    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    expect(first.stderr).toBe("");
    expect(second.stderr).toBe("");

    const firstReport = parseReport(first.stdout);
    const secondReport = parseReport(second.stdout);

    expect(firstReport).toEqual(secondReport);
    expect(firstReport).toMatchObject({
      artifactKind: "db_independent_seed_import_dry_run",
      artifactRole: "policy_resolution_artifact_not_seed_payload",
      status: "blocked_valid_dry_run",
      targetCounts: {
        chains: 2,
        stores: 2,
        canonicalProducts: 9,
        sourceProducts: 18,
        inactiveProductAliases: 9,
        storePrices: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_seed_import_dry_run",
        exitCode: 0,
        failureReasons: [],
      },
    });
  }, 20_000);

  it("does not require database environment variables", () => {
    const result = runCli([], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(parseReport(result.stdout).exitPolicy.exitCode).toBe(0);
  }, 20_000);

  it("keeps unresolved store display fields out of projected store values", () => {
    const result = runCli();
    const report = parseReport(result.stdout);
    const storeGroup = report.targetRowGroups.find(
      (group) => group.targetTable === "stores",
    );

    expect(storeGroup).toBeDefined();

    for (const row of storeGroup?.rows ?? []) {
      expect(row.values).not.toHaveProperty("name");
      expect(row.values).not.toHaveProperty("address");
      expect(row.values).not.toHaveProperty("city");
    }

    expect(
      report.targetColumnPolicies.filter(
        (policy) =>
          policy.targetTable === "stores" &&
          ["name", "address", "city"].includes(policy.targetColumn) &&
          policy.resolutionStatus === "blocked_unresolved",
      ),
    ).toHaveLength(6);
  });

  it("rejects promoted fixture and mapping readiness overrides", () => {
    const fixture = cloneFixture();
    fixture.readiness = {
      ...fixture.readiness,
      ready_for_db_seed: true as false,
    };

    withTempJson("promoted-fixture.json", fixture, (fixturePath) => {
      const result = runCli(["--fixture", fixturePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("ready_for_db_seed must be false");
    });

    const mappingContract = cloneMappingContract();
    mappingContract.readiness = {
      ...mappingContract.readiness,
      ready_for_import_script: true as false,
    };

    withTempJson("promoted-mapping-contract.json", mappingContract, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("ready_for_import_script must be false");
    });
  });

  it("rejects malformed dry-run mapping sections", () => {
    const missingMappings = cloneMappingContract();
    delete (missingMappings as unknown as Record<string, unknown>).table_mappings;

    withTempJson("missing-table-mappings.json", missingMappings, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("table_mappings");
    });

    const missingPrerequisites = cloneMappingContract();
    delete (missingPrerequisites as unknown as Record<string, unknown>)
      .chain_store_prerequisites;

    withTempJson("missing-prerequisites.json", missingPrerequisites, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("chain_store_prerequisites");
    });

    const emptyTargetColumns = cloneMappingContract();
    emptyTargetColumns.table_mappings[0].target_columns = [];

    withTempJson("empty-target-columns.json", emptyTargetColumns, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("target_columns");
    });

    const sourceInputDrift = cloneMappingContract();
    const canonicalMapping = sourceInputDrift.table_mappings.find(
      (mapping) => mapping.table_name === "canonical_products",
    );

    if (!canonicalMapping) {
      throw new Error("Missing canonical_products mapping");
    }

    canonicalMapping.target_columns[0].source_input =
      "source_resolution_evidence.store_resolutions";

    withTempJson("source-input-drift.json", sourceInputDrift, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("does not match row_source");
    });
  });

  it("rejects expected row drift and invalid CLI arguments", () => {
    const mappingContract = cloneMappingContract();
    const storesMapping = mappingContract.table_mappings.find(
      (mapping) => mapping.table_name === "stores",
    );

    if (!storesMapping) {
      throw new Error("Missing stores mapping");
    }

    storesMapping.expected_rows = 3;

    withTempJson("drifted-rows.json", mappingContract, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("stores expected_rows 3");
    });

    const unsupportedFormat = runCli(["--format", "text"]);

    expect(unsupportedFormat.status).not.toBe(0);
    expect(unsupportedFormat.stdout).toBe("");
    expect(unsupportedFormat.stderr).toContain("Unsupported --format value");

    const missingFlagValue = runCli(["--fixture"]);

    expect(missingFlagValue.status).not.toBe(0);
    expect(missingFlagValue.stdout).toBe("");
    expect(missingFlagValue.stderr).toContain("Missing value for --fixture");
  });
});
