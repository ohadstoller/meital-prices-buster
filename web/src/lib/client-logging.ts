import type { ScanResponse } from "@/types/api";

const DEBUG_STORAGE_KEY = "meital_debug";
const TRUE_DEBUG_VALUES = new Set(["1", "true"]);
const FALSE_DEBUG_VALUES = new Set(["0", "false"]);

type SearchParamsLike = Pick<URLSearchParams, "get">;
type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function resolveClientDebugMode(
  search: SearchParamsLike,
  storage: StorageLike | null = getSessionStorage(),
  nodeEnv = process.env.NODE_ENV
) {
  if (nodeEnv === "production") {
    return false;
  }

  const debugParam = search.get("debug")?.toLowerCase() ?? null;
  if (debugParam && FALSE_DEBUG_VALUES.has(debugParam)) {
    setStoredDebugMode(storage, "0");
    return false;
  }
  if (debugParam && TRUE_DEBUG_VALUES.has(debugParam)) {
    setStoredDebugMode(storage, "1");
    return true;
  }

  return storage?.getItem(DEBUG_STORAGE_KEY) === "1";
}

export function logScanDebugTrace(
  data: ScanResponse,
  debugEnabled: boolean,
  nodeEnv = process.env.NODE_ENV
) {
  if (!debugEnabled || nodeEnv === "production") return;

  const trace = data.debugTrace;
  if (!trace) return;

  console.groupCollapsed("[Meital Debug] Scan Summary");
  console.table([trace.summary]);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Scan / Intake Rows");
  console.table(trace.intakeRows);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Clean / Normalized Rows");
  console.table(trace.normalizedRows);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Barcode Matches");
  console.table(trace.barcodeMatches);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Barcode Misses");
  console.table(trace.barcodeMisses);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Alias / Runtime Candidates");
  console.info(trace.aliasCandidates.note);
  console.table(trace.aliasCandidates.successful);
  console.table(trace.aliasCandidates.failedTopCandidates);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Final Outcome");
  console.table(trace.finalRows.cheaper);
  console.table(trace.finalRows.locatedButNotCheaper);
  console.table(trace.finalRows.unmatched);
  console.groupEnd();
}

export function logClientError(error: unknown, nodeEnv = process.env.NODE_ENV) {
  if (nodeEnv === "production") return;
  console.error(error);
}

function getSessionStorage() {
  if (typeof sessionStorage === "undefined") return null;
  return sessionStorage;
}

function setStoredDebugMode(storage: StorageLike | null, value: "0" | "1") {
  storage?.setItem(DEBUG_STORAGE_KEY, value);
}
