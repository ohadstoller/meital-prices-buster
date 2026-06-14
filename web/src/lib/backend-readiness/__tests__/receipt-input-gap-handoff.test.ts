import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import {
  buildReceiptInputGapHandoffReport,
  buildReceiptInputGapHandoffReportFromContract,
} from "../receipt-input-gap-handoff";

const repoRoot = path.join(process.cwd(), "..");
const moduleRoot = path.join(repoRoot, "web/src/lib/backend-readiness");
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/receipt-input-gap-handoff-report.ts",
);
const manifestPath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-input-intake-manifest.json",
);
const surrogatesPath = path.join(repoRoot, "docs/data/mvp-receipt-test-surrogates.json");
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
  const tempDir = mkdtempSync(path.join(tmpdir(), "receipt-input-gap-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("receipt input gap handoff report", () => {
  it("projects the current receipt-input state into a blocked-valid gap handoff", () => {
    const report = buildReceiptInputGapHandoffReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_receipt_input_gap_handoff",
      artifactVersion: "1.0",
      status: "blocked_receipt_input_gap_handoff",
      sourceReports: {
        receiptInputContractStatus: "blocked_receipt_input_contract_readiness",
        officialReceiptInputsStatus: "collection_ready_no_inputs",
        surrogateQuarantineStatus: "test_only_not_evidence",
        receiptLineFixturesStatus: "blocked_receipt_intake_fixture_only",
        sourceResolutionReceiptInputCount: 4,
        sourceResolutionMissingReceiptInputCount: 4,
      },
      aggregateReadiness: {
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
      },
      totals: {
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
      },
      surrogateBoundary: {
        surrogateReceipts: 5,
        lineLevelSurrogates: 1,
        totalOnlySurrogates: 4,
        acceptedAsEvidence: 0,
        matchingDemoEligible: 0,
        ocrBenchmarkEligible: 0,
        sourceResolutionInputsRemainMissing: true,
        mayUseForOfficialReceiptInput: false,
      },
      sourceResolutionUpdateGate: {
        evidenceUpdateAllowed: false,
        schemaUpdateAllowed: false,
        schemaAcceptsOnlyMissingInputs: true,
        schemaAllowsReceiptLineRefs: false,
        currentReceiptInputsMissing: true,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_receipt_input_gap_handoff",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.receiptGaps).toHaveLength(4);
  });

  it("emits exact per-receipt collection requirements without enabling readiness", () => {
    const report = buildReceiptInputGapHandoffReport();
    const rowsByRef = new Map(report.receiptGaps.map((row) => [row.receiptRef, row]));

    expect(rowsByRef.get("receipt_shufersal_demo_01")).toMatchObject({
      chainKey: "shufersal",
      storeRef: "store_shufersal_express_ramat_gan_haraa_152",
      currentInputKind: "missing",
      currentCollectionStatus: "not_collected",
      acceptedFutureInputKinds: ["real_redacted_receipt", "manual_demo_lines"],
      requiredLinesMin: 12,
      requiredLinesMax: 20,
      canonicalOverlapMin: 8,
      requiredNearMissPressure: "dairy percent or package-size conflict",
      redactionRequired: true,
      manualDemoMustBeUserProvided: true,
      agentMayGenerateManualDemoLines: false,
      ocrBenchmarkEligible: false,
      matchingDemoEligible: false,
      readyForEvaluator: false,
      readyForLiveProof: false,
    });
    expect(rowsByRef.get("receipt_shufersal_demo_02")?.requiredNearMissPressure).toBe(
      "private-label, variant, or multipack conflict",
    );
    expect(rowsByRef.get("receipt_rami_levy_demo_01")).toMatchObject({
      chainKey: "rami_levy",
      storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
      requiredNearMissPressure: "dairy percent or package-size conflict",
    });
    expect(rowsByRef.get("receipt_rami_levy_demo_02")?.requiredNearMissPressure).toBe(
      "private-label, weighted/internal, or multipack conflict",
    );

    for (const row of rowsByRef.values()) {
      expect(row.nextRequiredEvidence).toEqual(
        expect.arrayContaining([
          "real_redacted_receipt_or_user_provided_manual_demo_lines",
          "privacy_redaction_review",
          "canonical_overlap_at_least_8",
          "human_review_before_matching_demo",
        ]),
      );
    }
  });

  it("fails closed for manifest promotion, duplicate refs, and agent invention drift", () => {
    const promotedManifest = clone(manifest);
    const promotedRows = promotedManifest.official_receipt_placeholders as Array<
      Record<string, unknown>
    >;
    promotedRows[0].input_present = true;
    promotedRows[0].input_kind = "manual_demo_lines";
    promotedRows[0].collection_status = "accepted_for_matching_demo";
    promotedRows[0].matching_demo_eligible = true;
    promotedManifest.source_resolution_evidence_update_allowed = true;
    promotedManifest.agent_invention_allowed = true;

    withTempJson("promoted-manifest.json", promotedManifest, (manifestPathOverride) => {
      const report = buildReceiptInputGapHandoffReport({
        manifestPath: manifestPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_gap_handoff");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "receipt_input_contract:official_receipt_inputs:source_resolution_evidence_update_allowed_must_be_false",
          "receipt_input_contract:promoted_flag:officialReceiptInputs.agentInventionAllowed",
          "receipt_gap_input_promoted:receipt_shufersal_demo_01",
          "receipt_gap_collection_promoted:receipt_shufersal_demo_01",
          "receipt_gap_total_drift:missingOfficialReceiptInputs",
          "receipt_gap_total_drift:acceptedOfficialReceiptInputs",
          "receipt_gap_source_resolution_update_allowed",
        ]),
      );
    });

    const duplicateManifest = clone(manifest);
    const duplicateRows = duplicateManifest.official_receipt_placeholders as Array<
      Record<string, unknown>
    >;
    duplicateRows[0].receipt_ref = duplicateRows[1].receipt_ref;

    withTempJson("duplicate-manifest.json", duplicateManifest, (manifestPathOverride) => {
      const report = buildReceiptInputGapHandoffReport({
        manifestPath: manifestPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_gap_handoff");
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "receipt_gap_missing:receipt_shufersal_demo_01",
          "receipt_gap_duplicate:receipt_shufersal_demo_02",
        ]),
      );
    });
  });

  it("fails closed in the split-input helper when manifest promotion drifts from the contract report", () => {
    const promotedManifest = clone(manifest);
    const promotedRows = promotedManifest.official_receipt_placeholders as Array<
      Record<string, unknown>
    >;
    promotedRows[0].matching_demo_eligible = true;
    promotedRows[0].ready_for_evaluator = true;

    const report = buildReceiptInputGapHandoffReportFromContract({
      contractReport: buildReceiptInputContractReadinessReport(),
      manifest: promotedManifest,
      sourceResolutionEvidence,
    });

    expect(report.status).toBe("invalid_receipt_input_gap_handoff");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_gap_manifest_promotion:receipt_shufersal_demo_01.matching_demo_eligible",
        "receipt_gap_manifest_promotion:receipt_shufersal_demo_01.ready_for_evaluator",
      ]),
    );
  });

  it("fails closed for source-resolution receipt and schema promotion", () => {
    const promotedEvidence = clone(sourceResolutionEvidence);
    const receiptInputs = promotedEvidence.receipt_inputs as Array<Record<string, unknown>>;
    receiptInputs[0].input_kind = "manual_demo_lines";
    receiptInputs[0].receipt_line_refs = ["manual_demo_line_01"];

    withTempJson("promoted-source-resolution.json", promotedEvidence, (sourcePath) => {
      const report = buildReceiptInputGapHandoffReport({
        sourceResolutionEvidencePath: sourcePath,
      });

      expect(report.status).toBe("invalid_receipt_input_gap_handoff");
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "receipt_input_contract:source_resolution_receipt_state:receipt_shufersal_demo_01.input_kind_mismatch",
          "receipt_input_contract:source_resolution_receipt_promotion:acceptedReceiptInputCount",
          "receipt_input_contract:source_resolution_receipt_promotion:receiptLineRefCount",
          "receipt_gap_source_resolution_schema_or_state_promoted",
        ]),
      );
    });

    const promotedSchema = clone(sourceResolutionSchema);
    const receiptInputDefinition = (
      (promotedSchema.$defs as Record<string, unknown>).receiptInput as Record<
        string,
        unknown
      >
    );
    const properties = receiptInputDefinition.properties as Record<string, Record<string, unknown>>;
    properties.input_kind = { enum: ["missing", "manual_demo_lines"] };
    properties.receipt_line_refs.maxItems = 1;

    withTempJson("promoted-source-schema.json", promotedSchema, (schemaPath) => {
      const report = buildReceiptInputGapHandoffReport({
        sourceResolutionSchemaPath: schemaPath,
      });

      expect(report.status).toBe("invalid_receipt_input_gap_handoff");
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "receipt_input_contract:source_resolution_receipt_state:schema.receiptInput.properties.input_kind.const_mismatch",
          "receipt_input_contract:source_resolution_receipt_state:schema.receiptInput.properties.receipt_line_refs.maxItems_mismatch",
          "receipt_gap_source_resolution_schema_or_state_promoted",
        ]),
      );
    });
  });

  it("fails closed when source-resolution receipt metadata drifts from the manifest handoff", () => {
    const driftedEvidence = clone(sourceResolutionEvidence);
    const receiptInputs = driftedEvidence.receipt_inputs as Array<Record<string, unknown>>;
    receiptInputs[0].store_ref = "store_wrong_for_gap_handoff";
    receiptInputs[0].required_near_miss_pressure = "wrong near miss pressure";

    withTempJson("drifted-source-resolution.json", driftedEvidence, (sourcePath) => {
      const report = buildReceiptInputGapHandoffReport({
        sourceResolutionEvidencePath: sourcePath,
      });

      expect(report.status).toBe("invalid_receipt_input_gap_handoff");
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "receipt_gap_source_resolution_row_mismatch:receipt_shufersal_demo_01.store_ref",
          "receipt_gap_source_resolution_row_mismatch:receipt_shufersal_demo_01.required_near_miss_pressure",
        ]),
      );
    });
  });

  it("fails closed for surrogate promotion", () => {
    const promotedSurrogates = clone(surrogates);
    const rows = promotedSurrogates.surrogates as Array<Record<string, unknown>>;
    rows[0].mvp_evidence_eligible = true;
    rows[0].matching_demo_eligible = true;
    rows[0].ocr_benchmark_eligible = true;

    withTempJson("promoted-surrogates.json", promotedSurrogates, (surrogatesPathOverride) => {
      const report = buildReceiptInputGapHandoffReport({
        surrogatesPath: surrogatesPathOverride,
      });

      expect(report.status).toBe("invalid_receipt_input_gap_handoff");
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "receipt_input_contract:surrogate_promotion:evidenceEligibleCount",
          "receipt_input_contract:surrogate_promotion:matchingDemoEligibleCount",
          "receipt_input_contract:surrogate_promotion:ocrBenchmarkEligibleCount",
          "receipt_gap_total_drift:localSurrogatesAcceptedAsEvidence",
        ]),
      );
    });
  });

  it("does not import DB, OCR provider, API, frontend, network, import, or matcher surfaces", () => {
    const sourceText = [
      "receipt-input-gap-handoff.ts",
      "index.ts",
      "types.ts",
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
      "railway.toml",
      "railway up",
      "use-railway",
      "postgres",
      "scraper",
      "download",
      "hungarian",
      "munkres",
      "linear-sum-assignment",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
    expect(sourceText).toContain("buildreceiptinputcontractreadinessreport");
    expect(sourceText).toContain("receiptinputcontractreadinessreport");
  });
});
