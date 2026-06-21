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

const DEFAULT_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-overlap-coverage-2026-06-17.json",
);
const DEFAULT_SOURCE_IMPORT_READINESS_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-import-readiness-2026-06-17.json",
);
const DEFAULT_FIXTURE_PATH = path.join(REPO_ROOT, "docs/data/mvp-canonical-seed-fixture.json");
const DEFAULT_MAX_FILES_PER_CHAIN = 12;
const DEFAULT_SHUFERSAL_PAGES = 3;
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;
const SHUFERSAL_LISTING_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2";
const RAMI_BASE_URL = "https://url.publishedprices.co.il";
const RAMI_USERNAME = "RamiLevi";

const CHAIN_CONFIGS = {
  shufersal: {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    portalKind: "shufersal",
  },
  rami_levy: {
    chainCode: "7290058140886",
    chainKey: "rami_levy",
    portalKind: "rami_levy",
  },
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [coverage, sourceImportReadiness, fixture] = await Promise.all([
    loadJson(options.coveragePath),
    loadJson(options.sourceImportReadinessPath),
    loadJson(options.fixturePath),
  ]);
  const fixtureSourceCodes = collectFixtureSourceCodes(fixture);
  const receiptRowsByCode = collectReceiptRowsByCode(coverage);
  const readinessByCode = collectReadinessByCode(sourceImportReadiness);
  const candidateCodes = collectCandidateCodes(receiptRowsByCode);
  const sourceDocuments = options.officialSourceEvidencePath
    ? parseSourceEvidenceFixture(await loadJson(options.officialSourceEvidencePath))
    : await downloadBroaderSourceDocuments({
        maxFilesPerChain: options.maxFilesPerChain,
        networkTimeoutMs: options.networkTimeoutMs,
        shufersalPages: options.shufersalPages,
      });
  const report = buildReport({
    candidateCodes,
    coverage,
    coveragePath: options.coveragePath,
    fixture,
    fixturePath: options.fixturePath,
    fixtureSourceCodes,
    officialSourceEvidencePath: options.officialSourceEvidencePath,
    readinessByCode,
    receiptRowsByCode,
    sourceDocuments,
    sourceImportReadiness,
    sourceImportReadinessPath: options.sourceImportReadinessPath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    coveragePath: DEFAULT_COVERAGE_PATH,
    fixturePath: DEFAULT_FIXTURE_PATH,
    maxFilesPerChain: DEFAULT_MAX_FILES_PER_CHAIN,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
    officialSourceEvidencePath: null,
    shufersalPages: DEFAULT_SHUFERSAL_PAGES,
    sourceImportReadinessPath: DEFAULT_SOURCE_IMPORT_READINESS_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--coverage") {
      options.coveragePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--source-import-readiness") {
      options.sourceImportReadinessPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--official-source-evidence") {
      options.officialSourceEvidencePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--max-files-per-chain") {
      options.maxFilesPerChain = parsePositiveInteger(requireNextArg(args, index, arg), arg);
      index += 1;
      continue;
    }

    if (arg === "--shufersal-pages") {
      options.shufersalPages = parsePositiveInteger(requireNextArg(args, index, arg), arg);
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

function collectFixtureSourceCodes(fixture) {
  return new Set(
    (fixture.source_product_rows ?? [])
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
        code_shape: row.code_shape ?? codeShape(row.code),
        line_total: row.line_total ?? null,
        receipt_line_total: row.receipt_line_total ?? row.line_total ?? null,
        receipt_quantity: row.receipt_quantity ?? null,
        receipt_unit_price: row.receipt_unit_price ?? null,
        name: row.name ?? null,
        matched_seed_source: row.matched_seed_source === true,
        unmatched_reason: row.unmatched_reason ?? null,
      });
      rowsByCode.set(row.code, rows);
    }
  }
  return rowsByCode;
}

function collectReadinessByCode(sourceImportReadiness) {
  assert(
    sourceImportReadiness?.artifact === "receipt_source_import_readiness_report",
    "Source import readiness input must be receipt_source_import_readiness_report.",
  );
  return new Map(
    (sourceImportReadiness.candidates ?? [])
      .filter((candidate) => typeof candidate?.code === "string")
      .map((candidate) => [candidate.code, candidate]),
  );
}

