import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractTextWithGoogleVision,
  GoogleVisionOcrError,
  isGoogleVisionConfigured,
  isGoogleVisionOcrExecutionAllowed,
} from "../google-vision";

describe("Google Vision OCR adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reports configuration from the local API-key env var", () => {
    expect(isGoogleVisionConfigured()).toBe(false);
    expect(isGoogleVisionOcrExecutionAllowed()).toBe(false);

    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "test-key");

    expect(isGoogleVisionConfigured()).toBe(true);
    expect(isGoogleVisionOcrExecutionAllowed()).toBe(false);
  });

  it("requires an explicit test-only execution gate before OCR can run", () => {
    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "test-key");
    vi.stubEnv("ENABLE_TEST_ONLY_GOOGLE_VISION_OCR", "true");

    expect(isGoogleVisionOcrExecutionAllowed()).toBe(true);
  });

  it("does not allow production OCR execution without an explicit production test override", () => {
    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "test-key");
    vi.stubEnv("ENABLE_TEST_ONLY_GOOGLE_VISION_OCR", "true");
    vi.stubEnv("NODE_ENV", "production");

    expect(isGoogleVisionOcrExecutionAllowed()).toBe(false);

    vi.stubEnv("GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS", "true");

    expect(isGoogleVisionOcrExecutionAllowed()).toBe(true);
  });

  it("extracts text through the REST API without exposing the key in code", async () => {
    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "test-key");
    const fetchMock = vi.fn(async () =>
      Response.json({
        responses: [
          {
            fullTextAnnotation: {
              text: "חלב 7290004131074 7.35",
            },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await extractTextWithGoogleVision({
      bytes: Buffer.from("image"),
      mimeType: "image/jpeg",
    });

    expect(result).toEqual({
      provider: "google_vision",
      text: "חלב 7290004131074 7.35",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("https://vision.googleapis.com/v1/images:annotate?key="),
      expect.objectContaining({
        method: "POST",
      }),
    );
  });

  it("fails closed when the provider returns an OCR error", async () => {
    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          responses: [
            {
              error: {
                code: 7,
                message: "permission denied",
              },
            },
          ],
        }),
      ),
    );

    await expect(
      extractTextWithGoogleVision({
        bytes: Buffer.from("image"),
        mimeType: "image/jpeg",
      }),
    ).rejects.toBeInstanceOf(GoogleVisionOcrError);
  });
});
