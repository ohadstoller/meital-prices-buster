import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { describe, expect, it } from "vitest";

import type { GoldSetArtifact, StaticCanonicalSeedFixture } from "..";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

interface GoldSetCoverageCliReport {
  status: string;
  totals: {
    cases: number;
    positiveAndBarcodeCases: number;
    negativeAndAmbiguousCases: number;
    coveredStaticPositives: number;
    missingStaticCanonical: number;
    missingResolvedBarcode: number;
    missingInactiveBarcodeAlias: number;
    barcodeLiveProofBlocked: number;
    safeUnmatchedNegative: number;
    safeReviewOnlyAmbiguous: number;
    invalidGoldCaseContracts: number;
    runtimeEvaluatorReady: number;
    liveProofReady: number;
    autoAcceptAllowed: number;
  };
  caseCoverage: Array<{
    caseId: string;
    status: string;
    resolvedBarcode: string | null;
  }>;
  mayEvaluateRuntime: boolean;
  mayActivateAliases: boolean;
  mayPromoteLiveProof: boolean;
  mayAutoAccept: boolean;
  exitPolicy: {
    expectedCurrentState: string;
    exitCode: number;
    failureReasons: string[];
  };
}

const goldSet = loadGoldSetArtifact();
const sourceTruthArtifacts = loadStaticSourceOfTruthArtifacts();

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
    "pnpm",
    [
      "--silent",
      "exec",
      "tsx",
      "scripts/product-identity/gold-set-coverage-report.ts",
      ...args,
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env,
    },
  );
}

function parseReport(stdout: string): GoldSetCoverageCliReport {
  return JSON.parse(stdout) as GoldSetCoverageCliReport;
}

function cloneGoldSet(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(goldSet)) as GoldSetArtifact;
}

function cloneFixture(): StaticCanonicalSeedFixture {
  return JSON.parse(
    JSON.stringify(sourceTruthArtifacts.fixture),
  ) as StaticCanonicalSeedFixture;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "gold-set-coverage-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("gold-set coverage report CLI", () => {
  it("emits the current blocked-valid static coverage report with exit zero", () => {
    const result = runCli();

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = parseReport(result.stdout);

    expect(report).toMatchObject({
      status: "blocked_static_gold_set_coverage",
      totals: {
        cases: 52,
        positiveAndBarcodeCases: 38,
        negativeAndAmbiguousCases: 14,
        coveredStaticPositives: 13,
        missingStaticCanonical: 22,
        missingResolvedBarcode: 0,
        missingInactiveBarcodeAlias: 0,
        barcodeLiveProofBlocked: 3,
        safeUnmatchedNegative: 12,
        safeReviewOnlyAmbiguous: 2,
        invalidGoldCaseContracts: 0,
        runtimeEvaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
      },
      mayEvaluateRuntime: false,
      mayActivateAliases: false,
      mayPromoteLiveProof: false,
      mayAutoAccept: false,
      exitPolicy: {
        expectedCurrentState: "blocked_valid_static_gold_coverage",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.caseCoverage).toHaveLength(52);
  });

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
    expect(parseReport(first.stdout)).toEqual(parseReport(second.stdout));
  }, 20_000);

  it("supports gold-set override and rejects invalid gold-set shape", () => {
    const invalidGoldSet = {
      ...cloneGoldSet(),
      status: "reviewed_ready",
    };

    withTempJson("invalid-gold-set.json", invalidGoldSet, (goldSetPath) => {
      const result = runCli(["--gold-set", goldSetPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Unsupported gold-set status");
    });
  });

  it("supports fixture override and rejects invalid source-truth shape", () => {
    const invalidFixture = {
      ...cloneFixture(),
      status: "draft_seed_fixture_ready",
    };

    withTempJson("invalid-fixture.json", invalidFixture, (fixturePath) => {
      const result = runCli(["--fixture", fixturePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Unsupported canonical seed fixture status");
    });
  });

  it("supports mapping-contract override and rejects count drift", () => {
    const mappingContract = {
      ...sourceTruthArtifacts.mappingContract,
      validation_summary: {
        ...sourceTruthArtifacts.mappingContract.validation_summary,
        source_product_rows_expected: 15,
      },
    };

    withTempJson("drifted-mapping-contract.json", mappingContract, (mappingPath) => {
      const result = runCli(["--mapping-contract", mappingPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("source_product_rows_expected");
    });
  });

  it("does not use barcode placeholders when resolved barcode evidence is missing", () => {
    const trapGoldSet = cloneGoldSet();
    trapGoldSet.cases = trapGoldSet.cases.map((goldCase) =>
      goldCase.case_id === "GC-B01" && goldCase.barcode_evidence
        ? {
            ...goldCase,
            source_item_code: "7290004131074",
            barcode_evidence: {
              ...goldCase.barcode_evidence,
              placeholder_source_item_code: "7290004131074",
              resolved_source_item_code: null,
            },
          }
        : goldCase,
    );

    withTempJson("barcode-trap-gold-set.json", trapGoldSet, (goldSetPath) => {
      const result = runCli(["--gold-set", goldSetPath]);

      expect(result.status).toBe(0);
      const report = parseReport(result.stdout);
      const barcode = report.caseCoverage.find((goldCase) => goldCase.caseId === "GC-B01");

      expect(barcode).toMatchObject({
        status: "blocked_missing_resolved_barcode",
        resolvedBarcode: null,
      });
      expect(report.totals.missingResolvedBarcode).toBe(1);
      expect(report.exitPolicy.exitCode).toBe(0);
    });
  });
});
