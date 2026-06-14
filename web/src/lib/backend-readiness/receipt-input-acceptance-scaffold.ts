import { readFileSync } from "node:fs";
import path from "node:path";

import {
  buildReceiptInputContractReadinessReport,
  receiptTestSurrogatesPath,
} from "./receipt-input-contract-report";
import { buildReceiptInputGapHandoffReport } from "./receipt-input-gap-handoff";
import type {
  ReceiptInputAcceptanceScaffoldArtifact,
  ReceiptInputAcceptanceScaffoldArtifactPaths,
  ReceiptInputAcceptanceScaffoldCandidateRow,
  ReceiptInputAcceptanceScaffoldExcludedSurrogate,
  ReceiptInputAcceptanceScaffoldReport,
  ReceiptInputContractReadinessReport,
  ReceiptInputGapHandoffReport,
} from "./types";

const EXPECTED_CANDIDATES = [
  {
    receiptRef: "receipt_shufersal_demo_01",
    chainKey: "shufersal",
    storeRef: "store_shufersal_express_ramat_gan_haraa_152",
    surrogateId: "receipt_surrogate_shufersal_uploaded_20260610_01",
    nearMissPressure: "dairy percent or package-size conflict",
  },
  {
    receiptRef: "receipt_shufersal_demo_02",
    chainKey: "shufersal",
    storeRef: "store_shufersal_express_ramat_gan_haraa_152",
    surrogateId: "receipt_surrogate_shufersal_uploaded_20260610_02",
    nearMissPressure: "private-label, variant, or multipack conflict",
  },
  {
    receiptRef: "receipt_rami_levy_demo_01",
    chainKey: "rami_levy",
    storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
    surrogateId: "receipt_surrogate_rami_levy_uploaded_20260610_04",
    nearMissPressure: "dairy percent or package-size conflict",
  },
  {
    receiptRef: "receipt_rami_levy_demo_02",
    chainKey: "rami_levy",
    storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
    surrogateId: "receipt_surrogate_rami_levy_uploaded_20260610_05",
    nearMissPressure: "private-label, weighted/internal, or multipack conflict",
  },
] as const;

const EXCLUDED_SURROGATE_ID = "receipt_surrogate_unknown_uploaded_20260610_03";

const BLOCKED_READINESS = {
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
} as const;

const EXPECTED_ARTIFACT_KEYS = [
  "artifact_version",
  "artifact_kind",
  "status",
  "receipt_collection_contract_ref",
  "receipt_input_manifest_ref",
  "surrogate_artifact_ref",
  "source_resolution_evidence_ref",
  "source_resolution_schema_ref",
  "source_resolution_evidence_update_allowed",
  "source_resolution_schema_update_allowed",
  "raw_image_locator_persisted",
  "agent_invention_allowed",
  "summary",
  "aggregate_readiness",
  "local_corpus_observation",
  "candidate_rows",
  "excluded_local_surrogates",
  "blocked_next_steps",
] as const;

const EXPECTED_SUMMARY_KEYS = [
  "official_receipt_placeholders",
  "candidate_rows",
  "proof_chain_candidate_surrogates",
  "excluded_local_surrogates",
  "accepted_receipt_inputs",
  "accepted_real_receipt_inputs",
  "accepted_manual_demo_inputs",
  "manual_demo_line_items",
  "ocr_line_items",
] as const;

const EXPECTED_AGGREGATE_KEYS = [
  "may_accept_receipt_evidence",
  "may_use_local_surrogates_as_evidence",
  "may_generate_manual_demo_lines",
  "may_run_ocr",
  "may_use_for_runtime_matching",
  "may_use_for_evaluator",
  "may_promote_live_proof",
  "may_use_api_or_frontend",
  "may_use_database",
  "may_use_railway",
] as const;

const EXPECTED_ROW_KEYS = [
  "receipt_ref",
  "chain_key",
  "store_ref",
  "candidate_surrogate_id",
  "candidate_chain_key",
  "candidate_scope_status",
  "acceptance_state",
  "current_input_kind",
  "future_allowed_input_kinds",
  "required_lines_min",
  "required_lines_max",
  "canonical_overlap_min",
  "required_near_miss_pressure",
  "future_real_receipt_input",
  "future_manual_demo_input",
  "future_ocr_input",
  "gates",
  "readiness",
  "blocked_next_steps",
] as const;

const EXPECTED_REAL_RECEIPT_KEYS = [
  "state",
  "redaction_review_passed",
  "metadata_stripped",
  "image_storage_allowed",
  "raw_image_locator_present",
  "product_area_readable",
  "accepted_line_count",
] as const;

