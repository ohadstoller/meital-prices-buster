import scanHappy from "@/mocks/fixtures/scan-happy.json";
import type { ScanResponse } from "@/types/api";

/**
 * POST /api/scan — STUB.
 *
 * Real implementation lands in week 2 (GLM OCR + DB matching). Until then,
 * direct hits to this route from the server return the happy-path fixture.
 * In the browser, MSW intercepts this URL and returns the same fixture with
 * additional scenario controls via the `x-mock-scenario` header.
 */
export async function POST() {
  return Response.json(scanHappy as ScanResponse);
}
