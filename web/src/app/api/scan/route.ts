import {
  buildRuntimeScanResponse,
} from "@/lib/backend/runtime-matcher";
import {
  loadRuntimeInsightsForScanEpoch,
  loadTargetedRuntimeCatalog,
  saveScanSession,
  withRuntimeInsightScanEpoch,
} from "@/lib/server/mvp-catalog-repository";
import type { DatabaseQueryExecutor } from "@/lib/server/db";
import {
  extractTextWithGoogleVision,
  GoogleVisionOcrError,
  isGoogleVisionConfigured,
  isGoogleVisionOcrExecutionAllowed,
} from "@/lib/server/ocr/google-vision";
import {
  extractSanitizedReceiptHeaderText,
  parseHebrewReceiptTextWithDiagnostics,
  parseHebrewReceiptTotal,
} from "@/lib/server/ocr/parse-hebrew-receipt";
import {
  parseScanRequest,
  type ParsedScanRequest,
  ScanRequestValidationError,
} from "@/lib/server/scan-request";
import { prioritizeProductsWithInsights } from "@/lib/product-result-ordering";
import { checkRateLimit, rateLimitedResponse } from "@/lib/server/rate-limit";
import type { ApiError, MatchDiagnostic, ScanDebugTrace, ScanResponse, Store } from "@/types/api";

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
    const rateLimit = await checkRateLimit(request, "scan");
    if (!rateLimit.allowed) {
      return rateLimitedResponse(rateLimit.retryAfterSeconds);
    }

    const parsedRequest = await parseScanRequest(request);
    const intake = await resolveReceiptIntake(parsedRequest);
    const runtimeReceiptStore = resolveRuntimeReceiptStore(
      parsedRequest.receiptStore,
      intake.sanitizedHeaderText,
    );
    const { catalogRows, activeAliasRows } = await loadTargetedRuntimeCatalog({
      receiptLines: intake.receiptLines,
      receiptStore: runtimeReceiptStore,
      enableChainShortCodeMatching: isChainShortCodeMatchingEnabled(),
      enableActiveAliasMatching: true,
    });
    const snapshotDate =
      latestSnapshotDate([...catalogRows, ...activeAliasRows]) ?? currentDate();
    const { response, sessionId } = await withRuntimeInsightScanEpoch(
      async (epochClient) => {
        const insightRows = await loadRuntimeInsightsForScan(epochClient);
        const result = buildRuntimeScanResponse({
          receiptLines: intake.receiptLines,
          catalogRows,
          activeAliasRows,
          enableLivePriceComparison: true,
          enableRuntimeCandidateMatching: isRuntimeCandidateMatchingEnabled(),
          runtimeCandidateGuardrailAccepted:
            isRuntimeCandidateGuardrailAccepted(),
          enableChainShortCodeMatching: isChainShortCodeMatchingEnabled(),
          enableCanonicalIdentityDiagnosticLookup:
            isCanonicalIdentityDiagnosticLookupEnabled(),
          canonicalIdentityDiagnosticAccepted:
            isCanonicalIdentityDiagnosticLookupAccepted(),
          ocrExactCodeRuntimeFeedAccepted:
            intake.ocrExactCodeRuntimeFeedAccepted,
          receiptStore: runtimeReceiptStore,
          snapshotDate,
          insightRows,
        });

        const orderedScanResponse: ScanResponse = {
          ...result.scanResponse,
          products: prioritizeProductsWithInsights(
            result.scanResponse.products,
          ),
        };
        const epochResponse: ScanResponse = {
          ...orderedScanResponse,
          intake: {
            mode: intake.mode,
            ocrAttempted: intake.ocrAttempted,
            evidenceStatus: intake.evidenceStatus,
            detectedReceiptTotal: intake.detectedReceiptTotal,
            sanitizedHeaderText: intake.sanitizedHeaderText,
            diagnostics: intake.diagnostics,
            blockers: [...intake.blockers, ...result.blockerCodes],
          },
          capabilityFlags: {
            ...result.capabilityFlags,
            ocrProviderConfigured: intake.ocrProviderConfigured,
            ocrProviderExecutionAllowed:
              intake.ocrProviderExecutionAllowed,
          },
        };
        const persistedSessionId = await saveScanSession(
          epochResponse,
          epochClient,
        );
        return {
          response: epochResponse,
          sessionId: persistedSessionId,
        };
      },
    );
    const debugTrace =
      parsedRequest.debugRequested && process.env.NODE_ENV !== "production"
      ? buildScanDebugTrace({
          intake,
          response,
          scanId: sessionId,
        })
      : undefined;

    return Response.json({
      ...response,
      sessionId,
      ...(debugTrace ? { debugTrace } : {}),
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

    console.error("[api/scan] unhandled request failure", error);

    const body: ApiError = {
      error: {
        code: "INTERNAL",
        message: "החיבור לנתוני ה־MVP לא זמין כרגע.",
      },
    };
    return Response.json(body, { status: 503 });
  }
}

