import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type JsonObject = { [key: string]: JsonValue };
type JsonSchema = JsonObject;

interface SourceStoreRow {
  store_ref: string;
  chain_key: "shufersal" | "rami_levy";
  source_row_ref: string | null;
  source_item_code: string | null;
  barcode_kind: "global_ean13" | "internal_chain_code" | "unknown";
  source_item_name: string | null;
  identity_field_status: "accepted" | "missing" | "conflict" | "insufficient" | "pending";
  identity_evidence_notes: string;
}

interface SourceProductCoverage {
  canonical_key: string;
  coverage_status: "resolved" | "partial" | "missing" | "conflict" | "pending";
  usable_rows_found: number;
  per_store: SourceStoreRow[];
}

interface BarcodeReplacement {
  case_id: string;
  canonical_key: string;
  replacement_status: string;
  resolved_source_item_code: string | null;
  resolved_barcode_kind: "global_ean13" | "unknown";
  evidence_rows: SourceStoreRow[];
  live_proof_allowed: false;
}

interface ReceiptInput {
  input_kind: "missing";
  image_status: "not_available";
  privacy_status: "blocked";
  receipt_line_refs: string[];
  ocr_benchmark_eligible: false;
}

interface SourceResolutionEvidence {
  artifact_version: "1.3";
  selected_product_coverage: SourceProductCoverage[];
  barcode_replacements: BarcodeReplacement[];
  receipt_inputs: ReceiptInput[];
}

const repoRoot = path.join(process.cwd(), "..");
const evidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const schemaPath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.schema.json");

const evidence = JSON.parse(readFileSync(evidencePath, "utf8")) as SourceResolutionEvidence;
const schema = JSON.parse(readFileSync(schemaPath, "utf8")) as JsonSchema;

const expectedStoreRefs = [
  "store_shufersal_express_ramat_gan_haraa_152",
  "store_rami_levy_ramat_hahayal_dvora_127",
];

function isRecord(value: JsonValue): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function typeName(value: JsonValue) {
  if (value === null) {
    return "null";
  }

  if (Array.isArray(value)) {
    return "array";
  }

  if (Number.isInteger(value)) {
    return "integer";
  }

  return typeof value;
}

function valuesEqual(left: JsonValue, right: JsonValue) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function resolvePointer(pointer: string): JsonSchema {
  if (!pointer.startsWith("#/")) {
    throw new Error(`Only local schema refs are supported: ${pointer}`);
  }

  const target = pointer
    .slice(2)
    .split("/")
    .reduce<JsonValue>((current, part) => {
      if (!isRecord(current)) {
        throw new Error(`Invalid schema ref ${pointer}`);
      }

      const key = part.replace(/~1/gu, "/").replace(/~0/gu, "~");
      return current[key];
    }, schema);

  if (!isRecord(target)) {
    throw new Error(`Schema ref did not resolve to an object: ${pointer}`);
  }

  return target;
}

function schemaTypes(node: JsonSchema) {
  const type = node.type;

  if (Array.isArray(type)) {
    return type.filter((candidate): candidate is string => typeof candidate === "string");
  }

  return typeof type === "string" ? [type] : [];
}

function matchesExpectedType(value: JsonValue, expectedType: string) {
  if (expectedType === "integer") {
    return Number.isInteger(value);
  }

  if (expectedType === "number") {
    return typeof value === "number";
  }

  return typeName(value) === expectedType;
}

