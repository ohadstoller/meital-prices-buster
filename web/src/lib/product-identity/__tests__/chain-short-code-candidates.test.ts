import { describe, expect, it } from "vitest";
import { buildChainShortCodeCandidateRows } from "../chain-short-code-candidates";

describe("buildChainShortCodeCandidateRows", () => {
  it("marks a unique Shufersal suffix as active_runtime", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        sourceProductId: "7487",
        sourceItemCode: "7290000066141",
        canonicalProductId: "7469",
        sourceItemName: "ביסלי גריל 70 גרם",
      }),
    ]);

    expect(rows).toContainEqual(
      expect.objectContaining({
        chainKey: "shufersal",
        shortCode: "66141",
        globalItemCode: "7290000066141",
        sourceProductId: "7487",
        canonicalProductId: "7469",
        suffixLength: 5,
        candidateStatus: "active_runtime",
        blockers: [],
      }),
    );
  });

  it("marks a unique Rami Levy suffix as active_runtime", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290058140886",
        chainName: "rami_levy",
        chainHebrewName: "רמי לוי",
        sourceProductId: "rami_1",
        sourceItemCode: "7290000066141",
        canonicalProductId: "rami_canonical_1",
      }),
    ]);

    expect(rows).toContainEqual(
      expect.objectContaining({
        chainKey: "rami_levy",
        shortCode: "66141",
        globalItemCode: "7290000066141",
        sourceProductId: "rami_1",
        canonicalProductId: "rami_canonical_1",
        suffixLength: 5,
        candidateStatus: "active_runtime",
        blockers: [],
      }),
    );
  });

  it("keeps identical suffixes scoped by chain", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290027600007",
        chainName: "shufersal",
        sourceProductId: "shufersal_1",
        sourceItemCode: "7290000066141",
        canonicalProductId: "shufersal_canonical_1",
      }),
      sourceRow({
        chainCode: "7290058140886",
        chainName: "rami_levy",
        sourceProductId: "rami_1",
        sourceItemCode: "7290000066141",
        canonicalProductId: "rami_canonical_1",
      }),
    ]);

    const suffixRows = rows.filter((row) => row.shortCode === "66141");
    expect(suffixRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chainKey: "shufersal",
          candidateStatus: "active_runtime",
        }),
        expect.objectContaining({
          chainKey: "rami_levy",
          candidateStatus: "active_runtime",
        }),
      ]),
    );
  });

  it("blocks an ambiguous suffix when two global items share the same chain short code", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        sourceProductId: "1",
        sourceItemCode: "7290000066141",
        canonicalProductId: "10",
      }),
      sourceRow({
        sourceProductId: "2",
        sourceItemCode: "1234560066141",
        canonicalProductId: "20",
      }),
    ]);

    const suffixRows = rows.filter((row) => row.shortCode === "66141");
    expect(suffixRows).toHaveLength(2);
    expect(suffixRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          globalItemCode: "7290000066141",
          candidateStatus: "blocked_ambiguous",
          blockers: ["ambiguous_suffix_candidate"],
        }),
        expect.objectContaining({
          globalItemCode: "1234560066141",
          candidateStatus: "blocked_ambiguous",
          blockers: ["ambiguous_suffix_candidate"],
        }),
      ]),
    );
  });

  it("ignores unsupported-chain and non-global rows", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290000000000",
        chainName: "unsupported",
        sourceProductId: "unsupported_1",
        sourceItemCode: "7290000066141",
      }),
      sourceRow({
        sourceProductId: "private_1",
        sourceItemCode: "66141",
        barcodeKind: "chain_private",
      }),
    ]);

    expect(rows).toEqual([]);
  });

  it("marks a unique Carrefour padded global code as an active four-digit candidate", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290055700007",
        chainName: "carrefour",
        chainHebrewName: "קרפור",
        sourceProductId: "40135",
        sourceItemCode: "7290000004051",
        sourceItemName: "קישוא זוקיני",
        canonicalProductId: "22585",
        canonicalName: "קישוא זוקיני",
      }),
      sourceRow({
        chainCode: "7290055700007",
        chainName: "carrefour",
        chainHebrewName: "קרפור",
        sourceProductId: "47840",
        sourceItemCode: "7290000244051",
        sourceItemName: "סבון נוזלי טרופי הוו",
        canonicalProductId: "25203",
        canonicalName: "סבון נוזלי טרופי הוו",
      }),
    ]);

    expect(rows).toEqual([
      expect.objectContaining({
        chainKey: "carrefour",
        shortCode: "4051",
        globalItemCode: "7290000004051",
        sourceProductId: "40135",
        canonicalProductId: "22585",
        suffixLength: 4,
        candidateStatus: "active_runtime",
        blockers: [],
      }),
    ]);
  });

  it("blocks a Carrefour padded global code when an exact chain-private code exists", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290055700007",
        chainName: "carrefour",
        chainHebrewName: "קרפור",
        sourceProductId: "global_4051",
        sourceItemCode: "7290000004051",
        sourceItemName: "קישוא זוקיני",
        canonicalProductId: "canonical_zucchini",
        canonicalName: "קישוא זוקיני",
      }),
      sourceRow({
        chainCode: "7290055700007",
        chainName: "carrefour",
        chainHebrewName: "קרפור",
        sourceProductId: "private_4051",
        sourceItemCode: "4051",
        sourceItemName: "מוצר פרטי אחר",
        barcodeKind: "chain_private",
        canonicalProductId: "canonical_private",
        canonicalName: "מוצר פרטי אחר",
      }),
    ]);

    expect(rows).toEqual([
      expect.objectContaining({
        chainKey: "carrefour",
        shortCode: "4051",
        globalItemCode: "7290000004051",
        candidateStatus: "blocked_ambiguous",
        blockers: ["exact_chain_private_code_exists"],
      }),
    ]);
  });
});

function sourceRow(
  overrides: Partial<Parameters<typeof buildChainShortCodeCandidateRows>[0][number]> = {},
) {
  return {
    chainCode: "7290027600007",
    chainName: "shufersal",
    chainHebrewName: "שופרסל",
    sourceProductId: "source_1",
    sourceItemCode: "7290000066141",
    sourceItemName: "ביסלי גריל 70 גרם",
    barcodeKind: "global_ean13",
    canonicalProductId: "canonical_1",
    canonicalName: "ביסלי גריל 70 גרם",
    quantityValue: 70,
    quantityUnit: "גרם",
    packCount: null,
    ...overrides,
  };
}
