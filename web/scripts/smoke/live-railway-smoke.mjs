#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_BASE_URL = "https://fuckda.store";
const DEFAULT_MANUAL_SCAN_REQUEST = {
  lines: [
    {
      id: "live_release_smoke_milk",
      rawName: "חלב תנובה 3% 1 ליטר",
      itemCode: "7290004131074",
      lineTotal: 999,
      unitPrice: 999,
      quantity: 1,
      priceComparisonBasis: "line_total",
    },
  ],
  store: {
    chain: "manual-demo",
    city: "Ramat Gan",
    name: "Live release smoke synthetic receipt",
  },
};
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const EXACT_CODE_OCR_EVIDENCE_STATUSES = new Set([
  "ocr_benchmark_accepted_exact_code_price_lines_only",
  "ocr_benchmark_accepted_exact_code_and_name_price_lines",
  "ocr_output_test_only_not_benchmark_accepted",
]);
const ACCEPTED_GOOGLE_VISION_OCR_MODES = new Set([
  "google_vision_ocr_code_price_lines",
  "google_vision_ocr_code_name_price_lines",
]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const baseUrl = trimTrailingSlash(
    options.baseUrl ?? process.env.MEITAL_LIVE_BASE_URL ?? DEFAULT_BASE_URL,
  );

  const version = await getJson(`${baseUrl}/api/version`);
  assert(version.response.ok, `GET /api/version failed with HTTP ${version.response.status}`);

  const health = await getJson(`${baseUrl}/api/health`);
  assert(health.response.ok, `GET /api/health failed with HTTP ${health.response.status}`);
  assert(health.body.database?.configured === true, "Database must be configured.");
  assert(health.body.database?.reachable === true, "Database must be reachable.");
  assert(health.body.database?.schemaReady === true, "Database schema must be ready.");
  assert(
    health.body.database?.requiredTablesReady === true,
    "Required database tables must be ready.",
  );
  assert(health.body.database?.seedReady === true, "Database seed must be ready.");
  assert(
    Array.isArray(health.body.database?.missingTables) &&
      health.body.database.missingTables.length === 0,
    "Database health must not report missing tables.",
  );

  const scan = await postScan(baseUrl, options.receiptPath);
  assert(scan.response.ok, `POST /api/scan failed with HTTP ${scan.response.status}`);
  assert(typeof scan.body.sessionId === "string" && scan.body.sessionId.length > 0, "Scan must return a session id.");
  assert(Array.isArray(scan.body.products), "Scan must return products array.");
  if (options.expectNoDbRead) {
    assert(
      scan.body.capabilityFlags?.dbSeedRead === false,
      "Scan must not read the DB seed for this explicit OCR-only no-match smoke.",
    );
  } else {
    assert(scan.body.capabilityFlags?.dbSeedRead === true, "Scan must read the DB seed.");
  }
  assert(
    typeof scan.body.capabilityFlags?.livePriceComparisonReady === "boolean",
    "Scan must report live price comparison readiness.",
  );
  if (options.expectLivePriceComparison) {
    assert(
      scan.body.capabilityFlags.livePriceComparisonReady === true,
      "Live price comparison must be enabled for this smoke.",
    );
  }

  if (options.expectOcr) {
    assert(options.receiptPath, "--expect-ocr requires --receipt.");
    assert(scan.body.capabilityFlags?.ocrProviderConfigured === true, "OCR provider must be configured.");
    assert(scan.body.capabilityFlags?.ocrProviderExecutionAllowed === true, "OCR provider execution must be allowed.");
    assert(scan.body.intake?.ocrAttempted === true, "Image OCR smoke must attempt OCR.");
    assert(
      ACCEPTED_GOOGLE_VISION_OCR_MODES.has(scan.body.intake?.mode),
      "Image OCR smoke must use an accepted Google Vision OCR intake mode.",
    );
    assert(
      EXACT_CODE_OCR_EVIDENCE_STATUSES.has(scan.body.intake?.evidenceStatus),
      "OCR output must be conservative exact-code intake.",
    );
  }

  const scanProductCount = scan.body.products.length;
  const scanUnmatchedCount = Array.isArray(scan.body.unmatchedProducts)
    ? scan.body.unmatchedProducts.length
    : 0;
  if (options.expectFilteredOnly) {
    assert(
      scanProductCount === 0,
      `Filtered-only smoke expected 0 matched products, got ${scanProductCount}.`,
    );
    assert(
      scanUnmatchedCount > 0,
      "Filtered-only smoke must produce at least one unmatched or filtered row.",
    );
  }
  if (options.expectProducts !== null) {
    assert(
      scanProductCount === options.expectProducts,
      `Expected ${options.expectProducts} matched products, got ${scanProductCount}.`,
    );
  }
  if (options.expectUnmatched !== null) {
    assert(
      scanUnmatchedCount === options.expectUnmatched,
      `Expected ${options.expectUnmatched} unmatched rows, got ${scanUnmatchedCount}.`,
    );
  }
  const unmatchedReasonCounts = countUnmatchedReasons(scan.body.unmatchedProducts);
  const locatedNotCheaperCount = countLocatedNotCheaperRows(unmatchedReasonCounts);
  const locatedRowCount = scanProductCount + locatedNotCheaperCount;
  const trueUnmatchedCount = Math.max(0, scanUnmatchedCount - locatedNotCheaperCount);
  for (const [reason, expectedCount] of options.expectUnmatchedReasonCounts) {
    const actualCount = unmatchedReasonCounts[reason] ?? 0;
    assert(
      actualCount === expectedCount,
      `Expected unmatched reason ${reason}=${expectedCount}, got ${actualCount}.`,
    );
  }

  const chat = await postJson(`${baseUrl}/api/chat-step`, {
    sessionId: scan.body.sessionId,
    page: 0,
  });
  assert(chat.response.ok, `POST /api/chat-step failed with HTTP ${chat.response.status}`);
  assert(Array.isArray(chat.body.products), "Chat-step must return products array.");
  assert(Number.isInteger(chat.body.totalPages), "Chat-step must return totalPages.");

  const share = await postShare(baseUrl, scan.body.sessionId);
  assert(share.response.ok, `POST /api/share failed with HTTP ${share.response.status}`);
  assert(
    share.response.headers.get("content-type")?.includes("image/png"),
    "Share response must be image/png.",
  );
  assert(
    PNG_SIGNATURE.every((byte, index) => share.bytes[index] === byte),
    "Share response must have a PNG signature.",
  );

  const browser = options.browser
    ? await runBrowserSmoke(baseUrl, options.receiptPath, {
        expectFilteredOnly: options.expectFilteredOnly,
        products: options.expectProducts,
        unmatched: options.expectUnmatched,
      })
    : null;

  const summary = {
    artifact: "live_railway_smoke",
    baseUrl,
    receiptInput: options.receiptPath
      ? "local_test_receipt_uploaded"
      : "synthetic_manual_receipt_lines",
    proofContext: buildProofContext(baseUrl, version.body),
    version: {
      status: version.response.status,
      git: version.body.git ?? null,
      railway: version.body.railway ?? null,
    },
    health: {
      status: health.response.status,
      seedCounts: health.body.database?.seedCounts ?? null,
    },
    scan: {
      status: scan.response.status,
      sessionIdPresent: true,
      products: scanProductCount,
      unmatched: scanUnmatchedCount,
      locatedRows: locatedRowCount,
      locatedButNotCheaper: locatedNotCheaperCount,
      trueUnmatched: trueUnmatchedCount,
      unmatchedReasonCounts,
      intake: scan.body.intake ?? null,
      capabilityFlags: scan.body.capabilityFlags ?? null,
      ...(options.includeScanDetails
        ? {
            details: {
              included: true,
              schemaVersion: 1,
              redactionPolicy: "allowlisted_product_row_fields",
            },
            matchedProducts: sanitizeMatchedProducts(scan.body.products),
            unmatchedProducts: sanitizeUnmatchedProducts(scan.body.unmatchedProducts),
          }
        : {}),
    },
    chatStep: {
      status: chat.response.status,
      products: chat.body.products.length,
      totalPages: chat.body.totalPages,
    },
    share: {
      status: share.response.status,
      contentType: share.response.headers.get("content-type"),
      bytes: share.bytes.length,
    },
    browser,
  };

  console.log(JSON.stringify(summary, null, 2));
}

