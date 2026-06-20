import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-corpus-unmatched-cluster-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt corpus unmatched cluster report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("clusters true unmatched rows without counting located but not cheaper rows as blockers", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport(),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_corpus_unmatched_cluster_report",
        artifact_version: "1.0",
        status: "blocked_unmatched_rows_remain",
        counts: {
          accepted_parsed_rows: 8,
          customer_facing_cheaper_rows: 1,
          located_but_not_cheaper_rows: 2,
          rows_counted_as_located: 3,
          true_unmatched_rows: 5,
          majority_target_rows: 5,
          rows_needed_for_majority: 2,
        },
        cluster_counts: {
          exact_global_code_missing_official_source: 1,
          private_or_chain_code_needs_source_context_or_scorer: 2,
          no_code_name_only_needs_parser_or_scorer: 1,
          exact_code_missing_unit_price_evidence: 1,
          already_located_not_cheaper: 2,
        },
        blocker_counts: {
          ambiguous_score_tie: 1,
          missing_category_evidence: 4,
          token_overlap_too_low: 2,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableBroadFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.rows).toHaveLength(5);
      expect(report.located_not_cheaper_rows).toHaveLength(2);
      expect(report.located_not_cheaper_rows.map((row: { receipt_code: string }) => row.receipt_code)).toEqual([
        "7290000000011",
        "9999999",
      ]);
      expect(report.next_actions[0]).toMatchObject({
        action: "expand_official_source_rows_for_global_exact_code_misses",
        row_count: 1,
      });
      expect(report.next_actions[1]).toMatchObject({
        action: "improve_private_code_source_context_and_guarded_name_scorer",
        row_count: 2,
      });
      expect(report.next_actions.at(-1)).toMatchObject({
        action: "rerun_match_rate_gate_and_local_browser_smoke",
        row_count: 2,
      });
    });

    it("reports a diagnostic pass when the majority located-row target is met without moving capability flags", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          customerFacingCheaperRows: 3,
          matchedButNotCheaperRows: 2,
          rowsCountedAsMatched: 5,
          rowsCountedAsTrulyUnmatched: 3,
        }),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport({
          rows: [
            sourceRow({
              decisionStatus: "already_customer_facing_cheaper_evidence",
              parsedName: "שעועית לבנה",
              receiptCode: null,
              rowId: "parsed_row_01",
            }),
            sourceRow({
              decisionStatus: "already_customer_facing_cheaper_evidence",
              parsedName: "מוצר זול נוסף",
              receiptCode: "7290000000101",
              receiptCodeShape: "global_ean13_shape",
              rowId: "parsed_row_05",
            }),
            sourceRow({
              decisionStatus: "already_customer_facing_cheaper_evidence",
              parsedName: "מוצר זול שלישי",
              receiptCode: "7290000000102",
              receiptCodeShape: "global_ean13_shape",
              rowId: "parsed_row_06",
            }),
            sourceRow({
              decisionStatus: "blocked_no_strictly_cheaper_official_price",
              parsedName: "נמצא לא זול",
              receiptCode: "7290000000103",
              receiptCodeShape: "global_ean13_shape",
              rowId: "parsed_row_07",
              unmatchedReason: "matched_source_not_cheaper",
            }),
            sourceRow({
              decisionStatus: "blocked_missing_official_exact_code_source_evidence",
              parsedName: "נמצא לא זול מועמד",
              receiptCode: "1234567",
              receiptCodeShape: "other_numeric_shape",
              rowId: "parsed_row_08",
              unmatchedReason: "matched_runtime_candidate_not_cheaper",
            }),
            sourceRow({
              decisionStatus: "blocked_missing_official_exact_code_source_evidence",
              parsedName: "חסר אחד",
              receiptCode: "7290000000001",
              receiptCodeShape: "global_ean13_shape",
              rowId: "parsed_row_02",
              unmatchedReason: "no_seed_source_match",
            }),
            sourceRow({
              decisionStatus: "blocked_missing_official_exact_code_source_evidence",
              parsedName: "חסר שתיים",
              receiptCode: null,
              receiptCodeShape: "missing_code",
              rowId: "parsed_row_03",
              unmatchedReason: "missing_code",
            }),
            sourceRow({
              decisionStatus: "blocked_missing_official_exact_code_source_evidence",
              parsedName: "חסר שלוש",
              receiptCode: "1234567",
              receiptCodeShape: "other_numeric_shape",
              rowId: "parsed_row_04",
              unmatchedReason: "no_seed_source_match",
            }),
          ],
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "diagnostic_majority_target_met",
        counts: {
          rows_needed_for_majority: 0,
        },
        capability_flags: {
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).not.toContain("receipt_corpus_majority_match_rate_not_met");
    });

    it("keeps source-backed not-cheaper rows out of the missing-source cluster", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          customerFacingCheaperRows: 1,
          matchedButNotCheaperRows: 0,
          rowsCountedAsMatched: 1,
          rowsCountedAsTrulyUnmatched: 1,
        }),
        offlineFuzzyReport: offlineFuzzyReport({ parsedRows: 2, rowCandidates: [] }),
        sourceCoverageReport: sourceCoverageReport({
          rows: [
            sourceRow({
              decisionStatus: "already_customer_facing_cheaper_evidence",
              parsedName: "מוצר זול",
              receiptCode: "7290000000101",
              receiptCodeShape: "global_ean13_shape",
              rowId: "parsed_row_01",
            }),
            sourceRow({
              decisionBlockers: [
                "official_source_price_is_not_strictly_cheaper_than_receipt_unit_price",
              ],
              decisionStatus: "blocked_no_strictly_cheaper_official_price",
              parsedName: "מקור רשמי לא זול",
              receiptCode: "7290000000102",
              receiptCodeShape: "global_ean13_shape",
              rowId: "parsed_row_02",
              unmatchedReason: "no_seed_source_match",
            }),
          ],
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.cluster_counts).toMatchObject({
        exact_global_code_missing_official_source: 0,
        source_backed_not_customer_facing_price_evidence: 1,
      });
      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]).toMatchObject({
        cluster: "source_backed_not_customer_facing_price_evidence",
        decision_status: "blocked_no_strictly_cheaper_official_price",
        receipt_code: "7290000000102",
      });
      expect(report.next_actions[0]).toMatchObject({
        action: "import_source_backed_not_cheaper_rows_for_located_coverage",
        row_count: 1,
      });
    });

    it("fails closed when upstream reports expose any may* capability as true", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          capabilityFlags: {
            ...matchRateCapabilityFlags(),
            mayPromoteLiveProof: true,
          },
        }),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "mayPromoteLiveProof must be false for unmatched cluster aggregation.",
      );
    });

    it("fails closed when source coverage and match-rate counts disagree", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport(),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport({
          rows: [
            sourceRow({
              decisionStatus: "already_customer_facing_cheaper_evidence",
              parsedName: "רק שורה אחת",
              receiptCode: null,
            }),
          ],
        }),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "source coverage row count must equal accepted parsed rows.",
      );
    });
  },
);

