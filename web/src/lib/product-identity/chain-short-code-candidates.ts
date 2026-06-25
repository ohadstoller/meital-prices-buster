export type ChainShortCodeCandidateStatus =
  | "active_runtime"
  | "needs_review"
  | "blocked_ambiguous";

export interface ChainShortCodeSourceRow {
  chainCode: string | null;
  chainName: string | null;
  chainHebrewName: string | null;
  sourceProductId: string;
  sourceItemCode: string;
  sourceItemName: string;
  barcodeKind: string;
  canonicalProductId: string;
  canonicalName: string;
  quantityValue: number | null;
  quantityUnit: string | null;
  packCount: number | null;
}

export interface ChainShortCodeCandidateRow {
  chainKey: SupportedShortCodeChainKey;
  shortCode: string;
  globalItemCode: string;
  canonicalProductId: string;
  sourceProductId: string;
  suffixLength: number;
  candidateStatus: ChainShortCodeCandidateStatus;
  blockers: string[];
  evidence: {
    sourceItemName: string;
    canonicalName: string;
    candidateCount: number;
    candidateCodes: string[];
    quantityValue: number | null;
    quantityUnit: string | null;
    packCount: number | null;
  };
}

type SupportedShortCodeChainKey = "shufersal" | "rami_levy";

const SUPPORTED_CHAIN_KEYS_BY_CODE = new Map<string, SupportedShortCodeChainKey>([
  ["7290027600007", "shufersal"],
  ["7290058140886", "rami_levy"],
]);
const MIN_SUFFIX_LENGTH = 5;
const MAX_SUFFIX_LENGTH = 7;

export function buildChainShortCodeCandidateRows(
  sourceRows: ChainShortCodeSourceRow[],
): ChainShortCodeCandidateRow[] {
  const rowsByShortCode = new Map<string, { chainKey: SupportedShortCodeChainKey; rows: ChainShortCodeSourceRow[] }>();

  for (const row of sourceRows) {
    const chainKey = supportedChainKey(row);
    if (!chainKey || !isSupportedGlobalRow(row)) continue;

    for (
      let suffixLength = MIN_SUFFIX_LENGTH;
      suffixLength <= MAX_SUFFIX_LENGTH;
      suffixLength += 1
    ) {
      if (row.sourceItemCode.length <= suffixLength) continue;
      const shortCode = row.sourceItemCode.slice(-suffixLength);
      const mapKey = `${chainKey}:${shortCode}`;
      const entry = rowsByShortCode.get(mapKey) ?? { chainKey, rows: [] };
      entry.rows.push(row);
      rowsByShortCode.set(mapKey, entry);
    }
  }

  const candidateRows: ChainShortCodeCandidateRow[] = [];
  for (const [mapKey, entry] of rowsByShortCode) {
    const shortCode = mapKey.split(":").slice(1).join(":");
    const { chainKey, rows } = entry;
    const globalCodes = [...new Set(rows.map((row) => row.sourceItemCode))].sort();
    const canonicalIds = [...new Set(rows.map((row) => row.canonicalProductId))].sort();
    const activeRuntime = globalCodes.length === 1 && canonicalIds.length === 1;
    const candidateStatus: ChainShortCodeCandidateStatus = activeRuntime
      ? "active_runtime"
      : "blocked_ambiguous";
    const blockers = activeRuntime ? [] : ["ambiguous_suffix_candidate"];

    for (const row of rows) {
      candidateRows.push({
        chainKey,
        shortCode,
        globalItemCode: row.sourceItemCode,
        canonicalProductId: row.canonicalProductId,
        sourceProductId: row.sourceProductId,
        suffixLength: shortCode.length,
        candidateStatus,
        blockers,
        evidence: {
          sourceItemName: row.sourceItemName,
          canonicalName: row.canonicalName,
          candidateCount: globalCodes.length,
          candidateCodes: globalCodes,
          quantityValue: row.quantityValue,
          quantityUnit: row.quantityUnit,
          packCount: row.packCount,
        },
      });
    }
  }

  return candidateRows.sort(
    (left, right) =>
      left.chainKey.localeCompare(right.chainKey) ||
      left.shortCode.localeCompare(right.shortCode) ||
      left.globalItemCode.localeCompare(right.globalItemCode) ||
      left.sourceProductId.localeCompare(right.sourceProductId),
  );
}

function supportedChainKey(row: ChainShortCodeSourceRow): SupportedShortCodeChainKey | null {
  if (!row.chainCode) return null;
  return SUPPORTED_CHAIN_KEYS_BY_CODE.get(row.chainCode) ?? null;
}

function isSupportedGlobalRow(row: ChainShortCodeSourceRow) {
  return (
    (row.barcodeKind === "global_ean13" || row.barcodeKind === "global_upca") &&
    /^[0-9]{8,14}$/.test(row.sourceItemCode)
  );
}