function parseArgs(args) {
  const options = {
    baseUrl: null,
    receiptPath: null,
    expectOcr: false,
    expectLivePriceComparison: false,
    expectFilteredOnly: false,
    expectNoDbRead: false,
    expectProducts: null,
    expectUnmatched: null,
    expectUnmatchedReasonCounts: new Map(),
    browser: false,
    includeScanDetails: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") {
      continue;
    } else if (arg === "--base-url") {
      options.baseUrl = requireValue(args, index, arg);
      index += 1;
    } else if (arg === "--receipt") {
      options.receiptPath = path.resolve(requireValue(args, index, arg));
      index += 1;
    } else if (arg === "--expect-ocr") {
      options.expectOcr = true;
    } else if (arg === "--expect-live-price-comparison") {
      options.expectLivePriceComparison = true;
    } else if (arg === "--expect-filtered-only") {
      options.expectFilteredOnly = true;
    } else if (arg === "--expect-no-db-read") {
      options.expectNoDbRead = true;
    } else if (arg === "--expect-products") {
      options.expectProducts = requireNonNegativeInteger(args, index, arg);
      index += 1;
    } else if (arg === "--expect-unmatched") {
      options.expectUnmatched = requireNonNegativeInteger(args, index, arg);
      index += 1;
    } else if (arg === "--expect-unmatched-reason") {
      const [reason, count] = parseReasonCount(requireValue(args, index, arg), arg);
      options.expectUnmatchedReasonCounts.set(reason, count);
      index += 1;
    } else if (arg === "--browser") {
      options.browser = true;
    } else if (arg === "--include-scan-details") {
      options.includeScanDetails = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.expectNoDbRead && options.expectLivePriceComparison) {
    throw new Error("--expect-no-db-read cannot be combined with --expect-live-price-comparison.");
  }
  if (options.expectNoDbRead && !options.expectFilteredOnly) {
    throw new Error("--expect-no-db-read requires --expect-filtered-only.");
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

function requireNonNegativeInteger(args, index, flag) {
  const value = requireValue(args, index, flag);
  const parsed = Number.parseInt(value, 10);
  if (!/^[0-9]+$/u.test(value) || !Number.isSafeInteger(parsed)) {
    throw new Error(`${flag} requires a non-negative integer.`);
  }
  return parsed;
}

function parseReasonCount(value, flag) {
  const separatorIndex = value.lastIndexOf("=");
  if (separatorIndex <= 0 || separatorIndex === value.length - 1) {
    throw new Error(`${flag} requires REASON=COUNT.`);
  }
  const reason = value.slice(0, separatorIndex);
  const countValue = value.slice(separatorIndex + 1);
  const parsed = Number.parseInt(countValue, 10);
  if (!reason || !/^[0-9]+$/u.test(countValue) || !Number.isSafeInteger(parsed)) {
    throw new Error(`${flag} requires REASON=COUNT with a non-negative integer count.`);
  }
  return [reason, parsed];
}

function printHelp() {
  console.log(`Usage: pnpm smoke:live [--base-url URL] [--receipt PATH] [--expect-ocr] [--expect-live-price-comparison] [--expect-filtered-only] [--expect-no-db-read] [--expect-products N] [--expect-unmatched N] [--expect-unmatched-reason REASON=COUNT] [--include-scan-details] [--browser]

Runs a live Railway smoke:
  GET /api/health
  POST /api/scan
  POST /api/chat-step
  POST /api/share
  optional browser smoke

By default the smoke submits deterministic synthetic receipt lines through the
explicit manual-input contract. Pass --receipt with --expect-ocr to verify the
guarded Google Vision test-only image path. Pass
--expect-live-price-comparison to require the exact-source first live subset
price-comparison flag. Pass --expect-products/--expect-unmatched to pin
controlled proof counts. Pass --expect-filtered-only when the expected result
is zero customer-facing cheaper products and at least one filtered/unmatched
row. Pass --expect-unmatched-reason to pin filtered-row reason counts for
API-level proof smokes. Pass --expect-no-db-read only for explicit OCR-only
no-match receipts where no runtime catalog rows should be loaded. Pass --include-scan-details to include sanitized
matched/unmatched row evidence in the JSON report. Pass --browser to launch a headless browser. With
--receipt, the browser smoke uploads the receipt through the deployed UI and
verifies upload -> chat -> reveal -> share, except explicit zero-cheaper
filtered-only smokes, which stop safely at /chat.`);
}

function countUnmatchedReasons(unmatchedProducts) {
  if (!Array.isArray(unmatchedProducts)) return {};
  return unmatchedProducts.reduce((counts, product) => {
    const reason = typeof product?.reason === "string" ? product.reason : "unknown";
    counts[reason] = (counts[reason] ?? 0) + 1;
    return counts;
  }, {});
}

function countLocatedNotCheaperRows(unmatchedReasonCounts) {
  return Object.entries(unmatchedReasonCounts).reduce((total, [reason, count]) => {
    return isLocatedNotCheaperReason(reason) ? total + count : total;
  }, 0);
}

function isLocatedNotCheaperReason(reason) {
  return reason.startsWith("matched_") && reason.endsWith("_not_cheaper");
}

function locatedNotCheaperSentence(count) {
  return count === 1
    ? "דבר אחד נמצא, אבל לא היה זול יותר."
    : "כמה דברים נמצאו, אבל לא היו זולים יותר.";
}

function trueUnmatchedSentence(count) {
  return count === 1
    ? "דבר אחד בקבלה לא היה מספיק ברור."
    : "כמה דברים בקבלה לא היו מספיק ברורים.";
}

function sanitizeMatchedProducts(products) {
  if (!Array.isArray(products)) return [];
  return products.map((product) => ({
    id: stringOrNull(product?.id),
    name: stringOrNull(product?.name),
    barcode: stringOrNull(product?.barcode),
    pricePaid: numberOrNull(product?.pricePaid),
    priceFair: numberOrNull(product?.priceFair),
    receiptUnitPrice: numberOrNull(product?.receiptUnitPrice),
    receiptQuantity: numberOrNull(product?.receiptQuantity),
    receiptLineTotal: numberOrNull(product?.receiptLineTotal),
    fairUnitPrice: numberOrNull(product?.fairUnitPrice),
    diff: numberOrNull(product?.diff),
    cheapestChain: stringOrNull(product?.cheapestChain),
    cheapestStore: stringOrNull(product?.cheapestStore),
    cheapestCity: stringOrNull(product?.cheapestCity),
    matchType: stringOrNull(product?.matchType),
    matchEvidence: sanitizeMatchEvidence(product?.matchEvidence),
  }));
}

function sanitizeUnmatchedProducts(products) {
  if (!Array.isArray(products)) return [];
  return products.map((product) => ({
    id: stringOrNull(product?.id),
    name: stringOrNull(product?.name),
    nameSource: stringOrNull(product?.nameSource),
    barcode: stringOrNull(product?.barcode),
    pricePaid: numberOrNull(product?.pricePaid),
    receiptUnitPrice: numberOrNull(product?.receiptUnitPrice),
    receiptQuantity: numberOrNull(product?.receiptQuantity),
    receiptLineTotal: numberOrNull(product?.receiptLineTotal),
    reason: stringOrNull(product?.reason),
  }));
}

function sanitizeMatchEvidence(evidence) {
  if (!evidence || typeof evidence !== "object") return null;
  return {
    kind: stringOrNull(evidence.kind),
    matchedValue: stringOrNull(evidence.matchedValue),
    sourceName: stringOrNull(evidence.sourceName),
    sourceBacked: evidence.sourceBacked === true,
    runtimeOnly: evidence.runtimeOnly === true,
    evaluatorGuarded: evidence.evaluatorGuarded === true,
  };
}

function stringOrNull(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 1000) / 1000
    : null;
}

async function getJson(url) {
  const response = await fetch(url);
  return {
    response,
    body: await response.json(),
  };
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return {
    response,
    body: await response.json(),
  };
}

async function postScan(baseUrl, receiptPath) {
  if (!receiptPath) {
    return postJson(`${baseUrl}/api/scan`, DEFAULT_MANUAL_SCAN_REQUEST);
  }

  const bytes = await readFile(receiptPath);
  const form = new FormData();
  form.append(
    "receiptImage",
    new Blob([bytes], { type: mimeTypeForPath(receiptPath) }),
    path.basename(receiptPath),
  );
  const response = await fetch(`${baseUrl}/api/scan`, {
    method: "POST",
    body: form,
  });
  return {
    response,
    body: await response.json(),
  };
}

async function postShare(baseUrl, sessionId) {
  const response = await fetch(`${baseUrl}/api/share`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
  return {
    response,
    bytes: new Uint8Array(await response.arrayBuffer()),
  };
}

async function runBrowserSmoke(baseUrl, receiptPath, expectedCounts) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      locale: "he-IL",
      timezoneId: "Asia/Jerusalem",
      viewport: { width: 390, height: 844 },
    });
    const response = await page.goto(baseUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    assert(response?.ok(), `Browser homepage failed with HTTP ${response?.status() ?? "unknown"}.`);
    const uploadLink = getReceiptUploadLink(page);
    await uploadLink.waitFor({ state: "visible", timeout: 15_000 });

    if (receiptPath) {
      return await runBrowserUploadFlow(page, response.status(), receiptPath, expectedCounts);
    }

    return {
      mode: "homepage_upload_entry",
      homeStatus: response.status(),
      uploadEntryVisible: true,
    };
  } finally {
    await browser.close();
  }
}

