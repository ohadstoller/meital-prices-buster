/**
 * POST /api/share — STUB.
 *
 * Real implementation (week 2) renders a 1080x1350 PNG via Satori using the
 * scan session's data and bundled Heebo .woff2 fonts. This stub returns a
 * 1x1 transparent PNG so the share screen flow can be exercised end-to-end.
 */

const PLACEHOLDER_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export async function POST() {
  const binary = Buffer.from(PLACEHOLDER_PNG_BASE64, "base64");
  return new Response(new Uint8Array(binary), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": "inline; filename=meital-frayer-tax.png",
    },
  });
}
