#!/usr/bin/env tsx
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

interface SmokeExpectation {
  barcode: string;
  canonicalProductId: string;
  label: string;
  shouldHaveInsight: boolean;
  shouldShowInsight: boolean;
}

type SmokeBaselineMode =
  | "contained_v1"
  | "legacy_v1_known_false_positives";

interface ScanProduct {
  barcode?: string | null;
  cheapestChain?: string;
  cheapestCity?: string;
  cheapestStore?: string;
  diff?: number;
  fairUnitPrice?: number | null;
  hasInsight?: boolean;
  id?: string;
  insight?: {
    category?: string;
    reasonCategory?: string | null;
    text?: string;
  } | null;
  matchEvidence?: unknown;
  matchType?: string;
  name?: string;
  priceComparisonBasis?: string | null;
  priceFair?: number;
  pricePaid?: number;
  receiptLineTotal?: number | null;
  receiptQuantity?: number | null;
  receiptUnitPrice?: number | null;
  showInsight?: boolean;
}

interface ScanBody {
  capabilityFlags?: unknown;
  intake?: unknown;
  products?: ScanProduct[];
  sessionId?: string;
  snapshotDate?: string;
  store?: unknown;
  summary?: Record<string, unknown>;
  unmatchedProducts?: unknown[];
}

interface ChatBody {
  isFinalPage?: boolean;
  page?: number;
  products?: ScanProduct[];
  totalPages?: number;
}

interface VersionBody {
  git?: { commitSha?: string | null };
  railway?: {
    environmentName?: string | null;
    projectId?: string | null;
    serviceId?: string | null;
    serviceName?: string | null;
  };
  status?: string;
  [key: string]: unknown;
}

interface HealthBody {
  database?: {
    reachable?: boolean;
    schemaReady?: boolean;
  };
  status?: string;
  [key: string]: unknown;
}

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

interface SmokeShareSnapshot {
  byteLength: number;
  contentType: string | null;
  sha256: string;
}

interface SmokeApiSnapshot {
  capabilityFlags: unknown;
  intake: unknown;
  products: unknown[];
  snapshotDate: string | null;
  store: unknown;
  summary: unknown;
  unmatchedProducts: unknown[];
}

export interface SemanticPointerSmokeSnapshot {
  chat: Array<{
    isFinalPage: boolean | null;
    page: number | null;
    products: unknown[];
    totalPages: number | null;
  }>;
  persisted: SmokeApiSnapshot;
  scan: SmokeApiSnapshot;
  share: SmokeShareSnapshot;
}

interface SemanticPointerSmokeBaseline {
  artifactKind: "semantic_pointer_v2_pre_migration_baseline";
  artifactVersion: "1.0" | "1.1";
  baselineMode: SmokeBaselineMode;
  baseUrl: string;
  capturedAt: string;
  preMigrationVersion: {
    commitSha: string | null;
    railway: {
      environmentName: string | null;
      projectId: string | null;
      serviceId: string | null;
      serviceName: string | null;
    };
    status: string | null;
  };
  sessionId: string;
  snapshot: SemanticPointerSmokeSnapshot;
  targetId: string;
}

export const SEMANTIC_POINTER_SMOKE_CASES: readonly SmokeExpectation[] = [
  {
    barcode: "7290004645632",
    canonicalProductId: "13089",
    label: "true_frozen_fish",
    shouldHaveInsight: true,
    shouldShowInsight: true,
  },
  {
    barcode: "7290008750677",
    canonicalProductId: "14651",
    label: "unrelated_chocolate_control",
    shouldHaveInsight: true,
    shouldShowInsight: true,
  },
  {
    barcode: "7290001303214",
    canonicalProductId: "10113",
    label: "frozen_chicken",
    shouldHaveInsight: false,
    shouldShowInsight: false,
  },
  {
    barcode: "7290017712628",
    canonicalProductId: "20175",
    label: "salmon_cat_food",
    shouldHaveInsight: false,
    shouldShowInsight: false,
  },
  {
    barcode: "7290002517566",
    canonicalProductId: "11389",
    label: "fish_seasoning",
    shouldHaveInsight: false,
    shouldShowInsight: false,
  },
  {
    barcode: "7290112340122",
    canonicalProductId: "25989",
    label: "three_grain_cereal_cakes",
    shouldHaveInsight: false,
    shouldShowInsight: false,
  },
] as const;

