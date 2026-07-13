import { describe, expect, it } from "vitest";

import { projectUniqueInsightDisplay } from "@/lib/product-insight-presentation";
import { prioritizeProductsWithInsights } from "@/lib/product-result-ordering";
import type { MatchedProduct } from "@/types/api";
import {
  LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES,
  SEMANTIC_POINTER_SMOKE_CASES,
  SEMANTIC_POINTER_SMOKE_PLAN,
  assertSemanticPointerSmokeOperationalArtifactPathSafety,
  assertSemanticPointerSmokeBaselineCommit,
  assertSemanticPointerSmokeHealth,
  assertSemanticPointerSmokeBaselinePlanCompatibility,
  assertSemanticPointerSmokePlanBinding,
  assertSemanticPointerSmokeSnapshotMatchesBaseline,
  parseSemanticPointerLiveSmokeArgs,
  resolveSemanticPointerSmokeOperationalArtifactPath,
  serializeSemanticPointerSmokePublicReport,
  type SemanticPointerSmokeSnapshot,
  validateSemanticPointerProducts,
} from "../../../../scripts/product-insights/semantic-pointer-live-smoke";
import {
  FROZEN_FISH_APPROVED_INSIGHT_TEXT,
  FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT,
  SEMANTIC_POINTER_SMOKE_PLAN_VERSION,
  parseSemanticPointerSmokePlan,
  semanticPointerSmokeDisplayBodyHash,
  semanticPointerSmokeInsightIdentity,
  semanticPointerSmokePlanBinding,
  type SemanticPointerSmokeNegativePostState,
  type SemanticPointerSmokePlan,
} from "../../../../scripts/product-insights/semantic-pointer-smoke-plan";

const GENERIC_TARGET_TEXT = "approved coffee target copy";
const GENERIC_UNRELATED_TEXT = "approved unrelated pointer copy";
const GENERIC_PLAN_SHA256 = `sha256:${"a".repeat(64)}`;
const LOCAL_BASELINE_PATH =
  "generated/inside-category-semantic-v2/local/baseline.json";
const PRODUCTION_BASELINE_PATH =
  "generated/inside-category-semantic-v2/production/baseline.json";
const GENERIC_PLAN_CLI_ARGS = [
  "--plan",
  "/tmp/coffee-smoke-plan.json",
  "--plan-sha256",
  GENERIC_PLAN_SHA256,
  "--pointer",
  "coffee",
] as const;

