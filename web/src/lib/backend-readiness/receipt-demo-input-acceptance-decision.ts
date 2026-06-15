import { evaluateReceiptIntakeFixtures } from "../receipt-intake";
import {
  loadReceiptLineFixtureArtifact,
  receiptLineFixturePath,
} from "./receipt-line-fixture-loader";
import { buildReceiptInputAcceptanceScaffoldReport } from "./receipt-input-acceptance-scaffold";
import { STATIC_MVP_EXPECTED_RECEIPT_DEMO_INPUT_ACCEPTANCE } from "./static-readiness-contract";
import type {
  ReceiptDemoInputAcceptanceDecisionArtifactPaths as ReceiptDemoInputAcceptanceDecisionArtifactPathsType,
  ReceiptDemoInputAcceptanceDecisionReport,
  ReceiptDemoInputAcceptanceDecisionRow,
  ReceiptInputAcceptanceScaffoldCandidateRow,
  ReceiptInputAcceptanceScaffoldReport,
  ReceiptLineFixtureLoadResult,
} from "./types";
import type { ReceiptIntakeEvaluationReport } from "../receipt-intake";

const FALSE_DOWNSTREAM_FLAGS = {
  mayAcceptReceiptEvidence: false,
  mayUseForMatchingDemo: false,
  mayUseForOcrBenchmark: false,
  mayUseForEvaluator: false,
  mayUseForRuntimeMatching: false,
  mayPromoteLiveProof: false,
  mayUseApiOrFrontend: false,
  mayUseDatabase: false,
  mayUseRailway: false,
} as const;

const REPORT_BLOCKERS = [
  "receipt_demo_input_acceptance_is_static_only",
  "accepted_receipt_inputs_missing",
  "real_receipt_evidence_not_accepted",
  "manual_demo_lines_not_accepted",
  "ocr_benchmark_not_ready",
  "runtime_matching_blocked",
  "evaluator_blocked",
  "live_proof_blocked",
] as const;

export type ReceiptDemoInputAcceptanceDecisionArtifactPaths =
  ReceiptDemoInputAcceptanceDecisionArtifactPathsType;

export interface ReceiptDemoInputAcceptanceDecisionInput {
  acceptanceScaffold: ReceiptInputAcceptanceScaffoldReport;
  fixtureLoad: ReceiptLineFixtureLoadResult;
  fixtureEvaluation: ReceiptIntakeEvaluationReport;
}

export function buildReceiptDemoInputAcceptanceDecisionFromArtifacts(
  paths: ReceiptDemoInputAcceptanceDecisionArtifactPaths = {},
): ReceiptDemoInputAcceptanceDecisionReport {
  const acceptanceScaffold = buildReceiptInputAcceptanceScaffoldReport(paths);
  const fixtureLoad = loadReceiptLineFixtureArtifact(
    paths.receiptLineFixturesPath ?? receiptLineFixturePath(),
  );
  const fixtureEvaluation = evaluateReceiptIntakeFixtures(
    fixtureLoad.status === "loaded" ? fixtureLoad.intakeReceipts : [],
  );

  return buildReceiptDemoInputAcceptanceDecision({
    acceptanceScaffold,
    fixtureLoad,
    fixtureEvaluation,
  });
}

