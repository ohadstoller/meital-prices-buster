import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface FixtureLine {
  line_id: string;
  raw_name: string;
  normalized_hint: string;
  line_type: string;
  item_code: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  line_total: number;
  transcription_confidence: "low" | "medium";
  matching_hint_allowed: false;
  canonical_product_key: null;
  evidence_use_allowed: false;
  official_receipt_line_ref: null;
}

interface FixtureReceipt {
  fixture_receipt_id: string;
  surrogate_id: string;
  chain_key: "shufersal" | "rami_levy" | "unknown_other";
  store_scope_status: "outside_locked_proof_scope";
  locked_store_ref_for_test_context: string;
  source_kind: "manual_visual_transcription" | "not_transcribed";
  official_input_kind: "none";
  user_provided_manual_demo: false;
  accepted_receipt_evidence: false;
  line_fixture_status:
    | "complete_visible_fixture_below_contract"
    | "derived_complete_visible_fixture_below_contract"
    | "total_only_no_line_fixture";
  derived_from_total_only_surrogate: boolean;
  mvp_evidence_eligible: false;
  matching_demo_eligible: false;
  ocr_benchmark_eligible: false;
  ready_for_evaluator: false;
  ready_for_live_proof: false;
  receipt_total_observed: number;
  paid_total_observed: number;
  line_count: number;
  contract_line_count_status: "below_required_minimum" | "not_transcribed";
  canonical_overlap_status: "not_verified";
  near_miss_pressure_status: "not_verified";
  line_total_sum_status:
    | "fixture_sum_matches_observed_paid_total"
    | "not_applicable_total_only";
  blockers: string[];
  lines: FixtureLine[];
}

interface ReceiptLineFixtureArtifact {
  artifact_version: "1.0";
  status: "test_only_not_evidence";
  fixture_kind: "derived_test_fixture_only";
  surrogate_ref: "docs/data/mvp-receipt-test-surrogates.json";
  receipt_input_manifest_ref: "docs/data/mvp-receipt-input-intake-manifest.json";
  source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json";
  raw_image_committed: false;
  raw_image_locator_persisted: false;
  official_receipt_input_update_allowed: false;
  source_resolution_evidence_update_allowed: false;
  official_receipt_ref_present: false;
  manual_demo_lines_present: false;
  user_provided_manual_demo: false;
  accepted_receipt_evidence: false;
  allowed_uses: string[];
  forbidden_uses: string[];
  source_surrogate_classification_contract: {
    surrogate_count: 5;
    line_level_surrogate_count: 1;
    total_only_surrogate_count: 4;
    derived_rows_do_not_change_surrogate_classifications: true;
  };
  fixture_receipts: FixtureReceipt[];
  validation_summary: {
    fixture_receipt_count: 5;
    line_fixture_receipt_count: 3;
    total_only_fixture_receipt_count: 2;
    total_line_count: 16;
    derived_from_total_only_surrogate_receipt_count: 2;
    derived_from_total_only_surrogate_line_count: 12;
    mvp_evidence_eligible_count: 0;
    matching_demo_eligible_count: 0;
    ocr_benchmark_eligible_count: 0;
    ready_for_evaluator_count: 0;
    ready_for_live_proof_count: 0;
    official_receipt_ref_count: 0;
    manual_demo_line_count: 0;
    accepted_receipt_evidence_count: 0;
    source_resolution_receipt_inputs_remain_missing: true;
    surrogate_line_level_count_still: 1;
    surrogate_total_only_count_still: 4;
  };
  blocked_next_steps: string[];
}

interface ReceiptSurrogates {
  local_corpus_summary: {
    line_level_surrogate_count: 1;
    total_only_surrogate_count: 4;
  };
  surrogates: Array<{
    surrogate_id: string;
    line_count_status: "below_contract_visible_count" | "not_transcribed_total_observed_only";
    visible_lines: unknown[];
  }>;
}

interface ReceiptInputManifest {
  receipt_input_data_present: false;
  official_receipt_placeholders: Array<{
    receipt_ref: string;
    input_present: false;
    input_kind: "missing";
    matching_demo_eligible: false;
    ocr_benchmark_eligible: false;
    ready_for_evaluator: false;
    ready_for_live_proof: false;
    receipt_line_refs: string[];
  }>;
}

