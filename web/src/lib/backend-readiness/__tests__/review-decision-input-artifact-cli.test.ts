import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { ReviewDecisionInputArtifactReport } from "../types";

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
const inputsPath = path.join(
  repoRoot,
  "docs/data/mvp-review-decision-inputs.json",
);
const inputs = JSON.parse(readFileSync(inputsPath, "utf8")) as Record<
  string,
  unknown
>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/review-decision-input-artifact-report.ts",
);

function parseReport(stdout: string): ReviewDecisionInputArtifactReport {
  return JSON.parse(stdout) as ReviewDecisionInputArtifactReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "review-input-artifact-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "review decision input artifact CLI",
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
        artifactKind: "db_independent_review_decision_input_artifact_report",
        status: "blocked_review_decision_input_artifact",
        totals: {
          case_count: 52,
          pending_human_gold_label_inputs: 52,
          pending_source_review_inputs: 52,
          recorded_human_gold_label_inputs: 0,
          recorded_source_review_inputs: 0,
          promotion_allowed: 0,
        },
        exitPolicy: {
          expectedCurrentState: "blocked_valid_review_decision_input_artifact",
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
          "--inputs",
          inputsPath,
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
        "blocked_review_decision_input_artifact",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for filled input rows", () => {
      const promotedInputs = clone(inputs);
      const rows = promotedInputs.rows as Array<Record<string, unknown>>;
      const human = rows[0].human_gold_label_input as Record<string, unknown>;

      human.current_outcome = "approve_gold_label_after_review";

      withTempJson("filled-inputs.json", promotedInputs, (inputsOverride) => {
        const result = runCli(["--inputs", inputsOverride]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_review_decision_input_artifact",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              "human_input_not_pending_empty:GC-P01",
            ]),
          },
        });
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--inputs"]);
      const missingFile = runCli([
        "--inputs",
        "/tmp/not-a-real-review-decision-inputs.json",
      ]);

      expect(unsupported.status).toBe(1);
      expect(unsupported.stdout).toBe("");
      expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

      expect(missingValue.status).toBe(1);
      expect(missingValue.stdout).toBe("");
      expect(missingValue.stderr).toContain("Missing value for --inputs");

      expect(missingFile.status).toBe(1);
      expect(missingFile.stdout).toBe("");
      expect(missingFile.stderr).toContain("ENOENT");
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for malformed inputs JSON", () => {
      const tempDir = mkdtempSync(path.join(tmpdir(), "review-input-bad-json-"));
      const filePath = path.join(tempDir, "bad.json");

      try {
        writeFileSync(filePath, "{", "utf8");
        const result = runCli(["--inputs", filePath]);

        expect(result.status).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain("Invalid review-decision inputs JSON");
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
