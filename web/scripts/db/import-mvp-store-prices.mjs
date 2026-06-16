import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import pg from "pg";

const { Client } = pg;
const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_FIXTURE_PATH = path.join(REPO_ROOT, "docs/data/mvp-canonical-seed-fixture.json");
const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_APPROVAL_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-store-price-import-approval.json",
);

const PRICE_LOCK_NAMESPACE = 539062602;
const PRICE_LOCK_KEY = 3;
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const SHUFERSAL_LISTING_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2";
const RAMI_BASE_URL = "https://url.publishedprices.co.il";
const RAMI_USERNAME = "RamiLevi";

const CHAIN_CONFIGS = {
  shufersal: {
    chainKey: "shufersal",
    chainCode: "7290027600007",
    portalKind: "shufersal",
  },
  rami_levy: {
    chainKey: "rami_levy",
    chainCode: "7290058140886",
    portalKind: "rami_levy",
  },
};

function isSupportedStorePriceBarcodeKind(value) {
  return value === "global_ean13" || value === "global_upca";
}

function parseArgs(argv) {
  const options = {
    approvalPath: DEFAULT_APPROVAL_PATH,
    dryRun: false,
    fixturePath: DEFAULT_FIXTURE_PATH,
    format: "json",
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
    priceSourceDir: null,
    verifyOnly: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--") {
      continue;
    }

    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg === "--verify-only") {
      options.verifyOnly = true;
      continue;
    }

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value}`);
      }
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--approval") {
      options.approvalPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--price-source-dir") {
      options.priceSourceDir = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--network-timeout-ms") {
      const value = Number(requireNextArg(argv, index, arg));
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error(`Unsupported --network-timeout-ms value: ${argv[index + 1]}`);
      }
      options.networkTimeoutMs = value;
      index += 1;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (options.dryRun && options.verifyOnly) {
    throw new Error("Use either --dry-run or --verify-only, not both.");
  }

  return options;
}

function requireNextArg(argv, index, flag) {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP store-price import.",
    );
  }
  return url;
}

function assertDatabaseConfigured() {
  databaseUrl();
}

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) {
    return undefined;
  }

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function createClient() {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  });
}

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function loadPriceArtifacts(options) {
  const [approvalFile, fixtureFile, mappingFile] = await Promise.all([
    loadJsonWithText(options.approvalPath),
    loadJsonWithText(options.fixturePath),
    loadJsonWithText(options.mappingContractPath),
  ]);

  const artifacts = {
    approval: approvalFile.value,
    fixture: fixtureFile.value,
    fixtureSha256: sha256(fixtureFile.text),
    mappingContract: mappingFile.value,
    paths: {
      approvalPath: path.relative(REPO_ROOT, options.approvalPath),
      fixturePath: path.relative(REPO_ROOT, options.fixturePath),
      mappingContractPath: path.relative(REPO_ROOT, options.mappingContractPath),
    },
  };

  validatePriceArtifacts(artifacts);

  return artifacts;
}

function validatePriceArtifacts(artifacts) {
  const { approval, fixture, fixtureSha256, mappingContract } = artifacts;

  assert(
    approval?.artifact_kind === "mvp_store_price_import_approval",
    "Unsupported store-price approval artifact: expected mvp_store_price_import_approval.",
  );
  assert(
    approval.status === "approved_for_phase1a_store_price_import",
    `Unsupported store-price approval status: ${approval.status ?? "<missing>"}.`,
  );
  assert(
    approval.source_fixture_contract?.fixture_sha256 === fixtureSha256,
    "Store-price approval fixture checksum does not match the current fixture.",
  );
  assert(
    approval.source_portal_policy?.requires_all_selected_rows_found === true,
    "Store-price approval must require all selected rows before writing.",
  );
  assert(
    approval.target_db_policy?.destructive_reset_allowed === false,
    "Store-price approval must forbid destructive reset.",
  );
  assert(
    approval.target_db_policy?.non_destructive_idempotent_store_price_import_only === true,
    "Store-price approval must allow only non-destructive store-price imports.",
  );

  const flags = approval.capability_flags ?? {};
  assert(flags.may_connect_to_database === true, "Store-price approval must permit DB connection.");
  assert(
    flags.may_read_live_price_portals === true,
    "Store-price approval must permit reading live price portals.",
  );
  assert(
    flags.may_create_import_snapshot === true,
    "Store-price approval must permit import snapshot writes.",
  );
  assert(
    flags.may_write_store_prices === true,
    "Store-price approval must permit store price writes.",
  );
  assert(flags.may_write_chains === false, "Store-price import must not write chains.");
  assert(flags.may_write_stores === false, "Store-price import must not write stores.");
  assert(
    flags.may_write_canonical_products === false,
    "Store-price import must not write canonical products.",
  );
  assert(
    flags.may_write_source_products === false,
    "Store-price import must not write source products.",
  );
  assert(flags.may_activate_aliases === false, "Store-price import must not activate aliases.");
  assert(flags.may_match_runtime === false, "Store-price import must not enable runtime matching.");
  assert(
    flags.may_evaluate_runtime === false,
    "Store-price import must not enable evaluator readiness.",
  );
  assert(flags.may_run_ocr === false, "Store-price import must not enable OCR.");
  assert(
    flags.may_use_api_or_frontend === false,
    "Store-price import must not enable API/frontend use.",
  );
  assert(
    flags.may_promote_live_price_comparison === false,
    "Store-price import must not promote live price comparison.",
  );
  assert(flags.may_promote_live_proof === false, "Store-price import must not promote live proof.");

  assert(fixture.status === "draft_seed_fixture_not_import_ready", "Unexpected seed fixture status.");
  assert(
    mappingContract.status === "draft_mapping_not_seed_ready",
    "Unexpected mapping contract status.",
  );
  assert(Array.isArray(fixture.canonical_products), "Fixture is missing canonical products.");
  assert(Array.isArray(fixture.source_product_rows), "Fixture is missing source product rows.");
  assert(
    Array.isArray(mappingContract.chain_store_prerequisites),
    "Mapping contract is missing chain/store prerequisites.",
  );

  const expected = approval.row_counts ?? {};
  const storePriceScope = resolveStorePriceScope(approval, fixture);
  const targetFixtureRows = fixture.source_product_rows.filter((row) =>
    storePriceScope.includedCanonicalKeys.has(row.canonical_key),
  );
  assert(fixture.canonical_products.length === expected.canonical_products, "Canonical count drift.");
  assert(fixture.source_product_rows.length === expected.source_products, "Source row count drift.");
  assert(expected.store_prices === targetFixtureRows.length, "Store price target count drift.");
  assert(
    mappingContract.chain_store_prerequisites.length === expected.chains &&
      mappingContract.chain_store_prerequisites.length === expected.stores,
    "Chain/store prerequisite count drift.",
  );
  assert(expected.import_snapshots === 1, "Store-price import must create one audit snapshot.");

  const fixtureKeys = fixture.canonical_products.map((product) => product.canonical_key);
  assert(
    JSON.stringify(fixtureKeys) === JSON.stringify(approval.canonical_keys),
    "Approval canonical keys do not match fixture order.",
  );
}

function resolveStorePriceScope(approval, fixture) {
  const fixtureKeys = fixture.canonical_products.map((product) => product.canonical_key);
  const fixtureKeySet = new Set(fixtureKeys);
  const scope = approval.store_price_scope;
  const included = scope?.included_canonical_keys ?? approval.canonical_keys;
  const excluded = scope?.excluded_canonical_keys ?? [];

  assert(Array.isArray(included), "Store-price scope included canonical keys must be an array.");
  assert(Array.isArray(excluded), "Store-price scope excluded canonical keys must be an array.");

  for (const key of [...included, ...excluded]) {
    assert(fixtureKeySet.has(key), `Store-price scope references unknown canonical key: ${key}.`);
  }

  const includedSet = new Set(included);
  assert(includedSet.size === included.length, "Store-price scope includes duplicate canonical keys.");
  assert(
    new Set(excluded).size === excluded.length,
    "Store-price scope excludes duplicate canonical keys.",
  );

  for (const key of excluded) {
    assert(!includedSet.has(key), `Store-price scope both includes and excludes ${key}.`);
  }

  if (scope) {
    const excludedSourceRows = fixture.source_product_rows.filter((row) =>
      excluded.includes(row.canonical_key),
    );
    assert(
      scope.excluded_source_product_rows === excludedSourceRows.length,
      "Store-price scope excluded source-row count drift.",
    );
    assert(
      scope.target_store_price_rows === fixture.source_product_rows.filter((row) =>
        includedSet.has(row.canonical_key),
      ).length,
      "Store-price scope target row count drift.",
    );
  }

  return {
    includedCanonicalKeys: includedSet,
  };
}

function buildPricePlan(artifacts) {
  const { approval, fixture, mappingContract } = artifacts;
  const storePriceScope = resolveStorePriceScope(approval, fixture);
  const storesByRef = new Map(
    mappingContract.chain_store_prerequisites.map((store) => [store.store_ref, store]),
  );

  const targetRows = fixture.source_product_rows
    .filter((row) => storePriceScope.includedCanonicalKeys.has(row.canonical_key))
    .map((row) => {
    const store = storesByRef.get(row.store_ref);
    assert(store, `Missing store prerequisite for ${row.store_ref}.`);
    assert(
      row.identity_field_status === "accepted",
      `Source row ${row.source_item_code} is not accepted identity evidence.`,
    );
    assert(
      isSupportedStorePriceBarcodeKind(row.barcode_kind),
      `Source row ${row.source_item_code} is not an approved global barcode row.`,
    );

    return {
      canonicalKey: row.canonical_key,
      chainCode: store.chain_code,
      chainKey: row.chain_key,
      externalStoreId: store.external_store_id,
      sourceItemCode: row.source_item_code,
      sourceItemName: row.source_item_name,
      sourceRowRef: row.source_row_ref,
      storeRef: row.store_ref,
    };
  });

  const expected = approval.row_counts;
  assert(targetRows.length === expected.store_prices, "Planned store-price row count drift.");

  return {
    priceImportId: approval.price_import_id,
    storeTargets: mappingContract.chain_store_prerequisites.map((store) => ({
      chainCode: store.chain_code,
      chainKey: store.chain_key,
      externalStoreId: store.external_store_id,
      storeRef: store.store_ref,
    })),
    targetRows,
  };
}

async function collectPriceRows(plan, options) {
  const filesByStoreRef = options.priceSourceDir
    ? await readPriceFilesFromDirectory(plan, options.priceSourceDir)
    : await downloadPriceFiles(plan, options.networkTimeoutMs);
  const documents = new Map();

  for (const target of plan.storeTargets) {
    const file = filesByStoreRef.get(target.storeRef);
    assert(file, `Missing price file for ${target.storeRef}.`);
    const document = parsePriceDocument(file);
    validatePriceDocumentTarget(document, target);
    documents.set(target.storeRef, document);
  }

  const importedRows = [];
  const missingRows = [];

  for (const target of plan.targetRows) {
    const document = documents.get(target.storeRef);
    assert(
      !document.duplicateItemCodes.has(target.sourceItemCode),
      `Selected ItemCode ${target.sourceItemCode} is duplicated in ${document.fileName}.`,
    );
    const sourceRow = document.rowsByItemCode.get(target.sourceItemCode);

    if (!sourceRow) {
      missingRows.push(`${target.storeRef}:${target.sourceItemCode}`);
      continue;
    }

    assert(
      sourceRow.price !== null,
      `Selected row ${target.storeRef}:${target.sourceItemCode} is missing ItemPrice.`,
    );

    importedRows.push({
      ...target,
      itemName: sourceRow.itemName,
      manufacturerName: sourceRow.manufacturerName,
      price: sourceRow.price,
      priceUpdateDate: datePart(sourceRow.priceUpdateDate),
      quantity: sourceRow.quantity,
      quantityUnit: sourceRow.quantityUnit,
      raw: {
        source_file: document.fileName,
        source_file_url: document.downloadUrl,
        item_name: sourceRow.itemName,
        manufacturer_name: sourceRow.manufacturerName,
        price_update_value: sourceRow.priceUpdateDate,
        quantity: sourceRow.quantity,
        quantity_unit: sourceRow.quantityUnit,
        unit_of_measure: sourceRow.unitOfMeasure,
        unit_price: sourceRow.unitPrice,
      },
      snapshotDate: document.snapshotDate,
      sourceFileName: document.fileName,
      sourceFileUrl: document.downloadUrl,
      unitPrice: sourceRow.unitPrice,
    });
  }

  assert(
    missingRows.length === 0,
    `Missing selected price rows: ${missingRows.join(", ")}.`,
  );

  return {
    importedRows,
    sourceFiles: [...documents.values()].map((document) => ({
      chainCode: document.chainCode,
      duplicateItemCodeCount: document.duplicateItemCodes.size,
      fileName: document.fileName,
      itemCount: document.itemCount,
      snapshotDate: document.snapshotDate,
      storeId: document.storeId,
    })),
  };
}

async function readPriceFilesFromDirectory(plan, sourceDir) {
  const filenames = await readdir(sourceDir);
  const filesByStoreRef = new Map();

  for (const target of plan.storeTargets) {
    const candidates = filenames
      .filter((filename) => filename.endsWith(".gz"))
      .filter((filename) => filename.includes(`PriceFull${target.chainCode}`))
      .filter((filename) => filenameMatchesStore(filename, target.externalStoreId))
      .sort(comparePriceFileNamesDesc);

    assert(
      candidates.length > 0,
      `No local price file found for ${target.storeRef} in ${sourceDir}.`,
    );

    const fileName = candidates[0];
    const buffer = await readFile(path.join(sourceDir, fileName));
    filesByStoreRef.set(target.storeRef, {
      buffer,
      downloadUrl: `file://${path.join(sourceDir, fileName)}`,
      fileName,
    });
  }

  return filesByStoreRef;
}

