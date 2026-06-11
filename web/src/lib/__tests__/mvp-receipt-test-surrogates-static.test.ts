import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface ReceiptSurrogateLine {
  line_id: string;
  raw_name: string;
  normalized_hint: string;
  line_type: string;
  item_code: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  line_total: number;
  transcription_confidence: string;
}

interface ReceiptSurrogate {
  [key: string]: unknown;
  surrogate_id: string;
  chain_key: "shufersal" | "rami_levy" | "unknown_other";
  input_kind: "uploaded_receipt_image_surrogate";
  intended_use: "test_only_fixture";
  observed_store_label: string;
  observed_store_confidence: string;
  store_scope_status: "outside_locked_proof_scope";
  locked_store_ref_for_test_context: string;
  locked_store_treatment: "surrogate_only_do_not_accept_as_store_evidence";
  mvp_evidence_eligible: false;
  matching_demo_eligible: false;
  ocr_benchmark_eligible: false;
  ready_for_evaluator: false;
  ready_for_live_proof: false;
  line_count_status: "below_contract_visible_count" | "not_transcribed_total_observed_only";
  line_transcription_status?: "not_transcribed_total_observed_only";
  visible_line_count: number;
  required_lines_min: 12;
  required_lines_max: 20;
  canonical_overlap_status: "not_verified";
  canonical_overlap_count: number | null;
  canonical_overlap_min: 8;
  near_miss_pressure_status: "not_verified";
  required_near_miss_pressure: string;
  privacy_status: "redaction_observed_but_not_reviewed" | "privacy_not_formally_reviewed";
  image_storage_status: "raw_image_not_committed";
  transcription_source: "manual_visual_inspection" | "not_transcribed";
  receipt_total_observed: number;
  paid_total_observed: number;
  visible_lines: ReceiptSurrogateLine[];
  evidence_rejection_reasons: string[];
  notes: string;
}

interface LocalCorpusSummary {
  coverage_basis: "ignored_local_receipt_corpus_unique_images";
  unique_local_image_surrogate_count: 5;
  surrogate_count: 5;
  line_level_surrogate_count: 1;
  total_only_surrogate_count: 4;
  raw_image_references_persisted: false;
  path_or_filename_persisted: false;
  hash_or_dimension_persisted: false;
  source_resolution_receipt_inputs_remain_missing: true;
}

interface ReceiptSurrogateArtifact {
  artifact_version: "1.1";
  status: "test_only_not_evidence";
  source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json";
  receipt_collection_contract_ref: "docs/data/mvp-receipt-input-collection-contract.md";
  source_resolution_evidence_update_allowed: false;
  raw_image_committed: false;
  raw_image_path_persisted: false;
  local_corpus_summary: LocalCorpusSummary;
  surrogates: ReceiptSurrogate[];
  validation_summary: {
    surrogate_count: 5;
    mvp_evidence_eligible_count: 0;
    matching_demo_eligible_count: 0;
    ocr_benchmark_eligible_count: 0;
    ready_for_evaluator_count: 0;
    ready_for_live_proof_count: 0;
    source_resolution_receipt_inputs_remain_missing: true;
  };
  blocked_next_steps: string[];
}

interface SourceReceiptInput {
  receipt_ref: string;
  input_kind: string;
  image_status: string;
  ocr_benchmark_eligible: boolean;
  receipt_line_refs: string[];
}

interface SourceResolutionEvidence {
  receipt_inputs: SourceReceiptInput[];
}

const repoRoot = path.join(process.cwd(), "..");
const surrogatePath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
const surrogateSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-test-surrogates.schema.json",
);
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const touchedDocPaths = [
  "docs/data/mvp-source-resolution-evidence.md",
  "docs/data/mvp-source-resolution-inspection-log.md",
  "docs/STATUS.md",
].map((docPath) => path.join(repoRoot, docPath));

const surrogateText = readFileSync(surrogatePath, "utf8");
const surrogateSchemaText = readFileSync(surrogateSchemaPath, "utf8");
const receiptSurrogates = JSON.parse(surrogateText) as ReceiptSurrogateArtifact;
const surrogateSchema = JSON.parse(surrogateSchemaText) as Record<string, unknown>;
const sourceEvidence = JSON.parse(
  readFileSync(sourceEvidencePath, "utf8"),
) as SourceResolutionEvidence;

const expectedReceiptRefs = [
  "receipt_shufersal_demo_01",
  "receipt_shufersal_demo_02",
  "receipt_rami_levy_demo_01",
  "receipt_rami_levy_demo_02",
];

