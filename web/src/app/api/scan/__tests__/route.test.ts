import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import type { RuntimeCatalogRow } from "@/lib/backend/runtime-matcher";
import {
  loadManualSeedDemoCatalog,
  saveScanSession,
} from "@/lib/server/mvp-catalog-repository";
import {
  extractTextWithGoogleVision,
  isGoogleVisionConfigured,
  isGoogleVisionOcrExecutionAllowed,
} from "@/lib/server/ocr/google-vision";
import type { ScanResponse } from "@/types/api";

vi.mock("@/lib/server/mvp-catalog-repository", () => ({
  loadManualSeedDemoCatalog: vi.fn(),
  saveScanSession: vi.fn(),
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
    storeCity: "תל אביב",
    snapshotDate: "2026-06-16",
    price: 6.2,
    unitPrice: null,
    priceUpdateDate: "2026-06-13",
  },
];

describe("POST /api/scan OCR intake", () => {
  beforeEach(() => {
    vi.mocked(loadManualSeedDemoCatalog).mockResolvedValue(catalogRows);
    vi.mocked(saveScanSession).mockResolvedValue("scan_session_1");
    vi.mocked(extractTextWithGoogleVision).mockReset();
    vi.mocked(isGoogleVisionConfigured).mockReset();
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReset();
  });

  it("falls back to the manual seed demo when an image is uploaded without OCR configuration", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(false);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.sessionId).toBe("scan_session_1");
    expect(body.intake).toMatchObject({
      mode: "manual_seed_demo_without_ocr",
      ocrAttempted: false,
      evidenceStatus: "demo_only_not_ocr_or_live_proof",
    });
    expect(body.capabilityFlags).toMatchObject({
      ocrProviderConfigured: false,
      ocrProviderExecutionAllowed: false,
    });
    expect(extractTextWithGoogleVision).not.toHaveBeenCalled();
  });

  it("does not call Google Vision when the key exists but test-only execution is disabled", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(false);

    const response = await POST(buildImageRequest());
    const body = (await response.json()) as ScanResponse;

    expect(response.status).toBe(200);
    expect(body.intake).toMatchObject({
      mode: "manual_seed_demo_without_ocr",
      ocrAttempted: false,
      evidenceStatus: "demo_only_not_ocr_or_live_proof",
    });
    expect(body.intake?.blockers).toContain("test_only_ocr_execution_not_enabled");
    expect(body.capabilityFlags).toMatchObject({
      ocrProviderConfigured: true,
      ocrProviderExecutionAllowed: false,
      storePricesAvailable: true,
      livePriceComparisonReady: true,
    });
    expect(extractTextWithGoogleVision).not.toHaveBeenCalled();
  });

  it("marks Google Vision OCR output as exact-code test-only intake", async () => {
    vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
    vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
    vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
      provider: "google_vision",
      text: "חלב תנובה 3% 1 ליטר 7290004131074 7.35",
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
    expect(body.intake).toMatchObject({
      mode: "google_vision_ocr_code_price_lines",
      ocrAttempted: true,
      evidenceStatus: "ocr_output_test_only_not_benchmark_accepted",
    });
    expect(body.intake?.blockers).toEqual(
      expect.arrayContaining([
        "ocr_benchmark_not_passed",
        "ocr_parser_acceptance_not_passed",
        "ocr_output_exact_code_price_lines_only",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
    expect(body.capabilityFlags).toMatchObject({
      ocrProviderConfigured: true,
      ocrProviderExecutionAllowed: true,
      livePriceComparisonReady: true,
      storePricesAvailable: true,
    });
  });
});

function buildImageRequest() {
  const form = new FormData();
  form.append(
    "receiptImage",
    new Blob(["receipt-image"], { type: "image/jpeg" }),
    "receipt.jpg",
  );

  return new Request("http://localhost/api/scan", {
    method: "POST",
    headers: { "content-length": "512" },
    body: form,
  });
}
