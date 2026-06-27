import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deflateRawSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/stage-official-catalog.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("official catalog staging CLI", () => {
  it("builds a read-only staging report with normalized rows, warnings, and blocked capabilities", () => {
    const tempRoot = createTempRoot();
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "shufersal",
          chain_code: "7290027600007",
          external_store_id: "179",
          file_name: "PriceFull7290027600007-007-179-20260618-030000.gz",
          snapshot_date: "2026-06-18",
          rows: [
            {
              item_code: "7290119373048",
              item_name: "חלב, תנובה 3%",
              price: "8.90",
              price_update_date: "2026-06-18 03:00:00",
              quantity: "1",
              quantity_unit: "יחידה",
            },
            {
              item_code: "884912129512",
              item_name: "דגני בוקר קוקו פבלס 311 גרם",
              price: 21.9,
              price_update_date: "20260618",
              quantity: "0",
            },
            {
              item_code: "2000000000008",
              item_name: "עגבניה במשקל",
              price: 4.8,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "12345",
              item_name: "קוד פרטי",
              price: 5.5,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "7290119373049",
              item_name: "ברקוד שגוי",
              price: 7.1,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "7290119373048",
              item_name: "חלב כפול",
              price: 8.95,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "7290000000001",
              item_name: "מחיר לא תקין",
              price: "not-a-price",
              price_update_date: "2026-06-18",
            },
            {
              item_code: "77777",
              item_name: "תאריך לא תקין",
              price: 3.5,
              price_update_date: "18/06/2026",
            },
          ],
        },
      ],
    });

    const result = runScript(["--official-source-evidence", officialSourceEvidencePath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "official_catalog_staging_report",
      mode: "read-only",
      status: "read_only_valid",
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        productAliasesWritten: false,
        sourceProductsWritten: false,
        sourceTruthWritesAllowed: false,
        stagingRowsWritten: false,
        storePricesWritten: false,
      },
      counts: {
        duplicate_rows: 1,
        duplicate_conflicting_identity_preserved: 1,
        source_files: 1,
        source_rows_seen: 8,
        staging_rows: 6,
        warnings: 4,
        code_kind_counts: {
          chain_private: 1,
          global_ean13: 2,
          global_upca: 1,
          invalid: 1,
          weighted_internal: 1,
        },
      },
    });
    expect(report.stagingRows[0]).toMatchObject({
      item_code: "7290119373048",
      item_name: "חלב, תנובה 3%",
      normalized_name: "חלב תנובה 3%",
      source_row_ref:
        "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290119373048",
    });
    expect(report.stagingRows.find((row: { item_code: string }) => row.item_code === "884912129512")).toMatchObject({
      item_code: "884912129512",
      quantity_value: null,
    });
    expect(report.warnings.map((warning: { reason: string }) => warning.reason)).toEqual(expect.arrayContaining([
      "invalid_quantity_value:0",
      "duplicate_chain_store_item_source_snapshot",
      "invalid_item_price:not-a-price",
      "invalid_price_update_date:18/06/2026",
    ]));
    expect(report.warnings).toHaveLength(4);
  });

  it("parses local PriceFull gzip files into staging-shaped rows without database access", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    rmSync(sourceDir, { force: true, recursive: true });
    mkdirSourceDir(sourceDir);
    writeFileSync(
      path.join(sourceDir, "PriceFull7290027600007-007-179-20260618-030000.gz"),
      gzipSync(
        buildPriceFullXml({
          chainCode: "7290027600007",
          itemCode: "7290119373048",
          itemName: "דגני בוקר",
          price: "12.30",
          storeId: "179",
        }),
      ),
    );

    const result = runScript(["--price-source-dir", sourceDir]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      inputRefs: {
        input_type: "price_source_dir",
      },
      counts: {
        source_files: 1,
        source_rows_seen: 1,
        staging_rows: 1,
      },
    });
    expect(report.stagingRows[0]).toMatchObject({
      chain_key: "shufersal",
      item_code: "7290119373048",
      item_price: 12.3,
      store_code: "179",
    });
  });

  it("preserves Osher Ad SubChainID metadata from local PriceFull gzip files", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    rmSync(sourceDir, { force: true, recursive: true });
    mkdirSourceDir(sourceDir);
    writeFileSync(
      path.join(sourceDir, "PriceFull7290103152017-001-001-20260627-140501.gz"),
      gzipSync(
        buildPriceFullXml({
          chainCode: "7290103152017",
          itemCode: "7290119373048",
          itemName: "חלב תנובה",
          price: "8.90",
          storeId: "001",
          subChainId: "001",
        }),
      ),
    );

    const result = runScript(["--price-source-dir", sourceDir]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.sourceFiles[0]).toMatchObject({
      chain_key: "osher_ad",
      external_store_id: "001",
      source_file: "PriceFull7290103152017-001-001-20260627-140501.gz",
      sub_chain_id: "001",
    });
    expect(report.stagingRows[0]).toMatchObject({
      chain_key: "osher_ad",
      item_code: "7290119373048",
      raw: {
        sub_chain_id: "001",
      },
      store_code: "001",
      sub_chain_id: "001",
    });
  });

  it("can emit a compact summary report without embedding every staging row", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    rmSync(sourceDir, { force: true, recursive: true });
    mkdirSourceDir(sourceDir);
    writeFileSync(
      path.join(sourceDir, "PriceFull7290027600007-007-179-20260618-030000.gz"),
      gzipSync(
        buildPriceFullXml({
          chainCode: "7290027600007",
          itemCode: "7290119373048",
          itemName: "דגני בוקר",
          price: "12.30",
          storeId: "179",
        }),
      ),
    );

    const result = runScript(["--price-source-dir", sourceDir, "--report-detail", "summary"]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).not.toHaveProperty("stagingRows");
    expect(report).not.toHaveProperty("warnings");
    expect(report).toMatchObject({
      reportDetail: "summary",
      stagingRowsOmitted: 1,
      stagingRowsSample: [
        {
          item_code: "7290119373048",
          item_price: 12.3,
        },
      ],
      warningsOmitted: 0,
      warningsSample: [],
    });
  });

  it("parses Rami Levy PriceFull ZIP payloads that are published with a .gz suffix", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    mkdirSourceDir(sourceDir);
    writeFileSync(
      path.join(sourceDir, "pricefull7290058140886-039-202606240531.gz"),
      zipSingleFile(
        "pricefull7290058140886-039-202606240531.xml",
        buildPriceFullXml({
          chainCode: "7290058140886",
          itemCode: "3834413",
          itemName: "טחינה",
          price: "8.90",
          storeId: "39",
        }).replace("<ItemName>טחינה</ItemName>", "<ItemNm>טחינה</ItemNm><bIsWeighted>1</bIsWeighted>"),
      ),
    );

    const result = runScript(["--price-source-dir", sourceDir]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      counts: {
        source_files: 1,
        source_rows_seen: 1,
        staging_rows: 1,
      },
    });
    expect(report.counts.code_kind_counts.weighted_internal).toBe(1);
    expect(report.stagingRows[0]).toMatchObject({
      chain_key: "rami_levy",
      item_code: "3834413",
      store_code: "039",
    });
  });

  it("selects the latest Rami Levy PriceFull per store from a portal listing fixture", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "portal-source");
    const downloadDir = path.join(tempRoot, "downloads");
    mkdirSourceDir(sourceDir);
    mkdirSourceDir(downloadDir);
    const olderStore055 = "PriceFull7290058140886-055-202606181200.gz";
    const latestStore055 = "PriceFull7290058140886-055-202606181800.gz";
    const latestStore001 = "PriceFull7290058140886-001-202606181800.gz";
    writePriceFile(sourceDir, olderStore055, {
      chainCode: "7290058140886",
      itemCode: "3834413",
      itemName: "ישן",
      price: "9.90",
      storeId: "055",
    });
    writePriceFile(sourceDir, latestStore055, {
      chainCode: "7290058140886",
      itemCode: "3834413",
      itemName: "טחינה",
      price: "8.90",
      storeId: "055",
    });
    writePriceFile(sourceDir, latestStore001, {
      chainCode: "7290058140886",
      itemCode: "7290012345678",
      itemName: "חלב",
      price: "6.90",
      storeId: "001",
    });
    const listingPath = writeJson(tempRoot, "rami-listing.json", {
      files: [
        portalFixtureFile(sourceDir, olderStore055, "2026-06-18T12:00:00Z"),
        portalFixtureFile(sourceDir, latestStore055, "2026-06-18T18:00:00Z"),
        portalFixtureFile(sourceDir, latestStore001, "2026-06-18T18:00:00Z"),
        portalFixtureFile(sourceDir, "PromoFull7290058140886-055-202606181800.gz", "2026-06-18T18:00:00Z"),
      ],
    });
    const manifestPath = path.join(tempRoot, "manifest.json");

    const result = runScript([
      "--portal-chain",
      "rami_levy",
      "--all-latest-stores",
      "--portal-listing-fixture",
      listingPath,
      "--download-dir",
      downloadDir,
      "--manifest-output",
      manifestPath,
      "--report-detail",
      "summary",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      inputRefs: {
        input_type: "rami_levy_public_portal_full_listing",
      },
      counts: {
        source_files: 2,
        source_rows_seen: 2,
        staging_rows: 2,
      },
    });
    expect(report.counts.chain_counts.rami_levy.stores).toEqual(["001", "055"]);
    expect(report.sourceFiles.map((file: { source_file: string }) => file.source_file)).toEqual([
      latestStore001,
      latestStore055,
    ]);
    expect(existsSync(path.join(downloadDir, latestStore001))).toBe(true);
    expect(existsSync(path.join(downloadDir, latestStore055))).toBe(true);
    expect(existsSync(path.join(downloadDir, olderStore055))).toBe(false);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest).toMatchObject({
      artifactKind: "rami_levy_full_catalog_manifest",
      chain: {
        chainCode: "7290058140886",
        chainKey: "rami_levy",
      },
      counts: {
        listingFilesSeen: 4,
        selectedPriceFullFiles: 2,
        skippedNonPriceFullFiles: 1,
      },
    });
    expect(manifest.selectedFiles.map((file: { storeId: string; fileName: string }) => file)).toEqual([
      { storeId: "001", fileName: latestStore001 },
      { storeId: "055", fileName: latestStore055 },
    ]);
  });

  it("selects the latest Osher Ad PriceFull per sub-chain store from a portal listing fixture", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "portal-source");
    const downloadDir = path.join(tempRoot, "downloads");
    mkdirSourceDir(sourceDir);
    mkdirSourceDir(downloadDir);
    const olderStore001 = "PriceFull7290103152017-001-001-20260627-100501.gz";
    const latestStore001 = "PriceFull7290103152017-001-001-20260627-140501.gz";
    const latestStore002 = "PriceFull7290103152017-001-002-20260627-140501.gz";
    writePriceFile(sourceDir, olderStore001, {
      chainCode: "7290103152017",
      itemCode: "7290119373048",
      itemName: "ישן",
      price: "8.95",
      storeId: "001",
      subChainId: "001",
    });
    writePriceFile(sourceDir, latestStore001, {
      chainCode: "7290103152017",
      itemCode: "7290119373048",
      itemName: "חלב תנובה",
      price: "8.90",
      storeId: "001",
      subChainId: "001",
    });
    writePriceFile(sourceDir, latestStore002, {
      chainCode: "7290103152017",
      itemCode: "7290012345678",
      itemName: "דגני בוקר",
      price: "12.30",
      storeId: "002",
      subChainId: "001",
    });
    const listingPath = writeJson(tempRoot, "osher-ad-listing.json", {
      files: [
        portalFixtureFile(sourceDir, olderStore001, "2026-06-27T10:05:01Z"),
        portalFixtureFile(sourceDir, latestStore001, "2026-06-27T14:05:01Z"),
        portalFixtureFile(sourceDir, latestStore002, "2026-06-27T14:05:01Z"),
        portalFixtureFile(sourceDir, "PromoFull7290103152017-001-001-20260627-140522.gz", "2026-06-27T14:05:22Z"),
        portalFixtureFile(sourceDir, "Stores7290103152017-000-20260627-080500.xml", "2026-06-27T08:05:00Z"),
      ],
    });
    const manifestPath = path.join(tempRoot, "manifest.json");

    const result = runScript([
      "--portal-chain",
      "osher_ad",
      "--all-latest-stores",
      "--portal-listing-fixture",
      listingPath,
      "--download-dir",
      downloadDir,
      "--manifest-output",
      manifestPath,
      "--report-detail",
      "summary",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      inputRefs: {
        input_type: "osher_ad_public_portal_full_listing",
      },
      counts: {
        source_files: 2,
        source_rows_seen: 2,
        staging_rows: 2,
      },
    });
    expect(report.counts.chain_counts.osher_ad.stores).toEqual(["001", "002"]);
    expect(
      report.sourceFiles.map((file: { source_file: string; sub_chain_id: string }) => ({
        source_file: file.source_file,
        sub_chain_id: file.sub_chain_id,
      })),
    ).toEqual([
      { source_file: latestStore001, sub_chain_id: "001" },
      { source_file: latestStore002, sub_chain_id: "001" },
    ]);
    expect(existsSync(path.join(downloadDir, latestStore001))).toBe(true);
    expect(existsSync(path.join(downloadDir, latestStore002))).toBe(true);
    expect(existsSync(path.join(downloadDir, olderStore001))).toBe(false);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest).toMatchObject({
      artifactKind: "osher_ad_full_catalog_manifest",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      counts: {
        listingFilesSeen: 5,
        selectedPriceFullFiles: 2,
        skippedNonPriceFullFiles: 2,
        skippedOlderPriceFullFiles: 1,
      },
    });
    expect(manifest.selectedFiles.map((file: { fileName: string; storeId: string; subChainId: string }) => file)).toEqual([
      { fileName: latestStore001, storeId: "001", subChainId: "001" },
      { fileName: latestStore002, storeId: "002", subChainId: "001" },
    ]);
  });

  it("selects Tiv Taam PriceFull, PromoFull, and latest Stores XML from a portal listing fixture", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "portal-source");
    const downloadDir = path.join(tempRoot, "downloads");
    const promoDownloadDir = path.join(tempRoot, "promo-downloads");
    const storesDownloadDir = path.join(tempRoot, "stores-downloads");
    mkdirSourceDir(sourceDir);
    mkdirSourceDir(downloadDir);
    mkdirSourceDir(promoDownloadDir);
    mkdirSourceDir(storesDownloadDir);
    const priceFile = "PriceFull7290873255550-000-002-20260628-004004.gz";
    const promoFile = "PromoFull7290873255550-000-002-20260628-004004.gz";
    const olderStoresFile = "Stores7290873255550-000-20260626-050502.xml";
    const latestStoresFile = "Stores7290873255550-000-20260627-050502.xml";
    writePriceFile(sourceDir, priceFile, {
      chainCode: "7290873255550",
      itemCode: "7290119373048",
      itemName: "חלב תנובה",
      price: "8.90",
      storeId: "002",
      subChainId: "000",
    });
    writePromoFile(sourceDir, promoFile, {
      chainCode: "7290873255550",
      storeId: "002",
      subChainId: "000",
      promotions: [
        {
          promotionId: "safe",
          itemCodes: ["7290119373048"],
          minQty: "1",
          discountedPrice: "7.90",
        },
      ],
    });
    writeFileSync(path.join(sourceDir, olderStoresFile), Buffer.from("<Root />", "utf8"));
    writeFileSync(path.join(sourceDir, latestStoresFile), Buffer.from("<Root />", "utf8"));
    const listingPath = writeJson(tempRoot, "tiv-taam-listing.json", {
      files: [
        portalFixtureFile(sourceDir, priceFile, "2026-06-28T00:40:04Z"),
        portalFixtureFile(sourceDir, promoFile, "2026-06-28T00:40:04Z"),
        portalFixtureFile(sourceDir, olderStoresFile, "2026-06-26T05:05:02Z"),
        portalFixtureFile(sourceDir, latestStoresFile, "2026-06-27T05:05:02Z"),
      ],
    });
    const manifestPath = path.join(tempRoot, "manifest.json");

    const result = runScript([
      "--portal-chain",
      "tiv_taam",
      "--all-latest-stores",
      "--include-promos",
      "--include-stores",
      "--portal-listing-fixture",
      listingPath,
      "--download-dir",
      downloadDir,
      "--promo-download-dir",
      promoDownloadDir,
      "--stores-download-dir",
      storesDownloadDir,
      "--manifest-output",
      manifestPath,
      "--report-detail",
      "summary",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report.counts.chain_counts.tiv_taam).toMatchObject({
      chain_code: "7290873255550",
      source_files: 1,
      staging_rows: 1,
      stores: ["002"],
    });
    expect(report.counts).toMatchObject({
      promo_source_files: 1,
      stores_source_files: 1,
    });
    expect(existsSync(path.join(downloadDir, priceFile))).toBe(true);
    expect(existsSync(path.join(promoDownloadDir, promoFile))).toBe(true);
    expect(existsSync(path.join(storesDownloadDir, latestStoresFile))).toBe(true);
    expect(existsSync(path.join(storesDownloadDir, olderStoresFile))).toBe(false);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest).toMatchObject({
      artifactKind: "tiv_taam_full_catalog_manifest",
      chain: {
        chainCode: "7290873255550",
        chainKey: "tiv_taam",
      },
      counts: {
        selectedPriceFullFiles: 1,
        selectedPromoFullFiles: 1,
        selectedStoresFiles: 1,
        skippedOlderStoresFiles: 1,
      },
      selectedStoresFiles: [
        {
          fileName: latestStoresFile,
          subChainId: "000",
        },
      ],
    });
  });

  it("preserves conflicting duplicate source rows and collapses safe duplicates to the cheaper row", () => {
    const tempRoot = createTempRoot();
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "tiv_taam",
          chain_code: "7290873255550",
          external_store_id: "002",
          sub_chain_id: "000",
          file_name: "PriceFull7290873255550-000-002-20260628-004004.gz",
          snapshot_date: "2026-06-28",
          rows: [
            {
              item_code: "7290119373048",
              item_name: "חלב תנובה",
              price: "8.90",
              price_update_date: "2026-06-28",
              quantity: "1",
              quantity_unit: "יחידה",
            },
            {
              item_code: "7290119373048",
              item_name: "חלב תנובה",
              price: "8.70",
              price_update_date: "2026-06-28",
              quantity: "1",
              quantity_unit: "יחידה",
            },
            {
              item_code: "12345",
              item_name: "קוד פרטי א",
              price: "5.00",
              price_update_date: "2026-06-28",
            },
            {
              item_code: "12345",
              item_name: "קוד פרטי ב",
              price: "4.00",
              price_update_date: "2026-06-28",
            },
          ],
        },
      ],
    });

    const result = runScript(["--official-source-evidence", officialSourceEvidencePath, "--report-detail", "full"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report.counts).toMatchObject({
      duplicate_rows: 2,
      duplicate_safe_cheaper_selected: 1,
      duplicate_conflicting_identity_preserved: 1,
      staging_rows: 3,
    });
    expect(report.stagingRows).toEqual([
      expect.objectContaining({
        item_code: "7290119373048",
        item_name: "חלב תנובה",
        item_price: 8.7,
      }),
      expect.objectContaining({
        item_code: "12345",
        item_name: "קוד פרטי א",
      }),
      expect.objectContaining({
        item_code: "12345",
        item_name: "קוד פרטי ב",
      }),
    ]);
    expect(report.duplicateGroups).toEqual(expect.arrayContaining([
      expect.objectContaining({
        item_code: "7290119373048",
        selected_item_price: 8.7,
        status: "safe_equivalent_cheapest_selected",
      }),
      expect.objectContaining({
        conflicts: expect.arrayContaining(["normalized_name"]),
        item_code: "12345",
        status: "conflicting_identity_preserved_for_collision",
      }),
    ]));
  });

  it("parses Osher Ad PromoFull rows conservatively when promo staging is enabled", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "portal-source");
    const downloadDir = path.join(tempRoot, "downloads");
    const promoDownloadDir = path.join(tempRoot, "promo-downloads");
    mkdirSourceDir(sourceDir);
    mkdirSourceDir(downloadDir);
    mkdirSourceDir(promoDownloadDir);
    const priceFile = "PriceFull7290103152017-001-001-20260627-140501.gz";
    const olderPromoFile = "PromoFull7290103152017-001-001-20260627-100522.gz";
    const latestPromoFile = "PromoFull7290103152017-001-001-20260627-140522.gz";
    writePriceFile(sourceDir, priceFile, {
      chainCode: "7290103152017",
      itemCode: "7290119373048",
      itemName: "חלב תנובה",
      price: "8.90",
      storeId: "001",
      subChainId: "001",
    });
    writePromoFile(sourceDir, olderPromoFile, {
      chainCode: "7290103152017",
      storeId: "001",
      subChainId: "001",
      promotions: [
        {
          promotionId: "old",
          itemCodes: ["7290119373048"],
          minQty: "1",
          discountedPrice: "8.20",
        },
      ],
    });
    writePromoFile(sourceDir, latestPromoFile, {
      chainCode: "7290103152017",
      storeId: "001",
      subChainId: "001",
      promotions: [
        {
          promotionId: "safe",
          itemCodes: ["7290119373048"],
          minQty: "1",
          discountedPrice: "7.90",
        },
        {
          clubId: "9",
          promotionId: "club-bundle",
          itemCodes: ["12345", "67890"],
          minQty: "2",
          discountedPrice: "10.00",
        },
        {
          promotionId: "invalid-min",
          itemCodes: ["7290012345678"],
          minQty: "0",
          discountedPrice: "3.00",
        },
      ],
    });
    const listingPath = writeJson(tempRoot, "osher-ad-listing.json", {
      files: [
        portalFixtureFile(sourceDir, priceFile, "2026-06-27T14:05:01Z"),
        portalFixtureFile(sourceDir, olderPromoFile, "2026-06-27T10:05:22Z"),
        portalFixtureFile(sourceDir, latestPromoFile, "2026-06-27T14:05:22Z"),
      ],
    });
    const manifestPath = path.join(tempRoot, "manifest.json");

    const result = runScript([
      "--portal-chain",
      "osher_ad",
      "--all-latest-stores",
      "--include-promos",
      "--portal-listing-fixture",
      listingPath,
      "--download-dir",
      downloadDir,
      "--promo-download-dir",
      promoDownloadDir,
      "--manifest-output",
      manifestPath,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report.counts).toMatchObject({
      promo_rows: 4,
      promo_source_files: 1,
      safe_promo_rows: 1,
    });
    expect(report.promoRows).toEqual([
      expect.objectContaining({
        item_code: "7290119373048",
        min_qty: 1,
        promotion_id: "safe",
        safe_promo_min_qty: 1,
        safe_promo_unit_price: 7.9,
        safety_status: "safe_effective_price",
      }),
      expect.objectContaining({
        item_code: "12345",
        promotion_id: "club-bundle",
        safety_reasons: expect.arrayContaining(["multi_item_promotion", "club_restricted"]),
        safety_status: "blocked_ambiguous",
      }),
      expect.objectContaining({
        item_code: "67890",
        promotion_id: "club-bundle",
        safety_status: "blocked_ambiguous",
      }),
      expect.objectContaining({
        item_code: "7290012345678",
        min_qty: 0,
        promotion_id: "invalid-min",
        safety_reasons: ["invalid_min_qty"],
        safety_status: "needs_review",
      }),
    ]);
    expect(existsSync(path.join(downloadDir, priceFile))).toBe(true);
    expect(existsSync(path.join(downloadDir, latestPromoFile))).toBe(false);
    expect(existsSync(path.join(promoDownloadDir, latestPromoFile))).toBe(true);
    expect(existsSync(path.join(promoDownloadDir, olderPromoFile))).toBe(false);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest.counts).toMatchObject({
      selectedPriceFullFiles: 1,
      selectedPromoFullFiles: 1,
      skippedOlderPromoFullFiles: 1,
    });
    expect(manifest.selectedPromoFiles).toEqual([
      { fileName: latestPromoFile, storeId: "001", subChainId: "001" },
    ]);
  });

  it("rejects invalid Rami Levy portal pagination caps", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    mkdirSourceDir(sourceDir);

    const result = runScript(["--price-source-dir", sourceDir, "--portal-max-pages", "0"]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Unsupported --portal-max-pages value: 0");
  });

  it("requires an explicit database URL before staging write mode", () => {
    const tempRoot = createTempRoot();
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "rami_levy",
          chain_code: "7290058140886",
          external_store_id: "055",
          file_name: "PriceFull7290058140886-055-202606181800.gz",
          rows: [
            {
              item_code: "884912129512",
              item_name: "דגני בוקר",
              price: 21.9,
              price_update_date: "2026-06-18",
            },
          ],
        },
      ],
    });

    const result = runScript(["--official-source-evidence", officialSourceEvidencePath, "--write-staging"], {
      DATABASE_URL: "postgresql:///meital_production",
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--write-staging requires --database-url.");
    expect(result.stderr).not.toContain("meital_production");
  });

  it("rejects staging writes to non-allowlisted local databases before DB access", () => {
    const tempRoot = createTempRoot();
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "osher_ad",
          chain_code: "7290103152017",
          external_store_id: "001",
          file_name: "PriceFull7290103152017-001-001-20260627-140501.gz",
          rows: [
            {
              item_code: "7290119373048",
              item_name: "חלב תנובה",
              price: 8.9,
              price_update_date: "2026-06-27",
            },
          ],
        },
      ],
    });

    const result = runScript([
      "--official-source-evidence",
      officialSourceEvidencePath,
      "--write-staging",
      "--database-url",
      "postgresql:///meital_production",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('Refusing official catalog staging write to database "meital_production"');
  });
});

