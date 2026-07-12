import { describe, expect, it } from "vitest";

import { INSIGHT_POINTER_EXPANDED_SPECS } from "../insight-pointer-expanded-catalog";
import {
  classifySemanticPointerEvidence,
  validateSemanticPointerSpec,
  type SemanticPointerSourceAlias,
  type SemanticPointerV2Spec,
} from "../semantic-pointer-classifier";

const frozenFishSpec = requiredFrozenFishSpec();

describe("semantic pointer classifier", () => {
  it("blocks the client cereal case instead of letting a truncated source alias establish fish identity", () => {
    const decision = classifyFrozenFish(
      "פריכיות טעימות 3דגנים135",
      sourceAlias("sp_cereal", "פריכיות הטעימות 3 דג"),
    );

    expect(decision).toMatchObject({
      aggregateStatus: "blocked",
      importable: false,
      canonical: {
        result: "contradiction",
        matchedNegativeClauseIds: ["cereal_or_grain"],
      },
    });
  });

  it("requires canonical fish identity and frozen state for automatic eligibility", () => {
    expect(
      classifyFrozenFish(
        "פילה דג סלמון קפוא",
        sourceAlias("sp_frozen", "פילה דג סלמון קפוא"),
      ),
    ).toMatchObject({
      aggregateStatus: "eligible",
      importable: true,
      canonical: { result: "pass" },
      sourceAggregate: "support",
    });

    expect(
      classifyFrozenFish(
        "פילה סלמון",
        sourceAlias("sp_source_says_frozen", "פילה סלמון קפוא"),
      ),
    ).toMatchObject({
      aggregateStatus: "review_required",
      importable: false,
      canonical: { result: "missing_fact" },
      sourceAggregate: "support",
    });

    expect(
      classifyFrozenFish("פילה קפוא", sourceAlias("sp_bare_fillet", "פילה קפוא")),
    ).toMatchObject({
      aggregateStatus: "review_required",
      importable: false,
      canonical: { result: "ambiguous" },
    });
  });

  it.each([
    "פילה לברק קפוא",
    "פילה אלתית קפוא",
    "פילה סול קפוא",
    "פילה פורל ים קפוא",
    "פילה סלומון קפוא ללא עור",
  ])("recognizes a reviewed exact fish-species variant in %s", (canonicalName) => {
    expect(classifyFrozenFish(canonicalName)).toMatchObject({
      aggregateStatus: "eligible",
      importable: true,
      canonical: {
        matchedIdentityClauseIds: ["fish_identity"],
        result: "pass",
      },
    });
  });

  it.each([
    "פילה סלמון קפואפרימיום",
    "ארגום פילה סלמון עורקפוא",
    "נתחי פילה סלמון קפ",
  ])("does not generalize frozen-state matching from an unsafe abbreviation in %s", (canonicalName) => {
    expect(classifyFrozenFish(canonicalName)).toMatchObject({
      aggregateStatus: "review_required",
      importable: false,
      canonical: { result: "missing_fact" },
    });
  });

  it.each([
    ["פילה עוף קפוא", "poultry"],
    ["מזון לחתול בטעם סלמון קפוא", "pet_food"],
    ["דג קפוא ברוטב עגבניות", "sauce_or_soup"],
    ["קציצות דג קפואות", "prepared_fish"],
    ["טונה קפואה בשימורים", "tuna_or_canned"],
    ["דג סלמון טרי", "fresh_smoked_or_preserved"],
    ["חטיף בטעם דג קפוא", "flavor_only"],
    ["אצבעות דג קפואות", "prepared_fish"],
    ["שניצל דג קפוא", "prepared_fish"],
    ["מזון לבעלי חיים סלמון קפוא", "pet_food"],
    ["מזון לכלבים סלמון קפוא", "pet_food"],
    ["דג סלמון מופשר קפוא", "fresh_smoked_or_preserved"],
    ["פילה פורל מומלח פרוס קפוא", "fresh_smoked_or_preserved"],
    ["ביצי דג אלתית קפואים", "prepared_fish"],
    ["דג סלמון טחון קפוא", "prepared_fish"],
    ["פילה דג בסה מעובד קפוא", "prepared_fish"],
  ])("blocks hostile canonical context %s", (canonicalName, clauseId) => {
    expect(classifyFrozenFish(canonicalName)).toMatchObject({
      aggregateStatus: "blocked",
      importable: false,
      canonical: {
        result: "contradiction",
        matchedNegativeClauseIds: expect.arrayContaining([clauseId]),
      },
    });
  });

  it("lets any conflicting source alias veto an otherwise eligible canonical product", () => {
    const decision = classifyFrozenFish(
      "פילה סלמון קפוא",
      sourceAlias("sp_support", "פילה סלמון קפוא"),
      sourceAlias("sp_conflict", "מזון לחתול בטעם סלמון"),
      sourceAlias("sp_neutral", "מוצר סלמון"),
    );

    expect(decision).toMatchObject({
      aggregateStatus: "review_required",
      importable: false,
      canonical: { result: "pass" },
      sourceAggregate: "conflict",
    });
    expect(decision.sourceAliases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourceProductId: "sp_support", result: "support" }),
        expect.objectContaining({ sourceProductId: "sp_conflict", result: "conflict" }),
        expect.objectContaining({ sourceProductId: "sp_neutral", result: "neutral" }),
      ]),
    );
  });

  it("is independent of source alias order and exact duplicate aliases", () => {
    const supporting = sourceAlias("sp_a", "פילה סלמון קפוא");
    const neutral = sourceAlias("sp_b", "מוצר סלמון");
    const left = classifyFrozenFish("פילה סלמון קפוא", supporting, neutral, supporting);
    const right = classifyFrozenFish("פילה סלמון קפוא", neutral, supporting);

    expect(left.sourceSetHash).toBe(right.sourceSetHash);
    expect(left.sourceAliases).toEqual(right.sourceAliases);
    expect(left.aggregateStatus).toBe(right.aggregateStatus);
  });

  it("changes sourceSetHash when the actual source chain changes even if visible text does not", () => {
    const left = classifyFrozenFish(
      "פילה סלמון קפוא",
      sourceAlias("sp_a", "פילה סלמון קפוא", { sourceChainId: "chain_a" }),
    );
    const right = classifyFrozenFish(
      "פילה סלמון קפוא",
      sourceAlias("sp_a", "פילה סלמון קפוא", { sourceChainId: "chain_b" }),
    );

    expect(left.sourceSetHash).not.toBe(right.sourceSetHash);
    expect(left.aggregateStatus).toBe("eligible");
    expect(right.aggregateStatus).toBe("eligible");
  });

  it("binds decisions to the pointer and preserves raw-name drift separately from normalized meaning", () => {
    const hyphenated = classifySemanticPointerEvidence({
      canonicalName: "פילה-סלמון קפוא",
      canonicalProductId: "cp_fixture",
      pointerId: "frozen_fish",
      quarantineGateLoaded: true,
      quarantined: false,
      sourceAliases: [],
      spec: frozenFishSpec,
      unresolvedPointerConflict: false,
    });
    const spaced = classifySemanticPointerEvidence({
      canonicalName: "פילה סלמון קפוא",
      canonicalProductId: "cp_fixture",
      pointerId: "frozen_fish",
      quarantineGateLoaded: true,
      quarantined: false,
      sourceAliases: [],
      spec: frozenFishSpec,
      unresolvedPointerConflict: false,
    });
    const differentPointer = classifySemanticPointerEvidence({
      canonicalName: "פילה סלמון קפוא",
      canonicalProductId: "cp_fixture",
      pointerId: "other_pointer",
      quarantineGateLoaded: true,
      quarantined: false,
      sourceAliases: [],
      spec: frozenFishSpec,
      unresolvedPointerConflict: false,
    });

    expect(hyphenated.canonicalNameHash).not.toBe(spaced.canonicalNameHash);
    expect(hyphenated.canonicalNormalizedNameHash).toBe(
      spaced.canonicalNormalizedNameHash,
    );
    expect(spaced.specHash).not.toBe(differentPointer.specHash);
    expect(spaced.pointerId).toBe("frozen_fish");
  });

  it("keeps specHash stable across semantic-preserving clause, alternative, matcher, variant, and prefix reordering", () => {
    const ordered = semanticOrderingFixture();
    const reordered = reverseSemanticCollections(ordered);
    const left = classifyWithSpec(ordered);
    const right = classifyWithSpec(reordered);

    expect(left.specHash).toBe(right.specHash);
    expect(left.aggregateStatus).toBe(right.aggregateStatus);
    expect(left.canonical.result).toBe(right.canonical.result);

    const changed = structuredClone(ordered);
    const firstMatcher = changed.identityClauses[0]?.anyOf[0]?.allOf[0];
    if (!firstMatcher || firstMatcher.operator !== "exact_token") {
      throw new Error("Expected exact-token ordering fixture matcher.");
    }
    firstMatcher.token = "עוף";
    expect(classifyWithSpec(changed).specHash).not.toBe(left.specHash);
  });

  it("keeps derived normalized source text trace-only", () => {
    const decision = classifySemanticPointerEvidence({
      canonicalName: "פילה סלמון קפוא",
      canonicalProductId: "cp_fixture",
      pointerId: "frozen_fish",
      quarantineGateLoaded: true,
      quarantined: false,
      sourceAliases: [
        {
          normalizedName: "מזון לחתול בטעם סלמון קפוא",
          sourceChainId: "fixture_chain_id",
          sourceFamilyKey: "fixture_chain",
          sourceItemCode: "missing-original",
          sourceItemName: null,
          sourceProductId: "sp_missing_original",
        },
      ],
      spec: frozenFishSpec,
      unresolvedPointerConflict: false,
    });

    expect(decision.sourceAliases[0]).toMatchObject({ result: "missing" });
    expect(decision.sourceAggregate).toBe("missing");
    expect(decision.aggregateStatus).toBe("eligible");
  });

  it("fails closed for blank canonical identity or missing source provenance", () => {
    expect(
      classifySemanticPointerEvidence({
        canonicalName: "פילה סלמון קפוא",
        canonicalProductId: "cp_fixture",
        pointerId: "",
        quarantineGateLoaded: true,
        quarantined: false,
        sourceAliases: [],
        spec: frozenFishSpec,
        unresolvedPointerConflict: false,
      }),
    ).toMatchObject({
      aggregateStatus: "blocked",
      importable: false,
      pointerIdPresent: false,
      reasons: expect.arrayContaining(["pointer_id_missing"]),
    });

    expect(
      classifySemanticPointerEvidence({
        canonicalName: "פילה סלמון קפוא",
        canonicalProductId: "",
        pointerId: "frozen_fish",
        quarantineGateLoaded: true,
        quarantined: false,
        sourceAliases: [],
        spec: frozenFishSpec,
        unresolvedPointerConflict: false,
      }),
    ).toMatchObject({
      aggregateStatus: "blocked",
      importable: false,
      reasons: expect.arrayContaining(["canonical_product_id_missing"]),
    });

    expect(
      classifySemanticPointerEvidence({
        canonicalName: "פילה סלמון קפוא",
        canonicalProductId: "cp_fixture",
        pointerId: "frozen_fish",
        quarantineGateLoaded: true,
        quarantined: false,
        sourceAliases: [sourceAlias("sp_missing_chain", "פילה סלמון קפוא", {
          sourceChainId: "",
        })],
        spec: frozenFishSpec,
        unresolvedPointerConflict: false,
      }),
    ).toMatchObject({
      aggregateStatus: "review_required",
      importable: false,
      reasons: expect.arrayContaining(["source_chain_identity_missing"]),
      sourceChainIdentityComplete: false,
      sourceProvenanceComplete: false,
    });
  });

  it("does not treat unrelated longer tokens as opted-in Hebrew negative prefixes", () => {
    expect(classifyFrozenFish("פילה סלמון קפוא מרוטב")).toMatchObject({
      aggregateStatus: "eligible",
      canonical: { matchedNegativeClauseIds: [] },
    });
  });

  it("blocks quarantined and unresolved cross-pointer claims after semantic classification", () => {
    expect(
      classifySemanticPointerEvidence({
        canonicalName: "פילה סלמון קפוא",
        canonicalProductId: "cp_fish",
        pointerId: "frozen_fish",
        quarantineGateLoaded: true,
        quarantined: true,
        sourceAliases: [],
        spec: frozenFishSpec,
        unresolvedPointerConflict: false,
      }),
    ).toMatchObject({ aggregateStatus: "blocked", importable: false });

    expect(
      classifySemanticPointerEvidence({
        canonicalName: "פילה סלמון קפוא",
        canonicalProductId: "cp_fish",
        pointerId: "frozen_fish",
        quarantineGateLoaded: true,
        quarantined: false,
        sourceAliases: [],
        spec: frozenFishSpec,
        unresolvedPointerConflict: true,
      }),
    ).toMatchObject({ aggregateStatus: "blocked", importable: false });
  });

  it("rejects positive clauses that attempt the negative-only Hebrew prefix operator", () => {
    const unsafeSpec: SemanticPointerV2Spec = {
      ...frozenFishSpec,
      identityClauses: [
        {
          clauseId: "unsafe_positive_prefix",
          anyOf: [
            {
              allOf: [
                {
                  baseToken: "דג",
                  operator: "hebrew_prefixed_token",
                  prefixes: ["ב"],
                },
              ],
            },
          ],
        },
      ],
    };

    expect(validateSemanticPointerSpec(unsafeSpec)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("hebrew_prefixed_token is allowed only in negative clauses"),
      ]),
    );
  });
});