async function loadRuntimeInsightsForScan(
  epochClient: DatabaseQueryExecutor,
) {
  try {
    return await loadRuntimeInsightsForScanEpoch(epochClient);
  } catch (error) {
    console.warn(
      "[api/scan] failed to load runtime insights; continuing without editorial insights",
      error,
    );
    return [];
  }
}

function buildScanDebugTrace({
  intake,
  response,
  scanId,
}: {
  intake: Awaited<ReturnType<typeof resolveReceiptIntake>>;
  response: ScanResponse;
  scanId: string;
}): ScanDebugTrace {
  const diagnostics = response.matchDiagnostics ?? [];
  const unmatchedProducts = response.unmatchedProducts ?? [];
  const barcodeMatches = diagnostics.filter(
    (row) => row.matchKind === "source_code" && row.status !== "no_safe_match",
  );
  const barcodeMisses = diagnostics.filter(
    (row) =>
      row.matchKind === "source_code" &&
      (row.status === "no_safe_match" || row.status === "ambiguous_conflict"),
  );
  const aliasMatches = diagnostics.filter(
    (row) => row.matchKind === "active_alias" && row.status !== "no_safe_match",
  );
  const runtimeCandidateMatches = diagnostics.filter(
    (row) => row.matchKind === "runtime_candidate" && row.status !== "no_safe_match",
  );
  const locatedButNotCheaper = unmatchedProducts.filter((row) =>
    isLocatedButNotCheaperReason(row.reason),
  );
  const trulyUnmatched = unmatchedProducts.filter(
    (row) => !isLocatedButNotCheaperReason(row.reason),
  );

  return {
    enabled: true,
    generatedAt: new Date().toISOString(),
    scanId,
    summary: {
      parsedRows: intake.receiptLines.length,
      normalizedRows:
        response.intake?.diagnostics?.normalizedCandidateCount ?? intake.receiptLines.length,
      barcodeMatches: barcodeMatches.length,
      barcodeMisses: barcodeMisses.length,
      aliasMatches: aliasMatches.length,
      aliasAttempts: aliasMatches.length,
      runtimeCandidateMatches: runtimeCandidateMatches.length,
      cheaperRows: response.products.length,
      locatedButNotCheaperRows: locatedButNotCheaper.length,
      unmatchedRows: trulyUnmatched.length,
    },
    intakeRows: intake.receiptLines.map((line) => ({
      rowId: line.id,
      rawName: line.rawName,
      code: line.itemCode,
      lineTotal: line.lineTotal,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      extractionReason: line.rawNameSource ?? null,
    })),
    normalizedRows: intake.receiptLines.map((line) => ({
      rowId: line.id,
      cleanName: line.rawName.trim().replace(/\s+/g, " "),
      normalizedCode: line.itemCode?.trim() || null,
      priceComparisonBasis: line.priceComparisonBasis ?? "line_total",
      lineTotal: line.lineTotal,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
    })),
    barcodeMatches,
    barcodeMisses,
    aliasMatches,
    aliasCandidates: {
      successful: [...aliasMatches, ...runtimeCandidateMatches],
      failedTopCandidates: topFailedAliasDiagnostics(diagnostics),
      note:
        "Current runtime emits final alias/runtime-candidate decisions only; per-candidate score breakdown requires a deeper scorer trace slice.",
    },
    finalRows: {
      cheaper: response.products,
      locatedButNotCheaper,
      unmatched: trulyUnmatched,
    },
  };
}

