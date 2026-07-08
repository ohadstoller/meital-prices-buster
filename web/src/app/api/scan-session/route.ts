import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import { checkRateLimit, rateLimitedResponse } from "@/lib/server/rate-limit";
import type { ApiError } from "@/types/api";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const rateLimit = await checkRateLimit(request, "chat");
    if (!rateLimit.allowed) {
      return rateLimitedResponse(rateLimit.retryAfterSeconds);
    }

    const body = (await request.json()) as { sessionId?: unknown };
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return sessionLost();
    if (!isUuid(sessionId)) return sessionLost();

    const session = await loadScanSession(sessionId);
    if (!session) return sessionLost();

    return Response.json(session);
  } catch {
    const body: ApiError = {
      error: {
        code: "INTERNAL",
        message: "לא הצלחתי לטעון את השיחה.",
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

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    value,
  );
}