const EXPECTED_MANUAL_DEMO_KEYS = [
  "state",
  "user_provided",
  "agent_generated",
  "line_items",
] as const;

const EXPECTED_OCR_KEYS = ["state", "provider", "line_items"] as const;

const EXPECTED_GATE_KEYS = [
  "privacy_redaction_review_passed",
  "metadata_stripping_review_passed",
  "line_count_passed",
  "canonical_overlap_passed",
  "near_miss_pressure_passed",
  "human_review_passed",
  "source_resolution_update_allowed",
] as const;

const EXPECTED_ROW_READINESS_KEYS = [
  "ready_for_receipt_evidence",
  "ready_for_matching_demo",
  "ready_for_ocr_benchmark",
  "ready_for_evaluator",
  "ready_for_runtime_matching",
  "ready_for_api_frontend",
  "ready_for_db_import",
  "ready_for_railway",
  "ready_for_live_proof",
] as const;

const EXPECTED_EXCLUDED_KEYS = [
  "surrogate_id",
  "chain_key",
  "exclusion_reason",
  "may_use_for_official_receipt_input",
] as const;

const EXPECTED_LOCAL_CORPUS_OBSERVATION_KEYS = [
  "observation_date",
  "observation_source",
  "status",
  "corpus_mode",
  "receipt_file_count",
  "unique_image_count",
  "duplicate_group_count",
  "supported_header_count",
  "unsupported_header_count",
  "ocr_attempted",
  "output_sanitized",
  "hebrew_traineddata_available",
  "accepted_as_receipt_evidence",
  "accepted_as_matching_demo_input",
  "accepted_as_ocr_benchmark",
  "notes",
] as const;

const FORBIDDEN_LOCATOR_KEYS = new Set([
  "raw_image_path",
  "raw_image_paths",
  "local_image_path",
  "image_path",
  "path",
  "file_path",
  "filename",
  "file_name",
  "hash",
  "sha256",
  "dimensions",
  "width",
  "height",
  "exif",
  "ocr_output",
  "provider_output",
]);

const FORBIDDEN_LOCATOR_VALUE_PATTERNS = [
  {
    id: "receipt_folder_path",
    pattern: /(^|[/\\])receipts[/\\]/i,
  },
  {
    id: "image_filename",
    pattern: /\b[^/\s]+\.(?:jpe?g|png|heic|webp|tiff?)\b/i,
  },
  {
    id: "hash_value",
    pattern: /\b[a-f0-9]{32,}\b/i,
  },
  {
    id: "dimension_value",
    pattern: /\b\d{2,5}\s*x\s*\d{2,5}\b/i,
  },
  {
    id: "exif_value",
    pattern: /\bexif\b/i,
  },
  {
    id: "ocr_output_value",
    pattern: /\bocr[_ -]?output\b/i,
  },
  {
    id: "provider_output_value",
    pattern: /\bprovider[_ -]?output\b/i,
  },
] as const;

export function receiptInputAcceptanceScaffoldPath(
  cwd = process.cwd(),
): string {
  return path.join(cwd, "..", "docs/data/mvp-receipt-input-acceptance-scaffold.json");
}

export function loadReceiptInputAcceptanceScaffold(
  filePath = receiptInputAcceptanceScaffoldPath(),
): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid receipt-input acceptance scaffold JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function buildReceiptInputAcceptanceScaffoldReport(
  paths: ReceiptInputAcceptanceScaffoldArtifactPaths = {},
): ReceiptInputAcceptanceScaffoldReport {
  const receiptInputContract = buildReceiptInputContractReadinessReport(paths);
  const receiptInputGapHandoff = buildReceiptInputGapHandoffReport(paths);
  const scaffold = loadReceiptInputAcceptanceScaffold(
    paths.acceptanceScaffoldPath,
  );
  const surrogates = parseJson(paths.surrogatesPath ?? receiptTestSurrogatesPath());

  return buildReceiptInputAcceptanceScaffoldReportFromArtifacts({
    receiptInputContract,
    receiptInputGapHandoff,
    scaffold,
    surrogates,
  });
}

