import { readFileSync } from "node:fs";
import path from "node:path";

import { evaluateReceiptIntakeFixtures } from "../receipt-intake";
import { loadReceiptLineFixtureArtifact } from "./receipt-line-fixture-loader";
import type {
  OfficialReceiptInputsComponentSummary,
  ReceiptInputContractArtifactPaths,
  ReceiptInputContractReadinessReport,
  ReceiptLineFixtureDiagnosticsComponentSummary,
  ReceiptLineFixtureLoadResult,
  SourceResolutionReceiptStateComponentSummary,
  SurrogateQuarantineComponentSummary,
} from "./types";

const OFFICIAL_RECEIPT_REFS = [
  "receipt_shufersal_demo_01",
  "receipt_shufersal_demo_02",
  "receipt_rami_levy_demo_01",
  "receipt_rami_levy_demo_02",
] as const;

const AGGREGATE_READINESS = {
  mayAcceptReceipts: false,
  mayUpdateSourceResolution: false,
  mayRunOcr: false,
  mayUseForRuntimeMatching: false,
  mayUseForEvaluator: false,
  mayPromoteLiveProof: false,
} as const;

const ZERO_RECEIPT_TOTALS = {
  receiptCount: 0,
  lineCount: 0,
  lineReceiptCount: 0,
  totalOnlyReceiptCount: 0,
  arithmeticPassCount: 0,
  arithmeticFailureCount: 0,
  evidenceReadinessViolationCount: 0,
  officialManualDemoViolationCount: 0,
  invalidLineCount: 0,
} as const;

export function buildReceiptInputContractReadinessReport(
  paths: ReceiptInputContractArtifactPaths = {},
): ReceiptInputContractReadinessReport {
  const manifest = parseJson(paths.manifestPath ?? receiptInputManifestPath());
  const surrogates = parseJson(paths.surrogatesPath ?? receiptTestSurrogatesPath());
  const sourceResolutionEvidence = parseJson(
    paths.sourceResolutionEvidencePath ?? sourceResolutionEvidencePath(),
  );
  const sourceResolutionSchema = parseJson(
    paths.sourceResolutionSchemaPath ?? sourceResolutionEvidenceSchemaPath(),
  );
  const receiptLineFixtures = loadReceiptLineFixtureArtifact(
    paths.receiptLineFixturesPath,
  );

  return buildReceiptInputContractReadinessReportFromArtifacts({
    manifest,
    surrogates,
    receiptLineFixtures,
    sourceResolutionEvidence,
    sourceResolutionSchema,
  });
}

export function buildReceiptInputContractReadinessReportFromArtifacts(input: {
  manifest: unknown;
  surrogates: unknown;
  receiptLineFixtures: ReceiptLineFixtureLoadResult;
  sourceResolutionEvidence: unknown;
  sourceResolutionSchema: unknown;
}): ReceiptInputContractReadinessReport {
  const officialReceiptInputs = summarizeOfficialReceiptInputs(input.manifest);
  const surrogateQuarantine = summarizeSurrogateQuarantine(input.surrogates);
  const receiptLineFixtures = summarizeReceiptLineFixtures(input.receiptLineFixtures);
  const sourceResolutionReceiptState = summarizeSourceResolutionReceiptState(
    input.sourceResolutionEvidence,
    input.sourceResolutionSchema,
  );
  const invalidReasons = collectInvalidReasons({
    officialReceiptInputs,
    surrogateQuarantine,
    receiptLineFixtures,
    sourceResolutionReceiptState,
  });
  const status =
    invalidReasons.length === 0
      ? "blocked_receipt_input_contract_readiness"
      : "invalid_receipt_input_contract_readiness";

  return {
    status,
    components: {
      officialReceiptInputs,
      surrogateQuarantine,
      receiptLineFixtures,
      sourceResolutionReceiptState,
    },
    aggregateReadiness: { ...AGGREGATE_READINESS },
    aggregateCounts: {
      officialReceiptPlaceholders: officialReceiptInputs.placeholderCount,
      missingOfficialReceiptInputs: officialReceiptInputs.missingInputCount,
      surrogateReceipts: surrogateQuarantine.surrogateCount,
      surrogateLineLevelReceipts: surrogateQuarantine.lineLevelSurrogateCount,
      surrogateTotalOnlyReceipts: surrogateQuarantine.totalOnlySurrogateCount,
      lineFixtureReceipts: receiptLineFixtures.totals.receiptCount,
      lineFixtureLineReceipts: receiptLineFixtures.totals.lineReceiptCount,
      lineFixtureTotalOnlyReceipts: receiptLineFixtures.totals.totalOnlyReceiptCount,
      lineFixtureLines: receiptLineFixtures.totals.lineCount,
      sourceResolutionReceiptInputs:
        sourceResolutionReceiptState.receiptInputCount,
      sourceResolutionMissingReceiptInputs:
        sourceResolutionReceiptState.missingReceiptInputCount,
    },
    blockers: collectBlockers({
      officialReceiptInputs,
      surrogateQuarantine,
      receiptLineFixtures,
      sourceResolutionReceiptState,
    }),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_receipt_input_contract_readiness",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

export function receiptInputManifestPath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-receipt-input-intake-manifest.json");
}

export function receiptTestSurrogatesPath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-receipt-test-surrogates.json");
}