function classifyFrozenFish(
  canonicalName: string,
  ...sourceAliases: SemanticPointerSourceAlias[]
) {
  return classifySemanticPointerEvidence({
    canonicalName,
    canonicalProductId: "cp_fixture",
    pointerId: "frozen_fish",
    quarantineGateLoaded: true,
    quarantined: false,
    sourceAliases,
    spec: frozenFishSpec,
    unresolvedPointerConflict: false,
  });
}

function requiredFrozenFishSpec(): SemanticPointerV2Spec {
  const pointer = INSIGHT_POINTER_EXPANDED_SPECS.find(
    (candidate) => candidate.pointerId === "frozen_fish",
  );
  if (!pointer?.semanticV2) {
    throw new Error("Expected frozen_fish to define semanticV2.");
  }
  return pointer.semanticV2;
}

function sourceAlias(
  sourceProductId: string,
  sourceItemName: string,
  overrides: Partial<SemanticPointerSourceAlias> = {},
): SemanticPointerSourceAlias {
  return {
    normalizedName: sourceItemName,
    sourceChainId: "fixture_chain_id",
    sourceFamilyKey: "fixture_chain",
    sourceItemCode: sourceProductId,
    sourceItemName,
    sourceProductId,
    ...overrides,
  };
}

function classifyWithSpec(spec: SemanticPointerV2Spec) {
  return classifySemanticPointerEvidence({
    canonicalName: "פילה סלמון קפוא",
    canonicalProductId: "25990",
    pointerId: "frozen_fish",
    quarantineGateLoaded: true,
    quarantined: false,
    sourceAliases: [],
    spec,
    unresolvedPointerConflict: false,
  });
}