export function buildReceiptInputAcceptanceScaffoldReportFromArtifacts(input: {
  receiptInputContract: ReceiptInputContractReadinessReport;
  receiptInputGapHandoff: ReceiptInputGapHandoffReport;
  scaffold: unknown;
  surrogates: unknown;
}): ReceiptInputAcceptanceScaffoldReport {
  const artifact = recordValue(input.scaffold);
  const surrogateArtifact = recordValue(input.surrogates);
  const summaryRecord = recordValue(artifact.summary);
  const summary = toSummary(summaryRecord);
  const candidateRows = arrayValue(
    artifact.candidate_rows,
  ) as ReceiptInputAcceptanceScaffoldCandidateRow[];
  const excludedLocalSurrogates = arrayValue(
    artifact.excluded_local_surrogates,
  ) as ReceiptInputAcceptanceScaffoldExcludedSurrogate[];
  const invalidReasons = collectInvalidReasons({
    receiptInputContract: input.receiptInputContract,
    receiptInputGapHandoff: input.receiptInputGapHandoff,
    artifact,
    surrogateArtifact,
    summaryRecord,
    summary,
    candidateRows,
    excludedLocalSurrogates,
    rawScaffold: input.scaffold,
  });

  return {
    artifactKind: "db_independent_receipt_input_acceptance_scaffold_report",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_receipt_input_acceptance_scaffold"
        : "invalid_receipt_input_acceptance_scaffold",
    sourceReports: {
      receiptInputContractStatus: input.receiptInputContract.status,
      receiptInputContractExitCode: input.receiptInputContract.exitPolicy.exitCode,
      receiptInputGapHandoffStatus: input.receiptInputGapHandoff.status,
      receiptInputGapHandoffExitCode: input.receiptInputGapHandoff.exitPolicy.exitCode,
      surrogateArtifactStatus: stringValue(surrogateArtifact.status),
      sourceResolutionReceiptInputCount:
        input.receiptInputContract.components.sourceResolutionReceiptState
          .receiptInputCount,
      sourceResolutionMissingReceiptInputCount:
        input.receiptInputContract.components.sourceResolutionReceiptState
          .missingReceiptInputCount,
    },
    aggregateReadiness: { ...BLOCKED_READINESS },
    totals: {
      officialReceiptPlaceholders: summary.official_receipt_placeholders,
      candidateRows: summary.candidate_rows,
      proofChainCandidateSurrogates: summary.proof_chain_candidate_surrogates,
      excludedLocalSurrogates: summary.excluded_local_surrogates,
      acceptedReceiptInputs: summary.accepted_receipt_inputs,
      acceptedRealReceiptInputs: summary.accepted_real_receipt_inputs,
      acceptedManualDemoInputs: summary.accepted_manual_demo_inputs,
      manualDemoLineItems: summary.manual_demo_line_items,
      ocrLineItems: summary.ocr_line_items,
      localSurrogateReceipts:
        input.receiptInputContract.components.surrogateQuarantine.surrogateCount,
      localSurrogatesAcceptedAsEvidence:
        input.receiptInputContract.components.surrogateQuarantine.evidenceEligibleCount,
      sourceResolutionReceiptInputs:
        input.receiptInputContract.components.sourceResolutionReceiptState
          .receiptInputCount,
      sourceResolutionMissingReceiptInputs:
        input.receiptInputContract.components.sourceResolutionReceiptState
          .missingReceiptInputCount,
    },
    localCorpusObservation: recordValue(
      artifact.local_corpus_observation,
    ) as unknown as ReceiptInputAcceptanceScaffoldArtifact["local_corpus_observation"],
    candidateRows,
    excludedLocalSurrogates,
    sourceResolutionUpdateGate: {
      evidenceUpdateAllowed: false,
      schemaUpdateAllowed: false,
      currentReceiptInputsMissing:
        input.receiptInputContract.components.sourceResolutionReceiptState
          .missingReceiptInputCount === EXPECTED_CANDIDATES.length,
      schemaAcceptsOnlyMissingInputs:
        input.receiptInputContract.components.sourceResolutionReceiptState
          .schemaInputKindConst === "missing",
    },
    surrogateBoundary: {
      localSurrogateReceipts:
        input.receiptInputContract.components.surrogateQuarantine.surrogateCount,
      proofChainCandidateSurrogates: summary.proof_chain_candidate_surrogates,
      excludedLocalSurrogates: summary.excluded_local_surrogates,
      acceptedAsEvidence: 0,
      matchingDemoEligible: 0,
      ocrBenchmarkEligible: 0,
      mayUseForOfficialReceiptInput: false,
    },
    blockers: [
      "official_receipt_inputs_missing",
      "local_surrogates_candidate_only_not_evidence",
      "unknown_chain_surrogate_excluded",
      "manual_demo_lines_not_user_provided",
      "privacy_redaction_not_verified",
      "canonical_overlap_not_verified",
      "near_miss_pressure_not_verified",
      "source_resolution_update_not_allowed",
      "ocr_benchmark_blocked",
      "runtime_matching_blocked",
      "evaluator_and_live_proof_blocked",
    ],
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_receipt_input_acceptance_scaffold",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function toSummary(
  summary: Record<string, unknown>,
): ReceiptInputAcceptanceScaffoldArtifact["summary"] {
  return {
    official_receipt_placeholders: numberValue(
      summary.official_receipt_placeholders,
    ),
    candidate_rows: numberValue(summary.candidate_rows),
    proof_chain_candidate_surrogates: numberValue(
      summary.proof_chain_candidate_surrogates,
    ),
    excluded_local_surrogates: numberValue(summary.excluded_local_surrogates),
    accepted_receipt_inputs: numberValue(summary.accepted_receipt_inputs),
    accepted_real_receipt_inputs: numberValue(summary.accepted_real_receipt_inputs),
    accepted_manual_demo_inputs: numberValue(
      summary.accepted_manual_demo_inputs,
    ),
    manual_demo_line_items: numberValue(summary.manual_demo_line_items),
    ocr_line_items: numberValue(summary.ocr_line_items),
  };
}

function collectInvalidReasons(input: {
  receiptInputContract: ReceiptInputContractReadinessReport;
  receiptInputGapHandoff: ReceiptInputGapHandoffReport;
  artifact: Record<string, unknown>;
  surrogateArtifact: Record<string, unknown>;
  summaryRecord: Record<string, unknown>;
  summary: ReceiptInputAcceptanceScaffoldArtifact["summary"];
  candidateRows: ReceiptInputAcceptanceScaffoldCandidateRow[];
  excludedLocalSurrogates: ReceiptInputAcceptanceScaffoldExcludedSurrogate[];
  rawScaffold: unknown;
}): string[] {
  const failures = [
    ...input.receiptInputContract.invalidReasons.map(
      (reason) => `receipt_input_contract:${reason}`,
    ),
    ...input.receiptInputGapHandoff.invalidReasons.map(
      (reason) => `receipt_input_gap_handoff:${reason}`,
    ),
  ];

  if (
    input.receiptInputContract.status !==
      "blocked_receipt_input_contract_readiness" ||
    input.receiptInputContract.exitPolicy.exitCode !== 0
  ) {
    failures.push("receipt_input_contract_not_blocked_valid");
  }

  if (
    input.receiptInputGapHandoff.status !== "blocked_receipt_input_gap_handoff" ||
    input.receiptInputGapHandoff.exitPolicy.exitCode !== 0
  ) {
    failures.push("receipt_input_gap_handoff_not_blocked_valid");
  }

  validateArtifactRoot(input.artifact, failures);
  validateSummary(input.summaryRecord, input.summary, failures);
  validateAggregateReadiness(input.artifact.aggregate_readiness, failures);
  validateLocalCorpusObservation(input.artifact.local_corpus_observation, failures);
  validateCandidateRows(
    input.candidateRows,
    input.surrogateArtifact,
    input.receiptInputGapHandoff,
    failures,
  );
  validateExcludedSurrogates(
    input.excludedLocalSurrogates,
    input.surrogateArtifact,
    failures,
  );
  validateSourceResolutionGate(input.receiptInputContract, input.artifact, failures);
  collectForbiddenLocatorKeys(input.rawScaffold, "scaffold", failures);

  return uniqueStrings(failures);
}

function validateArtifactRoot(
  artifact: Record<string, unknown>,
  failures: string[],
): void {
  expectExactKeys(artifact, EXPECTED_ARTIFACT_KEYS, "scaffold", failures);
  expectValue(artifact.artifact_version, "1.0", "artifact_version", failures);
  expectValue(
    artifact.artifact_kind,
    "db_independent_receipt_input_acceptance_scaffold",
    "artifact_kind",
    failures,
  );
  expectValue(
    artifact.status,
    "blocked_acceptance_scaffold_no_receipts_accepted",
    "status",
    failures,
  );
  expectValue(
    artifact.receipt_collection_contract_ref,
    "docs/data/mvp-receipt-input-collection-contract.md",
    "receipt_collection_contract_ref",
    failures,
  );
  expectValue(
    artifact.receipt_input_manifest_ref,
    "docs/data/mvp-receipt-input-intake-manifest.json",
    "receipt_input_manifest_ref",
    failures,
  );
  expectValue(
    artifact.surrogate_artifact_ref,
    "docs/data/mvp-receipt-test-surrogates.json",
    "surrogate_artifact_ref",
    failures,
  );
  expectValue(
    artifact.source_resolution_evidence_ref,
    "docs/data/mvp-source-resolution-evidence.json",
    "source_resolution_evidence_ref",
    failures,
  );
  expectValue(
    artifact.source_resolution_schema_ref,
    "docs/data/mvp-source-resolution-evidence.schema.json",
    "source_resolution_schema_ref",
    failures,
  );

  for (const key of [
    "source_resolution_evidence_update_allowed",
    "source_resolution_schema_update_allowed",
    "raw_image_locator_persisted",
    "agent_invention_allowed",
  ] as const) {
    expectFalse(artifact[key], key, failures);
  }
}

function validateLocalCorpusObservation(value: unknown, failures: string[]): void {
  const observation = recordValue(value);

  expectExactKeys(
    observation,
    EXPECTED_LOCAL_CORPUS_OBSERVATION_KEYS,
    "local_corpus_observation",
    failures,
  );
  expectValue(
    observation.status,
    "local_only_not_evidence_observation",
    "local_corpus_observation.status",
    failures,
  );
  expectValue(
    observation.observation_source,
    "web/scripts/ocr/local-receipt-smoke.mjs",
    "local_corpus_observation.observation_source",
    failures,
  );
  expectValue(
    observation.corpus_mode,
    "default_ignored_local_folder",
    "local_corpus_observation.corpus_mode",
    failures,
  );

  for (const key of [
    "receipt_file_count",
    "unique_image_count",
    "duplicate_group_count",
    "supported_header_count",
    "unsupported_header_count",
  ] as const) {
    if (typeof observation[key] !== "number" || !Number.isFinite(observation[key])) {
      failures.push(`receipt_acceptance_local_corpus_non_number:${key}`);
    }
  }

  if (numberValue(observation.receipt_file_count) < 5) {
    failures.push("receipt_acceptance_local_corpus_count_below_known_surrogates");
  }
  if (numberValue(observation.unique_image_count) > numberValue(observation.receipt_file_count)) {
    failures.push("receipt_acceptance_local_corpus_unique_count_exceeds_files");
  }
  if (
    numberValue(observation.supported_header_count) +
      numberValue(observation.unsupported_header_count) !==
    numberValue(observation.receipt_file_count)
  ) {
    failures.push("receipt_acceptance_local_corpus_header_count_mismatch");
  }

  expectFalse(
    observation.ocr_attempted,
    "local_corpus_observation.ocr_attempted",
    failures,
  );
  expectValue(
    observation.output_sanitized,
    true,
    "local_corpus_observation.output_sanitized",
    failures,
  );

  for (const key of [
    "accepted_as_receipt_evidence",
    "accepted_as_matching_demo_input",
    "accepted_as_ocr_benchmark",
  ] as const) {
    expectFalse(observation[key], `local_corpus_observation.${key}`, failures);
  }
}

function validateSummary(
  rawSummary: Record<string, unknown>,
  summary: ReceiptInputAcceptanceScaffoldArtifact["summary"],
  failures: string[],
): void {
  const expected = {
    official_receipt_placeholders: 4,
    candidate_rows: 4,
    proof_chain_candidate_surrogates: 4,
    excluded_local_surrogates: 1,
    accepted_receipt_inputs: 0,
    accepted_real_receipt_inputs: 0,
    accepted_manual_demo_inputs: 0,
    manual_demo_line_items: 0,
    ocr_line_items: 0,
  } as const;

  expectExactKeys(rawSummary, EXPECTED_SUMMARY_KEYS, "summary", failures);

  for (const key of EXPECTED_SUMMARY_KEYS) {
    if (typeof rawSummary[key] !== "number" || !Number.isFinite(rawSummary[key])) {
      failures.push(`receipt_acceptance_summary_non_number:${key}`);
    }

    if (summary[key] !== expected[key]) {
      failures.push(`receipt_acceptance_summary_drift:${key}`);
    }
  }
}

function validateAggregateReadiness(value: unknown, failures: string[]): void {
  const readiness = recordValue(value);

  expectExactKeys(
    readiness,
    EXPECTED_AGGREGATE_KEYS,
    "aggregate_readiness",
    failures,
  );

  for (const key of EXPECTED_AGGREGATE_KEYS) {
    expectFalse(readiness[key], `aggregate_readiness.${key}`, failures);
  }
}

function validateCandidateRows(
  candidateRows: ReceiptInputAcceptanceScaffoldCandidateRow[],
  surrogateArtifact: Record<string, unknown>,
  gapHandoff: ReceiptInputGapHandoffReport,
  failures: string[],
): void {
  const surrogateMap = buildSurrogateMap(surrogateArtifact);
  const gapRowsByRef = new Map(
    gapHandoff.receiptGaps.map((row) => [row.receiptRef, row]),
  );

  if (candidateRows.length !== EXPECTED_CANDIDATES.length) {
    failures.push("receipt_acceptance_candidate_row_count_drift");
  }

  for (const [index, expected] of EXPECTED_CANDIDATES.entries()) {
    const row = recordValue(candidateRows[index]);
    const rowLabel = stringValue(row.receipt_ref) || `row_${index}`;

    expectExactKeys(row, EXPECTED_ROW_KEYS, rowLabel, failures);
    expectValue(row.receipt_ref, expected.receiptRef, `${rowLabel}.receipt_ref`, failures);
    expectValue(row.chain_key, expected.chainKey, `${rowLabel}.chain_key`, failures);
    expectValue(row.store_ref, expected.storeRef, `${rowLabel}.store_ref`, failures);
    expectValue(
      row.candidate_surrogate_id,
      expected.surrogateId,
      `${rowLabel}.candidate_surrogate_id`,
      failures,
    );
    expectValue(
      row.candidate_chain_key,
      expected.chainKey,
      `${rowLabel}.candidate_chain_key`,
      failures,
    );
    expectValue(
      row.candidate_scope_status,
      "test_only_not_evidence_candidate",
      `${rowLabel}.candidate_scope_status`,
      failures,
    );
    expectValue(
      row.acceptance_state,
      "blocked_not_accepted",
      `${rowLabel}.acceptance_state`,
      failures,
    );
    expectValue(
      row.current_input_kind,
      "missing",
      `${rowLabel}.current_input_kind`,
      failures,
    );
    expectStringArray(
      row.future_allowed_input_kinds,
      ["real_redacted_receipt", "manual_demo_lines"],
      `${rowLabel}.future_allowed_input_kinds`,
      failures,
    );
    expectValue(row.required_lines_min, 12, `${rowLabel}.required_lines_min`, failures);
    expectValue(row.required_lines_max, 20, `${rowLabel}.required_lines_max`, failures);
    expectValue(
      row.canonical_overlap_min,
      8,
      `${rowLabel}.canonical_overlap_min`,
      failures,
    );
    expectValue(
      row.required_near_miss_pressure,
      expected.nearMissPressure,
      `${rowLabel}.required_near_miss_pressure`,
      failures,
    );

    validateFutureRealReceipt(
      recordValue(row.future_real_receipt_input),
      rowLabel,
      failures,
    );
    validateFutureManualDemo(
      recordValue(row.future_manual_demo_input),
      rowLabel,
      failures,
    );
    validateFutureOcr(recordValue(row.future_ocr_input), rowLabel, failures);
    validateRowGates(recordValue(row.gates), rowLabel, failures);
    validateRowReadiness(recordValue(row.readiness), rowLabel, failures);

    const surrogate = surrogateMap.get(expected.surrogateId);

    if (!surrogate) {
      failures.push(`receipt_acceptance_missing_candidate_surrogate:${expected.surrogateId}`);
    } else {
      expectValue(
        surrogate.chain_key,
        expected.chainKey,
        `${rowLabel}.surrogate_chain_key`,
        failures,
      );
      expectFalse(
        surrogate.mvp_evidence_eligible,
        `${rowLabel}.surrogate_mvp_evidence_eligible`,
        failures,
      );
      expectFalse(
        surrogate.matching_demo_eligible,
        `${rowLabel}.surrogate_matching_demo_eligible`,
        failures,
      );
      expectFalse(
        surrogate.ocr_benchmark_eligible,
        `${rowLabel}.surrogate_ocr_benchmark_eligible`,
        failures,
      );
      expectFalse(
        surrogate.ready_for_evaluator,
        `${rowLabel}.surrogate_ready_for_evaluator`,
        failures,
      );
      expectFalse(
        surrogate.ready_for_live_proof,
        `${rowLabel}.surrogate_ready_for_live_proof`,
        failures,
      );
    }

    const gapRow = gapRowsByRef.get(expected.receiptRef);

    if (!gapRow) {
      failures.push(`receipt_acceptance_missing_gap_row:${expected.receiptRef}`);
    } else {
      if (gapRow.currentInputKind !== "missing") {
        failures.push(`receipt_acceptance_gap_input_promoted:${expected.receiptRef}`);
      }
      if (gapRow.matchingDemoEligible !== false || gapRow.readyForEvaluator !== false) {
        failures.push(`receipt_acceptance_gap_readiness_promoted:${expected.receiptRef}`);
      }
    }
  }
}

function validateFutureRealReceipt(
  value: Record<string, unknown>,
  rowLabel: string,
  failures: string[],
): void {
  expectExactKeys(
    value,
    EXPECTED_REAL_RECEIPT_KEYS,
    `${rowLabel}.future_real_receipt_input`,
    failures,
  );
  expectValue(value.state, "missing", `${rowLabel}.future_real_receipt_input.state`, failures);
  for (const key of [
    "redaction_review_passed",
    "metadata_stripped",
    "image_storage_allowed",
    "raw_image_locator_present",
  ] as const) {
    expectFalse(
      value[key],
      `${rowLabel}.future_real_receipt_input.${key}`,
      failures,
    );
  }
  expectValue(
    value.product_area_readable,
    null,
    `${rowLabel}.future_real_receipt_input.product_area_readable`,
    failures,
  );
  expectValue(
    value.accepted_line_count,
    null,
    `${rowLabel}.future_real_receipt_input.accepted_line_count`,
    failures,
  );
}

function validateFutureManualDemo(
  value: Record<string, unknown>,
  rowLabel: string,
  failures: string[],
): void {
  expectExactKeys(
    value,
    EXPECTED_MANUAL_DEMO_KEYS,
    `${rowLabel}.future_manual_demo_input`,
    failures,
  );
  expectValue(
    value.state,
    "missing",
    `${rowLabel}.future_manual_demo_input.state`,
    failures,
  );
  expectFalse(
    value.user_provided,
    `${rowLabel}.future_manual_demo_input.user_provided`,
    failures,
  );
  expectFalse(
    value.agent_generated,
    `${rowLabel}.future_manual_demo_input.agent_generated`,
    failures,
  );
  expectEmptyArray(
    value.line_items,
    `${rowLabel}.future_manual_demo_input.line_items`,
    failures,
  );
}

function validateFutureOcr(
  value: Record<string, unknown>,
  rowLabel: string,
  failures: string[],
): void {
  expectExactKeys(value, EXPECTED_OCR_KEYS, `${rowLabel}.future_ocr_input`, failures);
  expectValue(value.state, "not_run", `${rowLabel}.future_ocr_input.state`, failures);
  expectValue(value.provider, null, `${rowLabel}.future_ocr_input.provider`, failures);
  expectEmptyArray(
    value.line_items,
    `${rowLabel}.future_ocr_input.line_items`,
    failures,
  );
}

function validateRowGates(
  value: Record<string, unknown>,
  rowLabel: string,
  failures: string[],
): void {
  expectExactKeys(value, EXPECTED_GATE_KEYS, `${rowLabel}.gates`, failures);
  for (const key of EXPECTED_GATE_KEYS) {
    expectFalse(value[key], `${rowLabel}.gates.${key}`, failures);
  }
}

function validateRowReadiness(
  value: Record<string, unknown>,
  rowLabel: string,
  failures: string[],
): void {
  expectExactKeys(value, EXPECTED_ROW_READINESS_KEYS, `${rowLabel}.readiness`, failures);
  for (const key of EXPECTED_ROW_READINESS_KEYS) {
    expectFalse(value[key], `${rowLabel}.readiness.${key}`, failures);
  }
}

function validateExcludedSurrogates(
  excludedLocalSurrogates: ReceiptInputAcceptanceScaffoldExcludedSurrogate[],
  surrogateArtifact: Record<string, unknown>,
  failures: string[],
): void {
  const surrogateMap = buildSurrogateMap(surrogateArtifact);

  if (excludedLocalSurrogates.length !== 1) {
    failures.push("receipt_acceptance_excluded_surrogate_count_drift");
  }

  const excluded = recordValue(excludedLocalSurrogates[0]);

  expectExactKeys(excluded, EXPECTED_EXCLUDED_KEYS, "excluded_surrogate", failures);
  expectValue(
    excluded.surrogate_id,
    EXCLUDED_SURROGATE_ID,
    "excluded_surrogate.surrogate_id",
    failures,
  );
  expectValue(
    excluded.chain_key,
    "unknown_other",
    "excluded_surrogate.chain_key",
    failures,
  );
  expectValue(
    excluded.exclusion_reason,
    "outside_selected_2_chain_proof_scope",
    "excluded_surrogate.exclusion_reason",
    failures,
  );
  expectFalse(
    excluded.may_use_for_official_receipt_input,
    "excluded_surrogate.may_use_for_official_receipt_input",
    failures,
  );

  const surrogate = surrogateMap.get(EXCLUDED_SURROGATE_ID);

  if (!surrogate) {
    failures.push(`receipt_acceptance_missing_excluded_surrogate:${EXCLUDED_SURROGATE_ID}`);
  } else if (surrogate.chain_key !== "unknown_other") {
    failures.push("receipt_acceptance_excluded_surrogate_chain_drift");
  }
}

function validateSourceResolutionGate(
  contractReport: ReceiptInputContractReadinessReport,
  artifact: Record<string, unknown>,
  failures: string[],
): void {
  expectFalse(
    artifact.source_resolution_evidence_update_allowed,
    "source_resolution_evidence_update_allowed",
    failures,
  );
  expectFalse(
    artifact.source_resolution_schema_update_allowed,
    "source_resolution_schema_update_allowed",
    failures,
  );

  const sourceState = contractReport.components.sourceResolutionReceiptState;

  if (sourceState.receiptInputCount !== EXPECTED_CANDIDATES.length) {
    failures.push("receipt_acceptance_source_resolution_input_count_drift");
  }
  if (sourceState.missingReceiptInputCount !== EXPECTED_CANDIDATES.length) {
    failures.push("receipt_acceptance_source_resolution_inputs_promoted");
  }
  if (sourceState.acceptedReceiptInputCount !== 0) {
    failures.push("receipt_acceptance_source_resolution_accepted_inputs");
  }
  if (sourceState.schemaInputKindConst !== "missing") {
    failures.push("receipt_acceptance_source_resolution_schema_promoted");
  }
}

function buildSurrogateMap(
  surrogateArtifact: Record<string, unknown>,
): Map<string, Record<string, unknown>> {
  return new Map(
    arrayValue(surrogateArtifact.surrogates)
      .filter(isRecord)
      .map((surrogate) => [stringValue(surrogate.surrogate_id), surrogate]),
  );
}

function parseJson(filePath: string): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid receipt-input acceptance scaffold dependency JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function collectForbiddenLocatorKeys(
  value: unknown,
  valuePath: string,
  failures: string[],
): void {
  if (typeof value === "string") {
    for (const { id, pattern } of FORBIDDEN_LOCATOR_VALUE_PATTERNS) {
      if (pattern.test(value)) {
        failures.push(
          `receipt_acceptance_forbidden_raw_locator_value:${valuePath}:${id}`,
        );
      }
    }

    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry, index) =>
      collectForbiddenLocatorKeys(entry, `${valuePath}[${index}]`, failures),
    );
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    if (FORBIDDEN_LOCATOR_KEYS.has(key)) {
      failures.push(`receipt_acceptance_forbidden_raw_locator_key:${valuePath}.${key}`);
    }
    collectForbiddenLocatorKeys(nestedValue, `${valuePath}.${key}`, failures);
  }
}

