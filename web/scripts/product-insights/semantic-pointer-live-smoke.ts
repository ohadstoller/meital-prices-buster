#!/usr/bin/env tsx
import { createHash } from "node:crypto";
import { lstat, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  FROZEN_FISH_SEMANTIC_POINTER_SMOKE_PLAN,
  parseSemanticPointerSmokePlan,
  semanticPointerSmokeExpectedDisplayStates,
  semanticPointerSmokeInsightIdentity,
  semanticPointerSmokePlanBinding,
  type SemanticPointerSmokeNegativeCase,
  type SemanticPointerSmokePlan,
  type SemanticPointerSmokePlanBinding,
  type SemanticPointerSmokePlanCase,
} from "./semantic-pointer-smoke-plan";

type SmokeExpectation = SemanticPointerSmokePlanCase & {
  shouldHaveInsight: boolean;
  shouldShowInsight: boolean;
};

type SmokeBaselineMode =
  | "contained_v1"
  | "legacy_v1_known_false_positives";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const OPERATIONAL_ARTIFACT_ROOTS = [
  {
    absolutePath: path.join(
      REPO_ROOT,
      "generated/inside-category-semantic-v2/local",
    ),
    gitignoreRule: "/generated/inside-category-semantic-v2/local/",
  },
  {
    absolutePath: path.join(
      REPO_ROOT,
      "generated/inside-category-semantic-v2/production",
    ),
    gitignoreRule: "/generated/inside-category-semantic-v2/production/",
  },
] as const;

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
    requiredTablesReady?: boolean;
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
  artifactVersion: "1.0" | "1.1" | "1.2";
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
  smokePlan?: SemanticPointerSmokePlanBinding;
  snapshot: SemanticPointerSmokeSnapshot;
  targetId: string;
}

export const SEMANTIC_POINTER_SMOKE_PLAN =
  FROZEN_FISH_SEMANTIC_POINTER_SMOKE_PLAN;

export const SEMANTIC_POINTER_SMOKE_CASES: readonly SmokeExpectation[] =
  SEMANTIC_POINTER_SMOKE_PLAN.cases.map((expectation) => ({
    ...expectation,
    shouldHaveInsight: expectation.role !== "target_negative",
    shouldShowInsight: expectation.shouldShowInsight,
  }));