const expectedSurrogateIds = [
  "receipt_surrogate_shufersal_uploaded_20260610_01",
  "receipt_surrogate_shufersal_uploaded_20260610_02",
  "receipt_surrogate_unknown_uploaded_20260610_03",
  "receipt_surrogate_rami_levy_uploaded_20260610_04",
  "receipt_surrogate_rami_levy_uploaded_20260610_05",
];

const expectedTotalOnlySurrogateTotals = new Map([
  ["receipt_surrogate_shufersal_uploaded_20260610_02", 691.71],
  ["receipt_surrogate_unknown_uploaded_20260610_03", 502.33],
  ["receipt_surrogate_rami_levy_uploaded_20260610_04", 47.7],
  ["receipt_surrogate_rami_levy_uploaded_20260610_05", 327.0],
]);

const expectedSurrogateIdentityPins = new Map([
  [
    "receipt_surrogate_shufersal_uploaded_20260610_01",
    {
      chain_key: "shufersal",
      locked_store_ref_for_test_context: "store_shufersal_express_ramat_gan_haraa_152",
    },
  ],
  [
    "receipt_surrogate_shufersal_uploaded_20260610_02",
    {
      chain_key: "shufersal",
      locked_store_ref_for_test_context: "store_shufersal_express_ramat_gan_haraa_152",
    },
  ],
  [
    "receipt_surrogate_unknown_uploaded_20260610_03",
    {
      chain_key: "unknown_other",
      locked_store_ref_for_test_context: "store_shufersal_express_ramat_gan_haraa_152",
    },
  ],
  [
    "receipt_surrogate_rami_levy_uploaded_20260610_04",
    {
      chain_key: "rami_levy",
      locked_store_ref_for_test_context: "store_rami_levy_ramat_hahayal_dvora_127",
    },
  ],
  [
    "receipt_surrogate_rami_levy_uploaded_20260610_05",
    {
      chain_key: "rami_levy",
      locked_store_ref_for_test_context: "store_rami_levy_ramat_hahayal_dvora_127",
    },
  ],
]);

function sumVisibleLineTotals(surrogate: ReceiptSurrogate) {
  return surrogate.visible_lines.reduce((total, line) => total + line.line_total, 0);
}

function getSurrogate(surrogateId: string) {
  const surrogate = receiptSurrogates.surrogates.find(
    (candidate) => candidate.surrogate_id === surrogateId,
  );

  expect(surrogate).toBeDefined();
  return surrogate as ReceiptSurrogate;
}