export function sourceResolutionEvidencePath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-source-resolution-evidence.json");
}

export function sourceResolutionEvidenceSchemaPath(cwd = process.cwd()): string {
  return path.join(
    cwd,
    "..",
    "docs/data/mvp-source-resolution-evidence.schema.json",
  );
}

function summarizeOfficialReceiptInputs(
  manifest: unknown,
): OfficialReceiptInputsComponentSummary {
  const validationFailures: string[] = [];
  const artifact = recordValue(manifest);
  const placeholders = arrayValue(artifact.official_receipt_placeholders);
  const placeholderRows = placeholders.filter(isRecord);

  if (!isRecord(manifest)) {
    validationFailures.push("manifest_must_be_object");
  }

  expectValue(artifact.artifact_version, "1.0", "artifact_version", validationFailures);
  expectValue(
    artifact.status,
    "collection_ready_no_inputs",
    "status",
    validationFailures,
  );
  expectValue(
    artifact.evidence_state,
    "all_receipt_inputs_missing",
    "evidence_state",
    validationFailures,
  );
  expectValue(
    artifact.source_resolution_evidence_ref,
    "docs/data/mvp-source-resolution-evidence.json",
    "source_resolution_evidence_ref",
    validationFailures,
  );
  expectValue(
    artifact.source_resolution_schema_ref,
    "docs/data/mvp-source-resolution-evidence.schema.json",
    "source_resolution_schema_ref",
    validationFailures,
  );
  expectFalse(
    artifact.source_resolution_evidence_update_allowed,
    "source_resolution_evidence_update_allowed",
    validationFailures,
  );
  expectFalse(
    artifact.source_resolution_schema_update_allowed,
    "source_resolution_schema_update_allowed",
    validationFailures,
  );
  expectFalse(
    artifact.receipt_input_data_present,
    "receipt_input_data_present",
    validationFailures,
  );
  expectFalse(
    artifact.agent_invention_allowed,
    "agent_invention_allowed",
    validationFailures,
  );

  validateExpectedReceiptRefs(
    placeholders,
    placeholderRows,
    "manifest_placeholder",
    validationFailures,
  );

  for (const row of placeholderRows) {
    const receiptRef = stringValue(row.receipt_ref);

    expectValue(
      row.collection_status,
      "not_collected",
      `${receiptRef}.collection_status`,
      validationFailures,
    );
    expectFalse(row.input_present, `${receiptRef}.input_present`, validationFailures);
    expectValue(row.input_kind, "missing", `${receiptRef}.input_kind`, validationFailures);
    expectValue(
      row.image_status,
      "not_available",
      `${receiptRef}.image_status`,
      validationFailures,
    );
    expectValue(
      row.privacy_gate_status,
      "blocked_until_redaction_review",
      `${receiptRef}.privacy_gate_status`,
      validationFailures,
    );
    expectFalse(
      row.matching_demo_eligible,
      `${receiptRef}.matching_demo_eligible`,
      validationFailures,
    );
    expectFalse(
      row.ocr_benchmark_eligible,
      `${receiptRef}.ocr_benchmark_eligible`,
      validationFailures,
    );
    expectFalse(
      row.ready_for_evaluator,
      `${receiptRef}.ready_for_evaluator`,
      validationFailures,
    );
    expectFalse(
      row.ready_for_live_proof,
      `${receiptRef}.ready_for_live_proof`,
      validationFailures,
    );
    expectEmptyArray(
      row.receipt_line_refs,
      `${receiptRef}.receipt_line_refs`,
      validationFailures,
    );
    expectIncludes(
      row.blockers,
      [
        "receipt_input_missing",
        "privacy_redaction_not_verified",
        "canonical_overlap_not_verified",
        "near_miss_pressure_not_verified",
      ],
      `${receiptRef}.blockers`,
      validationFailures,
    );
  }

  return {
    artifactVersion: stringValue(artifact.artifact_version),
    status: stringValue(artifact.status),
    evidenceState: stringValue(artifact.evidence_state),
    placeholderCount: placeholders.length,
    missingInputCount: placeholderRows.filter(isMissingOfficialReceiptInput).length,
    acceptedInputCount: placeholderRows.filter(
      (row) =>
        row.input_present === true ||
        row.input_kind !== "missing" ||
        row.collection_status === "accepted_for_matching_demo",
    ).length,
    matchingDemoEligibleCount: countTrue(placeholderRows, "matching_demo_eligible"),
    ocrBenchmarkEligibleCount: countTrue(placeholderRows, "ocr_benchmark_eligible"),
    evaluatorReadyCount: countTrue(placeholderRows, "ready_for_evaluator"),
    liveProofReadyCount: countTrue(placeholderRows, "ready_for_live_proof"),
    sourceResolutionUpdateAllowed:
      artifact.source_resolution_evidence_update_allowed === true,
    sourceResolutionSchemaUpdateAllowed:
      artifact.source_resolution_schema_update_allowed === true,
    receiptInputDataPresent: artifact.receipt_input_data_present === true,
    agentInventionAllowed: artifact.agent_invention_allowed === true,
    collectionBlockers: arrayValue(artifact.collection_blockers).map(String),
    blockedNextSteps: arrayValue(artifact.blocked_next_steps).map(String),
    validationFailures: uniqueStrings(validationFailures),
  };
}

