import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { BarcodeBlockerMvpScopeDecisionReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const sourceResolutionEvidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);
const goldSetPath = path.join(repoRoot, "docs/data/mvp-gold-set.json");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const sourceResolutionEvidence = JSON.parse(
  readFileSync(sourceResolutionEvidencePath, "utf8"),
) as Record<string, unknown>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/barcode-blocker-mvp-scope-decision-report.ts",
);

function parseReport(stdout: string): BarcodeBlockerMvpScopeDecisionReport {
  return JSON.parse(stdout) as BarcodeBlockerMvpScopeDecisionReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "barcode-mvp-scope-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "barcode blocker MVP scope decision CLI",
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
        artifactKind: "db_independent_barcode_blocker_mvp_scope_decision",
        status: "blocked_barcode_blocker_mvp_scope_decision",
        totals: {
          barcodeCases: 8,
          blockedCandidateCases: 3,
          partialOneChainExcludedCases: 3,
          unresolvedExcludedCases: 2,
          excludedFromCurrentMvpLiveProofCases: 5,
          mvpLiveProofIncludedCases: 0,
          gateClearableCases: 0,
          aliasActivationReady: 0,
          runtimeMatchReady: 0,
          evaluatorReady: 0,
          liveProofReady: 0,
        },
        blockedCandidateCaseIds: ["GC-B01", "GC-B03", "GC-B08"],
        partialOneChainExcludedCaseIds: ["GC-B02", "GC-B05", "GC-B07"],
        unresolvedExcludedCaseIds: ["GC-B04", "GC-B06"],
        exitPolicy: {
          expectedCurrentState: "blocked_valid_barcode_blocker_mvp_scope_decision",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("supports exact source artifact override flags", () => {
      const result = runCli([
        "--source-resolution-evidence",
        sourceResolutionEvidencePath,
        "--gold-set",
        goldSetPath,
        "--fixture",
        fixturePath,
        "--mapping-contract",
        mappingContractPath,
        "--format",
        "json",
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).aggregateReadiness).toMatchObject({
        barcodeMvpScopeRecorded: true,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayPromoteLiveProof: false,
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one when source evidence drifts", () => {
      const drifted = clone(sourceResolutionEvidence);
      const replacements = drifted.barcode_replacements as Array<
        Record<string, unknown>
      >;

      replacements.pop();

      withTempJson("barcode-mvp-scope-drift.json", drifted, (overridePath) => {
        const result = runCli(["--source-resolution-evidence", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toEqual(
          expect.arrayContaining([
            "barcode_scope_successor_status:invalid_barcode_scope_successor_decision",
            "barcode_mvp_scope_case_count_drift:7",
          ]),
        );
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--source-resolution-evidence"]);
      const missingFile = runCli([
        "--source-resolution-evidence",
        "/tmp/not-a-real-barcode-mvp-scope-evidence.json",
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
