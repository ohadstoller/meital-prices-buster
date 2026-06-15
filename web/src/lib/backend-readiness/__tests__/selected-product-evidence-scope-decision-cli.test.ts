import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { SelectedProductEvidenceScopeDecisionReport } from "../types";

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
  "scripts/backend-readiness/selected-product-evidence-scope-decision-report.ts",
);

function parseReport(stdout: string): SelectedProductEvidenceScopeDecisionReport {
  return JSON.parse(stdout) as SelectedProductEvidenceScopeDecisionReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "selected-scope-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "selected-product evidence scope decision CLI",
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
        artifactKind: "db_independent_selected_product_evidence_scope_decision",
        status: "blocked_selected_product_evidence_scope_decision",
        totals: {
          canonicalProducts: 24,
          staticCandidateOnlyProducts: 9,
          oneChainGapBlockedProducts: 5,
          conflictBlockedProducts: 5,
          missingOrInsufficientBlockedProducts: 5,
          unresolvedOrBlockedProducts: 15,
          acceptedSourceRowsRetained: 23,
          evaluatorReadyProducts: 0,
          importReadyProducts: 0,
          runtimeReadyProducts: 0,
          liveProofReadyProducts: 0,
        },
        exitPolicy: {
          expectedCurrentState:
            "blocked_valid_selected_product_evidence_scope_decision",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("supports exact source-resolution evidence override path", () => {
      const result = runCli([
        "--source-resolution-evidence",
        evidencePath,
        "--format",
        "json",
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).aggregateReadiness).toMatchObject({
        selectedProductScopeRecorded: true,
        maySeedDb: false,
        mayRunImport: false,
        mayUseApiOrFrontend: false,
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one when selected-product scope drifts", () => {
      const drifted = clone(artifact);
      const selectedProductCoverage = drifted.selected_product_coverage as Array<
        Record<string, unknown>
      >;

      selectedProductCoverage.pop();

      withTempJson("selected-scope-drift.json", drifted, (overridePath) => {
        const result = runCli(["--source-resolution-evidence", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toEqual(
          expect.arrayContaining([
            "selected_product_gap_status:invalid_selected_product_evidence_gap_report",
            "selected_product_scope_total_drift:canonicalProducts:23",
          ]),
        );
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--source-resolution-evidence"]);
      const missingFile = runCli([
        "--source-resolution-evidence",
        "/tmp/not-a-real-selected-product-scope-evidence.json",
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
  },
);
