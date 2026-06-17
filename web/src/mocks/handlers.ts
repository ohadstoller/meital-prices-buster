/**
 * MSW request handlers for weeks 1-2.
 *
 * These handlers replace the real API endpoints during development. The real
 * endpoints will live at the same paths (`app/api/.../route.ts`) and will
 * return the same shapes — see `src/types/api.ts` for the contract.
 *
 * Toggle between mocks and real endpoints with NEXT_PUBLIC_ENABLE_MOCKS in
 * `.env.local` (read by `MswProvider`).
 */

import { http, HttpResponse, delay } from "msw";
import type {
  ApiError,
  ChatStepRequest,
  ChatStepResponse,
  HealthResponse,
  ScanResponse,
} from "@/types/api";
import scanHappy from "./fixtures/scan-happy.json";

const happy = scanHappy as ScanResponse;

/** Page through `happy.products` in chunks of 2-3 for the chat reveal. */
const PAGE_SIZE = 2;

/** Build a tiny placeholder PNG (1x1 transparent) so /api/share returns binary. */
function placeholderPng(): Uint8Array {
  // 1x1 transparent PNG.
  const base64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export const handlers = [
  // ── Health ──
  http.get("/api/health", () => {
    const body: HealthResponse = {
      status: "ok",
      timestamp: new Date().toISOString(),
    };
    return HttpResponse.json(body);
  }),

  // ── Scan ──
  http.post("/api/scan", async ({ request }) => {
    // Simulate OCR latency. Tweak via X-Mock-Delay header.
    const headerDelay = Number(request.headers.get("x-mock-delay") ?? "0");
    await delay(headerDelay > 0 ? headerDelay : 1500);

    // Allow the client to force an error scenario via header.
    const scenario = request.headers.get("x-mock-scenario");
    if (scenario === "no-products") {
      const err: ApiError = {
        error: {
          code: "NO_PRODUCTS",
          message:
            "הצלחתי לקרוא את הקבלה, אבל לא זיהיתי מוצרים. אפשר לנסות קבלה אחרת.",
        },
      };
      return HttpResponse.json(err, { status: 422 });
    }
    if (scenario === "bad-photo") {
      const err: ApiError = {
        error: {
          code: "BAD_PHOTO",
          message: "התמונה לא ברורה מספיק. צילום מחדש?",
        },
      };
      return HttpResponse.json(err, { status: 422 });
    }
    if (scenario === "ocr-failed") {
      const err: ApiError = {
        error: {
          code: "OCR_FAILED",
          message: "שירות הזיהוי לא זמין כרגע. אפשר לנסות שוב בעוד רגע.",
        },
      };
      return HttpResponse.json(err, { status: 502 });
    }
    if (scenario === "rate-limited") {
      const err: ApiError = {
        error: {
          code: "RATE_LIMITED",
          message: "סרקת הרבה בזמן קצר. עוד 47 שניות נחכה.",
        },
      };
      return HttpResponse.json(err, {
        status: 429,
        headers: {
          "X-RateLimit-Limit": "10",
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.floor(Date.now() / 1000) + 47),
        },
      });
    }

    return HttpResponse.json(happy);
  }),

  // ── Chat-step (paginated reveal) ──
  http.post("/api/chat-step", async ({ request }) => {
    await delay(400);
    const body = (await request.json()) as ChatStepRequest;
    const start = body.page * PAGE_SIZE;
    const slice = happy.products.slice(start, start + PAGE_SIZE);
    const totalPages = Math.ceil(happy.products.length / PAGE_SIZE);
    const response: ChatStepResponse = {
      page: body.page,
      totalPages,
      products: slice,
      isFinalPage: start + PAGE_SIZE >= happy.products.length,
    };
    return HttpResponse.json(response);
  }),

  // ── Share (returns binary PNG) ──
  http.post("/api/share", async () => {
    await delay(700);
    return new HttpResponse(placeholderPng(), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": "inline; filename=meital-receipt-check.png",
      },
    });
  }),
];