interface SourceResolutionEvidence {
  receipt_inputs: Array<{
    receipt_ref: string;
    input_kind: "missing";
    image_status: "not_available";
    ocr_benchmark_eligible: false;
    receipt_line_refs: string[];
  }>;
}

const repoRoot = path.join(process.cwd(), "..");
const fixturePath = path.join(repoRoot, "docs/data/mvp-receipt-line-surrogate-fixtures.json");
const fixtureSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-line-surrogate-fixtures.schema.json",
);
const surrogatePath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
const manifestPath = path.join(repoRoot, "docs/data/mvp-receipt-input-intake-manifest.json");
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");

const fixtureText = readFileSync(fixturePath, "utf8");
const fixtureSchemaText = readFileSync(fixtureSchemaPath, "utf8");
const fixture = JSON.parse(fixtureText) as ReceiptLineFixtureArtifact;
const fixtureSchema = JSON.parse(fixtureSchemaText) as Record<string, unknown>;
const surrogates = JSON.parse(readFileSync(surrogatePath, "utf8")) as ReceiptSurrogates;
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as ReceiptInputManifest;
const sourceEvidence = JSON.parse(
  readFileSync(sourceEvidencePath, "utf8"),
) as SourceResolutionEvidence;

const expectedSurrogateIds = [
  "receipt_surrogate_shufersal_uploaded_20260610_01",
  "receipt_surrogate_shufersal_uploaded_20260610_02",
  "receipt_surrogate_unknown_uploaded_20260610_03",
  "receipt_surrogate_rami_levy_uploaded_20260610_04",
  "receipt_surrogate_rami_levy_uploaded_20260610_05",
];

const expectedOfficialReceiptRefs = [
  "receipt_shufersal_demo_01",
  "receipt_shufersal_demo_02",
  "receipt_rami_levy_demo_01",
  "receipt_rami_levy_demo_02",
];

const expectedLineCountsByFixture = new Map([
  ["line_fixture_shufersal_uploaded_20260610_01", 4],
  ["line_fixture_shufersal_uploaded_20260610_02", 0],
  ["line_fixture_unknown_uploaded_20260610_03", 0],
  ["line_fixture_rami_levy_uploaded_20260610_04", 3],
  ["line_fixture_rami_levy_uploaded_20260610_05", 9],
]);

function sumLines(receipt: FixtureReceipt) {
  return receipt.lines.reduce((total, line) => total + line.line_total, 0);
}

function collectKeys(value: unknown, keys = new Set<string>()) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectKeys(item, keys);
    }
    return keys;
  }

  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      keys.add(key);
      collectKeys(child, keys);
    }
  }

  return keys;
}

