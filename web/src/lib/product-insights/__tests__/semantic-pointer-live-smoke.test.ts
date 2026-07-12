import { describe, expect, it } from "vitest";

import { prioritizeProductsWithInsights } from "@/lib/product-result-ordering";
import type { MatchedProduct } from "@/types/api";
import {
  LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES,
  SEMANTIC_POINTER_SMOKE_CASES,
  assertSemanticPointerSmokeBaselineCommit,
  assertSemanticPointerSmokeSnapshotMatchesBaseline,
  parseSemanticPointerLiveSmokeArgs,
  type SemanticPointerSmokeSnapshot,
  validateSemanticPointerProducts,
} from "../../../../scripts/product-insights/semantic-pointer-live-smoke";

describe("semantic pointer live smoke assertions", () => {
  it("accepts exact canonical barcode matches with insights only on positive controls", () => {
    const products = SEMANTIC_POINTER_SMOKE_CASES.map((expectation) => ({
      barcode: expectation.barcode,
      hasInsight: expectation.shouldHaveInsight,
      id: `mvp_1_${expectation.canonicalProductId}`,
      ...(expectation.shouldHaveInsight
        ? { insight: { text: `distinct ${expectation.label}` } }
        : {}),
      matchType: "barcode",
      name: expectation.label,
      priceFair: 10,
      pricePaid: 999,
    }));

    expect(validateSemanticPointerProducts(products)).toHaveLength(6);
  });

  it("fails closed when cereal receives the fish insight", () => {
    const products = SEMANTIC_POINTER_SMOKE_CASES.map((expectation) => ({
      barcode: expectation.barcode,
      hasInsight:
        expectation.label === "three_grain_cereal_cakes"
          ? true
          : expectation.shouldHaveInsight,
      id: `mvp_1_${expectation.canonicalProductId}`,
      ...(expectation.shouldHaveInsight || expectation.label === "three_grain_cereal_cakes"
        ? { insight: { text: `insight ${expectation.label}` } }
        : {}),
      matchType: "barcode",
      name: expectation.label,
      priceFair: 10,
      pricePaid: 999,
    }));

    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "three_grain_cereal_cakes insight expectation failed",
    );
  });

  it("fails when the true fish and unrelated control collapse to duplicate copy", () => {
    const products = SEMANTIC_POINTER_SMOKE_CASES.map((expectation) => ({
      barcode: expectation.barcode,
      hasInsight: expectation.shouldHaveInsight,
      id: `mvp_1_${expectation.canonicalProductId}`,
      ...(expectation.shouldHaveInsight ? { insight: { text: "same copy" } } : {}),
      matchType: "barcode",
      name: expectation.label,
      priceFair: 10,
      pricePaid: 999,
    }));

    expect(() => validateSemanticPointerProducts(products)).toThrow(
      "Positive control insights must be distinct",
    );
  });

  it("captures the exact known legacy-v1 duplicate fish false positives", () => {
    const products = LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES.map(
      (expectation) => ({
        barcode: expectation.barcode,
        hasInsight: true,
        id: `mvp_1_${expectation.canonicalProductId}`,
        insight: {
          text:
            expectation.label === "unrelated_chocolate_control"
              ? "chocolate copy"
              : "fish copy",
        },
        matchType: "barcode",
        name: expectation.label,
        priceFair: 10,
        pricePaid: 999,
      }),
    );

    expect(() =>
      validateSemanticPointerProducts(
        products,
        LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES,
        "legacy_v1_known_false_positives",
      ),
    ).not.toThrow();

    products[5]!.insight.text = "different fish copy";
    expect(() =>
      validateSemanticPointerProducts(
        products,
        LEGACY_V1_SEMANTIC_POINTER_SMOKE_CASES,
        "legacy_v1_known_false_positives",
      ),
    ).toThrow("does not carry the exact repeated fish insight");
  });

  it("requires an independently supplied sha256 binding for baseline comparison", () => {
    expect(() =>
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
        "--baseline",
        "/tmp/baseline.json",
      ]),
    ).toThrow("--baseline and --baseline-sha256 must be supplied together");

    expect(
      parseSemanticPointerLiveSmokeArgs([
        "--base-url",
        "http://127.0.0.1:3011",
        "--baseline",
        "/tmp/baseline.json",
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
        "--baseline-mode",
        "legacy_v1_known_false_positives",
        "--target-id",
        "production:test",
        "--write-baseline",
        "/tmp/baseline.json",
      ]).baselineMode,
    ).toBe("legacy_v1_known_false_positives");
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
    ).toThrow("does not prove the known fish false positive");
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

function transitionSnapshot(legacyFalsePositives: boolean): SemanticPointerSmokeSnapshot {
  const receiptProducts = SEMANTIC_POINTER_SMOKE_CASES.map((expectation) => {
    const knownFalsePositive = !expectation.shouldHaveInsight;
    const hasInsight = expectation.shouldHaveInsight ||
      (legacyFalsePositives && knownFalsePositive);
    return {
      barcode: expectation.barcode,
      hasInsight,
      id: `mvp_1_${expectation.canonicalProductId}`,
      insight: hasInsight
        ? {
            category: "why",
            reasonCategory:
              expectation.label === "unrelated_chocolate_control"
                ? "chocolate"
                : "fish",
            text:
              expectation.label === "unrelated_chocolate_control"
                ? "chocolate copy"
                : "fish copy",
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