async function runBrowserUploadFlow(page, homeStatus, receiptPath, expectedCounts) {
  await getReceiptUploadLink(page).click();
  if (!isPath(page.url(), "/scan")) {
    await page.waitForURL(/\/scan(?:\/)?$/u, {
      timeout: 15_000,
      waitUntil: "domcontentloaded",
    });
  }
  await selectReceiptFile(page, receiptPath);
  const analyzeButton = page.getByRole("button", { name: /ניתוח/u });
  await analyzeButton.waitFor({
    state: "visible",
    timeout: 15_000,
  });

  const scanResponsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/scan" && response.request().method() === "POST";
  }, { timeout: 90_000 });

  await analyzeButton.click();
  const scanResponse = await scanResponsePromise;
  assert(scanResponse.ok(), `Browser POST /api/scan failed with HTTP ${scanResponse.status()}.`);
  const scanBody = await scanResponse.json();
  const matchedCount = Array.isArray(scanBody.products) ? scanBody.products.length : 0;
  const unmatchedCount = Array.isArray(scanBody.unmatchedProducts)
    ? scanBody.unmatchedProducts.length
    : 0;
  const unmatchedReasonCounts = countUnmatchedReasons(scanBody.unmatchedProducts);
  const locatedNotCheaperCount = countLocatedNotCheaperRows(unmatchedReasonCounts);
  const locatedRowCount = matchedCount + locatedNotCheaperCount;
  const trueUnmatchedCount = Math.max(0, unmatchedCount - locatedNotCheaperCount);
  const receiptLineCount = matchedCount + unmatchedCount;
  if (expectedCounts.products !== null) {
    assert(
      matchedCount === expectedCounts.products,
      `Browser expected ${expectedCounts.products} matched products, got ${matchedCount}.`,
    );
  }
  if (expectedCounts.unmatched !== null) {
    assert(
      unmatchedCount === expectedCounts.unmatched,
      `Browser expected ${expectedCounts.unmatched} unmatched rows, got ${unmatchedCount}.`,
    );
  }
  assert(receiptLineCount >= matchedCount, "Browser upload flow must report coherent row counts.");

  await page.waitForURL(/\/chat$/u, {
    timeout: 60_000,
    waitUntil: "domcontentloaded",
  });
  if (matchedCount === 0) {
    assert(
      allowsZeroCheaperBrowserPath(expectedCounts),
      "Browser upload flow produced zero matched products without an explicit zero-cheaper expectation. Pass --expect-filtered-only or --expect-products 0.",
    );
    await page
      .getByText("סיכום הקבלה · לא מצאתי משהו זול יותר", { exact: true })
      .waitFor({
        state: "visible",
        timeout: 45_000,
      });
    await page.getByRole("button", { name: "לסיכום" }).waitFor({
      state: "visible",
      timeout: 45_000,
    });
    const revealButtonVisible = await page
      .getByRole("button", { name: "ספרי לי עוד" })
      .isVisible()
      .catch(() => false);
    assert(
      !revealButtonVisible,
      "Zero-cheaper browser smoke must not expose the matched-product reveal CTA.",
    );
    await page.getByRole("button", { name: "לסיכום" }).click();
    if (locatedNotCheaperCount > 0) {
      await page
        .getByText(locatedNotCheaperSentence(locatedNotCheaperCount), {
          exact: true,
        })
        .waitFor({ state: "visible", timeout: 45_000 });
    }
    if (trueUnmatchedCount > 0) {
      await page
        .getByText(trueUnmatchedSentence(trueUnmatchedCount), { exact: true })
        .waitFor({ state: "visible", timeout: 45_000 });
    }
    await page.getByText("אני לא מנחשת חיסכון.", { exact: true }).waitFor({
      state: "visible",
      timeout: 45_000,
    });
    return {
      mode: "receipt_upload_filtered_only_zero_cheaper",
      homeStatus,
      uploadEntryVisible: true,
      scanStatus: scanResponse.status(),
      products: matchedCount,
      unmatched: unmatchedCount,
      locatedRows: locatedRowCount,
      locatedButNotCheaper: locatedNotCheaperCount,
      trueUnmatched: trueUnmatchedCount,
      finalPath: new URL(page.url()).pathname,
    };
  }

  await page
    .getByText(
      unmatchedCount > 0 ? "סיכום הקבלה · דברים זולים בלבד" : "סיכום הקבלה · קבלה זו",
      { exact: true },
    )
    .waitFor({
      state: "visible",
      timeout: 45_000,
    });
  await page
    .getByText(unmatchedCount > 0 ? "שילמת על הדברים שמצאתי" : "שילמת בפועל", {
      exact: true,
    })
    .waitFor({ state: "visible", timeout: 45_000 });
  await page.getByText("מחיר זול שמצאתי", { exact: true }).waitFor({
    state: "visible",
    timeout: 45_000,
  });

  const revealButton = page.getByRole("button", { name: "ספרי לי עוד" });
  await revealButton.waitFor({ state: "visible", timeout: 45_000 });
  await revealButton.click();
  if (scanBody.products[0]?.name) {
    await page.getByText(scanBody.products[0].name).waitFor({
      state: "visible",
      timeout: 45_000,
    });
  }

  const skipToSummaryButton = page.getByRole("button", { name: "לדילוג לסיכום" });
  const summaryButton = page.getByRole("button", { name: "לסיכום" });
  const summaryAction = await Promise.any([
    skipToSummaryButton
      .waitFor({ state: "visible", timeout: 45_000 })
      .then(() => "skip"),
    summaryButton
      .waitFor({ state: "visible", timeout: 45_000 })
      .then(() => "summary"),
  ]);
  if (summaryAction === "skip") {
    await skipToSummaryButton.click();
  } else {
    await summaryButton.click();
  }

  const shareButton = page.getByRole("button", { name: /^(?:שיתוף|שתפי את זה)$/u });
  await shareButton.waitFor({ state: "visible", timeout: 45_000 });
  await shareButton.click();
  await page.waitForURL(/\/share$/u, {
    timeout: 30_000,
    waitUntil: "domcontentloaded",
  });
  await page.getByText(/הנה התמונה\..*קבוצה/u).waitFor({
    state: "visible",
    timeout: 30_000,
  });

  return {
    mode: "receipt_upload_to_share",
    homeStatus,
    uploadEntryVisible: true,
    scanStatus: scanResponse.status(),
    products: matchedCount,
    unmatched: unmatchedCount,
    locatedRows: locatedRowCount,
    locatedButNotCheaper: locatedNotCheaperCount,
    trueUnmatched: trueUnmatchedCount,
    finalPath: new URL(page.url()).pathname,
  };
}