describe("MVP receipt test surrogate artifact", () => {
  it("keeps the top-level contract test-only and source-resolution immutable", () => {
    expect(receiptSurrogates).toMatchObject({
      artifact_version: "1.1",
      status: "test_only_not_evidence",
      source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json",
      receipt_collection_contract_ref: "docs/data/mvp-receipt-input-collection-contract.md",
      source_resolution_evidence_update_allowed: false,
      raw_image_committed: false,
      raw_image_path_persisted: false,
    });
    expect(receiptSurrogates.local_corpus_summary).toEqual({
      coverage_basis: "ignored_local_receipt_corpus_unique_images",
      unique_local_image_surrogate_count: 5,
      surrogate_count: 5,
      line_level_surrogate_count: 1,
      total_only_surrogate_count: 4,
      raw_image_references_persisted: false,
      path_or_filename_persisted: false,
      hash_or_dimension_persisted: false,
      source_resolution_receipt_inputs_remain_missing: true,
    });
    expect(receiptSurrogates.validation_summary).toEqual({
      surrogate_count: 5,
      mvp_evidence_eligible_count: 0,
      matching_demo_eligible_count: 0,
      ocr_benchmark_eligible_count: 0,
      ready_for_evaluator_count: 0,
      ready_for_live_proof_count: 0,
      source_resolution_receipt_inputs_remain_missing: true,
    });
    expect(receiptSurrogates.blocked_next_steps).toEqual([
      "source_resolution_evidence_promotion",
      "ocr_provider_integration",
      "seed_or_import_db_writes",
      "evaluator_or_live_proof_use",
      "api_frontend_runtime_matching",
      "railway_or_deployment_changes",
    ]);
  });

  it("keeps the schema strict at every machine-readable boundary", () => {
    expect(surrogateSchema.additionalProperties).toBe(false);
    expect(surrogateSchema).toHaveProperty(
      "$defs.localCorpusSummary.additionalProperties",
      false,
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.lineLevelSurrogate.additionalProperties",
      false,
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.totalOnlySurrogate.additionalProperties",
      false,
    );
    expect(surrogateSchema).toHaveProperty("$defs.visibleLine.additionalProperties", false);
    expect(surrogateSchema).toHaveProperty(
      "$defs.validationSummary.additionalProperties",
      false,
    );
    expect(surrogateSchema).toHaveProperty(
      "properties.status.const",
      "test_only_not_evidence",
    );
    expect(surrogateSchema).toHaveProperty(
      "properties.local_corpus_summary.$ref",
      "#/$defs/localCorpusSummary",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.localCorpusSummary.properties.surrogate_count.const",
      5,
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.localCorpusSummary.properties.total_only_surrogate_count.const",
      4,
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.localCorpusSummary.properties.path_or_filename_persisted.const",
      false,
    );
    expect(surrogateSchema).toHaveProperty(
      "properties.source_resolution_evidence_update_allowed.const",
      false,
    );
    expect(surrogateSchema).toHaveProperty("properties.surrogates.minItems", 5);
    expect(surrogateSchema).toHaveProperty("properties.surrogates.maxItems", 5);
    expect(surrogateSchema).toHaveProperty(
      "properties.surrogates.prefixItems.0.allOf.0.$ref",
      "#/$defs/lineLevelSurrogate",
    );
    for (const index of [1, 2, 3, 4]) {
      expect(surrogateSchema).toHaveProperty(
        `properties.surrogates.prefixItems.${index}.allOf.0.$ref`,
        "#/$defs/totalOnlySurrogate",
      );
      expect(surrogateSchema).toHaveProperty(
        `properties.surrogates.prefixItems.${index}.allOf.1.properties.surrogate_id.const`,
        expectedSurrogateIds[index],
      );
    }
    for (const [index, surrogateId] of expectedSurrogateIds.entries()) {
      const expectedIdentity = expectedSurrogateIdentityPins.get(surrogateId);

      expect(expectedIdentity).toBeDefined();
      expect(surrogateSchema).toHaveProperty(
        `properties.surrogates.prefixItems.${index}.allOf.1.properties.chain_key.const`,
        expectedIdentity?.chain_key,
      );
      expect(surrogateSchema).toHaveProperty(
        `properties.surrogates.prefixItems.${index}.allOf.1.properties.locked_store_ref_for_test_context.const`,
        expectedIdentity?.locked_store_ref_for_test_context,
      );
    }
    expect(surrogateSchema).toHaveProperty("properties.raw_image_committed.const", false);
    expect(surrogateSchema).toHaveProperty("properties.raw_image_path_persisted.const", false);
    expect(surrogateSchema).toHaveProperty(
      "properties.surrogates.prefixItems.0.allOf.1.properties.surrogate_id.const",
      "receipt_surrogate_shufersal_uploaded_20260610_01",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.lineLevelSurrogate.properties.store_scope_status.const",
      "outside_locked_proof_scope",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.totalOnlySurrogate.properties.store_scope_status.const",
      "outside_locked_proof_scope",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.lineLevelSurrogate.properties.locked_store_treatment.const",
      "surrogate_only_do_not_accept_as_store_evidence",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.totalOnlySurrogate.properties.locked_store_treatment.const",
      "surrogate_only_do_not_accept_as_store_evidence",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.totalOnlySurrogate.properties.line_transcription_status.const",
      "not_transcribed_total_observed_only",
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.totalOnlySurrogate.properties.visible_line_count.const",
      0,
    );
    expect(surrogateSchema).toHaveProperty(
      "$defs.totalOnlySurrogate.properties.transcription_source.const",
      "not_transcribed",
    );
  });

  it("quarantines all local receipt surrogates from evidence, OCR, evaluator, and live proof use", () => {
    expect(receiptSurrogates.surrogates).toHaveLength(5);
    expect(receiptSurrogates.surrogates.map((surrogate) => surrogate.surrogate_id)).toEqual(
      expectedSurrogateIds,
    );
    expect(
      new Set(receiptSurrogates.surrogates.map((surrogate) => surrogate.surrogate_id)).size,
    ).toBe(expectedSurrogateIds.length);

    for (const surrogate of receiptSurrogates.surrogates) {
      const expectedIdentity = expectedSurrogateIdentityPins.get(surrogate.surrogate_id);

      expect(expectedIdentity).toBeDefined();
      expect(surrogate).toMatchObject({
        ...expectedIdentity,
        input_kind: "uploaded_receipt_image_surrogate",
        intended_use: "test_only_fixture",
        store_scope_status: "outside_locked_proof_scope",
        locked_store_treatment: "surrogate_only_do_not_accept_as_store_evidence",
        mvp_evidence_eligible: false,
        matching_demo_eligible: false,
        ocr_benchmark_eligible: false,
        ready_for_evaluator: false,
        ready_for_live_proof: false,
        required_lines_min: 12,
        required_lines_max: 20,
        canonical_overlap_status: "not_verified",
        canonical_overlap_count: null,
        canonical_overlap_min: 8,
        near_miss_pressure_status: "not_verified",
        image_storage_status: "raw_image_not_committed",
      });
      expect([
        "redaction_observed_but_not_reviewed",
        "privacy_not_formally_reviewed",
      ]).toContain(surrogate.privacy_status);
      expect(["manual_visual_inspection", "not_transcribed"]).toContain(
        surrogate.transcription_source,
      );
      expect(surrogate.evidence_rejection_reasons).toEqual(
        expect.arrayContaining([
          "outside_locked_proof_scope",
          "canonical_overlap_not_verified",
          "near_miss_pressure_not_verified",
          "privacy_redaction_not_formally_reviewed",
          "test_surrogate_only",
        ]),
      );
    }
  });

  it("keeps the first uploaded receipt as the original line-level surrogate", () => {
    const surrogate = getSurrogate("receipt_surrogate_shufersal_uploaded_20260610_01");

    expect(surrogate).toMatchObject({
      line_count_status: "below_contract_visible_count",
      visible_line_count: 4,
      receipt_total_observed: 18.36,
      paid_total_observed: 18.36,
    });
    expect(surrogate.evidence_rejection_reasons).toContain(
      "below_contract_visible_line_count",
    );
    expect(surrogate.visible_lines).toHaveLength(surrogate.visible_line_count);
    expect(sumVisibleLineTotals(surrogate)).toBeCloseTo(surrogate.receipt_total_observed, 2);
    expect(surrogate.receipt_total_observed).toBeCloseTo(surrogate.paid_total_observed, 2);
  });

  it("keeps the added uploaded receipts total-only until reviewed transcription exists", () => {
    const totalOnlySurrogates = receiptSurrogates.surrogates.filter(
      (surrogate) => surrogate.line_count_status === "not_transcribed_total_observed_only",
    );

    expect(totalOnlySurrogates).toHaveLength(4);

    for (const [surrogateId, expectedTotal] of expectedTotalOnlySurrogateTotals) {
      const surrogate = getSurrogate(surrogateId);

      expect(surrogate).toMatchObject({
        line_count_status: "not_transcribed_total_observed_only",
        line_transcription_status: "not_transcribed_total_observed_only",
        visible_line_count: 0,
        transcription_source: "not_transcribed",
        receipt_total_observed: expectedTotal,
        paid_total_observed: expectedTotal,
      });
      expect(surrogate.evidence_rejection_reasons).toContain("line_items_not_transcribed");
      expect(surrogate.visible_lines).toEqual([]);
      expect(surrogate.receipt_total_observed).toBeCloseTo(surrogate.paid_total_observed, 2);
    }
  });

  it("does not persist raw uploaded image paths or image artifact references", () => {
    const searchableTexts = [
      surrogateText,
      surrogateSchemaText,
      ...touchedDocPaths.map((docPath) => readFileSync(docPath, "utf8")),
    ].map((content) => content.toLowerCase());
    const forbiddenFragments = [
      "/" + "tmp" + "/",
      "codex-" + "remote-attachments",
      "receipt-" + "sample",
      "receipts" + "/",
      "." + "jpg",
      "." + "jpeg",
      "." + "png",
      "benchmark_" + "ready",
      "mvp_" + "ready",
      "api_" + "ready",
      "accepted_" + "receipt_evidence",
    ];

    for (const searchText of searchableTexts) {
      for (const forbidden of forbiddenFragments) {
        expect(searchText).not.toContain(forbidden);
      }
    }
  });

  it("keeps source-resolution receipt inputs exactly missing and OCR-ineligible", () => {
    const receiptRefs = sourceEvidence.receipt_inputs
      .map((receiptInput) => receiptInput.receipt_ref)
      .sort();

    expect(receiptRefs).toEqual([...expectedReceiptRefs].sort());

    for (const receiptRef of expectedReceiptRefs) {
      const receiptInput = sourceEvidence.receipt_inputs.find(
        (candidate) => candidate.receipt_ref === receiptRef,
      );

      expect(receiptInput).toMatchObject({
        receipt_ref: receiptRef,
        input_kind: "missing",
        image_status: "not_available",
        ocr_benchmark_eligible: false,
        receipt_line_refs: [],
      });
    }
  });

  it("does not join surrogate rows to official source-resolution receipt refs", () => {
    for (const surrogate of receiptSurrogates.surrogates) {
      for (const receiptRef of expectedReceiptRefs) {
        expect(Object.values(surrogate)).not.toContain(receiptRef);
      }
    }
  });
});