function summarizeSurrogateQuarantine(
  surrogates: unknown,
): SurrogateQuarantineComponentSummary {
  const validationFailures: string[] = [];
  const artifact = recordValue(surrogates);
  const localCorpusSummary = recordValue(artifact.local_corpus_summary);
  const validationSummary = recordValue(artifact.validation_summary);
  const rows = arrayValue(artifact.surrogates).filter(isRecord);
  const lineLevelRows = rows.filter(
    (row) => numberValue(row.visible_line_count) > 0,
  );
  const totalOnlyRows = rows.filter(
    (row) => numberValue(row.visible_line_count) === 0,
  );

  if (!isRecord(surrogates)) {
    validationFailures.push("surrogate_artifact_must_be_object");
  }

  expectValue(artifact.artifact_version, "1.1", "artifact_version", validationFailures);
  expectValue(artifact.status, "test_only_not_evidence", "status", validationFailures);
  expectFalse(
    artifact.source_resolution_evidence_update_allowed,
    "source_resolution_evidence_update_allowed",
    validationFailures,
  );
  expectFalse(artifact.raw_image_committed, "raw_image_committed", validationFailures);
  expectFalse(
    artifact.raw_image_path_persisted,
    "raw_image_path_persisted",
    validationFailures,
  );
  expectFalse(
    localCorpusSummary.raw_image_references_persisted,
    "local_corpus_summary.raw_image_references_persisted",
    validationFailures,
  );
  expectFalse(
    localCorpusSummary.path_or_filename_persisted,
    "local_corpus_summary.path_or_filename_persisted",
    validationFailures,
  );
  expectFalse(
    localCorpusSummary.hash_or_dimension_persisted,
    "local_corpus_summary.hash_or_dimension_persisted",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.source_resolution_receipt_inputs_remain_missing,
    true,
    "local_corpus_summary.source_resolution_receipt_inputs_remain_missing",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.surrogate_count,
    rows.length,
    "local_corpus_summary.surrogate_count",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.line_level_surrogate_count,
    lineLevelRows.length,
    "local_corpus_summary.line_level_surrogate_count",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.total_only_surrogate_count,
    totalOnlyRows.length,
    "local_corpus_summary.total_only_surrogate_count",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.surrogate_count,
    5,
    "local_corpus_summary.expected_surrogate_count",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.line_level_surrogate_count,
    1,
    "local_corpus_summary.expected_line_level_surrogate_count",
    validationFailures,
  );
  expectValue(
    localCorpusSummary.total_only_surrogate_count,
    4,
    "local_corpus_summary.expected_total_only_surrogate_count",
    validationFailures,
  );
  expectValue(
    validationSummary.surrogate_count,
    rows.length,
    "validation_summary.surrogate_count",
    validationFailures,
  );

  validateArrayEntriesAreRecords(
    arrayValue(artifact.surrogates),
    "surrogate_row",
    validationFailures,
  );

  for (const gate of [
    "mvp_evidence_eligible_count",
    "matching_demo_eligible_count",
    "ocr_benchmark_eligible_count",
    "ready_for_evaluator_count",
    "ready_for_live_proof_count",
  ]) {
    expectValue(validationSummary[gate], 0, `validation_summary.${gate}`, validationFailures);
  }
  expectValue(
    validationSummary.source_resolution_receipt_inputs_remain_missing,
    true,
    "validation_summary.source_resolution_receipt_inputs_remain_missing",
    validationFailures,
  );

  for (const row of rows) {
    const surrogateId = stringValue(row.surrogate_id);

    expectValue(
      row.input_kind,
      "uploaded_receipt_image_surrogate",
      `${surrogateId}.input_kind`,
      validationFailures,
    );
    expectValue(
      row.intended_use,
      "test_only_fixture",
      `${surrogateId}.intended_use`,
      validationFailures,
    );
    expectValue(
      row.store_scope_status,
      "outside_locked_proof_scope",
      `${surrogateId}.store_scope_status`,
      validationFailures,
    );
    expectValue(
      row.locked_store_treatment,
      "surrogate_only_do_not_accept_as_store_evidence",
      `${surrogateId}.locked_store_treatment`,
      validationFailures,
    );
    expectValue(
      row.image_storage_status,
      "raw_image_not_committed",
      `${surrogateId}.image_storage_status`,
      validationFailures,
    );
    expectFalse(
      row.mvp_evidence_eligible,
      `${surrogateId}.mvp_evidence_eligible`,
      validationFailures,
    );
    expectFalse(
      row.matching_demo_eligible,
      `${surrogateId}.matching_demo_eligible`,
      validationFailures,
    );
    expectFalse(
      row.ocr_benchmark_eligible,
      `${surrogateId}.ocr_benchmark_eligible`,
      validationFailures,
    );
    expectFalse(
      row.ready_for_evaluator,
      `${surrogateId}.ready_for_evaluator`,
      validationFailures,
    );
    expectFalse(
      row.ready_for_live_proof,
      `${surrogateId}.ready_for_live_proof`,
      validationFailures,
    );
    expectIncludes(
      row.evidence_rejection_reasons,
      ["outside_locked_proof_scope", "test_surrogate_only"],
      `${surrogateId}.evidence_rejection_reasons`,
      validationFailures,
    );
  }

  return {
    artifactVersion: stringValue(artifact.artifact_version),
    status: stringValue(artifact.status),
    surrogateCount: rows.length,
    lineLevelSurrogateCount: lineLevelRows.length,
    totalOnlySurrogateCount: totalOnlyRows.length,
    evidenceEligibleCount: countTrue(rows, "mvp_evidence_eligible"),
    matchingDemoEligibleCount: countTrue(rows, "matching_demo_eligible"),
    ocrBenchmarkEligibleCount: countTrue(rows, "ocr_benchmark_eligible"),
    evaluatorReadyCount: countTrue(rows, "ready_for_evaluator"),
    liveProofReadyCount: countTrue(rows, "ready_for_live_proof"),
    sourceResolutionUpdateAllowed:
      artifact.source_resolution_evidence_update_allowed === true,
    rawImageCommitted: artifact.raw_image_committed === true,
    rawImagePathPersisted: artifact.raw_image_path_persisted === true,
    rawImageReferencesPersisted:
      localCorpusSummary.raw_image_references_persisted === true,
    pathOrFilenamePersisted: localCorpusSummary.path_or_filename_persisted === true,
    hashOrDimensionPersisted: localCorpusSummary.hash_or_dimension_persisted === true,
    sourceResolutionReceiptInputsRemainMissing:
      localCorpusSummary.source_resolution_receipt_inputs_remain_missing === true,
    blockedNextSteps: arrayValue(artifact.blocked_next_steps).map(String),
    validationFailures: uniqueStrings(validationFailures),
  };
}

