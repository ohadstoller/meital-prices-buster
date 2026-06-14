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
  HumanGoldSetReviewIntakeReport,
} from "../types";

const repoRoot = path.join(process.cwd(), "..");
const goldSetPath = path.join(repoRoot, "docs/data/mvp-gold-set.json");
const reviewPath = path.join(
  repoRoot,
  "docs/data/human-review/mvp-gold-set-review-ohad-20260614.json",
);
const runCli = createReportCliRunner(
  "scripts/backend-readiness/human-gold-set-review-intake-report.ts",
);
const review = JSON.parse(
  readFileSync(reviewPath, "utf8"),
) as HumanGoldSetReviewArtifact;

function parseReport(stdout: string): HumanGoldSetReviewIntakeReport {
  return JSON.parse(stdout) as HumanGoldSetReviewIntakeReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "human-gold-review-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "human gold-set review intake CLI",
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
        artifactKind: "db_independent_human_gold_set_review_intake",
        status: "blocked_human_gold_set_review_intake",
        totals: {
          goldSetCases: 52,
          humanReviewDecisions: 52,
          recordedHumanGoldLabelDecisions: 52,
          recordedSourceReviewDecisions: 0,
          positiveAliasApproved: 30,
          barcodePositiveApprovedKeepBlocked: 8,
          negativeNearMissConfirmedNoAutoMatch: 12,
          ambiguousKeptReviewRequired: 2,
          promotionAllowed: 0,
        },
        exitPolicy: {
          expectedCurrentState: "blocked_valid_human_gold_set_review_intake",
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
          "--human-review",
          reviewPath,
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
        "blocked_human_gold_set_review_intake",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for source-review decisions", () => {
      const drifted = clone(review);

      drifted.decisions[0] = {
        ...drifted.decisions[0],
        source_review_decision: "approve_source_evidence",
      } as unknown as HumanGoldSetReviewArtifact["decisions"][number];

      withTempJson("source-review-present.json", drifted, (overridePath) => {
        const result = runCli(["--human-review", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_human_gold_set_review_intake",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              "human_review_source_review_decision_not_null:0",
              "human_review_recorded_source_review_decisions:1",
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
        "/tmp/not-a-real-human-gold-review.json",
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
      const tempDir = mkdtempSync(path.join(tmpdir(), "human-review-bad-json-"));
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
