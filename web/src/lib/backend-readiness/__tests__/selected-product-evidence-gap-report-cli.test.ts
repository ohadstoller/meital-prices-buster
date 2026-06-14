import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { SelectedProductEvidenceGapReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const evidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);
const artifact = JSON.parse(readFileSync(evidencePath, "utf8")) as Record<
  string,
  unknown
>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/selected-product-evidence-gap-report.ts",
);

function parseReport(stdout: string): SelectedProductEvidenceGapReport {
  return JSON.parse(stdout) as SelectedProductEvidenceGapReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "selected-gap-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "selected-product evidence gap report CLI",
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
        status: "blocked_selected_product_evidence_gap_report",
        totals: {
          canonicalProducts: 24,
          resolvedProducts: 9,
          partialProducts: 5,
          conflictProducts: 5,
          missingOrInsufficientProducts: 5,
          barcodePartialOneChainCases: 3,
          barcodeUnresolvedOrExcludedCases: 2,
          barcodeGateClearableCases: 0,
        },
        exitPolicy: {
          expectedCurrentState: "blocked_valid_selected_product_evidence_gap_report",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("is DB-env independent and supports exact artifact override flags", () => {
      const result = runCli(
        [
          "--source-resolution-evidence",
          evidencePath,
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
        "blocked_selected_product_evidence_gap_report",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for evidence drift", () => {
      const drifted = clone(artifact);
      const selectedProductCoverage = drifted.selected_product_coverage as Array<
        Record<string, unknown>
      >;

      selectedProductCoverage[0].per_store = [];

      withTempJson("drifted-source-resolution.json", drifted, (overridePath) => {
        const result = runCli(["--source-resolution-evidence", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_selected_product_evidence_gap_report",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              "selected_product_gap_total_drift:acceptedSourceRowsTotal:21",
              "selected_product_gap_store_count:cp_tnuva_milk_3pct_1l",
            ]),
          },
        });
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--source-resolution-evidence"]);
      const missingFile = runCli([
        "--source-resolution-evidence",
        "/tmp/not-a-real-source-resolution-evidence.json",
      ]);

      expect(unsupported.status).toBe(1);
      expect(unsupported.stdout).toBe("");
      expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

      expect(missingValue.status).toBe(1);
      expect(missingValue.stdout).toBe("");
      expect(missingValue.stderr).toContain(
        "Missing value for --source-resolution-evidence",
      );

      expect(missingFile.status).toBe(1);
      expect(missingFile.stdout).toBe("");
      expect(missingFile.stderr).toContain("ENOENT");
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for malformed source-resolution JSON", () => {
      const tempDir = mkdtempSync(path.join(tmpdir(), "selected-gap-bad-json-"));
      const filePath = path.join(tempDir, "bad.json");

      try {
        writeFileSync(filePath, "{", "utf8");
        const result = runCli(["--source-resolution-evidence", filePath]);

        expect(result.status).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain(
          "Invalid selected-product evidence source JSON",
        );
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
