import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-corpus-match-rate-gate-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt corpus match-rate gate report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("keeps the gate blocked when the corpus is below majority match rate", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", corpusReport());

      const result = runCli(["--corpus", corpusPath, "--minimum-match-rate", "0.6"]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_corpus_match_rate_gate_report",
        status: "blocked_below_majority_match_rate",
        counts: {
          accepted_parsed_rows: 42,
          customer_facing_cheaper_rows: 4,
          matched_but_not_cheaper_rows: 5,
          rows_counted_as_matched: 9,
          rows_counted_as_truly_unmatched: 33,
          minimum_match_rate_percent: 60,
        },
        metrics: {
          customer_facing_cheaper_rate_percent: 9.52,
          match_rate_percent: 21.43,
          true_unmatched_rate_percent: 78.57,
        },
        blockers: expect.arrayContaining(["receipt_corpus_majority_match_rate_not_met"]),
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableBroadFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayUseAsProductTruth: false,
          mayWriteDb: false,
        },
      });
    });

    it("can report a diagnostic pass without promoting runtime or live-proof gates", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          matchedProductCount: 20,
          unmatchedProductCount: 22,
          unmatchedReasonCounts: {
            matched_source_not_cheaper: 6,
            no_seed_source_match: 16,
          },
        }),
      );

      const result = runCli(["--corpus", corpusPath, "--minimum-match-rate", "0.6"]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "diagnostic_majority_match_rate_met",
        counts: {
          accepted_parsed_rows: 42,
          customer_facing_cheaper_rows: 20,
          matched_but_not_cheaper_rows: 6,
          rows_counted_as_matched: 26,
        },
        metrics: {
          match_rate_percent: 61.9,
        },
        capability_flags: {
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "match_rate_gate_is_diagnostic_only",
          "live_proof_not_promoted_by_this_report",
        ]),
      );
      expect(report.blockers).not.toContain("receipt_corpus_majority_match_rate_not_met");
    });

    it("fails closed when no parsed product rows are accepted", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          matchedProductCount: 0,
          parsedRows: 0,
          unmatchedProductCount: 0,
          unmatchedReasonCounts: {},
        }),
      );

      const result = runCli(["--corpus", corpusPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_accepted_parsed_rows",
        counts: {
          accepted_parsed_rows: 0,
          rows_counted_as_matched: 0,
        },
        metrics: {
          match_rate_percent: 0,
        },
        blockers: expect.arrayContaining(["no_accepted_parsed_rows"]),
      });
    });

    it("rejects malformed corpus inputs", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "wrong",
      });

      const result = runCli(["--corpus", corpusPath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Corpus input must be live_ocr_corpus_smoke.");
    });

    it("rejects inconsistent aggregate counts instead of overcounting coverage", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          matchedProductCount: 4,
          parsedRows: 42,
          unmatchedProductCount: 38,
          unmatchedReasonCounts: {
            matched_source_not_cheaper: 39,
          },
        }),
      );

      const result = runCli(["--corpus", corpusPath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Matched-but-not-cheaper reason counts cannot exceed aggregate.unmatched_product_count.",
      );
    });

    it("requires matched plus unmatched rows to equal accepted parsed rows", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(
        tempRoot,
        "corpus.json",
        corpusReport({
          matchedProductCount: 4,
          parsedRows: 42,
          unmatchedProductCount: 30,
          unmatchedReasonCounts: {
            no_seed_source_match: 30,
          },
        }),
      );

      const result = runCli(["--corpus", corpusPath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "aggregate.matched_product_count plus aggregate.unmatched_product_count must equal aggregate.parsed_row_shape.total_rows.",
      );
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-match-rate-gate-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, filename: string, value: unknown) {
  const filePath = path.join(tempRoot, filename);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function corpusReport({
  matchedProductCount = 4,
  parsedRows = 42,
  unmatchedProductCount = 38,
  unmatchedReasonCounts = {
    matched_runtime_candidate_not_cheaper: 1,
    matched_source_not_cheaper: 4,
    missing_code: 3,
    no_seed_source_match: 30,
  },
}: {
  matchedProductCount?: number;
  parsedRows?: number;
  unmatchedProductCount?: number;
  unmatchedReasonCounts?: Record<string, number>;
} = {}) {
  return {
    aggregate: {
      matched_product_count: matchedProductCount,
      parsed_row_shape: {
        total_rows: parsedRows,
      },
      unmatched_product_count: unmatchedProductCount,
      unmatched_reason_counts: unmatchedReasonCounts,
    },
    artifact: "live_ocr_corpus_smoke",
    images_uploaded: 23,
    parsed_rows_included: true,
    status: "test_only_not_evidence",
    total_images_discovered: 23,
  };
}
