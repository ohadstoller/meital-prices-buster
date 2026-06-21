import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../test-utils/report-cli";

const runCli = createReportCliRunner("scripts/ocr/receipt-intake-survival-report.ts");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt intake survival report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("reports diagnostic intake survival without promoting matching gates", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", corpusReport());

      const result = runCli(["--corpus", corpusPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_intake_survival_report",
        status: "diagnostic_intake_survival_measured",
        counts: {
          accepted_corpus_rows_from_scan_response: 42,
          images_uploaded: 23,
          normalized_candidate_count_total: 50,
          ocr_attempted_count: 21,
          ocr_line_count_total: 210,
          parsed_line_count_total: 42,
          parsed_rows_blocked_by_quantity_price: 3,
          parsed_rows_with_blocked_receipt_price: 4,
          parsed_rows_with_code: 32,
          parsed_rows_with_comparable_receipt_price: 31,
          parsed_rows_with_receipt_line_total: 34,
          parsed_rows_with_receipt_quantity: 8,
          parsed_rows_with_receipt_unit_price: 5,
          parsed_rows_without_code: 10,
          rejected_row_count_total: 8,
          scans_with_diagnostics: 21,
          scans_with_layout_tokens: 9,
          scans_with_rejected_rows: 6,
          total_images_discovered: 23,
        },
        metrics: {
          normalized_candidates_per_ocr_attempt: 2.38,
          parsed_lines_per_ocr_attempt: 2,
          parsed_to_normalized_candidate_rate_percent: 84,
          receipt_price_comparable_row_rate_percent: 73.81,
          receipt_unit_price_row_rate_percent: 11.9,
          rejected_to_observed_intake_row_rate_percent: 13.79,
        },
        strategy_counts: {
          inline: 12,
          layout_columnar_code_name_row: 30,
          name_only: 8,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableBroadFuzzyMatching: false,
          mayPromoteLiveProof: false,
          mayUseAsMatchingEvidence: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "intake_survival_gate_is_diagnostic_only",
          "ground_truth_row_recall_not_scored",
        ]),
      );
      expect(result.stdout).not.toContain(tempRoot);
    });

    it("fails closed when the corpus predates intake diagnostics", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          includeIntakeDiagnostics: false,
        }),
      );

      const result = runCli(["--corpus", corpusPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_missing_intake_diagnostics",
        counts: {
          normalized_candidate_count_total: 0,
          parsed_line_count_total: 0,
          scans_with_diagnostics: 0,
        },
        metrics: {
          normalized_candidates_per_ocr_attempt: 0,
          parsed_lines_per_ocr_attempt: 0,
          parsed_to_normalized_candidate_rate_percent: null,
          receipt_price_comparable_row_rate_percent: 73.81,
        },
        blockers: expect.arrayContaining(["missing_intake_diagnostics"]),
      });
    });

    it("fails closed when diagnostics exist but no product candidates survive intake", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          intakeDiagnostics: {
            scans_with_diagnostics: 2,
            ocr_line_count_total: 20,
            normalized_candidate_count_total: 0,
            rejected_row_count_total: 5,
            parsed_line_count_total: 0,
            strategy_counts: {},
            layout_counters: {
              pages: 2,
              blocks: 8,
              tokens: 75,
            },
            scans_with_layout_tokens: 2,
            scans_with_rejected_rows: 2,
          },
          parsedRows: 0,
        }),
      );

      const result = runCli(["--corpus", corpusPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_normalized_candidates",
        counts: {
          normalized_candidate_count_total: 0,
          rejected_row_count_total: 5,
        },
        blockers: expect.arrayContaining(["no_normalized_receipt_candidates"]),
      });
    });

    it("rejects malformed diagnostics instead of silently producing evidence", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          intakeDiagnostics: {
            scans_with_diagnostics: 1.5,
          },
        }),
      );

      const result = runCli(["--corpus", corpusPath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "aggregate.intake_diagnostics.scans_with_diagnostics must be a non-negative integer.",
      );
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-intake-survival-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, filename: string, value: unknown) {
  const filePath = path.join(tempRoot, filename);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function corpusReport({
  includeIntakeDiagnostics = true,
  intakeDiagnostics = {
    scans_with_diagnostics: 21,
    ocr_line_count_total: 210,
    normalized_candidate_count_total: 50,
    rejected_row_count_total: 8,
    parsed_line_count_total: 42,
    strategy_counts: {
      inline: 12,
      layout_columnar_code_name_row: 30,
      name_only: 8,
    },
    layout_counters: {
      pages: 21,
      blocks: 60,
      tokens: 1200,
    },
    scans_with_layout_tokens: 9,
    scans_with_rejected_rows: 6,
  } as Record<string, unknown> | undefined,
  parsedRows = 42,
  parsedRowShape,
}: {
  includeIntakeDiagnostics?: boolean;
  intakeDiagnostics?: Record<string, unknown>;
  parsedRows?: number;
  parsedRowShape?: Record<string, unknown>;
} = {}) {
  const resolvedParsedRowShape = parsedRowShape ?? defaultParsedRowShape(parsedRows);

  return {
    aggregate: {
      ...(includeIntakeDiagnostics ? { intake_diagnostics: intakeDiagnostics } : {}),
      ocr_attempted_count: 21,
      parsed_row_shape: {
        total_rows: parsedRows,
        ...resolvedParsedRowShape,
      },
    },
    artifact: "live_ocr_corpus_smoke",
    images_uploaded: 23,
    status: "test_only_not_evidence",
    total_images_discovered: 23,
  };
}

function defaultParsedRowShape(parsedRows: number): Record<string, unknown> {
  if (parsedRows === 0) {
    return {
      rows_with_code: 0,
      rows_without_code: 0,
      rows_with_receipt_line_total: 0,
      rows_with_receipt_quantity: 0,
      rows_with_receipt_unit_price: 0,
      rows_with_comparable_receipt_price: 0,
      rows_with_blocked_receipt_price: 0,
      rows_blocked_by_quantity_price: 0,
    };
  }

  return {
    rows_with_code: 32,
    rows_without_code: 10,
    rows_with_receipt_line_total: 34,
    rows_with_receipt_quantity: 8,
    rows_with_receipt_unit_price: 5,
    rows_with_comparable_receipt_price: 31,
    rows_with_blocked_receipt_price: 4,
    rows_blocked_by_quantity_price: 3,
  };
}
