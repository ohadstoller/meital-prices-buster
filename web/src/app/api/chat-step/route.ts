import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import type { ApiError, ChatStepRequest, ChatStepResponse } from "@/types/api";

const PAGE_SIZE = 2;

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<ChatStepRequest>;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return sessionLost();

    const session = await loadScanSession(sessionId);
    if (!session) return sessionLost();

    const requestedPage =
      typeof body.page === "number" && Number.isFinite(body.page) ? body.page : 0;
    const page = Math.max(0, requestedPage);
    const start = page * PAGE_SIZE;
    const slice = session.products.slice(start, start + PAGE_SIZE);
    const totalPages = Math.max(1, Math.ceil(session.products.length / PAGE_SIZE));
    const response: ChatStepResponse = {
      page,
      totalPages,
      products: slice,
      isFinalPage: start + PAGE_SIZE >= session.products.length,
    };
    return Response.json(response);
  } catch {
    const body: ApiError = {
      error: {
        code: "INTERNAL",
        message: "לא הצלחתי לטעון את המשך השיחה.",
      },
    };
    return Response.json(body, { status: 503 });
  }
}

function sessionLost() {
  const notFound: ApiError = {
    error: {
      code: "SESSION_LOST",
      message: "הסריקה כבר לא זמינה. אפשר להעלות שוב את הקבלה.",
    },
  };
  return Response.json(notFound, { status: 404 });
}
