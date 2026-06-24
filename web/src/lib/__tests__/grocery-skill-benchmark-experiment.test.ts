import { describe, expect, it } from "vitest";

import {
  buildGrocerySkillBenchmarkReport,
  buildGrocerySkillQueryBatch,
  type GrocerySkillLookupResults,
} from "../../../experiments/grocery-skill-benchmark/lib/grocery-skill-benchmark";

const sourceReport = {
  artifact: "vlm_receipt_intake_experiment",
  matching: {
    cheaper_findings: 0,
    located_but_not_cheaper: 1,
    no_safe_match: 4,
  },
  rows: {
    accepted: [
      {
        rowIndex: 1,
        name: "שמן חמניות שופרסל 1ליטר",
        code: "7296073484158",
        quantity: 2,
        unitPrice: 13.9,
        lineTotal: 27.8,
      },
      {
        rowIndex: 2,
        name: "קוטג' 250 גרם גבינת 6%",
        code: "4127329",
        quantity: 2,
        unitPrice: 5.7,
        lineTotal: 11.4,
      },
      {
        rowIndex: 3,
        name: "בדין כחול 4 קג",
        code: "342856",
        quantity: 1,
        unitPrice: 22.9,
        lineTotal: 22.9,
      },
      {
        rowIndex: 4,
        name: "מוצר עם מועמד שם בלבד",
        code: "9999999",
        quantity: 1,
        unitPrice: 10,
        lineTotal: 10,
      },
      {
        rowIndex: 5,
        name: "מוצר ללא מועמדים",
        code: null,
        quantity: 1,
        unitPrice: 8,
        lineTotal: 8,
      },
    ],
  },
};

const lookupResults: GrocerySkillLookupResults = {
  artifact: "grocery_skill_lookup_results",
  rows: [
    {
      rowId: "receipt_row_001",
      candidates: [
        {
          source: "skill_fixture",
          itemCode: "7296073484158",
          itemName: "שמן חמניות שופרסל 1 ליטר",
          matchKind: "exact_barcode",
          chainName: "Shufersal",
          storeId: "413",
          unitPrice: 12.9,
        },
      ],
    },
    {
      rowId: "receipt_row_002",
      candidates: [
        {
          source: "skill_fixture",
          itemCode: "4127329",
          itemName: "קוטג' 250 גרם גבינת 6%",
          matchKind: "exact_barcode",
          chainName: "Shufersal",
          storeId: "413",
          unitPrice: 5.7,
        },
      ],
    },
    {
      rowId: "receipt_row_003",
      candidates: [
        {
          source: "skill_fixture",
          itemCode: "342856",
          itemName: "בדין כחול 4 קג",
          matchKind: "exact_barcode",
          chainName: "Shufersal",
          storeId: "413",
          unitPrice: 20,
        },
        {
          source: "skill_fixture",
          itemCode: "342856",
          itemName: "בדין לבן 4 קג",
          matchKind: "exact_barcode",
          chainName: "Rami Levy",
          storeId: "001",
          unitPrice: 19.5,
        },
      ],
    },
    {
      rowId: "receipt_row_004",
      candidates: [
        {
          source: "skill_fixture",
          itemCode: "1234567",
          itemName: "מוצר עם מועמד שם בלבד",
          matchKind: "name_fuzzy",
          chainName: "Rami Levy",
          storeId: "001",
          unitPrice: 8.5,
        },
      ],
    },
  ],
};