function summarizeReceiptLineFixtures(
  loadResult: ReceiptLineFixtureLoadResult,
): ReceiptLineFixtureDiagnosticsComponentSummary {
  if (loadResult.status === "invalid") {
    return {
      artifact: loadResult.artifact,
      totals: { ...ZERO_RECEIPT_TOTALS },
      artifactValidation: loadResult.artifactValidation,
      blockedNextSteps: [...loadResult.blockedNextSteps],
      status: "invalid_receipt_line_fixture_artifact",
      validationFailures: [...loadResult.validationFailures],
      mayUseForMatching: false,
      mayUseForOcrBenchmark: false,
      mayUseForEvaluator: false,
      mayUseForLiveProof: false,
      mayUpdateSourceResolution: false,
    };
  }

  const report = evaluateReceiptIntakeFixtures(loadResult.intakeReceipts);
  const validationFailures: string[] = [...loadResult.validationFailures];

  if (report.status === "invalid_receipt_intake_contract") {
    validationFailures.push("receipt_intake_contract_invalid");
  }

  return {
    artifact: loadResult.artifact,
    totals: report.totals,
    artifactValidation: loadResult.artifactValidation,
    blockedNextSteps: [...loadResult.blockedNextSteps],
    status: report.status,
    validationFailures: uniqueStrings(validationFailures),
    mayUseForMatching: report.mayUseForMatching,
    mayUseForOcrBenchmark: report.mayUseForOcrBenchmark,
    mayUseForEvaluator: report.mayUseForEvaluator,
    mayUseForLiveProof: report.mayUseForLiveProof,
    mayUpdateSourceResolution: report.mayUpdateSourceResolution,
  };
}