function collectCandidateCodes(receiptRowsByCode) {
  return [...receiptRowsByCode.keys()].sort((left, right) => left.localeCompare(right));
}

async function downloadBroaderSourceDocuments({
  maxFilesPerChain,
  networkTimeoutMs,
  shufersalPages,
}) {
  const [shufersalFiles, ramiLevyFiles] = await Promise.all([
    downloadShufersalSampleFiles({ maxFilesPerChain, networkTimeoutMs, shufersalPages }),
    downloadRamiLevySampleFiles({ maxFilesPerChain, networkTimeoutMs }),
  ]);
  return [...shufersalFiles, ...ramiLevyFiles].map(parsePriceDocument);
}

async function downloadShufersalSampleFiles({
  maxFilesPerChain,
  networkTimeoutMs,
  shufersalPages,
}) {
  const urlsByFileName = new Map();
  for (let page = 1; page <= shufersalPages; page += 1) {
    const listing = await fetchText(`${SHUFERSAL_LISTING_URL}&page=${page}`, {}, networkTimeoutMs);
    for (const match of listing.matchAll(/href=["']([^"']*PriceFull[^"']+?\.gz[^"']*)["']/giu)) {
      const href = decodeHtmlEntities(match[1]);
      if (!href.includes(`PriceFull${CHAIN_CONFIGS.shufersal.chainCode}`)) continue;
      const url = new URL(href, "https://prices.shufersal.co.il/").toString();
      urlsByFileName.set(priceFileNameFromUrl(url), url);
    }
  }

  const urls = [...urlsByFileName.entries()]
    .sort(([left], [right]) => comparePriceFileNamesDesc(left, right))
    .slice(0, maxFilesPerChain)
    .map(([, url]) => url);

  assert(urls.length > 0, "No broader Shufersal PriceFull files found.");

  const files = [];
  for (const url of urls) {
    files.push({
      buffer: await fetchBuffer(url, {}, networkTimeoutMs),
      chainKey: CHAIN_CONFIGS.shufersal.chainKey,
      downloadUrl: url,
      fileName: priceFileNameFromUrl(url),
      portalKind: CHAIN_CONFIGS.shufersal.portalKind,
    });
  }
  return files;
}

async function downloadRamiLevySampleFiles({ maxFilesPerChain, networkTimeoutMs }) {
  const tempDir = await mkdtemp(path.join(tmpdir(), "rami-levy-broader-cookies-"));
  const cookiePath = path.join(tempDir, "cookies.txt");

  try {
    await writeFile(cookiePath, "", "utf8");
    const cookieArgs = ["--cookie", cookiePath, "--cookie-jar", cookiePath];
    const loginPage = (
      await curlBuffer(`${RAMI_BASE_URL}/login`, cookieArgs, networkTimeoutMs)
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
      networkTimeoutMs,
    );

    const filePage = (
      await curlBuffer(`${RAMI_BASE_URL}/file`, cookieArgs, networkTimeoutMs)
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
          `iDisplayLength=${Math.max(maxFilesPerChain * 3, 50)}`,
          "--data-urlencode",
          "iDisplayStart=0",
          "--data-urlencode",
          "iSortingCols=0",
          "--data-urlencode",
          "sEcho=1",
          "--data-urlencode",
          `sSearch=PriceFull${CHAIN_CONFIGS.rami_levy.chainCode}`,
        ],
        networkTimeoutMs,
      )
    ).toString("utf8");
    const listingJson = JSON.parse(listing);
    const fileNames = (listingJson.aaData ?? [])
      .map((row) => row?.name ?? row?.[0])
      .filter((name) => typeof name === "string")
      .filter((name) => name.includes(`PriceFull${CHAIN_CONFIGS.rami_levy.chainCode}`))
      .filter((name) => name.endsWith(".gz"))
      .sort(comparePriceFileNamesDesc)
      .slice(0, maxFilesPerChain);

    assert(fileNames.length > 0, "No broader Rami Levy PriceFull files found.");

    const files = [];
    for (const fileName of fileNames) {
      const downloadUrl = `${RAMI_BASE_URL}/file/d/${encodeURIComponent(fileName)}?dm=0`;
      files.push({
        buffer: await curlBuffer(
          downloadUrl,
          [...cookieArgs, "--referer", `${RAMI_BASE_URL}/file`],
          networkTimeoutMs,
        ),
        chainKey: CHAIN_CONFIGS.rami_levy.chainKey,
        downloadUrl,
        fileName,
        portalKind: CHAIN_CONFIGS.rami_levy.portalKind,
      });
    }
    return files;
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
        maxBuffer: 30 * 1024 * 1024,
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

function parseSourceEvidenceFixture(fixture) {
  assert(
    Array.isArray(fixture?.source_files),
    "Official source evidence fixture must include source_files[].",
  );
  return fixture.source_files.map((file) => {
    const chainKey = file.chain_key ?? chainKeyFromChainCode(file.chain_code);
    const rowsByItemCode = new Map();
    const duplicateItemCodes = new Set();
    const rows = Array.isArray(file.rows) ? file.rows : [];
    rows.forEach((row, index) => {
      const itemCode = String(row.item_code ?? row.itemCode ?? "");
      if (!itemCode) return;
      if (rowsByItemCode.has(itemCode)) {
        duplicateItemCodes.add(itemCode);
        return;
      }
      rowsByItemCode.set(itemCode, {
        itemCode,
        itemName: row.item_name ?? row.itemName ?? null,
        manufacturerName: row.manufacturer_name ?? row.manufacturerName ?? null,
        price: parsePrice(row.price ?? null),
        priceUpdateDate: row.price_update_date ?? row.priceUpdateDate ?? null,
        quantity: parseNullableNumber(row.quantity ?? null),
        quantityUnit: row.quantity_unit ?? row.quantityUnit ?? null,
        rowNumber: row.row_number ?? index + 1,
        unitOfMeasure: row.unit_of_measure ?? row.unitOfMeasure ?? null,
        unitPrice: parsePrice(row.unit_price ?? row.unitPrice ?? null),
      });
    });
    return {
      chainCode: file.chain_code,
      chainKey,
      downloadUrl: null,
      duplicateItemCodes,
      fileName: file.file_name ?? `${chainKey}-fixture.xml.gz`,
      itemCount: file.item_count ?? rows.length,
      rowsByItemCode,
      snapshotDate: file.snapshot_date ?? null,
      storeId: String(file.external_store_id ?? file.store_id ?? "fixture-store"),
    };
  });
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
      rowNumber: itemCount,
      unitOfMeasure: tagValue(block, "UnitOfMeasure"),
      unitPrice: parsePrice(tagValue(block, "UnitOfMeasurePrice")),
    });
  }

  assert(chainCode, `Missing chain code in ${file.fileName}.`);
  assert(storeId, `Missing store id in ${file.fileName}.`);

  return {
    chainCode,
    chainKey: file.chainKey ?? chainKeyFromChainCode(chainCode),
    downloadUrl: file.downloadUrl,
    duplicateItemCodes,
    fileName: file.fileName,
    itemCount,
    rowsByItemCode,
    snapshotDate: snapshotDateFromFilename(file.fileName),
    storeId,
  };
}

