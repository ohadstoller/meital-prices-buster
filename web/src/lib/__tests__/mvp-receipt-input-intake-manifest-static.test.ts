import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type ReceiptRef =
  | "receipt_shufersal_demo_01"
  | "receipt_shufersal_demo_02"
  | "receipt_rami_levy_demo_01"
  | "receipt_rami_levy_demo_02";

interface ReceiptPlaceholder {
  receipt_ref: ReceiptRef;
  chain_key: string;
  store_ref: string;
  accepted_input_kinds: string[];
  collection_status: "not_collected";
  input_present: false;
  input_kind: "missing";
  image_status: "not_available";
  privacy_gate_status: "blocked_until_redaction_review";
  redaction_required: true;
  matching_demo_eligible: false;
  ocr_benchmark_eligible: false;
  ready_for_evaluator: false;
  ready_for_live_proof: false;
  receipt_line_refs: string[];
  line_count: null;
  canonical_overlap_count: null;
  near_miss_pressure_present: false;
  required_lines_min: 12;
  required_lines_max: 20;
  canonical_overlap_min: 8;
  required_near_miss_pressure: string;
  manual_demo_allowed: true;
  manual_demo_must_be_user_provided: true;
  agent_may_generate_manual_demo_lines: false;
  verbatim_hebrew_required: true;
  manual_demo_ocr_benchmark_eligible: false;
  source_resolution_receipt_state: "missing";
  blockers: string[];
}

interface IntakeManifest {
  artifact_version: "1.0";
  status: "collection_ready_no_inputs";
  evidence_state: "all_receipt_inputs_missing";
  source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json";
  source_resolution_schema_ref: "docs/data/mvp-source-resolution-evidence.schema.json";
  collection_contract_ref: "docs/data/mvp-receipt-input-collection-contract.md";
  surrogate_ref: "docs/data/mvp-receipt-test-surrogates.json";
  source_resolution_evidence_update_allowed: false;
  source_resolution_schema_update_allowed: false;
  receipt_input_data_present: false;
  agent_invention_allowed: false;
  accepted_input_kinds: string[];
  global_requirements: {
    required_lines_min: 12;
    required_lines_max: 20;
    canonical_overlap_min: 8;
    real_receipt_requirements: {
      redaction_required: true;
      metadata_stripping_required: true;
      raw_unredacted_receipt_commit_allowed: false;
      product_area_must_remain_readable: true;
    };
    manual_demo_requirements: {
      manual_demo_allowed: true;
      manual_demo_must_be_user_provided: true;
      agent_may_generate_manual_demo_lines: false;
      verbatim_hebrew_required: true;
      manual_demo_ocr_benchmark_eligible: false;
    };
  };
  official_receipt_placeholders: ReceiptPlaceholder[];
  collection_blockers: string[];
  blocked_next_steps: string[];
}

interface SourceReceiptInput {
  receipt_ref: string;
  chain_key: string;
  store_ref: string;
  input_kind: string;
  image_status: string;
  ocr_benchmark_eligible: boolean;
  receipt_line_refs: string[];
}

interface SourceResolutionEvidence {
  artifact_version: "1.3";
  receipt_inputs: SourceReceiptInput[];
}

interface ReceiptSurrogateArtifact {
  status: "test_only_not_evidence";
  surrogates: Array<{
    surrogate_id: string;
  }>;
}

const repoRoot = path.join(process.cwd(), "..");
const manifestPath = path.join(repoRoot, "docs/data/mvp-receipt-input-intake-manifest.json");
const manifestSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-intake-manifest.schema.json",
);
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const sourceSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.schema.json",
);
const surrogatePath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");

const manifestText = readFileSync(manifestPath, "utf8");
const manifestSchemaText = readFileSync(manifestSchemaPath, "utf8");
const sourceSchema = JSON.parse(readFileSync(sourceSchemaPath, "utf8")) as Record<string, unknown>;
const manifest = JSON.parse(manifestText) as IntakeManifest;
const manifestSchema = JSON.parse(manifestSchemaText) as Record<string, unknown>;
const sourceEvidence = JSON.parse(
  readFileSync(sourceEvidencePath, "utf8"),
) as SourceResolutionEvidence;
const surrogate = JSON.parse(readFileSync(surrogatePath, "utf8")) as ReceiptSurrogateArtifact;

const expectedReceiptRefs: ReceiptRef[] = [
  "receipt_shufersal_demo_01",
  "receipt_shufersal_demo_02",
  "receipt_rami_levy_demo_01",
  "receipt_rami_levy_demo_02",
];