function summarizeSourceResolutionReceiptState(
  sourceResolutionEvidence: unknown,
  sourceResolutionSchema: unknown,
): SourceResolutionReceiptStateComponentSummary {
  const validationFailures: string[] = [];
  const evidence = recordValue(sourceResolutionEvidence);
  const schema = recordValue(sourceResolutionSchema);
  const receiptInputs = arrayValue(evidence.receipt_inputs);
  const receiptRows = receiptInputs.filter(isRecord);
  const defs = recordValue(schema.$defs);
  const receiptInputDefinition = recordValue(defs.receiptInput);
  const properties = recordValue(receiptInputDefinition.properties);
  const inputKindProperty = recordValue(properties.input_kind);
  const imageStatusProperty = recordValue(properties.image_status);
  const ocrBenchmarkEligibleProperty = recordValue(properties.ocr_benchmark_eligible);
  const receiptLineRefsProperty = recordValue(properties.receipt_line_refs);
  const requiredFields = arrayValue(receiptInputDefinition.required).map(String);

  if (!isRecord(sourceResolutionEvidence)) {
    validationFailures.push("source_resolution_evidence_must_be_object");
  }
  if (!isRecord(sourceResolutionSchema)) {
    validationFailures.push("source_resolution_schema_must_be_object");
  }

  validateExpectedReceiptRefs(
    receiptInputs,
    receiptRows,
    "source_resolution_receipt_input",
    validationFailures,
  );

  for (const row of receiptRows) {
    const receiptRef = stringValue(row.receipt_ref);

    expectValue(row.input_kind, "missing", `${receiptRef}.input_kind`, validationFailures);
    expectValue(
      row.image_status,
      "not_available",
      `${receiptRef}.image_status`,
      validationFailures,
    );
    expectValue(
      row.privacy_status,
      "blocked",
      `${receiptRef}.privacy_status`,
      validationFailures,
    );
    expectValue(row.line_count, null, `${receiptRef}.line_count`, validationFailures);
    expectValue(
      row.canonical_overlap_count,
      null,
      `${receiptRef}.canonical_overlap_count`,
      validationFailures,
    );
    expectFalse(
      row.near_miss_pressure_present,
      `${receiptRef}.near_miss_pressure_present`,
      validationFailures,
    );
    expectFalse(
      row.verbatim_hebrew_preserved,
      `${receiptRef}.verbatim_hebrew_preserved`,
      validationFailures,
    );
    expectFalse(
      row.ocr_benchmark_eligible,
      `${receiptRef}.ocr_benchmark_eligible`,
      validationFailures,
    );
    expectEmptyArray(
      row.receipt_line_refs,
      `${receiptRef}.receipt_line_refs`,
      validationFailures,
    );
    expectIncludes(
      row.blockers,
      ["receipt_input_missing", "privacy_redaction_not_verified"],
      `${receiptRef}.blockers`,
      validationFailures,
    );

    for (const readinessField of [
      "matching_demo_eligible",
      "ready_for_evaluator",
      "ready_for_live_proof",
    ]) {
      if (row[readinessField] === true) {
        validationFailures.push(`${receiptRef}.${readinessField}_must_not_be_true`);
      }
    }
  }

  if (!isRecord(defs.receiptInput)) {
    validationFailures.push("schema_receipt_input_definition_missing");
  }

  for (const field of [
    "input_kind",
    "image_status",
    "ocr_benchmark_eligible",
    "receipt_line_refs",
  ]) {
    if (!requiredFields.includes(field)) {
      validationFailures.push(`schema_receipt_input_required_field_missing:${field}`);
    }
  }

  expectValue(
    inputKindProperty.const,
    "missing",
    "schema.receiptInput.properties.input_kind.const",
    validationFailures,
  );
  expectValue(
    imageStatusProperty.const,
    "not_available",
    "schema.receiptInput.properties.image_status.const",
    validationFailures,
  );
  expectValue(
    ocrBenchmarkEligibleProperty.const,
    false,
    "schema.receiptInput.properties.ocr_benchmark_eligible.const",
    validationFailures,
  );
  expectValue(
    receiptLineRefsProperty.maxItems,
    0,
    "schema.receiptInput.properties.receipt_line_refs.maxItems",
    validationFailures,
  );

  return {
    artifactVersion: stringValue(evidence.artifact_version),
    scopeStatus: stringValue(evidence.scope_status),
    receiptInputCount: receiptRows.length,
    missingReceiptInputCount: receiptRows.filter(isMissingSourceResolutionReceiptInput).length,
    acceptedReceiptInputCount: receiptRows.filter((row) => row.input_kind !== "missing")
      .length,
    ocrBenchmarkEligibleCount: countTrue(receiptRows, "ocr_benchmark_eligible"),
    receiptLineRefCount: receiptRows.reduce(
      (total, row) => total + arrayValue(row.receipt_line_refs).length,
      0,
    ),
    schemaHasReceiptInputDefinition: isRecord(defs.receiptInput),
    schemaRequiredFields: requiredFields,
    schemaInputKindConst: inputKindProperty.const,
    schemaImageStatusConst: imageStatusProperty.const,
    schemaOcrBenchmarkEligibleConst: ocrBenchmarkEligibleProperty.const,
    schemaReceiptLineRefsMaxItems: receiptLineRefsProperty.maxItems,
    validationFailures: uniqueStrings(validationFailures),
  };
}