const KNOWN_FALSE_POSITIVE_BARCODES = new Set(
  SEMANTIC_POINTER_SMOKE_CASES
    .filter((expectation) => !expectation.shouldHaveInsight)
    .map((expectation) => expectation.barcode),
);

export const LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES: readonly SmokeExpectation[] =
  SEMANTIC_POINTER_SMOKE_CASES.map((expectation) =>
    KNOWN_FALSE_POSITIVE_BARCODES.has(expectation.barcode)
      ? { ...expectation, shouldHaveInsight: true, shouldShowInsight: false }
      : expectation,
  );

export function buildSemanticPointerSmokeSnapshot(input: {
  chatPages: ChatBody[];
  persisted: ScanBody;
  scan: ScanBody;
  share: SmokeShareSnapshot;
}): SemanticPointerSmokeSnapshot {
  return {
    chat: input.chatPages.map((page) => ({
      isFinalPage:
        typeof page.isFinalPage === "boolean" ? page.isFinalPage : null,
      page: typeof page.page === "number" ? page.page : null,
      products: (page.products ?? []).map(snapshotProduct),
      totalPages:
        typeof page.totalPages === "number" ? page.totalPages : null,
    })),
    persisted: snapshotApiResponse(input.persisted),
    scan: snapshotApiResponse(input.scan),
    share: { ...input.share },
  };
}

export function assertSemanticPointerSmokeSnapshotMatchesBaseline(
  baseline: SemanticPointerSmokeSnapshot,
  current: SemanticPointerSmokeSnapshot,
  baselineMode: SmokeBaselineMode = "contained_v1",
): void {
  if (baselineMode === "legacy_v1_known_false_positives") {
    assertKnownFalsePositiveInsightTransition(baseline, current);
  }
  const expected = stableStringify(
    normalizeSnapshotForBaselineComparison(baseline, baselineMode),
  );
  const actual = stableStringify(
    normalizeSnapshotForBaselineComparison(current, baselineMode),
  );
  if (expected !== actual) {
    throw new Error(
      `Post-migration API contract drifted from the hash-bound baseline ` +
        `(expected ${sha256(expected)}, received ${sha256(actual)}).`,
    );
  }
}

function snapshotApiResponse(body: ScanBody): SmokeApiSnapshot {
  return {
    capabilityFlags: cloneJson(body.capabilityFlags ?? null),
    intake: cloneJson(body.intake ?? null),
    products: (body.products ?? []).map(snapshotProduct),
    snapshotDate: body.snapshotDate ?? null,
    store: cloneJson(body.store ?? null),
    summary: cloneJson(body.summary ?? null),
    unmatchedProducts: cloneJson(body.unmatchedProducts ?? []),
  };
}

function snapshotProduct(product: ScanProduct): unknown {
  return cloneJson({
    barcode: product.barcode ?? null,
    cheapestChain: product.cheapestChain ?? null,
    cheapestCity: product.cheapestCity ?? null,
    cheapestStore: product.cheapestStore ?? null,
    diff: product.diff ?? null,
    fairUnitPrice: product.fairUnitPrice ?? null,
    hasInsight: product.hasInsight === true,
    id: product.id ?? null,
    insight: product.insight ?? null,
    matchEvidence: product.matchEvidence ?? null,
    matchType: product.matchType ?? null,
    name: product.name ?? null,
    priceComparisonBasis: product.priceComparisonBasis ?? null,
    priceFair: product.priceFair ?? null,
    pricePaid: product.pricePaid ?? null,
    receiptLineTotal: product.receiptLineTotal ?? null,
    receiptQuantity: product.receiptQuantity ?? null,
    receiptUnitPrice: product.receiptUnitPrice ?? null,
    showInsight:
      typeof product.showInsight === "boolean" ? product.showInsight : null,
  });
}

