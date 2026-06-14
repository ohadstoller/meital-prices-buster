import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { FalsePositiveEvaluatorTargetContractReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const goldSetPath = path.join(repoRoot, "docs/data/mvp-gold-set.json");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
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
const goldSet = JSON.parse(readFileSync(goldSetPath, "utf8")) as Record<
  string,
  unknown
>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts",
);

function parseReport(stdout: string): FalsePositiveEvaluatorTargetContractReport {
  return JSON.parse(stdout) as FalsePositiveEvaluatorTargetContractReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "false-positive-target-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "false-positive evaluator target contract CLI",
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
        artifactKind: "db_independent_false_positive_evaluator_target_contract",
        status: "blocked_false_positive_evaluator_target_contract",
        totals: {
          cases: 52,
          negativeSafetyCases: 12,
          ambiguousManualReviewCases: 2,
          allowedFalsePositives: 0,
          executedEvaluatorRuns: 0,
          acceptedAutoMatches: 0,
          falsePositiveGateSatisfied: 0,
        },
        exitPolicy: {
          expectedCurrentState:
            "blocked_valid_false_positive_evaluator_target_contract",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("is DB-env independent and supports exact artifact override flags", () => {
      const result = runCli(
        [
          "--gold-set",
          goldSetPath,
          "--fixture",
          fixturePath,
          "--mapping-contract",
          mappingContractPath,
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
        ],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).status).toBe(
        "blocked_false_positive_evaluator_target_contract",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for promoted readiness drift", () => {
      const promotedGoldSet = clone(goldSet);
      const cases = promotedGoldSet.cases as Array<Record<string, unknown>>;

      cases[0].ready_for_evaluator = true;

      withTempJson("promoted-gold-set.json", promotedGoldSet, (goldSetOverride) => {
        const result = runCli(["--gold-set", goldSetOverride]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_false_positive_evaluator_target_contract",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              expect.stringContaining("evaluator_ready_gate_contract_"),
            ]),
          },
        });
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--gold-set"]);
      const missingFile = runCli([
        "--gold-set",
        "/tmp/not-a-real-false-positive-target-gold-set.json",
      ]);

      expect(unsupported.status).toBe(1);
      expect(unsupported.stdout).toBe("");
      expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

      expect(missingValue.status).toBe(1);
      expect(missingValue.stdout).toBe("");
      expect(missingValue.stderr).toContain("Missing value for --gold-set");

      expect(missingFile.status).toBe(1);
      expect(missingFile.stdout).toBe("");
      expect(missingFile.stderr).toContain("ENOENT");
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for malformed artifact JSON", () => {
      const tempDir = mkdtempSync(path.join(tmpdir(), "false-positive-bad-json-"));
      const filePath = path.join(tempDir, "bad.json");

      try {
        writeFileSync(filePath, "{", "utf8");
        const result = runCli(["--gold-set", filePath]);

        expect(result.status).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain("Invalid gold-set JSON");
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
