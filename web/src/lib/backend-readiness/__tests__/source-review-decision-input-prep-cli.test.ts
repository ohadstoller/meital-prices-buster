import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type {
  HumanGoldSetReviewArtifact,
  SourceReviewDecisionInputPrepReport,
} from "../types";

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
const humanReviewPath = path.join(
  repoRoot,
  "docs/data/human-review/mvp-gold-set-review-ohad-20260614.json",
);
const humanReview = JSON.parse(
  readFileSync(humanReviewPath, "utf8"),
) as HumanGoldSetReviewArtifact;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/source-review-decision-input-prep-report.ts",
);

function parseReport(stdout: string): SourceReviewDecisionInputPrepReport {
  return JSON.parse(stdout) as SourceReviewDecisionInputPrepReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "source-review-prep-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "source-review decision input prep CLI",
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
        artifactKind: "db_independent_source_review_decision_input_prep",
        status: "blocked_source_review_decision_input_prep",
        totals: {
          cases: 52,
          preparedSourceReviewInputs: 52,
          pendingSourceReviewDecisions: 52,
          recordedSourceReviewDecisions: 0,
          linkedHumanGoldLabelDecisions: 52,
          promotionAllowed: 0,
        },
        exitPolicy: {
          expectedCurrentState:
            "blocked_valid_source_review_decision_input_prep",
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
          "--human-review",
          humanReviewPath,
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
        "blocked_source_review_decision_input_prep",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for source-review decisions", () => {
      const drifted = clone(humanReview);

      drifted.decisions[0] = {
        ...drifted.decisions[0],
        source_review_decision: "approve_source_evidence",
      } as unknown as HumanGoldSetReviewArtifact["decisions"][number];

      withTempJson("source-review-present.json", drifted, (overridePath) => {
        const result = runCli(["--human-review", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_source_review_decision_input_prep",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              "human_gold_set_review_recorded_source_reviews:1",
            ]),
          },
        });
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--human-review"]);
      const missingFile = runCli([
        "--human-review",
        "/tmp/not-a-real-source-review-prep-human-review.json",
      ]);

      expect(unsupported.status).toBe(1);
      expect(unsupported.stdout).toBe("");
      expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

      expect(missingValue.status).toBe(1);
      expect(missingValue.stdout).toBe("");
      expect(missingValue.stderr).toContain("Missing value for --human-review");

      expect(missingFile.status).toBe(1);
      expect(missingFile.stdout).toBe("");
      expect(missingFile.stderr).toContain("ENOENT");
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for malformed review JSON", () => {
      const tempDir = mkdtempSync(path.join(tmpdir(), "source-review-bad-json-"));
      const filePath = path.join(tempDir, "bad.json");

      try {
        writeFileSync(filePath, "{", "utf8");
        const result = runCli(["--human-review", filePath]);

        expect(result.status).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain("Invalid human gold-set review JSON");
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
