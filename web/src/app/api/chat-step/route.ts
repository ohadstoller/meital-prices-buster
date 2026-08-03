import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import { paginateChatRevealProducts } from "@/lib/chat-reveal-pagination";
import { checkRateLimit, rateLimitedResponse } from "@/lib/server/rate-limit";
import type { ApiError, ChatStepRequest, ChatStepResponse } from "@/types/api";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const rateLimit = await checkRateLimit(request, "chat");
    if (!rateLimit.allowed) {
      return rateLimitedResponse(rateLimit.retryAfterSeconds);
    }

    const body = (await request.json()) as Partial<ChatStepRequest>;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return sessionLost();

    const session = await loadScanSession(sessionId);
    if (!session) return sessionLost();

    const requestedPage =
      typeof body.page === "number" && Number.isFinite(body.page) ? body.page : 0;
    const response: ChatStepResponse = paginateChatRevealProducts(
      session.products,
      requestedPage
    );
    return Response.json(response);
  } catch (error) {
    console.error("[api/chat-step] unhandled request failure", error);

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
