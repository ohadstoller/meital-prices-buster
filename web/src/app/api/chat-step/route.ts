import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import type { ApiError, ChatStepRequest, ChatStepResponse } from "@/types/api";

const PAGE_SIZE = 2;

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatStepRequest;
    const session = await loadScanSession(body.sessionId);

    if (!session) {
      const notFound: ApiError = {
        error: {
          code: "SESSION_LOST",
          message: "הסריקה כבר לא זמינה. נסי להעלות שוב את הקבלה.",
        },
      };
      return Response.json(notFound, { status: 404 });
    }

    const page = Math.max(0, Number.isFinite(body.page) ? body.page : 0);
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
