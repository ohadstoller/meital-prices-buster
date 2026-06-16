#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_BASE_URL = "https://web-production-f564a.up.railway.app";
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"]);
const OCR_ATTEMPT_ERROR_CODES = new Set(["NO_PRODUCTS", "OCR_FAILED"]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const baseUrl = trimTrailingSlash(
    options.baseUrl ?? process.env.MEITAL_LIVE_BASE_URL ?? DEFAULT_BASE_URL,
  );
  const discoveredImagePaths = listReceiptImages(options.receiptsDir);
  const imagePaths = discoveredImagePaths.slice(0, options.limit ?? undefined);
  const health = options.skipHealth ? null : await getHealth(baseUrl);
  const scans = [];

  for (const [index, imagePath] of imagePaths.entries()) {
    scans.push(await scanReceiptImage(baseUrl, imagePath, index + 1));
  }

  const report = buildReport({
    baseUrl,
    corpusMode: options.corpusMode,
    health,
    scans,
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

async function scanReceiptImage(baseUrl, imagePath, ordinal) {
  const bytes = readFileSync(imagePath);
  const form = new FormData();
  form.append(
    "receiptImage",
    new Blob([bytes], { type: mimeTypeForPath(imagePath) }),
    `receipt-${String(ordinal).padStart(3, "0")}${path.extname(imagePath).toLowerCase() || ".jpg"}`,
  );

  const response = await fetch(`${baseUrl}/api/scan`, {
    method: "POST",
    body: form,
  });
  const body = await readJsonResponse(response);
  const errorCode = body?.error?.code ?? null;
  const ocrAttemptedFromError = OCR_ATTEMPT_ERROR_CODES.has(errorCode);
  const products = Array.isArray(body?.products) ? body.products : [];
  const unmatchedProducts = Array.isArray(body?.unmatchedProducts) ? body.unmatchedProducts : [];
  const parsedCodes = [
    ...products.map((product) => product?.barcode),
    ...unmatchedProducts.map((product) => product?.barcode),
  ].filter((value) => typeof value === "string" && value.length > 0);

  return {
    ordinal,
    status: response.status,
    ok: response.ok,
    errorCode,
    mode: body?.intake?.mode ?? (ocrAttemptedFromError ? "google_vision_ocr_no_accepted_lines" : null),
    evidenceStatus:
      body?.intake?.evidenceStatus ??
      (ocrAttemptedFromError ? "ocr_attempted_no_accepted_lines_test_only" : null),
    ocrAttempted: body?.intake?.ocrAttempted === true || ocrAttemptedFromError,
    products: products.length,
    unmatched: unmatchedProducts.length,
    parsedCodeShape: summarizeCodeShape(parsedCodes),
    unmatchedReasonCounts: countBy(
      unmatchedProducts,
      (product) => product?.reason ?? "unknown",
    ),
    storePricesAvailable: body?.capabilityFlags?.storePricesAvailable === true,
    livePriceComparisonReady: body?.capabilityFlags?.livePriceComparisonReady === true,
  };
}

async function readJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function buildReport({ baseUrl, corpusMode, health, scans, totalImagesDiscovered }) {
  const statusCounts = countBy(scans, (scan) => String(scan.status));
  const modeCounts = countBy(scans, (scan) => scan.mode ?? "none");
  const evidenceStatusCounts = countBy(scans, (scan) => scan.evidenceStatus ?? "none");
  const errorCounts = countBy(
    scans.filter((scan) => scan.errorCode),
    (scan) => scan.errorCode,
  );

  return {
    artifact: "live_ocr_corpus_smoke",
    artifact_version: "1.0",
    status: "test_only_not_evidence",
    baseUrl,
    corpus_mode: corpusMode,
    output_sanitized: true,
    provider_text_persisted: false,
    receipt_paths_persisted: false,
    receipt_filenames_persisted: false,
    total_images_discovered: totalImagesDiscovered,
    images_uploaded: scans.length,
    health,
    aggregate: {
      http_status_counts: statusCounts,
      intake_mode_counts: modeCounts,
      evidence_status_counts: evidenceStatusCounts,
      error_code_counts: errorCounts,
      ocr_attempted_count: countWhere(scans, (scan) => scan.ocrAttempted),
      matched_product_count: sum(scans, (scan) => scan.products),
      unmatched_product_count: sum(scans, (scan) => scan.unmatched),
      scans_with_matched_products: countWhere(scans, (scan) => scan.products > 0),
      scans_with_live_price_comparison: countWhere(scans, (scan) => scan.livePriceComparisonReady),
      scans_with_store_prices_available: countWhere(scans, (scan) => scan.storePricesAvailable),
      unmatched_reason_counts: mergeCountRecords(
        scans.map((scan) => scan.unmatchedReasonCounts),
      ),
      parsed_code_shape: summarizeAggregateCodeShape(scans),
    },
    scans,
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
    other_numeric_codes: codes.filter((code) => /^\d+$/u.test(code) && !/^\d{13}$/u.test(code)).length,
    non_numeric_codes: codes.filter((code) => !/^\d+$/u.test(code)).length,
  };
}

function summarizeAggregateCodeShape(scans) {
  return scans.reduce(
    (aggregate, scan) => ({
      total_codes: aggregate.total_codes + scan.parsedCodeShape.total_codes,
      sum_unique_codes_per_scan:
        aggregate.sum_unique_codes_per_scan + scan.parsedCodeShape.unique_codes,
      global_ean13_codes:
        aggregate.global_ean13_codes + scan.parsedCodeShape.global_ean13_codes,
      other_numeric_codes:
        aggregate.other_numeric_codes + scan.parsedCodeShape.other_numeric_codes,
      non_numeric_codes: aggregate.non_numeric_codes + scan.parsedCodeShape.non_numeric_codes,
    }),
    {
      total_codes: 0,
      sum_unique_codes_per_scan: 0,
      global_ean13_codes: 0,
      other_numeric_codes: 0,
      non_numeric_codes: 0,
    },
  );
}

function mergeCountRecords(records) {
  return records.reduce((merged, record) => {
    for (const [key, count] of Object.entries(record)) {
      merged[key] = (merged[key] ?? 0) + count;
    }
    return merged;
  }, {});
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
  console.log(`Usage: pnpm --dir web ocr:live-corpus-smoke [--base-url URL] [--receipts-dir DIR] [--limit N] [--expect-ocr] [--skip-health]

Uploads local ignored receipt images to an existing /api/scan endpoint and emits
aggregate-only diagnostic JSON. This is test-only and does not create OCR
benchmark evidence, parser acceptance, receipt evidence, or live-proof evidence.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
