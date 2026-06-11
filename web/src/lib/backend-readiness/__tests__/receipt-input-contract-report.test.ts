import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";

const repoRoot = path.join(process.cwd(), "..");
const moduleRoot = path.join(repoRoot, "web/src/lib/backend-readiness");
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/receipt-input-contract-report.ts",
);
const manifestPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-intake-manifest.json",
);
const surrogatesPath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
const receiptLineFixturesPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-line-surrogate-fixtures.json",
);
const sourceResolutionEvidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);
const sourceResolutionSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.schema.json",
);

const manifest = readJson(manifestPath);
const surrogates = readJson(surrogatesPath);
const lineFixtures = readJson(receiptLineFixturesPath);
const sourceResolutionEvidence = readJson(sourceResolutionEvidencePath);
const sourceResolutionSchema = readJson(sourceResolutionSchemaPath);

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-input-contract-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("receipt-input contract readiness report", () => {
  it("reports the current artifacts as blocked-valid without promoting readiness", () => {
    const report = buildReceiptInputContractReadinessReport();

    expect(report).toMatchObject({
      status: "blocked_receipt_input_contract_readiness",
      aggregateReadiness: {
        mayAcceptReceipts: false,
        mayUpdateSourceResolution: false,
        mayRunOcr: false,
        mayUseForRuntimeMatching: false,
        mayUseForEvaluator: false,
        mayPromoteLiveProof: false,
      },
      aggregateCounts: {
        officialReceiptPlaceholders: 4,
        missingOfficialReceiptInputs: 4,
        surrogateReceipts: 5,
        surrogateLineLevelReceipts: 1,
        surrogateTotalOnlyReceipts: 4,
        lineFixtureReceipts: 5,
        lineFixtureLineReceipts: 3,
        lineFixtureTotalOnlyReceipts: 2,
        lineFixtureLines: 16,
        sourceResolutionReceiptInputs: 4,
        sourceResolutionMissingReceiptInputs: 4,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_receipt_input_contract_readiness",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.officialReceiptInputs).toMatchObject({
      placeholderCount: 4,
      missingInputCount: 4,
      acceptedInputCount: 0,
      matchingDemoEligibleCount: 0,
      ocrBenchmarkEligibleCount: 0,
      evaluatorReadyCount: 0,
      liveProofReadyCount: 0,
      sourceResolutionUpdateAllowed: false,
      sourceResolutionSchemaUpdateAllowed: false,
      receiptInputDataPresent: false,
      agentInventionAllowed: false,
    });
    expect(report.components.surrogateQuarantine).toMatchObject({
      surrogateCount: 5,
      lineLevelSurrogateCount: 1,
      totalOnlySurrogateCount: 4,
      evidenceEligibleCount: 0,
      matchingDemoEligibleCount: 0,
      ocrBenchmarkEligibleCount: 0,
      evaluatorReadyCount: 0,
      liveProofReadyCount: 0,
      rawImageCommitted: false,
      rawImagePathPersisted: false,
      rawImageReferencesPersisted: false,
      pathOrFilenamePersisted: false,
      hashOrDimensionPersisted: false,
      sourceResolutionReceiptInputsRemainMissing: true,
    });
    expect(report.components.receiptLineFixtures).toMatchObject({
      status: "blocked_receipt_intake_fixture_only",
      totals: {
        receiptCount: 5,
        lineCount: 16,
        lineReceiptCount: 3,
        totalOnlyReceiptCount: 2,
      },
      mayUseForMatching: false,
      mayUseForOcrBenchmark: false,
      mayUseForEvaluator: false,
      mayUseForLiveProof: false,
      mayUpdateSourceResolution: false,
    });
    expect(report.components.sourceResolutionReceiptState).toMatchObject({
      receiptInputCount: 4,
      missingReceiptInputCount: 4,
      acceptedReceiptInputCount: 0,
      ocrBenchmarkEligibleCount: 0,
      receiptLineRefCount: 0,
      schemaHasReceiptInputDefinition: true,
      schemaInputKindConst: "missing",
      schemaImageStatusConst: "not_available",
      schemaOcrBenchmarkEligibleConst: false,
      schemaReceiptLineRefsMaxItems: 0,
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "official_receipt_inputs_missing",
        "surrogate_receipts_quarantined",
        "receipt_line_fixtures_test_only",
        "source_resolution_receipt_inputs_missing",
        "ocr_benchmark_blocked",
        "runtime_matching_blocked",
        "evaluator_and_live_proof_blocked",
      ]),
    );
  });

  it("invalidates official receipt input promotion or source-resolution update permission", () => {
    const promotedManifest = clone(manifest);
    const placeholders = promotedManifest.official_receipt_placeholders as Array<
      Record<string, unknown>
    >;
    placeholders[0].input_present = true;
    promotedManifest.source_resolution_evidence_update_allowed = true;

    withTempJson("promoted-manifest.json", promotedManifest, (manifestPathOverride) => {
      const report = buildReceiptInputContractReadinessReport({
        manifestPath: manifestPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "official_receipt_inputs:source_resolution_evidence_update_allowed_must_be_false",
          "official_receipt_inputs:receipt_shufersal_demo_01.input_present_must_be_false",
          "official_receipt_input_promotion:acceptedInputCount",
          "promoted_flag:officialReceiptInputs.sourceResolutionUpdateAllowed",
        ]),
      );
      expect(report.aggregateReadiness.mayAcceptReceipts).toBe(false);
    });
  });

  it("invalidates malformed non-object official receipt placeholder entries", () => {
    const malformedManifest = clone(manifest);
    const placeholders = malformedManifest.official_receipt_placeholders as unknown[];
    placeholders.push(null);

    withTempJson("malformed-manifest.json", malformedManifest, (manifestPathOverride) => {
      const report = buildReceiptInputContractReadinessReport({
        manifestPath: manifestPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "official_receipt_inputs:manifest_placeholder.raw_count_mismatch",
          "official_receipt_inputs:manifest_placeholder_entry_must_be_object:4",
        ]),
      );
      expect(report.aggregateReadiness.mayAcceptReceipts).toBe(false);
    });
  });

  it("invalidates surrogate evidence promotion and raw locator persistence", () => {
    const promotedSurrogates = clone(surrogates);
    const localCorpusSummary = promotedSurrogates.local_corpus_summary as Record<
      string,
      unknown
    >;
    const rows = promotedSurrogates.surrogates as Array<Record<string, unknown>>;
    localCorpusSummary.path_or_filename_persisted = true;
    rows[0].matching_demo_eligible = true;

    withTempJson("promoted-surrogates.json", promotedSurrogates, (surrogatesPathOverride) => {
      const report = buildReceiptInputContractReadinessReport({
        surrogatesPath: surrogatesPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "surrogate_quarantine:local_corpus_summary.path_or_filename_persisted_must_be_false",
          "surrogate_quarantine:receipt_surrogate_shufersal_uploaded_20260610_01.matching_demo_eligible_must_be_false",
          "surrogate_promotion:matchingDemoEligibleCount",
          "promoted_flag:surrogateQuarantine.pathOrFilenamePersisted",
        ]),
      );
      expect(report.aggregateReadiness.mayUseForRuntimeMatching).toBe(false);
    });
  });

  it("invalidates malformed non-object surrogate entries", () => {
    const malformedSurrogates = clone(surrogates);
    const rows = malformedSurrogates.surrogates as unknown[];
    rows.push(null);

    withTempJson("malformed-surrogates.json", malformedSurrogates, (surrogatesPathOverride) => {
      const report = buildReceiptInputContractReadinessReport({
        surrogatesPath: surrogatesPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toContain(
        "surrogate_quarantine:surrogate_row_entry_must_be_object:5",
      );
      expect(report.aggregateReadiness.mayUseForRuntimeMatching).toBe(false);
    });
  });

  it("invalidates derived receipt-line fixture readiness promotion", () => {
    const promotedLineFixtures = clone(lineFixtures);
    promotedLineFixtures.accepted_receipt_evidence = true;

    withTempJson(
      "promoted-line-fixtures.json",
      promotedLineFixtures,
      (receiptLineFixturesPathOverride) => {
        const report = buildReceiptInputContractReadinessReport({
          receiptLineFixturesPath: receiptLineFixturesPathOverride,
        });

        expect(report.status).toBe("invalid_receipt_input_contract_readiness");
        expect(report.exitPolicy.exitCode).toBe(1);
        expect(report.invalidReasons).toEqual(
          expect.arrayContaining([
            "receipt_line_fixtures:top_level_gate_must_be_false:accepted_receipt_evidence",
            "receipt_line_fixture_status:invalid_receipt_line_fixture_artifact",
          ]),
        );
        expect(report.aggregateReadiness.mayUseForEvaluator).toBe(false);
      },
    );
  });

  it("invalidates source-resolution receipt input promotion", () => {
    const promotedEvidence = clone(sourceResolutionEvidence);
    const receiptInputs = promotedEvidence.receipt_inputs as Array<Record<string, unknown>>;
    receiptInputs[0].input_kind = "real_redacted_receipt";
    receiptInputs[0].ocr_benchmark_eligible = true;
    receiptInputs[0].receipt_line_refs = ["receipt_line_01"];

    withTempJson("promoted-source-resolution.json", promotedEvidence, (evidencePath) => {
      const report = buildReceiptInputContractReadinessReport({
        sourceResolutionEvidencePath: evidencePath,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "source_resolution_receipt_state:receipt_shufersal_demo_01.input_kind_mismatch",
          "source_resolution_receipt_state:receipt_shufersal_demo_01.ocr_benchmark_eligible_must_be_false",
          "source_resolution_receipt_state:receipt_shufersal_demo_01.receipt_line_refs_must_be_empty",
          "source_resolution_receipt_promotion:acceptedReceiptInputCount",
          "source_resolution_receipt_promotion:ocrBenchmarkEligibleCount",
          "source_resolution_receipt_promotion:receiptLineRefCount",
        ]),
      );
      expect(report.aggregateReadiness.mayUpdateSourceResolution).toBe(false);
    });
  });

  it("invalidates malformed non-object source-resolution receipt input entries", () => {
    const malformedEvidence = clone(sourceResolutionEvidence);
    const receiptInputs = malformedEvidence.receipt_inputs as unknown[];
    receiptInputs.push(null);

    withTempJson("malformed-source-resolution.json", malformedEvidence, (evidencePath) => {
      const report = buildReceiptInputContractReadinessReport({
        sourceResolutionEvidencePath: evidencePath,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "source_resolution_receipt_state:source_resolution_receipt_input.raw_count_mismatch",
          "source_resolution_receipt_state:source_resolution_receipt_input_entry_must_be_object:4",
        ]),
      );
      expect(report.aggregateReadiness.mayUpdateSourceResolution).toBe(false);
    });
  });

  it("invalidates source-resolution schema drift around receipt-input constraints", () => {
    const promotedSchema = clone(sourceResolutionSchema);
    const defs = promotedSchema.$defs as Record<string, unknown>;
    const receiptInputDefinition = defs.receiptInput as Record<string, unknown>;
    const required = receiptInputDefinition.required as string[];
    receiptInputDefinition.required = required.filter(
      (field) => field !== "receipt_line_refs",
    );

    withTempJson("promoted-source-schema.json", promotedSchema, (schemaPath) => {
      const report = buildReceiptInputContractReadinessReport({
        sourceResolutionSchemaPath: schemaPath,
      });

      expect(report.status).toBe("invalid_receipt_input_contract_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toContain(
        "source_resolution_receipt_state:schema_receipt_input_required_field_missing:receipt_line_refs",
      );
      expect(report.aggregateReadiness.mayPromoteLiveProof).toBe(false);
    });
  });

  it("does not import DB, OCR, API, frontend, mock, import, or matching surfaces", () => {
    const sourceText = [
      "types.ts",
      "receipt-line-fixture-loader.ts",
      "receipt-input-contract-report.ts",
      "index.ts",
    ]
      .map((fileName) => readFileSync(path.join(moduleRoot, fileName), "utf8").toLowerCase())
      .concat(readFileSync(scriptPath, "utf8").toLowerCase())
      .join("\n");
    const forbiddenFragments = [
      "from \"pg\"",
      "require(\"pg\")",
      "database_url",
      "scripts/db",
      "web/db",
      "db:migrate",
      "db:verify",
      "tesseract",
      "google vision",
      "azure",
      "textract",
      "sharp",
      "exif",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
      "mockserviceworker",
      "msw",
      "fetch(",
      "axios",
      "hungarian",
      "munkres",
      "linear-sum-assignment",
      "store_prices",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
    expect(sourceText).toContain("official_receipt_inputs_missing");
    expect(sourceText).toContain("surrogate_receipts_quarantined");
    expect(sourceText).toContain("receipt_line_fixtures_test_only");
  });
});