const KNOWN_FALSE_POSITIVE_BARCODES = new Set(
  SEMANTIC_POINTER_SMOKE_CASES
    .filter(
      (expectation) =>
        expectation.role === "target_negative" &&
        expectation.transition === "legacy_target_false_positive",
    )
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
  plan: SemanticPointerSmokePlan = SEMANTIC_POINTER_SMOKE_PLAN,
): void {
  const validatedPlan = parseSemanticPointerSmokePlan(plan);
  if (baselineMode === "legacy_v1_known_false_positives") {
    assertKnownFalsePositiveInsightTransition(baseline, current, validatedPlan);
  }
  const expected = stableStringify(
    normalizeSnapshotForBaselineComparison(baseline, baselineMode, validatedPlan),
  );
  const actual = stableStringify(
    normalizeSnapshotForBaselineComparison(current, baselineMode, validatedPlan),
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
  planOrExpectations:
    | SemanticPointerSmokePlan
    | readonly SmokeExpectation[] = SEMANTIC_POINTER_SMOKE_PLAN,
  baselineMode: SmokeBaselineMode = "contained_v1",
  assertDisplayExpectation = true,
) {
  const plan = Array.isArray(planOrExpectations)
    ? compatibilityPlan(planOrExpectations)
    : parseSemanticPointerSmokePlan(planOrExpectations);
  const expectations = plan.cases;
  const expectedDisplayStates = semanticPointerSmokeExpectedDisplayStates(plan);
  assert(products.length === expectations.length, `Expected ${expectations.length} products, received ${products.length}.`);
  const productsByBarcode = new Map(products.map((product) => [product.barcode, product]));
  const resolvedProducts = expectations.map((expectation, index) => {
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
    assert(
      typeof product.hasInsight === "boolean",
      `${expectation.label} hasInsight is missing.`,
    );
    if (assertDisplayExpectation) {
      assert(
        typeof product.showInsight === "boolean",
        `${expectation.label} showInsight is missing.`,
      );
      assert(
        product.showInsight === expectedDisplayStates[index],
        `${expectation.label} showInsight must be ${String(expectedDisplayStates[index])}.`,
      );
      assert(
        product.showInsight !== true || product.hasInsight === true,
        `${expectation.label} cannot display an insight when hasInsight is false.`,
      );
    }
    const identity = productInsightIdentity(product);
    if (product.hasInsight) {
      assert(identity, `${expectation.label} insight payload is missing or invalid.`);
    } else {
      assert(
        product.insight === null || product.insight === undefined,
        `${expectation.label} carries an insight payload while hasInsight is false.`,
      );
    }
    return { expectation, identity, product };
  });
  const targetInsightIdentity = insightIdentityKey(plan.approvedTargetInsight);

  const results = resolvedProducts.map(({ expectation, identity, product }) => {
    if (expectation.role === "target_negative") {
      if (
        baselineMode === "legacy_v1_known_false_positives" &&
        expectation.transition === "legacy_target_false_positive"
      ) {
        assert(
          identity === targetInsightIdentity,
          `Legacy baseline ${expectation.label} does not carry the exact target ${plan.targetPointerId} insight.`,
        );
      } else {
        assertNegativePostState(
          expectation,
          identity,
          product.hasInsight === true,
          product.insight !== null && product.insight !== undefined,
          targetInsightIdentity,
          plan.targetPointerId,
        );
      }
    } else if (expectation.role === "target_positive") {
      assert(
        identity === targetInsightIdentity,
        `${expectation.label} does not match the approved target ${plan.targetPointerId} insight identity.`,
      );
    } else if (expectation.role === "unrelated_positive") {
      assert(identity, `${expectation.label} unrelated control insight is missing.`);
      assert(
        identity !== targetInsightIdentity,
        `${expectation.label} collapsed to the target ${plan.targetPointerId} insight.`,
      );
      assert(
        identity === insightIdentityKey(expectation.insightIdentity),
        `${expectation.label} does not match its approved unrelated insight identity.`,
      );
    }
    return {
      barcode: expectation.barcode,
      canonicalProductId: expectation.canonicalProductId,
      fairPrice: product.priceFair,
      hasInsight: Boolean(identity),
      label: expectation.label,
      matchType: product.matchType,
      name: product.name ?? null,
      paidPrice: product.pricePaid,
    };
  });

  return results;
}

function compatibilityPlan(
  expectations: readonly SmokeExpectation[],
): SemanticPointerSmokePlan {
  return parseSemanticPointerSmokePlan({
    artifactKind: SEMANTIC_POINTER_SMOKE_PLAN.artifactKind,
    artifactVersion: SEMANTIC_POINTER_SMOKE_PLAN.artifactVersion,
    approvedTargetInsight: SEMANTIC_POINTER_SMOKE_PLAN.approvedTargetInsight,
    cases: expectations.map((expectation) =>
      expectation.role === "target_negative"
        ? {
            barcode: expectation.barcode,
            canonicalProductId: expectation.canonicalProductId,
            label: expectation.label,
            postState: expectation.postState,
            role: expectation.role,
            shouldShowInsight: expectation.shouldShowInsight,
            transition: expectation.transition,
          }
        : {
            barcode: expectation.barcode,
            canonicalProductId: expectation.canonicalProductId,
            ...(expectation.role === "unrelated_positive"
              ? { insightIdentity: expectation.insightIdentity }
              : {}),
            label: expectation.label,
            role: expectation.role,
            shouldShowInsight: expectation.shouldShowInsight,
          },
    ),
    planId: SEMANTIC_POINTER_SMOKE_PLAN.planId,
    targetPointerId: SEMANTIC_POINTER_SMOKE_PLAN.targetPointerId,
  });
}

function productInsightIdentity(product: ScanProduct): string | null {
  if (product.hasInsight !== true || !product.insight?.text?.trim()) return null;
  return insightIdentityKey(semanticPointerSmokeInsightIdentity({
    category: product.insight.category ?? null,
    reasonCategory: product.insight.reasonCategory ?? null,
    text: product.insight.text,
  }));
}

function insightIdentityKey(
  identity: SemanticPointerSmokePlan["approvedTargetInsight"],
): string {
  return stableStringify(identity);
}

function assertNegativePostState(
  expectation: SemanticPointerSmokeNegativeCase,
  identity: string | null,
  hasInsight: boolean,
  insightPayloadPresent: boolean,
  targetInsightIdentity: string,
  targetPointerId: string,
): void {
  if (expectation.postState.policy === "no_insight") {
    assert(
      !hasInsight && !insightPayloadPresent && identity === null,
      `${expectation.label} must have no insight after the ${targetPointerId} transition.`,
    );
    return;
  }
  assert(
    hasInsight &&
      insightPayloadPresent &&
      identity === insightIdentityKey(expectation.postState.insightIdentity),
    `${expectation.label} does not match its exact bound unrelated insight identity.`,
  );
}

function normalizeSnapshotForBaselineComparison(
  snapshot: SemanticPointerSmokeSnapshot,
  baselineMode: SmokeBaselineMode,
  plan: SemanticPointerSmokePlan,
): unknown {
  if (baselineMode === "contained_v1") return snapshot;
  const targetNegativeBarcodes = new Set(
    plan.cases
      .filter(
        (expectation) =>
          expectation.role === "target_negative" &&
          expectation.transition === "legacy_target_false_positive",
      )
      .map(({ barcode }) => barcode),
  );
  const normalizeProduct = (product: unknown) =>
    normalizeTargetNegativeProduct(product, targetNegativeBarcodes);
  return {
    chat: snapshot.chat.map((page) => ({
      ...page,
      products: page.products.map(normalizeProduct),
    })),
    persisted: {
      ...snapshot.persisted,
      products: snapshot.persisted.products.map(normalizeProduct),
    },
    scan: {
      ...snapshot.scan,
      products: snapshot.scan.products.map(normalizeProduct),
    },
    share: {
      contentType: snapshot.share.contentType,
    },
  };
}

function normalizeTargetNegativeProduct(
  product: unknown,
  targetNegativeBarcodes: ReadonlySet<string>,
): unknown {
  if (
    !isRecord(product) ||
    !targetNegativeBarcodes.has(String(product.barcode))
  ) {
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
  plan: SemanticPointerSmokePlan,
): void {
  const baselineProducts = indexedSnapshotProducts(baseline.scan.products);
  const currentProducts = indexedSnapshotProducts(current.scan.products);
  const targetIdentity = insightIdentityKey(plan.approvedTargetInsight);
  for (const expectation of plan.cases.filter(
    ({ role }) => role === "target_positive",
  )) {
    assert(
      snapshotInsightIdentity(baselineProducts.get(expectation.barcode)) ===
        targetIdentity,
      `Legacy baseline target-positive ${expectation.label} does not match the approved target insight identity.`,
    );
  }
  for (const expectation of plan.cases.filter(
    (candidate): candidate is SemanticPointerSmokeNegativeCase =>
      candidate.role === "target_negative" &&
      candidate.transition === "legacy_target_false_positive",
  )) {
    const before = baselineProducts.get(expectation.barcode);
    const after = currentProducts.get(expectation.barcode);
    assert(
      isRecord(before) &&
        before.hasInsight === true &&
        snapshotInsightIdentity(before) === targetIdentity,
      `Legacy baseline does not prove the target ${plan.targetPointerId} false positive for ${expectation.barcode}.`,
    );
    assert(isRecord(after), `Post-migration snapshot omitted ${expectation.barcode}.`);
    assertNegativePostState(
      expectation,
      snapshotInsightIdentity(after),
      after.hasInsight === true,
      after.insight !== null && after.insight !== undefined,
      targetIdentity,
      plan.targetPointerId,
    );
  }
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

function snapshotInsightIdentity(product: unknown): string | null {
  if (
    !isRecord(product) ||
    product.hasInsight !== true ||
    !isRecord(product.insight)
  ) {
    return null;
  }
  if (typeof product.insight.text !== "string" || !product.insight.text.trim()) {
    return null;
  }
  return insightIdentityKey(semanticPointerSmokeInsightIdentity({
    category:
      typeof product.insight.category === "string"
        ? product.insight.category
        : null,
    reasonCategory:
      typeof product.insight.reasonCategory === "string"
        ? product.insight.reasonCategory
        : null,
    text: product.insight.text,
  }));
}

interface EmbeddedSemanticPointerSmokePlan {
  plan: SemanticPointerSmokePlan;
  planSha256: string;
  pointerId: string;
}

export function assertSemanticPointerSmokePlanBinding(input: {
  expectedPlanSha256: string;
  expectedPointerId: string;
  plan: SemanticPointerSmokePlan;
}): SemanticPointerSmokePlanBinding {
  const binding = semanticPointerSmokePlanBinding(input.plan);
  assert(
    binding.planHash === input.expectedPlanSha256,
    `Smoke plan hash mismatch: expected ${input.expectedPlanSha256}, received ${binding.planHash}.`,
  );
  assert(
    binding.targetPointerId === input.expectedPointerId,
    `Smoke plan pointer mismatch: expected ${input.expectedPointerId}, received ${binding.targetPointerId}.`,
  );
  return binding;
}

export function assertSemanticPointerSmokeHealth(health: HealthBody): void {
  assert(health.status === "ok", "Health endpoint is not healthy.");
  assert(
    health.database?.reachable === true,
    "Health preflight requires database.reachable=true.",
  );
  assert(
    health.database.schemaReady === true,
    "Health preflight requires database.schemaReady=true.",
  );
  assert(
    health.database.requiredTablesReady === true,
    "Health preflight requires database.requiredTablesReady=true.",
  );
}

export async function runSemanticPointerLiveSmokeCli(
  argv: string[],
): Promise<void> {
  return runSemanticPointerLiveSmoke(argv, null);
}

export async function runFrozenFishSemanticPointerLiveSmokeCli(
  argv: string[],
): Promise<void> {
  const binding = semanticPointerSmokePlanBinding(
    FROZEN_FISH_SEMANTIC_POINTER_SMOKE_PLAN,
  );
  return runSemanticPointerLiveSmoke(argv, {
    plan: FROZEN_FISH_SEMANTIC_POINTER_SMOKE_PLAN,
    planSha256: binding.planHash,
    pointerId: binding.targetPointerId,
  });
}

async function runSemanticPointerLiveSmoke(
  argv: string[],
  embeddedPlan: EmbeddedSemanticPointerSmokePlan | null,
): Promise<void> {
  const options = parseSemanticPointerLiveSmokeArgsInternal(argv, embeddedPlan);
  for (const artifactPath of [
    options.baselinePath,
    options.writeBaselinePath,
  ]) {
    if (artifactPath) {
      await assertSemanticPointerSmokeOperationalArtifactPathSafety(
        artifactPath,
      );
    }
  }
  const smokePlan = embeddedPlan?.plan ?? await loadSmokePlan(options.planPath!);
  const smokePlanBinding = assertSemanticPointerSmokePlanBinding({
    expectedPlanSha256: options.planSha256,
    expectedPointerId: options.pointerId,
    plan: smokePlan,
  });
  const baselineMode = options.writeBaselinePath
    ? options.baselineMode!
    : "contained_v1";
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const baseline = options.baselinePath
    ? await loadBaseline(
        options.baselinePath,
        options.baselineSha256,
        baseUrl,
        options.targetId,
        smokePlanBinding,
      )
    : null;
  const version = await getJson<VersionBody>(`${baseUrl}/api/version`);
  const health = await getJson<HealthBody>(`${baseUrl}/api/health`);
  assert(version.status === "ok", "Version endpoint is not healthy.");
  assertSemanticPointerSmokeHealth(health);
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
    lines: smokePlan.cases.map((expectation, index) => ({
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
  assert(
    scan.summary?.matchedCount === smokePlan.cases.length,
    `Scan did not match all ${smokePlan.cases.length} planned products.`,
  );
  assert(scan.summary?.unmatchedCount === 0, "Scan returned unmatched products.");
  assert((scan.unmatchedProducts?.length ?? 0) === 0, "Scan returned an unmatched-product payload.");
  const scanProducts = validateSemanticPointerProducts(
    scan.products ?? [],
    smokePlan,
    baselineMode,
    false,
  );

  const persisted = await postJson<ScanBody>(`${baseUrl}/api/scan-session`, { sessionId: scan.sessionId });
  assert(persisted.sessionId === scan.sessionId, "Persisted session id changed.");
  const persistedProducts = validateSemanticPointerProducts(
    persisted.products ?? [],
    smokePlan,
    baselineMode,
    false,
  );
  assert(
    JSON.stringify(persistedProducts) === JSON.stringify(scanProducts),
    "Persisted session product identity, prices, or insights differ from the scan response.",
  );

  const chatPages: ChatBody[] = [];
  const chatProducts: ScanProduct[] = [];
  let expectedTotalPages: number | null = null;
  for (let page = 0; page < smokePlan.cases.length; page += 1) {
    const body = await postJson<ChatBody>(`${baseUrl}/api/chat-step`, { page, sessionId: scan.sessionId });
    expectedTotalPages ??= body.totalPages ?? null;
    assert(body.page === page, `Chat page ${page} returned the wrong page index.`);
    assert(body.totalPages === smokePlan.cases.length, "Chat total page count changed.");
    assert((body.products?.length ?? 0) === 1, `Chat page ${page} did not contain exactly one product.`);
    assert(body.isFinalPage === (page === smokePlan.cases.length - 1), `Chat final-page state is wrong for page ${page}.`);
    chatPages.push(body);
    chatProducts.push(...(body.products ?? []));
  }
  const chatResults = validateSemanticPointerProducts(
    chatProducts,
    smokePlan,
    baselineMode,
    true,
  );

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
      smokePlan,
    );
  }

  let writtenBaseline: {
    artifactPathReference: string;
    fileHash: string;
  } | null = null;
  if (options.writeBaselinePath) {
    const artifact: SemanticPointerSmokeBaseline = {
      artifactKind: "semantic_pointer_v2_pre_migration_baseline",
      artifactVersion: "1.2",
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
      smokePlan: smokePlanBinding,
      snapshot,
      targetId: options.targetId!,
    };
    const contents = `${JSON.stringify(artifact, null, 2)}\n`;
    await writeFile(options.writeBaselinePath, contents, "utf8");
    writtenBaseline = {
      artifactPathReference: sha256(options.writeBaselinePath),
      fileHash: sha256(contents),
    };
  }

  const publicReport = {
        artifactKind: "semantic_pointer_v2_live_smoke",
        baseUrl,
        chat: {
          products: chatResults,
          totalPages: expectedTotalPages,
        },
        health: {
          databaseReachable: health.database?.reachable ?? null,
          requiredTablesReady:
            health.database?.requiredTablesReady ?? null,
          schemaReady: health.database?.schemaReady ?? null,
          status: health.status,
        },
        baseline: baseline
          ? {
              compared: true,
              expectedFileHash: options.baselineSha256,
              baselineMode: baseline.artifact.baselineMode,
              artifactPathReference: sha256(options.baselinePath!),
              baselineSessionReference: sha256(
                baseline.artifact.sessionId,
              ),
              preMigrationVersion: baseline.artifact.preMigrationVersion,
              priorSessionProof,
              targetId: baseline.artifact.targetId,
            }
          : null,
        passed: true,
        persistedProducts,
        smokePlan: smokePlanBinding,
        scanProducts,
        sessionReference: sha256(scan.sessionId),
        share: {
          byteLength: shareBytes.byteLength,
          contentType: shareResponse.headers.get("content-type"),
          sha256: sha256(shareBytes),
        },
        version,
        writtenBaseline,
      };
  process.stdout.write(
    serializeSemanticPointerSmokePublicReport(publicReport, [
      scan.sessionId,
      ...(baseline ? [baseline.artifact.sessionId] : []),
    ]),
  );
}

export function parseSemanticPointerLiveSmokeArgs(argv: string[]) {
  return parseSemanticPointerLiveSmokeArgsInternal(argv, null);
}

function parseSemanticPointerLiveSmokeArgsInternal(
  argv: string[],
  embeddedPlan: EmbeddedSemanticPointerSmokePlan | null,
) {
  let baseUrl: string | null = null;
  let baselineMode: SmokeBaselineMode | null = null;
  let baselinePath: string | null = null;
  let baselineSha256: string | null = null;
  let expectBaselineSession: "invalidated" | "preserved" = "invalidated";
  let expectGitSha: string | null = null;
  let planPath: string | null = null;
  let planSha256: string | null = embeddedPlan?.planSha256 ?? null;
  let pointerId: string | null = embeddedPlan?.pointerId ?? null;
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
    else if (arg === "--plan") {
      assert(
        !embeddedPlan,
        "The frozen-fish smoke command uses its committed plan and does not accept --plan.",
      );
      planPath = requiredValue(argv, ++index, arg);
    }
    else if (arg === "--plan-sha256") {
      assert(
        !embeddedPlan,
        "The frozen-fish smoke command uses its committed plan hash and does not accept --plan-sha256.",
      );
      planSha256 = requiredValue(argv, ++index, arg);
    }
    else if (arg === "--pointer") {
      assert(
        !embeddedPlan,
        "The frozen-fish smoke command is bound to frozen_fish and does not accept --pointer.",
      );
      pointerId = requiredValue(argv, ++index, arg);
    }
    else if (arg === "--target-id") targetId = requiredValue(argv, ++index, arg);
    else if (arg === "--write-baseline") {
      writeBaselinePath = requiredValue(argv, ++index, arg);
    }
    else if (arg === "--help" || arg === "-h") {
      process.stdout.write(embeddedPlan ? `Usage:
  pnpm insights:smoke:frozen-fish-v2 --base-url <url> [baseline options]

The frozen-fish command is bound to the committed frozen_fish plan and hash.
` : `Usage:
  tsx semantic-pointer-live-smoke.ts --base-url <url> --plan <path> --plan-sha256 <sha256:...> --pointer <id> [baseline options]

Options:
  --expect-git-sha <sha>       Require /api/version to report this exact commit.
  --plan <path>                Required validated smoke-plan JSON file.
  --plan-sha256 <hash>         Required independent canonical plan-hash binding.
  --pointer <id>               Required expected targetPointerId binding.
  --baseline-mode <mode>       Required for capture. Use contained_v1 locally after
                               containment, or legacy_v1_known_false_positives when
                               production still carries the four known v1 errors.
  --write-baseline <path>      Capture the ordered pre-migration API/share contract
                               under an ignored local/production operational root.
  --baseline <path>            Compare to a captured contract from the same ignored roots.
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
  assert(
    embeddedPlan || Boolean(planPath),
    "--plan is required for the generic semantic pointer smoke.",
  );
  assert(
    embeddedPlan || Boolean(planSha256),
    "--plan-sha256 is required for the generic semantic pointer smoke.",
  );
  assert(
    typeof planSha256 === "string" &&
      /^sha256:[a-f0-9]{64}$/u.test(planSha256),
    "--plan-sha256 must be a lowercase sha256 hash.",
  );
  assert(
    embeddedPlan || Boolean(pointerId),
    "--pointer is required for the generic semantic pointer smoke.",
  );
  assert(
    typeof pointerId === "string" &&
      /^[a-z0-9][a-z0-9_-]*$/u.test(pointerId),
    "--pointer must be a lowercase identifier.",
  );
  const resolvedBaselinePath = baselinePath
    ? resolveSemanticPointerSmokeOperationalArtifactPath(baselinePath)
    : null;
  const resolvedWriteBaselinePath = writeBaselinePath
    ? resolveSemanticPointerSmokeOperationalArtifactPath(writeBaselinePath)
    : null;
  return {
    baseUrl: normalizeBaseUrl(baseUrl),
    baselineMode,
    baselinePath: resolvedBaselinePath,
    baselineSha256,
    expectBaselineSession,
    expectGitSha,
    planPath,
    planSha256,
    pointerId,
    targetId,
    writeBaselinePath: resolvedWriteBaselinePath,
  };
}

export function resolveSemanticPointerSmokeOperationalArtifactPath(
  inputPath: string,
): string {
  assert(
    typeof inputPath === "string" &&
      inputPath.trim().length > 0 &&
      !inputPath.includes("\0"),
    "Smoke operational artifact path is invalid.",
  );
  assert(
    !path.win32.isAbsolute(inputPath) || path.isAbsolute(inputPath),
    "Smoke operational artifact path must use repository-native path syntax.",
  );
  const absolutePath = path.resolve(
    path.isAbsolute(inputPath) ? inputPath : path.join(REPO_ROOT, inputPath),
  );
  const allowed = OPERATIONAL_ARTIFACT_ROOTS.some(({ absolutePath: root }) =>
    isStrictPathDescendant(root, absolutePath),
  );
  assert(
    allowed,
    "Smoke operational artifacts must stay under generated/inside-category-semantic-v2/local/ or generated/inside-category-semantic-v2/production/.",
  );
  return absolutePath;
}

export async function assertSemanticPointerSmokeOperationalArtifactPathSafety(
  artifactPath: string,
): Promise<void> {
  const absolutePath = resolveSemanticPointerSmokeOperationalArtifactPath(
    artifactPath,
  );
  const ignoreContents = await readFile(path.join(REPO_ROOT, ".gitignore"), "utf8");
  const ignoredRules = new Set(
    ignoreContents.split(/\r?\n/u).map((line) => line.trim()),
  );
  for (const { gitignoreRule } of OPERATIONAL_ARTIFACT_ROOTS) {
    assert(
      ignoredRules.has(gitignoreRule),
      `Required operational artifact ignore rule is missing: ${gitignoreRule}`,
    );
  }

  const allowedRoot = OPERATIONAL_ARTIFACT_ROOTS.find(
    ({ absolutePath: root }) => isStrictPathDescendant(root, absolutePath),
  )!;
  const relative = path.relative(
    allowedRoot.absolutePath,
    path.dirname(absolutePath),
  );
  const segments = relative === "" ? [] : relative.split(path.sep);
  let candidate = allowedRoot.absolutePath;
  for (const segment of ["", ...segments]) {
    candidate = segment ? path.join(candidate, segment) : candidate;
    try {
      const stats = await lstat(candidate);
      assert(
        !stats.isSymbolicLink(),
        "Smoke operational artifact path must not traverse symbolic links.",
      );
    } catch (error) {
      if (isMissingPathError(error)) break;
      throw error;
    }
  }
  try {
    const stats = await lstat(absolutePath);
    assert(
      !stats.isSymbolicLink(),
      "Smoke operational artifact file must not be a symbolic link.",
    );
  } catch (error) {
    if (!isMissingPathError(error)) throw error;
  }
}

export function serializeSemanticPointerSmokePublicReport(
  report: unknown,
  forbiddenRawSessionIds: readonly string[],
): string {
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  for (const sessionId of forbiddenRawSessionIds) {
    assertUuid(sessionId, "Cannot redact an invalid smoke session id.");
    assert(
      !serialized.includes(sessionId),
      "Public smoke output attempted to expose a raw scan session id.",
    );
  }
  return serialized;
}

function isStrictPathDescendant(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative.length > 0 &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function isMissingPathError(error: unknown): boolean {
  return (
    isRecord(error) &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

async function loadBaseline(
  baselinePath: string,
  expectedFileHash: string | null,
  expectedBaseUrl: string,
  expectedTargetId: string | null,
  expectedSmokePlan: SemanticPointerSmokePlanBinding,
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
      (parsed.artifactVersion === "1.0" ||
        parsed.artifactVersion === "1.1" ||
        parsed.artifactVersion === "1.2"),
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
  assertSemanticPointerSmokeBaselinePlanCompatibility({
    artifactVersion: parsed.artifactVersion,
    baselineSmokePlan: parsed.smokePlan,
    expectedSmokePlan,
  });
  return {
    artifact: {
      ...(parsed as unknown as SemanticPointerSmokeBaseline),
      baselineMode: parsedBaselineMode,
    },
    fileHash,
  };
}

export function assertSemanticPointerSmokeBaselinePlanCompatibility(input: {
  artifactVersion: "1.0" | "1.1" | "1.2";
  baselineSmokePlan: unknown;
  expectedSmokePlan: SemanticPointerSmokePlanBinding;
}): void {
  if (input.artifactVersion === "1.2") {
    assert(
      isRecord(input.baselineSmokePlan) &&
        stableStringify(input.baselineSmokePlan) ===
          stableStringify(input.expectedSmokePlan),
      "Baseline smoke plan does not match the current hash-bound plan.",
    );
    return;
  }
  assert(
    input.expectedSmokePlan.planHash ===
      semanticPointerSmokePlanBinding(SEMANTIC_POINTER_SMOKE_PLAN).planHash,
    "Baseline artifacts v1.0/v1.1 are compatible only with the built-in frozen-fish smoke plan.",
  );
}

async function loadSmokePlan(
  planPath: string,
): Promise<SemanticPointerSmokePlan> {
  const contents = await readFile(planPath, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error(`Smoke plan ${planPath} is not valid JSON.`);
  }
  return parseSemanticPointerSmokePlan(parsed);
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
      sessionReference: sha256(baseline.sessionId),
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
    sessionReference: sha256(baseline.sessionId),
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
  assert(
    url.username.length === 0 && url.password.length === 0,
    "Base URL must not contain credentials.",
  );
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
  runSemanticPointerLiveSmokeCli(process.argv.slice(2)).catch((error: unknown) => {
    process.stderr.write(error instanceof Error ? `${error.message}\n` : `${String(error)}\n`);
    process.exitCode = 1;
  });
}
