export interface OcrImageInput {
  bytes: Buffer;
  mimeType: string;
}

export interface GoogleVisionTextResult {
  provider: "google_vision";
  text: string;
  layout?: GoogleVisionOcrLayout;
}

export interface GoogleVisionOcrLayout {
  pages: GoogleVisionOcrPage[];
  blocks: GoogleVisionOcrBlock[];
  tokens: GoogleVisionOcrToken[];
}

export interface GoogleVisionOcrPage {
  pageIndex: number;
  width: number | null;
  height: number | null;
}

export interface GoogleVisionOcrBlock {
  text: string;
  confidence: number | null;
  pageIndex: number;
  blockIndex: number;
  boundingBox: OcrBoundingBox | null;
}

export interface GoogleVisionOcrToken {
  text: string;
  confidence: number | null;
  pageIndex: number;
  blockIndex: number;
  paragraphIndex: number;
  wordIndex: number;
  boundingBox: OcrBoundingBox | null;
}

export interface OcrBoundingBox {
  vertices: OcrVertex[];
  pageRelative: {
    left: number | null;
    top: number | null;
    right: number | null;
    bottom: number | null;
  };
}

export interface OcrVertex {
  x: number | null;
  y: number | null;
}

interface VisionAnnotateResponse {
  responses?: Array<{
    error?: {
      code?: number;
      message?: string;
    };
    fullTextAnnotation?: VisionFullTextAnnotation;
    textAnnotations?: Array<{
      description?: string;
    }>;
  }>;
}

interface VisionFullTextAnnotation {
  text?: string;
  pages?: VisionPage[];
}

interface VisionPage {
  width?: number;
  height?: number;
  blocks?: VisionBlock[];
}

interface VisionBlock {
  boundingBox?: VisionBoundingPoly;
  confidence?: number;
  paragraphs?: VisionParagraph[];
}

interface VisionParagraph {
  boundingBox?: VisionBoundingPoly;
  confidence?: number;
  words?: VisionWord[];
}

interface VisionWord {
  boundingBox?: VisionBoundingPoly;
  confidence?: number;
  symbols?: VisionSymbol[];
}

interface VisionSymbol {
  text?: string;
}

interface VisionBoundingPoly {
  vertices?: Array<{
    x?: number;
    y?: number;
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
            features: [{ type: "DOCUMENT_TEXT_DETECTION", maxResults: 1 }],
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
    layout: extractLayout(first.fullTextAnnotation),
  };
}

function getGoogleVisionApiKey() {
  return process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim() || null;
}

function extractLayout(
  fullTextAnnotation: VisionFullTextAnnotation | undefined,
): GoogleVisionOcrLayout | undefined {
  const pages = fullTextAnnotation?.pages ?? [];
  if (pages.length === 0) return undefined;

  const layoutPages: GoogleVisionOcrPage[] = [];
  const blocks: GoogleVisionOcrBlock[] = [];
  const tokens: GoogleVisionOcrToken[] = [];

  for (const [pageIndex, page] of pages.entries()) {
    const pageWidth = page.width ?? null;
    const pageHeight = page.height ?? null;
    layoutPages.push({ pageIndex, width: pageWidth, height: pageHeight });

    for (const [blockIndex, block] of (page.blocks ?? []).entries()) {
      const blockTokens: string[] = [];
      for (const [paragraphIndex, paragraph] of (
        block.paragraphs ?? []
      ).entries()) {
        for (const [wordIndex, word] of (paragraph.words ?? []).entries()) {
          const wordText = (word.symbols ?? [])
            .map((symbol) => symbol.text ?? "")
            .join("")
            .trim();
          if (!wordText) continue;
          blockTokens.push(wordText);
          tokens.push({
            text: wordText,
            confidence: word.confidence ?? paragraph.confidence ?? block.confidence ?? null,
            pageIndex,
            blockIndex,
            paragraphIndex,
            wordIndex,
            boundingBox: toOcrBoundingBox(word.boundingBox, pageWidth, pageHeight),
          });
        }
      }

      const blockText = blockTokens.join(" ").trim();
      if (!blockText) continue;
      blocks.push({
        text: blockText,
        confidence: block.confidence ?? null,
        pageIndex,
        blockIndex,
        boundingBox: toOcrBoundingBox(block.boundingBox, pageWidth, pageHeight),
      });
    }
  }

  if (layoutPages.length === 0 && blocks.length === 0 && tokens.length === 0) {
    return undefined;
  }

  return { pages: layoutPages, blocks, tokens };
}

function toOcrBoundingBox(
  boundingPoly: VisionBoundingPoly | undefined,
  pageWidth: number | null,
  pageHeight: number | null,
): OcrBoundingBox | null {
  const rawVertices = boundingPoly?.vertices ?? [];
  if (rawVertices.length === 0) return null;

  const vertices = rawVertices.map((vertex) => ({
    x: vertex.x ?? null,
    y: vertex.y ?? null,
  }));
  const xs = vertices.map((vertex) => vertex.x).filter((value): value is number => value !== null);
  const ys = vertices.map((vertex) => vertex.y).filter((value): value is number => value !== null);

  return {
    vertices,
    pageRelative: {
      left: normalizeCoordinate(xs.length > 0 ? Math.min(...xs) : null, pageWidth),
      top: normalizeCoordinate(ys.length > 0 ? Math.min(...ys) : null, pageHeight),
      right: normalizeCoordinate(xs.length > 0 ? Math.max(...xs) : null, pageWidth),
      bottom: normalizeCoordinate(ys.length > 0 ? Math.max(...ys) : null, pageHeight),
    },
  };
}

function normalizeCoordinate(value: number | null, dimension: number | null) {
  if (value === null || !dimension || dimension <= 0) return null;
  return value / dimension;
}
