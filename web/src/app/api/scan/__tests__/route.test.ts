// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import type {
  RuntimeActiveAliasRow,
  RuntimeCatalogRow,
} from "@/lib/backend/runtime-matcher";
import type { RuntimeInsightRow } from "@/lib/product-insights/insight-matcher";
import {
  loadRuntimeInsightsForScanEpoch,
  loadTargetedRuntimeCatalog,
  saveScanSession,
  withRuntimeInsightScanEpoch,
} from "@/lib/server/mvp-catalog-repository";
import {
  extractTextWithGoogleVision,
  isGoogleVisionConfigured,
  isGoogleVisionOcrExecutionAllowed,
} from "@/lib/server/ocr/google-vision";
import { resetRateLimitForTests } from "@/lib/server/rate-limit";
import type { ApiError, ScanResponse } from "@/types/api";

vi.mock("@/lib/server/mvp-catalog-repository", () => ({
  loadRuntimeInsightsForScanEpoch: vi.fn(),
  loadTargetedRuntimeCatalog: vi.fn(),
  saveScanSession: vi.fn(),
  withRuntimeInsightScanEpoch: vi.fn(),
}));

vi.mock("@/lib/server/ocr/google-vision", () => ({
  GoogleVisionOcrError: class GoogleVisionOcrError extends Error {},
  extractTextWithGoogleVision: vi.fn(),
  isGoogleVisionConfigured: vi.fn(),
  isGoogleVisionOcrExecutionAllowed: vi.fn(),
}));

const catalogRows: RuntimeCatalogRow[] = [
  {
    sourceProductId: "sp_tnuva_milk_shufersal",
    sourceItemCode: "7290004131074",
    sourceItemName: "חלב תנובה 3% 1 ליטר",
    normalizedSourceName: "חלב תנובה 3 1 ליטר",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp_tnuva_milk_3pct_1l",
    canonicalName: "חלב תנובה 3% 1 ליטר",
    normalizedCanonicalName: "חלב תנובה 3 1 ליטר",
    chainCode: "7290027600007",
    chainName: "shufersal",
    chainHebrewName: "שופרסל",
    storeName: "אבן גבירול",
    storeRef: "store_shufersal_selected_179",
    storeCity: "תל אביב",
    snapshotDate: "2026-06-16",
    price: 6.2,
    unitPrice: null,
    priceUpdateDate: "2026-06-13",
  },
];
const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const epochClient = { query: vi.fn() };