export function validateSemanticPointerProducts(
  products: readonly ScanProduct[],
  expectations: readonly SmokeExpectation[] = SEMANTIC_POINTER_SMOKE_CASES,
  baselineMode: SmokeBaselineMode = "contained_v1",
) {
  assert(products.length === expectations.length, `Expected ${expectations.length} products, received ${products.length}.`);
  const productsByBarcode = new Map(products.map((product) => [product.barcode, product]));
  const results = expectations.map((expectation) => {
    const product = productsByBarcode.get(expectation.barcode);
    assert(product, `Missing ${expectation.label} barcode ${expectation.barcode}.`);
    assert(
      product.id?.endsWith(`_${expectation.canonicalProductId}`) === true,
      `${expectation.label} did not resolve to canonical ${expectation.canonicalProductId}.`,
    );
    assert(product.matchType === "barcode", `${expectation.label} did not use barcode matching.`);
    assert(product.pricePaid === 999, `${expectation.label} paid price changed.`);
    assert(
      typeof product.priceFair === "number" && Number.isFinite(product.priceFair) && product.priceFair >= 0,
      `${expectation.label} fair price is missing or invalid.`,
    );
    const hasInsight = product.hasInsight === true && Boolean(product.insight?.text?.trim());
    assert(
      hasInsight === expectation.shouldHaveInsight,
      `${expectation.label} insight expectation failed: expected ${expectation.shouldHaveInsight}, received ${hasInsight}.`,
    );
    return {
      barcode: expectation.barcode,
      canonicalProductId: expectation.canonicalProductId,
      fairPrice: product.priceFair,
      hasInsight,
      label: expectation.label,
      matchType: product.matchType,
      name: product.name ?? null,
      paidPrice: product.pricePaid,
    };
  });

  if (baselineMode === "legacy_v1_known_false_positives") {
    assertLegacyKnownFalsePositiveCopy(productsByBarcode);
  } else {
    const positiveTexts = expectations
      .filter((expectation) => expectation.shouldHaveInsight)
      .map((expectation) =>
        productsByBarcode.get(expectation.barcode)?.insight?.text?.trim(),
      )
      .filter((text): text is string => Boolean(text));
    assert(
      new Set(positiveTexts).size === positiveTexts.length,
      "Positive control insights must be distinct.",
    );
  }

  return results;
}

function assertLegacyKnownFalsePositiveCopy(
  productsByBarcode: ReadonlyMap<string | null | undefined, ScanProduct>,
): void {
  const trueFish = requireSmokeCase("true_frozen_fish");
  const chocolate = requireSmokeCase("unrelated_chocolate_control");
  const fishText = productsByBarcode
    .get(trueFish.barcode)
    ?.insight?.text?.trim();
  assert(fishText, "Legacy baseline true-fish insight is missing.");
  for (const barcode of KNOWN_FALSE_POSITIVE_BARCODES) {
    assert(
      productsByBarcode.get(barcode)?.insight?.text?.trim() === fishText,
      `Legacy baseline ${barcode} does not carry the exact repeated fish insight.`,
    );
  }
  const chocolateText = productsByBarcode
    .get(chocolate.barcode)
    ?.insight?.text?.trim();
  assert(
    Boolean(chocolateText) && chocolateText !== fishText,
    "Legacy baseline unrelated chocolate insight must remain distinct from fish.",
  );
}

function normalizeSnapshotForBaselineComparison(
  snapshot: SemanticPointerSmokeSnapshot,
  baselineMode: SmokeBaselineMode,
): unknown {
  if (baselineMode === "contained_v1") return snapshot;
  return {
    chat: snapshot.chat.map((page) => ({
      ...page,
      products: page.products.map(normalizeKnownFalsePositiveProduct),
    })),
    persisted: {
      ...snapshot.persisted,
      products: snapshot.persisted.products.map(normalizeKnownFalsePositiveProduct),
    },
    scan: {
      ...snapshot.scan,
      products: snapshot.scan.products.map(normalizeKnownFalsePositiveProduct),
    },
    share: {
      contentType: snapshot.share.contentType,
    },
  };
}

function normalizeKnownFalsePositiveProduct(product: unknown): unknown {
  if (!isRecord(product) || !KNOWN_FALSE_POSITIVE_BARCODES.has(String(product.barcode))) {
    return product;
  }
  return {
    ...product,
    hasInsight: false,
    insight: null,
    showInsight: false,
  };
}