describe("grocery skill benchmark experiment", () => {
  it("emits a bounded query batch for skill or MCP lookup", () => {
    const batch = buildGrocerySkillQueryBatch(sourceReport, {
      scope: "accepted",
      limit: 3,
    });

    expect(batch).toMatchObject({
      artifact: "grocery_skill_lookup_query_batch",
      status: "diagnostic_only_no_db_writes",
    });
    expect(batch.rows[0]).toMatchObject({
      rowId: "receipt_row_001",
      productName: "שמן חמניות שופרסל 1ליטר",
      barcode: "7296073484158",
      paidUnitPrice: 13.9,
    });
    expect(batch.rows).toHaveLength(3);
  });

  it("compares saved skill or MCP lookup results against current receipt baseline", () => {
    const report = buildGrocerySkillBenchmarkReport({
      sourceReport,
      lookupResults,
      scope: "accepted",
      limit: 5,
    });

    expect(report.summary).toMatchObject({
      receiptRows: 5,
      candidateFoundRows: 4,
      exactBarcodeFoundRows: 3,
      activeRuntimeEligibleRows: 2,
      cheaperEvidenceCandidateRows: 1,
      blockedAmbiguousRows: 1,
      unsafeUnknownRows: 2,
    });
    expect(report.baseline).toMatchObject({
      cheaperFindings: 0,
      locatedButNotCheaper: 1,
      noSafeMatch: 4,
    });
    expect(report.rows[0]).toMatchObject({
      rowId: "receipt_row_001",
      status: "cheaper_evidence_candidate",
      bestCandidate: {
        itemCode: "7296073484158",
        comparableUnitPrice: 12.9,
      },
    });
    expect(report.rows[2]).toMatchObject({
      rowId: "receipt_row_003",
      status: "blocked_ambiguous",
      reason: "multiple_exact_candidates",
    });
    expect(report.rows[3]).toMatchObject({
      rowId: "receipt_row_004",
      status: "unsafe_unknown",
      reason: "no_exact_barcode_candidate",
    });
  });

  it("joins lookup results by barcode when row ids are not present", () => {
    const report = buildGrocerySkillBenchmarkReport({
      sourceReport,
      lookupResults: {
        artifact: "grocery_skill_lookup_results",
        rows: [
          {
            barcode: "7296073484158",
            candidates: [
              {
                itemCode: "7296073484158",
                itemName: "שמן חמניות שופרסל 1 ליטר",
                matchKind: "exact_barcode",
                unitPrice: 12.9,
              },
            ],
          },
        ],
      },
      scope: "accepted",
      limit: 1,
    });

    expect(report.summary).toMatchObject({
      candidateFoundRows: 1,
      exactBarcodeFoundRows: 1,
      cheaperEvidenceCandidateRows: 1,
    });
  });

  it("blocks exact barcode evidence when the candidate name conflicts with the receipt row", () => {
    const report = buildGrocerySkillBenchmarkReport({
      sourceReport,
      lookupResults: {
        artifact: "grocery_skill_lookup_results",
        rows: [
          {
            rowId: "receipt_row_001",
            candidates: [
              {
                itemCode: "7296073484158",
                itemName: "מיקס מיני חטיפי עלית 390 גרם",
                matchKind: "exact_barcode",
                price: 7.4,
              },
            ],
          },
        ],
      },
      scope: "accepted",
      limit: 1,
    });

    expect(report.summary).toMatchObject({
      activeRuntimeEligibleRows: 0,
      cheaperEvidenceCandidateRows: 0,
      blockedAmbiguousRows: 1,
    });
    expect(report.rows[0]).toMatchObject({
      status: "blocked_ambiguous",
      reason: "exact_barcode_name_conflict",
    });
  });

  it("prefers item price over legal unit-of-measure price for receipt comparison", () => {
    const report = buildGrocerySkillBenchmarkReport({
      sourceReport,
      lookupResults: {
        artifact: "grocery_skill_lookup_results",
        rows: [
          {
            rowId: "receipt_row_001",
            candidates: [
              {
                itemCode: "7296073484158",
                itemName: "שמן חמניות שופרסל 1 ליטר",
                matchKind: "exact_barcode",
                price: 14.9,
                unitPrice: 4.83,
              },
            ],
          },
        ],
      },
      scope: "accepted",
      limit: 1,
    });

    expect(report.rows[0]).toMatchObject({
      status: "active_runtime_eligible",
      reason: "unique_exact_barcode_candidate",
      bestCandidate: {
        comparableUnitPrice: 14.9,
      },
    });
  });
});