function buildReport({
  candidateCodes,
  coverage,
  coveragePath,
  fixture,
  fixturePath,
  fixtureSourceCodes,
  officialSourceEvidencePath,
  readinessByCode,
  receiptRowsByCode,
  sourceDocuments,
  sourceImportReadiness,
  sourceImportReadinessPath,
}) {
  const candidates = candidateCodes.map((code) =>
    buildCandidate({
      code,
      fixtureSourceCodes,
      readinessByCode,
      receiptRows: receiptRowsByCode.get(code) ?? [],
      sourceDocuments,
    }),
  );
  const decisionCounts = countBy(candidates, (candidate) => candidate.decision.status);
  const strictImportCandidates = candidates.filter(
    (candidate) => candidate.decision.status === "strict_import_review_candidate",
  );
  const sourceIdentityOnlyCandidates = candidates.filter(
    (candidate) =>
      candidate.decision.status ===
      "source_identity_candidate_only_missing_selected_store_price_proof",
  );

  return {
    artifact: "broader_source_evidence_inspection_report",
    artifact_version: "1.0",
    status:
      strictImportCandidates.length > 0
        ? "blocked_strict_import_review_candidates_found"
        : "blocked_no_strict_import_candidates",
    generated_at: new Date().toISOString(),
    input_refs: {
      coverage_ref: repoRelativeOrSanitized(coveragePath),
      fixture_ref: repoRelativeOrSanitized(fixturePath),
      official_source_evidence_ref: officialSourceEvidencePath
        ? repoRelativeOrSanitized(officialSourceEvidencePath)
        : "live_official_pricefull_sample",
      source_import_readiness_ref: repoRelativeOrSanitized(sourceImportReadinessPath),
    },
    scope: {
      broader_source_rows_are_evidence_only: true,
      selected_proof_store_price_proof_required_for_import: true,
      manual_code_or_product_entry_used: false,
      official_source_files_inspected: true,
      candidate_codes_from_receipt_ocr_parser_only: true,
    },
    source_file_summary: buildSourceFileSummary(sourceDocuments),
    input_summary: {
      images_uploaded: coverage.images_uploaded ?? null,
      parsed_rows: [...receiptRowsByCode.values()].reduce((sum, rows) => sum + rows.length, 0),
      unique_parsed_codes: receiptRowsByCode.size,
      current_seed_canonical_products: fixture.canonical_products?.length ?? null,
      current_seed_source_rows: fixture.source_product_rows?.length ?? null,
      selected_store_readiness_status: sourceImportReadiness.status ?? "unknown",
      selected_store_new_import_candidate_count:
        sourceImportReadiness.new_import_candidate_count ?? null,
    },
    decision_counts: decisionCounts,
    strict_import_candidate_count: strictImportCandidates.length,
    strict_import_candidate_codes: strictImportCandidates.map((candidate) => candidate.code),
    source_identity_candidate_only_count: sourceIdentityOnlyCandidates.length,
    source_identity_candidate_only_codes: sourceIdentityOnlyCandidates.map(
      (candidate) => candidate.code,
    ),
    candidates,
    capability_flags: {
      aliasActivationAllowed: false,
      broadLiveProofAllowed: false,
      dbWritesAllowed: false,
      evaluatorPromotionAllowed: false,
      fuzzyMatchingAllowed: false,
      manualProductEntryUsed: false,
      ocrBenchmarkAccepted: false,
      sourceRowsAcceptedByThisReport: false,
      storePriceImportAllowed: false,
    },
    blockers:
      strictImportCandidates.length > 0
        ? [
            "strict_import_plan_required_before_db_writes",
            "selected_store_price_evidence_required_before_live_comparison",
            "evaluator_rerun_required_after_import",
          ]
        : [
            "no_strict_import_candidates_from_broader_official_sample",
            "selected_store_price_evidence_required_for_broader_source_matches",
            "manual_product_or_code_entry_not_allowed",
          ],
    controlled_import: {
      runnable: strictImportCandidates.length > 0,
      reason:
        strictImportCandidates.length > 0
          ? "strict candidates require a separate import slice and evaluator rerun"
          : "no strict import candidates; broader source evidence remains review-only",
    },
  };
}