function assertKnownFalsePositiveInsightTransition(
  baseline: SemanticPointerSmokeSnapshot,
  current: SemanticPointerSmokeSnapshot,
): void {
  const baselineProducts = indexedSnapshotProducts(baseline.scan.products);
  const currentProducts = indexedSnapshotProducts(current.scan.products);
  const trueFish = requireSmokeCase("true_frozen_fish");
  const fishText = snapshotInsightText(
    baselineProducts.get(trueFish.barcode),
  );
  assert(fishText, "Legacy baseline true-fish insight is missing.");
  for (const barcode of KNOWN_FALSE_POSITIVE_BARCODES) {
    const before = baselineProducts.get(barcode);
    const after = currentProducts.get(barcode);
    assert(
      isRecord(before) &&
        before.hasInsight === true &&
        snapshotInsightText(before) === fishText,
      `Legacy baseline does not prove the known fish false positive for ${barcode}.`,
    );
    assert(
      isRecord(after) && after.hasInsight === false && after.insight === null,
      `Post-migration snapshot did not remove the known fish false positive for ${barcode}.`,
    );
  }
}

function requireSmokeCase(label: string): SmokeExpectation {
  const expectation = SEMANTIC_POINTER_SMOKE_CASES.find(
    (candidate) => candidate.label === label,
  );
  assert(expectation, `Missing semantic-pointer smoke case ${label}.`);
  return expectation;
}

function indexedSnapshotProducts(products: unknown[]): Map<string, unknown> {
  return new Map(
    products.flatMap((product) =>
      isRecord(product) && typeof product.barcode === "string"
        ? [[product.barcode, product] as const]
        : [],
    ),
  );
}

