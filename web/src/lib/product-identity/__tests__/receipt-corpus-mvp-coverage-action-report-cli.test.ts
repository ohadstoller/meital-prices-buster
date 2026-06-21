import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-corpus-mvp-coverage-action-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt corpus MVP coverage action report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("prioritizes current-corpus scorer refresh when the corpus is below majority and fuzzy evidence drifted", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport(),
        offlineFuzzyReport: offlineFuzzyReport({
          inputCounts: {
            candidate_pairs_scored: 239_976,
            parsed_rows: 40,
          },
          scoreBandCounts: {
            blocked: 239_971,
            review_candidate: 1,
            weak_candidate: 4,
          },
        }),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport(),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_corpus_mvp_coverage_action_report",
        artifact_version: "1.0",
        status: "blocked_below_majority_match_rate",
        counts: {
          accepted_parsed_rows: 42,
          current_rows_counted_as_matched: 9,
          current_true_unmatched_rows: 33,
          majority_target_percent: 60,
          majority_target_rows: 26,
          rows_needed_for_majority: 17,
        },
        input_consistency: {
          offline_fuzzy_count_delta_vs_match_rate: -2,
          offline_fuzzy_parsed_rows: 40,
          status: "warning_offline_fuzzy_input_drift",
        },
        potential_unlocks: {
          blocked_name_candidate_pairs: 239_971,
          exact_code_import_candidates: 0,
          source_backed_not_cheaper_rows: 5,
          strong_name_candidate_rows: 0,
          unsupported_name_candidate_rows: 1,
          weak_name_candidate_pairs: 4,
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
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "receipt_corpus_majority_match_rate_not_met",
          "offline_fuzzy_report_input_drift",
          "no_strict_exact_code_import_candidates",
        ]),
      );
      expect(report.next_actions[0]).toMatchObject({
        action: "optimize_or_refresh_current_corpus_name_candidate_scoring",
        priority: 1,
        row_count: 2,
      });
      expect(
        report.next_actions.find(
          (action: { action: string }) =>
            action.action === "rerun_match_rate_gate_and_local_browser_smoke",
        ),
      ).toMatchObject({
        action: "rerun_match_rate_gate_and_local_browser_smoke",
        row_count: 17,
      });
    });

    it("can report a diagnostic majority target pass without moving runtime or live-proof gates", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          rowsCountedAsMatched: 26,
          rowsCountedAsTrulyUnmatched: 16,
          matchRatePercent: 61.9,
        }),
        offlineFuzzyReport: offlineFuzzyReport({
          inputCounts: {
            candidate_pairs_scored: 100,
            parsed_rows: 42,
          },
        }),
        sourceCoverageReport: sourceCoverageReport({
          reviewOnlyStrictSourceCandidates: 2,
        }),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport({
          namePackageCandidateRows: 0,
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "diagnostic_majority_target_met",
        counts: {
          majority_target_rows: 26,
          rows_needed_for_majority: 0,
        },
        input_consistency: {
          status: "aligned",
        },
        capability_flags: {
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).not.toContain("receipt_corpus_majority_match_rate_not_met");
      expect(report.blockers).not.toContain("offline_fuzzy_report_input_drift");
      expect(report.blockers).not.toContain("no_strict_exact_code_import_candidates");
    });

    it("surfaces guardrail-passed unsupported name candidates as runtime-smoke work", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport(),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport({
          namePackageCandidateRows: 3,
        }),
        unsupportedNameCandidateEvaluatorReport: unsupportedNameCandidateEvaluatorReport({
          unsupportedCandidateRows: 3,
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        potential_unlocks: {
          guardrail_passed_unsupported_name_candidate_rows: 3,
          unsupported_name_candidate_rows: 3,
        },
        input_refs: {
          unsupported_name_candidate_evaluator_report_ref:
            "unsupported-name-candidate-evaluator.json",
        },
      });
      expect(report.blockers).toContain(
        "local_ocr_browser_smoke_required_for_guardrail_ready_candidates",
      );
      expect(report.next_actions[0]).toMatchObject({
        action: "run_guardrail_ready_name_candidate_runtime_smoke",
        priority: 1,
        row_count: 3,
      });
      expect(report.next_actions[1]).toMatchObject({
        action: "improve_guarded_name_package_scorer_quality",
        row_count: 1,
      });
    });

    it("uses completed guardrail runtime smoke evidence without counting it as majority coverage", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        guardrailRuntimeSmokeReport: guardrailRuntimeSmokeReport({
          runtimeCandidateMatches: 3,
        }),
        matchRateReport: matchRateReport({
          acceptedParsedRows: 35,
          matchedButNotCheaperRows: 6,
          rowsCountedAsMatched: 10,
          rowsCountedAsTrulyUnmatched: 25,
          matchRatePercent: 28.57,
        }),
        offlineFuzzyReport: offlineFuzzyReport({
          inputCounts: {
            candidate_pairs_scored: 9_570,
            parsed_rows: 35,
          },
          scoreBandCounts: {
            blocked: 9_567,
            review_candidate: 3,
            weak_candidate: 3,
          },
        }),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport({
          namePackageCandidateRows: 3,
        }),
        unsupportedNameCandidateEvaluatorReport: unsupportedNameCandidateEvaluatorReport({
          unsupportedCandidateRows: 3,
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        counts: {
          accepted_parsed_rows: 35,
          current_rows_counted_as_matched: 10,
          rows_needed_for_majority: 11,
        },
        guardrail_runtime_smoke: {
          customer_facing_cheaper_rows: 0,
          runtime_candidate_matches: 3,
          status: "passed_runtime_candidate_smoke",
          smoke_does_not_count_as_corpus_majority_match: true,
        },
        potential_unlocks: {
          guardrail_passed_unsupported_name_candidate_rows: 3,
          guardrail_runtime_smoke_matched_rows: 3,
        },
      });
      expect(report.blockers).toContain("guardrail_runtime_smoke_does_not_count_as_majority");
      expect(report.blockers).not.toContain(
        "local_ocr_browser_smoke_required_for_guardrail_ready_candidates",
      );
      expect(report.next_actions[0]).toMatchObject({
        action: "improve_guarded_name_package_scorer_quality",
        priority: 1,
        row_count: 3,
      });
      expect(report.next_actions.map((action: { action: string }) => action.action)).not.toContain(
        "run_guardrail_ready_name_candidate_runtime_smoke",
      );
    });

    it("omits zero-row scorer and import actions after weak candidates are blocked", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        guardrailRuntimeSmokeReport: guardrailRuntimeSmokeReport({
          runtimeCandidateMatches: 3,
        }),
        matchRateReport: matchRateReport({
          acceptedParsedRows: 35,
          matchedButNotCheaperRows: 6,
          rowsCountedAsMatched: 10,
          rowsCountedAsTrulyUnmatched: 25,
          matchRatePercent: 28.57,
        }),
        offlineFuzzyReport: offlineFuzzyReport({
          inputCounts: {
            candidate_pairs_scored: 9_570,
            parsed_rows: 35,
          },
          scoreBandCounts: {
            blocked: 9_570,
            review_candidate: 3,
          },
        }),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport({
          namePackageCandidateRows: 3,
        }),
        unsupportedNameCandidateEvaluatorReport: unsupportedNameCandidateEvaluatorReport({
          unsupportedCandidateRows: 3,
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.potential_unlocks).toMatchObject({
        exact_code_import_candidates: 0,
        weak_name_candidate_pairs: 0,
      });
      expect(report.next_actions).toEqual([
        expect.objectContaining({
          action: "rerun_match_rate_gate_and_local_browser_smoke",
          priority: 1,
          row_count: 11,
        }),
      ]);
    });

    it("fails closed when any upstream may* capability flag is true", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          capabilityFlags: {
            ...matchRateCapabilityFlags(),
            mayWriteDb: true,
          },
        }),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport(),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "mayWriteDb must be false for MVP coverage action aggregation.",
      );
    });

    it("fails closed when evaluator guardrail case counts are inconsistent", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport(),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport({
          namePackageCandidateRows: 3,
        }),
        unsupportedNameCandidateEvaluatorReport: unsupportedNameCandidateEvaluatorReport({
          guardrailCases: 0,
          negativeGuardrailCases: 0,
          positiveGuardrailCases: 0,
          totalCases: 0,
          unsupportedCandidateRows: 3,
        }),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "positive_guardrail_cases must be positive when unsupported_candidate_rows is positive.",
      );
    });

    it("fails closed when completed runtime smoke exceeds current guardrail-ready rows", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        guardrailRuntimeSmokeReport: guardrailRuntimeSmokeReport({
          runtimeCandidateMatches: 1,
        }),
        matchRateReport: matchRateReport(),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport({
          namePackageCandidateRows: 1,
        }),
        unsupportedNameCandidateEvaluatorReport: {
          ...unsupportedNameCandidateEvaluatorReport({
            unsupportedCandidateRows: 0,
          }),
          status: "blocked_no_unsupported_candidates",
        },
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Guardrail runtime smoke matched rows cannot exceed guardrail-ready unsupported-code rows.",
      );
    });

    it("fails closed when upstream capability flags do not expose explicit may* gates", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          capabilityFlags: {},
        }),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport(),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Input capability_flags must include explicit may* fail-closed flags.",
      );
    });

    it("fails closed when upstream match-rate row counts are inconsistent", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: matchRateReport({
          rowsCountedAsMatched: 9,
          rowsCountedAsTrulyUnmatched: 30,
        }),
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport(),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "rows_counted_as_matched plus rows_counted_as_truly_unmatched must equal accepted_parsed_rows.",
      );
    });

    it("rejects malformed upstream artifacts", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        matchRateReport: { artifact: "wrong" },
        offlineFuzzyReport: offlineFuzzyReport(),
        sourceCoverageReport: sourceCoverageReport(),
        unsupportedNameCandidateReport: unsupportedNameCandidateReport(),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Input must be receipt_corpus_match_rate_gate_report.",
      );
    });
  },
);