function buildSourceFileSummary(sourceDocuments) {
  const byChain = {};
  for (const document of sourceDocuments) {
    const chain = (byChain[document.chainKey] ??= {
      chain_code: document.chainCode,
      file_count: 0,
      item_count: 0,
      snapshot_dates: [],
      stores: [],
    });
    chain.file_count += 1;
    chain.item_count += document.itemCount;
    if (document.snapshotDate && !chain.snapshot_dates.includes(document.snapshotDate)) {
      chain.snapshot_dates.push(document.snapshotDate);
    }
    chain.stores.push({
      external_store_id: document.storeId,
      file_name: document.fileName,
      item_count: document.itemCount,
      snapshot_date: document.snapshotDate,
    });
  }
  for (const chain of Object.values(byChain)) {
    chain.snapshot_dates.sort();
    chain.stores.sort((left, right) => left.external_store_id.localeCompare(right.external_store_id));
  }
  return byChain;
}

function buildCandidate({ code, fixtureSourceCodes, readinessByCode, receiptRows, sourceDocuments }) {
  const codeShape = codeShapeForCode(code);
  const sourceCodeVariants = sourceCodeVariantsFor(code);
  const selectedStoreReadiness = readinessByCode.get(code) ?? null;
  const broaderMatches = buildBroaderMatches(code, sourceCodeVariants, sourceDocuments);
  const foundChains = new Set(
    broaderMatches.filter((match) => match.found).map((match) => match.chain_key),
  );
  const duplicateMatches = broaderMatches.filter((match) => match.duplicate_item_code_in_file);
  const existingSeedSourceCode = fixtureSourceCodes.has(code);
  const nonProduct = receiptRows.some((row) => isNonProductReceiptRow(row));
  const sourceWarnings = buildSourceWarnings(broaderMatches);
  const decision = decideCandidate({
    codeShape,
    duplicateMatches,
    existingSeedSourceCode,
    foundChains,
    nonProduct,
    selectedStoreReadiness,
  });

  return {
    code,
    code_shape: codeShape,
    source_code_variants_searched: sourceCodeVariants,
    existing_seed_source_code: existingSeedSourceCode,
    receipt_rows: receiptRows,
    selected_store_readiness: selectedStoreReadiness
      ? {
          readiness_bucket: selectedStoreReadiness.readiness_bucket ?? "unknown",
          decision_status: selectedStoreReadiness.decision_status ?? "unknown",
          decision_reason: selectedStoreReadiness.decision_reason ?? null,
          found_selected_store_rows: selectedStoreReadiness.found_selected_store_rows ?? null,
          selected_store_rows_required: selectedStoreReadiness.selected_store_rows_required ?? null,
        }
      : null,
    broader_source_matches: broaderMatches,
    broader_source_summary: {
      chains_found: [...foundChains].sort(),
      duplicate_item_code_file_count: duplicateMatches.length,
      found_file_count: broaderMatches.filter((match) => match.found).length,
    },
    source_warnings: sourceWarnings,
    decision,
  };
}