function filenameMatchesStore(filename, externalStoreId) {
  const escaped = escapeRegExp(externalStoreId);
  return new RegExp(`-${escaped}(?:-|\\d|\\.gz)`, "u").test(filename);
}

async function downloadPriceFiles(plan, timeoutMs) {
  const filesByStoreRef = new Map();

  for (const target of plan.storeTargets) {
    const config = CHAIN_CONFIGS[target.chainKey];
    assert(config, `Unsupported chain for price import: ${target.chainKey}.`);

    const file =
      config.portalKind === "shufersal"
        ? await downloadShufersalPriceFile(target, timeoutMs)
        : await downloadRamiLevyPriceFile(target, timeoutMs);

    filesByStoreRef.set(target.storeRef, file);
  }

  return filesByStoreRef;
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

function extractCsrfToken(html) {
  for (const meta of html.matchAll(/<meta\b[^>]*>/giu)) {
    const tag = meta[0];
    if (!/name=["']csrftoken["']/iu.test(tag)) continue;
    const content = tag.match(/content=["']([^"']+)["']/iu);
    if (content) return content[1];
  }

  throw new Error("Could not extract Cerberus CSRF token.");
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

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

async function configureDatabaseSession(client) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '5min'");
}

async function acquirePriceLock(client) {
  await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
    PRICE_LOCK_NAMESPACE,
    PRICE_LOCK_KEY,
  ]);
}

async function runStorePriceImport(client, plan, artifacts, collected) {
  const resolvedRows = await resolveExistingRows(client, collected.importedRows);
  const snapshotId = await upsertImportSnapshot(client, plan, artifacts, collected);
  await upsertStorePrices(client, resolvedRows, snapshotId);
  return verifyStorePriceImport(client, plan, artifacts);
}

async function resolveExistingRows(client, importedRows) {
  const resolved = [];

  for (const row of importedRows) {
    const result = await client.query(
      `
        SELECT
          stores.id AS store_id,
          sp.id AS source_product_id,
          pa.canonical_product_id
        FROM source_products sp
        JOIN chains ON chains.id = sp.chain_id
        JOIN stores
          ON stores.chain_id = chains.id
         AND stores.raw->>'store_ref' = $3
        JOIN product_aliases pa
          ON pa.normalized_alias = sp.source_item_code
         AND pa.alias_type = 'barcode'
         AND pa.alias_creation_method = 'barcode_global'
         AND pa.active = false
         AND pa.source_product_id IS NULL
         AND pa.reasons->>'seed_policy' = $4
        WHERE chains.chain_code = $1
          AND sp.source_item_code = $2
          AND sp.raw->>'store_ref' = $3
      `,
      [row.chainCode, row.sourceItemCode, row.storeRef, SEED_ALIAS_POLICY],
    );

    assert(
      result.rowCount === 1,
      `Expected one seeded source/canonical/store row for ${row.storeRef}:${row.sourceItemCode}; found ${result.rowCount}.`,
    );

    resolved.push({
      ...row,
      canonicalProductId: result.rows[0].canonical_product_id,
      sourceProductId: result.rows[0].source_product_id,
      storeId: result.rows[0].store_id,
    });
  }

  return resolved;
}

async function upsertImportSnapshot(client, plan, artifacts, collected) {
  const sourceMetadata = {
    approval_artifact: artifacts.paths.approvalPath,
    fixture_artifact: artifacts.paths.fixturePath,
    fixture_sha256: artifacts.fixtureSha256,
    mapping_contract_artifact: artifacts.paths.mappingContractPath,
    price_import_id: plan.priceImportId,
    source_files: collected.sourceFiles,
  };
  const rowCounts = {
    selected_source_products: plan.targetRows.length,
    source_files: collected.sourceFiles.length,
    store_prices: collected.importedRows.length,
  };
  const snapshotDate = maxDate(collected.sourceFiles.map((file) => file.snapshotDate));
  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'price_import_id' = $1
      ORDER BY id ASC
    `,
    [plan.priceImportId],
  );

  assert(existing.rowCount <= 1, `Duplicate import snapshot found for ${plan.priceImportId}.`);

  if (existing.rowCount === 0) {
    const inserted = await client.query(
      `
        INSERT INTO import_snapshots
          (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
        VALUES ('portal', $1, now(), 'completed', $2, $3::jsonb, $4::jsonb, $5::jsonb)
        RETURNING id
      `,
      [
        snapshotDate,
        plan.storeTargets.map((target) => target.chainKey),
        JSON.stringify(rowCounts),
        JSON.stringify(artifacts.approval.post_import_blockers),
        JSON.stringify(sourceMetadata),
      ],
    );

    return inserted.rows[0].id;
  }

  const id = existing.rows[0].id;
  await client.query(
    `
      UPDATE import_snapshots
      SET
        snapshot_date = $1,
        completed_at = now(),
        status = 'completed',
        chains = $2,
        row_counts = $3::jsonb,
        warnings = $4::jsonb,
        source_metadata = $5::jsonb
      WHERE id = $6
    `,
    [
      snapshotDate,
      plan.storeTargets.map((target) => target.chainKey),
      JSON.stringify(rowCounts),
      JSON.stringify(artifacts.approval.post_import_blockers),
      JSON.stringify(sourceMetadata),
      id,
    ],
  );

  return id;
}

async function upsertStorePrices(client, rows, snapshotId) {
  for (const row of rows) {
    await client.query(
      `
        INSERT INTO store_prices
          (
            store_id,
            source_product_id,
            canonical_product_id,
            import_snapshot_id,
            price,
            unit_price,
            price_update_date,
            snapshot_date,
            source
          )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'portal')
        ON CONFLICT (store_id, source_product_id, snapshot_date) DO UPDATE SET
          canonical_product_id = EXCLUDED.canonical_product_id,
          import_snapshot_id = EXCLUDED.import_snapshot_id,
          price = EXCLUDED.price,
          unit_price = EXCLUDED.unit_price,
          price_update_date = EXCLUDED.price_update_date,
          source = 'portal',
          imported_at = now()
      `,
      [
        row.storeId,
        row.sourceProductId,
        row.canonicalProductId,
        snapshotId,
        row.price,
        row.unitPrice,
        row.priceUpdateDate,
        row.snapshotDate,
      ],
    );
  }
}

async function verifyStorePriceImport(client, plan, artifacts) {
  const verifiedRows = [];
  const missingRows = [];

  for (const target of plan.targetRows) {
    const result = await client.query(
      `
        SELECT
          store_prices.snapshot_date::text,
          store_prices.price::text,
          store_prices.unit_price::text,
          store_prices.price_update_date::text,
          stores.raw->>'store_ref' AS store_ref,
          chains.chain_code,
          sp.source_item_code,
          cp.canonical_name
        FROM source_products sp
        JOIN chains ON chains.id = sp.chain_id
        JOIN stores
          ON stores.chain_id = chains.id
         AND stores.raw->>'store_ref' = $3
        JOIN product_aliases pa
          ON pa.normalized_alias = sp.source_item_code
         AND pa.alias_type = 'barcode'
         AND pa.alias_creation_method = 'barcode_global'
         AND pa.active = false
         AND pa.source_product_id IS NULL
         AND pa.reasons->>'seed_policy' = $4
        JOIN canonical_products cp ON cp.id = pa.canonical_product_id
        LEFT JOIN LATERAL (
          SELECT *
          FROM store_prices
          WHERE store_prices.source_product_id = sp.id
            AND store_prices.store_id = stores.id
          ORDER BY store_prices.snapshot_date DESC, store_prices.imported_at DESC
          LIMIT 1
        ) store_prices ON true
        WHERE chains.chain_code = $1
          AND sp.source_item_code = $2
          AND sp.raw->>'store_ref' = $3
      `,
      [target.chainCode, target.sourceItemCode, target.storeRef, SEED_ALIAS_POLICY],
    );

    assert(
      result.rowCount === 1,
      `Expected one seeded source row during verification for ${target.storeRef}:${target.sourceItemCode}.`,
    );

    const row = result.rows[0];
    if (row.price === null) {
      missingRows.push(`${target.storeRef}:${target.sourceItemCode}`);
      continue;
    }
    verifiedRows.push(row);
  }

  const activeAliases = await client.query(
    `
      SELECT count(*)::int AS count
      FROM product_aliases
      WHERE alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
        AND reasons->>'seed_policy' = $1
        AND active = true
    `,
    [SEED_ALIAS_POLICY],
  );
  const snapshots = await client.query(
    `
      SELECT count(*)::int AS count
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'price_import_id' = $1
    `,
    [plan.priceImportId],
  );

  const counts = {
    active_product_aliases_for_seed_barcodes: activeAliases.rows[0].count,
    import_snapshots: snapshots.rows[0].count,
    missing_store_prices: missingRows.length,
    selected_source_products: plan.targetRows.length,
    store_prices: verifiedRows.length,
  };

  assert(counts.import_snapshots === 1, "Expected one store-price import snapshot.");
  assert(
    counts.active_product_aliases_for_seed_barcodes === 0,
    "Store-price import must not activate seed aliases.",
  );
  assert(
    counts.store_prices === artifacts.approval.row_counts.store_prices,
    `Expected ${artifacts.approval.row_counts.store_prices} selected store prices; found ${counts.store_prices}.`,
  );
  assert(missingRows.length === 0, `Missing selected store price rows: ${missingRows.join(", ")}.`);

  return {
    counts,
    latestSnapshotDates: [...new Set(verifiedRows.map((row) => row.snapshot_date))].sort(),
    missingRows,
    sampleRows: verifiedRows.slice(0, 5).map((row) => ({
      canonicalName: row.canonical_name,
      chainCode: row.chain_code,
      price: Number(row.price),
      snapshotDate: row.snapshot_date,
      sourceItemCode: row.source_item_code,
      storeRef: row.store_ref,
    })),
  };
}

function buildDryRunDatabaseCounts(collected, plan) {
  return {
    active_product_aliases_for_seed_barcodes: 0,
    import_snapshots: 1,
    missing_store_prices: 0,
    selected_source_products: plan.targetRows.length,
    source_files: collected.sourceFiles.length,
    store_prices: collected.importedRows.length,
  };
}

function plannedCounts(plan) {
  return {
    import_snapshots: 1,
    selected_source_products: plan.targetRows.length,
    source_files: plan.storeTargets.length,
    store_prices: plan.targetRows.length,
  };
}

function buildResult({ artifacts, collected, databaseCounts, mode, plan }) {
  return {
    artifactKind: "mvp_store_price_import_result",
    artifactVersion: "1.0",
    mode,
    status:
      mode === "dry-run"
        ? "dry_run_valid"
        : mode === "verify-only"
          ? "store_price_import_verified"
          : "store_price_import_completed",
    approvalArtifact: artifacts.paths.approvalPath,
    fixtureArtifact: artifacts.paths.fixturePath,
    fixtureSha256: artifacts.fixtureSha256,
    mappingContractArtifact: artifacts.paths.mappingContractPath,
    plannedCounts: plannedCounts(plan),
    sourceFiles: collected?.sourceFiles ?? [],
    databaseCounts,
    capabilityFlags: {
      activeAliasesPromoted: false,
      apiFrontendEnabled: false,
      evaluatorReady: false,
      livePriceComparisonReady: false,
      liveProofReady: false,
      ocrEnabled: false,
      runtimeMatchingEnabled: false,
      storePricesAvailable:
        (databaseCounts?.store_prices ?? collected?.importedRows?.length ?? 0) ===
        artifacts.approval.row_counts.store_prices,
      storePricesWritten: mode === "write",
    },
    postImportBlockers: artifacts.approval.post_import_blockers,
  };
}

function maxDate(values) {
  return values.sort().at(-1);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const artifacts = await loadPriceArtifacts(options);
  const plan = buildPricePlan(artifacts);

  if (!options.dryRun && !options.verifyOnly) {
    assertDatabaseConfigured();
  }

  if (options.verifyOnly) {
    const client = createClient();
    await client.connect();
    try {
      await configureDatabaseSession(client);
      const verification = await verifyStorePriceImport(client, plan, artifacts);
      process.stdout.write(
        `${JSON.stringify(buildResult({
          artifacts,
          collected: { sourceFiles: [] },
          databaseCounts: verification.counts,
          mode: "verify-only",
          plan,
        }), null, 2)}\n`,
      );
      return;
    } finally {
      await client.end();
    }
  }

  const collected = await collectPriceRows(plan, options);

  if (options.dryRun) {
    process.stdout.write(
      `${JSON.stringify(buildResult({
        artifacts,
        collected,
        databaseCounts: buildDryRunDatabaseCounts(collected, plan),
        mode: "dry-run",
        plan,
      }), null, 2)}\n`,
    );
    return;
  }

  const client = createClient();
  await client.connect();

  try {
    await configureDatabaseSession(client);
    await client.query("BEGIN");
    try {
      await acquirePriceLock(client);
      const databaseCounts = await runStorePriceImport(client, plan, artifacts, collected);
      await client.query("COMMIT");
      process.stdout.write(
        `${JSON.stringify(buildResult({
          artifacts,
          collected,
          databaseCounts: databaseCounts.counts,
          mode: "write",
          plan,
        }), null, 2)}\n`,
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    await client.end();
  }
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
