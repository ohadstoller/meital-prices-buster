import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { GoldSetArtifact } from "../gold-set-evaluator";
import type { GoldSetEvaluatorReadinessReport } from "../gold-set-evaluator-readiness-report";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import {
  loadStaticSourceOfTruthArtifacts,
} from "../source-of-truth-artifact-node";
import type { StaticCanonicalSeedFixture } from "../source-of-truth-evaluator";

const repoRoot = path.join(process.cwd(), "..");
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
      "scripts/product-identity/gold-set-evaluator-readiness-report.ts",
      ...args,
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env,
    },
  );
}

function parseReport(stdout: string): GoldSetEvaluatorReadinessReport {
  return JSON.parse(stdout) as GoldSetEvaluatorReadinessReport;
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
  const tempDir = mkdtempSync(
    path.join(tmpdir(), "gold-set-evaluator-readiness-cli-"),
  );
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("gold-set evaluator-readiness report CLI", () => {
  it("emits the current blocked-valid evaluator-readiness report with exit zero", () => {
    const result = runCli();

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = parseReport(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "db_independent_static_gold_set_evaluator_readiness",
      artifactVersion: "1.0",
      status: "blocked_static_gold_set_evaluator_readiness",
      totals: {
        cases: 52,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
        runtimeMatchReady: 0,
        aliasActivationReady: 0,
        offlineScorerCandidateScoresExecuted: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_static_gold_set_evaluator_readiness",
        exitCode: 0,
        failureReasons: [],
      },
    });
  }, 30_000);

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
  }, 30_000);

  it("supports exact source and gold override flags", () => {
    const result = runCli([
      "--gold-set",
      path.join(repoRoot, "docs/data/mvp-gold-set.json"),
      "--fixture",
      path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json"),
      "--mapping-contract",
      path.join(repoRoot, "docs/data/mvp-canonical-seed-import-mapping-contract.json"),
      "--format",
      "json",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(parseReport(result.stdout).status).toBe(
      "blocked_static_gold_set_evaluator_readiness",
    );
  }, 10_000);

  it("uses stderr-only exit one for argument and bootstrap failures", () => {
    const unsupported = runCli(["--unknown"]);
    const unsupportedFormat = runCli(["--format", "yaml"]);
    const missingValue = runCli(["--gold-set"]);
    const missingFile = runCli(["--gold-set", "/tmp/not-a-real-gold-set.json"]);

    expect(unsupported.status).toBe(1);
    expect(unsupported.stdout).toBe("");
    expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

    expect(unsupportedFormat.status).toBe(1);
    expect(unsupportedFormat.stdout).toBe("");
    expect(unsupportedFormat.stderr).toContain("Unsupported --format value: yaml");

    expect(missingValue.status).toBe(1);
    expect(missingValue.stdout).toBe("");
    expect(missingValue.stderr).toContain("Missing value for --gold-set");

    expect(missingFile.status).toBe(1);
    expect(missingFile.stdout).toBe("");
    expect(missingFile.stderr).toContain("ENOENT");
  }, 60_000);

  it("uses stderr-only exit one for malformed gold-set JSON", () => {
    const tempDir = mkdtempSync(
      path.join(tmpdir(), "gold-set-evaluator-readiness-bad-json-"),
    );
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
  }, 10_000);

  it("emits semantic invalid JSON when the gold-set contract is promoted", () => {
    const promotedGoldSet = cloneGoldSet();
    promotedGoldSet.cases[0] = {
      ...promotedGoldSet.cases[0],
      ready_for_evaluator: true,
    };
    promotedGoldSet.validation_summary = {
      ...promotedGoldSet.validation_summary,
      ready_for_evaluator_count: 1,
    };

    withTempJson("promoted-gold-set.json", promotedGoldSet, (goldSetPath) => {
      const result = runCli(["--gold-set", goldSetPath]);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");

      const report = parseReport(result.stdout);

      expect(report.status).toBe("invalid_static_gold_set_evaluator_readiness");
      expect(report.exitPolicy).toMatchObject({
        exitCode: 1,
        failureReasons: expect.arrayContaining([
          "invalid_gold_set_readiness",
          "invalid_static_gold_set_coverage",
          "invalid_gold_set_review_triage",
          "readiness_counts_promoted",
        ]),
      });
    });
  }, 10_000);

  it("rejects invalid source-truth overrides before emitting JSON", () => {
    const invalidFixture = {
      ...cloneFixture(),
      status: "draft_seed_fixture_ready",
    };

    withTempJson("invalid-fixture.json", invalidFixture, (fixturePath) => {
      const result = runCli(["--fixture", fixturePath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Unsupported canonical seed fixture status");
    });
  }, 10_000);
});
