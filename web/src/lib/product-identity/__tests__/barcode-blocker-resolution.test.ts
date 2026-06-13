import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildBarcodeBlockerResolutionReport,
  buildStaticSourceOfTruthIndex,
  type GoldSetArtifact,
  type SourceResolutionEvidenceArtifact,
  type StaticSourceOfTruthIndex,
} from "..";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

const sourceResolutionEvidence = loadSourceResolutionEvidenceArtifact();
const goldSet = loadGoldSetArtifact();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(
  loadStaticSourceOfTruthArtifacts(),
);
const moduleRoot = path.join(process.cwd(), "src/lib/product-identity");
const scriptPath = path.join(
  process.cwd(),
  "scripts/product-identity/barcode-blocker-resolution-report.ts",
);

function currentReport(index: StaticSourceOfTruthIndex = sourceTruthIndex) {
  return buildBarcodeBlockerResolutionReport({
    sourceResolutionEvidence,
    goldSet,
    sourceOfTruthIndex: index,
  });
}

function cloneSourceResolutionEvidence(): SourceResolutionEvidenceArtifact {
  return JSON.parse(
    JSON.stringify(sourceResolutionEvidence),
  ) as SourceResolutionEvidenceArtifact;
}

function cloneGoldSet(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(goldSet)) as GoldSetArtifact;
}

