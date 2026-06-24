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
  chainKey: "shufersal";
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

const SHUFERSAL_CHAIN_CODE = "7290027600007";
const MIN_SUFFIX_LENGTH = 5;
const MAX_SUFFIX_LENGTH = 7;

export function buildChainShortCodeCandidateRows(
  sourceRows: ChainShortCodeSourceRow[],
): ChainShortCodeCandidateRow[] {
  const rowsByShortCode = new Map<string, ChainShortCodeSourceRow[]>();

  for (const row of sourceRows) {
    if (!isSupportedShufersalGlobalRow(row)) continue;

    for (
      let suffixLength = MIN_SUFFIX_LENGTH;
      suffixLength <= MAX_SUFFIX_LENGTH;
      suffixLength += 1
    ) {
      if (row.sourceItemCode.length <= suffixLength) continue;
      const shortCode = row.sourceItemCode.slice(-suffixLength);
      const rows = rowsByShortCode.get(shortCode) ?? [];
      rows.push(row);
      rowsByShortCode.set(shortCode, rows);
    }
  }

  const candidateRows: ChainShortCodeCandidateRow[] = [];
  for (const [shortCode, rows] of rowsByShortCode) {
    const globalCodes = [...new Set(rows.map((row) => row.sourceItemCode))].sort();
    const canonicalIds = [...new Set(rows.map((row) => row.canonicalProductId))].sort();
    const activeRuntime = globalCodes.length === 1 && canonicalIds.length === 1;
    const candidateStatus: ChainShortCodeCandidateStatus = activeRuntime
      ? "active_runtime"
      : "blocked_ambiguous";
    const blockers = activeRuntime ? [] : ["ambiguous_suffix_candidate"];

    for (const row of rows) {
      candidateRows.push({
        chainKey: "shufersal",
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
      left.shortCode.localeCompare(right.shortCode) ||
      left.globalItemCode.localeCompare(right.globalItemCode) ||
      left.sourceProductId.localeCompare(right.sourceProductId),
  );
}

function isSupportedShufersalGlobalRow(row: ChainShortCodeSourceRow) {
  return (
    row.chainCode === SHUFERSAL_CHAIN_CODE &&
    (row.barcodeKind === "global_ean13" || row.barcodeKind === "global_upca") &&
    /^[0-9]{8,14}$/.test(row.sourceItemCode)
  );
}
