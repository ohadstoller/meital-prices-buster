import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import { checkRateLimit, rateLimitedResponse } from "@/lib/server/rate-limit";
import { renderSharePng } from "@/lib/server/share-png";
import type { ApiError, ShareRequest } from "@/types/api";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const rateLimit = await checkRateLimit(request, "share");
    if (!rateLimit.allowed) {
      return rateLimitedResponse(rateLimit.retryAfterSeconds);
    }

    const body = (await request.json()) as Partial<ShareRequest>;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return sessionLost();

    const session = await loadScanSession(sessionId);
    if (!session) return sessionLost();

    return pngResponse(renderSharePng(session));
  } catch (error) {
    console.error("[api/share] unhandled request failure", error);

    const body: ApiError = {
      error: {
        code: "PNG_RENDER",
        message: "לא הצלחתי ליצור את תמונת השיתוף.",
      },
    };
    return Response.json(body, { status: 503 });
  }
}

function sessionLost() {
  const body: ApiError = {
    error: {
      code: "SESSION_LOST",
      message: "הסריקה כבר לא זמינה. אפשר להעלות שוב את הקבלה.",
    },
  };
  return Response.json(body, { status: 404 });
}

function pngResponse(bytes: Uint8Array) {
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": "inline; filename=meital-receipt-check.png",
      "Cache-Control": "no-store",
    },
  });
}