function runScript(args: string[], envOverrides: Record<string, string | undefined> = {}) {
  const env = { ...process.env };
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.DATABASE_URL;
  delete env.PGSSLMODE;
  delete env.TEST_DATABASE_URL;

  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...env,
      ...envOverrides,
    },
  });
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-catalog-staging-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function mkdirSourceDir(sourceDir: string) {
  mkdirSync(sourceDir, { recursive: true });
}

function writePriceFile(sourceDir: string, fileName: string, input: Parameters<typeof buildPriceFullXml>[0]) {
  writeFileSync(path.join(sourceDir, fileName), gzipSync(buildPriceFullXml(input)));
}

function writePromoFile(sourceDir: string, fileName: string, input: Parameters<typeof buildPromoFullXml>[0]) {
  writeFileSync(path.join(sourceDir, fileName), gzipSync(buildPromoFullXml(input)));
}

function zipSingleFile(fileName: string, text: string) {
  const name = Buffer.from(fileName);
  const data = Buffer.from(text);
  const compressed = deflateRawSync(data);
  const crc = crc32(data);
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0, 6);
  localHeader.writeUInt16LE(8, 8);
  localHeader.writeUInt32LE(0, 10);
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(data.length, 22);
  localHeader.writeUInt16LE(name.length, 26);
  localHeader.writeUInt16LE(0, 28);
  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(0, 8);
  centralHeader.writeUInt16LE(8, 10);
  centralHeader.writeUInt32LE(0, 12);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(compressed.length, 20);
  centralHeader.writeUInt32LE(data.length, 24);
  centralHeader.writeUInt16LE(name.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(0, 42);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralHeader.length + name.length, 12);
  end.writeUInt32LE(localHeader.length + name.length + compressed.length, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([localHeader, name, compressed, centralHeader, name, end]);
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function portalFixtureFile(sourceDir: string, fileName: string, modifiedTime: string) {
  return {
    name: fileName,
    modifiedTime,
    sourcePath: path.join(sourceDir, fileName),
  };
}

function buildPriceFullXml({
  chainCode,
  itemCode,
  itemName,
  price,
  storeId,
  subChainId,
}: {
  chainCode: string;
  itemCode: string;
  itemName: string;
  price: string;
  storeId: string;
  subChainId?: string;
}) {
  return `
    <Root>
      <ChainID>${chainCode}</ChainID>
      ${subChainId ? `<SubChainID>${subChainId}</SubChainID>` : ""}
      <StoreID>${storeId}</StoreID>
      <Items>
        <Item>
          <PriceUpdateDate>2026-06-18 03:00:00</PriceUpdateDate>
          <ItemCode>${itemCode}</ItemCode>
          <ItemName>${itemName}</ItemName>
          <ManufacturerName>fixture</ManufacturerName>
          <UnitQty>יחידה</UnitQty>
          <Quantity>1.00</Quantity>
          <UnitOfMeasure>1 unit</UnitOfMeasure>
          <ItemPrice>${price}</ItemPrice>
          <UnitOfMeasurePrice>${price}</UnitOfMeasurePrice>
        </Item>
      </Items>
    </Root>
  `;
}

function buildPromoFullXml({
  chainCode,
  promotions,
  storeId,
  subChainId,
}: {
  chainCode: string;
  promotions: Array<{
    clubId?: string;
    discountedPrice: string;
    itemCodes: string[];
    minQty: string;
    promotionId: string;
  }>;
  storeId: string;
  subChainId?: string;
}) {
  return `
    <Root>
      <ChainID>${chainCode}</ChainID>
      ${subChainId ? `<SubChainID>${subChainId}</SubChainID>` : ""}
      <StoreID>${storeId}</StoreID>
      <Promotions>
        ${promotions.map((promotion) => `
          <Promotion>
            <PromotionID>${promotion.promotionId}</PromotionID>
            <PromotionDescription>מבצע ${promotion.promotionId}</PromotionDescription>
            <PromotionStartDate>2026-06-27</PromotionStartDate>
            <PromotionEndDate>2026-06-28</PromotionEndDate>
            <RewardType>1</RewardType>
            <MinQty>${promotion.minQty}</MinQty>
            <DiscountedPrice>${promotion.discountedPrice}</DiscountedPrice>
            ${promotion.clubId ? `<Clubs><ClubID>${promotion.clubId}</ClubID></Clubs>` : ""}
            <Groups>
              <Group>
                <GroupID>1</GroupID>
                <PromotionItems>
                  ${promotion.itemCodes.map((itemCode) => `
                    <PromotionItem>
                      <ItemCode>${itemCode}</ItemCode>
                      <ItemType>1</ItemType>
                      <IsGiftItem>0</IsGiftItem>
                    </PromotionItem>
                  `).join("")}
                </PromotionItems>
              </Group>
            </Groups>
          </Promotion>
        `).join("")}
      </Promotions>
    </Root>
  `;
}