describe("semantic pointer live smoke assertions", () => {
  it("accepts exact canonical barcode matches with insights only on positive controls", () => {
    const products = productsForPlan(
      SEMANTIC_POINTER_SMOKE_PLAN,
      FROZEN_FISH_APPROVED_INSIGHT_TEXT,
    );

    expect(validateSemanticPointerProducts(products)).toHaveLength(6);
  });

  it("rejects target positives that agree with each other but not the approved identity", () => {
    const base = genericPlan();
    const plan = parseSemanticPointerSmokePlan({
      ...base,
      cases: [
        ...base.cases,
        {
          barcode: "7290000000004",
          canonicalProductId: "4",
          label: "second_coffee_positive",
          role: "target_positive",
          shouldShowInsight: false,
        },
      ],
    });
    const products = productsForPlan(plan, GENERIC_TARGET_TEXT);
    for (const expectation of plan.cases.filter(
      ({ role }) => role === "target_positive",
    )) {
      const product = products.find(
        ({ barcode }) => barcode === expectation.barcode,
      )!;
      product.insight = {
        category: "why",
        reasonCategory: "coffee",
        text: "same but unapproved target copy",
      };
    }

    expect(() => validateSemanticPointerProducts(products, plan)).toThrow(
      "does not match the approved target coffee insight identity",
    );
  });

  it("binds target category, reason category, and exact text independently", () => {
    const mutations = [
      (product: ReturnType<typeof productsForPlan>[number]) => {
        product.insight!.category = "wrong category";
      },
      (product: ReturnType<typeof productsForPlan>[number]) => {
        product.insight!.reasonCategory = "wrong_reason";
      },
      (product: ReturnType<typeof productsForPlan>[number]) => {
        product.insight!.text = `${product.insight!.text} `;
      },
    ];

    for (const mutate of mutations) {
      const products = productsForPlan(
        SEMANTIC_POINTER_SMOKE_PLAN,
        FROZEN_FISH_APPROVED_INSIGHT_TEXT,
      );
      mutate(products[0]!);
      expect(() => validateSemanticPointerProducts(products)).toThrow(
        "does not match the approved target frozen_fish insight identity",
      );
    }
  });

  it("fails closed when cereal receives the target fish insight", () => {
    const products = productsForPlan(
      SEMANTIC_POINTER_SMOKE_PLAN,
      FROZEN_FISH_APPROVED_INSIGHT_TEXT,
    );
    products[5]!.hasInsight = true;
    products[5]!.insight = structuredClone(products[0]!.insight);

    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "three_grain_cereal_cakes must have no insight after the frozen_fish transition",
    );
  });

  it("retains strict no-insight behavior for every fish negative", () => {
    const products = productsForPlan(
      SEMANTIC_POINTER_SMOKE_PLAN,
      FROZEN_FISH_APPROVED_INSIGHT_TEXT,
    );
    const cereal = products.find(
      ({ barcode }) => barcode === "7290112340122",
    )!;
    cereal.hasInsight = true;
    cereal.insight = {
      category: "why",
      reasonCategory: "breakfast_cereal",
      text: "distinct cereal insight",
    };

    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "three_grain_cereal_cakes must have no insight after the frozen_fish transition",
    );
  });

  it("rejects the deprecated loose unrelated-insight policy", () => {
    const plan = genericPlan();
    const malformed = structuredClone(plan) as unknown as {
      cases: Array<{ postState?: { policy: string } }>;
    };
    malformed.cases[1]!.postState = {
      policy: "target_absent_unrelated_allowed",
    };

    expect(() => parseSemanticPointerSmokePlan(malformed)).toThrow(
      "postState policy is invalid",
    );
  });

  it("requires an exact unrelated identity when that negative policy is selected", () => {
    const exactText = "bound breakfast insight";
    const exactIdentity = semanticPointerSmokeInsightIdentity({
      category: "why",
      reasonCategory: "breakfast_cereal",
      text: exactText,
    });
    const plan = genericPlan({
      insightIdentity: exactIdentity,
      policy: "exact_unrelated_insight",
    });
    const products = productsForPlan(plan, GENERIC_TARGET_TEXT);
    const negative = products.find(
      ({ barcode }) => barcode === "7290000000002",
    )!;
    negative.hasInsight = true;
    negative.insight = {
      category: "why",
      reasonCategory: "breakfast_cereal",
      text: exactText,
    };

    expect(() => validateSemanticPointerProducts(products, plan)).not.toThrow();
    negative.insight.text = `${exactText} drift`;
    expect(() => validateSemanticPointerProducts(products, plan)).toThrow(
      "does not match its exact bound unrelated insight identity",
    );
  });

  it("fails when the true fish and unrelated control collapse to duplicate copy", () => {
    const products = productsForPlan(
      SEMANTIC_POINTER_SMOKE_PLAN,
      FROZEN_FISH_APPROVED_INSIGHT_TEXT,
    );
    products[1]!.insight = structuredClone(products[0]!.insight);

    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "unrelated_chocolate_control collapsed to the target frozen_fish insight",
    );
  });

  it("rejects any unrelated-positive insight outside its exact approved identity", () => {
    const products = productsForPlan(
      SEMANTIC_POINTER_SMOKE_PLAN,
      FROZEN_FISH_APPROVED_INSIGHT_TEXT,
    );
    const chocolate = products[1]!;

    chocolate.insight!.text = `${chocolate.insight!.text} drift`;
    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "unrelated_chocolate_control does not match its approved unrelated insight identity",
    );

    chocolate.insight = {
      category: "wrong category",
      reasonCategory: "market_concentration",
      text: FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT,
    };
    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "unrelated_chocolate_control does not match its approved unrelated insight identity",
    );
  });

  it("binds duplicate target insights to the Unique Insight Display projection", () => {
    const base = genericPlan();
    const plan = parseSemanticPointerSmokePlan({
      ...base,
      cases: [
        ...base.cases,
        {
          barcode: "7290000000004",
          canonicalProductId: "4",
          label: "second_coffee_positive",
          role: "target_positive",
          shouldShowInsight: false,
        },
      ],
    });
    const rawProducts = productsForPlan(plan, GENERIC_TARGET_TEXT).map(
      ({ showInsight, ...product }) => {
        void showInsight;
        return product;
      },
    );
    const products = projectUniqueInsightDisplay(
      rawProducts as unknown as MatchedProduct[],
    );

    expect(products.map(({ showInsight }) => showInsight)).toEqual([
      true,
      false,
      true,
      false,
    ]);
    expect(() => validateSemanticPointerProducts(products, plan)).not.toThrow();

    products[3]!.showInsight = true;
    expect(() => validateSemanticPointerProducts(products, plan)).toThrow(
      "second_coffee_positive showInsight must be false",
    );

    products[3]!.showInsight = false;
    products[2]!.showInsight = false;
    expect(() => validateSemanticPointerProducts(products, plan)).toThrow(
      "unrelated_positive showInsight must be true",
    );
  });

  it("derives Unique Insight Display from the normalized body rather than raw text or metadata", () => {
    const firstBody = "מחיר  קפה\u00a0יקר";
    const equivalentBody = "מחיר קפה יקר";
    const firstIdentity = semanticPointerSmokeInsightIdentity({
      category: "why",
      reasonCategory: "first_reason",
      text: firstBody,
    });
    const secondIdentity = semanticPointerSmokeInsightIdentity({
      category: "different-category",
      reasonCategory: "different_reason",
      text: equivalentBody,
    });
    expect(firstIdentity.textSha256).not.toBe(secondIdentity.textSha256);
    expect(firstIdentity.displayBodySha256).toBe(
      secondIdentity.displayBodySha256,
    );
    expect(semanticPointerSmokeDisplayBodyHash(firstBody)).toBe(
      semanticPointerSmokeDisplayBodyHash(equivalentBody),
    );

    const base = genericPlan();
    const plan = parseSemanticPointerSmokePlan({
      ...base,
      cases: [
        base.cases[0],
        base.cases[1],
        {
          ...base.cases[2],
          insightIdentity: firstIdentity,
          label: "normalized_body_first",
        },
        {
          barcode: "7290000000004",
          canonicalProductId: "4",
          insightIdentity: secondIdentity,
          label: "normalized_body_duplicate",
          role: "unrelated_positive",
          shouldShowInsight: false,
        },
      ],
    });
    const products = productsForPlan(plan, GENERIC_TARGET_TEXT);
    products[2]!.insight = {
      category: firstIdentity.category ?? undefined,
      reasonCategory: firstIdentity.reasonCategory ?? undefined,
      text: firstBody,
    };
    products[3]!.insight = {
      category: secondIdentity.category ?? undefined,
      reasonCategory: secondIdentity.reasonCategory ?? undefined,
      text: equivalentBody,
    };

    expect(() => validateSemanticPointerProducts(products, plan)).not.toThrow();
    const projected = projectUniqueInsightDisplay(
      products.map(({ showInsight, ...product }) => {
        void showInsight;
        return product;
      }) as unknown as MatchedProduct[],
    );
    expect(projected.map(({ showInsight }) => showInsight)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it("captures the exact known legacy-v1 duplicate fish false positives", () => {
    const products = projectUniqueInsightDisplay(
      LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES.map((expectation) => ({
        barcode: expectation.barcode,
        hasInsight: true,
        id: `mvp_1_${expectation.canonicalProductId}`,
        insight: {
          category: "למה זה יקר",
          reasonCategory:
            expectation.label === "unrelated_chocolate_control"
              ? "market_concentration"
              : "import_tax",
          text: expectation.label === "unrelated_chocolate_control"
            ? FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT
            : FROZEN_FISH_APPROVED_INSIGHT_TEXT,
        },
        matchType: "barcode",
        name: expectation.label,
        priceFair: 10,
        pricePaid: 999,
      })) as unknown as MatchedProduct[],
    );

    expect(products.map(({ showInsight }) => showInsight)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);

    expect(() =>
      validateSemanticPointerProducts(
        products,
        LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES,
        "legacy_v1_known_false_positives",
      ),
    ).not.toThrow();

    products[5]!.insight!.text = "different fish copy";
    expect(() =>
      validateSemanticPointerProducts(
        products,
        LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES,
        "legacy_v1_known_false_positives",
      ),
    ).toThrow("does not carry the exact target frozen_fish insight");
  });

  it("requires an independently supplied sha256 binding for baseline comparison", () => {
    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "https://user:secret@example.test",
        ...GENERIC_PLAN_CLI_ARGS,
      ]),
    ).toThrow("Base URL must not contain credentials");

    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
        ...GENERIC_PLAN_CLI_ARGS,
        "--baseline",
        LOCAL_BASELINE_PATH,
      ]),
    ).toThrow("--baseline and --baseline-sha256 must be supplied together");

    expect(
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
        ...GENERIC_PLAN_CLI_ARGS,
        "--baseline",
        LOCAL_BASELINE_PATH,
        "--baseline-sha256",
        `sha256:${"a".repeat(64)}`,
        "--expect-baseline-session",
        "invalidated",
        "--expect-git-sha",
        "abc123",
        "--target-id",
        "local:test-db",
      ]).expectBaselineSession,
    ).toBe("invalidated");

    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "https://example.test",
        "--target-id",
        "production:test",
        "--write-baseline",
        "/tmp/baseline.json",
      ]),
    ).toThrow("--baseline-mode is required with --write-baseline");

    expect(
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "https://example.test",
        ...GENERIC_PLAN_CLI_ARGS,
        "--baseline-mode",
        "legacy_v1_known_false_positives",
        "--target-id",
        "production:test",
        "--write-baseline",
        PRODUCTION_BASELINE_PATH,
      ]).baselineMode,
    ).toBe("legacy_v1_known_false_positives");
  });

  it.each([
    "/tmp/baseline.json",
    "docs/data/baseline.json",
    "generated/inside-category-semantic-v2/local/../escaped.json",
    "generated/inside-category-semantic-v2/locality/baseline.json",
    "generated/inside-category-semantic-v2/local",
    "C:\\temp\\baseline.json",
  ])("rejects unsafe operational artifact path %s", (artifactPath) => {
    expect(() =>
      resolveSemanticPointerSmokeOperationalArtifactPath(artifactPath),
    ).toThrow(/operational artifact path|operational artifacts/u);
  });

  it("accepts only files beneath the ignored operational roots", () => {
    for (const artifactPath of [LOCAL_BASELINE_PATH, PRODUCTION_BASELINE_PATH]) {
      const resolved = resolveSemanticPointerSmokeOperationalArtifactPath(
        artifactPath,
      );
      expect(resolved).toMatch(
        /\/generated\/inside-category-semantic-v2\/(?:local|production)\/baseline\.json$/u,
      );
    }
  });

  it("verifies both operational roots remain ignored before artifact I/O", async () => {
    await expect(
      assertSemanticPointerSmokeOperationalArtifactPathSafety(
        LOCAL_BASELINE_PATH,
      ),
    ).resolves.toBeUndefined();
    await expect(
      assertSemanticPointerSmokeOperationalArtifactPathSafety(
        PRODUCTION_BASELINE_PATH,
      ),
    ).resolves.toBeUndefined();
  });

  it("serializes only hash references and rejects accidental raw session output", () => {
    const sessionId = "123e4567-e89b-42d3-a456-426614174000";
    const safe = serializeSemanticPointerSmokePublicReport(
      {
        priorSessionProof: {
          sessionReference: `sha256:${"a".repeat(64)}`,
          state: "invalidated",
        },
        sessionReference: `sha256:${"b".repeat(64)}`,
      },
      [sessionId],
    );
    expect(safe).not.toContain(sessionId);
    expect(safe).toContain("sessionReference");

    expect(() =>
      serializeSemanticPointerSmokePublicReport(
        { nested: { sessionId } },
        [sessionId],
      ),
    ).toThrow("attempted to expose a raw scan session id");
  });

  it("requires explicit generic plan, plan hash, and pointer bindings", () => {
    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
      ]),
    ).toThrow("--plan is required for the generic semantic pointer smoke");

    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
        "--plan",
        "/tmp/coffee-smoke-plan.json",
      ]),
    ).toThrow("--plan-sha256 is required for the generic semantic pointer smoke");

    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
        "--plan",
        "/tmp/coffee-smoke-plan.json",
        "--plan-sha256",
        GENERIC_PLAN_SHA256,
      ]),
    ).toThrow("--pointer is required for the generic semantic pointer smoke");
  });

  it("rejects a smoke plan whose canonical hash or target pointer mismatches", () => {
    const plan = genericPlan();
    const binding = semanticPointerSmokePlanBinding(plan);

    expect(() =>
      assertSemanticPointerSmokePlanBinding({
        expectedPlanSha256: GENERIC_PLAN_SHA256,
        expectedPointerId: "coffee",
        plan,
      }),
    ).toThrow("Smoke plan hash mismatch");
    expect(() =>
      assertSemanticPointerSmokePlanBinding({
        expectedPlanSha256: binding.planHash,
        expectedPointerId: "tea",
        plan,
      }),
    ).toThrow("Smoke plan pointer mismatch");
    expect(
      assertSemanticPointerSmokePlanBinding({
        expectedPlanSha256: binding.planHash,
        expectedPointerId: "coffee",
        plan,
      }),
    ).toEqual(binding);
  });

  it("fails health preflight unless database, schema, and required tables are ready", () => {
    const ready = {
      database: {
        reachable: true,
        requiredTablesReady: true,
        schemaReady: true,
      },
      status: "ok",
    };

    expect(() => assertSemanticPointerSmokeHealth(ready)).not.toThrow();
    expect(() =>
      assertSemanticPointerSmokeHealth({
        ...ready,
        database: { ...ready.database, reachable: false },
      }),
    ).toThrow("database.reachable=true");
    expect(() =>
      assertSemanticPointerSmokeHealth({
        ...ready,
        database: { ...ready.database, schemaReady: false },
      }),
    ).toThrow("database.schemaReady=true");
    expect(() =>
      assertSemanticPointerSmokeHealth({
        ...ready,
        database: { ...ready.database, requiredTablesReady: false },
      }),
    ).toThrow("database.requiredTablesReady=true");
    expect(() =>
      assertSemanticPointerSmokeHealth({
        ...ready,
        database: {
          reachable: true,
          schemaReady: true,
        },
      }),
    ).toThrow("database.requiredTablesReady=true");
  });

  it("allows only the four intended legacy-v1 insight removals", () => {
    const baseline = transitionSnapshot(true);
    const current = transitionSnapshot(false);

    expect(() =>
      assertSemanticPointerSmokeSnapshotMatchesBaseline(
        baseline,
        current,
        "legacy_v1_known_false_positives",
      ),
    ).not.toThrow();

    (current.scan.products[2] as { priceFair: number }).priceFair = 99;
    expect(() =>
      assertSemanticPointerSmokeSnapshotMatchesBaseline(
        baseline,
        current,
        "legacy_v1_known_false_positives",
      ),
    ).toThrow("Post-migration API contract drifted");

    const invalidBaseline = transitionSnapshot(true);
    const cereal = invalidBaseline.scan.products[5] as {
      hasInsight: boolean;
      insight: unknown;
    };
    cereal.hasInsight = false;
    cereal.insight = null;
    expect(() =>
      assertSemanticPointerSmokeSnapshotMatchesBaseline(
        invalidBaseline,
        transitionSnapshot(false),
        "legacy_v1_known_false_positives",
      ),
    ).toThrow("does not prove the target frozen_fish false positive");
  });

  it("validates plan roles, duplicate identities, and deterministic plan hashes", () => {
    const plan = genericPlan();
    const reversed = { ...plan, cases: [...plan.cases].reverse() };
    const binding = semanticPointerSmokePlanBinding(plan);

    expect(
      semanticPointerSmokeInsightIdentity({
        category: "למה זה יקר",
        reasonCategory: "import_tax",
        text: FROZEN_FISH_APPROVED_INSIGHT_TEXT,
      }),
    ).toEqual(SEMANTIC_POINTER_SMOKE_PLAN.approvedTargetInsight);
    const frozenChocolateControl = SEMANTIC_POINTER_SMOKE_PLAN.cases.find(
      ({ role }) => role === "unrelated_positive",
    );
    expect(frozenChocolateControl?.role).toBe("unrelated_positive");
    if (frozenChocolateControl?.role !== "unrelated_positive") {
      throw new Error("Frozen-fish plan lost its unrelated-positive control.");
    }
    expect(
      semanticPointerSmokeInsightIdentity({
        category: "למה זה יקר",
        reasonCategory: "market_concentration",
        text: FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT,
      }),
    ).toEqual(frozenChocolateControl.insightIdentity);
    expect(
      SEMANTIC_POINTER_SMOKE_PLAN.cases
        .filter(({ role }) => role === "target_negative")
        .map((entry) => ({
          policy: entry.role === "target_negative"
            ? entry.postState.policy
            : null,
          transition: entry.role === "target_negative"
            ? entry.transition
            : null,
        })),
    ).toEqual(
      Array.from({ length: 4 }, () => ({
        policy: "no_insight",
        transition: "legacy_target_false_positive",
      })),
    );

    expect(binding).toMatchObject({
      planId: "coffee_dynamic_smoke_v1",
      targetPointerId: "coffee",
      planHash: expect.stringMatching(/^sha256:[a-f0-9]{64}$/u),
    });
    expect(semanticPointerSmokePlanBinding(reversed).planHash).not.toBe(
      binding.planHash,
    );
    expect(
      semanticPointerSmokePlanBinding({
        ...plan,
        approvedTargetInsight: {
          ...plan.approvedTargetInsight,
          textSha256: `sha256:${"a".repeat(64)}`,
        },
      }).planHash,
    ).not.toBe(binding.planHash);
    expect(
      semanticPointerSmokePlanBinding({
        ...plan,
        cases: plan.cases.map((entry) =>
          entry.role === "unrelated_positive"
            ? {
                ...entry,
                insightIdentity: {
                  ...entry.insightIdentity,
                  textSha256: `sha256:${"b".repeat(64)}`,
                },
              }
            : entry,
        ),
      }).planHash,
    ).not.toBe(binding.planHash);
    expect(() =>
      parseSemanticPointerSmokePlan({
        ...plan,
        cases: plan.cases.map((entry, index) =>
          index === 1 ? { ...entry, barcode: plan.cases[0]!.barcode } : entry,
        ),
      }),
    ).toThrow("duplicate barcode");
    expect(() =>
      parseSemanticPointerSmokePlan({
        ...plan,
        cases: plan.cases.filter(({ role }) => role !== "target_negative"),
      }),
    ).toThrow("requires at least one target_negative");

    const missingPositiveDisplayPolicy = structuredClone(plan);
    delete (missingPositiveDisplayPolicy.cases[0] as {
      shouldShowInsight?: boolean;
    }).shouldShowInsight;
    expect(() =>
      parseSemanticPointerSmokePlan(missingPositiveDisplayPolicy),
    ).toThrow("requires explicit shouldShowInsight");

    const selfApprovedWrongDisplay = structuredClone(plan);
    selfApprovedWrongDisplay.cases[0]!.shouldShowInsight = false;
    expect(() =>
      parseSemanticPointerSmokePlan(selfApprovedWrongDisplay),
    ).toThrow("shouldShowInsight must be true from the exact ordered insight identities");

    const missingUnrelatedIdentity = structuredClone(plan);
    const unrelatedCase = missingUnrelatedIdentity.cases.find(
      ({ role }) => role === "unrelated_positive",
    ) as { insightIdentity?: unknown };
    delete unrelatedCase.insightIdentity;
    expect(() =>
      parseSemanticPointerSmokePlan(missingUnrelatedIdentity),
    ).toThrow("keys must be exactly");

    const malformedNegative = structuredClone(plan);
    delete (malformedNegative.cases[1] as { transition?: string }).transition;
    expect(() => parseSemanticPointerSmokePlan(malformedNegative)).toThrow(
      "keys must be exactly",
    );

    const missingNegativeDisplayPolicy = structuredClone(plan);
    delete (missingNegativeDisplayPolicy.cases[1] as {
      shouldShowInsight?: boolean;
    }).shouldShowInsight;
    expect(() =>
      parseSemanticPointerSmokePlan(missingNegativeDisplayPolicy),
    ).toThrow("target_negative requires explicit shouldShowInsight");

    expect(() =>
      genericPlan({
        insightIdentity: plan.approvedTargetInsight,
        policy: "exact_unrelated_insight",
      }),
    ).toThrow("exact unrelated identity must differ");
  });

  it("supports dynamic plans and binds new baselines while retaining v1.0/v1.1 fish compatibility", () => {
    const plan = genericPlan();
    expect(
      validateSemanticPointerProducts(
        productsForPlan(plan, GENERIC_TARGET_TEXT),
        plan,
      ),
    ).toHaveLength(3);
    const genericBinding = semanticPointerSmokePlanBinding(plan);
    const fishBinding = semanticPointerSmokePlanBinding(
      SEMANTIC_POINTER_SMOKE_PLAN,
    );

    expect(() =>
      assertSemanticPointerSmokeBaselinePlanCompatibility({
        artifactVersion: "1.2",
        baselineSmokePlan: genericBinding,
        expectedSmokePlan: genericBinding,
      }),
    ).not.toThrow();
    expect(() =>
      assertSemanticPointerSmokeBaselinePlanCompatibility({
        artifactVersion: "1.2",
        baselineSmokePlan: fishBinding,
        expectedSmokePlan: genericBinding,
      }),
    ).toThrow("does not match the current hash-bound plan");
    for (const artifactVersion of ["1.0", "1.1"] as const) {
      expect(() =>
        assertSemanticPointerSmokeBaselinePlanCompatibility({
          artifactVersion,
          baselineSmokePlan: undefined,
          expectedSmokePlan: fishBinding,
        }),
      ).not.toThrow();
      expect(() =>
        assertSemanticPointerSmokeBaselinePlanCompatibility({
          artifactVersion,
          baselineSmokePlan: undefined,
          expectedSmokePlan: genericBinding,
        }),
      ).toThrow("compatible only with the built-in frozen-fish smoke plan");
    }
  });

  it("binds the baseline and current service to the exact expected commit", () => {
    expect(() =>
      assertSemanticPointerSmokeBaselineCommit("old-sha", "new-sha", "new-sha"),
    ).toThrow("Pre-migration baseline commit old-sha does not match expected deployed commit new-sha");

    expect(() =>
      assertSemanticPointerSmokeBaselineCommit("new-sha", "new-sha", null),
    ).toThrow("Current deployed commit missing does not match expected deployed commit new-sha");

    expect(() =>
      assertSemanticPointerSmokeBaselineCommit("new-sha", "new-sha", "new-sha"),
    ).not.toThrow();
  });

  it.each([
    ["ordered product identity", (snapshot: SemanticPointerSmokeSnapshot) => {
      snapshot.scan.products.reverse();
    }],
    ["fair price", (snapshot: SemanticPointerSmokeSnapshot) => {
      (snapshot.scan.products[0] as { priceFair: number }).priceFair = 11;
    }],
    ["totals and savings", (snapshot: SemanticPointerSmokeSnapshot) => {
      (snapshot.scan.summary as { frayerTax: number }).frayerTax = 1;
    }],
    ["unrelated insight identity", (snapshot: SemanticPointerSmokeSnapshot) => {
      (
        snapshot.scan.products[1] as {
          insight: { text: string };
        }
      ).insight.text = "changed chocolate copy";
    }],
  ])("fails when the post-migration snapshot changes %s", (_label, mutate) => {
    const baseline = smokeSnapshot();
    const current = structuredClone(baseline);
    mutate(current);

    expect(() =>
      assertSemanticPointerSmokeSnapshotMatchesBaseline(baseline, current),
    ).toThrow("Post-migration API contract drifted");
  });
});