describe("buildBarcodeBlockerResolutionReport", () => {
  it("projects the current barcode evidence into a blocked-valid resolution handoff", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      status: "blocked_barcode_blocker_resolution",
      artifactVersion: "1.0",
      sourceReports: {
        sourceResolutionArtifactVersion: "1.3",
        sourceResolutionScopeStatus: "partial_source_evidence_collected",
        sourceResolutionHandoffReadiness:
          "blocked_pending_product_barcode_receipt_gold_evidence",
        goldSetStatus: "draft_review_required",
        staticSourceOfTruthStatus: "blocked_static_fixture_scaffold",
        staticSourceOfTruthIntegrityFailures: [],
      },
      dataOwnership: {
        barcodeReplacementTruth: "mvp_source_resolution_evidence_v1_3",
        goldSetTruth: "mvp_gold_set_draft",
        aliasReadinessTruth: "static_source_of_truth_index",
      },
      capabilityFlags: {
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayPromoteGoldSet: false,
        mayPromoteLiveProof: false,
        maySeedDb: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
      },
      totals: {
        barcodeCases: 8,
        resolvedFromAcceptedSourceEvidenceNonLive: 3,
        partiallyResolvedOneChainNonLive: 3,
        unresolvedPlaceholders: 2,
        liveProofAllowed: 0,
        aliasActivationReady: 0,
        runtimeMatchReady: 0,
        evaluatorReady: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_barcode_blocker_resolution",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.cases).toHaveLength(8);
  });

  it("keeps the expected per-case replacement buckets and all capabilities false", () => {
    const rowsById = new Map(currentReport().cases.map((row) => [row.caseId, row]));

    expect(rowsById.get("GC-B01")).toMatchObject({
      replacementStatus: "resolved_from_accepted_source_evidence_non_live",
      resolvedSourceItemCode: "7290004131074",
      staticAliasCandidate: {
        status: "inactive_alias_present",
        canonicalKey: "cp_tnuva_milk_3pct_1l",
        mayActivate: false,
        mayAutoAccept: false,
        mayMatchRuntime: false,
        mayPromoteLiveProof: false,
      },
    });
    expect(rowsById.get("GC-B03")?.replacementStatus).toBe(
      "resolved_from_accepted_source_evidence_non_live",
    );
    expect(rowsById.get("GC-B08")?.replacementStatus).toBe(
      "resolved_from_accepted_source_evidence_non_live",
    );
    expect(rowsById.get("GC-B02")?.replacementStatus).toBe(
      "partially_resolved_one_chain_non_live",
    );
    expect(rowsById.get("GC-B05")?.replacementStatus).toBe(
      "partially_resolved_one_chain_non_live",
    );
    expect(rowsById.get("GC-B07")?.replacementStatus).toBe(
      "partially_resolved_one_chain_non_live",
    );
    expect(rowsById.get("GC-B04")).toMatchObject({
      replacementStatus: "unresolved_variant_ambiguity_keep_placeholder",
      resolvedSourceItemCode: null,
      staticAliasCandidate: {
        status: "inactive_alias_not_applicable",
        missingReason: "barcode_placeholder_unresolved",
      },
    });
    expect(rowsById.get("GC-B06")?.replacementStatus).toBe(
      "unresolved_no_accepted_row_keep_placeholder",
    );

    for (const row of rowsById.values()) {
      expect(row).toMatchObject({
        liveProofAllowed: false,
        aliasActivationAllowed: false,
        runtimeMatchAllowed: false,
        evaluatorPromotionAllowed: false,
      });
    }
  });

  it("fails closed for duplicate, missing, promoted, and inconsistent barcode evidence", () => {
    const duplicateSourceEvidence = cloneSourceResolutionEvidence();
    duplicateSourceEvidence.barcode_replacements.push({
      ...duplicateSourceEvidence.barcode_replacements[0],
    });
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence: duplicateSourceEvidence,
        goldSet,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "duplicate_source_resolution_barcode_replacements:GC-B01",
        "barcode_replacement_count_drift:9",
      ]),
    );

    const missingGoldCase = cloneGoldSet();
    missingGoldCase.cases = missingGoldCase.cases.filter(
      (goldCase) => goldCase.case_id !== "GC-B08",
    );
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence,
        goldSet: missingGoldCase,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "source_case_missing_from_gold_set:GC-B08",
        "gold_barcode_case_count_drift:7",
      ]),
    );

    const promotedSourceEvidence = cloneSourceResolutionEvidence();
    promotedSourceEvidence.barcode_replacements[0].live_proof_allowed = true as false;
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence: promotedSourceEvidence,
        goldSet,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toContain("source_live_proof_promoted:GC-B01");

    const promotedGoldSet = cloneGoldSet();
    const promotedCase = promotedGoldSet.cases.find(
      (goldCase) => goldCase.case_id === "GC-B01",
    );

    if (!promotedCase) {
      throw new Error("Missing GC-B01 test fixture");
    }

    promotedCase.ready_for_evaluator = true as false;
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence,
        goldSet: promotedGoldSet,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toContain("gold_set_promoted_flags:GC-B01");

    const mismatchedSourceEvidence = cloneSourceResolutionEvidence();
    mismatchedSourceEvidence.barcode_replacements[0].canonical_key =
      "cp_wrong_product";
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence: mismatchedSourceEvidence,
        goldSet,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "static_alias_canonical_mismatch:GC-B01",
        "gold_set_canonical_mismatch:GC-B01",
      ]),
    );

    const malformedSourceEvidence = cloneSourceResolutionEvidence();
    delete (malformedSourceEvidence.barcode_replacements[0] as unknown as {
      evidence_rows?: unknown;
    }).evidence_rows;
    (malformedSourceEvidence.barcode_replacements[0] as unknown as {
      supporting_field_mismatches?: unknown;
    }).supporting_field_mismatches = "not-an-array";
    const malformedReport = buildBarcodeBlockerResolutionReport({
      sourceResolutionEvidence: malformedSourceEvidence,
      goldSet,
      sourceOfTruthIndex: sourceTruthIndex,
    });

    expect(malformedReport).toMatchObject({
      status: "invalid_barcode_blocker_resolution",
      exitPolicy: {
        exitCode: 1,
        failureReasons: expect.arrayContaining([
          "source_replacement_evidence_rows_invalid:GC-B01",
          "source_replacement_supporting_mismatches_invalid:GC-B01",
        ]),
      },
    });

    const emptyEvidenceSource = cloneSourceResolutionEvidence();
    emptyEvidenceSource.barcode_replacements[0].evidence_rows = [];
    const emptyEvidenceGoldSet = cloneGoldSet();
    const emptyEvidenceGoldCase = emptyEvidenceGoldSet.cases.find(
      (goldCase) => goldCase.case_id === "GC-B01",
    );

    if (!emptyEvidenceGoldCase?.barcode_evidence) {
      throw new Error("Missing GC-B01 barcode evidence fixture");
    }

    emptyEvidenceGoldCase.barcode_evidence.evidence_row_refs = [];
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence: emptyEvidenceSource,
        goldSet: emptyEvidenceGoldSet,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "source_replacement_evidence_rows_empty:GC-B01",
        "resolved_barcode_requires_two_accepted_rows:GC-B01",
        "resolved_barcode_requires_two_chains:GC-B01",
        "resolved_barcode_requires_two_stores:GC-B01",
      ]),
    );

    const conflatedSourceEvidence = cloneSourceResolutionEvidence();
    const conflatedReplacement = conflatedSourceEvidence.barcode_replacements[0];
    conflatedReplacement.resolved_source_item_code =
      conflatedReplacement.placeholder_source_item_code;
    conflatedReplacement.evidence_rows = conflatedReplacement.evidence_rows.map((row) => ({
      ...row,
      source_item_code: conflatedReplacement.placeholder_source_item_code,
    }));
    const conflatedGoldSet = cloneGoldSet();
    const conflatedGoldCase = conflatedGoldSet.cases.find(
      (goldCase) => goldCase.case_id === "GC-B01",
    );

    if (!conflatedGoldCase?.barcode_evidence) {
      throw new Error("Missing GC-B01 barcode evidence fixture");
    }

    conflatedGoldCase.barcode_evidence.resolved_source_item_code =
      conflatedReplacement.placeholder_source_item_code;
    expect(
      buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence: conflatedSourceEvidence,
        goldSet: conflatedGoldSet,
        sourceOfTruthIndex: sourceTruthIndex,
      }).exitPolicy.failureReasons,
    ).toContain("resolved_barcode_conflates_placeholder:GC-B01");
  });

  it("invalidates static source-of-truth drift without changing capability flags", () => {
    const invalidIndex = {
      ...sourceTruthIndex,
      integrityFailures: ["synthetic integrity failure"],
    } as StaticSourceOfTruthIndex;
    const report = currentReport(invalidIndex);

    expect(report).toMatchObject({
      status: "invalid_barcode_blocker_resolution",
      sourceReports: {
        staticSourceOfTruthStatus: "invalid_fixture",
        staticSourceOfTruthIntegrityFailures: ["synthetic integrity failure"],
      },
      capabilityFlags: {
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayPromoteLiveProof: false,
      },
      exitPolicy: {
        exitCode: 1,
        failureReasons: ["static_source_truth_invalid"],
      },
    });
    expect(report.cases[0].staticAliasCandidate).toMatchObject({
      status: "inactive_alias_missing",
      missingReason: "static_fixture_integrity_failed",
    });
  });

  it("does not import DB, OCR provider, API, frontend, network, or matcher surfaces", () => {
    const sourceText = [
      "barcode-blocker-resolution.ts",
      "source-resolution-evidence-artifact-node.ts",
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
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
    expect(sourceText).toContain("sourceresolutionevidenceartifact");
    expect(sourceText).toContain("barcode_replacements");
  });
});