const expectedMappings = {
  receipt_shufersal_demo_01: {
    chain_key: "shufersal",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
    required_near_miss_pressure: "dairy percent or package-size conflict",
  },
  receipt_shufersal_demo_02: {
    chain_key: "shufersal",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
    required_near_miss_pressure: "private-label, variant, or multipack conflict",
  },
  receipt_rami_levy_demo_01: {
    chain_key: "rami_levy",
    store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
    required_near_miss_pressure: "dairy percent or package-size conflict",
  },
  receipt_rami_levy_demo_02: {
    chain_key: "rami_levy",
    store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
    required_near_miss_pressure: "private-label, weighted/internal, or multipack conflict",
  },
} satisfies Record<ReceiptRef, Pick<ReceiptPlaceholder, "chain_key" | "store_ref" | "required_near_miss_pressure">>;

const acceptedInputKinds = ["real_redacted_receipt", "manual_demo_lines"];
const collectionBlockers = [
  "receipt_inputs_missing",
  "privacy_redaction_not_verified",
  "canonical_overlap_not_verified",
  "near_miss_pressure_not_verified",
  "manual_demo_lines_not_user_provided",
  "source_resolution_evidence_version_not_updated_for_accepted_inputs",
  "gold_labels_not_reviewed",
  "evaluator_and_live_proof_blocked",
];
const blockedNextSteps = [
  "source_resolution_evidence_promotion",
  "ocr_provider_integration",
  "seed_or_import_db_writes",
  "evaluator_or_live_proof_use",
  "api_frontend_runtime_matching",
  "railway_or_deployment_changes",
];

function sourceReceiptInput(receiptRef: string) {
  const receiptInput = sourceEvidence.receipt_inputs.find(
    (candidate) => candidate.receipt_ref === receiptRef,
  );

  if (!receiptInput) {
    throw new Error(`Missing source receipt input ${receiptRef}.`);
  }

  return receiptInput;
}

