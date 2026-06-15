import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import {
  buildReceiptInputAcceptanceScaffoldReport,
  buildReceiptInputAcceptanceScaffoldReportFromArtifacts,
  loadReceiptInputAcceptanceScaffold,
} from "../receipt-input-acceptance-scaffold";
import { buildReceiptInputGapHandoffReport } from "../receipt-input-gap-handoff";

const repoRoot = path.join(process.cwd(), "..");
const scaffoldPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-acceptance-scaffold.json",
);
const surrogatesPath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
const modulePath = path.join(
  repoRoot,
  "web/src/lib/backend-readiness/receipt-input-acceptance-scaffold.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/receipt-input-acceptance-scaffold-report.ts",
);

const scaffold = readJson(scaffoldPath);
const surrogates = readJson(surrogatesPath);

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function candidateRows(artifact: Record<string, unknown>): Array<Record<string, unknown>> {
  return artifact.candidate_rows as Array<Record<string, unknown>>;
}

function record(value: unknown): Record<string, unknown> {
  return value as Record<string, unknown>;
}

function currentReport(artifact: unknown = scaffold) {
  return buildReceiptInputAcceptanceScaffoldReportFromArtifacts({
    receiptInputContract: buildReceiptInputContractReadinessReport(),
    receiptInputGapHandoff: buildReceiptInputGapHandoffReport(),
    scaffold: artifact,
    surrogates,
  });
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-acceptance-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("receipt input acceptance scaffold report", () => {
  it("validates the current scaffold as blocked-valid candidate-only receipt intake", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_receipt_input_acceptance_scaffold_report",
      artifactVersion: "1.0",
      status: "blocked_receipt_input_acceptance_scaffold",
      sourceReports: {
        receiptInputContractStatus: "blocked_receipt_input_contract_readiness",
        receiptInputContractExitCode: 0,
        receiptInputGapHandoffStatus: "blocked_receipt_input_gap_handoff",
        receiptInputGapHandoffExitCode: 0,
        surrogateArtifactStatus: "test_only_not_evidence",
        sourceResolutionReceiptInputCount: 4,
        sourceResolutionMissingReceiptInputCount: 4,
      },
      aggregateReadiness: {
        mayAcceptReceiptEvidence: false,
        mayUseLocalSurrogatesAsEvidence: false,
        mayGenerateManualDemoLines: false,
        mayRunOcr: false,
        mayUseForRuntimeMatching: false,
        mayUseForEvaluator: false,
        mayPromoteLiveProof: false,
        mayUseApiOrFrontend: false,
        mayUseDatabase: false,
        mayUseRailway: false,
      },
      totals: {
        officialReceiptPlaceholders: 4,
        candidateRows: 4,
        proofChainCandidateSurrogates: 4,
        excludedLocalSurrogates: 1,
        acceptedReceiptInputs: 0,
        acceptedRealReceiptInputs: 0,
        acceptedManualDemoInputs: 0,
        manualDemoLineItems: 0,
        ocrLineItems: 0,
        localSurrogateReceipts: 5,
        localSurrogatesAcceptedAsEvidence: 0,
        sourceResolutionReceiptInputs: 4,
        sourceResolutionMissingReceiptInputs: 4,
      },
      localCorpusObservation: {
        status: "local_only_not_evidence_observation",
        corpus_mode: "default_ignored_local_folder",
        receipt_file_count: 23,
        unique_image_count: 23,
        duplicate_group_count: 0,
        supported_header_count: 23,
        unsupported_header_count: 0,
        ocr_attempted: false,
        output_sanitized: true,
        hebrew_traineddata_available: true,
        accepted_as_receipt_evidence: false,
        accepted_as_matching_demo_input: false,
        accepted_as_ocr_benchmark: false,
      },
      sourceResolutionUpdateGate: {
        evidenceUpdateAllowed: false,
        schemaUpdateAllowed: false,
        currentReceiptInputsMissing: true,
        schemaAcceptsOnlyMissingInputs: true,
      },
      surrogateBoundary: {
        localSurrogateReceipts: 5,
        proofChainCandidateSurrogates: 4,
        excludedLocalSurrogates: 1,
        acceptedAsEvidence: 0,
        matchingDemoEligible: 0,
        ocrBenchmarkEligible: 0,
        mayUseForOfficialReceiptInput: false,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_receipt_input_acceptance_scaffold",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.candidateRows.map((row) => row.receipt_ref)).toEqual([
      "receipt_shufersal_demo_01",
      "receipt_shufersal_demo_02",
      "receipt_rami_levy_demo_01",
      "receipt_rami_levy_demo_02",
    ]);
    expect(report.excludedLocalSurrogates).toEqual([
      {
        surrogate_id: "receipt_surrogate_unknown_uploaded_20260610_03",
        chain_key: "unknown_other",
        exclusion_reason: "outside_selected_2_chain_proof_scope",
        may_use_for_official_receipt_input: false,
      },
    ]);
    expect(report.invalidReasons).toEqual([]);
  });

  it("fails closed if the local corpus observation is promoted into evidence", () => {
    const promoted = clone(scaffold);
    const observation = record(promoted.local_corpus_observation);

    observation.accepted_as_matching_demo_input = true;
    observation.ocr_attempted = true;
    observation.supported_header_count = 1;
    observation.unsupported_header_count = 1;

    const report = currentReport(promoted);

    expect(report.status).toBe("invalid_receipt_input_acceptance_scaffold");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_acceptance_local_corpus_header_count_mismatch",
        "receipt_acceptance_promoted_flag:local_corpus_observation.ocr_attempted",
        "receipt_acceptance_promoted_flag:local_corpus_observation.accepted_as_matching_demo_input",
      ]),
    );
  });

  it("fails closed if candidate rows accept manual, OCR, or readiness data", () => {
    const promoted = clone(scaffold);
    const firstRow = candidateRows(promoted)[0];
    const summary = record(promoted.summary);
    const gates = record(firstRow.gates);
    const readiness = record(firstRow.readiness);
    const manualInput = record(firstRow.future_manual_demo_input);
    const ocrInput = record(firstRow.future_ocr_input);

    summary.accepted_manual_demo_inputs = 1;
    gates.source_resolution_update_allowed = true;
    readiness.ready_for_matching_demo = true;
    readiness.ready_for_evaluator = true;
    manualInput.user_provided = true;
    manualInput.line_items = [{ raw_name: "חלב 3%" }];
    ocrInput.provider = "google_vision";

    const report = currentReport(promoted);

    expect(report.status).toBe("invalid_receipt_input_acceptance_scaffold");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_acceptance_summary_drift:accepted_manual_demo_inputs",
        "receipt_acceptance_promoted_flag:receipt_shufersal_demo_01.gates.source_resolution_update_allowed",
        "receipt_acceptance_promoted_flag:receipt_shufersal_demo_01.readiness.ready_for_matching_demo",
        "receipt_acceptance_promoted_flag:receipt_shufersal_demo_01.readiness.ready_for_evaluator",
        "receipt_acceptance_promoted_flag:receipt_shufersal_demo_01.future_manual_demo_input.user_provided",
        "receipt_acceptance_non_empty_array:receipt_shufersal_demo_01.future_manual_demo_input.line_items",
        "receipt_acceptance_value_drift:receipt_shufersal_demo_01.future_ocr_input.provider",
      ]),
    );
  });

  it("fails closed for raw image locators and unexpected shape", () => {
    const withRawLocator = clone(scaffold);
    const firstRow = candidateRows(withRawLocator)[0];
    const realInput = record(firstRow.future_real_receipt_input);

    withRawLocator.blocked_next_steps = ["local/raw-receipt-photo.jpg"];
    firstRow.blocked_next_steps = ["receipts/private/raw-receipt.jpg"];
    realInput.raw_image_path = "receipts/local-do-not-commit.jpg";

    const report = currentReport(withRawLocator);

    expect(report.status).toBe("invalid_receipt_input_acceptance_scaffold");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_acceptance_unexpected_key:receipt_shufersal_demo_01.future_real_receipt_input.raw_image_path",
        "receipt_acceptance_forbidden_raw_locator_key:scaffold.candidate_rows[0].future_real_receipt_input.raw_image_path",
        "receipt_acceptance_forbidden_raw_locator_value:scaffold.blocked_next_steps[0]:image_filename",
        "receipt_acceptance_forbidden_raw_locator_value:scaffold.candidate_rows[0].blocked_next_steps[0]:receipt_folder_path",
        "receipt_acceptance_forbidden_raw_locator_value:scaffold.candidate_rows[0].blocked_next_steps[0]:image_filename",
        "receipt_acceptance_forbidden_raw_locator_value:scaffold.candidate_rows[0].future_real_receipt_input.raw_image_path:receipt_folder_path",
        "receipt_acceptance_forbidden_raw_locator_value:scaffold.candidate_rows[0].future_real_receipt_input.raw_image_path:image_filename",
      ]),
    );
  });

  it("fails closed when summary keys are missing, extra, or nonnumeric", () => {
    const badSummary = clone(scaffold);
    const summary = record(badSummary.summary);

    delete summary.accepted_receipt_inputs;
    summary.accepted_manual_demo_inputs = "1";
    summary.extra_positive_readiness_claim = true;

    const report = currentReport(badSummary);

    expect(report.status).toBe("invalid_receipt_input_acceptance_scaffold");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_acceptance_missing_key:summary.accepted_receipt_inputs",
        "receipt_acceptance_unexpected_key:summary.extra_positive_readiness_claim",
        "receipt_acceptance_summary_non_number:accepted_receipt_inputs",
        "receipt_acceptance_summary_non_number:accepted_manual_demo_inputs",
      ]),
    );
  });

  it("fails closed if the excluded unknown-chain surrogate is promoted into a candidate slot", () => {
    const wrongCandidate = clone(scaffold);
    const firstRow = candidateRows(wrongCandidate)[0];

    firstRow.candidate_surrogate_id =
      "receipt_surrogate_unknown_uploaded_20260610_03";
    firstRow.candidate_chain_key = "unknown_other";

    const report = currentReport(wrongCandidate);

    expect(report.status).toBe("invalid_receipt_input_acceptance_scaffold");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_acceptance_value_drift:receipt_shufersal_demo_01.candidate_surrogate_id",
        "receipt_acceptance_value_drift:receipt_shufersal_demo_01.candidate_chain_key",
      ]),
    );
  });

  it("supports loading the scaffold from an override path", () => {
    withTempJson("scaffold.json", scaffold, (scaffoldOverride) => {
      const report = buildReceiptInputAcceptanceScaffoldReport({
        acceptanceScaffoldPath: scaffoldOverride,
      });

      expect(loadReceiptInputAcceptanceScaffold(scaffoldOverride)).toEqual(scaffold);
      expect(report.status).toBe("blocked_receipt_input_acceptance_scaffold");
    });
  });

  it("keeps the implementation and CLI inside the backend-readiness boundary", () => {
    const moduleText = readFileSync(modulePath, "utf8");
    const scriptText = readFileSync(scriptPath, "utf8");

    expect(moduleText).not.toContain("DATABASE_URL");
    expect(moduleText).not.toContain("TEST_DATABASE_URL");
    expect(moduleText).not.toContain("fetch(");
    expect(scriptText).not.toContain("DATABASE_URL");
    expect(scriptText).not.toContain("TEST_DATABASE_URL");
    expect(scriptText).not.toContain("fetch(");
  });
});
