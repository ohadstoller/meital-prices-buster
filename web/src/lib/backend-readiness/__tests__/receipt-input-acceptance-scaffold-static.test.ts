import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildReceiptInputAcceptanceScaffoldReport } from "../receipt-input-acceptance-scaffold";

const repoRoot = path.join(process.cwd(), "..");
const scaffoldPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-acceptance-scaffold.json",
);
const schemaPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-acceptance-scaffold.schema.json",
);

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
}

describe("receipt input acceptance scaffold static shape", () => {
  it("keeps the checked-in scaffold aligned with the report candidate rows", () => {
    const artifact = readJson(scaffoldPath);
    const report = buildReceiptInputAcceptanceScaffoldReport();

    expect(artifact).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "db_independent_receipt_input_acceptance_scaffold",
      status: "blocked_acceptance_scaffold_no_receipts_accepted",
      receipt_input_manifest_ref: "docs/data/mvp-receipt-input-intake-manifest.json",
      surrogate_artifact_ref: "docs/data/mvp-receipt-test-surrogates.json",
      source_resolution_evidence_update_allowed: false,
      source_resolution_schema_update_allowed: false,
      raw_image_locator_persisted: false,
      agent_invention_allowed: false,
    });
    expect(artifact.candidate_rows).toEqual(report.candidateRows);
    expect(artifact.excluded_local_surrogates).toEqual(
      report.excludedLocalSurrogates,
    );
    expect(artifact.local_corpus_observation).toEqual(
      report.localCorpusObservation,
    );
    expect(report.exitPolicy.exitCode).toBe(0);
  });

  it("keeps all current and downstream readiness fields false", () => {
    const artifact = readJson(scaffoldPath);
    const readiness = artifact.aggregate_readiness as Record<string, unknown>;
    const rows = artifact.candidate_rows as Array<Record<string, unknown>>;

    expect(Object.values(readiness).every((value) => value === false)).toBe(true);

    for (const row of rows) {
      expect(row.acceptance_state).toBe("blocked_not_accepted");
      expect(row.current_input_kind).toBe("missing");
      expect(
        Object.values(row.gates as Record<string, unknown>).every(
          (value) => value === false,
        ),
      ).toBe(true);
      expect(
        Object.values(row.readiness as Record<string, unknown>).every(
          (value) => value === false,
        ),
      ).toBe(true);
      expect((row.future_manual_demo_input as Record<string, unknown>).line_items).toEqual(
        [],
      );
      expect((row.future_ocr_input as Record<string, unknown>).line_items).toEqual(
        [],
      );
    }
  });

  it("uses a strict schema at all scaffold boundaries", () => {
    const schema = readJson(schemaPath);
    const defs = schema.$defs as Record<string, Record<string, unknown>>;

    expect(schema.additionalProperties).toBe(false);

    for (const definitionName of [
      "summary",
      "aggregate_readiness",
      "local_corpus_observation",
      "candidate_row",
      "future_real_receipt_input",
      "future_manual_demo_input",
      "future_ocr_input",
      "gates",
      "readiness",
      "excluded_surrogate",
    ]) {
      expect(defs[definitionName].additionalProperties).toBe(false);
    }

    expect(schema.required).toContain("local_corpus_observation");
    expect(schema.properties).toHaveProperty("local_corpus_observation");
  });

  it("does not persist raw receipt locators, OCR output, provider output, or readiness claims", () => {
    const artifactText = readFileSync(scaffoldPath, "utf8").toLowerCase();
    const forbiddenTokens = [
      "raw_image_path",
      "local_image_path",
      "file_path",
      "filename",
      "file_name",
      "\"hash\"",
      "\"sha256\"",
      "\"dimensions\"",
      "\"exif\"",
      "ocr_output",
      "provider_output",
      "receipt evidence accepted",
      "ocr benchmark ready",
      "runtime matching ready",
      "api/frontend ready",
      "database ready",
      "railway ready",
      "\"may_accept_receipt_evidence\": true",
      "\"may_run_ocr\": true",
      "\"ready_for_matching_demo\": true",
      "\"ready_for_evaluator\": true",
      "\"ready_for_runtime_matching\": true",
    ];

    for (const token of forbiddenTokens) {
      expect(artifactText).not.toContain(token);
    }

    expect(artifactText).toContain("blocked_acceptance_scaffold_no_receipts_accepted");
    expect(artifactText).toContain("receipt_surrogate_unknown_uploaded_20260610_03");
    expect(artifactText).toContain("outside_selected_2_chain_proof_scope");
  });
});
