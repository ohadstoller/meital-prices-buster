#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_BASE_URL = "https://web-production-f564a.up.railway.app";
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const baseUrl = trimTrailingSlash(
    options.baseUrl ?? process.env.MEITAL_LIVE_BASE_URL ?? DEFAULT_BASE_URL,
  );

  const health = await getJson(`${baseUrl}/api/health`);
  assert(health.response.ok, `GET /api/health failed with HTTP ${health.response.status}`);
  assert(health.body.database?.configured === true, "Database must be configured.");
  assert(health.body.database?.reachable === true, "Database must be reachable.");
  assert(health.body.database?.schemaReady === true, "Database schema/seed must be ready.");

  const scan = await postScan(baseUrl, options.receiptPath);
  assert(scan.response.ok, `POST /api/scan failed with HTTP ${scan.response.status}`);
  assert(typeof scan.body.sessionId === "string" && scan.body.sessionId.length > 0, "Scan must return a session id.");
  assert(Array.isArray(scan.body.products), "Scan must return products array.");
  assert(scan.body.capabilityFlags?.dbSeedRead === true, "Scan must read the DB seed.");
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
    assert(scan.body.intake?.mode === "google_vision_ocr_code_price_lines", "Image OCR smoke must use Google Vision OCR intake mode.");
    assert(scan.body.intake?.evidenceStatus === "ocr_output_test_only_not_benchmark_accepted", "OCR output must remain test-only.");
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

  const browser = options.browser ? await runBrowserSmoke(baseUrl) : null;

  const summary = {
    artifact: "live_railway_smoke",
    baseUrl,
    receiptInput: options.receiptPath ? "local_test_receipt_uploaded" : "manual_seed_demo_without_receipt",
    health: {
      status: health.response.status,
      seedCounts: health.body.database?.seedCounts ?? null,
    },
    scan: {
      status: scan.response.status,
      sessionIdPresent: true,
      products: scan.body.products.length,
      unmatched: Array.isArray(scan.body.unmatchedProducts) ? scan.body.unmatchedProducts.length : 0,
      intake: scan.body.intake ?? null,
      capabilityFlags: scan.body.capabilityFlags ?? null,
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
    browser: false,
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
    } else if (arg === "--browser") {
      options.browser = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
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

function printHelp() {
  console.log(`Usage: pnpm smoke:live [--base-url URL] [--receipt PATH] [--expect-ocr] [--expect-live-price-comparison] [--browser]

Runs a live Railway smoke:
  GET /api/health
  POST /api/scan
  POST /api/chat-step
  POST /api/share
  optional browser homepage smoke

By default the smoke uses the manual seed-demo scan path. Pass --receipt with
--expect-ocr to verify the guarded Google Vision test-only image path. Pass
--expect-live-price-comparison to require the exact-source first live subset
price-comparison flag. Pass
--browser to launch a headless browser and verify the upload entry point.`);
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
    return postJson(`${baseUrl}/api/scan`, {});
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

async function runBrowserSmoke(baseUrl) {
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
    const uploadLink = page.getByRole("link", { name: "העלאת קבלה" });
    await uploadLink.waitFor({ state: "visible", timeout: 15_000 });

    return {
      homeStatus: response.status(),
      uploadEntryVisible: true,
    };
  } finally {
    await browser.close();
  }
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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
