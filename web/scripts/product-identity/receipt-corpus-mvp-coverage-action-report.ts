import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  guardrailRuntimeSmokeReportPath: string | null;
  matchRateReportPath: string;
  offlineFuzzyReportPath: string;
  sourceCoverageReportPath: string;
  unsupportedNameCandidateEvaluatorReportPath: string | null;
  unsupportedNameCandidateReportPath: string;
}

interface MatchRateReport {
  artifact: "receipt_corpus_match_rate_gate_report";
  capability_flags: Record<string, unknown>;
  counts: {
    accepted_parsed_rows: number;
    customer_facing_cheaper_rows: number;
    matched_but_not_cheaper_rows: number;
    minimum_match_rate_percent: number;
    rows_counted_as_matched: number;
    rows_counted_as_truly_unmatched: number;
  };
  metrics: {
    match_rate_percent: number;
  };
}

interface SourceCoverageReport {
  artifact: "receipt_corpus_source_coverage_report";
  capability_flags: Record<string, unknown>;
  counts: {
    no_official_source_rows: number;
    review_only_strict_source_candidates: number;
    source_backed_rows: number;
    source_price_not_cheaper_rows: number;
    unit_price_evidence_blocked_rows: number;
  };
}

interface OfflineFuzzyReport {
  artifact: "offline_fuzzy_imported_catalog_report";
  capability_flags: Record<string, unknown>;
  hard_gate_counts: Record<string, number>;
  input_counts: {
    parsed_rows: number;
    candidate_pairs_scored: number;
  };
  rows_with_review_candidates: number;
  rows_with_strong_review_candidates: number;
  score_band_counts: Record<string, number>;
}

interface UnsupportedNameCandidateReport {
  artifact: "unsupported_code_name_candidate_report";
  capability_flags: Record<string, unknown>;
  counts: {
    evaluator_ready_rows: number;
    name_package_candidate_rows: number;
    unsupported_or_missing_code_rows: number;
  };
}

interface UnsupportedNameCandidateEvaluatorReport {
  artifact: "unsupported_code_name_candidate_evaluator_report";
  capability_flags: Record<string, unknown>;
  counts: {
    guardrail_cases: number;
    negative_guardrail_cases: number;
    positive_guardrail_cases: number;
    unsupported_candidate_rows: number;
  };
  guardrail: {
    status: string;
    counts: {
      falseNegatives: number;
      falsePositives: number;
      totalCases: number;
      trueNegativeBlocks: number;
      truePositiveMatches: number;
      wrongCanonicalMatches: number;
    };
  };
  status: string;
}

interface GuardrailRuntimeSmokeReport {
  artifact: "guardrail_ready_runtime_candidate_smoke_report";
  capability_flags: Record<string, unknown>;
  counts: {
    customer_facing_cheaper_rows: number;
    evaluator_rows: number;
    runtime_candidate_matches: number;
    runtime_candidate_unmatched_rows: number;
  };
  runtime_smoke_contract: {
    explicit_runtime_flags_used: true;
    live_price_comparison_disabled: true;
    smoke_does_not_count_as_corpus_majority_match: true;
  };
  status: string;
}

