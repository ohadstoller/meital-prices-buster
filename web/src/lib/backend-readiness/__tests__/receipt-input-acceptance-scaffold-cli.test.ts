import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { ReceiptInputAcceptanceScaffoldReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const scaffoldPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-acceptance-scaffold.json",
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
const scaffold = JSON.parse(readFileSync(scaffoldPath, "utf8")) as Record<
  string,
  unknown
>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/receipt-input-acceptance-scaffold-report.ts",
);

function parseReport(stdout: string): ReceiptInputAcceptanceScaffoldReport {
  return JSON.parse(stdout) as ReceiptInputAcceptanceScaffoldReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-acceptance-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe(
  "receipt-input acceptance scaffold report CLI",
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
        artifactKind: "db_independent_receipt_input_acceptance_scaffold_report",
        status: "blocked_receipt_input_acceptance_scaffold",
        totals: {
          officialReceiptPlaceholders: 4,
          candidateRows: 4,
          proofChainCandidateSurrogates: 4,
          excludedLocalSurrogates: 1,
          acceptedReceiptInputs: 0,
          localSurrogateReceipts: 5,
          localSurrogatesAcceptedAsEvidence: 0,
        },
        exitPolicy: {
          expectedCurrentState: "blocked_valid_receipt_input_acceptance_scaffold",
          exitCode: 0,
          failureReasons: [],
        },
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("is DB-env independent and supports exact artifact override flags", () => {
      const result = runCli(
        [
          "--scaffold",
          scaffoldPath,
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
        "blocked_receipt_input_acceptance_scaffold",
      );
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("emits semantic invalid JSON with exit one for acceptance promotion", () => {
      const promoted = clone(scaffold);
      const firstRow = (promoted.candidate_rows as Array<Record<string, unknown>>)[0];
      const readiness = firstRow.readiness as Record<string, unknown>;

      readiness.ready_for_ocr_benchmark = true;

      withTempJson("promoted-scaffold.json", promoted, (scaffoldOverride) => {
        const result = runCli(["--scaffold", scaffoldOverride]);

        expect(result.status).toBe(1);
        expect(result.stderr).toBe("");
        expect(parseReport(result.stdout)).toMatchObject({
          status: "invalid_receipt_input_acceptance_scaffold",
          exitPolicy: {
            exitCode: 1,
            failureReasons: expect.arrayContaining([
              "receipt_acceptance_promoted_flag:receipt_shufersal_demo_01.readiness.ready_for_ocr_benchmark",
            ]),
          },
        });
      });
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for argument and bootstrap failures", () => {
      const unsupported = runCli(["--unknown"]);
      const missingValue = runCli(["--scaffold"]);
      const missingFile = runCli([
        "--scaffold",
        "/tmp/not-a-real-receipt-acceptance-scaffold.json",
      ]);

      expect(unsupported.status).toBe(1);
      expect(unsupported.stdout).toBe("");
      expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

      expect(missingValue.status).toBe(1);
      expect(missingValue.stdout).toBe("");
      expect(missingValue.stderr).toContain("Missing value for --scaffold");

      expect(missingFile.status).toBe(1);
      expect(missingFile.stdout).toBe("");
      expect(missingFile.stderr).toContain("ENOENT");
    }, REPORT_CLI_TEST_TIMEOUT_MS);

    it("uses stderr-only exit one for malformed scaffold JSON", () => {
      const tempDir = mkdtempSync(
        path.join(tmpdir(), "receipt-acceptance-cli-bad-json-"),
      );
      const filePath = path.join(tempDir, "bad.json");

      try {
        writeFileSync(filePath, "{", "utf8");
        const result = runCli(["--scaffold", filePath]);

        expect(result.status).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain(
          "Invalid receipt-input acceptance scaffold JSON",
        );
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }, REPORT_CLI_TEST_TIMEOUT_MS);
  },
);
