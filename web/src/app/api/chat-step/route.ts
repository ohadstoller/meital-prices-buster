import scanHappy from "@/mocks/fixtures/scan-happy.json";
import type { ChatStepRequest, ChatStepResponse, ScanResponse } from "@/types/api";

const PAGE_SIZE = 2;

/**
 * POST /api/chat-step — STUB.
 *
 * Real implementation lands in week 3 with persisted scan_sessions. This stub
 * just paginates the happy fixture for direct-hit smoke tests; MSW intercepts
 * in the browser.
 */
export async function POST(request: Request) {
  const body = (await request.json()) as ChatStepRequest;
  const happy = scanHappy as ScanResponse;
  const start = body.page * PAGE_SIZE;
  const slice = happy.products.slice(start, start + PAGE_SIZE);
  const totalPages = Math.ceil(happy.products.length / PAGE_SIZE);
  const response: ChatStepResponse = {
    page: body.page,
    totalPages,
    products: slice,
    isFinalPage: start + PAGE_SIZE >= happy.products.length,
  };
  return Response.json(response);
}
