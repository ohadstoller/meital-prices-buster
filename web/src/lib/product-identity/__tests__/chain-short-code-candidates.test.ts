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

  it("ignores non-Shufersal and non-global rows", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290058140886",
        chainName: "rami_levy",
        sourceProductId: "rami_1",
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