function genericPlan(
  postState: SemanticPointerSmokeNegativePostState = { policy: "no_insight" },
): SemanticPointerSmokePlan {
  return parseSemanticPointerSmokePlan({
    approvedTargetInsight: semanticPointerSmokeInsightIdentity({
      category: "why",
      reasonCategory: "coffee",
      text: GENERIC_TARGET_TEXT,
    }),
    artifactKind: "semantic_pointer_live_smoke_plan",
    artifactVersion: SEMANTIC_POINTER_SMOKE_PLAN_VERSION,
    planId: "coffee_dynamic_smoke_v1",
    targetPointerId: "coffee",
    cases: [
      {
        barcode: "7290000000001",
        canonicalProductId: "1",
        label: "coffee_positive",
        role: "target_positive",
        shouldShowInsight: true,
      },
      {
        barcode: "7290000000002",
        canonicalProductId: "2",
        label: "coffee_hostile_negative",
        postState,
        role: "target_negative",
        shouldShowInsight: postState.policy !== "no_insight",
        transition: "stable",
      },
      {
        barcode: "7290000000003",
        canonicalProductId: "3",
        insightIdentity: semanticPointerSmokeInsightIdentity({
          category: "why",
          reasonCategory: "unrelated_pointer",
          text: GENERIC_UNRELATED_TEXT,
        }),
        label: "unrelated_positive",
        role: "unrelated_positive",
        shouldShowInsight: true,
      },
    ],
  });
}

