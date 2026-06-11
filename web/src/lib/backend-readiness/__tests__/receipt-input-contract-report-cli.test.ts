import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { ReceiptInputContractReadinessReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const manifestPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-intake-manifest.json",
);
const surrogatesPath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
const receiptLineFixturesPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-line-surrogate-fixtures.json",
);
const sourceResolutionEvidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);
const sourceResolutionSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.schema.json",
);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<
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
    ["scripts/backend-readiness/receipt-input-contract-report.ts", ...args],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env,
    },
  );
}

function parseReport(stdout: string): ReceiptInputContractReadinessReport {
  return JSON.parse(stdout) as ReceiptInputContractReadinessReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-input-contract-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("receipt-input contract readiness report CLI", () => {
  it("emits the current blocked-valid report as JSON with exit zero", () => {
    const result = runCli(["--format=json"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = parseReport(result.stdout);

    expect(report).toMatchObject({
      status: "blocked_receipt_input_contract_readiness",
      aggregateCounts: {
        officialReceiptPlaceholders: 4,
        missingOfficialReceiptInputs: 4,
        surrogateReceipts: 5,
        surrogateLineLevelReceipts: 1,
        surrogateTotalOnlyReceipts: 4,
        lineFixtureReceipts: 5,
        lineFixtureLines: 16,
        sourceResolutionReceiptInputs: 4,
        sourceResolutionMissingReceiptInputs: 4,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_receipt_input_contract_readiness",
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

  it("supports exact artifact override flags", () => {
    const result = runCli([
      "--manifest",
      manifestPath,
      "--surrogates",
      surrogatesPath,
      "--line-fixtures",
      receiptLineFixturesPath,
      "--source-resolution-evidence",
      sourceResolutionEvidencePath,
      "--source-resolution-schema",
      sourceResolutionSchemaPath,
      "--format",
      "json",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(parseReport(result.stdout).status).toBe(
      "blocked_receipt_input_contract_readiness",
    );
  }, 10_000);

  it("emits semantic invalid JSON with exit one for readiness drift", () => {
    const promotedManifest = clone(manifest);
    const placeholders = promotedManifest.official_receipt_placeholders as Array<
      Record<string, unknown>
    >;
    placeholders[0].ready_for_evaluator = true;

    withTempJson("promoted-manifest.json", promotedManifest, (manifestPathOverride) => {
      const result = runCli(["--manifest", manifestPathOverride]);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");

      const report = parseReport(result.stdout);

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "official_receipt_inputs:receipt_shufersal_demo_01.ready_for_evaluator_must_be_false",
          "official_receipt_input_promotion:evaluatorReadyCount",
        ]),
      );
    });
  }, 10_000);

  it("uses stderr-only exit one for argument and bootstrap failures", () => {
    const unsupported = runCli(["--unknown"]);
    const missingValue = runCli(["--manifest"]);
    const missingFile = runCli(["--manifest", "/tmp/not-a-real-receipt-manifest.json"]);

    expect(unsupported.status).toBe(1);
    expect(unsupported.stdout).toBe("");
    expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

    expect(missingValue.status).toBe(1);
    expect(missingValue.stdout).toBe("");
    expect(missingValue.stderr).toContain("Missing value for --manifest");

    expect(missingFile.status).toBe(1);
    expect(missingFile.stdout).toBe("");
    expect(missingFile.stderr).toContain("ENOENT");
  }, 10_000);

  it("uses stderr-only exit one for malformed artifact JSON", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-contract-cli-bad-json-"));
    const filePath = path.join(tempDir, "bad.json");

    try {
      writeFileSync(filePath, "{", "utf8");
      const result = runCli(["--manifest", filePath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Invalid receipt-input contract JSON");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, 10_000);
});
