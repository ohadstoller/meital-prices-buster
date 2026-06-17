import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { ImportPolicyApprovalArtifactReport } from "../types";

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
const runCli = createReportCliRunner(
  "scripts/backend-readiness/import-policy-approval-artifact-report.ts",
);

function parseReport(stdout: string): ImportPolicyApprovalArtifactReport {
  return JSON.parse(stdout) as ImportPolicyApprovalArtifactReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "import-policy-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "import policy approval artifact CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("emits deterministic blocked-valid JSON with exit zero", () => {
      const first = runCli(["--format=json"]);
      const second = runCli(["--format=json"]);

      expect(first.status).toBe(0);
      expect(second.status).toBe(0);
      expect(first.stderr).toBe("");
      expect(second.stderr).toBe("");
      expect(first.stdout).toBe(second.stdout);

      expect(parseReport(first.stdout)).toMatchObject({
        artifactKind: "db_independent_import_policy_approval_artifact",
        status: "blocked_import_policy_approval_artifact",
        policyDecision: {
          importPolicyShapeRecorded: true,
          strictDbPlanningHandoffAllowed: true,
          dryRunCanBecomeSeedPayload: false,
          executableImportApproved: false,
          importScriptMayReadSeedPayload: false,
          futureSeedCandidateRows: 48,
          inactiveAliasRows: 11,
          storePriceRows: 0,
        },
        downstreamCapabilityFlags: {
          mayConnectToDatabase: false,
          maySeedDb: false,
          mayRunImportScript: false,
          mayUseDryRunAsSeedPayload: false,
          mayActivateAliases: false,
          mayWriteStorePrices: false,
          mayUseApiOrFrontend: false,
        },
        exitPolicy: {
          expectedCurrentState: "blocked_valid_import_policy_approval_artifact",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("supports exact source artifact override flags and format aliases", () => {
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
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("does not require database environment variables", () => {
      const result = runCli([], {
        DATABASE_URL: undefined,
        TEST_DATABASE_URL: undefined,
      });

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).handoffToStrictLane).toMatchObject({
        requiresTestDatabaseUrl: true,
        importExecutionAllowed: false,
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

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
    }, REPORT_CLI_TEST_TIMEOUT_MS);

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
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
