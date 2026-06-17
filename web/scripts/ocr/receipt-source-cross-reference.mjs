#!/usr/bin/env node

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_COVERAGE_PATH = "/tmp/meital-receipt-overlap-coverage-20260617.json";
const DEFAULT_FIXTURE_PATH = path.join(REPO_ROOT, "docs/data/mvp-canonical-seed-fixture.json");
const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;
const SHUFERSAL_LISTING_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2";
const RAMI_BASE_URL = "https://url.publishedprices.co.il";
const RAMI_USERNAME = "RamiLevi";

const CHAIN_CONFIGS = {
  shufersal: {
    chainCode: "7290027600007",
    portalKind: "shufersal",
  },
  rami_levy: {
    chainCode: "7290058140886",
    portalKind: "rami_levy",
  },
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [coverage, fixture, mappingContract] = await Promise.all([
    loadJson(options.coveragePath),
    loadJson(options.fixturePath),
    loadJson(options.mappingContractPath),
  ]);
  const selectedStores = loadSelectedStores(mappingContract);
  const fixtureSourceCodes = loadFixtureSourceCodes(fixture);
  const receiptRowsByCode = collectReceiptRowsByCode(coverage);
  const files = await downloadSelectedStoreFiles(selectedStores, options.networkTimeoutMs);
  const sourceDocuments = files.map((file) => {
    const document = parsePriceDocument(file);
    validatePriceDocumentTarget(document, file.target);
    return document;
  });
  const report = buildReport({
    coverage,
    coverageRef: toRepoRelativeOrLocal(options.coveragePath),
    fixture,
    fixtureSourceCodes,
    mappingContract,
    receiptRowsByCode,
    sourceDocuments,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    coveragePath: DEFAULT_COVERAGE_PATH,
    fixturePath: DEFAULT_FIXTURE_PATH,
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;
    if (arg === "--coverage") {
      options.coveragePath = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--network-timeout-ms") {
      options.networkTimeoutMs = parsePositiveInteger(requireNextArg(args, index, arg), arg);
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function requireNextArg(args, index, flag) {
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

async function loadJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function loadSelectedStores(mappingContract) {
  const stores = mappingContract?.chain_store_prerequisites;
  assert(Array.isArray(stores) && stores.length > 0, "Mapping contract has no selected stores.");
  return stores.map((store) => {
    const config = CHAIN_CONFIGS[store.chain_key];
    assert(config, `Unsupported selected chain: ${store.chain_key}`);
    assert(
      config.chainCode === store.chain_code,
      `Chain code drift for ${store.chain_key}: expected ${config.chainCode}, got ${store.chain_code}.`,
    );
    return {
      chainCode: store.chain_code,
      chainKey: store.chain_key,
      externalStoreId: store.external_store_id,
      portalKind: config.portalKind,
      storeRef: store.store_ref,
    };
  });
}

function loadFixtureSourceCodes(fixture) {
  const rows = Array.isArray(fixture?.source_product_rows) ? fixture.source_product_rows : [];
  return new Set(
    rows
      .map((row) => row?.source_item_code)
      .filter((value) => typeof value === "string" && value.length > 0),
  );
}

function collectReceiptRowsByCode(coverage) {
  assert(
    coverage?.parsed_rows_included === true,
    "Coverage report must be generated with --include-parsed-rows.",
  );
  const rowsByCode = new Map();
  for (const scan of coverage.scans ?? []) {
    for (const row of scan.parsedRows ?? []) {
      if (typeof row.code !== "string" || row.code.length === 0) continue;
      const rows = rowsByCode.get(row.code) ?? [];
      rows.push({
        receipt_id: scan.receipt_id,
        row_id: row.row_id,
        code: row.code,
        code_shape: row.code_shape,
        line_total: row.line_total,
        name: row.name,
        matched_seed_source: row.matched_seed_source === true,
        unmatched_reason: row.unmatched_reason ?? null,
      });
      rowsByCode.set(row.code, rows);
    }
  }
  return rowsByCode;
}

async function downloadSelectedStoreFiles(stores, timeoutMs) {
  const files = [];
  for (const store of stores) {
    const file =
      store.portalKind === "shufersal"
        ? await downloadShufersalPriceFile(store, timeoutMs)
        : await downloadRamiLevyPriceFile(store, timeoutMs);
    files.push({ ...file, target: store });
  }
  return files;
}

async function downloadShufersalPriceFile(target, timeoutMs) {
  const listingUrl = `${SHUFERSAL_LISTING_URL}&storeId=${encodeURIComponent(target.externalStoreId)}&page=1`;
  const listing = await fetchText(listingUrl, {}, timeoutMs);
  const hrefs = [...listing.matchAll(/href=["']([^"']*PriceFull[^"']+?\.gz[^"']*)["']/giu)]
    .map((match) => decodeHtmlEntities(match[1]))
    .filter((href) => href.includes(`PriceFull${target.chainCode}`))
    .filter((href) => href.includes(`-${target.externalStoreId}-`));

  assert(hrefs.length > 0, `No Shufersal PriceFull file found for store ${target.externalStoreId}.`);

  const selectedUrl = hrefs
    .map((href) => new URL(href, "https://prices.shufersal.co.il/").toString())
    .sort(comparePriceFileUrlsDesc)[0];
  const fileName = priceFileNameFromUrl(selectedUrl);
  const buffer = await fetchBuffer(selectedUrl, {}, timeoutMs);

  return {
    buffer,
    downloadUrl: selectedUrl,
    fileName,
  };
}

async function downloadRamiLevyPriceFile(target, timeoutMs) {
  const tempDir = await mkdtemp(path.join(tmpdir(), "rami-levy-price-cookies-"));
  const cookiePath = path.join(tempDir, "cookies.txt");

  try {
    await writeFile(cookiePath, "", "utf8");
    const cookieArgs = ["--cookie", cookiePath, "--cookie-jar", cookiePath];
    const loginPage = (
      await curlBuffer(`${RAMI_BASE_URL}/login`, cookieArgs, timeoutMs)
    ).toString("utf8");
    const loginToken = extractCsrfToken(loginPage);

    await curlBuffer(
      `${RAMI_BASE_URL}/login/user`,
      [
        ...cookieArgs,
        "--location",
        "--data-urlencode",
        `username=${RAMI_USERNAME}`,
        "--data-urlencode",
        "password=",
        "--data-urlencode",
        "Submit=Sign in",
        "--data-urlencode",
        `csrftoken=${loginToken}`,
      ],
      timeoutMs,
    );

    const filePage = (
      await curlBuffer(`${RAMI_BASE_URL}/file`, cookieArgs, timeoutMs)
    ).toString("utf8");
    const fileToken = extractCsrfToken(filePage);
    const listing = (
      await curlBuffer(
        `${RAMI_BASE_URL}/file/json/dir`,
        [
          ...cookieArgs,
          "--header",
          "Content-Type: application/x-www-form-urlencoded",
          "--header",
          `X-CSRFToken: ${fileToken}`,
          "--header",
          "X-Requested-With: XMLHttpRequest",
          "--referer",
          `${RAMI_BASE_URL}/file`,
          "--data-urlencode",
          "bRegex=false",
          "--data-urlencode",
          "cd=/",
          "--data-urlencode",
          `csrftoken=${fileToken}`,
          "--data-urlencode",
          "iDisplayLength=20",
          "--data-urlencode",
          "iDisplayStart=0",
          "--data-urlencode",
          "iSortingCols=0",
          "--data-urlencode",
          "sEcho=1",
          "--data-urlencode",
          `sSearch=PriceFull${target.chainCode}-${target.externalStoreId}`,
        ],
        timeoutMs,
      )
    ).toString("utf8");
    const listingJson = JSON.parse(listing);
    const fileNames = (listingJson.aaData ?? [])
      .map((row) => row?.name ?? row?.[0])
      .filter((name) => typeof name === "string")
      .filter((name) => name.includes(`PriceFull${target.chainCode}-${target.externalStoreId}`))
      .filter((name) => name.endsWith(".gz"))
      .sort(comparePriceFileNamesDesc);

    assert(
      fileNames.length > 0,
      `No Rami Levy PriceFull file found for store ${target.externalStoreId}.`,
    );

    const fileName = fileNames[0];
    const downloadUrl = `${RAMI_BASE_URL}/file/d/${encodeURIComponent(fileName)}?dm=0`;
    const buffer = await curlBuffer(
      downloadUrl,
      [...cookieArgs, "--referer", `${RAMI_BASE_URL}/file`],
      timeoutMs,
    );

    return {
      buffer,
      downloadUrl,
      fileName,
    };
  } finally {
    await rm(tempDir, { force: true, recursive: true });
  }
}

async function fetchText(url, options, timeoutMs) {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  assert(response.ok, `HTTP ${response.status} while fetching ${url}.`);
  return response.text();
}

async function fetchBuffer(url, options, timeoutMs) {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  assert(response.ok, `HTTP ${response.status} while fetching ${url}.`);
  return Buffer.from(await response.arrayBuffer());
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function curlBuffer(url, args, timeoutMs) {
  try {
    const { stdout } = await execFileAsync(
      "curl",
      [
        "--fail",
        "--silent",
        "--show-error",
        "--max-time",
        String(Math.ceil(timeoutMs / 1000)),
        ...args,
        url,
      ],
      {
        encoding: "buffer",
        maxBuffer: 20 * 1024 * 1024,
      },
    );
    return stdout;
  } catch (error) {
    const stderr = Buffer.isBuffer(error?.stderr)
      ? error.stderr.toString("utf8").trim()
      : "";
    throw new Error(`curl failed for ${url}: ${stderr || error.message}`);
  }
}

function parsePriceDocument(file) {
  const xml = gunzipSync(file.buffer).toString("utf8").replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const storeId = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  const rowsByItemCode = new Map();
  const duplicateItemCodes = new Set();
  let itemCount = 0;

  for (const match of xml.matchAll(/<Item\b[^>]*>([\s\S]*?)<\/Item>/giu)) {
    itemCount += 1;
    const block = match[1];
    const itemCode = tagValue(block, "ItemCode");
    if (!itemCode) continue;

    if (rowsByItemCode.has(itemCode)) {
      duplicateItemCodes.add(itemCode);
      continue;
    }

    rowsByItemCode.set(itemCode, {
      itemCode,
      itemName: tagValue(block, "ItemName"),
      manufacturerName:
        tagValue(block, "ManufacturerName") ?? tagValue(block, "ManufactureName"),
      price: parsePrice(tagValue(block, "ItemPrice")),
      priceUpdateDate: tagValue(block, "PriceUpdateDate") ?? tagValue(block, "PriceUpdateTime"),
      quantity: parseNullableNumber(tagValue(block, "Quantity")),
      quantityUnit: tagValue(block, "UnitQty"),
      unitOfMeasure: tagValue(block, "UnitOfMeasure"),
      unitPrice: parsePrice(tagValue(block, "UnitOfMeasurePrice")),
      rowNumber: itemCount,
    });
  }

  assert(chainCode, `Missing chain code in ${file.fileName}.`);
  assert(storeId, `Missing store id in ${file.fileName}.`);

  return {
    chainCode,
    downloadUrl: file.downloadUrl,
    duplicateItemCodes,
    fileName: file.fileName,
    itemCount,
    rowsByItemCode,
    snapshotDate: snapshotDateFromFilename(file.fileName),
    storeId,
    target: file.target,
  };
}

function validatePriceDocumentTarget(document, target) {
  assert(
    document.chainCode === target.chainCode,
    `Price file ${document.fileName} chain mismatch: expected ${target.chainCode}, got ${document.chainCode}.`,
  );
  assert(
    document.storeId === target.externalStoreId,
    `Price file ${document.fileName} store mismatch: expected ${target.externalStoreId}, got ${document.storeId}.`,
  );
}

function buildReport({
  coverage,
  fixture,
  fixtureSourceCodes,
  mappingContract,
  receiptRowsByCode,
  coverageRef,
  sourceDocuments,
}) {
  const sourceFiles = sourceDocuments.map((document) => ({
    chain_code: document.chainCode,
    chain_key: document.target.chainKey,
    duplicate_item_code_count: document.duplicateItemCodes.size,
    external_store_id: document.storeId,
    file_name: document.fileName,
    item_count: document.itemCount,
    snapshot_date: document.snapshotDate,
    store_ref: document.target.storeRef,
  }));
  const candidates = [...receiptRowsByCode.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([code, receiptRows]) =>
      buildCandidate({
        code,
        fixtureSourceCodes,
        receiptRows,
        sourceDocuments,
      }),
    );
  const decisionCounts = countBy(candidates, (candidate) => candidate.decision.status);

  return {
    artifact: "receipt_source_cross_reference",
    artifact_version: "1.0",
    status: candidates.some((candidate) => candidate.decision.status === "accepted_for_seed_expansion")
      ? "has_official_source_expansion_candidates"
      : "no_new_safe_expansion_candidates",
    generated_at: new Date().toISOString(),
    coverage_ref: coverageRef,
    source_catalog_ref: "docs/data/mvp-canonical-seed-fixture.json",
    mapping_contract_ref: "docs/data/mvp-canonical-seed-import-mapping-contract.json",
    proof_scope: {
      chain_store_prerequisites: mappingContract.chain_store_prerequisites.map((store) => ({
        chain_code: store.chain_code,
        chain_key: store.chain_key,
        external_store_id: store.external_store_id,
        store_ref: store.store_ref,
      })),
      source_catalog_input_snapshot_counts: {
        canonical_products: fixture.canonical_products.length,
        source_product_rows: fixture.source_product_rows.length,
      },
      source_catalog_counts_note:
        "Counts describe the fixture snapshot loaded for this read-only cross-reference run.",
    },
    source_catalog_input_snapshot: {
      source_catalog_ref: "docs/data/mvp-canonical-seed-fixture.json",
      canonical_products: fixture.canonical_products.length,
      source_product_rows: fixture.source_product_rows.length,
    },
    input_summary: {
      images_uploaded: coverage.images_uploaded,
      unique_parsed_codes: receiptRowsByCode.size,
      parsed_rows: [...receiptRowsByCode.values()].reduce((sum, rows) => sum + rows.length, 0),
      matched_seed_rows: [...receiptRowsByCode.values()]
        .flat()
        .filter((row) => row.matched_seed_source).length,
      unmatched_seed_rows: [...receiptRowsByCode.values()]
        .flat()
        .filter((row) => !row.matched_seed_source).length,
    },
    source_files: sourceFiles,
    decision_counts: decisionCounts,
    candidates,
    capability_flags: {
      alias_activation_allowed: false,
      broad_fuzzy_matching_allowed: false,
      db_writes_allowed_by_this_report: false,
      evaluator_ready_promoted: false,
      live_proof_promoted: false,
      manual_product_entry_used: false,
      official_source_rows_inspected: true,
      ocr_benchmark_accepted: false,
      receipt_evidence_accepted: false,
      seed_expansion_decision_only: true,
    },
  };
}

function toRepoRelativeOrLocal(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_coverage_report";
}

function buildCandidate({ code, fixtureSourceCodes, receiptRows, sourceDocuments }) {
  const selectedStoreMatches = sourceDocuments.map((document) => {
    const duplicate = document.duplicateItemCodes.has(code);
    const sourceRow = duplicate ? null : document.rowsByItemCode.get(code) ?? null;
    return {
      chain_code: document.chainCode,
      chain_key: document.target.chainKey,
      duplicate_item_code_in_file: duplicate,
      external_store_id: document.storeId,
      found: Boolean(sourceRow),
      item_code: sourceRow?.itemCode ?? code,
      item_name: sourceRow?.itemName ?? null,
      manufacturer_name: sourceRow?.manufacturerName ?? null,
      price: sourceRow?.price ?? null,
      price_update_date: datePart(sourceRow?.priceUpdateDate ?? null),
      quantity: sourceRow?.quantity ?? null,
      quantity_unit: sourceRow?.quantityUnit ?? null,
      source_file: document.fileName,
      source_row_ref: sourceRow
        ? `${document.fileName}#row=${sourceRow.rowNumber}&ItemCode=${sourceRow.itemCode}`
        : null,
      snapshot_date: document.snapshotDate,
      store_ref: document.target.storeRef,
      unit_price: sourceRow?.unitPrice ?? null,
    };
  });
  const codeShape = codeShapeForCode(code);
  const foundStoreCount = selectedStoreMatches.filter((match) => match.found).length;
  const duplicateStoreCount = selectedStoreMatches.filter(
    (match) => match.duplicate_item_code_in_file,
  ).length;
  const inExistingSeed = fixtureSourceCodes.has(code);
  const rejectReasons = [];

  if (!isGlobalCatalogCodeShape(codeShape)) {
    rejectReasons.push("not_global_catalog_code_shape");
  }
  if (duplicateStoreCount > 0) {
    rejectReasons.push("duplicate_item_code_in_selected_source_file");
  }
  if (foundStoreCount !== sourceDocuments.length) {
    rejectReasons.push(`selected_store_source_rows_found_${foundStoreCount}_of_${sourceDocuments.length}`);
  }

  const evidenceWarnings = buildEvidenceWarnings(selectedStoreMatches);
  let decision;
  if (inExistingSeed) {
    decision = {
      status: "already_seeded_keep_existing",
      reason: "receipt code already exists in canonical seed fixture",
    };
  } else if (rejectReasons.length === 0) {
    decision = {
      status: "accepted_for_seed_expansion",
      reason: "valid global code found once in every selected official source file",
    };
  } else {
    decision = {
      status: "rejected_or_blocked",
      reason: rejectReasons.join(";"),
    };
  }

  return {
    code,
    code_shape: codeShape,
    existing_seed_source_code: inExistingSeed,
    receipt_rows: receiptRows,
    selected_store_matches: selectedStoreMatches,
    evidence_warnings: evidenceWarnings,
    decision,
  };
}

function buildEvidenceWarnings(matches) {
  const foundMatches = matches.filter((match) => match.found);
  const quantities = new Set(
    foundMatches.map((match) => `${match.quantity ?? "null"}:${match.quantity_unit ?? "null"}`),
  );
  const names = new Set(
    foundMatches
      .map((match) => match.item_name)
      .filter((value) => typeof value === "string" && value.length > 0),
  );
  const warnings = [];

  if (quantities.size > 1) {
    warnings.push("selected_store_quantity_or_unit_mismatch");
  }
  if (names.size > 1) {
    warnings.push("selected_store_source_names_differ");
  }

  return warnings;
}

function isGlobalCatalogCodeShape(value) {
  return value === "global_ean13_shape" || value === "global_upca_shape";
}

function codeShapeForCode(code) {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "non_numeric_shape";
}

function tagValue(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "iu"));
  if (!match) return null;
  return decodeXmlEntities(match[1].trim());
}

function decodeXmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&#39;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function parsePrice(value) {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  assert(Number.isFinite(parsed) && parsed >= 0, `Invalid price value: ${value}.`);
  return Math.round(parsed * 100) / 100;
}

function parseNullableNumber(value) {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function datePart(value) {
  if (!value) return null;
  const match = String(value).match(/^\d{4}-\d{2}-\d{2}/u);
  return match ? match[0] : null;
}

function snapshotDateFromFilename(filename) {
  const match = filename.match(/-(\d{8})(?:[-_]?(\d{4,6}))?\.gz$/iu);
  assert(match, `Could not derive snapshot date from ${filename}.`);
  const value = match[1];
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function comparePriceFileNamesDesc(left, right) {
  return priceFileSortKey(right).localeCompare(priceFileSortKey(left));
}

function comparePriceFileUrlsDesc(left, right) {
  return comparePriceFileNamesDesc(priceFileNameFromUrl(left), priceFileNameFromUrl(right));
}

function priceFileSortKey(filename) {
  const match = filename.match(/-(\d{8})(?:[-_]?(\d{4,6}))?\.gz$/iu);
  if (!match) return filename;
  return `${match[1]}${match[2] ?? ""}`;
}

function priceFileNameFromUrl(value) {
  const url = new URL(value);
  return decodeURIComponent(path.basename(url.pathname));
}

function extractCsrfToken(html) {
  for (const meta of html.matchAll(/<meta\b[^>]*>/giu)) {
    const tag = meta[0];
    if (!/name=["']csrftoken["']/iu.test(tag)) continue;
    const content = tag.match(/content=["']([^"']+)["']/iu);
    if (content) return content[1];
  }
  throw new Error("Could not extract Cerberus CSRF token.");
}

function countBy(values, getKey) {
  return values.reduce((counts, value) => {
    const key = getKey(value) ?? "none";
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node web/scripts/ocr/receipt-source-cross-reference.mjs [--coverage PATH] [--network-timeout-ms N]

Reads a sanitized receipt-overlap coverage report and cross-references its parsed
codes against official/public PriceFull rows for the selected Shufersal and
Rami Levy proof stores. The output is read-only and does not write DB rows,
activate aliases, run matching, or promote OCR/live-proof gates.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