function collectSchemaErrors(value: JsonValue, node: JsonSchema, location = "$"): string[] {
  if (typeof node.$ref === "string") {
    return collectSchemaErrors(value, resolvePointer(node.$ref), location);
  }

  const errors: string[] = [];

  if ("const" in node && !valuesEqual(value, node.const)) {
    errors.push(`${location} expected const ${JSON.stringify(node.const)} but got ${JSON.stringify(value)}`);
  }

  if (Array.isArray(node.enum) && !node.enum.some((candidate) => valuesEqual(value, candidate))) {
    errors.push(`${location} not in enum ${JSON.stringify(node.enum)}`);
  }

  const allowedTypes = schemaTypes(node);
  if (
    allowedTypes.length > 0 &&
    !allowedTypes.some((expectedType) => matchesExpectedType(value, expectedType))
  ) {
    errors.push(`${location} expected type ${allowedTypes.join("|")} but got ${typeName(value)}`);
    return errors;
  }

  if (typeof value === "string") {
    if (typeof node.minLength === "number" && value.length < node.minLength) {
      errors.push(`${location} expected minLength ${node.minLength}`);
    }

    if (typeof node.pattern === "string" && !new RegExp(node.pattern, "u").test(value)) {
      errors.push(`${location} does not match pattern ${node.pattern}`);
    }
  }

  if (typeof value === "number" && typeof node.minimum === "number" && value < node.minimum) {
    errors.push(`${location} expected minimum ${node.minimum}`);
  }

  if (Array.isArray(value)) {
    if (typeof node.minItems === "number" && value.length < node.minItems) {
      errors.push(`${location} expected at least ${node.minItems} items`);
    }

    if (typeof node.maxItems === "number" && value.length > node.maxItems) {
      errors.push(`${location} expected at most ${node.maxItems} items`);
    }

    if (Array.isArray(node.prefixItems)) {
      node.prefixItems.forEach((itemSchema, index) => {
        if (index < value.length && isRecord(itemSchema)) {
          errors.push(...collectSchemaErrors(value[index], itemSchema, `${location}[${index}]`));
        }
      });

      if (node.items === false && value.length > node.prefixItems.length) {
        errors.push(`${location} has items beyond prefixItems`);
      }
    } else if (isRecord(node.items)) {
      value.forEach((item, index) => {
        errors.push(...collectSchemaErrors(item, node.items as JsonSchema, `${location}[${index}]`));
      });
    } else if (node.items === false && value.length > 0) {
      errors.push(`${location} must not contain items`);
    }
  }

  if (isRecord(value)) {
    const properties = isRecord(node.properties) ? node.properties : {};
    const required = Array.isArray(node.required)
      ? node.required.filter((key): key is string => typeof key === "string")
      : [];

    required.forEach((key) => {
      if (!(key in value)) {
        errors.push(`${location}.${key} is required`);
      }
    });

    Object.entries(properties).forEach(([key, propertySchema]) => {
      if (key in value && isRecord(propertySchema)) {
        errors.push(...collectSchemaErrors(value[key], propertySchema, `${location}.${key}`));
      }
    });

    if (node.additionalProperties === false) {
      Object.keys(value)
        .filter((key) => !(key in properties))
        .forEach((key) => {
          errors.push(`${location}.${key} is not allowed`);
        });
    }
  }

  if (Array.isArray(node.oneOf)) {
    const matches = node.oneOf.filter(
      (candidate) => isRecord(candidate) && collectSchemaErrors(value, candidate).length === 0,
    ).length;

    if (matches !== 1) {
      errors.push(`${location} expected exactly one oneOf match but got ${matches}`);
    }
  }

  if (Array.isArray(node.allOf)) {
    node.allOf.forEach((candidate, index) => {
      if (!isRecord(candidate)) {
        return;
      }

      if (isRecord(candidate.if)) {
        const ifMatches = collectSchemaErrors(value, candidate.if).length === 0;
        const branch = ifMatches ? candidate.then : candidate.else;

        if (isRecord(branch)) {
          errors.push(...collectSchemaErrors(value, branch, `${location}.allOf[${index}]`));
        }

        return;
      }

      errors.push(...collectSchemaErrors(value, candidate, `${location}.allOf[${index}]`));
    });
  }

  return errors;
}

function countBy<T extends string>(values: T[]) {
  return values.reduce(
    (counts, value) => {
      counts[value] = (counts[value] ?? 0) + 1;
      return counts;
    },
    {} as Record<T, number>,
  );
}

describe("MVP source-resolution evidence artifact", () => {
  it("conforms to the checked-in schema including row-level constants", () => {
    expect(collectSchemaErrors(evidence as unknown as JsonValue, schema)).toEqual([]);
  });

  it("keeps selected-product coverage scoped to the locked two-store proof set", () => {
    expect(evidence.selected_product_coverage).toHaveLength(24);

    evidence.selected_product_coverage.forEach((product) => {
      expect(product.per_store).toHaveLength(2);
      expect(product.per_store.map((row) => row.store_ref).sort()).toEqual([...expectedStoreRefs].sort());
    });

    expect(countBy(evidence.selected_product_coverage.map((product) => product.coverage_status))).toEqual({
      conflict: 5,
      missing: 5,
      partial: 5,
      resolved: 9,
    });
  });

  it("requires accepted selected-product rows to carry usable identity evidence", () => {
    const acceptedRows = evidence.selected_product_coverage.flatMap((product) =>
      product.per_store.filter((row) => row.identity_field_status === "accepted"),
    );

    expect(acceptedRows).toHaveLength(23);
    acceptedRows.forEach((row) => {
      expect(row.source_row_ref).toBeTruthy();
      expect(row.source_item_code).toMatch(/^\d{13}$/u);
      expect(row.barcode_kind).toBe("global_ean13");
      expect(row.source_item_name).toBeTruthy();
      expect(row.identity_evidence_notes).toMatch(/accepted/iu);
    });
  });

  it("keeps barcode replacements non-live and preserves unresolved proof placeholders", () => {
    expect(evidence.barcode_replacements).toHaveLength(8);
    expect(evidence.barcode_replacements.every((replacement) => replacement.live_proof_allowed === false)).toBe(
      true,
    );

    const unresolved = evidence.barcode_replacements.filter(
      (replacement) => replacement.resolved_source_item_code === null,
    );

    expect(unresolved.map((replacement) => replacement.case_id)).toEqual(["GC-B04", "GC-B06"]);
    expect(unresolved.map((replacement) => replacement.resolved_barcode_kind)).toEqual([
      "unknown",
      "unknown",
    ]);
  });

  it("keeps official receipt inputs missing and OCR-ineligible", () => {
    expect(evidence.receipt_inputs).toHaveLength(4);
    evidence.receipt_inputs.forEach((receiptInput) => {
      expect(receiptInput).toMatchObject({
        image_status: "not_available",
        input_kind: "missing",
        ocr_benchmark_eligible: false,
        privacy_status: "blocked",
      });
      expect(receiptInput.receipt_line_refs).toEqual([]);
    });
  });
});
