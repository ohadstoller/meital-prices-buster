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
    const [, requestInit] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const requestBody = JSON.parse(String(requestInit.body)) as {
      requests?: Array<{ features?: Array<{ type?: string }> }>;
    };
    expect(requestBody.requests?.[0]?.features?.[0]?.type).toBe(
      "DOCUMENT_TEXT_DETECTION",
    );
  });

  it("preserves document OCR layout tokens and page-relative bounding boxes", async () => {
    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          responses: [
            {
              fullTextAnnotation: {
                text: "חלב 7290004131074 7.35",
                pages: [
                  {
                    width: 1000,
                    height: 2000,
                    blocks: [
                      {
                        confidence: 0.91,
                        boundingBox: {
                          vertices: [
                            { x: 100, y: 200 },
                            { x: 600, y: 200 },
                            { x: 600, y: 280 },
                            { x: 100, y: 280 },
                          ],
                        },
                        paragraphs: [
                          {
                            confidence: 0.9,
                            words: [
                              {
                                confidence: 0.95,
                                boundingBox: {
                                  vertices: [
                                    { x: 120, y: 210 },
                                    { x: 200, y: 210 },
                                    { x: 200, y: 260 },
                                    { x: 120, y: 260 },
                                  ],
                                },
                                symbols: [{ text: "ח" }, { text: "ל" }, { text: "ב" }],
                              },
                              {
                                boundingBox: {
                                  vertices: [
                                    { x: 240, y: 210 },
                                    { x: 500, y: 210 },
                                    { x: 500, y: 260 },
                                    { x: 240, y: 260 },
                                  ],
                                },
                                symbols: [
                                  { text: "7" },
                                  { text: "2" },
                                  { text: "9" },
                                  { text: "0" },
                                  { text: "0" },
                                  { text: "0" },
                                  { text: "4" },
                                  { text: "1" },
                                  { text: "3" },
                                  { text: "1" },
                                  { text: "0" },
                                  { text: "7" },
                                  { text: "4" },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        }),
      ),
    );

    const result = await extractTextWithGoogleVision({
      bytes: Buffer.from("image"),
      mimeType: "image/jpeg",
    });

    expect(result.layout).toEqual({
      pages: [{ pageIndex: 0, width: 1000, height: 2000 }],
      blocks: [
        expect.objectContaining({
          text: "חלב 7290004131074",
          confidence: 0.91,
          pageIndex: 0,
          blockIndex: 0,
          boundingBox: expect.objectContaining({
            pageRelative: {
              left: 0.1,
              top: 0.1,
              right: 0.6,
              bottom: 0.14,
            },
          }),
        }),
      ],
      tokens: [
        expect.objectContaining({
          text: "חלב",
          confidence: 0.95,
          pageIndex: 0,
          blockIndex: 0,
          paragraphIndex: 0,
          wordIndex: 0,
          boundingBox: expect.objectContaining({
            pageRelative: {
              left: 0.12,
              top: 0.105,
              right: 0.2,
              bottom: 0.13,
            },
          }),
        }),
        expect.objectContaining({
          text: "7290004131074",
          confidence: 0.9,
        }),
      ],
    });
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
