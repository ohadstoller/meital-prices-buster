import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const repoRoot = path.join(process.cwd(), "..");
const scriptPath = path.join(repoRoot, "web/scripts/smoke/live-railway-smoke.mjs");
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const closeFns: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(closeFns.splice(0).map((close) => close()));
});

describe("live Railway smoke harness", () => {
  it("gates the zero-product browser path behind explicit zero-cheaper expectations", async () => {
    const liveSmoke = await importLiveSmokeModule();

    expect(liveSmoke.allowsZeroCheaperBrowserPath({
      expectFilteredOnly: false,
      products: null,
    })).toBe(false);
    expect(liveSmoke.allowsZeroCheaperBrowserPath({
      expectFilteredOnly: false,
      products: 3,
    })).toBe(false);
    expect(liveSmoke.allowsZeroCheaperBrowserPath({
      expectFilteredOnly: true,
      products: null,
    })).toBe(true);
    expect(liveSmoke.allowsZeroCheaperBrowserPath({
      expectFilteredOnly: false,
      products: 0,
    })).toBe(true);
  });

  it("includes /api/version readback in the JSON artifact", async () => {
    const api = await startFakeApi();

    const { stdout } = await execFileAsync(
      "node",
      [scriptPath, "--base-url", api.baseUrl],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    const report = JSON.parse(stdout);

    expect(report).toMatchObject({
      artifact: "live_railway_smoke",
      baseUrl: api.baseUrl,
      version: {
        status: 200,
        git: {
          commitSha: "abc123",
          branch: "main",
        },
        railway: {
          deploymentId: "deployment_1",
          environmentName: "production",
          projectId: "project_1",
          serviceId: "service_1",
          serviceName: "web",
        },
      },
      proofContext: {
        environment: "local",
        proofScope: "local_current_branch_diagnostic",
        acceptedAsCurrentLocalProof: true,
        acceptedAsLatestProof: false,
        freshness: "current_local_branch",
        deployedCommitSha: "abc123",
      },
      health: {
        status: 200,
      },
      scan: {
        status: 200,
        products: 1,
        unmatched: 0,
        locatedRows: 1,
        locatedButNotCheaper: 0,
        trueUnmatched: 0,
      },
      chatStep: {
        status: 200,
      },
      share: {
        status: 200,
        contentType: "image/png",
      },
    });
  });

  it("submits an explicit deterministic synthetic receipt in default mode", async () => {
    const api = await startFakeApi();

    await execFileAsync(
      "node",
      [scriptPath, "--base-url", api.baseUrl],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 10_000,
      },
    );

    expect(api.scanRequests).toEqual([
      {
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
      },
    ]);
  });

  it("rejects health responses with incomplete database readiness", async () => {
    const api = await startFakeApi({
      healthResponse: {
        database: {
          configured: true,
          reachable: true,
          schemaReady: true,
          requiredTablesReady: false,
          seedReady: false,
          missingTables: ["store_prices"],
        },
      },
    });

    await expect(
      execFileAsync(
        "node",
        [scriptPath, "--base-url", api.baseUrl],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      ),
    ).rejects.toThrow(/Required database tables must be ready/u);
  });

  it("can assert unmatched reason counts for filtered-only API smokes", async () => {
    const api = await startFakeApi({
      scanResponse: {
        sessionId: "scan_filtered_only",
        products: [],
        unmatchedProducts: [
          {
            id: "unmatched_1",
            name: "גל כביסה פרסיל 2.5 ליטר",
            barcode: "3834413",
            pricePaid: 29.9,
            reason: "matched_runtime_candidate_not_cheaper",
          },
          {
            id: "unmatched_2",
            name: "שניצל דק טרי פרימיום קג ימ",
            barcode: null,
            pricePaid: 4,
            reason: "missing_code",
          },
          {
            id: "unmatched_3",
            name: "חלב תנובה",
            barcode: "7290004131074",
            pricePaid: 7.5,
            reason: "matched_alias_not_cheaper",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
        },
        capabilityFlags: {
          dbSeedRead: true,
          broadFuzzyMatchingEnabled: false,
          fuzzyMatchingEnabled: false,
          guardedRuntimeCandidateMatchingEnabled: true,
          matchingMode: "guarded_runtime_candidates",
          runtimeCandidateMatchingEnabled: true,
          livePriceComparisonReady: false,
          ocrProviderConfigured: true,
          ocrProviderExecutionAllowed: true,
        },
      },
    });
    const receiptPath = await createSmokeReceiptFixture();

    const { stdout } = await execFileAsync(
      "node",
      [
        scriptPath,
        "--base-url",
        api.baseUrl,
        "--receipt",
        receiptPath,
        "--expect-ocr",
        "--expect-filtered-only",
        "--expect-products",
        "0",
        "--expect-unmatched",
        "3",
        "--expect-unmatched-reason",
        "matched_runtime_candidate_not_cheaper=1",
        "--expect-unmatched-reason",
        "missing_code=1",
        "--expect-unmatched-reason",
        "matched_alias_not_cheaper=1",
      ],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    const report = JSON.parse(stdout);

    expect(report.scan).toMatchObject({
      products: 0,
      unmatched: 3,
      locatedRows: 2,
      locatedButNotCheaper: 2,
      trueUnmatched: 1,
      unmatchedReasonCounts: {
        matched_runtime_candidate_not_cheaper: 1,
        missing_code: 1,
        matched_alias_not_cheaper: 1,
      },
    });
  });

  it("can explicitly record OCR-only no-match smokes without DB seed read", async () => {
    const api = await startFakeApi({
      scanResponse: {
        sessionId: "scan_ocr_no_match",
        products: [],
        unmatchedProducts: [
          {
            id: "unmatched_1",
            name: "סרדין מרוקאי בשמן",
            barcode: "6034931",
            pricePaid: 0,
            reason: "no_seed_source_match",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
        },
        capabilityFlags: {
          dbSeedRead: false,
          broadFuzzyMatchingEnabled: false,
          fuzzyMatchingEnabled: false,
          guardedRuntimeCandidateMatchingEnabled: true,
          matchingMode: "guarded_runtime_candidates",
          runtimeCandidateMatchingEnabled: true,
          livePriceComparisonReady: false,
          ocrProviderConfigured: true,
          ocrProviderExecutionAllowed: true,
        },
      },
    });
    const receiptPath = await createSmokeReceiptFixture();

    const { stdout } = await execFileAsync(
      "node",
      [
        scriptPath,
        "--base-url",
        api.baseUrl,
        "--receipt",
        receiptPath,
        "--expect-ocr",
        "--expect-filtered-only",
        "--expect-no-db-read",
        "--expect-products",
        "0",
        "--expect-unmatched",
        "1",
        "--expect-unmatched-reason",
        "no_seed_source_match=1",
      ],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    const report = JSON.parse(stdout);

    expect(report.scan).toMatchObject({
      products: 0,
      unmatched: 1,
      locatedRows: 0,
      locatedButNotCheaper: 0,
      trueUnmatched: 1,
      capabilityFlags: {
        dbSeedRead: false,
        livePriceComparisonReady: false,
      },
      unmatchedReasonCounts: {
        no_seed_source_match: 1,
      },
    });
  });

  it("can include sanitized matched and unmatched scan row details", async () => {
    const api = await startFakeApi({
      scanResponse: {
        sessionId: "scan_detailed",
        products: [
          {
            id: "product_1",
            name: "עוגיות שוקולד ציפס ל",
            barcode: "8410376037883",
            pricePaid: 37.2,
            priceFair: 35.7,
            receiptLineTotal: 37.2,
            receiptQuantity: 3,
            receiptUnitPrice: 12.4,
            fairUnitPrice: 11.9,
            diff: 1.5,
            cheapestChain: "rami_levy",
            cheapestStore: "רמי לוי",
            cheapestCity: "נשר",
            matchType: "source_code",
            matchEvidence: {
              kind: "global_barcode",
              label: "ברקוד רשמי",
              matchedValue: "8410376037883",
              sourceName: "עוגיות שוקולד ציפס ל",
              sourceBacked: true,
              runtimeOnly: false,
              evaluatorGuarded: false,
            },
            hasInsight: false,
            internalRawOcrText: "must not leak",
          },
        ],
        unmatchedProducts: [
          {
            id: "unmatched_1",
            name: "גל כביסה פרסיל 2.5 ליטר",
            nameSource: "inline",
            barcode: "3834413",
            pricePaid: 29.9,
            reason: "matched_source_not_cheaper",
            internalRawOcrText: "must not leak",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
        },
        capabilityFlags: {
          dbSeedRead: true,
          broadFuzzyMatchingEnabled: false,
          fuzzyMatchingEnabled: false,
          guardedRuntimeCandidateMatchingEnabled: true,
          matchingMode: "guarded_runtime_candidates",
          runtimeCandidateMatchingEnabled: true,
          livePriceComparisonReady: true,
          ocrProviderConfigured: true,
          ocrProviderExecutionAllowed: true,
        },
      },
    });
    const receiptPath = await createSmokeReceiptFixture();

    const { stdout } = await execFileAsync(
      "node",
      [
        scriptPath,
        "--base-url",
        api.baseUrl,
        "--receipt",
        receiptPath,
        "--expect-ocr",
        "--expect-live-price-comparison",
        "--expect-products",
        "1",
        "--expect-unmatched",
        "1",
        "--include-scan-details",
      ],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    const report = JSON.parse(stdout);

    expect(report.scan).toMatchObject({
      details: {
        included: true,
        schemaVersion: 1,
        redactionPolicy: "allowlisted_product_row_fields",
      },
      matchedProducts: [
        {
          id: "product_1",
          name: "עוגיות שוקולד ציפס ל",
          barcode: "8410376037883",
          pricePaid: 37.2,
          priceFair: 35.7,
          receiptLineTotal: 37.2,
          receiptQuantity: 3,
          receiptUnitPrice: 12.4,
          fairUnitPrice: 11.9,
          diff: 1.5,
          cheapestChain: "rami_levy",
          cheapestStore: "רמי לוי",
          cheapestCity: "נשר",
          matchType: "source_code",
          matchEvidence: {
            kind: "global_barcode",
            matchedValue: "8410376037883",
            sourceName: "עוגיות שוקולד ציפס ל",
            sourceBacked: true,
            runtimeOnly: false,
            evaluatorGuarded: false,
          },
        },
      ],
      unmatchedProducts: [
        {
          id: "unmatched_1",
          name: "גל כביסה פרסיל 2.5 ליטר",
          nameSource: "inline",
          barcode: "3834413",
          pricePaid: 29.9,
          reason: "matched_source_not_cheaper",
        },
      ],
      locatedRows: 2,
      locatedButNotCheaper: 1,
      trueUnmatched: 0,
    });
    expect(Object.keys(report.scan.matchedProducts[0])).toEqual([
      "id",
      "name",
      "barcode",
      "pricePaid",
      "priceFair",
      "receiptUnitPrice",
      "receiptQuantity",
      "receiptLineTotal",
      "fairUnitPrice",
      "diff",
      "cheapestChain",
      "cheapestStore",
      "cheapestCity",
      "matchType",
      "matchEvidence",
    ]);
    expect(Object.keys(report.scan.unmatchedProducts[0])).toEqual([
      "id",
      "name",
      "nameSource",
      "barcode",
      "pricePaid",
      "receiptUnitPrice",
      "receiptQuantity",
      "receiptLineTotal",
      "reason",
    ]);
    expect(stdout).not.toContain("internalRawOcrText");
    expect(stdout).not.toContain("must not leak");
  });

  it("rejects filtered-only smokes if the API returns customer-facing products", async () => {
    const api = await startFakeApi();

    await expect(
      execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--expect-filtered-only",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      ),
    ).rejects.toThrow(/Filtered-only smoke expected 0 matched products/u);
  });
});

interface LiveSmokeModule {
  allowsZeroCheaperBrowserPath(expectedCounts: {
    expectFilteredOnly?: boolean;
    products?: number | null;
  }): boolean;
}

async function importLiveSmokeModule(): Promise<LiveSmokeModule> {
  return import(pathToFileURL(scriptPath).href) as Promise<LiveSmokeModule>;
}

async function createSmokeReceiptFixture() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "meital-smoke-receipt-"));
  const receiptPath = path.join(dir, "receipt.png");
  await writeFile(receiptPath, Buffer.from([...PNG_SIGNATURE, 0, 0, 0, 0]));
  closeFns.push(async () => {
    await rm(dir, { force: true, recursive: true });
  });
  return receiptPath;
}

interface FakeApiOptions {
  healthResponse?: Record<string, unknown>;
  scanResponse?: Record<string, unknown>;
}

async function startFakeApi(options: FakeApiOptions = {}) {
  const scanRequests: unknown[] = [];
  const server = createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/api/version") {
      return writeJson(response, {
        status: "ok",
        timestamp: "2026-06-20T00:00:00.000Z",
        git: {
          commitSha: "abc123",
          branch: "main",
        },
        railway: {
          deploymentId: "deployment_1",
          environmentName: "production",
          projectId: "project_1",
          serviceId: "service_1",
          serviceName: "web",
        },
      });
    }

    if (request.method === "GET" && request.url === "/api/health") {
      return writeJson(response, options.healthResponse ?? {
        database: {
          configured: true,
          reachable: true,
          schemaReady: true,
          requiredTablesReady: true,
          seedReady: true,
          missingTables: [],
          seedCounts: {
            storePrices: 3216,
          },
        },
      });
    }

    if (request.method === "POST" && request.url === "/api/scan") {
      const requestBody = await readRequestBody(request);
      if (request.headers["content-type"]?.startsWith("application/json")) {
        scanRequests.push(JSON.parse(requestBody));
      }
      return writeJson(response, options.scanResponse ?? {
        sessionId: "scan_1",
        products: [{ id: "product_1" }],
        unmatchedProducts: [],
        intake: null,
        capabilityFlags: {
          dbSeedRead: true,
          broadFuzzyMatchingEnabled: false,
          fuzzyMatchingEnabled: false,
          guardedRuntimeCandidateMatchingEnabled: true,
          matchingMode: "guarded_runtime_candidates",
          runtimeCandidateMatchingEnabled: true,
          livePriceComparisonReady: false,
        },
      });
    }

    if (request.method === "POST" && request.url === "/api/chat-step") {
      await readRequestBody(request);
      const products = Array.isArray(options.scanResponse?.products)
        ? options.scanResponse.products
        : [{ id: "product_1" }];
      return writeJson(response, {
        products,
        totalPages: 1,
      });
    }

    if (request.method === "POST" && request.url === "/api/share") {
      await readRequestBody(request);
      response.setHeader("content-type", "image/png");
      response.end(Buffer.from([...PNG_SIGNATURE, 0, 0, 0, 0]));
      return;
    }

    response.statusCode = 404;
    response.end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Fake API did not bind to a TCP port.");
  }

  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  closeFns.push(close);

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    scanRequests,
  };
}

function writeJson(response: ServerResponse, body: Record<string, unknown>) {
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(body));
}

function readRequestBody(request: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("error", reject);
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}
