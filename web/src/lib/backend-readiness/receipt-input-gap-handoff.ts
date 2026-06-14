import { readFileSync } from "node:fs";

import {
  buildReceiptInputContractReadinessReport,
  receiptInputManifestPath,
  sourceResolutionEvidencePath,
} from "./receipt-input-contract-report";
import type {
  ReceiptInputContractArtifactPaths,
  ReceiptInputContractReadinessReport,
  ReceiptInputGapHandoffReport,
  ReceiptInputGapHandoffRow,
} from "./types";

const OFFICIAL_RECEIPT_REFS = [
  "receipt_shufersal_demo_01",
  "receipt_shufersal_demo_02",
  "receipt_rami_levy_demo_01",
  "receipt_rami_levy_demo_02",
] as const;

const BLOCKED_READINESS = {
  mayAcceptReceiptEvidence: false,
  mayUseLocalSurrogatesAsEvidence: false,
  mayGenerateManualDemoLines: false,
  mayUpdateSourceResolution: false,
  mayRunOcr: false,
  mayUseForRuntimeMatching: false,
  mayUseForEvaluator: false,
  mayPromoteLiveProof: false,
  mayUseApiOrFrontend: false,
  mayUseDatabase: false,
  mayUseRailway: false,
} as const;

export function buildReceiptInputGapHandoffReport(
  paths: ReceiptInputContractArtifactPaths = {},
): ReceiptInputGapHandoffReport {
  const contractReport = buildReceiptInputContractReadinessReport(paths);
  const manifest = parseJson(paths.manifestPath ?? receiptInputManifestPath());
  const sourceResolutionEvidence = parseJson(
    paths.sourceResolutionEvidencePath ?? sourceResolutionEvidencePath(),
  );

  return buildReceiptInputGapHandoffReportFromContract({
    contractReport,
    manifest,
    sourceResolutionEvidence,
  });
}