describe("MVP receipt line surrogate fixture artifact", () => {
  it("keeps the artifact derived, test-only, and disconnected from official receipt inputs", () => {
    expect(fixture).toMatchObject({
      artifact_version: "1.0",
      status: "test_only_not_evidence",
      fixture_kind: "derived_test_fixture_only",
      surrogate_ref: "docs/data/mvp-receipt-test-surrogates.json",
      receipt_input_manifest_ref: "docs/data/mvp-receipt-input-intake-manifest.json",
      source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json",
      raw_image_committed: false,
      raw_image_locator_persisted: false,
      official_receipt_input_update_allowed: false,
      source_resolution_evidence_update_allowed: false,
      official_receipt_ref_present: false,
      manual_demo_lines_present: false,
      user_provided_manual_demo: false,
      accepted_receipt_evidence: false,
    });
    expect(fixture.allowed_uses).toEqual([
      "parser_shape_tests",
      "local_fixture_regression_tests",
      "future_local_ocr_smoke_comparison",
    ]);
    expect(fixture.forbidden_uses).toEqual([
      "official_receipt_input",
      "source_resolution_evidence",
      "matching_demo_evidence",
      "ocr_benchmark_evidence",
      "evaluator_input",
      "live_proof",
      "alias_activation",
      "canonical_product_promotion",
      "api_or_frontend_runtime_matching",
    ]);
  });

  it("keeps the schema strict at top-level, receipt, line, and summary boundaries", () => {
    expect(fixtureSchema.additionalProperties).toBe(false);
    expect(fixtureSchema).toHaveProperty("properties.fixture_kind.const", "derived_test_fixture_only");
    expect(fixtureSchema).toHaveProperty("properties.raw_image_locator_persisted.const", false);
    expect(fixtureSchema).toHaveProperty("properties.official_receipt_ref_present.const", false);
    expect(fixtureSchema).toHaveProperty("properties.manual_demo_lines_present.const", false);
    expect(fixtureSchema).toHaveProperty("properties.fixture_receipts.minItems", 5);
    expect(fixtureSchema).toHaveProperty("properties.fixture_receipts.maxItems", 5);
    expect(fixtureSchema).toHaveProperty(
      "$defs.sourceSurrogateClassificationContract.additionalProperties",
      false,
    );
    expect(fixtureSchema).toHaveProperty("$defs.fixtureReceipt.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty("$defs.fixtureLine.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty("$defs.validationSummary.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty(
      "$defs.fixtureReceipt.properties.official_input_kind.const",
      "none",
    );
    expect(fixtureSchema).toHaveProperty(
      "$defs.fixtureReceipt.properties.user_provided_manual_demo.const",
      false,
    );
    expect(fixtureSchema).toHaveProperty(
      "$defs.fixtureLine.properties.matching_hint_allowed.const",
      false,
    );
    expect(fixtureSchema).toHaveProperty(
      "$defs.fixtureLine.properties.official_receipt_line_ref.const",
      null,
    );
  });

  it("matches known surrogates while preserving the source surrogate classification contract", () => {
    expect(fixture.source_surrogate_classification_contract).toEqual({
      surrogate_count: 5,
      line_level_surrogate_count: 1,
      total_only_surrogate_count: 4,
      derived_rows_do_not_change_surrogate_classifications: true,
    });
    expect(fixture.fixture_receipts.map((receipt) => receipt.surrogate_id)).toEqual(
      expectedSurrogateIds,
    );
    expect(
      fixture.fixture_receipts.map((receipt) => [
        receipt.fixture_receipt_id,
        receipt.line_count,
      ]),
    ).toEqual([...expectedLineCountsByFixture.entries()]);
    expect(surrogates.local_corpus_summary).toMatchObject({
      line_level_surrogate_count: 1,
      total_only_surrogate_count: 4,
    });
    expect(
      surrogates.surrogates.filter(
        (surrogate) => surrogate.line_count_status === "not_transcribed_total_observed_only",
      ),
    ).toHaveLength(4);
    expect(
      surrogates.surrogates.filter(
        (surrogate) => surrogate.line_count_status === "below_contract_visible_count",
      ),
    ).toHaveLength(1);
  });

  it("keeps every receipt and line blocked from evidence, matching, OCR, evaluator, and live proof", () => {
    for (const receipt of fixture.fixture_receipts) {
      expect(receipt).toMatchObject({
        store_scope_status: "outside_locked_proof_scope",
        official_input_kind: "none",
        user_provided_manual_demo: false,
        accepted_receipt_evidence: false,
        mvp_evidence_eligible: false,
        matching_demo_eligible: false,
        ocr_benchmark_eligible: false,
        ready_for_evaluator: false,
        ready_for_live_proof: false,
        canonical_overlap_status: "not_verified",
        near_miss_pressure_status: "not_verified",
      });
      expect(receipt.blockers).toEqual(
        expect.arrayContaining([
          "outside_locked_proof_scope",
          "canonical_overlap_not_verified",
          "near_miss_pressure_not_verified",
          "privacy_redaction_not_formally_reviewed",
          "test_fixture_only",
        ]),
      );
      expect(receipt.lines).toHaveLength(receipt.line_count);

      for (const line of receipt.lines) {
        expect(line).toMatchObject({
          matching_hint_allowed: false,
          canonical_product_key: null,
          evidence_use_allowed: false,
          official_receipt_line_ref: null,
        });
      }
    }
  });

  it("keeps validation summary counts tied to actual fixture data", () => {
    const lineFixtureReceipts = fixture.fixture_receipts.filter((receipt) => receipt.line_count > 0);
    const totalOnlyFixtureReceipts = fixture.fixture_receipts.filter(
      (receipt) => receipt.line_count === 0,
    );
    const derivedReceipts = fixture.fixture_receipts.filter(
      (receipt) => receipt.derived_from_total_only_surrogate,
    );
    const totalLineCount = fixture.fixture_receipts.reduce(
      (total, receipt) => total + receipt.line_count,
      0,
    );
    const derivedLineCount = derivedReceipts.reduce(
      (total, receipt) => total + receipt.line_count,
      0,
    );

    expect(fixture.validation_summary).toEqual({
      fixture_receipt_count: fixture.fixture_receipts.length,
      line_fixture_receipt_count: lineFixtureReceipts.length,
      total_only_fixture_receipt_count: totalOnlyFixtureReceipts.length,
      total_line_count: totalLineCount,
      derived_from_total_only_surrogate_receipt_count: derivedReceipts.length,
      derived_from_total_only_surrogate_line_count: derivedLineCount,
      mvp_evidence_eligible_count: 0,
      matching_demo_eligible_count: 0,
      ocr_benchmark_eligible_count: 0,
      ready_for_evaluator_count: 0,
      ready_for_live_proof_count: 0,
      official_receipt_ref_count: 0,
      manual_demo_line_count: 0,
      accepted_receipt_evidence_count: 0,
      source_resolution_receipt_inputs_remain_missing: true,
      surrogate_line_level_count_still: 1,
      surrogate_total_only_count_still: 4,
    });
  });

  it("uses line-total arithmetic only as fixture consistency, never readiness evidence", () => {
    for (const receipt of fixture.fixture_receipts) {
      if (receipt.line_count === 0) {
        expect(receipt.line_total_sum_status).toBe("not_applicable_total_only");
        continue;
      }

      expect(receipt.line_total_sum_status).toBe("fixture_sum_matches_observed_paid_total");
      expect(sumLines(receipt)).toBeCloseTo(receipt.paid_total_observed, 2);
      expect(receipt.contract_line_count_status).toBe("below_required_minimum");
      expect(receipt.ready_for_evaluator).toBe(false);
      expect(receipt.ready_for_live_proof).toBe(false);
    }
  });

  it("does not persist raw image locators, official receipt refs, manual-demo fields, or provider outputs", () => {
    const artifactKeys = collectKeys(fixture);
    const schemaKeys = collectKeys(fixtureSchema);
    const forbiddenExactKeys = [
      "receipt_ref",
      "manual_demo_lines",
      "raw_image_path",
      "image_path",
      "local_path",
      "file_path",
      "filename",
      "image_filename",
      "hash",
      "dimension",
      "dimensions",
      "exif",
      "ocr_text",
      "raw_text",
      "provider_output",
      "payment_details",
      "loyalty_id",
    ];

    for (const forbiddenKey of forbiddenExactKeys) {
      expect(artifactKeys.has(forbiddenKey)).toBe(false);
      expect(schemaKeys.has(forbiddenKey)).toBe(false);
    }

    const searchableText = `${fixtureText}\n${fixtureSchemaText}`.toLowerCase();
    const forbiddenFragments = [
      "/" + "tmp" + "/",
      "codex-" + "remote-attachments",
      "receipt-" + "sample",
      "receipts" + "/",
      "." + "jpg",
      "." + "jpeg",
      "." + "png",
      "ocr_" + "text",
      "raw_" + "text",
      "provider_" + "output",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(searchableText).not.toContain(forbidden);
    }

    for (const officialReceiptRef of expectedOfficialReceiptRefs) {
      expect(searchableText).not.toContain(officialReceiptRef);
    }
  });

  it("keeps official receipt inputs missing in both manifest and source-resolution evidence", () => {
    expect(manifest.receipt_input_data_present).toBe(false);
    expect(manifest.official_receipt_placeholders.map((entry) => entry.receipt_ref).sort()).toEqual(
      [...expectedOfficialReceiptRefs].sort(),
    );

    for (const placeholder of manifest.official_receipt_placeholders) {
      expect(placeholder).toMatchObject({
        input_present: false,
        input_kind: "missing",
        matching_demo_eligible: false,
        ocr_benchmark_eligible: false,
        ready_for_evaluator: false,
        ready_for_live_proof: false,
        receipt_line_refs: [],
      });
    }

    expect(sourceEvidence.receipt_inputs.map((entry) => entry.receipt_ref).sort()).toEqual(
      [...expectedOfficialReceiptRefs].sort(),
    );
    for (const receiptInput of sourceEvidence.receipt_inputs) {
      expect(receiptInput).toMatchObject({
        input_kind: "missing",
        image_status: "not_available",
        ocr_benchmark_eligible: false,
        receipt_line_refs: [],
      });
    }
  });
});
