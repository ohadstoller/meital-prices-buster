export interface OcrImageInput {
  bytes: Buffer;
  mimeType: string;
}

export interface GoogleVisionTextResult {
  provider: "google_vision";
  text: string;
}

interface VisionAnnotateResponse {
  responses?: Array<{
    error?: {
      code?: number;
      message?: string;
    };
    fullTextAnnotation?: {
      text?: string;
    };
    textAnnotations?: Array<{
      description?: string;
    }>;
  }>;
}

const GOOGLE_VISION_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate";

export class GoogleVisionOcrError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export function isGoogleVisionConfigured() {
  return Boolean(getGoogleVisionApiKey());
}

export function isGoogleVisionOcrExecutionAllowed() {
  if (!isGoogleVisionConfigured()) return false;
  if (process.env.ENABLE_TEST_ONLY_GOOGLE_VISION_OCR !== "true") return false;

  return (
    process.env.NODE_ENV !== "production" ||
    process.env.GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS === "true"
  );
}

export async function extractTextWithGoogleVision(
  image: OcrImageInput,
): Promise<GoogleVisionTextResult> {
  const apiKey = getGoogleVisionApiKey();
  if (!apiKey) {
    throw new GoogleVisionOcrError("Google Vision API key is not configured.");
  }

  const response = await fetch(
    `${GOOGLE_VISION_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            image: {
              content: image.bytes.toString("base64"),
            },
            features: [{ type: "TEXT_DETECTION", maxResults: 1 }],
            imageContext: {
              languageHints: ["he", "en"],
            },
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    throw new GoogleVisionOcrError(`Google Vision request failed with HTTP ${response.status}.`);
  }

  const body = (await response.json()) as VisionAnnotateResponse;
  const first = body.responses?.[0];
  if (!first) {
    throw new GoogleVisionOcrError("Google Vision returned no response.");
  }
  if (first.error) {
    throw new GoogleVisionOcrError(
      `Google Vision returned OCR error ${first.error.code ?? "unknown"}.`,
    );
  }

  const text =
    first.fullTextAnnotation?.text?.trim() ??
    first.textAnnotations?.[0]?.description?.trim() ??
    "";

  return {
    provider: "google_vision",
    text,
  };
}

function getGoogleVisionApiKey() {
  return process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim() || null;
}