interface MvpCoverageActionReport {
  artifact: "receipt_corpus_mvp_coverage_action_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableBroadFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  counts: {
    accepted_parsed_rows: number;
    customer_facing_cheaper_rows: number;
    current_match_rate_percent: number;
    current_matched_but_not_cheaper_rows: number;
    current_true_unmatched_rows: number;
    current_rows_counted_as_matched: number;
    majority_target_percent: number;
    majority_target_rows: number;
    rows_needed_for_majority: number;
  };
  generated_at: string;
  input_consistency: {
    offline_fuzzy_count_delta_vs_match_rate: number;
    offline_fuzzy_parsed_rows: number;
    status: "aligned" | "warning_offline_fuzzy_input_drift";
  };
  input_refs: {
    guardrail_runtime_smoke_report_ref: string | null;
    match_rate_report_ref: string;
    offline_fuzzy_report_ref: string;
    source_coverage_report_ref: string;
    unsupported_name_candidate_evaluator_report_ref: string | null;
    unsupported_name_candidate_report_ref: string;
  };
  guardrail_runtime_smoke: {
    customer_facing_cheaper_rows: number;
    runtime_candidate_matches: number;
    smoke_does_not_count_as_corpus_majority_match: true;
    status: string;
  } | null;
  next_actions: Array<{
    action:
      | "run_guardrail_ready_name_candidate_runtime_smoke"
      | "optimize_or_refresh_current_corpus_name_candidate_scoring"
      | "improve_guarded_name_package_scorer_quality"
      | "expand_official_source_coverage_for_exact_code_misses"
      | "rerun_match_rate_gate_and_local_browser_smoke";
    expected_effect: string;
    priority: 1 | 2 | 3 | 4;
    row_count: number;
  }>;
  potential_unlocks: {
    blocked_name_candidate_pairs: number;
    exact_code_import_candidates: number;
    guardrail_passed_unsupported_name_candidate_rows: number;
    guardrail_runtime_smoke_matched_rows: number;
    source_backed_not_cheaper_rows: number;
    strong_name_candidate_rows: number;
    unsupported_name_candidate_rows: number;
    weak_name_candidate_pairs: number;
  };
  status:
    | "blocked_below_majority_match_rate"
    | "diagnostic_majority_target_met";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_MATCH_RATE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-match-rate-gate-2026-06-20.json",
);
const DEFAULT_SOURCE_COVERAGE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-corpus-source-coverage-after-private-code-guard-2026-06-20.json",
);
const DEFAULT_OFFLINE_FUZZY_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json",
);
const DEFAULT_UNSUPPORTED_NAME_CANDIDATE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/unsupported-code-name-candidates-current-corpus-2026-06-21.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    guardrailRuntimeSmokeReportPath: null,
    matchRateReportPath: DEFAULT_MATCH_RATE_REPORT_PATH,
    offlineFuzzyReportPath: DEFAULT_OFFLINE_FUZZY_REPORT_PATH,
    sourceCoverageReportPath: DEFAULT_SOURCE_COVERAGE_REPORT_PATH,
    unsupportedNameCandidateEvaluatorReportPath: null,
    unsupportedNameCandidateReportPath: DEFAULT_UNSUPPORTED_NAME_CANDIDATE_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--match-rate-report") {
      options.matchRateReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--source-coverage-report") {
      options.sourceCoverageReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--offline-fuzzy-report") {
      options.offlineFuzzyReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--unsupported-name-candidate-report") {
      options.unsupportedNameCandidateReportPath = path.resolve(
        requireNextArg(argv, index, arg),
      );
      index += 1;
      continue;
    }

    if (arg === "--unsupported-name-candidate-evaluator-report") {
      options.unsupportedNameCandidateEvaluatorReportPath = path.resolve(
        requireNextArg(argv, index, arg),
      );
      index += 1;
      continue;
    }

    if (arg === "--guardrail-runtime-smoke-report") {
      options.guardrailRuntimeSmokeReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
        index += 1;
      }
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function run(options: CliOptions): MvpCoverageActionReport {
  const matchRateReport = normalizeMatchRateReport(loadJson(options.matchRateReportPath));
  const sourceCoverageReport = normalizeSourceCoverageReport(
    loadJson(options.sourceCoverageReportPath),
  );
  const offlineFuzzyReport = normalizeOfflineFuzzyReport(loadJson(options.offlineFuzzyReportPath));
  const unsupportedNameCandidateReport = normalizeUnsupportedNameCandidateReport(
    loadJson(options.unsupportedNameCandidateReportPath),
  );
  const unsupportedNameCandidateEvaluatorReport =
    options.unsupportedNameCandidateEvaluatorReportPath === null
      ? null
      : normalizeUnsupportedNameCandidateEvaluatorReport(
          loadJson(options.unsupportedNameCandidateEvaluatorReportPath),
        );
  const guardrailRuntimeSmokeReport =
    options.guardrailRuntimeSmokeReportPath === null
      ? null
      : normalizeGuardrailRuntimeSmokeReport(loadJson(options.guardrailRuntimeSmokeReportPath));
  if (guardrailRuntimeSmokeReport && unsupportedNameCandidateEvaluatorReport === null) {
    throw new Error(
      "Guardrail runtime smoke evidence requires an unsupported-code/name evaluator report.",
    );
  }
  const guardrailReadyUnsupportedNameCandidateRows = unsupportedNameCandidateEvaluatorReport
    ? guardrailReadyRows(unsupportedNameCandidateEvaluatorReport)
    : 0;
  if (
    guardrailReadyUnsupportedNameCandidateRows >
    unsupportedNameCandidateReport.counts.name_package_candidate_rows
  ) {
    throw new Error(
      "Guardrail-ready unsupported-code rows cannot exceed unsupported name-candidate rows.",
    );
  }
  if (
    guardrailRuntimeSmokeMatches(guardrailRuntimeSmokeReport) >
    guardrailReadyUnsupportedNameCandidateRows
  ) {
    throw new Error(
      "Guardrail runtime smoke matched rows cannot exceed guardrail-ready unsupported-code rows.",
    );
  }

  const acceptedRows = matchRateReport.counts.accepted_parsed_rows;
  const targetRows = Math.ceil(
    acceptedRows * (matchRateReport.counts.minimum_match_rate_percent / 100),
  );
  const matchedRows = matchRateReport.counts.rows_counted_as_matched;
  const rowsNeeded = Math.max(0, targetRows - matchedRows);
  const offlineDelta = offlineFuzzyReport.input_counts.parsed_rows - acceptedRows;
  const potentialUnlocks = {
    blocked_name_candidate_pairs: offlineFuzzyReport.score_band_counts.blocked ?? 0,
    exact_code_import_candidates:
      sourceCoverageReport.counts.review_only_strict_source_candidates,
    guardrail_passed_unsupported_name_candidate_rows:
      guardrailReadyUnsupportedNameCandidateRows,
    guardrail_runtime_smoke_matched_rows: guardrailRuntimeSmokeMatches(
      guardrailRuntimeSmokeReport,
    ),
    source_backed_not_cheaper_rows: sourceCoverageReport.counts.source_price_not_cheaper_rows,
    strong_name_candidate_rows: offlineFuzzyReport.rows_with_strong_review_candidates,
    unsupported_name_candidate_rows:
      unsupportedNameCandidateReport.counts.name_package_candidate_rows,
    weak_name_candidate_pairs: offlineFuzzyReport.score_band_counts.weak_candidate ?? 0,
  };

  return {
    artifact: "receipt_corpus_mvp_coverage_action_report",
    artifact_version: "1.0",
    blockers: blockersForReport({
      guardrailRuntimeSmokeReport,
      offlineDelta,
      rowsNeeded,
      potentialUnlocks,
    }),
    capability_flags: failClosedFlags(),
    counts: {
      accepted_parsed_rows: acceptedRows,
      customer_facing_cheaper_rows: matchRateReport.counts.customer_facing_cheaper_rows,
      current_match_rate_percent: matchRateReport.metrics.match_rate_percent,
      current_matched_but_not_cheaper_rows:
        matchRateReport.counts.matched_but_not_cheaper_rows,
      current_rows_counted_as_matched: matchedRows,
      current_true_unmatched_rows: matchRateReport.counts.rows_counted_as_truly_unmatched,
      majority_target_percent: matchRateReport.counts.minimum_match_rate_percent,
      majority_target_rows: targetRows,
      rows_needed_for_majority: rowsNeeded,
    },
    generated_at: new Date().toISOString(),
    input_consistency: {
      offline_fuzzy_count_delta_vs_match_rate: offlineDelta,
      offline_fuzzy_parsed_rows: offlineFuzzyReport.input_counts.parsed_rows,
      status: offlineDelta === 0 ? "aligned" : "warning_offline_fuzzy_input_drift",
    },
    input_refs: {
      guardrail_runtime_smoke_report_ref:
        options.guardrailRuntimeSmokeReportPath === null
          ? null
          : repoRelativeOrSanitized(options.guardrailRuntimeSmokeReportPath),
      match_rate_report_ref: repoRelativeOrSanitized(options.matchRateReportPath),
      offline_fuzzy_report_ref: repoRelativeOrSanitized(options.offlineFuzzyReportPath),
      source_coverage_report_ref: repoRelativeOrSanitized(options.sourceCoverageReportPath),
      unsupported_name_candidate_evaluator_report_ref:
        options.unsupportedNameCandidateEvaluatorReportPath === null
          ? null
          : repoRelativeOrSanitized(options.unsupportedNameCandidateEvaluatorReportPath),
      unsupported_name_candidate_report_ref: repoRelativeOrSanitized(
        options.unsupportedNameCandidateReportPath,
      ),
    },
    guardrail_runtime_smoke: guardrailRuntimeSmokeReport
      ? {
          customer_facing_cheaper_rows:
            guardrailRuntimeSmokeReport.counts.customer_facing_cheaper_rows,
          runtime_candidate_matches:
            guardrailRuntimeSmokeReport.counts.runtime_candidate_matches,
          smoke_does_not_count_as_corpus_majority_match: true,
          status: guardrailRuntimeSmokeReport.status,
        }
      : null,
    next_actions: nextActions({
      guardrailRuntimeSmokeReport,
      offlineDelta,
      potentialUnlocks,
      rowsNeeded,
    }),
    potential_unlocks: potentialUnlocks,
    status:
      rowsNeeded === 0
        ? "diagnostic_majority_target_met"
        : "blocked_below_majority_match_rate",
  };
}

