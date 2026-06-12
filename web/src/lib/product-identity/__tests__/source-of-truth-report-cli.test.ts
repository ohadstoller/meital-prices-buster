import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { describe, expect, it } from "vitest";

import type {
  StaticCanonicalSeedFixture,
  StaticSourceOfTruthMappingContract,
} from "..";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

interface SourceOfTruthCliReport {
  status: string;
  counts: {
    canonicalProducts: number;
    sourceProductRows: number;
    inactiveBarcodeAliasCandidates: number;
    storePriceRowsExpected: number;
  };
  fixtureReadiness: Record<string, boolean>;
  mappingReadiness: Record<string, boolean>;
  promotionGates: Record<string, string[]>;
  blockedReasons: string[];
  integrityFailures: string[];
  exitPolicy: {
    expectedCurrentState: string;
    exitCode: number;
    failureReasons: string[];
  };
}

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
      "scripts/product-identity/source-of-truth-report.ts",
      ...args,
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env,
    },
  );
}

function parseReport(stdout: string): SourceOfTruthCliReport {
  return JSON.parse(stdout) as SourceOfTruthCliReport;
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
  const tempDir = mkdtempSync(path.join(tmpdir(), "source-of-truth-report-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("source-of-truth report CLI", () => {
  it("emits the current blocked-valid static report with exit zero", () => {
    const result = runCli();

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = parseReport(result.stdout);

    expect(report).toMatchObject({
      status: "blocked_static_fixture_scaffold",
      counts: {
        canonicalProducts: 9,
        sourceProductRows: 18,
        inactiveBarcodeAliasCandidates: 9,
        storePriceRowsExpected: 0,
      },
      integrityFailures: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_static_scaffold",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(Object.values(report.fixtureReadiness)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(Object.values(report.mappingReadiness)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(report.promotionGates).toHaveProperty("runtime_matching");
    expect(report.blockedReasons).toContain("runtime_alias_activation");
  });

  it("is deterministic and does not require database environment variables", () => {
    const env = {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    };
    const first = runCli([], env);
    const second = runCli([], env);

    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    expect(first.stderr).toBe("");
    expect(second.stderr).toBe("");
    expect(parseReport(first.stdout)).toEqual(parseReport(second.stdout));
  }, 20_000);

  it("supports fixture override and rejects invalid fixture shape", () => {
    const fixture = {
      ...cloneFixture(),
      status: "draft_seed_fixture_ready",
    };

    withTempJson("invalid-fixture.json", fixture, (fixturePath) => {
      const result = runCli(["--fixture", fixturePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Unsupported canonical seed fixture status");
    });
  });

  it("supports mapping-contract override and rejects integrity drift", () => {
    const mappingContract = cloneMappingContract();
    mappingContract.validation_summary = {
      ...mappingContract.validation_summary,
      source_product_rows_expected: 15,
    };

    withTempJson("drifted-mapping-contract.json", mappingContract, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("source_product_rows_expected");
    });
  });

  it("exits non-zero when a fixture readiness flag is promoted early", () => {
    const fixture = cloneFixture();
    fixture.readiness = {
      ...fixture.readiness,
      ready_for_runtime_matching: true as false,
    };

    withTempJson("promoted-fixture.json", fixture, (fixturePath) => {
      const result = runCli(["--fixture", fixturePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("ready_for_runtime_matching must be false");
    });
  });

  it("exits non-zero when a mapping readiness flag is promoted early", () => {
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
});