export function buildReceiptDemoInputAcceptanceDecision(
  input: ReceiptDemoInputAcceptanceDecisionInput,
): ReceiptDemoInputAcceptanceDecisionReport {
  const receiptRows = input.acceptanceScaffold.candidateRows.map(toDecisionRow);
  const fixtureDiagnostics = input.fixtureEvaluation.receipts.map((receipt) => ({
    receiptId: receipt.receiptId,
    status: receipt.status,
    lineCount: receipt.lineCount,
    arithmeticMatchesPaidTotal: receipt.arithmeticMatchesPaidTotal,
    mayUseForMatching: receipt.mayUseForMatching,
    mayUseForOcrBenchmark: receipt.mayUseForOcrBenchmark,
    mayUseForEvaluator: receipt.mayUseForEvaluator,
    mayUseForLiveProof: receipt.mayUseForLiveProof,
    mayUpdateSourceResolution: receipt.mayUpdateSourceResolution,
    blockers: [...receipt.blockers],
  }));
  const totals = summarize(input, receiptRows);
  const invalidReasons = collectInvalidReasons({
    ...input,
    totals,
    receiptRows,
  });

  return {
    artifactKind: "db_independent_receipt_demo_input_acceptance_decision",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_receipt_demo_input_acceptance_decision"
        : "invalid_receipt_demo_input_acceptance_decision",
    sourceReports: {
      receiptInputAcceptanceScaffoldStatus: input.acceptanceScaffold.status,
      receiptInputAcceptanceScaffoldExpectedState:
        input.acceptanceScaffold.exitPolicy.expectedCurrentState,
      receiptInputAcceptanceScaffoldExitCode:
        input.acceptanceScaffold.exitPolicy.exitCode,
      receiptInputAcceptanceScaffoldFailureReasonCount:
        input.acceptanceScaffold.exitPolicy.failureReasons.length,
      receiptLineFixtureLoadStatus: input.fixtureLoad.status,
      receiptLineFixtureEvaluationStatus: input.fixtureEvaluation.status,
    },
    aggregateReadiness: {
      receiptDemoInputDecisionRecorded: invalidReasons.length === 0,
      localFixtureDiagnosticsAvailable:
        invalidReasons.length === 0 && input.fixtureLoad.status === "loaded",
      mayAcceptReceiptEvidence: false,
      mayUseLocalSurrogatesAsEvidence: false,
      mayUseManualDemoForMatching: false,
      mayRunOcr: false,
      mayUseForMatchingDemo: false,
      mayUseForOcrBenchmark: false,
      mayUseForEvaluator: false,
      mayUseForRuntimeMatching: false,
      mayPromoteLiveProof: false,
      mayUseApiOrFrontend: false,
      mayUseDatabase: false,
      mayUseRailway: false,
    },
    totals,
    receiptRows,
    fixtureDiagnostics,
    blockers: collectBlockers(input, receiptRows),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_receipt_demo_input_acceptance_decision",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function toDecisionRow(
  row: ReceiptInputAcceptanceScaffoldCandidateRow,
): ReceiptDemoInputAcceptanceDecisionRow {
  return {
    receiptRef: row.receipt_ref,
    chainKey: row.chain_key,
    storeRef: row.store_ref,
    candidateSurrogateId: row.candidate_surrogate_id,
    acceptanceDecision: "blocked_missing_accepted_input",
    acceptedInputKind: null,
    localFixtureUse: "local_fixture_diagnostics_only",
    sourceResolutionUpdateAllowed: false,
    downstreamCapabilityFlags: { ...FALSE_DOWNSTREAM_FLAGS },
    requiredNextAction:
      row.future_allowed_input_kinds.includes("manual_demo_lines") &&
      row.future_allowed_input_kinds.includes("real_redacted_receipt")
        ? "collect_real_redacted_receipt_or_user_manual_demo_lines"
        : "keep_missing_until_future_receipt_input",
    blockers: uniqueStrings([
      "receipt_demo_input_not_accepted",
      "local_fixture_only_not_evidence",
      ...row.blocked_next_steps,
    ]),
  };
}

function summarize(
  input: ReceiptDemoInputAcceptanceDecisionInput,
  receiptRows: ReceiptDemoInputAcceptanceDecisionRow[],
): ReceiptDemoInputAcceptanceDecisionReport["totals"] {
  return {
    officialReceiptPlaceholders:
      input.acceptanceScaffold.totals.officialReceiptPlaceholders,
    scaffoldCandidateRows: receiptRows.length,
    acceptedOfficialReceiptInputs: 0,
    acceptedRealReceiptInputs:
      input.acceptanceScaffold.totals.acceptedRealReceiptInputs,
    acceptedManualDemoInputs:
      input.acceptanceScaffold.totals.acceptedManualDemoInputs,
    acceptedMatchingDemoInputs:
      input.acceptanceScaffold.totals.acceptedReceiptInputs,
    acceptedOcrBenchmarkInputs: 0,
    acceptedEvaluatorInputs: 0,
    acceptedLiveProofInputs: 0,
    sourceResolutionReceiptInputs:
      input.acceptanceScaffold.totals.sourceResolutionReceiptInputs,
    sourceResolutionMissingReceiptInputs:
      input.acceptanceScaffold.totals.sourceResolutionMissingReceiptInputs,
    fixtureReceiptCount: input.fixtureEvaluation.totals.receiptCount,
    fixtureLineReceiptCount: input.fixtureEvaluation.totals.lineReceiptCount,
    fixtureTotalOnlyReceiptCount:
      input.fixtureEvaluation.totals.totalOnlyReceiptCount,
    fixtureLineCount: input.fixtureEvaluation.totals.lineCount,
    fixtureArithmeticPassCount:
      input.fixtureEvaluation.totals.arithmeticPassCount,
    fixtureArithmeticFailureCount:
      input.fixtureEvaluation.totals.arithmeticFailureCount,
    fixtureInvalidLineCount: input.fixtureEvaluation.totals.invalidLineCount,
  };
}

function collectInvalidReasons(input: {
  acceptanceScaffold: ReceiptInputAcceptanceScaffoldReport;
  fixtureLoad: ReceiptLineFixtureLoadResult;
  fixtureEvaluation: ReceiptIntakeEvaluationReport;
  totals: ReceiptDemoInputAcceptanceDecisionReport["totals"];
  receiptRows: ReceiptDemoInputAcceptanceDecisionRow[];
}): string[] {
  const reasons: string[] = [];

  collectScaffoldReasons(input.acceptanceScaffold, reasons);
  collectFixtureReasons(input.fixtureLoad, input.fixtureEvaluation, reasons);
  collectCountReasons(input.totals, reasons);
  collectDecisionRowReasons(input.receiptRows, reasons);

  return uniqueStrings(reasons);
}

function collectScaffoldReasons(
  report: ReceiptInputAcceptanceScaffoldReport,
  reasons: string[],
): void {
  if (report.status !== "blocked_receipt_input_acceptance_scaffold") {
    reasons.push(`receipt_acceptance_scaffold_status:${report.status}`);
  }
  if (
    report.exitPolicy.expectedCurrentState !==
    "blocked_valid_receipt_input_acceptance_scaffold"
  ) {
    reasons.push(
      `receipt_acceptance_scaffold_expected_state:${report.exitPolicy.expectedCurrentState}`,
    );
  }
  if (report.exitPolicy.exitCode !== 0) {
    reasons.push(`receipt_acceptance_scaffold_exit_code:${report.exitPolicy.exitCode}`);
  }
  reasons.push(
    ...report.exitPolicy.failureReasons.map(
      (reason) => `receipt_acceptance_scaffold_failure:${reason}`,
    ),
  );
  collectPromotedFlags(
    report.aggregateReadiness,
    "receiptInputAcceptanceScaffold.aggregateReadiness",
    reasons,
  );
}

function collectFixtureReasons(
  fixtureLoad: ReceiptLineFixtureLoadResult,
  fixtureEvaluation: ReceiptIntakeEvaluationReport,
  reasons: string[],
): void {
  if (fixtureLoad.status !== "loaded") {
    reasons.push(`receipt_line_fixture_load_status:${fixtureLoad.status}`);
  }
  reasons.push(
    ...fixtureLoad.validationFailures.map(
      (failure) => `receipt_line_fixture_validation:${failure}`,
    ),
  );
  if (fixtureEvaluation.status !== "blocked_receipt_intake_fixture_only") {
    reasons.push(`receipt_intake_fixture_evaluation_status:${fixtureEvaluation.status}`);
  }
  if (
    fixtureEvaluation.totals.evidenceReadinessViolationCount !== 0 ||
    fixtureEvaluation.totals.officialManualDemoViolationCount !== 0 ||
    fixtureEvaluation.totals.invalidLineCount !== 0
  ) {
    reasons.push("receipt_intake_fixture_promoted_or_invalid");
  }
  collectPromotedFlags(fixtureEvaluation, "receiptIntakeFixtureEvaluation", reasons);
  for (const receipt of fixtureEvaluation.receipts) {
    collectPromotedFlags(
      {
        mayUseForMatching: receipt.mayUseForMatching,
        mayUseForOcrBenchmark: receipt.mayUseForOcrBenchmark,
        mayUseForEvaluator: receipt.mayUseForEvaluator,
        mayUseForLiveProof: receipt.mayUseForLiveProof,
        mayUpdateSourceResolution: receipt.mayUpdateSourceResolution,
      },
      `receiptIntakeFixtureEvaluation.${receipt.receiptId}`,
      reasons,
    );
    for (const line of receipt.lines) {
      collectPromotedFlags(
        {
          mayUseForMatching: line.mayUseForMatching,
          mayUseForOcrBenchmark: line.mayUseForOcrBenchmark,
          mayUseForEvaluator: line.mayUseForEvaluator,
          mayUseForLiveProof: line.mayUseForLiveProof,
          mayUpdateSourceResolution: line.mayUpdateSourceResolution,
        },
        `receiptIntakeFixtureEvaluation.${receipt.receiptId}.${line.lineId}`,
        reasons,
      );
    }
  }
}

function collectCountReasons(
  totals: ReceiptDemoInputAcceptanceDecisionReport["totals"],
  reasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_RECEIPT_DEMO_INPUT_ACCEPTANCE;

  for (const [key, expectedValue] of Object.entries(expected)) {
    const actual = totals[key as keyof typeof totals];

    if (actual !== expectedValue) {
      reasons.push(`receipt_demo_input_count_drift:${key}:${String(actual)}`);
    }
  }
}

function collectDecisionRowReasons(
  rows: ReceiptDemoInputAcceptanceDecisionRow[],
  reasons: string[],
): void {
  for (const row of rows) {
    if (!row.receiptRef) {
      reasons.push("receipt_demo_input_missing_receipt_ref");
    }
    if (row.acceptedInputKind !== null) {
      reasons.push(`receipt_demo_input_accepted_kind:${row.receiptRef}`);
    }
    if (row.sourceResolutionUpdateAllowed) {
      reasons.push(`receipt_demo_input_source_update_allowed:${row.receiptRef}`);
    }
    collectPromotedFlags(
      row.downstreamCapabilityFlags,
      `receiptDemoInputAcceptance.${row.receiptRef}`,
      reasons,
    );
  }
}

function collectBlockers(
  input: ReceiptDemoInputAcceptanceDecisionInput,
  receiptRows: ReceiptDemoInputAcceptanceDecisionRow[],
): string[] {
  return uniqueStrings([
    ...REPORT_BLOCKERS,
    ...input.acceptanceScaffold.blockers.map(
      (blocker) => `receipt_acceptance_scaffold:${blocker}`,
    ),
    ...input.fixtureLoad.blockedNextSteps.map(
      (blocker) => `receipt_line_fixture:${blocker}`,
    ),
    ...input.fixtureEvaluation.receipts.flatMap((receipt) =>
      receipt.blockers.map((blocker) => `${receipt.receiptId}:${blocker}`),
    ),
    ...receiptRows.flatMap((row) =>
      row.blockers.map((blocker) => `${row.receiptRef}:${blocker}`),
    ),
  ]);
}

function collectPromotedFlags(
  value: object,
  prefix: string,
  invalidReasons: string[],
): void {
  for (const [key, candidate] of Object.entries(value)) {
    if (candidate === true) {
      invalidReasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