export function allowsZeroCheaperBrowserPath(expectedCounts) {
  return expectedCounts?.expectFilteredOnly === true || expectedCounts?.products === 0;
}

function getReceiptUploadLink(page) {
  return page.getByRole("link", {
    name: /(?:העלאת קבלה|לשליחת קבלה)/u,
  });
}

async function selectReceiptFile(page, receiptPath) {
  const galleryButton = page.getByRole("button", { name: /בחירה מהגלריה/u });
  const fileChooserPromise = page
    .waitForEvent("filechooser", { timeout: 5_000 })
    .catch(() => null);

  if (await galleryButton.isVisible().catch(() => false)) {
    await galleryButton.click();
    const fileChooser = await fileChooserPromise;
    if (fileChooser) {
      await fileChooser.setFiles(receiptPath);
      await requireScanPreview(page);
      return;
    }
  }

  const fileInput = page.locator('input[type="file"]').last();
  await fileInput.setInputFiles(receiptPath);
  await fileInput.evaluate((input) => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await requireScanPreview(page);
}

async function waitForScanPreview(page, timeoutMs = 15_000) {
  if (isPath(page.url(), "/scan/preview")) return true;
  try {
    await page.waitForURL(/\/scan\/preview(?:\?.*)?$/u, {
      timeout: timeoutMs,
      waitUntil: "domcontentloaded",
    });
    return true;
  } catch {
    return false;
  }
}

async function requireScanPreview(page) {
  assert(await waitForScanPreview(page), "Browser receipt upload did not reach /scan/preview.");
}

function mimeTypeForPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".heic") return "image/heic";
  if (ext === ".heif") return "image/heif";
  return "image/jpeg";
}