function semanticOrderingFixture(): SemanticPointerV2Spec {
  return {
    classifierVersion: "semantic_v2",
    identityClauses: [
      {
        clauseId: "fish_identity",
        anyOf: [
          {
            allOf: [
              { operator: "exact_token", token: "פילה" },
              {
                operator: "explicit_variants",
                variants: ["סלמון", "אלתית"],
              },
            ],
          },
          { allOf: [{ operator: "exact_phrase", phrase: "דג סלמון" }] },
        ],
      },
      {
        clauseId: "product_form",
        anyOf: [
          { allOf: [{ operator: "exact_token", token: "פילה" }] },
          { allOf: [{ operator: "exact_token", token: "נתח" }] },
        ],
      },
    ],
    requiredContextClauses: [
      {
        clauseId: "frozen_state",
        anyOf: [
          {
            allOf: [
              {
                operator: "explicit_variants",
                variants: ["קפוא", "קפואה"],
              },
            ],
          },
        ],
      },
      {
        clauseId: "fillet_context",
        anyOf: [{ allOf: [{ operator: "exact_token", token: "פילה" }] }],
      },
    ],
    negativeContextClauses: [
      {
        clauseId: "pet_food",
        anyOf: [
          {
            allOf: [
              {
                baseToken: "חתול",
                operator: "hebrew_prefixed_token",
                prefixes: ["ל", "ול"],
              },
            ],
          },
          { allOf: [{ operator: "exact_token", token: "חתול" }] },
        ],
      },
      {
        clauseId: "poultry",
        anyOf: [
          {
            allOf: [
              { operator: "exact_token", token: "עוף" },
              { operator: "exact_token", token: "קפוא" },
            ],
          },
        ],
      },
    ],
  };
}

function reverseSemanticCollections(
  spec: SemanticPointerV2Spec,
): SemanticPointerV2Spec {
  const reversed = structuredClone(spec);
  for (const clauses of [
    reversed.identityClauses,
    reversed.requiredContextClauses,
    reversed.negativeContextClauses,
  ]) {
    clauses.reverse();
    for (const clause of clauses) {
      clause.anyOf.reverse();
      for (const alternative of clause.anyOf) {
        alternative.allOf.reverse();
        for (const matcher of alternative.allOf) {
          if (matcher.operator === "explicit_variants") {
            matcher.variants.reverse();
          } else if (matcher.operator === "hebrew_prefixed_token") {
            matcher.prefixes.reverse();
          }
        }
      }
    }
  }
  return reversed;
}