function topFailedAliasDiagnostics(diagnostics: MatchDiagnostic[]) {
  return diagnostics
    .filter((row) =>
      row.matchKind === "active_alias" || row.matchKind === "runtime_candidate"
        ? row.status !== "found_cheaper" && row.status !== "found_not_cheaper"
        : false,
    )
    .slice(0, 25);
}

function isLocatedButNotCheaperReason(reason: string) {
  return reason.startsWith("matched_") && reason.endsWith("_not_cheaper");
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
      diagnostics: buildManualIntakeDiagnostics(parsedRequest.receiptLines.length),
      receiptLines: parsedRequest.receiptLines,
    };
  }

  const ocrProviderConfigured = isGoogleVisionConfigured();
  const ocrProviderExecutionAllowed = isGoogleVisionOcrExecutionAllowed();

  if (!parsedRequest.uploadedImage) {
    throw new ScanRequestValidationError(
      "BAD_PHOTO",
      "Receipt scan requests must include an uploaded image.",
    );
  }

  if (!ocrProviderExecutionAllowed) {
    throw new ScanRequestValidationError(
      "OCR_FAILED",
      ocrProviderConfigured
        ? "OCR execution is disabled for this local environment."
        : "OCR is not configured for this local environment.",
    );
  }

  try {
    const ocrResult = await extractTextWithGoogleVision({
      bytes: parsedRequest.uploadedImage.bytes,
      mimeType: parsedRequest.uploadedImage.mimeType,
    });
    const includeNameOnlyPriceLines = isOcrNameOnlyRuntimeFeedEnabled();
    const parsedReceipt = parseHebrewReceiptTextWithDiagnostics(ocrResult.text, {
      includeNameOnlyPriceLines,
      ocrLayout: ocrResult.layout,
    });
    const receiptLines = parsedReceipt.lines;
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
      diagnostics: parsedReceipt.diagnostics,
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

function buildManualIntakeDiagnostics(lineCount: number) {
  return {
    ocrLineCount: 0,
    normalizedCandidateCount: lineCount,
    rejectedRowCount: 0,
    strategyCounts: {},
    layoutCounters: {
      pages: 0,
      blocks: 0,
      tokens: 0,
    },
    parsedLineCount: lineCount,
  };
}

function latestSnapshotDate(rows: Array<{ snapshotDate: string | null }>) {
  return rows
    .map((row) => row.snapshotDate)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
}

function resolveRuntimeReceiptStore(
  requestStore: Store,
  sanitizedHeaderText: string | null,
): Store {
  const headerText = sanitizedHeaderText ?? "";
  if (headerText.includes("shufersal")) {
    return {
      ...requestStore,
      chain: "שופרסל",
      name: requestStore.name === "MVP proof receipt" ? "שופרסל" : requestStore.name,
    };
  }
  if (headerText.includes("rami_levy")) {
    return {
      ...requestStore,
      chain: "רמי לוי",
      name: requestStore.name === "MVP proof receipt" ? "רמי לוי" : requestStore.name,
    };
  }
  if (headerText.includes("carrefour")) {
    return {
      ...requestStore,
      chain: "קרפור",
      name: requestStore.name === "MVP proof receipt" ? "קרפור" : requestStore.name,
    };
  }
  if (headerText.includes("osher_ad")) {
    return {
      ...requestStore,
      chain: "אושר עד",
      name: requestStore.name === "MVP proof receipt" ? "אושר עד" : requestStore.name,
    };
  }
  if (headerText.includes("tiv_taam")) {
    return {
      ...requestStore,
      chain: "טיב טעם",
      name: requestStore.name === "MVP proof receipt" ? "טיב טעם" : requestStore.name,
    };
  }
  return requestStore;
}

function currentDate() {
  return new Date().toISOString().slice(0, 10);
}

function isChainShortCodeMatchingEnabled() {
  return process.env.ENABLE_CHAIN_SHORT_CODE_MATCHING !== "false";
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

function isCanonicalIdentityDiagnosticLookupEnabled() {
  return process.env.CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED === "true";
}

function isCanonicalIdentityDiagnosticLookupAccepted() {
  return process.env.CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED === "true";
}
