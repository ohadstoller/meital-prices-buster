import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type {
  BarcodeBlockerResolutionReport,
  GoldSetArtifact,
  SourceResolutionEvidenceArtifact,
} from "..";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../source-resolution-evidence-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const sourceResolutionEvidence = loadSourceResolutionEvidenceArtifact();
const goldSet = loadGoldSetArtifact();
const runCli = createReportCliRunner(
  "scripts/product-identity/barcode-blocker-resolution-report.ts",
);

function parseReport(stdout: string): BarcodeBlockerResolutionReport {
  return JSON.parse(stdout) as BarcodeBlockerResolutionReport;
}

function cloneSourceResolutionEvidence(): SourceResolutionEvidenceArtifact {
  return JSON.parse(
    JSON.stringify(sourceResolutionEvidence),
  ) as SourceResolutionEvidenceArtifact;
}

function cloneGoldSet(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(goldSet)) as GoldSetArtifact;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "barcode-blocker-resolution-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "barcode blocker resolution report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("emits deterministic blocked-valid JSON with exit zero", () => {
      const first = runCli();
      const second = runCli();

      expect(first.status).toBe(0);
      expect(second.status).toBe(0);
      expect(first.stderr).toBe("");
      expect(second.stderr).toBe("");
      expect(first.stdout).toBe(second.stdout);

      expect(parseReport(first.stdout)).toMatchObject({
        status: "blocked_barcode_blocker_resolution",
        totals: {
          barcodeCases: 8,
          resolvedFromAcceptedSourceEvidenceNonLive: 3,
          partiallyResolvedOneChainNonLive: 3,
          unresolvedPlaceholders: 2,
        },
        exitPolicy: {
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("supports exact source, gold, fixture, and mapping override flags", () => {
      const result = runCli([
        "--source-resolution-evidence",
        path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json"),
        "--gold-set",
        path.join(repoRoot, "docs/data/mvp-gold-set.json"),
        "--fixture",
        path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json"),
        "--mapping-contract",
        path.join(
          repoRoot,
          "docs/data/mvp-canonical-seed-import-mapping-contract.json",
        ),
        "--format",
        "json",
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).status).toBe(
        "blocked_barcode_blocker_resolution",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("is DB-env independent", () => {
      const result = runCli([], {
        DATABASE_URL: undefined,
        TEST_DATABASE_URL: undefined,
      });

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout).capabilityFlags.maySeedDb).toBe(false);
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--source-resolution-evidence"]);
      const missingFile = runCli([
        "--source-resolution-evidence",
        "/tmp/not-a-real-source-resolution.json",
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
      const tempDir = mkdtempSync(path.join(tmpdir(), "barcode-blocker-bad-json-"));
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

    it("emits semantic invalid JSON when barcode or gold evidence is promoted", () => {
      const promotedSourceEvidence = cloneSourceResolutionEvidence();
      promotedSourceEvidence.barcode_replacements[0].live_proof_allowed = true as false;

      withTempJson("promoted-source.json", promotedSourceEvidence, (sourcePath) => {
        const result = runCli(["--source-resolution-evidence", sourcePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toContain(
          "source_live_proof_promoted:GC-B01",
        );
      });

      const promotedGoldSet = cloneGoldSet();
      const promotedCase = promotedGoldSet.cases.find(
        (goldCase) => goldCase.case_id === "GC-B01",
      );

      if (!promotedCase) {
        throw new Error("Missing GC-B01 test fixture");
      }

      promotedCase.ready_for_live_proof = true as false;

      withTempJson("promoted-gold.json", promotedGoldSet, (goldPath) => {
        const result = runCli(["--gold-set", goldPath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toContain(
          "gold_set_promoted_flags:GC-B01",
        );
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