function productsForPlan(plan: SemanticPointerSmokePlan, targetText: string) {
  return plan.cases.map((expectation) => {
    const target = expectation.role === "target_positive";
    const unrelated = expectation.role === "unrelated_positive";
    const hasInsight = target || unrelated;
    return {
      barcode: expectation.barcode,
      hasInsight,
      id: `mvp_1_${expectation.canonicalProductId}`,
      insight: hasInsight
        ? {
            category: target
              ? (plan.approvedTargetInsight.category ?? undefined)
              : expectation.role === "unrelated_positive"
                ? (expectation.insightIdentity.category ?? undefined)
                : "why",
            reasonCategory: target
              ? (plan.approvedTargetInsight.reasonCategory ?? undefined)
              : expectation.role === "unrelated_positive"
                ? (expectation.insightIdentity.reasonCategory ?? undefined)
                : "unrelated_pointer",
            text: target
              ? targetText
              : plan.targetPointerId === "frozen_fish"
                ? FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT
                : GENERIC_UNRELATED_TEXT,
          }
        : null,
      matchType: "barcode",
      name: expectation.label,
      priceFair: 10,
      pricePaid: 999,
      showInsight:
        expectation.shouldShowInsight,
    };
  });
}

function transitionSnapshot(legacyFalsePositives: boolean): SemanticPointerSmokeSnapshot {
  const receiptProducts = SEMANTIC_POINTER_SMOKE_CASES.map((expectation) => {
    const knownFalsePositive =
      expectation.role === "target_negative" &&
      expectation.transition === "legacy_target_false_positive";
    const hasInsight = expectation.shouldHaveInsight ||
      (legacyFalsePositives && knownFalsePositive);
    return {
      barcode: expectation.barcode,
      hasInsight,
      id: `mvp_1_${expectation.canonicalProductId}`,
      insight: hasInsight
        ? {
            category: "למה זה יקר",
            reasonCategory:
              expectation.label === "unrelated_chocolate_control"
                ? "market_concentration"
                : "import_tax",
            text:
              expectation.label === "unrelated_chocolate_control"
                ? FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT
                : FROZEN_FISH_APPROVED_INSIGHT_TEXT,
          }
        : null,
      matchType: "barcode",
      name: expectation.label,
      priceFair: 10,
      pricePaid: 999,
      showInsight: expectation.shouldShowInsight,
    };
  });
  const products = prioritizeProductsWithInsights(
    receiptProducts as unknown as MatchedProduct[],
  );
  const response = {
    capabilityFlags: { matchingMode: "exact_and_alias_only" },
    intake: { evidenceStatus: "demo_only_not_ocr_or_live_proof" },
    products,
    snapshotDate: "2026-06-29",
    store: { chain: "manual-demo" },
    summary: {
      fairTotal: 60,
      frayerTax: 5934,
      matchedCount: 6,
      paidTotal: 5994,
    },
    unmatchedProducts: [],
  };
  return {
    chat: products.map((product, page) => ({
      isFinalPage: page === products.length - 1,
      page,
      products: [structuredClone(product)],
      totalPages: products.length,
    })),
    persisted: structuredClone(response),
    scan: structuredClone(response),
    share: {
      byteLength: legacyFalsePositives ? 1500 : 1400,
      contentType: "image/png",
      sha256: legacyFalsePositives
        ? `sha256:${"c".repeat(64)}`
        : `sha256:${"d".repeat(64)}`,
    },
  };
}

