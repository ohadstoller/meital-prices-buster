import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { BarcodeScopeSuccessorDecisionReport } from "../types";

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
const goldSet = JSON.parse(readFileSync(goldSetPath, "utf8")) as Record<
  string,
  unknown
>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/barcode-scope-successor-decision-report.ts",
);

function parseReport(stdout: string): BarcodeScopeSuccessorDecisionReport {
  return JSON.parse(stdout) as BarcodeScopeSuccessorDecisionReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "barcode-scope-successor-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "barcode scope successor decision CLI",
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
        artifactKind: "db_independent_barcode_scope_successor_decision",
        status: "blocked_barcode_scope_successor_decision",
        totals: {
          barcodeCases: 8,
          keptBlockedCandidateCases: 3,
          requiresMoreEvidenceCases: 3,
          excludedFromMvpLiveProofCases: 2,
          gateClearableCases: 0,
        },
        keptBlockedCandidateCaseIds: ["GC-B01", "GC-B03", "GC-B08"],
        requiresMoreEvidenceCaseIds: ["GC-B02", "GC-B05", "GC-B07"],
        excludedFromMvpLiveProofCaseIds: ["GC-B04", "GC-B06"],
        exitPolicy: {
          expectedCurrentState:
            "blocked_valid_barcode_scope_successor_decision",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("is DB-env independent and supports exact artifact override flags", () => {
      const result = runCli(
        [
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
        ],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).status).toBe(
        "blocked_barcode_scope_successor_decision",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for promoted barcode evidence", () => {
      const promotedSourceEvidence = clone(sourceResolutionEvidence);
      const replacements = promotedSourceEvidence.barcode_replacements as Array<
        Record<string, unknown>
      >;

      replacements[0].live_proof_allowed = true;

      withTempJson("promoted-source.json", promotedSourceEvidence, (sourcePath) => {
        const result = runCli(["--source-resolution-evidence", sourcePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_barcode_scope_successor_decision",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              "barcode_scope_finalization_failure:barcode_blocker_resolution_failure:source_live_proof_promoted:GC-B01",
            ]),
          },
        });
      });

      const promotedGoldSet = clone(goldSet);
      const cases = promotedGoldSet.cases as Array<Record<string, unknown>>;
      const promotedCase = cases.find((goldCase) => goldCase.case_id === "GC-B01");

      if (!promotedCase) {
        throw new Error("Missing GC-B01");
      }

      promotedCase.ready_for_live_proof = true;

      withTempJson("promoted-gold.json", promotedGoldSet, (goldPath) => {
        const result = runCli(["--gold-set", goldPath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toContain(
          "barcode_scope_finalization_failure:barcode_blocker_resolution_failure:gold_set_promoted_flags:GC-B01",
        );
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--source-resolution-evidence"]);
      const missingFile = runCli([
        "--source-resolution-evidence",
        "/tmp/not-a-real-barcode-scope-successor-source-resolution.json",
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

    it("uses stderr-only exit one for malformed artifact JSON", () => {
      const tempDir = mkdtempSync(path.join(tmpdir(), "barcode-scope-bad-json-"));
      const filePath = path.join(tempDir, "bad.json");

      try {
        writeFileSync(filePath, "{", "utf8");
        const result = runCli(["--source-resolution-evidence", filePath]);

        expect(result.status).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain("Invalid source-resolution evidence JSON");
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