interface InputReportPaths {
  guardrailRuntimeSmokeReportPath?: string;
  matchRateReportPath: string;
  offlineFuzzyReportPath: string;
  sourceCoverageReportPath: string;
  unsupportedNameCandidateEvaluatorReportPath?: string;
  unsupportedNameCandidateReportPath: string;
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-mvp-coverage-actions-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeInputReports(
  tempRoot: string,
  reports: {
    guardrailRuntimeSmokeReport?: unknown;
    matchRateReport: unknown;
    offlineFuzzyReport: unknown;
    sourceCoverageReport: unknown;
    unsupportedNameCandidateEvaluatorReport?: unknown;
    unsupportedNameCandidateReport: unknown;
  },
): InputReportPaths {
  const paths: InputReportPaths = {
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
    unsupportedNameCandidateReportPath: writeJson(
      tempRoot,
      "unsupported-name-candidates.json",
      reports.unsupportedNameCandidateReport,
    ),
  };
  if (reports.unsupportedNameCandidateEvaluatorReport) {
    paths.unsupportedNameCandidateEvaluatorReportPath = writeJson(
      tempRoot,
      "unsupported-name-candidate-evaluator.json",
      reports.unsupportedNameCandidateEvaluatorReport,
    );
  }
  if (reports.guardrailRuntimeSmokeReport) {
    paths.guardrailRuntimeSmokeReportPath = writeJson(
      tempRoot,
      "guardrail-runtime-smoke.json",
      reports.guardrailRuntimeSmokeReport,
    );
  }
  return paths;
}

function argsFor(paths: InputReportPaths) {
  const args = [
    "--match-rate-report",
    paths.matchRateReportPath,
    "--offline-fuzzy-report",
    paths.offlineFuzzyReportPath,
    "--source-coverage-report",
    paths.sourceCoverageReportPath,
    "--unsupported-name-candidate-report",
    paths.unsupportedNameCandidateReportPath,
    "--format=json",
  ];
  if (paths.unsupportedNameCandidateEvaluatorReportPath) {
    args.splice(
      args.length - 1,
      0,
      "--unsupported-name-candidate-evaluator-report",
      paths.unsupportedNameCandidateEvaluatorReportPath,
    );
  }
  if (paths.guardrailRuntimeSmokeReportPath) {
    args.splice(
      args.length - 1,
      0,
      "--guardrail-runtime-smoke-report",
      paths.guardrailRuntimeSmokeReportPath,
    );
  }
  return args;
}

function writeJson(tempRoot: string, filename: string, value: unknown) {
  const filePath = path.join(tempRoot, filename);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function matchRateReport({
  acceptedParsedRows = 42,
  capabilityFlags = matchRateCapabilityFlags(),
  matchRatePercent = 21.43,
  matchedButNotCheaperRows = 5,
  rowsCountedAsMatched = 9,
  rowsCountedAsTrulyUnmatched = 33,
}: {
  acceptedParsedRows?: number;
  capabilityFlags?: Record<string, unknown>;
  matchRatePercent?: number;
  matchedButNotCheaperRows?: number;
  rowsCountedAsMatched?: number;
  rowsCountedAsTrulyUnmatched?: number;
} = {}) {
  return {
    artifact: "receipt_corpus_match_rate_gate_report",
    capability_flags: capabilityFlags,
    counts: {
      accepted_parsed_rows: acceptedParsedRows,
      customer_facing_cheaper_rows: 4,
      matched_but_not_cheaper_rows: matchedButNotCheaperRows,
      minimum_match_rate_percent: 60,
      rows_counted_as_matched: rowsCountedAsMatched,
      rows_counted_as_truly_unmatched: rowsCountedAsTrulyUnmatched,
    },
    metrics: {
      match_rate_percent: matchRatePercent,
    },
  };
}

function sourceCoverageReport({
  reviewOnlyStrictSourceCandidates = 0,
}: {
  reviewOnlyStrictSourceCandidates?: number;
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
      no_official_source_rows: 33,
      review_only_strict_source_candidates: reviewOnlyStrictSourceCandidates,
      source_backed_rows: 8,
      source_price_not_cheaper_rows: 5,
      unit_price_evidence_blocked_rows: 0,
    },
  };
}

function offlineFuzzyReport({
  inputCounts = {
    candidate_pairs_scored: 10,
    parsed_rows: 42,
  },
  scoreBandCounts = {
    blocked: 8,
    review_candidate: 1,
    weak_candidate: 1,
  },
}: {
  inputCounts?: {
    candidate_pairs_scored: number;
    parsed_rows: number;
  };
  scoreBandCounts?: Record<string, number>;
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
    hard_gate_counts: {
      token_overlap_too_low: 8,
    },
    input_counts: inputCounts,
    rows_with_review_candidates: 1,
    rows_with_strong_review_candidates: 0,
    score_band_counts: scoreBandCounts,
  };
}

function unsupportedNameCandidateReport({
  namePackageCandidateRows = 1,
}: {
  namePackageCandidateRows?: number;
} = {}) {
  return {
    artifact: "unsupported_code_name_candidate_report",
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts: {
      evaluator_ready_rows: 0,
      name_package_candidate_rows: namePackageCandidateRows,
      unsupported_or_missing_code_rows: 22,
    },
  };
}

function unsupportedNameCandidateEvaluatorReport({
  unsupportedCandidateRows = 1,
  guardrailCases = unsupportedCandidateRows * 4,
  negativeGuardrailCases = unsupportedCandidateRows * 2,
  positiveGuardrailCases = unsupportedCandidateRows * 2,
  totalCases = guardrailCases,
}: {
  unsupportedCandidateRows?: number;
  guardrailCases?: number;
  negativeGuardrailCases?: number;
  positiveGuardrailCases?: number;
  totalCases?: number;
} = {}) {
  return {
    artifact: "unsupported_code_name_candidate_evaluator_report",
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts: {
      guardrail_cases: guardrailCases,
      negative_guardrail_cases: negativeGuardrailCases,
      positive_guardrail_cases: positiveGuardrailCases,
      unsupported_candidate_rows: unsupportedCandidateRows,
    },
    guardrail: {
      status: "guardrail_passed",
      counts: {
        falseNegatives: 0,
        falsePositives: 0,
        totalCases,
        trueNegativeBlocks: negativeGuardrailCases,
        truePositiveMatches: positiveGuardrailCases,
        wrongCanonicalMatches: 0,
      },
    },
    status: "blocked_guardrails_ready_runtime_smoke_required",
  };
}

function guardrailRuntimeSmokeReport({
  runtimeCandidateMatches = 1,
}: {
  runtimeCandidateMatches?: number;
} = {}) {
  return {
    artifact: "guardrail_ready_runtime_candidate_smoke_report",
    artifact_version: "1.0",
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableBroadFuzzyMatching: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayEnableRuntimeCandidateMatchingByDefault: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts: {
      customer_facing_cheaper_rows: 0,
      evaluator_rows: runtimeCandidateMatches,
      runtime_candidate_matches: runtimeCandidateMatches,
      runtime_candidate_unmatched_rows: 0,
    },
    runtime_smoke_contract: {
      explicit_runtime_flags_used: true,
      live_price_comparison_disabled: true,
      smoke_does_not_count_as_corpus_majority_match: true,
    },
    status: "passed_runtime_candidate_smoke",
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