describe("POST /api/scan OCR intake", () => {
  beforeEach(() => {
    delete process.env.RATE_LIMIT_SCAN_BURST;
    delete process.env.RATE_LIMIT_SCAN_REFILL_PER_MINUTE;
    delete process.env.RUNTIME_CANDIDATE_MATCHING_ENABLED;
    delete process.env.RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED;
    delete process.env.OCR_NAME_ONLY_RUNTIME_FEED_ENABLED;
    delete process.env.CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED;
    delete process.env.CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED;
    resetRateLimitForTests();
    vi.mocked(loadTargetedRuntimeCatalog).mockReset();
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockReset();
    vi.mocked(saveScanSession).mockReset();
    vi.mocked(withRuntimeInsightScanEpoch).mockReset();
    mockTargetedRuntimeCatalog(catalogRows);
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockResolvedValue([]);
    vi.mocked(saveScanSession).mockResolvedValue("scan_session_1");
    vi.mocked(withRuntimeInsightScanEpoch).mockImplementation(
      async (operation) => operation(epochClient),
    );
    vi.mocked(extractTextWithGoogleVision).mockReset();
    vi.mocked(isGoogleVisionConfigured).mockReset();
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReset();
  });

  it("holds one scan epoch from the insight read through session persistence", async () => {
    const events: string[] = [];
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);
    vi.mocked(withRuntimeInsightScanEpoch).mockImplementation(
      async (operation) => {
        events.push("epoch:acquired");
        const value = await operation(epochClient);
        events.push("epoch:committed");
        return value;
      },
    );
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockImplementation(async (client) => {
      expect(client).toBe(epochClient);
      events.push("insights:read");
      return [];
    });
    vi.mocked(saveScanSession).mockImplementation(async (_response, client) => {
      expect(client).toBe(epochClient);
      events.push("session:persisted");
      return "scan_session_epoch";
    });

    const response = await POST(
      buildJsonRequest({
        lines: [
          {
            id: "manual_epoch_1",
            rawName: "חלב תנובה 3% 1 ליטר",
            itemCode: "7290004131074",
            lineTotal: 7.5,
          },
        ],
      }),
    );

    expect(response.status).toBe(200);
    expect(events).toEqual([
      "epoch:acquired",
      "insights:read",
      "session:persisted",
      "epoch:committed",
    ]);
  });

  it("rate limits scan attempts before parsing another upload or calling OCR/catalog dependencies", async () => {
    process.env.RATE_LIMIT_SCAN_BURST = "1";
    process.env.RATE_LIMIT_SCAN_REFILL_PER_MINUTE = "0";
    resetRateLimitForTests();
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);

    const firstResponse = await POST(
      buildJsonRequest({
        lines: [
          {
            id: "manual_1",
            rawName: "חלב תנובה 3% 1 ליטר",
            itemCode: "7290004131074",
            lineTotal: 7.5,
          },
        ],
      }),
    );
    expect(firstResponse.status).toBe(200);

    vi.mocked(loadTargetedRuntimeCatalog).mockClear();
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockClear();
    vi.mocked(saveScanSession).mockClear();
    vi.mocked(extractTextWithGoogleVision).mockClear();

    const response = await POST(buildImageRequest());
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(body).toMatchObject({
      error: {
        code: "RATE_LIMITED",
      },
    });
    expect(loadTargetedRuntimeCatalog).not.toHaveBeenCalled();
    expect(loadRuntimeInsightsForScanEpoch).not.toHaveBeenCalled();
    expect(saveScanSession).not.toHaveBeenCalled();
    expect(extractTextWithGoogleVision).not.toHaveBeenCalled();
  });

  it("rejects uploaded images when OCR is not configured instead of scanning seed demo rows", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);

    const response = await POST(buildImageRequest());
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body).toMatchObject({
      error: {
        code: "OCR_FAILED",
      },
    });
    expect(loadTargetedRuntimeCatalog).not.toHaveBeenCalled();
    expect(saveScanSession).not.toHaveBeenCalled();
    expect(extractTextWithGoogleVision).not.toHaveBeenCalled();
  });

  it("wires runtime candidate matching through explicit server flags for manual candidate smokes", async () => {
    process.env.RUNTIME_CANDIDATE_MATCHING_ENABLED = "true";
    process.env.RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED = "true";
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_milk_shufersal",
        sourceItemName: "חלב תנובה 3% 1 ליטר",
        normalizedSourceName: "חלב תנובה 3% 1 ליטר",
        price: 6.2,
        storeName: "שופרסל אבן גבירול",
      },
      {
        ...catalogRows[0],
        sourceProductId: "sp_milk_rami",
        sourceItemName: "חלב תנובה 3% 1 ליטר",
        normalizedSourceName: "חלב תנובה 3% 1 ליטר",
        chainCode: "7290058140886",
        chainName: "rami_levy",
        chainHebrewName: "רמי לוי",
        price: 5.9,
        storeName: "רמי לוי רמת החייל",
      },
    ]);

    const response = await POST(
      buildJsonRequest({
        lines: [
          {
            id: "manual_candidate_1",
            rawName: "חלב תנובה 3% 1 ליטר",
            itemCode: null,
            lineTotal: 7.5,
          },
        ],
      }),
    );
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      name: "חלב תנובה 3% 1 ליטר",
      barcode: null,
      matchType: "runtime_candidate",
      matchEvidence: {
        kind: "runtime_candidate",
        label: "התאמת שם מבוקרת",
        matchedValue: "חלב תנובה 3% 1 ליטר",
        sourceBacked: true,
        runtimeOnly: true,
        evaluatorGuarded: true,
      },
      pricePaid: 7.5,
      priceFair: 5.9,
      diff: 1.6,
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי רמת החייל",
    });
    expect(body.capabilityFlags).toMatchObject({
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      guardedRuntimeCandidateMatchingEnabled: true,
      matchingMode: "guarded_runtime_candidates",
      runtimeCandidateMatchingEnabled: true,
      livePriceComparisonReady: true,
    });
    expect(body.intake?.blockers).not.toContain(
      "runtime_candidate_matching_blocked_until_guardrail",
    );
    expect(body.intake?.blockers).not.toContain(
      "fuzzy_matching_blocked_until_false_positive_evaluator",
    );
  });

  it("loads runtime insights and persists enriched matched products", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_tuna_variant",
        sourceItemCode: "7290005287992",
        sourceItemName: "טונה סטארקיסט במים 12*160 גרם",
        normalizedSourceName: "טונה סטארקיסט במים 12 160 גרם",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp_starkist_tuna_water_12_pack",
        canonicalName: "טונה סטארקיסט במים 12*160 גרם",
        normalizedCanonicalName: "טונה סטארקיסט במים 12 160 גרם",
        brand: "סטארקיסט",
        category: "pantry",
        price: 22.1,
        unitPrice: 22.1,
      },
    ]);
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockResolvedValue([
      {
        id: "insight_tuna_tax",
        canonicalProductId: null,
        productBarcode: "7290005287206",
        productName: "שימורי טונה סטארקיסט",
        normalizedProductName: "שימורי טונה סטארקיסט",
        category: "מכס יבוא",
        insightText: "מס היבוא על טונה מייקר את המדף.",
        reasonCategory: "import_tax",
      },
    ]);

    const response = await POST(
      buildJsonRequest({
        lines: [
          {
            id: "manual_tuna",
            rawName: "טונה סטארקיסט במים 12*160 גרם",
            itemCode: "7290005287992",
            lineTotal: 28.9,
          },
        ],
      }),
    );
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(loadRuntimeInsightsForScanEpoch).toHaveBeenCalledOnce();
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      matchType: "barcode",
      pricePaid: 28.9,
      priceFair: 22.1,
      diff: 6.8,
      hasInsight: true,
      insight: {
        category: "מכס יבוא",
        text: "מס היבוא על טונה מייקר את המדף.",
        reasonCategory: "import_tax",
      },
    });
    expect(saveScanSession).toHaveBeenCalledWith(
      expect.objectContaining({
        products: [
          expect.objectContaining({
            hasInsight: true,
            insight: expect.objectContaining({
              category: "מכס יבוא",
            }),
          }),
        ],
      }),
      epochClient,
    );
  });

  it("returns and persists matched products with insights before matched products without insights", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);
    mockTargetedRuntimeCatalog([
      catalogRow({
        sourceProductId: "sp_milk",
        sourceItemCode: "7290004131074",
        sourceItemName: "חלב תנובה 3% 1 ליטר",
        canonicalProductId: "cp_milk",
        canonicalName: "חלב תנובה 3% 1 ליטר",
        price: 6.2,
      }),
      catalogRow({
        sourceProductId: "sp_tuna",
        sourceItemCode: "7290005287992",
        sourceItemName: "טונה סטארקיסט במים 160 גרם",
        canonicalProductId: "cp_tuna",
        canonicalName: "טונה סטארקיסט במים 160 גרם",
        price: 22.1,
      }),
    ]);
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockResolvedValue([
      insightRow({
        id: "insight_tuna",
        canonicalProductId: "cp_tuna",
        insightText: "הטונה הזאת כנראה לא שחתה אפילו קרוב לישראל.",
      }),
    ]);

    const response = await POST(
      buildJsonRequest({
        lines: [
          {
            id: "manual_milk",
            rawName: "חלב תנובה 3% 1 ליטר",
            itemCode: "7290004131074",
            lineTotal: 8.5,
          },
          {
            id: "manual_tuna",
            rawName: "טונה סטארקיסט במים 160 גרם",
            itemCode: "7290005287992",
            lineTotal: 28.9,
          },
        ],
      }),
    );
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products.map((product) => product.id)).toEqual([
      "mvp_2_cp_tuna",
      "mvp_1_cp_milk",
    ]);
    expect(body.products.map((product) => product.hasInsight)).toEqual([
      true,
      false,
    ]);
    expect(saveScanSession).toHaveBeenCalledWith(
      expect.objectContaining({
        products: [
          expect.objectContaining({ id: "mvp_2_cp_tuna", hasInsight: true }),
          expect.objectContaining({ id: "mvp_1_cp_milk", hasInsight: false }),
        ],
      }),
      epochClient,
    );
  });

  it("continues scanning when optional runtime insights fail to load", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);
    vi.mocked(loadRuntimeInsightsForScanEpoch).mockRejectedValue(
      new Error('column "active" does not exist'),
    );

    try {
      const response = await POST(
        buildJsonRequest({
          lines: [
            {
              id: "manual_milk",
              rawName: "חלב תנובה 3% 1 ליטר",
              itemCode: "7290004131074",
              lineTotal: 7.35,
            },
          ],
        }),
      );
      const body = (await response.json()) as ScanResponse;

      expect(response.status).toBe(200);
      expect(loadRuntimeInsightsForScanEpoch).toHaveBeenCalledOnce();
      expect(body.products).toHaveLength(1);
      expect(body.products[0]).toMatchObject({
        matchType: "barcode",
        pricePaid: 7.35,
        priceFair: 6.2,
        diff: 1.15,
        hasInsight: false,
      });
      expect(body.products[0].insight).toBeUndefined();
      expect(saveScanSession).toHaveBeenCalledWith(
        expect.objectContaining({
          products: [
            expect.objectContaining({
              hasInsight: false,
            }),
          ],
        }),
        epochClient,
      );
      expect(warnSpy).toHaveBeenCalledWith(
        "[api/scan] failed to load runtime insights; continuing without editorial insights",
        expect.any(Error),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("rejects uploaded images when OCR execution is disabled instead of scanning seed demo rows", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);

    const response = await POST(buildImageRequest());
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body).toMatchObject({
      error: {
        code: "OCR_FAILED",
      },
    });
    expect(loadTargetedRuntimeCatalog).not.toHaveBeenCalled();
    expect(saveScanSession).not.toHaveBeenCalled();
    expect(extractTextWithGoogleVision).not.toHaveBeenCalled();
  });

  it("marks Google Vision OCR output as accepted exact-code intake only", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "חלב תנובה 3% 1 ליטר 7290004131074 7.35\nלתשלום: 7.35",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.sessionId).toBe("scan_session_1");
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      barcode: "7290004131074",
      matchType: "barcode",
      pricePaid: 7.35,
      priceFair: 6.2,
      diff: 1.15,
    });
    expect(body.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: expect.any(String),
        barcode: "7290004131074",
        status: "found_cheaper",
        reason: "found_strictly_cheaper",
        selectedPrice: 6.2,
        receiptComparableUnitPrice: 7.35,
      }),
    ]);
    expect(body.intake).toMatchObject({
      mode: "google_vision_ocr_code_price_lines",
      ocrAttempted: true,
      evidenceStatus: "ocr_benchmark_accepted_exact_code_price_lines_only",
      detectedReceiptTotal: 7.35,
      diagnostics: {
        ocrLineCount: 2,
        normalizedCandidateCount: 0,
        rejectedRowCount: 0,
        strategyCounts: {},
        layoutCounters: {
          pages: 0,
          blocks: 0,
          tokens: 0,
        },
        parsedLineCount: 1,
      },
    });
    expect(body.intake?.blockers).toEqual(
      expect.arrayContaining([
        "ocr_output_exact_code_price_lines_only",
        "broad_ocr_live_proof_blocked_until_source_alias_expansion",
        "active_alias_matching_unavailable_no_unambiguous_active_aliases",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
    expect(body.intake?.blockers).not.toContain("ocr_benchmark_not_passed");
    expect(body.intake?.blockers).not.toContain("ocr_parser_acceptance_not_passed");
    expect(body.intake?.blockers).not.toContain("ocr_provider_blocked_until_benchmark");
    expect(body.capabilityFlags).toMatchObject({
      ocrProviderConfigured: true,
      ocrProviderExecutionAllowed: true,
      livePriceComparisonReady: true,
      storePricesAvailable: true,
      comparisonScope: {
        mode: "approved_evidence_store_set",
        chainCount: 1,
        storeCount: 1,
        includesBroaderProofStores: false,
        releaseStatus: "diagnostic_until_live_smoke",
      },
    });
  });

  it("matches Weezmo rows whose barcode is stacked below the priced product row", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      catalogRow({
        sourceProductId: "sp_weezmo_paper",
        sourceItemCode: "7290103705633",
        sourceItemName: "נייר טואלט דו שכבתי",
        canonicalProductId: "cp_weezmo_paper",
        canonicalName: "נייר טואלט דו שכבתי",
        price: 24.9,
      }),
      catalogRow({
        sourceProductId: "sp_weezmo_cat_litter",
        sourceItemCode: "7290000805917",
        sourceItemName: "לה קט גריל 2.85 ק\"ג",
        canonicalProductId: "cp_weezmo_cat_litter",
        canonicalName: "לה קט גריל 2.85 ק\"ג",
        price: 50.9,
      }),
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: [
        "receipts.weezmo.com",
        "29.90",
        "1",
        "57.90",
        "1",
        "נייר טואלט דו שכבתי",
        "7290103705633",
        "לה קט גריל 2.85 ק\"ג",
        "7290000805917",
      ].join("\n"),
      layout: {
        pages: [{ pageIndex: 0, width: 1000, height: 1800 }],
        blocks: [],
        tokens: [
          visionLayoutToken("29.90", 0.08, 0.2, 0.15, 0.22, 0),
          visionLayoutToken("1", 0.35, 0.2, 0.37, 0.22, 1),
          visionLayoutToken("נייר", 0.85, 0.2, 0.91, 0.22, 2),
          visionLayoutToken("טואלט", 0.76, 0.2, 0.84, 0.22, 3),
          visionLayoutToken("דו", 0.71, 0.2, 0.75, 0.22, 4),
          visionLayoutToken("שכבתי", 0.61, 0.2, 0.7, 0.22, 5),
          visionLayoutToken("7290103705633", 0.73, 0.225, 0.91, 0.235, 6),
          visionLayoutToken("57.90", 0.08, 0.27, 0.15, 0.29, 7),
          visionLayoutToken("1", 0.35, 0.27, 0.37, 0.29, 8),
          visionLayoutToken("לה", 0.87, 0.27, 0.91, 0.29, 9),
          visionLayoutToken("קט", 0.82, 0.27, 0.86, 0.29, 10),
          visionLayoutToken("גריל", 0.74, 0.27, 0.81, 0.29, 11),
          visionLayoutToken("2.85", 0.65, 0.27, 0.72, 0.29, 12),
          visionLayoutToken("ק\"ג", 0.58, 0.27, 0.64, 0.29, 13),
          visionLayoutToken("7290000805917", 0.73, 0.295, 0.91, 0.305, 14),
        ],
      },
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(loadTargetedRuntimeCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptLines: [
          expect.objectContaining({
            itemCode: "7290103705633",
            rawName: "נייר טואלט דו שכבתי",
            lineTotal: 29.9,
          }),
          expect.objectContaining({
            itemCode: "7290000805917",
            rawName: "לה קט גריל 2.85 ק\"ג",
            lineTotal: 57.9,
          }),
        ],
      }),
    );
    expect(body.products).toEqual([
      expect.objectContaining({
        barcode: "7290103705633",
        pricePaid: 29.9,
        priceFair: 24.9,
      }),
      expect.objectContaining({
        barcode: "7290000805917",
        pricePaid: 57.9,
        priceFair: 50.9,
      }),
    ]);
    expect(body.products).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          barcode: "7290103705633",
          pricePaid: 2.85,
        }),
      ]),
    );
    expect(body.intake).toMatchObject({
      diagnostics: {
        normalizedCandidateCount: 2,
        strategyCounts: {
          layout_stacked_code_product_row: 2,
        },
        parsedLineCount: 2,
      },
    });
  });

  it("loads only receipt-scoped runtime catalog rows after OCR intake", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "שופרסל בעמ\nחלב תנובה 3% 1 ליטר 7290004131074 7.35\nלתשלום: 7.35",
    });

    const response = await POST(buildImageRequest());

    expect(response.status).toBe(200);
    expect(loadTargetedRuntimeCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptLines: expect.arrayContaining([
          expect.objectContaining({ itemCode: "7290004131074" }),
        ]),
        receiptStore: expect.objectContaining({ chain: "שופרסל" }),
        enableChainShortCodeMatching: true,
      }),
    );
  });

  it("passes Carrefour OCR chain context into targeted runtime matching", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_colgate_carrefour",
        sourceItemCode: "35000458360",
        sourceItemName: "קולגייט אופטיק וויט",
        normalizedSourceName: "קולגייט אופטיק וויט",
        barcodeKind: "chain_private",
        canonicalProductId: "cp_colgate_optic_white",
        canonicalName: "קולגייט אופטיק וויט",
        normalizedCanonicalName: "קולגייט אופטיק וויט",
        chainCode: "7290055700007",
        chainName: "carrefour",
        chainHebrewName: "קרפור",
        storeName: "קרפור מרקט אילת",
        storeRef: "002",
        storeCity: null,
        snapshotDate: "2026-06-25",
        price: 22.8,
        unitPrice: null,
        priceUpdateDate: "2026-06-25",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "קרפור\nקולגייט אופטיק וויט 35000458360 29.90\nלתשלום: 29.90",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(loadTargetedRuntimeCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptLines: expect.arrayContaining([
          expect.objectContaining({ itemCode: "35000458360" }),
        ]),
        receiptStore: expect.objectContaining({ chain: "קרפור", name: "קרפור" }),
      }),
    );
    expect(body.intake).toMatchObject({
      sanitizedHeaderText: "carrefour chain_only",
    });
    expect(body.products).toEqual([
      expect.objectContaining({
        barcode: null,
        cheapestChain: "קרפור",
        matchEvidence: expect.objectContaining({
          kind: "private_source_code",
          matchedValue: "35000458360",
        }),
        matchType: "source_code",
      }),
    ]);
  });

  it("passes Osher Ad OCR chain context into targeted runtime matching", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_cucumber_osher",
        sourceItemCode: "12345678",
        sourceItemName: "מלפפון",
        normalizedSourceName: "מלפפון",
        barcodeKind: "chain_private",
        canonicalProductId: "cp_cucumber",
        canonicalName: "מלפפון",
        normalizedCanonicalName: "מלפפון",
        chainCode: "7290103152017",
        chainName: "osher_ad",
        chainHebrewName: "אושר עד",
        storeName: "אושר עד בני ברק",
        storeRef: "001",
        storeCity: null,
        snapshotDate: "2026-06-27",
        price: 5.9,
        unitPrice: null,
        priceUpdateDate: "2026-06-27",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "אושר עד\nמלפפון 12345678 8.00\nלתשלום: 8.00",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(loadTargetedRuntimeCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptLines: expect.arrayContaining([
          expect.objectContaining({ itemCode: "12345678" }),
        ]),
        receiptStore: expect.objectContaining({ chain: "אושר עד", name: "אושר עד" }),
      }),
    );
    expect(body.intake).toMatchObject({
      sanitizedHeaderText: "osher_ad chain_only",
    });
    expect(body.products).toEqual([
      expect.objectContaining({
        barcode: null,
        cheapestChain: "אושר עד",
        matchEvidence: expect.objectContaining({
          kind: "private_source_code",
          matchedValue: "12345678",
        }),
        matchType: "source_code",
      }),
    ]);
  });

  it("passes Tiv Taam OCR chain context into targeted runtime matching", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_private_tiv",
        sourceItemCode: "12345678",
        sourceItemName: "מוצר פרטי טיב",
        normalizedSourceName: "מוצר פרטי טיב",
        barcodeKind: "chain_private",
        canonicalProductId: "cp_private_tiv",
        canonicalName: "מוצר פרטי טיב",
        normalizedCanonicalName: "מוצר פרטי טיב",
        chainCode: "7290873255550",
        chainName: "tiv_taam",
        chainHebrewName: "טיב טעם",
        storeName: "טיב טעם רמת החייל",
        storeRef: "002",
        storeCity: null,
        snapshotDate: "2026-06-28",
        price: 5.9,
        unitPrice: null,
        priceUpdateDate: "2026-06-28",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "טיב טעם\nמוצר פרטי טיב 12345678 8.00\nלתשלום: 8.00",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(loadTargetedRuntimeCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptLines: expect.arrayContaining([
          expect.objectContaining({ itemCode: "12345678" }),
        ]),
        receiptStore: expect.objectContaining({ chain: "טיב טעם", name: "טיב טעם" }),
      }),
    );
    expect(body.intake).toMatchObject({
      sanitizedHeaderText: "tiv_taam chain_only",
    });
    expect(body.products).toEqual([
      expect.objectContaining({
        barcode: null,
        cheapestChain: "טיב טעם",
        matchEvidence: expect.objectContaining({
          kind: "private_source_code",
          matchedValue: "12345678",
        }),
        matchType: "source_code",
      }),
    ]);
  });

  it("returns a sanitized response-only debug trace when requested", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "חלב תנובה 3% 1 ליטר 7290004131074 7.35\nלתשלום: 7.35",
    });

    const response = await POST(buildImageRequest({ debug: true }));
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.debugTrace).toMatchObject({
      enabled: true,
      scanId: "scan_session_1",
      summary: {
        parsedRows: 1,
        barcodeMatches: 1,
        cheaperRows: 1,
      },
      intakeRows: [
        expect.objectContaining({
          code: "7290004131074",
          rawName: "חלב תנובה 3% 1 ליטר",
        }),
      ],
      normalizedRows: [
        expect.objectContaining({
          normalizedCode: "7290004131074",
          cleanName: "חלב תנובה 3% 1 ליטר",
        }),
      ],
      barcodeMatches: [
        expect.objectContaining({
          barcode: "7290004131074",
          status: "found_cheaper",
        }),
      ],
      aliasCandidates: {
        note: expect.stringContaining("final alias/runtime-candidate decisions"),
      },
      finalRows: {
        cheaper: [
          expect.objectContaining({
            barcode: "7290004131074",
          }),
        ],
      },
    });
    expect(saveScanSession).toHaveBeenCalledWith(
      expect.not.objectContaining({
        debugTrace: expect.anything(),
      }),
      epochClient,
    );
  });

  it("does not return a debug trace in production even when requested", async () => {
    vi.stubEnv("NODE_ENV", "production");

    try {
      const response = await POST(
        buildJsonRequest({
          debug: true,
          lines: [
            {
              id: "manual_production_debug",
              rawName: "חלב תנובה 3% 1 ליטר",
              itemCode: "7290004131074",
              lineTotal: 7.35,
            },
          ],
        }),
      );
      const body = (await response.json()) as ScanResponse;

      expect(response.status).toBe(200);
      expect(body.debugTrace).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("logs unexpected scan failures before returning a safe 503 response", async () => {
    const dependencyError = new Error("database unavailable");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(loadTargetedRuntimeCatalog).mockRejectedValueOnce(dependencyError);

    try {
      const response = await POST(
        buildJsonRequest({
          lines: [
            {
              id: "manual_failure",
              rawName: "חלב תנובה 3% 1 ליטר",
              itemCode: "7290004131074",
              lineTotal: 7.35,
            },
          ],
        }),
      );
      const body = (await response.json()) as ApiError;

      expect(response.status).toBe(503);
      expect(body.error.code).toBe("INTERNAL");
      expect(errorSpy).toHaveBeenCalledWith(
        "[api/scan] unhandled request failure",
        dependencyError,
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("wires canonical identity lookup as diagnostic-only behind explicit server flags", async () => {
    process.env.CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED = "true";
    process.env.CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED = "true";
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_badin_blue",
        sourceItemCode: "7290000342856",
        sourceItemName: "בדין מרכך כביסה כחול",
        normalizedSourceName: "בדין מרכך כביסה כחול",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp_badin_blue",
        canonicalName: "בדין מרכך כביסה כחול",
        normalizedCanonicalName: "בדין מרכך כביסה כחול",
        brand: "בדין",
        manufacturerName: "בדין",
        price: 24.9,
      },
    ]);

    const response = await POST(
      buildJsonRequest({
        lines: [
          {
            id: "manual_identity_index_1",
            rawName: "כביסה בדין כחול 4 קג",
            itemCode: "342856",
            lineTotal: 29.9,
          },
        ],
      }),
    );
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toEqual([]);
    expect(body.unmatchedProducts).toEqual([
      expect.objectContaining({
        id: "manual_identity_index_1",
        barcode: "342856",
        reason: "matched_identity_index_diagnostic_only",
      }),
    ]);
    expect(body.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "manual_identity_index_1",
        status: "found_identity_diagnostic_only",
        reason: "matched_identity_index_diagnostic_only",
        matchKind: "identity_index",
        canonicalProductId: "cp_badin_blue",
        selectedPrice: 24.9,
        receiptComparableUnitPrice: 29.9,
      }),
    ]);
    expect(body.capabilityFlags).toMatchObject({
      canonicalIdentityDiagnosticLookupEnabled: true,
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      livePriceComparisonReady: false,
    });
    expect(body.intake?.blockers).toContain(
      "canonical_identity_diagnostic_lookup_not_customer_facing",
    );
  });

  it("returns only sanitized OCR header source-context hints", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: `
        רמי לוי שיווק השקמה
        דבורה הנביאה 127 רמת החייל
        טלפון 03-1234567
        חלב תנובה 3% 1 ליטר 7290004131074 7.35
        לתשלום: 7.35
      `,
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;
    const serializedBody = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.intake).toMatchObject({
      mode: "google_vision_ocr_code_price_lines",
      sanitizedHeaderText: "rami_levy selected_store_id 055",
    });
    expect(serializedBody).not.toContain("דבורה הנביאה");
    expect(serializedBody).not.toContain("03-1234567");
  });

  it("reports exact-code hits that are found but not cheaper without returning product cards", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        price: 7.35,
        storeName: "שופרסל אבן גבירול",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "חלב תנובה 3% 1 ליטר 7290004131074 7.35\nלתשלום: 7.35",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toEqual([]);
    expect(body.unmatchedProducts).toEqual([
      expect.objectContaining({
        barcode: "7290004131074",
        reason: "matched_source_not_cheaper",
      }),
    ]);
    expect(body.matchDiagnostics).toEqual([
      expect.objectContaining({
        barcode: "7290004131074",
        status: "found_not_cheaper",
        reason: "matched_source_not_cheaper",
        selectedPrice: 7.35,
        receiptComparableUnitPrice: 7.35,
      }),
    ]);
    expect(body.summary).toMatchObject({
      matchedCount: 0,
      unmatchedCount: 1,
      frayerTax: 0,
    });
  });

  it("does not let a newer unrelated snapshot hide older priced exact-code hits", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_tnuva_milk_stale",
        price: 5.9,
        snapshotDate: "2026-06-15",
        storeName: "שופרסל אבן גבירול",
      },
      {
        ...catalogRows[0],
        sourceProductId: "sp_other_fresh",
        sourceItemCode: "7290000000006",
        sourceItemName: "מוצר אחר",
        canonicalProductId: "cp_other",
        canonicalName: "מוצר אחר",
        normalizedCanonicalName: "מוצר אחר",
        price: 4.9,
        snapshotDate: "2026-06-16",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "חלב תנובה 3% 1 ליטר 7290004131074 7.35\nלתשלום: 7.35",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toEqual([
      expect.objectContaining({
        barcode: "7290004131074",
        pricePaid: 7.35,
        priceFair: 5.9,
        matchType: "barcode",
      }),
    ]);
    expect(body.unmatchedProducts).toEqual([]);
    expect(body.matchDiagnostics).toEqual([
      expect.objectContaining({
        barcode: "7290004131074",
        status: "found_cheaper",
        reason: "found_strictly_cheaper",
        selectedPrice: 5.9,
      }),
    ]);
  });

  it("matches OCR-extracted UPC-A codes against priced catalog rows without promoting OCR proof", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_cocoa_shufersal",
        sourceItemCode: "884912129512",
        sourceItemName: "קוקו פבס דגני בוקר",
        normalizedSourceName: "קוקו פבס דגני בוקר",
        barcodeKind: "global_upca",
        canonicalProductId: "cp_cocoa_pebbles_cereal_311g",
        canonicalName: "דגני בוקר קוקו פבס 311 גרם",
        normalizedCanonicalName: "דגני בוקר קוקו פבס 311 גרם",
        chainCode: "7290027600007",
        chainName: "shufersal",
        chainHebrewName: "שופרסל",
        storeName: "שופרסל אבן גבירול",
        price: 26.9,
        priceUpdateDate: "2026-06-13",
      },
      {
        ...catalogRows[0],
        sourceProductId: "sp_cocoa_rami_levy",
        sourceItemCode: "884912129512",
        sourceItemName: "קוקו פבס דגני בוקר",
        normalizedSourceName: "קוקו פבס דגני בוקר",
        barcodeKind: "global_upca",
        canonicalProductId: "cp_cocoa_pebbles_cereal_311g",
        canonicalName: "דגני בוקר קוקו פבס 311 גרם",
        normalizedCanonicalName: "דגני בוקר קוקו פבס 311 גרם",
        chainCode: "7290058140886",
        chainName: "rami_levy",
        chainHebrewName: "רמי לוי",
        storeName: "רמי לוי רמת החייל",
        price: 21.9,
        priceUpdateDate: "2026-06-13",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "קוקו פבס דגני בוקר 884912129512 26.90",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      barcode: "884912129512",
      matchType: "barcode",
      pricePaid: 26.9,
      priceFair: 21.9,
      diff: 5,
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי רמת החייל",
    });
    expect(body.intake).toMatchObject({
      mode: "google_vision_ocr_code_price_lines",
      ocrAttempted: true,
      evidenceStatus: "ocr_benchmark_accepted_exact_code_price_lines_only",
    });
    expect(body.intake?.blockers).toEqual(
      expect.arrayContaining([
        "ocr_output_exact_code_price_lines_only",
        "broad_ocr_live_proof_blocked_until_source_alias_expansion",
        "active_alias_matching_unavailable_no_unambiguous_active_aliases",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
    expect(body.intake?.blockers).not.toContain("ocr_benchmark_not_passed");
    expect(body.intake?.blockers).not.toContain("ocr_parser_acceptance_not_passed");
    expect(body.intake?.blockers).not.toContain("ocr_provider_blocked_until_benchmark");
    expect(body.capabilityFlags).toMatchObject({
      activeAliasMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      ocrProviderConfigured: true,
      ocrProviderExecutionAllowed: true,
      storePricesAvailable: true,
      livePriceComparisonReady: true,
    });
  });

  it("feeds OCR name-only lines to runtime candidates only behind explicit gates", async () => {
    process.env.RUNTIME_CANDIDATE_MATCHING_ENABLED = "true";
    process.env.RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED = "true";
    process.env.OCR_NAME_ONLY_RUNTIME_FEED_ENABLED = "true";
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_cookies_rami_levy",
        sourceItemCode: "8410376037883",
        sourceItemName: "עוגיות שוקולד ציפס ל",
        normalizedSourceName: "עוגיות שוקולד ציפס ל",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp_cookies",
        canonicalName: "עוגיות שוקולד ציפס ל",
        normalizedCanonicalName: "עוגיות שוקולד ציפס ל",
        chainCode: "7290058140886",
        chainName: "rami_levy",
        chainHebrewName: "רמי לוי",
        storeName: "רמי לוי רמת החייל",
        price: 11.9,
        priceUpdateDate: "2026-06-13",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: [
        "37.20 עוגיות שוקולד ציפס ל",
        "12.40 X 3",
        "לתשלום: 37.20",
      ].join("\n"),
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      barcode: null,
      matchType: "runtime_candidate",
      matchEvidence: {
        kind: "runtime_candidate",
        sourceBacked: true,
        runtimeOnly: true,
        evaluatorGuarded: true,
      },
      pricePaid: 37.2,
      priceFair: 35.7,
      diff: 1.5,
      receiptQuantity: 3,
      receiptUnitPrice: 12.4,
      fairUnitPrice: 11.9,
    });
    expect(body.intake).toMatchObject({
      mode: "google_vision_ocr_code_name_price_lines",
      ocrAttempted: true,
      evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
      detectedReceiptTotal: 37.2,
    });
    expect(body.intake?.blockers).toEqual(
      expect.arrayContaining([
        "ocr_output_name_only_rows_runtime_candidate_gated",
        "broad_ocr_live_proof_blocked_until_source_alias_expansion",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
    expect(body.capabilityFlags).toMatchObject({
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      guardedRuntimeCandidateMatchingEnabled: true,
      matchingMode: "guarded_runtime_candidates",
      runtimeCandidateMatchingEnabled: true,
      livePriceComparisonReady: true,
    });
  });

  it("normalizes OCR quantity rows before returning cheaper evidence", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([
      {
        ...catalogRows[0],
        sourceProductId: "sp_cookies_rami_levy",
        sourceItemCode: "8410376037883",
        sourceItemName: "עוגיות שוקולד ציפס ל",
        normalizedSourceName: "עוגיות שוקולד ציפס ל",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp_cookies",
        canonicalName: "עוגיות שוקולד ציפס ל",
        normalizedCanonicalName: "עוגיות שוקולד ציפס ל",
        chainCode: "7290058140886",
        chainName: "rami_levy",
        chainHebrewName: "רמי לוי",
        storeName: "רמי לוי רמת החייל",
        price: 11.9,
        priceUpdateDate: "2026-06-13",
      },
    ]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: [
        "37.20 עוגיות שוקולד ציפ 8410376037883",
        "12.40 X 3",
        "לתשלום: 37.20",
      ].join("\n"),
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      barcode: "8410376037883",
      matchType: "barcode",
      pricePaid: 37.2,
      priceFair: 35.7,
      diff: 1.5,
      receiptQuantity: 3,
      receiptUnitPrice: 12.4,
      fairUnitPrice: 11.9,
    });
    expect(body.summary).toMatchObject({
      paidTotal: 37.2,
      fairTotal: 35.7,
      frayerTax: 1.5,
      frayerTaxPct: 4.03,
    });
  });

  it("preserves OCR quantity evidence on unmatched rows", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([]);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: [
        "20.90 X 2 41.80 גולון ללא גלוטן ש 8410376061772",
        "לתשלום: 41.80",
      ].join("\n"),
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toEqual([]);
    expect(body.unmatchedProducts).toEqual([
      expect.objectContaining({
        barcode: "8410376061772",
        name: "גולון ללא גלוטן ש",
        pricePaid: 41.8,
        receiptLineTotal: 41.8,
        receiptQuantity: 2,
        receiptUnitPrice: 20.9,
        reason: "no_seed_source_match",
      }),
    ]);
    expect(body.summary).toMatchObject({
      matchedCount: 0,
      receiptLineCount: 1,
      unmatchedCount: 1,
      unmatchedPaidTotal: 41.8,
    });
  });

  it("matches OCR text through approved active aliases without enabling fuzzy matching", async () => {
    const activeAliasRows: RuntimeActiveAliasRow[] = [
      {
        ...catalogRows[0],
        aliasId: "alias_toothpaste",
        aliasName: "קולגייט טוטאל לבן",
        normalizedAlias: "קולגייט טוטאל לבן",
        aliasType: "receipt_name",
        aliasCreationMethod: "manual_review",
        aliasConfidence: 1,
        sourceProductId: "sp_colgate_rami",
        sourceItemCode: "7290119373048",
        sourceItemName: "משחת שיניים קולגייט טוטאל",
        normalizedSourceName: "משחת שיניים קולגייט טוטאל",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp_colgate_total",
        canonicalName: "משחת שיניים קולגייט טוטאל",
        normalizedCanonicalName: "משחת שיניים קולגייט טוטאל",
        chainName: "rami_levy",
        chainHebrewName: "רמי לוי",
        storeName: "רמי לוי רמת החייל",
        price: 9.7,
      },
    ];

    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    mockTargetedRuntimeCatalog([], activeAliasRows);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "קולגייט טוטאל לבן 7290119373048 10.70\nלתשלום: 10.70",
    });

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({
      name: "משחת שיניים קולגייט טוטאל",
      barcode: null,
      matchType: "active_alias",
      pricePaid: 10.7,
      priceFair: 9.7,
      diff: 1,
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי רמת החייל",
    });
    expect(body.intake?.blockers).toEqual(
      expect.arrayContaining([
        "ocr_output_exact_code_price_lines_only",
        "broad_ocr_live_proof_blocked_until_source_alias_expansion",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
    expect(body.intake?.blockers).not.toContain(
      "active_alias_matching_unavailable_no_unambiguous_active_aliases",
    );
    expect(body.capabilityFlags).toMatchObject({
      activeAliasMatchingEnabled: true,
      fuzzyMatchingEnabled: false,
      livePriceComparisonReady: true,
    });
  });
});