function buildBroaderMatches(code, sourceCodeVariants, sourceDocuments) {
  return sourceDocuments.map((document) => {
    const duplicateVariant = sourceCodeVariants.find((variant) =>
      document.duplicateItemCodes.has(variant.code),
    );
    const foundVariant = duplicateVariant
      ? null
      : sourceCodeVariants.find((variant) => document.rowsByItemCode.has(variant.code)) ?? null;
    const duplicate = Boolean(duplicateVariant);
    const sourceRow = foundVariant ? document.rowsByItemCode.get(foundVariant.code) ?? null : null;
    return {
      chain_code: document.chainCode,
      chain_key: document.chainKey,
      duplicate_item_code_in_file: duplicate,
      external_store_id: document.storeId,
      found: Boolean(sourceRow),
      item_code: sourceRow?.itemCode ?? code,
      item_name: sourceRow?.itemName ?? null,
      lookup_code: foundVariant?.code ?? duplicateVariant?.code ?? code,
      lookup_variant_kind: foundVariant?.variant_kind ?? duplicateVariant?.variant_kind ?? "original",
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
      unit_price: sourceRow?.unitPrice ?? null,
    };
  });
}

function sourceCodeVariantsFor(code) {
  const variants = [
    {
      code,
      code_shape: codeShapeForCode(code),
      variant_kind: "original",
    },
  ];

  if (/^\d{12}$/u.test(code)) {
    variants.push({
      code: `0${code}`,
      code_shape: "global_ean13_shape",
      variant_kind: "ean13_with_leading_zero",
    });
  }

  if (/^0\d{12}$/u.test(code)) {
    variants.push({
      code: code.slice(1),
      code_shape: "global_upca_shape",
      variant_kind: "upca_without_leading_zero",
    });
  }

  return variants;
}

