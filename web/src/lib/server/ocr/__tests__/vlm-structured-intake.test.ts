import { describe, expect, it } from "vitest";

import type { MatchDiagnostic, ScanResponse } from "@/types/api";
import {
  buildVlmStructuredIntakeReplayReport,
  isVlmStructuredIntakeReplayEnabled,
  validateVlmStructuredReceiptRows,
  vlmStructuredRowsToRuntimeReceiptLines,
  type VlmStructuredReceiptRow,
} from "../vlm-structured-intake";

describe("VLM structured receipt intake replay", () => {
  it("validates structured rows into normalized receipt candidates and rejects unsafe rows", () => {
    const rows: VlmStructuredReceiptRow[] = [
      {
        rowIndex: 10,
        name: "חלב תנובה 3% 1 ליטר",
        code: "7290004131074",
        quantity: 2,
        unitPrice: 6.9,
        lineTotal: 13.8,
        confidence: 0.91,
        extractionReason: "vlm_row",
      },
      {
        rowIndex: 11,
        name: "סה\"כ לתשלום",
        code: null,
        quantity: null,
        unitPrice: null,
        lineTotal: 13.8,
        confidence: 0.99,
        extractionReason: "summary",
      },
      {
        rowIndex: 12,
        name: "קוטג טרה 5% 250 גרם",
        code: "7290002868996",
        quantity: 2,
        unitPrice: 7.5,
        lineTotal: 9.9,
        confidence: 0.88,
        extractionReason: "vlm_row",
      },
    ];

    const result = validateVlmStructuredReceiptRows(rows);

    expect(result.acceptedRows).toEqual([
      {
        receiptRowId: "vlm_row_010",
        sourceRowIndex: 10,
        rawName: "חלב תנובה 3% 1 ליטר",
        receiptCode: "7290004131074",
        quantity: 2,
        unitPrice: 6.9,
        lineTotal: 13.8,
        confidence: 0.91,
        extractionReason: "vlm_row",
        priceComparisonBasis: "unit_price",
      },
    ]);
    expect(result.rejectedRows.map((row) => row.reason)).toEqual([
      "non_product_noise",
      "quantity_price_mismatch",
    ]);
    expect(result.validation).toMatchObject({
      extractedRows: 3,
      acceptedRows: 1,
      rejectedRows: 2,
      rowsWithComparablePriceEvidence: 1,
      rowsWithUnitPriceEvidence: 1,
      rowsWithLineTotalOnlyEvidence: 0,
      rowsWithCodes: 1,
    });
    expect(vlmStructuredRowsToRuntimeReceiptLines(result.acceptedRows)).toEqual([
      {
        id: "vlm_row_010",
        rawName: "חלב תנובה 3% 1 ליטר",
        rawNameSource: "manual",
        itemCode: "7290004131074",
        lineTotal: 13.8,
        quantity: 2,
        unit: null,
        unitPrice: 6.9,
        priceComparisonBasis: "unit_price",
      },
    ]);
  });

  it("builds stage diagnostics without moving DB, alias, fuzzy, or live-proof gates", () => {
    const validation = validateVlmStructuredReceiptRows([
      {
        rowIndex: 1,
        name: "חלב תנובה 3% 1 ליטר",
        code: "7290004131074",
        quantity: 1,
        unitPrice: 7.5,
        lineTotal: 7.5,
        confidence: 0.91,
      },
      {
        rowIndex: 2,
        name: "מלח ים דק 500 גרם",
        code: "523224",
        quantity: 1,
        unitPrice: 7.9,
        lineTotal: 7.9,
        confidence: 0.86,
      },
    ]);
    const matchDiagnostics: MatchDiagnostic[] = [
      {
        lineId: "vlm_row_001",
        name: "חלב תנובה 3% 1 ליטר",
        barcode: "7290004131074",
        status: "found_not_cheaper",
        reason: "matched_source_not_cheaper",
        selectedPrice: 7.5,
        receiptComparableUnitPrice: 7.5,
        canonicalProductId: "cp_milk",
      },
      {
        lineId: "vlm_row_002",
        name: "מלח ים דק 500 גרם",
        barcode: "523224",
        status: "no_safe_match",
        reason: "no_seed_source_match",
      },
    ];
    const scanResponse: Pick<ScanResponse, "products" | "matchDiagnostics"> = {
      products: [],
      matchDiagnostics,
    };

    const report = buildVlmStructuredIntakeReplayReport({
      artifactRef: "cached/shufersal-online.json",
      validation,
      scanResponse,
    });

    expect(report.status).toBe("diagnostic_only_no_db_writes");
    expect(report.capabilityFlags).toEqual({
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayUseAsCustomerFacingEvidence: false,
      mayWriteDb: false,
    });
    expect(report.stageCounts).toMatchObject({
      extractedRows: 2,
      validatedRows: 2,
      candidateFoundRows: 1,
      canonicalAcceptedRows: 1,
      priceComparableRows: 1,
      cheaperRows: 0,
      locatedButNotCheaperRows: 1,
      trueUnmatchedRows: 1,
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "vlm_structured_intake_replay_diagnostic_only",
        "canonical_identity_index_not_runtime_accepted",
        "customer_facing_vlm_scan_path_disabled",
      ]),
    );
  });

  it("requires an explicit feature flag for diagnostic replay mode", () => {
    expect(isVlmStructuredIntakeReplayEnabled({})).toBe(false);
    expect(
      isVlmStructuredIntakeReplayEnabled({
        VLM_STRUCTURED_INTAKE_REPLAY_ENABLED: "false",
      }),
    ).toBe(false);
    expect(
      isVlmStructuredIntakeReplayEnabled({
        VLM_STRUCTURED_INTAKE_REPLAY_ENABLED: "true",
      }),
    ).toBe(true);
  });

  it("uses a deterministic fallback id when provider row indexes are invalid", () => {
    const result = validateVlmStructuredReceiptRows([
      {
        rowIndex: Number.NaN,
        name: "מלח ים דק 500 גרם",
        code: "523224",
        quantity: 1,
        unitPrice: 7.9,
        lineTotal: 7.9,
        confidence: 0.86,
      },
    ]);

    expect(result.acceptedRows[0]).toMatchObject({
      receiptRowId: "vlm_row_001",
      sourceRowIndex: 1,
    });
  });
});