function expectExactKeys(
  value: Record<string, unknown>,
  expectedKeys: readonly string[],
  label: string,
  failures: string[],
): void {
  const actual = Object.keys(value).sort();
  const expected = [...expectedKeys].sort();

  if (actual.length !== expected.length) {
    failures.push(`receipt_acceptance_key_count_drift:${label}`);
  }

  for (const key of actual) {
    if (!expectedKeys.includes(key)) {
      failures.push(`receipt_acceptance_unexpected_key:${label}.${key}`);
    }
  }

  for (const key of expected) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      failures.push(`receipt_acceptance_missing_key:${label}.${key}`);
    }
  }
}

function expectValue(
  actual: unknown,
  expected: unknown,
  label: string,
  failures: string[],
): void {
  if (actual !== expected) {
    failures.push(`receipt_acceptance_value_drift:${label}`);
  }
}

function expectFalse(
  value: unknown,
  label: string,
  failures: string[],
): void {
  if (value !== false) {
    failures.push(`receipt_acceptance_promoted_flag:${label}`);
  }
}

function expectStringArray(
  value: unknown,
  expected: string[],
  label: string,
  failures: string[],
): void {
  const actual = arrayValue(value).map(String);

  if (
    actual.length !== expected.length ||
    actual.some((item, index) => item !== expected[index])
  ) {
    failures.push(`receipt_acceptance_array_drift:${label}`);
  }
}

function expectEmptyArray(
  value: unknown,
  label: string,
  failures: string[],
): void {
  if (!Array.isArray(value) || value.length !== 0) {
    failures.push(`receipt_acceptance_non_empty_array:${label}`);
  }
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function recordValue(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