function collectInvalidReasons(input: {
  officialReceiptInputs: OfficialReceiptInputsComponentSummary;
  surrogateQuarantine: SurrogateQuarantineComponentSummary;
  receiptLineFixtures: ReceiptLineFixtureDiagnosticsComponentSummary;
  sourceResolutionReceiptState: SourceResolutionReceiptStateComponentSummary;
}): string[] {
  return uniqueStrings([
    ...input.officialReceiptInputs.validationFailures.map(
      (failure) => `official_receipt_inputs:${failure}`,
    ),
    ...input.surrogateQuarantine.validationFailures.map(
      (failure) => `surrogate_quarantine:${failure}`,
    ),
    ...input.receiptLineFixtures.validationFailures.map(
      (failure) => `receipt_line_fixtures:${failure}`,
    ),
    ...input.sourceResolutionReceiptState.validationFailures.map(
      (failure) => `source_resolution_receipt_state:${failure}`,
    ),
    ...promotedOfficialReceiptFlags(input.officialReceiptInputs),
    ...promotedSurrogateFlags(input.surrogateQuarantine),
    ...promotedReceiptLineFixtureFlags(input.receiptLineFixtures),
    ...promotedSourceResolutionFlags(input.sourceResolutionReceiptState),
  ]);
}

function collectBlockers(input: {
  officialReceiptInputs: OfficialReceiptInputsComponentSummary;
  surrogateQuarantine: SurrogateQuarantineComponentSummary;
  receiptLineFixtures: ReceiptLineFixtureDiagnosticsComponentSummary;
  sourceResolutionReceiptState: SourceResolutionReceiptStateComponentSummary;
}): string[] {
  return uniqueStrings([
    ...input.officialReceiptInputs.collectionBlockers.map(
      (blocker) => `official_receipt_inputs:${blocker}`,
    ),
    ...input.officialReceiptInputs.blockedNextSteps.map(
      (blocker) => `official_receipt_inputs:${blocker}`,
    ),
    ...input.surrogateQuarantine.blockedNextSteps.map(
      (blocker) => `surrogate_quarantine:${blocker}`,
    ),
    ...input.receiptLineFixtures.blockedNextSteps.map(
      (blocker) => `receipt_line_fixtures:${blocker}`,
    ),
    "official_receipt_inputs_missing",
    "surrogate_receipts_quarantined",
    "receipt_line_fixtures_test_only",
    "source_resolution_receipt_inputs_missing",
    "ocr_benchmark_blocked",
    "runtime_matching_blocked",
    "evaluator_and_live_proof_blocked",
  ]);
}