function buildImageRequest(options: { debug?: boolean } = {}) {
  const form = new FormData();
  if (options.debug) {
    form.set("debug", "1");
  }
  form.append(
    "receiptImage",
    new Blob([JPEG_BYTES], { type: "image/jpeg" }),
    "receipt.jpg",
  );

  return new Request("http://localhost/api/scan", {
    method: "POST",
    headers: { "content-length": "512" },
    body: form,
  });
}

function buildJsonRequest(body: unknown) {
  return new Request("http://localhost/api/scan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function visionLayoutToken(
  text: string,
  left: number,
  top: number,
  right: number,
  bottom: number,
  wordIndex: number,
) {
  return {
    text,
    confidence: 0.99,
    pageIndex: 0,
    blockIndex: 0,
    paragraphIndex: 0,
    wordIndex,
    boundingBox: {
      vertices: [],
      pageRelative: { left, top, right, bottom },
    },
  };
}

function catalogRow(
  overrides: Pick<
    RuntimeCatalogRow,
    | "sourceProductId"
    | "sourceItemCode"
    | "sourceItemName"
    | "canonicalProductId"
    | "canonicalName"
    | "price"
  >,
): RuntimeCatalogRow {
  return {
    sourceProductId: overrides.sourceProductId,
    sourceItemCode: overrides.sourceItemCode,
    sourceItemName: overrides.sourceItemName,
    normalizedSourceName: overrides.sourceItemName,
    barcodeKind: "global_ean13",
    canonicalProductId: overrides.canonicalProductId,
    canonicalName: overrides.canonicalName,
    normalizedCanonicalName: overrides.canonicalName,
    chainCode: "7290027600007",
    chainName: "shufersal",
    chainHebrewName: "שופרסל",
    storeName: "אבן גבירול",
    storeRef: "store_shufersal_selected_179",
    storeCity: "תל אביב",
    snapshotDate: "2026-06-16",
    price: overrides.price,
    unitPrice: null,
    priceUpdateDate: "2026-06-13",
  };
}

function insightRow(
  overrides: Pick<RuntimeInsightRow, "id" | "canonicalProductId" | "insightText">,
): RuntimeInsightRow {
  return {
    id: overrides.id,
    canonicalProductId: overrides.canonicalProductId,
    productBarcode: null,
    productName: null,
    normalizedProductName: null,
    category: "market_concentration",
    insightText: overrides.insightText,
    reasonCategory: "market_concentration",
  };
}

function mockTargetedRuntimeCatalog(
  rows: RuntimeCatalogRow[],
  activeAliasRows: RuntimeActiveAliasRow[] = [],
) {
  vi.mocked(loadTargetedRuntimeCatalog).mockResolvedValue({
    catalogRows: rows,
    activeAliasRows,
  });
}
