import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { ImportReadinessPreflightReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as Record<
  string,
  unknown
>;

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
    path.join(process.cwd(), "node_modules/.bin/tsx"),
    ["scripts/backend-readiness/import-readiness-preflight-report.ts", ...args],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env,
    },
  );
}

function parseReport(stdout: string): ImportReadinessPreflightReport {
  return JSON.parse(stdout) as ImportReadinessPreflightReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "import-preflight-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("import readiness preflight report CLI", () => {
  it("emits the current blocked-valid preflight as JSON with exit zero", () => {
    const result = runCli(["--format=json"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = parseReport(result.stdout);

    expect(report).toMatchObject({
      status: "blocked_valid_import_readiness_preflight",
      aggregateReadiness: {
        mayConnectToDatabase: false,
        maySeedDb: false,
        mayRunImportScript: false,
        mayReadSeedPayload: false,
        mayUseDryRunAsSeedPayload: false,
      },
      prerequisiteGates: {
        testDatabaseUrlApproved: false,
        reviewStatusPolicyApproved: false,
        importSnapshotDatePolicyApproved: false,
        aliasActivationPolicyApproved: false,
        sourceResolutionPrerequisitesAccepted: false,
        storePriceImportAvailable: false,
      },
      targetCounts: {
        chains: 2,
        stores: 2,
        canonicalProducts: 9,
        sourceProducts: 18,
        inactiveProductAliases: 9,
        storePrices: 0,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_import_readiness_preflight",
        exitCode: 0,
        failureReasons: [],
      },
    });
  }, 10_000);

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
    expect(first.stdout).toBe(second.stdout);
    expect(parseReport(first.stdout)).toEqual(parseReport(second.stdout));
  }, 10_000);

  it("supports exact artifact override flags and format aliases", () => {
    const equalsStyle = runCli([
      "--format=json",
      "--fixture",
      fixturePath,
      "--mapping-contract",
      mappingContractPath,
    ]);
    const splitStyle = runCli([
      "--format",
      "json",
      "--fixture",
      fixturePath,
      "--mapping-contract",
      mappingContractPath,
    ]);

    expect(equalsStyle.status).toBe(0);
    expect(splitStyle.status).toBe(0);
    expect(equalsStyle.stderr).toBe("");
    expect(splitStyle.stderr).toBe("");
    expect(parseReport(equalsStyle.stdout)).toEqual(parseReport(splitStyle.stdout));
  }, 10_000);

  it("uses stderr-only exit one for source artifact integrity failures", () => {
    const promotedFixture = clone(fixture);
    const aliases = promotedFixture.barcode_alias_candidates as Array<
      Record<string, unknown>
    >;
    aliases[0].runtime_active = true;

    withTempJson("promoted-fixture.json", promotedFixture, (fixturePathOverride) => {
      const result = runCli(["--fixture", fixturePathOverride]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Invalid static source-of-truth artifacts");
    });
  }, 10_000);

  it("uses stderr-only exit one for argument and bootstrap failures", () => {
    const unsupported = runCli(["--unknown"]);
    const unsupportedFormat = runCli(["--format", "yaml"]);
    const missingValue = runCli(["--fixture"]);
    const missingFile = runCli(["--fixture", "/tmp/not-a-real-seed-fixture.json"]);

    expect(unsupported.status).toBe(1);
    expect(unsupported.stdout).toBe("");
    expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

    expect(unsupportedFormat.status).toBe(1);
    expect(unsupportedFormat.stdout).toBe("");
    expect(unsupportedFormat.stderr).toContain("Unsupported --format value: yaml");

    expect(missingValue.status).toBe(1);
    expect(missingValue.stdout).toBe("");
    expect(missingValue.stderr).toContain("Missing value for --fixture");

    expect(missingFile.status).toBe(1);
    expect(missingFile.stdout).toBe("");
    expect(missingFile.stderr).toContain("ENOENT");
  }, 10_000);

  it("uses stderr-only exit one for malformed artifact JSON", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "import-preflight-bad-json-"));
    const filePath = path.join(tempDir, "bad.json");

    try {
      writeFileSync(filePath, "{", "utf8");
      const result = runCli(["--fixture", filePath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Invalid source-of-truth JSON");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 10_000);
});