export function buildReceiptInputGapHandoffReportFromContract(input: {
  contractReport: ReceiptInputContractReadinessReport;
  manifest: unknown;
  sourceResolutionEvidence?: unknown;
}): ReceiptInputGapHandoffReport {
  const receiptGaps = buildReceiptGapRows(input.manifest);
  const totals = summarizeReceiptGapTotals(input.contractReport, receiptGaps);
  const invalidReasons = collectInvalidReasons({
    contractReport: input.contractReport,
    receiptGaps,
    totals,
    manifest: input.manifest,
    sourceResolutionEvidence: input.sourceResolutionEvidence,
  });
  const status =
    invalidReasons.length === 0
      ? "blocked_receipt_input_gap_handoff"
      : "invalid_receipt_input_gap_handoff";

  return {
    artifactKind: "db_independent_receipt_input_gap_handoff",
    artifactVersion: "1.0",
    status,
    sourceReports: {
      receiptInputContractStatus: input.contractReport.status,
      officialReceiptInputsStatus:
        input.contractReport.components.officialReceiptInputs.status,
      surrogateQuarantineStatus:
        input.contractReport.components.surrogateQuarantine.status,
      receiptLineFixturesStatus:
        input.contractReport.components.receiptLineFixtures.status,
      sourceResolutionReceiptInputCount:
        input.contractReport.components.sourceResolutionReceiptState.receiptInputCount,
      sourceResolutionMissingReceiptInputCount:
        input.contractReport.components.sourceResolutionReceiptState
          .missingReceiptInputCount,
    },
    aggregateReadiness: { ...BLOCKED_READINESS },
    totals,
    receiptGaps,
    surrogateBoundary: {
      surrogateReceipts:
        input.contractReport.components.surrogateQuarantine.surrogateCount,
      lineLevelSurrogates:
        input.contractReport.components.surrogateQuarantine.lineLevelSurrogateCount,
      totalOnlySurrogates:
        input.contractReport.components.surrogateQuarantine.totalOnlySurrogateCount,
      acceptedAsEvidence: 0,
      matchingDemoEligible: 0,
      ocrBenchmarkEligible: 0,
      sourceResolutionInputsRemainMissing:
        input.contractReport.components.surrogateQuarantine
          .sourceResolutionReceiptInputsRemainMissing,
      mayUseForOfficialReceiptInput: false,
    },
    sourceResolutionUpdateGate: {
      evidenceUpdateAllowed: false,
      schemaUpdateAllowed: false,
      schemaAcceptsOnlyMissingInputs:
        input.contractReport.components.sourceResolutionReceiptState
          .schemaInputKindConst === "missing",
      schemaAllowsReceiptLineRefs:
        input.contractReport.components.sourceResolutionReceiptState
          .schemaReceiptLineRefsMaxItems !== 0,
      currentReceiptInputsMissing:
        input.contractReport.components.sourceResolutionReceiptState
          .missingReceiptInputCount === OFFICIAL_RECEIPT_REFS.length,
    },
    blockers: [
      "official_receipt_inputs_missing",
      "local_surrogates_quarantined",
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
      expectedCurrentState: "blocked_valid_receipt_input_gap_handoff",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildReceiptGapRows(manifest: unknown): ReceiptInputGapHandoffRow[] {
  const artifact = recordValue(manifest);
  const placeholders = arrayValue(artifact.official_receipt_placeholders);

  return placeholders.filter(isRecord).map((row) => {
    const receiptRef = stringValue(row.receipt_ref);

    return {
      receiptRef,
      chainKey: stringValue(row.chain_key),
      storeRef: stringValue(row.store_ref),
      currentInputKind: stringValue(row.input_kind),
      currentCollectionStatus: stringValue(row.collection_status),
      acceptedFutureInputKinds: arrayValue(row.accepted_input_kinds).map(String),
      requiredLinesMin: numberValue(row.required_lines_min),
      requiredLinesMax: numberValue(row.required_lines_max),
      canonicalOverlapMin: numberValue(row.canonical_overlap_min),
      requiredNearMissPressure: stringValue(row.required_near_miss_pressure),
      redactionRequired: true,
      manualDemoMustBeUserProvided: true,
      agentMayGenerateManualDemoLines: false,
      ocrBenchmarkEligible: false,
      matchingDemoEligible: false,
      readyForEvaluator: false,
      readyForLiveProof: false,
      nextRequiredEvidence: nextRequiredEvidenceForReceipt(row),
      blockers: uniqueStrings(arrayValue(row.blockers).map(String)),
    };
  });
}

function nextRequiredEvidenceForReceipt(row: Record<string, unknown>): string[] {
  const inputKind = stringValue(row.input_kind);

  if (inputKind === "manual_demo_lines") {
    return [
      "user_provided_manual_demo_provenance",
      "verbatim_hebrew_line_names",
      "line_count_12_to_20",
      "canonical_overlap_at_least_8",
      "near_miss_pressure_present",
      "human_review_before_matching_demo",
    ];
  }

  return [
    "real_redacted_receipt_or_user_provided_manual_demo_lines",
    "privacy_redaction_review",
    "metadata_stripping_review_for_real_receipts",
    "line_count_12_to_20",
    "canonical_overlap_at_least_8",
    "near_miss_pressure_present",
    "human_review_before_matching_demo",
  ];
}

function summarizeReceiptGapTotals(
  contractReport: ReceiptInputContractReadinessReport,
  receiptGaps: ReceiptInputGapHandoffRow[],
): ReceiptInputGapHandoffReport["totals"] {
  return {
    officialReceiptPlaceholders: receiptGaps.length,
    missingOfficialReceiptInputs: receiptGaps.filter(
      (row) => row.currentInputKind === "missing",
    ).length,
    acceptedOfficialReceiptInputs:
      contractReport.components.officialReceiptInputs.acceptedInputCount,
    shufersalReceiptGaps: receiptGaps.filter((row) => row.chainKey === "shufersal")
      .length,
    ramiLevyReceiptGaps: receiptGaps.filter((row) => row.chainKey === "rami_levy")
      .length,
    localSurrogateReceipts:
      contractReport.components.surrogateQuarantine.surrogateCount,
    localSurrogatesAcceptedAsEvidence:
      contractReport.components.surrogateQuarantine.evidenceEligibleCount,
    lineFixtureReceipts:
      contractReport.components.receiptLineFixtures.totals.receiptCount,
    userProvidedManualDemoInputs: 0,
    ocrBenchmarkEligibleInputs:
      contractReport.components.officialReceiptInputs.ocrBenchmarkEligibleCount,
    evaluatorReadyInputs:
      contractReport.components.officialReceiptInputs.evaluatorReadyCount,
    liveProofReadyInputs:
      contractReport.components.officialReceiptInputs.liveProofReadyCount,
  };
}

function collectInvalidReasons(input: {
  contractReport: ReceiptInputContractReadinessReport;
  receiptGaps: ReceiptInputGapHandoffRow[];
  totals: ReceiptInputGapHandoffReport["totals"];
  manifest: unknown;
  sourceResolutionEvidence: unknown;
}): string[] {
  const failures: string[] = [
    ...input.contractReport.invalidReasons.map(
      (reason) => `receipt_input_contract:${reason}`,
    ),
  ];

  if (
    input.contractReport.status !== "blocked_receipt_input_contract_readiness"
  ) {
    failures.push("receipt_input_contract_not_blocked_valid");
  }

  validateRawManifestState(input.manifest, failures);
  validateReceiptGapRows(input.receiptGaps, failures);
  validateTotals(input.totals, failures);
  validateSourceResolutionGate(input.contractReport, failures);
  validateSourceResolutionRowConsistency(
    input.receiptGaps,
    input.sourceResolutionEvidence,
    failures,
  );

  return uniqueStrings(failures);
}

function validateRawManifestState(manifest: unknown, failures: string[]): void {
  const artifact = recordValue(manifest);
  const placeholders = arrayValue(artifact.official_receipt_placeholders).filter(
    isRecord,
  );

  for (const [field, expected] of [
    ["source_resolution_evidence_update_allowed", false],
    ["source_resolution_schema_update_allowed", false],
    ["receipt_input_data_present", false],
    ["agent_invention_allowed", false],
  ] as const) {
    if (artifact[field] !== expected) {
      failures.push(`receipt_gap_manifest_root_promoted:${field}`);
    }
  }

  for (const row of placeholders) {
    const receiptRef = stringValue(row.receipt_ref);

    for (const [field, expected] of [
      ["input_present", false],
      ["input_kind", "missing"],
      ["collection_status", "not_collected"],
      ["matching_demo_eligible", false],
      ["ocr_benchmark_eligible", false],
      ["ready_for_evaluator", false],
      ["ready_for_live_proof", false],
    ] as const) {
      if (row[field] !== expected) {
        failures.push(`receipt_gap_manifest_promotion:${receiptRef}.${field}`);
      }
    }
  }
}

function validateReceiptGapRows(
  receiptGaps: ReceiptInputGapHandoffRow[],
  failures: string[],
): void {
  const refs = receiptGaps.map((row) => row.receiptRef);

  if (receiptGaps.length !== OFFICIAL_RECEIPT_REFS.length) {
    failures.push(`receipt_gap_count_drift:${receiptGaps.length}`);
  }

  for (const expectedRef of OFFICIAL_RECEIPT_REFS) {
    if (!refs.includes(expectedRef)) {
      failures.push(`receipt_gap_missing:${expectedRef}`);
    }
  }

  for (const ref of refs) {
    if (refs.indexOf(ref) !== refs.lastIndexOf(ref)) {
      failures.push(`receipt_gap_duplicate:${ref}`);
    }
  }

  for (const row of receiptGaps) {
    if (row.currentInputKind !== "missing") {
      failures.push(`receipt_gap_input_promoted:${row.receiptRef}`);
    }

    if (row.currentCollectionStatus !== "not_collected") {
      failures.push(`receipt_gap_collection_promoted:${row.receiptRef}`);
    }

    if (!row.acceptedFutureInputKinds.includes("real_redacted_receipt")) {
      failures.push(`receipt_gap_missing_real_receipt_kind:${row.receiptRef}`);
    }

    if (!row.acceptedFutureInputKinds.includes("manual_demo_lines")) {
      failures.push(`receipt_gap_missing_manual_demo_kind:${row.receiptRef}`);
    }

    if (
      row.requiredLinesMin !== 12 ||
      row.requiredLinesMax !== 20 ||
      row.canonicalOverlapMin !== 8
    ) {
      failures.push(`receipt_gap_contract_threshold_drift:${row.receiptRef}`);
    }

    if (
      row.redactionRequired !== true ||
      row.manualDemoMustBeUserProvided !== true ||
      row.agentMayGenerateManualDemoLines !== false ||
      row.ocrBenchmarkEligible !== false ||
      row.matchingDemoEligible !== false ||
      row.readyForEvaluator !== false ||
      row.readyForLiveProof !== false
    ) {
      failures.push(`receipt_gap_readiness_promoted:${row.receiptRef}`);
    }
  }
}

function validateTotals(
  totals: ReceiptInputGapHandoffReport["totals"],
  failures: string[],
): void {
  const expected: ReceiptInputGapHandoffReport["totals"] = {
    officialReceiptPlaceholders: 4,
    missingOfficialReceiptInputs: 4,
    acceptedOfficialReceiptInputs: 0,
    shufersalReceiptGaps: 2,
    ramiLevyReceiptGaps: 2,
    localSurrogateReceipts: 5,
    localSurrogatesAcceptedAsEvidence: 0,
    lineFixtureReceipts: 5,
    userProvidedManualDemoInputs: 0,
    ocrBenchmarkEligibleInputs: 0,
    evaluatorReadyInputs: 0,
    liveProofReadyInputs: 0,
  };

  for (const [key, value] of Object.entries(expected)) {
    if (totals[key as keyof typeof totals] !== value) {
      failures.push(`receipt_gap_total_drift:${key}`);
    }
  }
}

function validateSourceResolutionGate(
  contractReport: ReceiptInputContractReadinessReport,
  failures: string[],
): void {
  const official = contractReport.components.officialReceiptInputs;
  const sourceResolution = contractReport.components.sourceResolutionReceiptState;

  if (official.sourceResolutionUpdateAllowed || official.sourceResolutionSchemaUpdateAllowed) {
    failures.push("receipt_gap_source_resolution_update_allowed");
  }

  if (
    sourceResolution.schemaInputKindConst !== "missing" ||
    sourceResolution.schemaReceiptLineRefsMaxItems !== 0 ||
    sourceResolution.acceptedReceiptInputCount !== 0 ||
    sourceResolution.receiptLineRefCount !== 0
  ) {
    failures.push("receipt_gap_source_resolution_schema_or_state_promoted");
  }
}

function validateSourceResolutionRowConsistency(
  receiptGaps: ReceiptInputGapHandoffRow[],
  sourceResolutionEvidence: unknown,
  failures: string[],
): void {
  if (sourceResolutionEvidence === undefined) {
    failures.push("receipt_gap_source_resolution_evidence_missing_for_row_check");

    return;
  }

  const evidence = recordValue(sourceResolutionEvidence);
  const sourceRows = arrayValue(evidence.receipt_inputs).filter(isRecord);
  const sourceRowsByRef = new Map<string, Record<string, unknown>>();

  for (const row of sourceRows) {
    const receiptRef = stringValue(row.receipt_ref);

    if (sourceRowsByRef.has(receiptRef)) {
      failures.push(`receipt_gap_source_resolution_row_duplicate:${receiptRef}`);
    }

    sourceRowsByRef.set(receiptRef, row);
  }

  for (const gap of receiptGaps) {
    const sourceRow = sourceRowsByRef.get(gap.receiptRef);

    if (!sourceRow) {
      failures.push(`receipt_gap_source_resolution_row_missing:${gap.receiptRef}`);
      continue;
    }

    validateSourceResolutionField(
      sourceRow.chain_key,
      gap.chainKey,
      gap.receiptRef,
      "chain_key",
      failures,
    );
    validateSourceResolutionField(
      sourceRow.store_ref,
      gap.storeRef,
      gap.receiptRef,
      "store_ref",
      failures,
    );
    validateSourceResolutionField(
      sourceRow.required_lines_min,
      gap.requiredLinesMin,
      gap.receiptRef,
      "required_lines_min",
      failures,
    );
    validateSourceResolutionField(
      sourceRow.required_lines_max,
      gap.requiredLinesMax,
      gap.receiptRef,
      "required_lines_max",
      failures,
    );
    validateSourceResolutionField(
      sourceRow.canonical_overlap_min,
      gap.canonicalOverlapMin,
      gap.receiptRef,
      "canonical_overlap_min",
      failures,
    );
    validateSourceResolutionField(
      sourceRow.required_near_miss_pressure,
      gap.requiredNearMissPressure,
      gap.receiptRef,
      "required_near_miss_pressure",
      failures,
    );
    validateSourceResolutionField(
      sourceRow.near_miss_pressure_type,
      gap.requiredNearMissPressure,
      gap.receiptRef,
      "near_miss_pressure_type",
      failures,
    );
  }
}

function validateSourceResolutionField(
  sourceValue: unknown,
  expectedValue: string | number,
  receiptRef: string,
  field: string,
  failures: string[],
): void {
  if (sourceValue !== expectedValue) {
    failures.push(`receipt_gap_source_resolution_row_mismatch:${receiptRef}.${field}`);
  }
}

function parseJson(filePath: string): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid receipt-input gap JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function recordValue(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : Number.NaN;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
