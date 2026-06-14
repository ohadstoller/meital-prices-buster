import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { ReceiptInputGapHandoffReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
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
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<
  string,
  unknown
>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/receipt-input-gap-handoff-report.ts",
);

function parseReport(stdout: string): ReceiptInputGapHandoffReport {
  return JSON.parse(stdout) as ReceiptInputGapHandoffReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-input-gap-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("receipt-input gap handoff report CLI", { timeout: REPORT_CLI_TEST_TIMEOUT_MS }, () => {
  it("emits deterministic blocked-valid JSON with exit zero", () => {
    const first = runCli();
    const second = runCli();

    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    expect(first.stderr).toBe("");
    expect(second.stderr).toBe("");
    expect(first.stdout).toBe(second.stdout);

    expect(parseReport(first.stdout)).toMatchObject({
      artifactKind: "db_independent_receipt_input_gap_handoff",
      status: "blocked_receipt_input_gap_handoff",
      totals: {
        officialReceiptPlaceholders: 4,
        missingOfficialReceiptInputs: 4,
        acceptedOfficialReceiptInputs: 0,
        localSurrogateReceipts: 5,
      },
      exitPolicy: {
        exitCode: 0,
        failureReasons: [],
      },
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("is DB-env independent and supports exact artifact override flags", () => {
    const result = runCli(
      [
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
      "blocked_receipt_input_gap_handoff",
    );
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("emits semantic invalid JSON with exit one for readiness drift", () => {
    const promotedManifest = clone(manifest);
    const rows = promotedManifest.official_receipt_placeholders as Array<
      Record<string, unknown>
    >;
    rows[0].ready_for_evaluator = true;

    withTempJson("promoted-manifest.json", promotedManifest, (manifestPathOverride) => {
      const result = runCli(["--manifest", manifestPathOverride]);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");
      expect(parseReport(result.stdout)).toMatchObject({
        status: "invalid_receipt_input_gap_handoff",
        exitPolicy: {
          exitCode: 1,
          failureReasons: expect.arrayContaining([
            "receipt_input_contract:official_receipt_input_promotion:evaluatorReadyCount",
          ]),
        },
      });
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("uses stderr-only exit one for argument and bootstrap failures", () => {
    const unsupported = runCli(["--unknown"]);
    const missingValue = runCli(["--manifest"]);
    const missingFile = runCli(["--manifest", "/tmp/not-a-real-receipt-manifest.json"]);

    expect(unsupported.status).toBe(1);
    expect(unsupported.stdout).toBe("");
    expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

    expect(missingValue.status).toBe(1);
    expect(missingValue.stdout).toBe("");
    expect(missingValue.stderr).toContain("Missing value for --manifest");

    expect(missingFile.status).toBe(1);
    expect(missingFile.stdout).toBe("");
    expect(missingFile.stderr).toContain("ENOENT");
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("uses stderr-only exit one for malformed artifact JSON", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-gap-cli-bad-json-"));
    const filePath = path.join(tempDir, "bad.json");

    try {
      writeFileSync(filePath, "{", "utf8");
      const result = runCli(["--manifest", filePath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Invalid receipt-input contract JSON");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, REPORT_CLI_TEST_TIMEOUT_MS);
});