function normalizeMatchRateReport(value: unknown): MatchRateReport {
  if (!isRecord(value) || value.artifact !== "receipt_corpus_match_rate_gate_report") {
    throw new Error("Input must be receipt_corpus_match_rate_gate_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  const metrics = recordField(value, "metrics");
  const acceptedRows = nonNegativeInteger(counts.accepted_parsed_rows, "accepted_parsed_rows");
  const matchedRows = nonNegativeInteger(
    counts.rows_counted_as_matched,
    "rows_counted_as_matched",
  );
  const trueUnmatchedRows = nonNegativeInteger(
    counts.rows_counted_as_truly_unmatched,
    "rows_counted_as_truly_unmatched",
  );
  if (matchedRows + trueUnmatchedRows !== acceptedRows) {
    throw new Error(
      "rows_counted_as_matched plus rows_counted_as_truly_unmatched must equal accepted_parsed_rows.",
    );
  }

  return {
    artifact: "receipt_corpus_match_rate_gate_report",
    capability_flags: failClosedFlags(),
    counts: {
      accepted_parsed_rows: acceptedRows,
      customer_facing_cheaper_rows: nonNegativeInteger(
        counts.customer_facing_cheaper_rows,
        "customer_facing_cheaper_rows",
      ),
      matched_but_not_cheaper_rows: nonNegativeInteger(
        counts.matched_but_not_cheaper_rows,
        "matched_but_not_cheaper_rows",
      ),
      minimum_match_rate_percent: finiteNumber(
        counts.minimum_match_rate_percent,
        "minimum_match_rate_percent",
      ),
      rows_counted_as_matched: matchedRows,
      rows_counted_as_truly_unmatched: trueUnmatchedRows,
    },
    metrics: {
      match_rate_percent: finiteNumber(metrics.match_rate_percent, "match_rate_percent"),
    },
  };
}

function normalizeSourceCoverageReport(value: unknown): SourceCoverageReport {
  if (!isRecord(value) || value.artifact !== "receipt_corpus_source_coverage_report") {
    throw new Error("Input must be receipt_corpus_source_coverage_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  return {
    artifact: "receipt_corpus_source_coverage_report",
    capability_flags: failClosedFlags(),
    counts: {
      no_official_source_rows: nonNegativeInteger(
        counts.no_official_source_rows,
        "no_official_source_rows",
      ),
      review_only_strict_source_candidates: nonNegativeInteger(
        counts.review_only_strict_source_candidates,
        "review_only_strict_source_candidates",
      ),
      source_backed_rows: nonNegativeInteger(counts.source_backed_rows, "source_backed_rows"),
      source_price_not_cheaper_rows: nonNegativeInteger(
        counts.source_price_not_cheaper_rows,
        "source_price_not_cheaper_rows",
      ),
      unit_price_evidence_blocked_rows: nonNegativeInteger(
        counts.unit_price_evidence_blocked_rows,
        "unit_price_evidence_blocked_rows",
      ),
    },
  };
}

function normalizeOfflineFuzzyReport(value: unknown): OfflineFuzzyReport {
  if (!isRecord(value) || value.artifact !== "offline_fuzzy_imported_catalog_report") {
    throw new Error("Input must be offline_fuzzy_imported_catalog_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const inputCounts = recordField(value, "input_counts");
  return {
    artifact: "offline_fuzzy_imported_catalog_report",
    capability_flags: failClosedFlags(),
    hard_gate_counts: normalizeCountRecord(value.hard_gate_counts, "hard_gate_counts"),
    input_counts: {
      candidate_pairs_scored: nonNegativeInteger(
        inputCounts.candidate_pairs_scored,
        "candidate_pairs_scored",
      ),
      parsed_rows: nonNegativeInteger(inputCounts.parsed_rows, "parsed_rows"),
    },
    rows_with_review_candidates: nonNegativeInteger(
      value.rows_with_review_candidates,
      "rows_with_review_candidates",
    ),
    rows_with_strong_review_candidates: nonNegativeInteger(
      value.rows_with_strong_review_candidates,
      "rows_with_strong_review_candidates",
    ),
    score_band_counts: normalizeCountRecord(value.score_band_counts, "score_band_counts"),
  };
}

function normalizeUnsupportedNameCandidateReport(value: unknown): UnsupportedNameCandidateReport {
  if (!isRecord(value) || value.artifact !== "unsupported_code_name_candidate_report") {
    throw new Error("Input must be unsupported_code_name_candidate_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  return {
    artifact: "unsupported_code_name_candidate_report",
    capability_flags: failClosedFlags(),
    counts: {
      evaluator_ready_rows: nonNegativeInteger(counts.evaluator_ready_rows, "evaluator_ready_rows"),
      name_package_candidate_rows: nonNegativeInteger(
        counts.name_package_candidate_rows,
        "name_package_candidate_rows",
      ),
      unsupported_or_missing_code_rows: nonNegativeInteger(
        counts.unsupported_or_missing_code_rows,
        "unsupported_or_missing_code_rows",
      ),
    },
  };
}

function normalizeUnsupportedNameCandidateEvaluatorReport(
  value: unknown,
): UnsupportedNameCandidateEvaluatorReport {
  if (
    !isRecord(value) ||
    value.artifact !== "unsupported_code_name_candidate_evaluator_report"
  ) {
    throw new Error("Input must be unsupported_code_name_candidate_evaluator_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  const guardrail = recordField(value, "guardrail");
  const guardrailCounts = recordField(guardrail, "counts");
  const guardrailCases = nonNegativeInteger(counts.guardrail_cases, "guardrail_cases");
  const negativeGuardrailCases = nonNegativeInteger(
    counts.negative_guardrail_cases,
    "negative_guardrail_cases",
  );
  const positiveGuardrailCases = nonNegativeInteger(
    counts.positive_guardrail_cases,
    "positive_guardrail_cases",
  );
  const unsupportedCandidateRows = nonNegativeInteger(
    counts.unsupported_candidate_rows,
    "unsupported_candidate_rows",
  );
  const totalCases = nonNegativeInteger(
    guardrailCounts.totalCases,
    "guardrail.counts.totalCases",
  );
  if (positiveGuardrailCases + negativeGuardrailCases !== guardrailCases) {
    throw new Error(
      "positive_guardrail_cases plus negative_guardrail_cases must equal guardrail_cases.",
    );
  }
  if (totalCases !== guardrailCases) {
    throw new Error("guardrail.counts.totalCases must equal guardrail_cases.");
  }
  if (unsupportedCandidateRows > 0 && positiveGuardrailCases === 0) {
    throw new Error(
      "positive_guardrail_cases must be positive when unsupported_candidate_rows is positive.",
    );
  }
  return {
    artifact: "unsupported_code_name_candidate_evaluator_report",
    capability_flags: failClosedFlags(),
    counts: {
      guardrail_cases: guardrailCases,
      negative_guardrail_cases: negativeGuardrailCases,
      positive_guardrail_cases: positiveGuardrailCases,
      unsupported_candidate_rows: unsupportedCandidateRows,
    },
    guardrail: {
      status: stringField(guardrail.status, "guardrail.status"),
      counts: {
        falseNegatives: nonNegativeInteger(
          guardrailCounts.falseNegatives,
          "guardrail.counts.falseNegatives",
        ),
        falsePositives: nonNegativeInteger(
          guardrailCounts.falsePositives,
          "guardrail.counts.falsePositives",
        ),
        totalCases,
        trueNegativeBlocks: nonNegativeInteger(
          guardrailCounts.trueNegativeBlocks,
          "guardrail.counts.trueNegativeBlocks",
        ),
        truePositiveMatches: nonNegativeInteger(
          guardrailCounts.truePositiveMatches,
          "guardrail.counts.truePositiveMatches",
        ),
        wrongCanonicalMatches: nonNegativeInteger(
          guardrailCounts.wrongCanonicalMatches,
          "guardrail.counts.wrongCanonicalMatches",
        ),
      },
    },
    status: stringField(value.status, "status"),
  };
}

function guardrailReadyRows(report: UnsupportedNameCandidateEvaluatorReport): number {
  if (report.status !== "blocked_guardrails_ready_runtime_smoke_required") return 0;
  if (report.guardrail.status !== "guardrail_passed") return 0;
  if (report.guardrail.counts.falseNegatives !== 0) return 0;
  if (report.guardrail.counts.falsePositives !== 0) return 0;
  if (report.guardrail.counts.wrongCanonicalMatches !== 0) return 0;
  return report.counts.unsupported_candidate_rows;
}

function normalizeGuardrailRuntimeSmokeReport(value: unknown): GuardrailRuntimeSmokeReport {
  if (
    !isRecord(value) ||
    value.artifact !== "guardrail_ready_runtime_candidate_smoke_report"
  ) {
    throw new Error("Input must be guardrail_ready_runtime_candidate_smoke_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"));
  const counts = recordField(value, "counts");
  const contract = recordField(value, "runtime_smoke_contract");
  if (contract.explicit_runtime_flags_used !== true) {
    throw new Error("runtime_smoke_contract.explicit_runtime_flags_used must be true.");
  }
  if (contract.live_price_comparison_disabled !== true) {
    throw new Error("runtime_smoke_contract.live_price_comparison_disabled must be true.");
  }
  if (contract.smoke_does_not_count_as_corpus_majority_match !== true) {
    throw new Error(
      "runtime_smoke_contract.smoke_does_not_count_as_corpus_majority_match must be true.",
    );
  }

  const runtimeCandidateMatches = nonNegativeInteger(
    counts.runtime_candidate_matches,
    "runtime_candidate_matches",
  );
  const runtimeCandidateUnmatchedRows = nonNegativeInteger(
    counts.runtime_candidate_unmatched_rows,
    "runtime_candidate_unmatched_rows",
  );
  const evaluatorRows = nonNegativeInteger(counts.evaluator_rows, "evaluator_rows");
  if (runtimeCandidateMatches + runtimeCandidateUnmatchedRows !== evaluatorRows) {
    throw new Error(
      "runtime_candidate_matches plus runtime_candidate_unmatched_rows must equal evaluator_rows.",
    );
  }

  return {
    artifact: "guardrail_ready_runtime_candidate_smoke_report",
    capability_flags: failClosedFlags(),
    counts: {
      customer_facing_cheaper_rows: nonNegativeInteger(
        counts.customer_facing_cheaper_rows,
        "customer_facing_cheaper_rows",
      ),
      evaluator_rows: evaluatorRows,
      runtime_candidate_matches: runtimeCandidateMatches,
      runtime_candidate_unmatched_rows: runtimeCandidateUnmatchedRows,
    },
    runtime_smoke_contract: {
      explicit_runtime_flags_used: true,
      live_price_comparison_disabled: true,
      smoke_does_not_count_as_corpus_majority_match: true,
    },
    status: stringField(value.status, "status"),
  };
}

function guardrailRuntimeSmokeMatches(report: GuardrailRuntimeSmokeReport | null): number {
  if (report?.status !== "passed_runtime_candidate_smoke") return 0;
  return report.counts.runtime_candidate_matches;
}

function nextActions({
  guardrailRuntimeSmokeReport,
  offlineDelta,
  potentialUnlocks,
  rowsNeeded,
}: {
  guardrailRuntimeSmokeReport: GuardrailRuntimeSmokeReport | null;
  offlineDelta: number;
  potentialUnlocks: MvpCoverageActionReport["potential_unlocks"];
  rowsNeeded: number;
}): MvpCoverageActionReport["next_actions"] {
  const actions: MvpCoverageActionReport["next_actions"] = [];
  const guardrailRuntimeSmokePassed =
    guardrailRuntimeSmokeReport?.status === "passed_runtime_candidate_smoke";

  if (
    potentialUnlocks.guardrail_passed_unsupported_name_candidate_rows > 0 &&
    !guardrailRuntimeSmokePassed
  ) {
    actions.push({
      action: "run_guardrail_ready_name_candidate_runtime_smoke",
      expected_effect:
        "Verify guardrail-passed unsupported/private-code name candidates through the local OCR/API/browser path before any runtime candidate flag can move.",
      priority: 1,
      row_count: potentialUnlocks.guardrail_passed_unsupported_name_candidate_rows,
    });
  }

  let nextPriority = 1;
  if (offlineDelta !== 0) {
    actions.push({
      action: "optimize_or_refresh_current_corpus_name_candidate_scoring",
      expected_effect:
        "Align name-candidate evidence with the current match-rate corpus before using it as a release metric.",
      priority: actionPriority(nextPriority),
      row_count: Math.abs(offlineDelta),
    });
    nextPriority += 1;
  }

  const scorerQualityRows =
    Math.max(
      0,
      potentialUnlocks.unsupported_name_candidate_rows -
        potentialUnlocks.guardrail_passed_unsupported_name_candidate_rows,
    ) + potentialUnlocks.weak_name_candidate_pairs;
  if (scorerQualityRows > 0) {
    actions.push({
      action: "improve_guarded_name_package_scorer_quality",
      expected_effect:
        "Move plausible private/no-code rows from weak or blocked diagnostics into evaluator-ready candidates without enabling runtime fuzzy matching.",
      priority: actionPriority(nextPriority),
      row_count: scorerQualityRows,
    });
    nextPriority += 1;
  }

  if (potentialUnlocks.exact_code_import_candidates > 0) {
    actions.push({
      action: "expand_official_source_coverage_for_exact_code_misses",
      expected_effect:
        "Add only source-backed exact-code rows when official evidence exists; current strict candidates are counted separately.",
      priority: actionPriority(nextPriority),
      row_count: potentialUnlocks.exact_code_import_candidates,
    });
    nextPriority += 1;
  }

  actions.push({
    action: "rerun_match_rate_gate_and_local_browser_smoke",
    expected_effect:
      "Remeasure matched-row coverage and verify the browser flow only after a safe import or scorer gate moves.",
    priority: actionPriority(nextPriority),
    row_count: rowsNeeded,
  });

  return actions;
}

function actionPriority(value: number): 1 | 2 | 3 | 4 {
  if (value <= 1) return 1;
  if (value === 2) return 2;
  if (value === 3) return 3;
  return 4;
}

function blockersForReport({
  guardrailRuntimeSmokeReport,
  offlineDelta,
  rowsNeeded,
  potentialUnlocks,
}: {
  guardrailRuntimeSmokeReport: GuardrailRuntimeSmokeReport | null;
  offlineDelta: number;
  rowsNeeded: number;
  potentialUnlocks: MvpCoverageActionReport["potential_unlocks"];
}): string[] {
  const blockers = [
    "report_is_diagnostic_only",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "broad_fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "arbitrary_hebrew_receipt_support_not_claimed",
  ];

  if (rowsNeeded > 0) {
    blockers.push("receipt_corpus_majority_match_rate_not_met");
  }
  if (offlineDelta !== 0) {
    blockers.push("offline_fuzzy_report_input_drift");
  }
  if (potentialUnlocks.exact_code_import_candidates === 0) {
    blockers.push("no_strict_exact_code_import_candidates");
  }
  if (
    potentialUnlocks.guardrail_passed_unsupported_name_candidate_rows > 0 &&
    guardrailRuntimeSmokeReport?.status !== "passed_runtime_candidate_smoke"
  ) {
    blockers.push("local_ocr_browser_smoke_required_for_guardrail_ready_candidates");
  }
  if (guardrailRuntimeSmokeReport?.status === "passed_runtime_candidate_smoke") {
    blockers.push("guardrail_runtime_smoke_does_not_count_as_majority");
  }

  return blockers;
}

function normalizeCountRecord(value: unknown, fieldName: string): Record<string, number> {
  if (!isRecord(value)) throw new Error(`Input is missing ${fieldName}.`);
  const output: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    output[key] = nonNegativeInteger(count, `${fieldName}.${key}`);
  }
  return output;
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>): void {
  let mayFlagCount = 0;
  for (const [key, value] of Object.entries(flags)) {
    if (!key.startsWith("may")) continue;
    mayFlagCount += 1;
    if (key.startsWith("may") && value !== false) {
      throw new Error(`${key} must be false for MVP coverage action aggregation.`);
    }
  }
  if (mayFlagCount === 0) {
    throw new Error("Input capability_flags must include explicit may* fail-closed flags.");
  }
}

function failClosedFlags(): MvpCoverageActionReport["capability_flags"] {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableBroadFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function recordField(value: unknown, fieldName: string): Record<string, unknown> {
  if (!isRecord(value) || !isRecord(value[fieldName])) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return value[fieldName];
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return value;
}

function finiteNumber(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a finite number.`);
  }
  return value;
}

function nonNegativeInteger(value: unknown, fieldName: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
  }
  return Number(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, path.resolve(filePath));
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) return relative;
  return path.basename(filePath);
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function printHelp(): void {
  process.stdout.write(`Usage:
  pnpm --dir web identity:receipt-corpus-mvp-coverage-actions -- --format=json

Aggregates current read-only receipt corpus, source coverage, and offline
name-candidate evidence into prioritized MVP match-coverage actions. It never
writes database rows, enables runtime matching, activates aliases, enables broad
fuzzy matching, promotes live proof, or claims arbitrary Hebrew receipt support.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
