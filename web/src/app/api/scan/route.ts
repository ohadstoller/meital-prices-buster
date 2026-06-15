import { buildRuntimeScanResponse } from "@/lib/backend/runtime-matcher";
import {
  loadManualSeedDemoCatalog,
  saveScanSession,
} from "@/lib/server/mvp-catalog-repository";
import {
  parseScanRequest,
  ScanRequestValidationError,
} from "@/lib/server/scan-request";
import type { ApiError, ScanResponse } from "@/types/api";

export const runtime = "nodejs";

/**
 * POST /api/scan
 *
 * MVP proof route: reads the verified 2-chain seed from Postgres, runs exact
 * source-code matching, stores a scan session, and keeps OCR/fuzzy/alias/price
 * readiness explicitly blocked until their gates move.
 */
export async function POST(request: Request) {
  try {
    const parsedRequest = await parseScanRequest(request);
    const catalogRows = await loadManualSeedDemoCatalog();
    const snapshotDate = latestSnapshotDate(catalogRows) ?? currentDate();
    const result = buildRuntimeScanResponse({
      receiptLines: parsedRequest.receiptLines,
      catalogRows,
      receiptStore: parsedRequest.receiptStore,
      snapshotDate,
    });

    const response: ScanResponse = {
      ...result.scanResponse,
      intake: {
        mode: parsedRequest.intakeMode,
        ocrAttempted: false,
        evidenceStatus: "demo_only_not_ocr_or_live_proof",
        blockers: [
          "ocr_provider_not_configured_or_not_benchmarked",
          "manual_seed_demo_not_receipt_evidence",
          ...result.blockerCodes,
        ],
      },
      capabilityFlags: result.capabilityFlags,
    };
    const sessionId = await saveScanSession(response);

    return Response.json({
      ...response,
      sessionId,
    } satisfies ScanResponse);
  } catch (error) {
    if (error instanceof ScanRequestValidationError) {
      const body: ApiError = {
        error: {
          code: error.code,
          message:
            error.code === "FILE_TOO_LARGE"
              ? "הקובץ גדול מדי. נסי להעלות תמונה קטנה יותר."
              : "התמונה או קלט הקבלה לא תקינים.",
        },
      };
      return Response.json(body, {
        status: error.code === "FILE_TOO_LARGE" ? 413 : 422,
      });
    }

    const body: ApiError = {
      error: {
        code: "INTERNAL",
        message: "החיבור לנתוני ה־MVP לא זמין כרגע.",
      },
    };
    return Response.json(body, { status: 503 });
  }
}

function latestSnapshotDate(rows: Array<{ snapshotDate: string | null }>) {
  return rows
    .map((row) => row.snapshotDate)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
}

function currentDate() {
  return new Date().toISOString().slice(0, 10);
}
