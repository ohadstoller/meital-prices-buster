#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_BASE_URL = "https://web-production-f564a.up.railway.app";
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"]);
const OCR_ATTEMPT_ERROR_CODES = new Set(["NO_PRODUCTS", "OCR_FAILED"]);
const DEFAULT_REQUEST_TIMEOUT_MS = 120_000;
const SOURCE_CATALOG_REF = "docs/data/mvp-canonical-seed-fixture.json";
const FALLBACK_OCR_ROW_NAME_PATTERN = /^OCR line \d+$/u;
const PAYMENT_ROW_NAME_PATTERN = /^(?:לתשלום|לת שלום|ל ת שלום|שלום)$/u;
const LOCATED_NOT_CHEAPER_REASONS = new Set([
  "matched_alias_not_cheaper",
  "matched_runtime_candidate_not_cheaper",
  "matched_source_not_cheaper",
]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const baseUrl = trimTrailingSlash(
    options.baseUrl ?? process.env.MEITAL_LIVE_BASE_URL ?? DEFAULT_BASE_URL,
  );
  const discoveredImagePaths = listReceiptImages(options.receiptsDir);
  const imagePaths = discoveredImagePaths.slice(0, options.limit ?? undefined);
  const health = options.skipHealth ? null : await getHealth(baseUrl);
  const sourceCatalog = loadSourceCatalog();
  const scans = [];

  for (const [index, imagePath] of imagePaths.entries()) {
    scans.push(
      await scanReceiptImage(baseUrl, imagePath, index + 1, {
        requestTimeoutMs: options.requestTimeoutMs,
      }),
    );
  }

  const report = buildReport({
    baseUrl,
    corpusMode: options.corpusMode,
    health,
    includeParsedRows: options.includeParsedRows,
    scans,
    sourceCatalog,
    totalImagesDiscovered: discoveredImagePaths.length,
  });

  if (options.expectOcr) {
    if (scans.length === 0) {
      report.status = "blocked_expected_ocr_no_images";
      report.failure_summary.expected_ocr_no_images = true;
      console.log(JSON.stringify(report, null, 2));
      process.exit(1);
    }

    const nonOcrRows = scans.filter((scan) => scan.ocrAttempted !== true);
    if (nonOcrRows.length > 0) {
      report.status = "blocked_expected_ocr_not_attempted";
      report.failure_summary.expected_ocr_not_attempted = nonOcrRows.length;
      console.log(JSON.stringify(report, null, 2));
      process.exit(1);
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    baseUrl: null,
    receiptsDir: path.join(getRepoRoot(), "receipts"),
    corpusMode: "default_ignored_local_folder",
    limit: null,
    expectOcr: false,
    includeParsedRows: false,
    requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    skipHealth: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") {
      continue;
    }
    if (arg === "--base-url") {
      options.baseUrl = requireValue(args, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--receipts-dir") {
      options.receiptsDir = path.resolve(requireValue(args, index, arg));
      options.corpusMode = "operator_override_unverified";
      index += 1;
      continue;
    }
    if (arg === "--limit") {
      options.limit = parsePositiveInteger(requireValue(args, index, arg), arg);
      index += 1;
      continue;
    }
    if (arg === "--expect-ocr") {
      options.expectOcr = true;
      continue;
    }
    if (arg === "--include-parsed-rows") {
      options.includeParsedRows = true;
      continue;
    }
    if (arg === "--request-timeout-ms") {
      options.requestTimeoutMs = parsePositiveInteger(requireValue(args, index, arg), arg);
      index += 1;
      continue;
    }
    if (arg === "--skip-health") {
      options.skipHealth = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

function requireValue(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function parsePositiveInteger(value, flag) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

function getRepoRoot() {
  const scriptPath = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(scriptPath), "../../..");
}

function listReceiptImages(receiptsDir) {
  if (!existsSync(receiptsDir)) return [];

  return readdirSync(receiptsDir)
    .map((name) => path.join(receiptsDir, name))
    .filter((candidatePath) => {
      const extension = path.extname(candidatePath).toLowerCase();
      return IMAGE_EXTENSIONS.has(extension) && statSync(candidatePath).isFile();
    })
    .sort((left, right) => left.localeCompare(right));
}

async function getHealth(baseUrl) {
  const response = await fetch(`${baseUrl}/api/health`);
  const body = await readJsonResponse(response);

  return {
    status: response.status,
    databaseConfigured: body?.database?.configured === true,
    databaseReachable: body?.database?.reachable === true,
    schemaReady: body?.database?.schemaReady === true,
    seedCounts: body?.database?.seedCounts ?? null,
  };
}

async function scanReceiptImage(baseUrl, imagePath, ordinal, { requestTimeoutMs }) {
  const bytes = readFileSync(imagePath);
  const form = new FormData();
  form.append(
    "receiptImage",
    new Blob([bytes], { type: mimeTypeForPath(imagePath) }),
    `receipt-${String(ordinal).padStart(3, "0")}${path.extname(imagePath).toLowerCase() || ".jpg"}`,
  );

  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), requestTimeoutMs);
  let response;
  try {
    response = await fetch(`${baseUrl}/api/scan`, {
      method: "POST",
      body: form,
      signal: abortController.signal,
    });
  } catch (error) {
    return failedScan({
      errorCode: "REQUEST_FAILED",
      ordinal,
      requestTimedOut:
        error instanceof Error && (error.name === "AbortError" || abortController.signal.aborted),
    });
  } finally {
    clearTimeout(timeout);
  }
  const body = await readJsonResponse(response);
  const errorCode = body?.error?.code ?? null;
  const ocrAttemptedFromError = OCR_ATTEMPT_ERROR_CODES.has(errorCode);
  const products = Array.isArray(body?.products) ? body.products : [];
  const unmatchedProducts = Array.isArray(body?.unmatchedProducts) ? body.unmatchedProducts : [];
  const intakeDiagnostics = sanitizeIntakeDiagnostics(body?.intake?.diagnostics);
  const parsedRows = [
    ...products.map((product, rowIndex) =>
      sanitizeParsedRow({
        barcode: product?.barcode,
        matched: true,
        name: product?.name,
        pricePaid: product?.pricePaid,
        priceComparisonBasis: product?.priceComparisonBasis,
        reason: null,
        receiptLineTotal: product?.receiptLineTotal,
        receiptQuantity: product?.receiptQuantity,
        receiptUnitPrice: product?.receiptUnitPrice,
        rowIndex,
      }),
    ),
    ...unmatchedProducts.map((product, rowIndex) =>
      sanitizeParsedRow({
        barcode: product?.barcode,
        matched: false,
        name: product?.name,
        nameSource: product?.nameSource,
        pricePaid: product?.pricePaid,
        priceComparisonBasis: product?.priceComparisonBasis,
        reason: product?.reason ?? "unknown",
        receiptLineTotal: product?.receiptLineTotal,
        receiptQuantity: product?.receiptQuantity,
        receiptUnitPrice: product?.receiptUnitPrice,
        rowIndex: products.length + rowIndex,
      }),
    ),
  ].filter(Boolean);
  const parsedCodes = parsedRows
    .map((row) => row.code)
    .filter((value) => typeof value === "string" && value.length > 0);
  const parsedRowShape = summarizeParsedRowShape(parsedRows);
  const acceptedMatchedRows = parsedRows.filter(
    (row) => row.matched_seed_source === true,
  ).length;
  const acceptedUnmatchedRows = parsedRows.filter(
    (row) => row.matched_seed_source !== true,
  ).length;
  const acceptedUnmatchedReasonCounts = countBy(
    parsedRows.filter((row) => row.matched_seed_source !== true),
    (row) => row.unmatched_reason ?? "unknown",
  );
  const locatedButNotCheaperRows = countLocatedButNotCheaperRows(
    acceptedUnmatchedReasonCounts,
  );
  const runtimeCandidateLocatedRows =
    products.filter((product) => product?.matchType === "runtime_candidate").length +
    (acceptedUnmatchedReasonCounts.matched_runtime_candidate_not_cheaper ?? 0);

  return {
    receipt_id: `ignored_local_receipt_${String(ordinal).padStart(3, "0")}`,
    ordinal,
    status: response.status,
    ok: response.ok,
    errorCode,
    mode: body?.intake?.mode ?? (ocrAttemptedFromError ? "google_vision_ocr_no_accepted_lines" : null),
    evidenceStatus:
      body?.intake?.evidenceStatus ??
      (ocrAttemptedFromError ? "ocr_attempted_no_accepted_lines_test_only" : null),
    detectedReceiptTotal:
      typeof body?.intake?.detectedReceiptTotal === "number" &&
      Number.isFinite(body.intake.detectedReceiptTotal)
        ? Math.round(body.intake.detectedReceiptTotal * 100) / 100
        : null,
    intakeDiagnostics,
    sanitized_header_text: sanitizeHeaderHint(body?.intake?.sanitizedHeaderText),
    ocrAttempted: body?.intake?.ocrAttempted === true || ocrAttemptedFromError,
    customerFacingCheaperRows: acceptedMatchedRows,
    locatedButNotCheaperRows,
    locatedRows: acceptedMatchedRows + locatedButNotCheaperRows,
    products: acceptedMatchedRows,
    runtimeCandidateLocatedRows,
    trueUnmatchedRows: Math.max(0, acceptedUnmatchedRows - locatedButNotCheaperRows),
    unmatched: acceptedUnmatchedRows,
    parsedCodes,
    parsedRows,
    parsedRowShape,
    parsedCodeShape: summarizeCodeShape(parsedCodes),
    unmatchedReasonCounts: acceptedUnmatchedReasonCounts,
    storePricesAvailable: body?.capabilityFlags?.storePricesAvailable === true,
    livePriceComparisonReady: body?.capabilityFlags?.livePriceComparisonReady === true,
  };
}

function failedScan({ errorCode, ordinal, requestTimedOut }) {
  return {
    receipt_id: `ignored_local_receipt_${String(ordinal).padStart(3, "0")}`,
    ordinal,
    status: 0,
    ok: false,
    errorCode,
    mode: requestTimedOut ? "request_timeout_no_ocr_attempt" : null,
    evidenceStatus: requestTimedOut ? "ocr_request_timed_out_test_only" : null,
    detectedReceiptTotal: null,
    intakeDiagnostics: null,
    sanitized_header_text: null,
    ocrAttempted: false,
    customerFacingCheaperRows: 0,
    locatedButNotCheaperRows: 0,
    locatedRows: 0,
    products: 0,
    runtimeCandidateLocatedRows: 0,
    trueUnmatchedRows: 0,
    unmatched: 0,
    parsedCodes: [],
    parsedRows: [],
    parsedRowShape: summarizeParsedRowShape([]),
    parsedCodeShape: summarizeCodeShape([]),
    unmatchedReasonCounts: {},
    storePricesAvailable: false,
    livePriceComparisonReady: false,
  };
}

function sanitizeParsedRow(row) {
  const code = typeof row.barcode === "string" && row.barcode.length > 0 ? row.barcode : null;
  const name =
    typeof row.name === "string" && row.name.length > 0
      ? collapseWhitespace(row.name)
      : null;
  const lineTotal =
    finiteNumber(row.receiptLineTotal) ?? finiteNumber(row.pricePaid);
  const receiptLineTotal = finiteNumber(row.receiptLineTotal);
  const receiptQuantity = finiteQuantity(row.receiptQuantity);
  const receiptUnitPrice = finiteNumber(row.receiptUnitPrice);
  const priceComparisonBasis = sanitizePriceComparisonBasis(row.priceComparisonBasis);
  if (!code && !name && lineTotal === null) return null;
  if (row.matched !== true && isLowConfidenceCorpusRow({ name, nameSource: row.nameSource })) {
    return null;
  }

  return {
    row_id: `parsed_row_${String(row.rowIndex + 1).padStart(2, "0")}`,
    code,
    code_shape: code ? codeShape(code) : null,
    name,
    name_source:
      typeof row.nameSource === "string" && row.nameSource.length > 0
        ? row.nameSource
        : null,
    line_total: lineTotal,
    price_comparison_basis: priceComparisonBasis,
    receipt_line_total: receiptLineTotal,
    receipt_quantity: receiptQuantity,
    receipt_unit_price: receiptUnitPrice,
    matched_seed_source: row.matched,
    unmatched_reason: row.matched ? null : row.reason,
  };
}

function isLowConfidenceCorpusRow({ name, nameSource }) {
  if (typeof name !== "string" || name.length === 0) return false;
  if (nameSource === "fallback" || FALLBACK_OCR_ROW_NAME_PATTERN.test(name)) return true;

  const normalized = name
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return PAYMENT_ROW_NAME_PATTERN.test(normalized);
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

function finiteQuantity(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 1000) / 1000
    : null;
}

function sanitizePriceComparisonBasis(value) {
  if (
    value === "line_total" ||
    value === "unit_price" ||
    value === "blocked_multiplier" ||
    value === "blocked_columnar_price"
  ) {
    return value;
  }
  return null;
}

async function readJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function buildReport({
  baseUrl,
  corpusMode,
  health,
  includeParsedRows,
  scans,
  sourceCatalog,
  totalImagesDiscovered,
}) {
  const statusCounts = countBy(scans, (scan) => String(scan.status));
  const modeCounts = countBy(scans, (scan) => scan.mode ?? "none");
  const evidenceStatusCounts = countBy(scans, (scan) => scan.evidenceStatus ?? "none");
  const errorCounts = countBy(
    scans.filter((scan) => scan.errorCode),
    (scan) => scan.errorCode,
  );
  const unmatchedReasonCounts = mergeCountRecords(
    scans.map((scan) => scan.unmatchedReasonCounts),
  );
  const parsedCodes = scans.flatMap((scan) => scan.parsedCodes);
  const parsedCodeShape = summarizeAggregateCodeShape(scans);
  const parsedRowShape = summarizeAggregateParsedRowShape(scans);
  const intakeDiagnostics = summarizeAggregateIntakeDiagnostics(scans);
  const sourceOverlap = summarizeSourceOverlap(parsedCodes, sourceCatalog.sourceCodeSet);
  const locatedButNotCheaperRows = sum(scans, (scan) => scan.locatedButNotCheaperRows);
  const matchedProductCount = sum(scans, (scan) => scan.products);

  return {
    artifact: "live_ocr_corpus_smoke",
    artifact_version: "1.0",
    status: "test_only_not_evidence",
    baseUrl,
    corpus_mode: corpusMode,
    output_sanitized: true,
    parsed_rows_included: includeParsedRows,
    provider_text_persisted: false,
    receipt_paths_persisted: false,
    receipt_filenames_persisted: false,
    source_catalog: {
      source_catalog_ref: sourceCatalog.ref,
      fixture_status: sourceCatalog.fixtureStatus,
      source_product_rows: sourceCatalog.sourceProductRows,
      unique_source_codes: sourceCatalog.sourceCodeSet.size,
      code_shape: sourceCatalog.codeShape,
    },
    total_images_discovered: totalImagesDiscovered,
    images_uploaded: scans.length,
    health,
    aggregate: {
      http_status_counts: statusCounts,
      intake_mode_counts: modeCounts,
      evidence_status_counts: evidenceStatusCounts,
      error_code_counts: errorCounts,
      ocr_attempted_count: countWhere(scans, (scan) => scan.ocrAttempted),
      detected_receipt_total_count: countWhere(
        scans,
        (scan) => typeof scan.detectedReceiptTotal === "number",
      ),
      customer_facing_cheaper_rows: matchedProductCount,
      located_but_not_cheaper_rows: locatedButNotCheaperRows,
      located_rows: matchedProductCount + locatedButNotCheaperRows,
      matched_product_count: matchedProductCount,
      runtime_candidate_located_rows: sum(scans, (scan) => scan.runtimeCandidateLocatedRows),
      true_unmatched_rows: sum(scans, (scan) => scan.trueUnmatchedRows),
      unmatched_product_count: sum(scans, (scan) => scan.unmatched),
      scans_with_matched_products: countWhere(scans, (scan) => scan.products > 0),
      scans_with_live_price_comparison: countWhere(scans, (scan) => scan.livePriceComparisonReady),
      scans_with_store_prices_available: countWhere(scans, (scan) => scan.storePricesAvailable),
      unmatched_reason_counts: unmatchedReasonCounts,
      parsed_code_shape: parsedCodeShape,
      parsed_row_shape: parsedRowShape,
      intake_diagnostics: intakeDiagnostics,
      parsed_source_overlap: {
        ...sourceOverlap,
        unmatched_no_seed_source_match_rows: unmatchedReasonCounts.no_seed_source_match ?? 0,
        matching_or_proof_ready: false,
      },
      ...(includeParsedRows
        ? { unique_parsed_codes: [...new Set(parsedCodes)].sort() }
        : {}),
    },
    scans: scans.map((scan) => sanitizeScanForOutput(scan, { includeParsedRows })),
    failure_summary: {
      expected_ocr_no_images: false,
      expected_ocr_not_attempted: 0,
    },
    evidence_boundaries: {
      mvp_proof_evidence: false,
      ocr_benchmark_evidence: false,
      parser_acceptance_evidence: false,
      matching_demo_input: false,
      evaluator_input: false,
      source_resolution_input: false,
      live_proof_input: false,
    },
  };
}

function loadSourceCatalog() {
  const fixturePath = path.join(getRepoRoot(), SOURCE_CATALOG_REF);
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  const sourceRows = Array.isArray(fixture?.source_product_rows) ? fixture.source_product_rows : [];
  const sourceCodes = sourceRows
    .map((row) => row?.source_item_code)
    .filter((value) => typeof value === "string" && value.length > 0);

  return {
    ref: SOURCE_CATALOG_REF,
    fixtureStatus: typeof fixture?.status === "string" ? fixture.status : "unknown",
    sourceCodeSet: new Set(sourceCodes),
    sourceProductRows: sourceRows.length,
    codeShape: summarizeCodeShape(sourceCodes),
  };
}

function sanitizeScanForOutput(scan, { includeParsedRows }) {
  const sanitizedScan = { ...scan };
  delete sanitizedScan.parsedCodes;
  if (!includeParsedRows) {
    delete sanitizedScan.parsedRows;
  }
  return sanitizedScan;
}

function sanitizeIntakeDiagnostics(value) {
  if (!value || typeof value !== "object") return null;
  const strategyCounts = sanitizeCountRecord(value.strategyCounts);
  const layoutCounters = {
    pages: nonNegativeInteger(value.layoutCounters?.pages),
    blocks: nonNegativeInteger(value.layoutCounters?.blocks),
    tokens: nonNegativeInteger(value.layoutCounters?.tokens),
  };

  return {
    ocrLineCount: nonNegativeInteger(value.ocrLineCount),
    normalizedCandidateCount: nonNegativeInteger(value.normalizedCandidateCount),
    rejectedRowCount: nonNegativeInteger(value.rejectedRowCount),
    strategyCounts,
    layoutCounters,
    parsedLineCount: nonNegativeInteger(value.parsedLineCount),
  };
}

function sanitizeCountRecord(value) {
  if (!value || typeof value !== "object") return {};
  return Object.entries(value).reduce((record, [key, count]) => {
    if (!/^[a-z0-9_:-]+$/u.test(key)) return record;
    record[key] = nonNegativeInteger(count);
    return record;
  }, {});
}

function nonNegativeInteger(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function countBy(values, getKey) {
  return values.reduce((counts, value) => {
    const key = getKey(value) ?? "none";
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function countWhere(values, predicate) {
  return values.filter(predicate).length;
}

function summarizeCodeShape(codes) {
  const uniqueCodes = new Set(codes);
  return {
    total_codes: codes.length,
    unique_codes: uniqueCodes.size,
    global_ean13_codes: codes.filter((code) => /^\d{13}$/u.test(code)).length,
    global_upca_codes: codes.filter((code) => /^\d{12}$/u.test(code)).length,
    other_numeric_codes: codes.filter(
      (code) => /^\d+$/u.test(code) && !/^\d{12,13}$/u.test(code),
    ).length,
    non_numeric_codes: codes.filter((code) => !/^\d+$/u.test(code)).length,
  };
}

function summarizeAggregateCodeShape(scans) {
  const parsedCodes = scans.flatMap((scan) => scan.parsedCodes);
  return {
    ...summarizeCodeShape(parsedCodes),
    sum_unique_codes_per_scan: sum(scans, (scan) => scan.parsedCodeShape.unique_codes),
  };
}

function summarizeParsedRowShape(parsedRows) {
  const rowsWithComparableReceiptPrice = parsedRows.filter(hasComparableReceiptPrice).length;
  const rowsBlockedByQuantityPrice = parsedRows.filter(hasBlockedQuantityPrice).length;
  const rowsWithBlockedReceiptPrice = parsedRows.filter(hasBlockedReceiptPrice).length;

  return {
    total_rows: parsedRows.length,
    rows_with_code: parsedRows.filter((row) => typeof row.code === "string").length,
    rows_without_code: parsedRows.filter((row) => row.code === null).length,
    rows_with_receipt_line_total: parsedRows.filter((row) => row.receipt_line_total !== null)
      .length,
    rows_with_receipt_quantity: parsedRows.filter((row) => row.receipt_quantity !== null).length,
    rows_with_receipt_unit_price: parsedRows.filter((row) => row.receipt_unit_price !== null)
      .length,
    rows_with_comparable_receipt_price: rowsWithComparableReceiptPrice,
    rows_with_blocked_receipt_price: rowsWithBlockedReceiptPrice,
    rows_blocked_by_quantity_price: rowsBlockedByQuantityPrice,
    matched_rows_without_code: parsedRows.filter(
      (row) => row.code === null && row.matched_seed_source === true,
    ).length,
    unmatched_rows_without_code: parsedRows.filter(
      (row) => row.code === null && row.matched_seed_source !== true,
    ).length,
  };
}

function summarizeAggregateParsedRowShape(scans) {
  return scans.reduce(
    (summary, scan) => ({
      total_rows: summary.total_rows + scan.parsedRowShape.total_rows,
      rows_with_code: summary.rows_with_code + scan.parsedRowShape.rows_with_code,
      rows_without_code: summary.rows_without_code + scan.parsedRowShape.rows_without_code,
      rows_with_receipt_line_total:
        summary.rows_with_receipt_line_total + scan.parsedRowShape.rows_with_receipt_line_total,
      rows_with_receipt_quantity:
        summary.rows_with_receipt_quantity + scan.parsedRowShape.rows_with_receipt_quantity,
      rows_with_receipt_unit_price:
        summary.rows_with_receipt_unit_price + scan.parsedRowShape.rows_with_receipt_unit_price,
      rows_with_comparable_receipt_price:
        summary.rows_with_comparable_receipt_price +
        scan.parsedRowShape.rows_with_comparable_receipt_price,
      rows_with_blocked_receipt_price:
        summary.rows_with_blocked_receipt_price +
        scan.parsedRowShape.rows_with_blocked_receipt_price,
      rows_blocked_by_quantity_price:
        summary.rows_blocked_by_quantity_price + scan.parsedRowShape.rows_blocked_by_quantity_price,
      matched_rows_without_code:
        summary.matched_rows_without_code + scan.parsedRowShape.matched_rows_without_code,
      unmatched_rows_without_code:
        summary.unmatched_rows_without_code + scan.parsedRowShape.unmatched_rows_without_code,
    }),
    {
      total_rows: 0,
      rows_with_code: 0,
      rows_without_code: 0,
      rows_with_receipt_line_total: 0,
      rows_with_receipt_quantity: 0,
      rows_with_receipt_unit_price: 0,
      rows_with_comparable_receipt_price: 0,
      rows_with_blocked_receipt_price: 0,
      rows_blocked_by_quantity_price: 0,
      matched_rows_without_code: 0,
      unmatched_rows_without_code: 0,
    },
  );
}

function hasComparableReceiptPrice(row) {
  if (row.price_comparison_basis === "blocked_multiplier") return false;
  if (row.price_comparison_basis === "blocked_columnar_price") return false;
  if (row.price_comparison_basis === "unit_price") return row.receipt_unit_price !== null;
  if (row.price_comparison_basis === "line_total") return row.line_total !== null;
  if (row.receipt_unit_price !== null) return true;
  if (row.receipt_line_total === null) return false;
  return row.receipt_quantity === null || isSingleQuantity(row.receipt_quantity);
}

function hasBlockedQuantityPrice(row) {
  if (row.price_comparison_basis === "blocked_multiplier") return true;
  return (
    row.receipt_line_total !== null &&
    row.receipt_unit_price === null &&
    typeof row.receipt_quantity === "number" &&
    !isSingleQuantity(row.receipt_quantity)
  );
}

function hasBlockedReceiptPrice(row) {
  return (
    row.price_comparison_basis === "blocked_multiplier" ||
    row.price_comparison_basis === "blocked_columnar_price"
  );
}

function isSingleQuantity(value) {
  return typeof value === "number" && Math.abs(value - 1) < 0.001;
}

function summarizeAggregateIntakeDiagnostics(scans) {
  const diagnostics = scans
    .map((scan) => scan.intakeDiagnostics)
    .filter((value) => value !== null);

  return {
    scans_with_diagnostics: diagnostics.length,
    ocr_line_count_total: sum(diagnostics, (value) => value.ocrLineCount),
    normalized_candidate_count_total: sum(
      diagnostics,
      (value) => value.normalizedCandidateCount,
    ),
    rejected_row_count_total: sum(diagnostics, (value) => value.rejectedRowCount),
    parsed_line_count_total: sum(diagnostics, (value) => value.parsedLineCount),
    strategy_counts: mergeCountRecords(diagnostics.map((value) => value.strategyCounts)),
    layout_counters: {
      pages: sum(diagnostics, (value) => value.layoutCounters.pages),
      blocks: sum(diagnostics, (value) => value.layoutCounters.blocks),
      tokens: sum(diagnostics, (value) => value.layoutCounters.tokens),
    },
    scans_with_layout_tokens: diagnostics.filter((value) => value.layoutCounters.tokens > 0)
      .length,
    scans_with_rejected_rows: diagnostics.filter((value) => value.rejectedRowCount > 0).length,
  };
}

function summarizeSourceOverlap(parsedCodes, sourceCodeSet) {
  const uniqueParsedCodes = new Set(parsedCodes);
  const matchedParsedCodes = parsedCodes.filter((code) => sourceCodeSet.has(code));
  const matchedUniqueParsedCodes = new Set(matchedParsedCodes);

  return {
    total_parsed_code_hits: matchedParsedCodes.length,
    unique_parsed_code_hits: matchedUniqueParsedCodes.size,
    total_parsed_code_misses: parsedCodes.length - matchedParsedCodes.length,
    unique_parsed_code_misses: uniqueParsedCodes.size - matchedUniqueParsedCodes.size,
    ean13_parsed_code_hits: matchedParsedCodes.filter((code) => /^\d{13}$/u.test(code)).length,
    upca_parsed_code_hits: matchedParsedCodes.filter((code) => /^\d{12}$/u.test(code)).length,
    other_numeric_parsed_code_hits: matchedParsedCodes.filter(
      (code) => /^\d+$/u.test(code) && !/^\d{12,13}$/u.test(code),
    ).length,
    non_numeric_parsed_code_hits: matchedParsedCodes.filter((code) => !/^\d+$/u.test(code)).length,
  };
}

function codeShape(code) {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "non_numeric_shape";
}

function collapseWhitespace(value) {
  return value.replace(/\s+/gu, " ").trim();
}

function sanitizeHeaderHint(value) {
  if (typeof value !== "string") return null;
  const collapsed = collapseWhitespace(value);
  if (/^(?:rami_levy|shufersal) (?:chain_only|selected_store_id (?:055|179))$/u.test(collapsed)) {
    return collapsed;
  }
  return null;
}

function mergeCountRecords(records) {
  return records.reduce((merged, record) => {
    for (const [key, count] of Object.entries(record)) {
      merged[key] = (merged[key] ?? 0) + count;
    }
    return merged;
  }, {});
}

function countLocatedButNotCheaperRows(reasonCounts) {
  let count = 0;
  for (const reason of LOCATED_NOT_CHEAPER_REASONS) {
    count += reasonCounts[reason] ?? 0;
  }
  return count;
}

function sum(values, getValue) {
  return values.reduce((total, value) => total + getValue(value), 0);
}

function mimeTypeForPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".heic") return "image/heic";
  if (ext === ".heif") return "image/heif";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function trimTrailingSlash(value) {
  return value.replace(/\/+$/u, "");
}

function printHelp() {
  console.log(`Usage: pnpm --dir web ocr:live-corpus-smoke [--base-url URL] [--receipts-dir DIR] [--limit N] [--expect-ocr] [--include-parsed-rows] [--request-timeout-ms N] [--skip-health]

Uploads local ignored receipt images to an existing /api/scan endpoint and emits
aggregate-only diagnostic JSON. This is test-only and does not create OCR
benchmark evidence, parser acceptance, receipt evidence, or live-proof evidence.
Pass --include-parsed-rows to include sanitized parser rows grouped by opaque
receipt id for source-overlap diagnostics. Pass --request-timeout-ms to bound
each /api/scan upload. Raw OCR text, paths, filenames, and secrets are never
included.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