function smokeSnapshot(): SemanticPointerSmokeSnapshot {
  const products = [
    {
      barcode: "fish",
      hasInsight: true,
      id: "mvp_1_13089",
      insight: { category: "why", reasonCategory: "fish", text: "fish" },
      name: "fish",
      priceFair: 9.9,
      pricePaid: 999,
    },
    {
      barcode: "chocolate",
      hasInsight: true,
      id: "mvp_2_14651",
      insight: {
        category: "why",
        reasonCategory: "chocolate",
        text: "chocolate",
      },
      name: "chocolate",
      priceFair: 3.9,
      pricePaid: 999,
    },
  ];
  const response = {
    capabilityFlags: { matchingMode: "exact_and_alias_only" },
    intake: { evidenceStatus: "demo_only_not_ocr_or_live_proof" },
    products,
    snapshotDate: "2026-06-29",
    store: { chain: "manual-demo" },
    summary: {
      fairTotal: 13.8,
      frayerTax: 1984.2,
      matchedCount: 2,
      paidTotal: 1998,
    },
    unmatchedProducts: [],
  };
  return {
    chat: [
      { isFinalPage: false, page: 0, products: [products[0]], totalPages: 2 },
      { isFinalPage: true, page: 1, products: [products[1]], totalPages: 2 },
    ],
    persisted: structuredClone(response),
    scan: structuredClone(response),
    share: {
      byteLength: 1234,
      contentType: "image/png",
      sha256: `sha256:${"b".repeat(64)}`,
    },
  };
}
