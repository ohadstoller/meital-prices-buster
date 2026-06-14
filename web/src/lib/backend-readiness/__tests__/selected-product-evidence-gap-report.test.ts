import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildSelectedProductEvidenceGapReport,
  buildSelectedProductEvidenceGapReportFromArtifact,
} from "../selected-product-evidence-gap-report";

const repoRoot = path.join(process.cwd(), "..");
const evidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);

const artifact = JSON.parse(readFileSync(evidencePath, "utf8")) as Record<
  string,
  unknown
>;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "selected-gap-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("selected-product evidence gap report", () => {
  it("emits the current blocked-valid selected-product and barcode gap ledger", () => {
    const report = buildSelectedProductEvidenceGapReportFromArtifact(artifact);

    expect(report).toMatchObject({
      artifactKind: "db_independent_selected_product_evidence_gap_report",
      artifactVersion: "1.0",
      status: "blocked_selected_product_evidence_gap_report",
      sourceReports: {
        sourceResolutionArtifactVersion: "1.3",
        sourceResolutionScopeStatus: "partial_source_evidence_collected",
        sourceResolutionHandoffReadiness:
          "blocked_pending_product_barcode_receipt_gold_evidence",
      },
      aggregateReadiness: {
        mayPromoteEvaluatorReady: false,
        mayUseForRuntimeMatching: false,
        mayActivateAliases: false,
        maySeedDb: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        canonicalProducts: 24,
        resolvedProducts: 9,
        partialProducts: 5,
        conflictProducts: 5,
        missingOrInsufficientProducts: 5,
        evaluatorBlockingProducts: 15,
        acceptedSourceRowsTotal: 23,
        acceptedShufersalRows: 11,
        acceptedRamiLevyRows: 12,
        barcodeCases: 8,
        barcodeTwoStoreNonLiveCandidates: 3,
        barcodePartialOneChainCases: 3,
        barcodeUnresolvedOrExcludedCases: 2,
        barcodeGateClearableCases: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_selected_product_evidence_gap_report",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.products).toHaveLength(24);
    expect(report.products.filter((row) => row.blocksEvaluatorReadiness)).toHaveLength(
      15,
    );
    expect(
      report.products.find(
        (row) => row.canonicalKey === "cp_tnuva_cottage_5pct_250g",
      ),
    ).toMatchObject({
      coverageStatus: "partial",
      acceptedChainCount: 1,
      perStore: [
        { chainKey: "shufersal", identityFieldStatus: "insufficient" },
        { chainKey: "rami_levy", identityFieldStatus: "accepted" },
      ],
    });
    expect(
      report.products.find((row) => row.canonicalKey === "cp_flour_1kg"),
    ).toMatchObject({
      coverageStatus: "missing",
      acceptedChainCount: 0,
      blocksEvaluatorReadiness: true,
    });
  });

  it("keeps barcode successor buckets blocked and non-clearable", () => {
    const report = buildSelectedProductEvidenceGapReportFromArtifact(artifact);

    expect(
      report.barcodeCases
        .filter((row) => row.bucket === "partial_one_chain_requires_more_evidence")
        .map((row) => row.caseId),
    ).toEqual(["GC-B02", "GC-B05", "GC-B07"]);
    expect(
      report.barcodeCases
        .filter((row) => row.bucket === "unresolved_or_excluded_from_mvp_live_proof")
        .map((row) => row.caseId),
    ).toEqual(["GC-B04", "GC-B06"]);
    expect(report.barcodeCases.every((row) => row.gateClearAllowed === false)).toBe(
      true,
    );
  });

  it("fails closed when selected-product coverage is promoted or drifts", () => {
    const promoted = clone(artifact);
    const selectedProductCoverage = promoted.selected_product_coverage as Array<
      Record<string, unknown>
    >;

    selectedProductCoverage.pop();
    selectedProductCoverage[0].coverage_status = "partial";

    const report = buildSelectedProductEvidenceGapReportFromArtifact(promoted);

    expect(report.status).toBe("invalid_selected_product_evidence_gap_report");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "selected_product_gap_total_drift:canonicalProducts:23",
        "selected_product_gap_total_drift:resolvedProducts:8",
        "selected_product_gap_total_drift:acceptedSourceRowsTotal:22",
        "selected_product_gap_total_drift:acceptedShufersalRows:10",
      ]),
    );
  });

  it("supports loading source-resolution evidence from an override path", () => {
    withTempJson("source-resolution-evidence.json", artifact, (overridePath) => {
      const report = buildSelectedProductEvidenceGapReport({
        sourceResolutionEvidencePath: overridePath,
      });

      expect(report.status).toBe("blocked_selected_product_evidence_gap_report");
    });
  });
});