interface InputReportPaths {
  matchRateReportPath: string;
  offlineFuzzyReportPath: string;
  sourceCoverageReportPath: string;
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-unmatched-clusters-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeInputReports(
  tempRoot: string,
  reports: {
    matchRateReport: unknown;
    offlineFuzzyReport: unknown;
    sourceCoverageReport: unknown;
  },
): InputReportPaths {
  return {
    matchRateReportPath: writeJson(tempRoot, "match-rate.json", reports.matchRateReport),
    offlineFuzzyReportPath: writeJson(
      tempRoot,
      "offline-fuzzy.json",
      reports.offlineFuzzyReport,
    ),
    sourceCoverageReportPath: writeJson(
      tempRoot,
      "source-coverage.json",
      reports.sourceCoverageReport,
    ),
  };
}

function argsFor(paths: InputReportPaths) {
  return [
    "--match-rate-report",
    paths.matchRateReportPath,
    "--offline-fuzzy-report",
    paths.offlineFuzzyReportPath,
    "--source-coverage-report",
    paths.sourceCoverageReportPath,
    "--format=json",
  ];
}

function writeJson(tempRoot: string, filename: string, value: unknown) {
  const filePath = path.join(tempRoot, filename);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function matchRateReport({
  capabilityFlags = matchRateCapabilityFlags(),
  customerFacingCheaperRows = 1,
  matchedButNotCheaperRows = 2,
  rowsCountedAsMatched = 3,
  rowsCountedAsTrulyUnmatched = 5,
}: {
  capabilityFlags?: Record<string, unknown>;
  customerFacingCheaperRows?: number;
  matchedButNotCheaperRows?: number;
  rowsCountedAsMatched?: number;
  rowsCountedAsTrulyUnmatched?: number;
} = {}) {
  return {
    artifact: "receipt_corpus_match_rate_gate_report",
    capability_flags: capabilityFlags,
    counts: {
      accepted_parsed_rows: rowsCountedAsMatched + rowsCountedAsTrulyUnmatched,
      customer_facing_cheaper_rows: customerFacingCheaperRows,
      matched_but_not_cheaper_rows: matchedButNotCheaperRows,
      minimum_match_rate_percent: 60,
      rows_counted_as_matched: rowsCountedAsMatched,
      rows_counted_as_truly_unmatched: rowsCountedAsTrulyUnmatched,
    },
  };
}

function sourceCoverageReport({
  rows = defaultSourceRows(),
}: {
  rows?: Array<Record<string, unknown>>;
} = {}) {
  return {
    artifact: "receipt_corpus_source_coverage_report",
    capability_flags: {
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    counts: {
      no_official_source_rows: 5,
      review_only_strict_source_candidates: 0,
      source_price_not_cheaper_rows: 2,
      unit_price_evidence_blocked_rows: 1,
    },
    rows,
  };
}

function offlineFuzzyReport({
  parsedRows = 8,
  rowCandidates = defaultOfflineRows(),
}: {
  parsedRows?: number;
  rowCandidates?: Array<Record<string, unknown>>;
} = {}) {
  return {
    artifact: "offline_fuzzy_imported_catalog_report",
    capability_flags: {
      mayActivateAliases: false,
      mayAutoAcceptAliases: false,
      mayEnableFuzzyMatching: false,
      mayMatchRuntime: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    input_counts: {
      parsed_rows: parsedRows,
    },
    row_candidates: rowCandidates,
  };
}

function defaultOfflineRows() {
  return [
      offlineRow({
        code: "7290000000001",
        codeShape: "global_ean13_shape",
        hardGates: ["token_overlap_too_low"],
        parsedName: "גלובלי חסר",
        rowId: "parsed_row_02",
      }),
      offlineRow({
        code: "1234567",
        codeShape: "other_numeric_shape",
        hardGates: ["ambiguous_score_tie"],
        parsedName: "קוד פרטי",
        rowId: "parsed_row_03",
      }),
      offlineRow({
        code: null,
        codeShape: "missing_code",
        hardGates: ["token_overlap_too_low"],
        parsedName: "בלי קוד",
        rowId: "parsed_row_04",
      }),
      offlineRow({
        code: "2222222",
        codeShape: "other_numeric_shape",
        hardGates: [],
        parsedName: "קוד פרטי נוסף",
        rowId: "parsed_row_05",
      }),
    ];
}

function defaultSourceRows() {
  return [
    sourceRow({
      decisionStatus: "already_customer_facing_cheaper_evidence",
      parsedName: "שעועית לבנה",
      receiptCode: null,
      rowId: "parsed_row_01",
    }),
    sourceRow({
      decisionStatus: "blocked_missing_official_exact_code_source_evidence",
      parsedName: "גלובלי חסר",
      receiptCode: "7290000000001",
      receiptCodeShape: "global_ean13_shape",
      rowId: "parsed_row_02",
      unmatchedReason: "no_seed_source_match",
    }),
    sourceRow({
      decisionStatus: "blocked_missing_official_exact_code_source_evidence",
      parsedName: "קוד פרטי",
      receiptCode: "1234567",
      receiptCodeShape: "other_numeric_shape",
      rowId: "parsed_row_03",
      unmatchedReason: "no_seed_source_match",
    }),
    sourceRow({
      decisionStatus: "blocked_missing_official_exact_code_source_evidence",
      parsedName: "בלי קוד",
      receiptCode: null,
      receiptCodeShape: "missing_code",
      rowId: "parsed_row_04",
      unmatchedReason: "missing_code",
    }),
    sourceRow({
      decisionStatus: "blocked_missing_official_exact_code_source_evidence",
      parsedName: "קוד פרטי נוסף",
      receiptCode: "2222222",
      receiptCodeShape: "other_numeric_shape",
      rowId: "parsed_row_05",
      unmatchedReason: "no_seed_source_match",
    }),
    sourceRow({
      decisionStatus: "blocked_missing_official_exact_code_source_evidence",
      parsedName: "יחידה חסרה",
      receiptCode: "7290000000099",
      receiptCodeShape: "global_ean13_shape",
      rowId: "parsed_row_06",
      unmatchedReason: "no_seed_source_match",
      unitPriceBlocked: true,
    }),
    sourceRow({
      decisionStatus: "blocked_no_strictly_cheaper_official_price",
      parsedName: "מחיר לא זול",
      receiptCode: "7290000000011",
      receiptCodeShape: "global_ean13_shape",
      rowId: "parsed_row_07",
      unmatchedReason: "matched_source_not_cheaper",
    }),
    sourceRow({
      decisionStatus: "blocked_missing_official_exact_code_source_evidence",
      parsedName: "מועמד לא זול",
      receiptCode: "9999999",
      receiptCodeShape: "other_numeric_shape",
      rowId: "parsed_row_08",
      unmatchedReason: "matched_runtime_candidate_not_cheaper",
    }),
  ];
}

function sourceRow({
  decisionBlockers,
  decisionStatus,
  parsedName,
  receiptCode,
  receiptCodeShape = receiptCode ? "other_numeric_shape" : null,
  receiptId = "ignored_local_receipt_001",
  rowId = "parsed_row_01",
  unmatchedReason = null,
  unitPriceBlocked = false,
}: {
  decisionBlockers?: string[];
  decisionStatus: string;
  parsedName: string;
  receiptCode: string | null;
  receiptCodeShape?: string | null;
  receiptId?: string;
  rowId?: string;
  unmatchedReason?: string | null;
  unitPriceBlocked?: boolean;
}) {
  return {
    decision: {
      blockers:
        decisionBlockers ?? (unitPriceBlocked ? ["missing_receipt_unit_price_evidence"] : []),
      next_action: "keep_unmatched_or_filtered",
      status: decisionStatus,
    },
    parsed_name: parsedName,
    receipt_code: receiptCode,
    receipt_code_shape: receiptCodeShape,
    receipt_id: receiptId,
    receipt_line_total: 10,
    receipt_quantity: unitPriceBlocked ? null : 1,
    receipt_unit_price: unitPriceBlocked ? null : 10,
    row_id: rowId,
    unmatched_reason: unmatchedReason,
  };
}

function offlineRow({
  code,
  codeShape,
  hardGates,
  parsedName,
  receiptId = "ignored_local_receipt_001",
  rowId,
}: {
  code: string | null;
  codeShape: string;
  hardGates: string[];
  parsedName: string;
  receiptId?: string;
  rowId: string;
}) {
  const rowKey = `${receiptId}:${rowId}:${code ?? "no_code"}`;
  return {
    chain_code: null,
    chain_key: null,
    code,
    code_shape: codeShape,
    line_total: 10,
    normalized_name: parsedName,
    parsed_name: parsedName,
    receipt_id: receiptId,
    row_id: rowId,
    row_key: rowKey,
    source_context_status: null,
    store_ref: null,
    top_candidates: [
      {
        barcode_aliases: ["7290000000000"],
        blockers: [
          "offline_scoring_only_not_runtime_match",
          "not_auto_accept_allowed",
          "missing_category_evidence",
          ...hardGates,
        ],
        canonical_key: "cp_example",
        canonical_name: "מועמד לדוגמה",
        current_price_count: 2,
        hard_gates: hardGates,
        score: 0.4,
        score_band: hardGates.length > 0 ? "blocked" : "weak_candidate",
        source_row_count: 2,
      },
    ],
  };
}

function matchRateCapabilityFlags() {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableBroadFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayUseAsProductTruth: false,
    mayWriteDb: false,
  };
}