describe("MVP receipt input intake manifest", () => {
  it("keeps the top-level contract collection-ready but input-empty", () => {
    expect(manifest).toMatchObject({
      artifact_version: "1.0",
      status: "collection_ready_no_inputs",
      evidence_state: "all_receipt_inputs_missing",
      source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json",
      source_resolution_schema_ref: "docs/data/mvp-source-resolution-evidence.schema.json",
      collection_contract_ref: "docs/data/mvp-receipt-input-collection-contract.md",
      surrogate_ref: "docs/data/mvp-receipt-test-surrogates.json",
      source_resolution_evidence_update_allowed: false,
      source_resolution_schema_update_allowed: false,
      receipt_input_data_present: false,
      agent_invention_allowed: false,
    });
    expect(manifest.accepted_input_kinds).toEqual(acceptedInputKinds);
    expect(manifest.collection_blockers).toEqual(collectionBlockers);
    expect(manifest.blocked_next_steps).toEqual(blockedNextSteps);
  });

  it("keeps the schema strict at every manifest object boundary", () => {
    expect(manifestSchema.additionalProperties).toBe(false);
    expect(manifestSchema).toHaveProperty("$defs.globalRequirements.additionalProperties", false);
    expect(manifestSchema).toHaveProperty(
      "$defs.realReceiptRequirements.additionalProperties",
      false,
    );
    expect(manifestSchema).toHaveProperty(
      "$defs.manualDemoRequirements.additionalProperties",
      false,
    );
    expect(manifestSchema).toHaveProperty("$defs.receiptPlaceholder.additionalProperties", false);
    expect(manifestSchema).toHaveProperty("properties.status.const", "collection_ready_no_inputs");
    expect(manifestSchema).toHaveProperty(
      "properties.source_resolution_evidence_update_allowed.const",
      false,
    );
    expect(manifestSchema).toHaveProperty(
      "properties.source_resolution_schema_update_allowed.const",
      false,
    );
    expect(manifestSchema).toHaveProperty("properties.receipt_input_data_present.const", false);
    expect(manifestSchema).toHaveProperty("properties.agent_invention_allowed.const", false);
    expect(manifestSchema).toHaveProperty(
      "properties.official_receipt_placeholders.minItems",
      4,
    );
    expect(manifestSchema).toHaveProperty(
      "properties.official_receipt_placeholders.maxItems",
      4,
    );
  });

  it("enumerates exactly the official receipt placeholders and locked stores", () => {
    expect(manifest.official_receipt_placeholders).toHaveLength(4);
    expect(manifest.official_receipt_placeholders.map((row) => row.receipt_ref)).toEqual(
      expectedReceiptRefs,
    );

    for (const placeholder of manifest.official_receipt_placeholders) {
      expect(placeholder).toMatchObject(expectedMappings[placeholder.receipt_ref]);
      expect(placeholder.accepted_input_kinds).toEqual(acceptedInputKinds);
      expect(placeholder.required_lines_min).toBe(12);
      expect(placeholder.required_lines_max).toBe(20);
      expect(placeholder.canonical_overlap_min).toBe(8);
    }
  });

  it("keeps every receipt placeholder missing and ineligible for downstream use", () => {
    for (const placeholder of manifest.official_receipt_placeholders) {
      expect(placeholder).toMatchObject({
        collection_status: "not_collected",
        input_present: false,
        input_kind: "missing",
        image_status: "not_available",
        privacy_gate_status: "blocked_until_redaction_review",
        matching_demo_eligible: false,
        ocr_benchmark_eligible: false,
        ready_for_evaluator: false,
        ready_for_live_proof: false,
        receipt_line_refs: [],
        line_count: null,
        canonical_overlap_count: null,
        near_miss_pressure_present: false,
        source_resolution_receipt_state: "missing",
      });
      expect(placeholder.blockers).toEqual([
        "receipt_input_missing",
        "privacy_redaction_not_verified",
        "canonical_overlap_not_verified",
        "near_miss_pressure_not_verified",
        "manual_demo_lines_not_user_provided",
      ]);
    }
  });

  it("requires manual demo inputs to be user-provided and never agent-generated", () => {
    expect(manifest.global_requirements.manual_demo_requirements).toEqual({
      manual_demo_allowed: true,
      manual_demo_must_be_user_provided: true,
      agent_may_generate_manual_demo_lines: false,
      verbatim_hebrew_required: true,
      manual_demo_ocr_benchmark_eligible: false,
    });

    for (const placeholder of manifest.official_receipt_placeholders) {
      expect(placeholder.manual_demo_allowed).toBe(true);
      expect(placeholder.manual_demo_must_be_user_provided).toBe(true);
      expect(placeholder.agent_may_generate_manual_demo_lines).toBe(false);
      expect(placeholder.verbatim_hebrew_required).toBe(true);
      expect(placeholder.manual_demo_ocr_benchmark_eligible).toBe(false);
    }
  });

  it("does not persist raw image references or receipt product-line fields", () => {
    const manifestSearchText = manifestText.toLowerCase();
    const manifestSchemaSearchText = manifestSchemaText.toLowerCase();
    const forbiddenFragments = [
      "/" + "tmp" + "/",
      "codex-" + "remote-attachments",
      "." + "jpg",
      "." + "jpeg",
      "." + "png",
      "visible_lines",
      "raw_name",
      "line_total",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(manifestSearchText).not.toContain(forbidden);
      expect(manifestSchemaSearchText).not.toContain(forbidden);
    }
  });

  it("keeps source-resolution receipt evidence exactly missing", () => {
    expect(sourceEvidence.artifact_version).toBe("1.3");
    expect(sourceEvidence.receipt_inputs.map((row) => row.receipt_ref)).toEqual(expectedReceiptRefs);

    for (const receiptRef of expectedReceiptRefs) {
      const placeholder = manifest.official_receipt_placeholders.find(
        (candidate) => candidate.receipt_ref === receiptRef,
      );
      const sourceInput = sourceReceiptInput(receiptRef);

      expect(sourceInput).toMatchObject({
        receipt_ref: receiptRef,
        chain_key: placeholder?.chain_key,
        store_ref: placeholder?.store_ref,
        input_kind: "missing",
        image_status: "not_available",
        ocr_benchmark_eligible: false,
        receipt_line_refs: [],
      });
    }
  });

  it("keeps source-resolution schema missing-only for receipt inputs", () => {
    expect(sourceSchema).toHaveProperty("properties.artifact_version.const", "1.3");
    expect(sourceSchema).toHaveProperty("$defs.receiptInput.properties.input_kind.const", "missing");
    expect(sourceSchema).toHaveProperty(
      "$defs.receiptInput.properties.image_status.const",
      "not_available",
    );
    expect(sourceSchema).toHaveProperty(
      "$defs.receiptInput.properties.ocr_benchmark_eligible.const",
      false,
    );
    expect(sourceSchema).toHaveProperty("$defs.receiptInput.properties.line_count.type", "null");
    expect(sourceSchema).toHaveProperty(
      "$defs.receiptInput.properties.canonical_overlap_count.type",
      "null",
    );
    expect(sourceSchema).toHaveProperty(
      "$defs.receiptInput.properties.receipt_line_refs.maxItems",
      0,
    );
  });

  it("keeps the uploaded receipt surrogate outside official intake", () => {
    expect(surrogate.status).toBe("test_only_not_evidence");

    for (const surrogateRow of surrogate.surrogates) {
      expect(expectedReceiptRefs).not.toContain(surrogateRow.surrogate_id);
    }
  });
});