function snapshotInsightText(product: unknown): string | null {
  if (!isRecord(product) || !isRecord(product.insight)) return null;
  return typeof product.insight.text === "string"
    ? product.insight.text.trim()
    : null;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const baselineMode = options.writeBaselinePath
    ? options.baselineMode!
    : "contained_v1";
  const runExpectations = baselineMode === "legacy_v1_known_false_positives"
    ? LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES
    : SEMANTIC_POINTER_SMOKE_CASES;
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const baseline = options.baselinePath
    ? await loadBaseline(
        options.baselinePath,
        options.baselineSha256,
        baseUrl,
        options.targetId,
      )
    : null;
  const version = await getJson<VersionBody>(`${baseUrl}/api/version`);
  const health = await getJson<HealthBody>(`${baseUrl}/api/health`);
  assert(version.status === "ok", "Version endpoint is not healthy.");
  assert(health.status === "ok", "Health endpoint is not healthy.");
  if (options.writeBaselinePath) {
    assert(
      typeof version.git?.commitSha === "string" && version.git.commitSha.length > 0,
      "A pre-migration baseline requires a non-empty deployed commit SHA.",
    );
  }
  if (baseline) {
    assertBaselineServiceIdentity(baseline.artifact, version);
    assertSemanticPointerSmokeBaselineCommit(
      baseline.artifact.preMigrationVersion.commitSha,
      options.expectGitSha,
      version.git?.commitSha ?? null,
    );
  }
  if (options.expectGitSha) {
    assert(
      version.git?.commitSha === options.expectGitSha,
      `Expected deployed commit ${options.expectGitSha}, received ${version.git?.commitSha ?? "missing"}.`,
    );
  }
  const priorSessionProof = baseline
    ? await verifyBaselineSession(
        baseUrl,
        baseline.artifact,
        options.expectBaselineSession,
      )
    : null;

  const scan = await postJson<ScanBody>(`${baseUrl}/api/scan`, {
    debug: true,
    lines: SEMANTIC_POINTER_SMOKE_CASES.map((expectation, index) => ({
      id: `semantic_pointer_v2_${index + 1}`,
      itemCode: expectation.barcode,
      lineTotal: 999,
      priceComparisonBasis: "line_total",
      quantity: 1,
      rawName: expectation.label,
      unitPrice: 999,
    })),
    store: {
      chain: "manual-demo",
      city: "Ramat Gan",
      name: "Semantic pointer v2 smoke",
    },
  });
  assertUuid(scan.sessionId, "Scan did not return a UUID session id.");
  assert(scan.summary?.matchedCount === 6, "Scan did not match all six products.");
  assert(scan.summary?.unmatchedCount === 0, "Scan returned unmatched products.");
  assert((scan.unmatchedProducts?.length ?? 0) === 0, "Scan returned an unmatched-product payload.");
  const scanProducts = validateSemanticPointerProducts(
    scan.products ?? [],
    runExpectations,
    baselineMode,
  );

  const persisted = await postJson<ScanBody>(`${baseUrl}/api/scan-session`, { sessionId: scan.sessionId });
  assert(persisted.sessionId === scan.sessionId, "Persisted session id changed.");
  const persistedProducts = validateSemanticPointerProducts(
    persisted.products ?? [],
    runExpectations,
    baselineMode,
  );
  assert(
    JSON.stringify(persistedProducts) === JSON.stringify(scanProducts),
    "Persisted session product identity, prices, or insights differ from the scan response.",
  );

  const chatPages: ChatBody[] = [];
  const chatProducts: ScanProduct[] = [];
  let expectedTotalPages: number | null = null;
  for (let page = 0; page < SEMANTIC_POINTER_SMOKE_CASES.length; page += 1) {
    const body = await postJson<ChatBody>(`${baseUrl}/api/chat-step`, { page, sessionId: scan.sessionId });
    expectedTotalPages ??= body.totalPages ?? null;
    assert(body.page === page, `Chat page ${page} returned the wrong page index.`);
    assert(body.totalPages === SEMANTIC_POINTER_SMOKE_CASES.length, "Chat total page count changed.");
    assert((body.products?.length ?? 0) === 1, `Chat page ${page} did not contain exactly one product.`);
    assert(body.isFinalPage === (page === SEMANTIC_POINTER_SMOKE_CASES.length - 1), `Chat final-page state is wrong for page ${page}.`);
    chatPages.push(body);
    chatProducts.push(...(body.products ?? []));
  }
  const chatResults = validateSemanticPointerProducts(
    chatProducts,
    runExpectations,
    baselineMode,
  );
  for (const expectation of runExpectations) {
    const product = chatProducts.find((candidate) => candidate.barcode === expectation.barcode);
    assert(product, `Chat omitted ${expectation.label}.`);
    assert(
      product.showInsight === expectation.shouldShowInsight,
      `Chat showInsight is wrong for ${expectation.label}.`,
    );
  }

  const shareResponse = await fetch(`${baseUrl}/api/share`, {
    body: JSON.stringify({ sessionId: scan.sessionId }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  const shareBytes = new Uint8Array(await shareResponse.arrayBuffer());
  assert(shareResponse.status === 200, `Share returned HTTP ${shareResponse.status}.`);
  assert(shareResponse.headers.get("content-type")?.startsWith("image/png") === true, "Share did not return a PNG.");
  assert(shareBytes.byteLength > 1000, "Share PNG is unexpectedly small.");

  const snapshot = buildSemanticPointerSmokeSnapshot({
    chatPages,
    persisted,
    scan,
    share: {
      byteLength: shareBytes.byteLength,
      contentType: shareResponse.headers.get("content-type"),
      sha256: sha256(shareBytes),
    },
  });
  if (baseline) {
    assertSemanticPointerSmokeSnapshotMatchesBaseline(
      baseline.artifact.snapshot,
      snapshot,
      baseline.artifact.baselineMode,
    );
  }

  let writtenBaseline: { fileHash: string; path: string } | null = null;
  if (options.writeBaselinePath) {
    const artifact: SemanticPointerSmokeBaseline = {
      artifactKind: "semantic_pointer_v2_pre_migration_baseline",
      artifactVersion: "1.1",
      baselineMode: options.baselineMode!,
      baseUrl,
      capturedAt: new Date().toISOString(),
      preMigrationVersion: {
        commitSha: version.git?.commitSha ?? null,
        railway: {
          environmentName: version.railway?.environmentName ?? null,
          projectId: version.railway?.projectId ?? null,
          serviceId: version.railway?.serviceId ?? null,
          serviceName: version.railway?.serviceName ?? null,
        },
        status: version.status ?? null,
      },
      sessionId: scan.sessionId,
      snapshot,
      targetId: options.targetId!,
    };
    const contents = `${JSON.stringify(artifact, null, 2)}\n`;
    await writeFile(options.writeBaselinePath, contents, "utf8");
    writtenBaseline = {
      fileHash: sha256(contents),
      path: options.writeBaselinePath,
    };
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        artifactKind: "semantic_pointer_v2_live_smoke",
        baseUrl,
        chat: {
          products: chatResults,
          totalPages: expectedTotalPages,
        },
        health: {
          databaseReachable: health.database?.reachable ?? null,
          schemaReady: health.database?.schemaReady ?? null,
          status: health.status,
        },
        baseline: baseline
          ? {
              compared: true,
              expectedFileHash: options.baselineSha256,
              baselineMode: baseline.artifact.baselineMode,
              path: options.baselinePath,
              preMigrationVersion: baseline.artifact.preMigrationVersion,
              priorSessionProof,
              targetId: baseline.artifact.targetId,
            }
          : null,
        passed: true,
        persistedProducts,
        scanProducts,
        sessionId: scan.sessionId,
        share: {
          byteLength: shareBytes.byteLength,
          contentType: shareResponse.headers.get("content-type"),
          sha256: sha256(shareBytes),
        },
        version,
        writtenBaseline,
      },
      null,
      2,
    )}\n`,
  );
}

export function parseSemanticPointerLiveSmokeArgs(argv: string[]) {
  let baseUrl: string | null = null;
  let baselineMode: SmokeBaselineMode | null = null;
  let baselinePath: string | null = null;
  let baselineSha256: string | null = null;
  let expectBaselineSession: "invalidated" | "preserved" = "invalidated";
  let expectGitSha: string | null = null;
  let targetId: string | null = null;
  let writeBaselinePath: string | null = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--base-url") baseUrl = requiredValue(argv, ++index, arg);
    else if (arg === "--baseline-mode") {
      const value = requiredValue(argv, ++index, arg);
      assert(
        value === "contained_v1" ||
          value === "legacy_v1_known_false_positives",
        "--baseline-mode must be contained_v1 or legacy_v1_known_false_positives.",
      );
      baselineMode = value;
    }
    else if (arg === "--baseline") baselinePath = requiredValue(argv, ++index, arg);
    else if (arg === "--baseline-sha256") {
      baselineSha256 = requiredValue(argv, ++index, arg);
    }
    else if (arg === "--expect-baseline-session") {
      const value = requiredValue(argv, ++index, arg);
      assert(
        value === "invalidated" || value === "preserved",
        "--expect-baseline-session must be invalidated or preserved.",
      );
      expectBaselineSession = value;
    }
    else if (arg === "--expect-git-sha") expectGitSha = requiredValue(argv, ++index, arg);
    else if (arg === "--target-id") targetId = requiredValue(argv, ++index, arg);
    else if (arg === "--write-baseline") {
      writeBaselinePath = requiredValue(argv, ++index, arg);
    }
    else if (arg === "--help" || arg === "-h") {
      process.stdout.write(`Usage:
  tsx semantic-pointer-live-smoke.ts --base-url <url> --target-id <identity> --baseline-mode contained_v1|legacy_v1_known_false_positives --write-baseline <path>
  tsx semantic-pointer-live-smoke.ts --base-url <url> --target-id <identity> --expect-git-sha <sha> --baseline <path> --baseline-sha256 <sha256:...> [--expect-baseline-session invalidated|preserved]

Options:
  --expect-git-sha <sha>       Require /api/version to report this exact commit.
  --baseline-mode <mode>       Required for capture. Use contained_v1 locally after
                               containment, or legacy_v1_known_false_positives when
                               production still carries the four known v1 errors.
  --write-baseline <path>      Capture the ordered pre-migration API/share contract.
  --baseline <path>            Compare a fresh run to the captured contract.
  --baseline-sha256 <hash>     Required independent file-hash binding for --baseline.
  --target-id <identity>       Stable database/service identity bound into the baseline.
  --expect-baseline-session    Require the captured session to be invalidated (default)
                               or preserved before running the fresh comparison.
`);
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  assert(baseUrl, "Pass --base-url explicitly.");
  assert(
    !(baselinePath && writeBaselinePath),
    "Choose either --write-baseline or --baseline, not both.",
  );
  assert(
    !writeBaselinePath || Boolean(baselineMode),
    "--baseline-mode is required with --write-baseline.",
  );
  assert(
    !baselineMode || Boolean(writeBaselinePath),
    "--baseline-mode is only valid with --write-baseline; comparison uses the bound artifact mode.",
  );
  assert(
    Boolean(baselinePath) === Boolean(baselineSha256),
    "--baseline and --baseline-sha256 must be supplied together.",
  );
  assert(
    !baselineSha256 || /^sha256:[a-f0-9]{64}$/u.test(baselineSha256),
    "--baseline-sha256 must be a lowercase sha256 hash.",
  );
  assert(
    !(baselinePath || writeBaselinePath) || Boolean(targetId),
    "--target-id is required for baseline capture or comparison.",
  );
  assert(
    !baselinePath || Boolean(expectGitSha),
    "--expect-git-sha is required for post-migration baseline comparison.",
  );
  return {
    baseUrl,
    baselineMode,
    baselinePath,
    baselineSha256,
    expectBaselineSession,
    expectGitSha,
    targetId,
    writeBaselinePath,
  };
}

const parseArgs = parseSemanticPointerLiveSmokeArgs;

async function loadBaseline(
  baselinePath: string,
  expectedFileHash: string | null,
  expectedBaseUrl: string,
  expectedTargetId: string | null,
): Promise<{
  artifact: SemanticPointerSmokeBaseline;
  fileHash: string;
}> {
  assert(expectedFileHash, "Baseline file hash is required.");
  const contents = await readFile(baselinePath, "utf8");
  const fileHash = sha256(contents);
  assert(
    fileHash === expectedFileHash,
    `Baseline file hash mismatch: expected ${expectedFileHash}, received ${fileHash}.`,
  );
  const parsed = JSON.parse(contents) as unknown;
  assert(isRecord(parsed), "Baseline artifact must be an object.");
  assert(
    parsed.artifactKind === "semantic_pointer_v2_pre_migration_baseline" &&
      (parsed.artifactVersion === "1.0" || parsed.artifactVersion === "1.1"),
    "Baseline artifact identity/version is invalid.",
  );
  const parsedBaselineMode = parsed.artifactVersion === "1.0"
    ? "contained_v1"
    : parsed.baselineMode;
  assert(
    parsedBaselineMode === "contained_v1" ||
      parsedBaselineMode === "legacy_v1_known_false_positives",
    "Baseline artifact mode is invalid.",
  );
  assertUuid(
    typeof parsed.sessionId === "string" ? parsed.sessionId : undefined,
    "Baseline artifact sessionId is invalid.",
  );
  assert(isRecord(parsed.snapshot), "Baseline artifact snapshot is missing.");
  assert(
    parsed.baseUrl === expectedBaseUrl,
    `Baseline baseUrl mismatch: expected ${expectedBaseUrl}.`,
  );
  assert(
    typeof expectedTargetId === "string" &&
      expectedTargetId.length > 0 &&
      parsed.targetId === expectedTargetId,
    "Baseline target database/service identity does not match --target-id.",
  );
  assert(
    isRecord(parsed.preMigrationVersion) &&
      typeof parsed.preMigrationVersion.commitSha === "string" &&
      parsed.preMigrationVersion.commitSha.length > 0 &&
      isRecord(parsed.preMigrationVersion.railway),
    "Baseline pre-migration version identity is missing.",
  );
  return {
    artifact: {
      ...(parsed as unknown as SemanticPointerSmokeBaseline),
      baselineMode: parsedBaselineMode,
    },
    fileHash,
  };
}

export function assertSemanticPointerSmokeBaselineCommit(
  baselineCommitSha: string | null,
  expectedCommitSha: string | null,
  currentCommitSha: string | null,
): void {
  assert(
    typeof expectedCommitSha === "string" && expectedCommitSha.length > 0,
    "Baseline comparison requires --expect-git-sha.",
  );
  assert(
    baselineCommitSha === expectedCommitSha,
    `Pre-migration baseline commit ${baselineCommitSha ?? "missing"} does not match expected deployed commit ${expectedCommitSha}.`,
  );
  assert(
    currentCommitSha === expectedCommitSha,
    `Current deployed commit ${currentCommitSha ?? "missing"} does not match expected deployed commit ${expectedCommitSha}.`,
  );
}

function assertBaselineServiceIdentity(
  baseline: SemanticPointerSmokeBaseline,
  currentVersion: VersionBody,
): void {
  const expected = baseline.preMigrationVersion.railway;
  const current = {
    environmentName: currentVersion.railway?.environmentName ?? null,
    projectId: currentVersion.railway?.projectId ?? null,
    serviceId: currentVersion.railway?.serviceId ?? null,
    serviceName: currentVersion.railway?.serviceName ?? null,
  };
  assert(
    stableStringify(expected) === stableStringify(current),
    "Post-migration service identity does not match the pre-migration baseline.",
  );
}

async function verifyBaselineSession(
  baseUrl: string,
  baseline: SemanticPointerSmokeBaseline,
  expectation: "invalidated" | "preserved",
) {
  if (expectation === "invalidated") {
    const persisted = await postJsonResponse<ApiErrorBody>(
      `${baseUrl}/api/scan-session`,
      { sessionId: baseline.sessionId },
    );
    assert(
      persisted.status === 404 && persisted.body.error?.code === "SESSION_LOST",
      "Pre-migration baseline session was not invalidated fail-closed.",
    );
    const chat = await postJsonResponse<ApiErrorBody>(`${baseUrl}/api/chat-step`, {
      page: 0,
      sessionId: baseline.sessionId,
    });
    assert(
      chat.status === 404 && chat.body.error?.code === "SESSION_LOST",
      "Pre-migration baseline chat session was not invalidated fail-closed.",
    );
    return {
      chatStatus: chat.status,
      code: "SESSION_LOST",
      scanSessionStatus: persisted.status,
      state: "invalidated",
    } as const;
  }

  const persisted = await postJson<ScanBody>(`${baseUrl}/api/scan-session`, {
    sessionId: baseline.sessionId,
  });
  const chatPages: ChatBody[] = [];
  for (let page = 0; page < baseline.snapshot.chat.length; page += 1) {
    chatPages.push(
      await postJson<ChatBody>(`${baseUrl}/api/chat-step`, {
        page,
        sessionId: baseline.sessionId,
      }),
    );
  }
  const expectedPersisted = stableStringify(baseline.snapshot.persisted);
  const currentPersisted = stableStringify(snapshotApiResponse(persisted));
  assert(
    currentPersisted === expectedPersisted,
    "Pre-migration baseline session no longer matches its captured response.",
  );
  const expectedChat = stableStringify(baseline.snapshot.chat);
  const currentChat = stableStringify(
    chatPages.map((page) => ({
      isFinalPage:
        typeof page.isFinalPage === "boolean" ? page.isFinalPage : null,
      page: typeof page.page === "number" ? page.page : null,
      products: (page.products ?? []).map(snapshotProduct),
      totalPages:
        typeof page.totalPages === "number" ? page.totalPages : null,
    })),
  );
  assert(
    currentChat === expectedChat,
    "Pre-migration baseline chat pages no longer match their captured response.",
  );
  return {
    chatPages: chatPages.length,
    scanSessionStatus: 200,
    state: "preserved",
  } as const;
}

function requiredValue(argv: string[], index: number, option: string) {
  const value = argv[index]?.trim();
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${option}.`);
  return value;
}

