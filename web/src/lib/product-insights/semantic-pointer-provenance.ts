const POINTER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/u;
const CANONICAL_PRODUCT_ID_PATTERN = /^[1-9][0-9]*$/u;

export type SemanticPointerRowOwnership =
  | "owned"
  | "suspicious"
  | "unrelated";

export interface SemanticPointerProvenanceRow {
  canonical_product_id: string | null;
  metadata: Record<string, unknown> | null;
  source_key: string | null;
}

interface PointerPair {
  canonicalProductId: string;
  pointerId: string;
}

/**
 * Conservatively discovers ownership before strict provenance validation.
 * A malformed target-bearing claim is never allowed to fall into the
 * unrelated inventory: promotion rejects it and rollback can disable it.
 */
export function classifySemanticPointerRowOwnership(
  row: SemanticPointerProvenanceRow,
  pointerId: string,
): SemanticPointerRowOwnership {
  if (!POINTER_ID_PATTERN.test(pointerId)) return "unrelated";

  let owned = false;
  let suspicious = false;
  const sourcePair = parseGeneratedExactSourceKey(row.source_key);
  if (sourcePair?.pointerId === pointerId) owned = true;

  if (typeof row.source_key === "string") {
    const sourceSegments = row.source_key.split(":");
    const embeddedTargetClaim = sourceSegments.some(
      (segment) =>
        inspectAnchorClaim(segment, pointerId) !== "unrelated",
    );
    if (embeddedTargetClaim && sourcePair?.pointerId !== pointerId) {
      suspicious = true;
    }
  }

  const metadata = isRecord(row.metadata) ? row.metadata : null;
  const anchor = inspectAnchorClaim(
    metadata?.anchorFamilyKey,
    pointerId,
  );
  owned ||= anchor === "owned";
  suspicious ||= anchor === "suspicious";

  for (const value of [
    metadata?.pointerId,
    isRecord(metadata?.semanticPointer)
      ? metadata.semanticPointer.pointerId
      : undefined,
  ]) {
    const claim = inspectPointerIdClaim(value, pointerId);
    owned ||= claim === "owned";
    suspicious ||= claim === "suspicious";
  }

  if (Array.isArray(metadata?.evidenceRefs)) {
    for (const evidenceRef of metadata.evidenceRefs) {
      if (
        typeof evidenceRef !== "string" ||
        !evidenceRef.startsWith("pointer:")
      ) {
        continue;
      }
      const claim = inspectPointerIdClaim(
        evidenceRef.slice("pointer:".length),
        pointerId,
      );
      owned ||= claim === "owned";
      suspicious ||= claim === "suspicious";
    }
  }

  if (suspicious) return "suspicious";
  return owned ? "owned" : "unrelated";
}

function inspectAnchorClaim(
  value: unknown,
  pointerId: string,
): Exclude<SemanticPointerRowOwnership, "unrelated"> | "unrelated" {
  const pair = parseAnchorFamilyKey(value);
  if (pair?.pointerId === pointerId) return "owned";
  if (pair) return "unrelated";
  if (typeof value !== "string") return "unrelated";
  const targetRoot = `cp_${pointerId}`;
  const targetPrefix = `cp_${pointerId}_`;
  const rootBoundary = value.charAt(targetRoot.length);
  if (
    value === targetRoot ||
    value.startsWith(targetPrefix) ||
    (value.startsWith(targetRoot) &&
      Boolean(rootBoundary) &&
      !/[a-z0-9_-]/u.test(rootBoundary))
  ) {
    return "suspicious";
  }
  return "unrelated";
}

function inspectPointerIdClaim(
  value: unknown,
  pointerId: string,
): Exclude<SemanticPointerRowOwnership, "unrelated"> | "unrelated" {
  if (value === pointerId) return "owned";
  if (typeof value !== "string" || !value.startsWith(pointerId)) {
    return "unrelated";
  }
  const boundary = value.charAt(pointerId.length);
  return boundary && !/[a-z0-9_-]/u.test(boundary)
    ? "suspicious"
    : "unrelated";
}

function parseGeneratedExactSourceKey(
  sourceKey: string | null,
): PointerPair | null {
  if (typeof sourceKey !== "string") return null;
  const segments = sourceKey.split(":");
  if (
    segments.length !== 6 ||
    segments[0] !== "generated" ||
    !/^v[1-9][0-9]*$/u.test(segments[1] ?? "") ||
    segments[2] !== "exact_product"
  ) {
    return null;
  }
  return parseAnchorFamilyKey(segments[3]);
}

function parseAnchorFamilyKey(value: unknown): PointerPair | null {
  if (typeof value !== "string" || !value.startsWith("cp_")) return null;
  const canonicalSeparator = value.lastIndexOf("_");
  if (canonicalSeparator <= 3) return null;
  const pointerId = value.slice(3, canonicalSeparator);
  const canonicalProductId = value.slice(canonicalSeparator + 1);
  return POINTER_ID_PATTERN.test(pointerId) &&
    CANONICAL_PRODUCT_ID_PATTERN.test(canonicalProductId)
    ? { canonicalProductId, pointerId }
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
