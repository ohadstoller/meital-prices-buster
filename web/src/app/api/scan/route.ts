import {
  buildManualSeedDemoReceiptLines,
  buildRuntimeScanResponse,
} from "@/lib/backend/runtime-matcher";
import {
  loadActiveAliasCatalog,
  loadManualSeedDemoCatalog,
  saveScanSession,
} from "@/lib/server/mvp-catalog-repository";
import {
  extractTextWithGoogleVision,
  GoogleVisionOcrError,
  isGoogleVisionConfigured,
  isGoogleVisionOcrExecutionAllowed,
} from "@/lib/server/ocr/google-vision";
import {
  extractSanitizedReceiptHeaderText,
  parseHebrewReceiptTextToLines,
  parseHebrewReceiptTotal,
} from "@/lib/server/ocr/parse-hebrew-receipt";
import {
  parseScanRequest,
  type ParsedScanRequest,
  ScanRequestValidationError,
} from "@/lib/server/scan-request";
import type { ApiError, ScanResponse } from "@/types/api";

export const runtime = "nodejs";

/**
 * POST /api/scan
 *
 * MVP proof route: reads the verified 2-chain seed from Postgres, runs exact
 * source-code matching plus approved active-alias exact-name matching, stores a
 * scan session, and keeps broad OCR/fuzzy readiness explicitly blocked until
 * their gates move.
 */
export async function POST(request: Request) {
  try {
    const parsedRequest = await parseScanRequest(request);
    const intake = await resolveReceiptIntake(parsedRequest);
    const [catalogRows, activeAliasRows] = await Promise.all([
      loadManualSeedDemoCatalog(),
      loadActiveAliasCatalog(),
    ]);
    const snapshotDate =
      latestSnapshotDate([...catalogRows, ...activeAliasRows]) ?? currentDate();
    const result = buildRuntimeScanResponse({
      receiptLines: intake.receiptLines,
      catalogRows,
      activeAliasRows,
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: isRuntimeCandidateMatchingEnabled(),
      runtimeCandidateGuardrailAccepted: isRuntimeCandidateGuardrailAccepted(),
      ocrExactCodeRuntimeFeedAccepted: intake.ocrExactCodeRuntimeFeedAccepted,
      receiptStore: parsedRequest.receiptStore,
      snapshotDate,
    });

    const response: ScanResponse = {
      ...result.scanResponse,
      intake: {
        mode: intake.mode,
        ocrAttempted: intake.ocrAttempted,
        evidenceStatus: intake.evidenceStatus,
        detectedReceiptTotal: intake.detectedReceiptTotal,
        sanitizedHeaderText: intake.sanitizedHeaderText,
        blockers: [
          ...intake.blockers,
          ...result.blockerCodes,
        ],
      },
      capabilityFlags: {
        ...result.capabilityFlags,
        ocrProviderConfigured: intake.ocrProviderConfigured,
        ocrProviderExecutionAllowed: intake.ocrProviderExecutionAllowed,
      },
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
              ? "הקובץ גדול מדי. אפשר להעלות תמונה קטנה יותר."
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

async function resolveReceiptIntake(parsedRequest: ParsedScanRequest) {
  if (parsedRequest.intakeMode !== "uploaded_image_pending_ocr") {
    return {
      blockers: [
        "ocr_provider_not_configured_or_not_benchmarked",
        "manual_seed_demo_not_receipt_evidence",
      ],
      evidenceStatus: "demo_only_not_ocr_or_live_proof" as const,
      mode: parsedRequest.intakeMode,
      ocrAttempted: false,
      ocrProviderConfigured: isGoogleVisionConfigured(),
      ocrProviderExecutionAllowed: false,
      ocrExactCodeRuntimeFeedAccepted: false,
      detectedReceiptTotal: null,
      sanitizedHeaderText: null,
      receiptLines: parsedRequest.receiptLines,
    };
  }

  const ocrProviderConfigured = isGoogleVisionConfigured();
  const ocrProviderExecutionAllowed = isGoogleVisionOcrExecutionAllowed();

  if (!parsedRequest.uploadedImage || !ocrProviderExecutionAllowed) {
    return {
      blockers: [
        ocrProviderConfigured
          ? "test_only_ocr_execution_not_enabled"
          : "ocr_provider_not_configured_or_not_benchmarked",
        "manual_seed_demo_not_receipt_evidence",
      ],
      evidenceStatus: "demo_only_not_ocr_or_live_proof" as const,
      mode: "manual_seed_demo_without_ocr" as const,
      ocrAttempted: false,
      ocrProviderConfigured,
      ocrProviderExecutionAllowed,
      ocrExactCodeRuntimeFeedAccepted: false,
      detectedReceiptTotal: null,
      sanitizedHeaderText: null,
      receiptLines: buildManualSeedDemoReceiptLines(),
    };
  }

  try {
    const ocrResult = await extractTextWithGoogleVision({
      bytes: parsedRequest.uploadedImage.bytes,
      mimeType: parsedRequest.uploadedImage.mimeType,
    });
    const includeNameOnlyPriceLines = isOcrNameOnlyRuntimeFeedEnabled();
    const receiptLines = parseHebrewReceiptTextToLines(ocrResult.text, {
      includeNameOnlyPriceLines,
      ocrLayout: ocrResult.layout,
    });
    const detectedReceiptTotal = parseHebrewReceiptTotal(ocrResult.text);
    const sanitizedHeaderText = extractSanitizedReceiptHeaderText(ocrResult.text);

    if (receiptLines.length === 0) {
      throw new ScanRequestValidationError(
        "NO_PRODUCTS",
        "OCR did not produce any conservative code+price product lines.",
      );
    }

    return {
      blockers: [
        includeNameOnlyPriceLines
          ? "ocr_output_name_only_rows_runtime_candidate_gated"
          : "ocr_output_exact_code_price_lines_only",
        "broad_ocr_live_proof_blocked_until_source_alias_expansion",
      ],
      evidenceStatus: includeNameOnlyPriceLines
        ? "ocr_benchmark_accepted_exact_code_and_name_price_lines" as const
        : "ocr_benchmark_accepted_exact_code_price_lines_only" as const,
      mode: includeNameOnlyPriceLines
        ? "google_vision_ocr_code_name_price_lines" as const
        : "google_vision_ocr_code_price_lines" as const,
      ocrAttempted: true,
      ocrProviderConfigured: true,
      ocrProviderExecutionAllowed: true,
      ocrExactCodeRuntimeFeedAccepted: true,
      detectedReceiptTotal,
      sanitizedHeaderText,
      receiptLines,
    };
  } catch (error) {
    if (error instanceof ScanRequestValidationError) throw error;
    if (error instanceof GoogleVisionOcrError) {
      throw new ScanRequestValidationError("OCR_FAILED", error.message);
    }
    throw error;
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

function isRuntimeCandidateMatchingEnabled() {
  return process.env.RUNTIME_CANDIDATE_MATCHING_ENABLED === "true";
}

function isRuntimeCandidateGuardrailAccepted() {
  return process.env.RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED === "true";
}

function isOcrNameOnlyRuntimeFeedEnabled() {
  return (
    process.env.OCR_NAME_ONLY_RUNTIME_FEED_ENABLED === "true" &&
    isRuntimeCandidateMatchingEnabled() &&
    isRuntimeCandidateGuardrailAccepted()
  );
}