function promotedOfficialReceiptFlags(
  summary: OfficialReceiptInputsComponentSummary,
): string[] {
  const failures: string[] = [];

  for (const [key, value] of Object.entries({
    acceptedInputCount: summary.acceptedInputCount,
    matchingDemoEligibleCount: summary.matchingDemoEligibleCount,
    ocrBenchmarkEligibleCount: summary.ocrBenchmarkEligibleCount,
    evaluatorReadyCount: summary.evaluatorReadyCount,
    liveProofReadyCount: summary.liveProofReadyCount,
  })) {
    if (value > 0) {
      failures.push(`official_receipt_input_promotion:${key}`);
    }
  }

  for (const [key, value] of Object.entries({
    sourceResolutionUpdateAllowed: summary.sourceResolutionUpdateAllowed,
    sourceResolutionSchemaUpdateAllowed: summary.sourceResolutionSchemaUpdateAllowed,
    receiptInputDataPresent: summary.receiptInputDataPresent,
    agentInventionAllowed: summary.agentInventionAllowed,
  })) {
    if (value) {
      failures.push(`promoted_flag:officialReceiptInputs.${key}`);
    }
  }

  return failures;
}

function promotedSurrogateFlags(summary: SurrogateQuarantineComponentSummary): string[] {
  const failures: string[] = [];

  for (const [key, value] of Object.entries({
    evidenceEligibleCount: summary.evidenceEligibleCount,
    matchingDemoEligibleCount: summary.matchingDemoEligibleCount,
    ocrBenchmarkEligibleCount: summary.ocrBenchmarkEligibleCount,
    evaluatorReadyCount: summary.evaluatorReadyCount,
    liveProofReadyCount: summary.liveProofReadyCount,
  })) {
    if (value > 0) {
      failures.push(`surrogate_promotion:${key}`);
    }
  }

  for (const [key, value] of Object.entries({
    sourceResolutionUpdateAllowed: summary.sourceResolutionUpdateAllowed,
    rawImageCommitted: summary.rawImageCommitted,
    rawImagePathPersisted: summary.rawImagePathPersisted,
    rawImageReferencesPersisted: summary.rawImageReferencesPersisted,
    pathOrFilenamePersisted: summary.pathOrFilenamePersisted,
    hashOrDimensionPersisted: summary.hashOrDimensionPersisted,
  })) {
    if (value) {
      failures.push(`promoted_flag:surrogateQuarantine.${key}`);
    }
  }

  if (!summary.sourceResolutionReceiptInputsRemainMissing) {
    failures.push("surrogate_quarantine_source_resolution_inputs_not_missing");
  }

  return failures;
}

function promotedReceiptLineFixtureFlags(
  summary: ReceiptLineFixtureDiagnosticsComponentSummary,
): string[] {
  const failures: string[] = [];

  if (
    summary.status === "invalid_receipt_line_fixture_artifact" ||
    summary.status === "invalid_receipt_intake_contract"
  ) {
    failures.push(`receipt_line_fixture_status:${summary.status}`);
  }

  for (const [key, value] of Object.entries({
    mayUseForMatching: summary.mayUseForMatching,
    mayUseForOcrBenchmark: summary.mayUseForOcrBenchmark,
    mayUseForEvaluator: summary.mayUseForEvaluator,
    mayUseForLiveProof: summary.mayUseForLiveProof,
    mayUpdateSourceResolution: summary.mayUpdateSourceResolution,
  })) {
    if (value) {
      failures.push(`promoted_flag:receiptLineFixtures.${key}`);
    }
  }

  return failures;
}