function trimTrailingSlash(value) {
  return value.replace(/\/+$/u, "");
}

function isPath(value, expectedPath) {
  try {
    return new URL(value).pathname === expectedPath;
  } catch {
    return false;
  }
}

function buildProofContext(baseUrl, versionBody) {
  const environment = isLocalBaseUrl(baseUrl) ? "local" : "remote";
  const deployedCommitSha = versionBody?.git?.commitSha ?? null;
  const deployedBranch = versionBody?.git?.branch ?? null;
  const expectedCommitSha = process.env.MEITAL_EXPECTED_DEPLOY_COMMIT_SHA?.trim() || null;
  const expectedCommitMatches =
    Boolean(expectedCommitSha) && deployedCommitSha === expectedCommitSha;

  return {
    environment,
    proofScope: resolveProofScope({
      environment,
      expectedCommitMatches,
    }),
    acceptedAsCurrentLocalProof: environment === "local",
    acceptedAsLatestProof: expectedCommitMatches,
    freshness: resolveProofFreshness({
      environment,
      deployedCommitSha,
      expectedCommitSha,
      expectedCommitMatches,
    }),
    deployedCommitSha,
    deployedBranch,
    expectedCommitSha,
  };
}

function resolveProofScope({ environment, expectedCommitMatches }) {
  if (environment === "local") return "local_current_branch_diagnostic";
  if (expectedCommitMatches) return "remote_expected_commit_release_smoke";
  return "remote_unasserted_deploy_smoke";
}

function resolveProofFreshness({
  environment,
  deployedCommitSha,
  expectedCommitSha,
  expectedCommitMatches,
}) {
  if (environment === "local") return "current_local_branch";
  if (expectedCommitMatches) return "remote_deploy_commit_matches_expected";
  if (expectedCommitSha) return "remote_deploy_commit_mismatch";
  if (deployedCommitSha) return "remote_deploy_version_readback_latest_unasserted";
  return "remote_deploy_freshness_unverified";
}

function isLocalBaseUrl(baseUrl) {
  try {
    const { hostname } = new URL(baseUrl);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