function normalizeBaseUrl(value: string) {
  const url = new URL(value);
  assert(url.protocol === "http:" || url.protocol === "https:", "Base URL must use HTTP or HTTPS.");
  url.pathname = url.pathname.replace(/\/$/u, "");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/u, "");
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const body = (await response.json()) as T;
  assert(response.status === 200, `${url} returned HTTP ${response.status}.`);
  return body;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await postJsonResponse<T & { error?: unknown }>(url, body);
  assert(
    response.status === 200,
    `${url} returned HTTP ${response.status}: ${JSON.stringify(response.body.error ?? null)}.`,
  );
  return response.body;
}

async function postJsonResponse<T>(url: string, body: unknown): Promise<{
  body: T;
  status: number;
}> {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  return {
    body: (await response.json()) as T,
    status: response.status,
  };
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function stableStringify(value: unknown): string {
  return JSON.stringify(sortJson(value));
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right, "en"))
      .map(([key, child]) => [key, sortJson(child)]),
  );
}

function sha256(value: string | Uint8Array): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertUuid(value: string | undefined, message: string): asserts value is string {
  assert(Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value)), message);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  main().catch((error: unknown) => {
    process.stderr.write(error instanceof Error ? `${error.message}\n` : `${String(error)}\n`);
    process.exitCode = 1;
  });
}