function promotedSourceResolutionFlags(
  summary: SourceResolutionReceiptStateComponentSummary,
): string[] {
  const failures: string[] = [];

  for (const [key, value] of Object.entries({
    acceptedReceiptInputCount: summary.acceptedReceiptInputCount,
    ocrBenchmarkEligibleCount: summary.ocrBenchmarkEligibleCount,
    receiptLineRefCount: summary.receiptLineRefCount,
  })) {
    if (value > 0) {
      failures.push(`source_resolution_receipt_promotion:${key}`);
    }
  }

  if (!summary.schemaHasReceiptInputDefinition) {
    failures.push("source_resolution_schema_receipt_input_definition_missing");
  }

  return failures;
}

function parseJson(filePath: string): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid receipt-input contract JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function validateExpectedReceiptRefs(
  rawRows: unknown[],
  rows: Record<string, unknown>[],
  label: string,
  failures: string[],
): void {
  const refs = rows.map((row) => stringValue(row.receipt_ref));

  expectValue(
    rawRows.length,
    OFFICIAL_RECEIPT_REFS.length,
    `${label}.raw_count`,
    failures,
  );
  expectValue(rows.length, OFFICIAL_RECEIPT_REFS.length, `${label}.count`, failures);
  validateArrayEntriesAreRecords(rawRows, label, failures);

  for (const expectedRef of OFFICIAL_RECEIPT_REFS) {
    if (!refs.includes(expectedRef)) {
      failures.push(`${label}_missing:${expectedRef}`);
    }
  }

  for (const ref of refs) {
    if (!OFFICIAL_RECEIPT_REFS.includes(ref as (typeof OFFICIAL_RECEIPT_REFS)[number])) {
      failures.push(`${label}_unexpected:${ref || "<missing>"}`);
    }
  }

  for (const ref of refs) {
    if (refs.indexOf(ref) !== refs.lastIndexOf(ref)) {
      failures.push(`${label}_duplicate:${ref || "<missing>"}`);
    }
  }
}

function validateArrayEntriesAreRecords(
  rows: unknown[],
  label: string,
  failures: string[],
): void {
  rows.forEach((row, index) => {
    if (!isRecord(row)) {
      failures.push(`${label}_entry_must_be_object:${index}`);
    }
  });
}

function isMissingOfficialReceiptInput(row: Record<string, unknown>): boolean {
  return (
    row.collection_status === "not_collected" &&
    row.input_present === false &&
    row.input_kind === "missing" &&
    row.image_status === "not_available" &&
    row.matching_demo_eligible === false &&
    row.ocr_benchmark_eligible === false &&
    row.ready_for_evaluator === false &&
    row.ready_for_live_proof === false &&
    arrayValue(row.receipt_line_refs).length === 0
  );
}

function isMissingSourceResolutionReceiptInput(row: Record<string, unknown>): boolean {
  return (
    row.input_kind === "missing" &&
    row.image_status === "not_available" &&
    row.privacy_status === "blocked" &&
    row.line_count === null &&
    row.canonical_overlap_count === null &&
    row.near_miss_pressure_present === false &&
    row.verbatim_hebrew_preserved === false &&
    row.ocr_benchmark_eligible === false &&
    arrayValue(row.receipt_line_refs).length === 0
  );
}

function expectValue(
  actual: unknown,
  expected: unknown,
  label: string,
  failures: string[],
): void {
  if (actual !== expected) {
    failures.push(`${label}_mismatch`);
  }
}

function expectFalse(actual: unknown, label: string, failures: string[]): void {
  if (actual !== false) {
    failures.push(`${label}_must_be_false`);
  }
}

function expectEmptyArray(actual: unknown, label: string, failures: string[]): void {
  if (!Array.isArray(actual)) {
    failures.push(`${label}_must_be_array`);
    return;
  }

  if (actual.length !== 0) {
    failures.push(`${label}_must_be_empty`);
  }
}

function expectIncludes(
  actual: unknown,
  expectedValues: readonly string[],
  label: string,
  failures: string[],
): void {
  const values = Array.isArray(actual) ? actual.map(String) : [];

  if (!Array.isArray(actual)) {
    failures.push(`${label}_must_be_array`);
    return;
  }

  for (const expected of expectedValues) {
    if (!values.includes(expected)) {
      failures.push(`${label}_missing:${expected}`);
    }
  }
}

function countTrue(rows: Record<string, unknown>[], field: string): number {
  return rows.filter((row) => row[field] === true).length;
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
