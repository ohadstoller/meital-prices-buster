import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type CaseType =
  | "positive_alias"
  | "barcode_positive"
  | "negative_near_miss"
  | "ambiguous_no_auto_match";

interface BarcodeEvidence {
  placeholder_source_item_code: string;
  resolved_source_item_code: string | null;
  replacement_status: string;
  cross_chain_evidence_status: string;
  supporting_fields_match: boolean;
  live_proof_allowed: false;
  source_evidence_status_from_v1_3: string;
}

interface GoldSetCase {
  case_id: string;
  case_type: CaseType;
  chain_key: string;
  store_ref: string;
  comparison_chain_key: string | null;
  comparison_store_ref: string | null;
  receipt_ref: string;
  raw_name: string;
  normalized_name: string;
  source_item_code: string;
  barcode_kind: string;
  canonical_key: string | null;
  expected_canonical_key: string | null;
  expected_decision: string;
  expected_match_type: string;
  expected_runtime_match_method: string;
  expected_confidence_band: string;
  expected_unmatched_reason: string | null;
  reason_category: string;
  quantity_value: number;
  quantity_unit: string;
  pack_count: number;
  brand: string;
  manufacturer_name: string;
  category: string;
  label_status: "draft";
  labeler: "artifact_draft";
  reviewed_by: "review_pending";
  label_date: string;
  source_evidence_status: string;
  barcode_evidence: BarcodeEvidence | null;
  review_required: true;
  auto_accept_allowed: false;
  ready_for_evaluator: false;
  ready_for_live_proof: false;
  blockers: string[];
  notes: string | null;
}

interface GoldSetArtifact {
  artifact_version: "1.0";
  scope_ref: "docs/data/mvp-proof-scope.md";
  source_evidence_ref: "docs/data/mvp-source-resolution-evidence.json";
  source_evidence_version: "1.3";
  status: "draft_review_required";
  cases: GoldSetCase[];
  validation_summary: {
    case_count: 52;
    case_type_counts: Record<CaseType, number>;
    review_required_count: 52;
    auto_accept_allowed_count: 0;
    ready_for_evaluator_count: 0;
    ready_for_live_proof_count: 0;
    barcode_replacement_counts: {
      both_chain_non_live: 3;
      partial_one_chain_non_live: 3;
      unresolved_keep_placeholder: 2;
    };
  };
  blocked_next_steps: string[];
}

interface SourceBarcodeEvidence {
  case_id: string;
  placeholder_source_item_code: string;
  resolved_source_item_code: string | null;
  replacement_status: string;
  cross_chain_evidence_status: string;
  supporting_fields_match: boolean;
  live_proof_allowed: false;
  source_evidence_status: string;
}

interface SourceEvidence {
  artifact_version: "1.3";
  barcode_replacements: SourceBarcodeEvidence[];
}

const repoRoot = path.join(process.cwd(), "..");
const goldSetPath = path.join(repoRoot, "docs/data/mvp-gold-set.json");
const goldSetSchemaPath = path.join(repoRoot, "docs/data/mvp-gold-set.schema.json");
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const proofScopePath = path.join(repoRoot, "docs/data/mvp-proof-scope.md");

const goldSet = JSON.parse(readFileSync(goldSetPath, "utf8")) as GoldSetArtifact;
const goldSetSchema = JSON.parse(readFileSync(goldSetSchemaPath, "utf8")) as Record<string, unknown>;
const sourceEvidence = JSON.parse(readFileSync(sourceEvidencePath, "utf8")) as SourceEvidence;
const proofScope = readFileSync(proofScopePath, "utf8");

const pairwiseCaseIds = new Set([
  ...rangeIds("GC-B", 1, 8),
  ...rangeIds("GC-N", 1, 8),
  ...rangeIds("GC-N", 11, 12),
  ...rangeIds("GC-A", 1, 2),
]);

const bothChainNonLive = new Set(["GC-B01", "GC-B03", "GC-B08"]);
const partialOneChainNonLive = new Set(["GC-B02", "GC-B05", "GC-B07"]);
const unresolvedKeepPlaceholder = new Set(["GC-B04", "GC-B06"]);

function rangeIds(prefix: string, start: number, end: number) {
  const ids: string[] = [];

  for (let index = start; index <= end; index += 1) {
    ids.push(`${prefix}${String(index).padStart(2, "0")}`);
  }

  return ids;
}

function countCases(cases: GoldSetCase[]) {
  return cases.reduce(
    (counts, goldCase) => {
      counts[goldCase.case_type] += 1;
      return counts;
    },
    {
      positive_alias: 0,
      barcode_positive: 0,
      negative_near_miss: 0,
      ambiguous_no_auto_match: 0,
    } satisfies Record<CaseType, number>,
  );
}

function materializedCase(caseId: string) {
  const goldCase = goldSet.cases.find((candidate) => candidate.case_id === caseId);

  if (!goldCase) {
    throw new Error(`Missing gold-set case ${caseId}.`);
  }

  return goldCase;
}

