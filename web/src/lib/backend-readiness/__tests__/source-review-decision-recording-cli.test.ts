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
  SourceReviewDecisionRecordingReport,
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
  "scripts/backend-readiness/source-review-decision-recording-report.ts",
);

function parseReport(stdout: string): SourceReviewDecisionRecordingReport {
  return JSON.parse(stdout) as SourceReviewDecisionRecordingReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "source-review-recording-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "source-review decision recording CLI",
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
        artifactKind: "db_independent_source_review_decision_recording",
        status: "blocked_source_review_decisions_recorded",
        totals: {
          cases: 52,
          recordedSourceReviewDecisions: 52,
          missingSourceReviewDecisions: 0,
          confirmedStaticSourceEvidenceOnly: 13,
          keptMissingSourceBlocker: 22,
          keptBarcodeLiveProofBlocked: 3,
          confirmedNegativeNoAutoMatch: 12,
          keptAmbiguousManualReview: 2,
          promotionAllowed: 0,
        },
        exitPolicy: {
          expectedCurrentState: "blocked_valid_source_review_decisions_recorded",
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
        "blocked_source_review_decisions_recorded",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one when human context is incomplete", () => {
      const drifted = clone(humanReview);

      drifted.decisions.pop();

      withTempJson("missing-human-context.json", drifted, (overridePath) => {
        const result = runCli(["--human-review", overridePath]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout).exitPolicy.failureReasons).toEqual(
          expect.arrayContaining([
            "source_review_prep_failure:source_review_prep_missing_human_context:1",
            "source_review_recording_human_context:51",
          ]),
        );
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--human-review"]);
      const missingFile = runCli([
        "--human-review",
        "/tmp/not-a-real-source-review-recording-human-review.json",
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
  },
);