function decideCandidate({
  codeShape,
  duplicateMatches,
  existingSeedSourceCode,
  foundChains,
  nonProduct,
  selectedStoreReadiness,
}) {
  if (existingSeedSourceCode) {
    return {
      status: "already_seeded_keep_existing",
      reason: "current fixture already contains this source code",
    };
  }

  if (!isGlobalCatalogCodeShape(codeShape)) {
    return {
      status: "blocked_private_or_non_global_code",
      reason: "receipt code shape is not a global EAN-13 or UPC-A catalog code",
    };
  }

  if (nonProduct) {
    return {
      status: "blocked_non_product_or_shipping",
      reason: "receipt row appears to be a fee/shipping/non-product line",
    };
  }

  if (duplicateMatches.length > 0) {
    return {
      status: "blocked_duplicate_source_code_in_official_file",
      reason: "broader official sample has duplicate item code rows in at least one file",
    };
  }

  if (foundChains.size === 0) {
    return {
      status: "blocked_not_found_in_broader_sample",
      reason: "code was not found in the bounded broader official source sample",
    };
  }

  if (foundChains.size === 1) {
    return {
      status: "blocked_one_chain_only_broader_sample",
      reason: "code was found in only one chain in the broader official source sample",
    };
  }

  if (selectedStoreReadiness?.readiness_bucket === "ready_for_strict_seed_import_review") {
    return {
      status: "strict_import_review_candidate",
      reason:
        "broader sample found both chains and selected-store readiness already has strict import evidence",
    };
  }

  return {
    status: "source_identity_candidate_only_missing_selected_store_price_proof",
    reason:
      "broader sample found both chains, but selected proof-store price/source evidence is still missing or blocked",
  };
}

function buildSourceWarnings(matches) {
  const foundMatches = matches.filter((match) => match.found);
  const names = new Set(
    foundMatches
      .map((match) => normalizeHebrewLite(match.item_name ?? ""))
      .filter((value) => value.length > 0),
  );
  const quantities = new Set(
    foundMatches.map((match) => `${match.quantity ?? "null"}:${match.quantity_unit ?? "null"}`),
  );
  const warnings = [];
  if (names.size > 1) warnings.push("broader_source_names_differ");
  if (quantities.size > 1) warnings.push("broader_source_quantity_or_unit_mismatch");
  return warnings;
}

function isNonProductReceiptRow(row) {
  const name = normalizeHebrewLite(row?.name ?? "");
  return name.includes("דמי משלוח") || name.includes("משלוח");
}

function normalizeHebrewLite(value) {
  return String(value)
    .replace(/[^\p{L}\p{N}\s%]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function chainKeyFromChainCode(chainCode) {
  for (const config of Object.values(CHAIN_CONFIGS)) {
    if (config.chainCode === chainCode) return config.chainKey;
  }
  return "unknown";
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

function codeShape(code) {
  return codeShapeForCode(code);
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
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  assert(Number.isFinite(parsed) && parsed >= 0, `Invalid price value: ${value}.`);
  return Math.round(parsed * 100) / 100;
}

function parseNullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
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

function repoRelativeOrSanitized(filePath) {
  if (!filePath) return null;
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp() {
  console.log(`Usage: pnpm --dir web ocr:broader-source-evidence [options]

Builds a read-only broader official source evidence report for receipt-visible
codes. Broader source rows are evidence-only; this command does not write the
database, import source rows or prices, activate aliases, enable fuzzy matching,
accept OCR benchmark output, or promote live proof.

Options:
  --coverage FILE
  --source-import-readiness FILE
  --fixture FILE
  --official-source-evidence FILE   Use deterministic source_files[] JSON instead of network
  --max-files-per-chain N           Live network sample size per chain
  --shufersal-pages N               Number of Shufersal listing pages to inspect
  --network-timeout-ms N`);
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