function sourceBarcodeEvidence(caseId: string) {
  const evidence = sourceEvidence.barcode_replacements.find(
    (candidate) => candidate.case_id === caseId,
  );

  if (!evidence) {
    throw new Error(`Missing barcode evidence for ${caseId}.`);
  }

  return evidence;
}

function splitMarkdownRow(row: string) {
  return row
    .trim()
    .replace(/^\|/u, "")
    .replace(/\|$/u, "")
    .split("|")
    .map((cell) => cell.trim());
}

function normalizeMarkdownCell(cell: string) {
  if (cell === "") {
    return null;
  }

  const unwrapped = cell.replace(/^`/u, "").replace(/`$/u, "");
  return unwrapped === "" ? null : unwrapped;
}

function proofScopeCases() {
  const lines = proofScope.split(/\r?\n/u);
  const headerIndex = lines.findIndex((line) => line.startsWith("| case_id | case_type |"));

  if (headerIndex < 0) {
    throw new Error("Could not find proof-scope gold-set matrix.");
  }

  const headers = splitMarkdownRow(lines[headerIndex]);
  const rows: Record<string, string | null>[] = [];

  for (const line of lines.slice(headerIndex + 2)) {
    if (!line.startsWith("| `GC-")) {
      break;
    }

    const cells = splitMarkdownRow(line);
    rows.push(
      Object.fromEntries(
        headers.map((header, index) => [header, normalizeMarkdownCell(cells[index] ?? "")]),
      ),
    );
  }

  return rows;
}

