import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { ReceiptDemoInputAcceptanceDecisionReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const scaffoldPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-acceptance-scaffold.json",
);
const manifestPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-intake-manifest.json",
);
const surrogatesPath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
const lineFixturesPath = path.join(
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
const scaffold = JSON.parse(
  readFileSync(scaffoldPath, "utf8"),
) as Record<string, unknown>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/receipt-demo-input-acceptance-decision-report.ts",
);

function parseReport(stdout: string): ReceiptDemoInputAcceptanceDecisionReport {
  return JSON.parse(stdout) as ReceiptDemoInputAcceptanceDecisionReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-demo-acceptance-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "receipt demo input acceptance decision CLI",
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
        artifactKind: "db_independent_receipt_demo_input_acceptance_decision",
        status: "blocked_receipt_demo_input_acceptance_decision",
        totals: {
          officialReceiptPlaceholders: 4,
          scaffoldCandidateRows: 4,
          acceptedOfficialReceiptInputs: 0,
          acceptedRealReceiptInputs: 0,
          acceptedManualDemoInputs: 0,
          acceptedMatchingDemoInputs: 0,
          acceptedOcrBenchmarkInputs: 0,
          acceptedEvaluatorInputs: 0,
          acceptedLiveProofInputs: 0,
          fixtureReceiptCount: 5,
          fixtureLineCount: 16,
        },
        exitPolicy: {
          expectedCurrentState:
            "blocked_valid_receipt_demo_input_acceptance_decision",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("supports exact source artifact override flags", () => {
      const result = runCli([
        "--scaffold",
        scaffoldPath,
        "--manifest",
        manifestPath,
        "--surrogates",
        surrogatesPath,
        "--line-fixtures",
        lineFixturesPath,
        "--source-resolution-evidence",
        sourceResolutionEvidencePath,
        "--source-resolution-schema",
        sourceResolutionSchemaPath,
        "--format",
        "json",
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).aggregateReadiness).toMatchObject({
        receiptDemoInputDecisionRecorded: true,
        localFixtureDiagnosticsAvailable: true,
        mayAcceptReceiptEvidence: false,
        mayUseForMatchingDemo: false,
        mayRunOcr: false,
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one when scaffold input drifts", () => {
      const drifted = clone(scaffold);
      const summary = drifted.summary as Record<string, unknown>;
      const readiness = drifted.aggregate_readiness as Record<string, unknown>;

      summary.accepted_manual_demo_inputs = 1;
      readiness.may_generate_manual_demo_lines = true;

      withTempJson("receipt-demo-acceptance-drift.json", drifted, (overridePath) => {
        const result = runCli(["--scaffold", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toEqual(
          expect.arrayContaining([
            "receipt_acceptance_scaffold_status:invalid_receipt_input_acceptance_scaffold",
            "receipt_demo_input_count_drift:acceptedManualDemoInputs:1",
          ]),
        );
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--scaffold"]);
      const missingFile = runCli([
        "--scaffold",
        "/tmp/not-a-real-receipt-demo-acceptance.json",
      ]);

      expect(unsupported.status).toBe(1);
      expect(unsupported.stdout).toBe("");
      expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

      expect(missingValue.status).toBe(1);
      expect(missingValue.stdout).toBe("");
      expect(missingValue.stderr).toContain("Missing value for --scaffold");

      expect(missingFile.status).toBe(1);
      expect(missingFile.stdout).toBe("");
      expect(missingFile.stderr).toContain("ENOENT");
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