describe("MVP gold-set materialized artifact", () => {
  it("keeps the top-level contract strict and draft-only", () => {
    expect(goldSet).toMatchObject({
      artifact_version: "1.0",
      scope_ref: "docs/data/mvp-proof-scope.md",
      source_evidence_ref: "docs/data/mvp-source-resolution-evidence.json",
      source_evidence_version: "1.3",
      status: "draft_review_required",
    });
    expect(sourceEvidence.artifact_version).toBe("1.3");
    expect(goldSetSchema.additionalProperties).toBe(false);
    expect(goldSetSchema).toHaveProperty("$defs.goldCase.additionalProperties", false);
    expect(goldSetSchema).toHaveProperty("$defs.barcodeEvidence.additionalProperties", false);
    expect(goldSetSchema).toHaveProperty("$defs.validationSummary.additionalProperties", false);
    expect(goldSet.blocked_next_steps).toEqual(
      expect.arrayContaining([
        "human_gold_label_review",
        "receipt_inputs_collection",
        "barcode_live_proof_promotion",
        "source_of_truth_evaluator_live_claims",
      ]),
    );
  });

  it("materializes exactly the 52 proof-scope rows with expected type counts", () => {
    const caseIds = goldSet.cases.map((goldCase) => goldCase.case_id);
    const proofRows = proofScopeCases();

    expect(goldSet.cases).toHaveLength(52);
    expect(new Set(caseIds).size).toBe(52);
    expect(proofRows).toHaveLength(52);
    expect(caseIds).toEqual(proofRows.map((proofRow) => proofRow.case_id));
    expect(countCases(goldSet.cases)).toEqual({
      positive_alias: 30,
      barcode_positive: 8,
      negative_near_miss: 12,
      ambiguous_no_auto_match: 2,
    });
    expect(goldSet.validation_summary).toMatchObject({
      case_count: 52,
      case_type_counts: {
        positive_alias: 30,
        barcode_positive: 8,
        negative_near_miss: 12,
        ambiguous_no_auto_match: 2,
      },
      review_required_count: 52,
      auto_accept_allowed_count: 0,
      ready_for_evaluator_count: 0,
      ready_for_live_proof_count: 0,
    });
  });

  it("preserves core authored fields from the proof-scope matrix", () => {
    const proofRowsByCaseId = new Map(
      proofScopeCases().map((proofRow) => [proofRow.case_id, proofRow]),
    );
    const fieldsToMatch = [
      "case_type",
      "chain_key",
      "store_ref",
      "receipt_ref",
      "raw_name",
      "normalized_name",
      "source_item_code",
      "barcode_kind",
      "canonical_key",
      "expected_canonical_key",
      "expected_decision",
      "expected_match_type",
      "expected_runtime_match_method",
      "expected_confidence_band",
      "expected_unmatched_reason",
      "reason_category",
      "quantity_unit",
      "brand",
      "manufacturer_name",
      "category",
      "label_status",
      "labeler",
      "reviewed_by",
      "label_date",
      "notes",
    ] as const satisfies readonly (keyof GoldSetCase)[];

    for (const goldCase of goldSet.cases) {
      const proofRow = proofRowsByCaseId.get(goldCase.case_id);

      expect(proofRow, goldCase.case_id).toBeDefined();

      for (const field of fieldsToMatch) {
        expect(goldCase[field], `${goldCase.case_id}.${field}`).toBe(proofRow?.[field] ?? null);
      }

      expect(String(goldCase.quantity_value), `${goldCase.case_id}.quantity_value`).toBe(
        proofRow?.quantity_value,
      );
      expect(String(goldCase.pack_count), `${goldCase.case_id}.pack_count`).toBe(
        proofRow?.pack_count,
      );
    }
  });

  it("keeps every case draft, review-required, and blocked from evaluator/live proof", () => {
    for (const goldCase of goldSet.cases) {
      expect(goldCase.label_status, goldCase.case_id).toBe("draft");
      expect(goldCase.reviewed_by, goldCase.case_id).toBe("review_pending");
      expect(goldCase.review_required, goldCase.case_id).toBe(true);
      expect(goldCase.auto_accept_allowed, goldCase.case_id).toBe(false);
      expect(goldCase.ready_for_evaluator, goldCase.case_id).toBe(false);
      expect(goldCase.ready_for_live_proof, goldCase.case_id).toBe(false);
      expect(goldCase.blockers, goldCase.case_id).toEqual(
        expect.arrayContaining([
          "draft_gold_label_not_human_reviewed",
          "not_ready_for_evaluator",
          "not_ready_for_live_proof",
        ]),
      );

      if (goldCase.expected_confidence_band === "review") {
        expect(goldCase.blockers, goldCase.case_id).toContain("manual_review_required");
      }
    }
  });

  it("applies pairwise comparison fields only to the documented pairwise cases", () => {
    for (const goldCase of goldSet.cases) {
      if (pairwiseCaseIds.has(goldCase.case_id)) {
        expect(goldCase.comparison_chain_key, goldCase.case_id).toBe("rami_levy");
        expect(goldCase.comparison_store_ref, goldCase.case_id).toBe(
          "store_rami_levy_ramat_hahayal_dvora_127",
        );
      } else {
        expect(goldCase.comparison_chain_key, goldCase.case_id).toBeNull();
        expect(goldCase.comparison_store_ref, goldCase.case_id).toBeNull();
      }
    }
  });

  it("keeps barcode fixture placeholders separate from v1.3 replacement evidence", () => {
    for (const caseId of rangeIds("GC-B", 1, 8)) {
      const goldCase = materializedCase(caseId);
      const sourceBarcode = sourceBarcodeEvidence(caseId);

      expect(goldCase.case_type).toBe("barcode_positive");
      expect(goldCase.source_item_code).toBe(sourceBarcode.placeholder_source_item_code);
      expect(goldCase.source_evidence_status).toBe("proof_placeholder_valid_checksum");
      expect(goldCase.barcode_evidence).toMatchObject({
        placeholder_source_item_code: sourceBarcode.placeholder_source_item_code,
        resolved_source_item_code: sourceBarcode.resolved_source_item_code,
        replacement_status: sourceBarcode.replacement_status,
        cross_chain_evidence_status: sourceBarcode.cross_chain_evidence_status,
        supporting_fields_match: sourceBarcode.supporting_fields_match,
        live_proof_allowed: false,
        source_evidence_status_from_v1_3: sourceBarcode.source_evidence_status,
      });
      expect(goldCase.blockers, caseId).toEqual(
        expect.arrayContaining([
          "barcode_fixture_uses_proof_placeholder",
          "barcode_live_proof_blocked",
        ]),
      );
    }

    for (const caseId of bothChainNonLive) {
      expect(materializedCase(caseId).barcode_evidence?.replacement_status).toBe(
        "resolved_from_accepted_source_evidence_non_live",
      );
    }

    for (const caseId of partialOneChainNonLive) {
      expect(materializedCase(caseId).barcode_evidence?.replacement_status).toBe(
        "partially_resolved_one_chain_non_live",
      );
      expect(materializedCase(caseId).blockers).toContain("barcode_replacement_partial_non_live");
    }

    for (const caseId of unresolvedKeepPlaceholder) {
      expect(materializedCase(caseId).barcode_evidence?.resolved_source_item_code).toBeNull();
      expect(materializedCase(caseId).blockers).toContain("barcode_replacement_unresolved");
    }
  });

  it("keeps negative and ambiguous cases unmatched or review-only", () => {
    const falsePositiveSensitiveCases = goldSet.cases.filter((goldCase) =>
      ["negative_near_miss", "ambiguous_no_auto_match"].includes(goldCase.case_type),
    );

    expect(falsePositiveSensitiveCases).toHaveLength(14);

    for (const goldCase of falsePositiveSensitiveCases) {
      expect(goldCase.expected_canonical_key, goldCase.case_id).toBeNull();
      expect(goldCase.expected_match_type, goldCase.case_id).toBe("unmatched");
      expect(goldCase.expected_runtime_match_method, goldCase.case_id).toBe("unmatched");
      expect(["reject", "unmatched", "needs_review"]).toContain(goldCase.expected_decision);
    }
  });
});
