import { readFile } from "node:fs/promises";
import path from "node:path";

import type { VlmReceiptRow } from "./validate-vlm-rows";

export interface VlmReceiptExtraction {
  provider: "openai_responses";
  model: string;
  receiptType: string | null;
  storeName: string | null;
  rows: VlmReceiptRow[];
  warnings: string[];
  usage?: unknown;
}

interface OpenAiVlmResponse {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
  usage?: unknown;
}

interface StructuredReceiptExtraction {
  receipt_type: string | null;
  store_name: string | null;
  rows: Array<{
    row_index: number;
    name_he: string;
    code: string | null;
    quantity: number | null;
    unit_price: number | null;
    line_total: number | null;
    confidence: number | null;
    raw_text: string | null;
    notes: string | null;
  }>;
  warnings: string[];
}

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

export async function extractReceiptRowsWithOpenAiVlm({
  apiKey,
  imagePath,
  model,
}: {
  apiKey: string;
  imagePath: string;
  model: string;
}): Promise<VlmReceiptExtraction> {
  const imageBytes = await readFile(imagePath);
  const mimeType = mimeTypeForImagePath(imagePath);
  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: buildPrompt(),
            },
            {
              type: "input_image",
              image_url: `data:${mimeType};base64,${imageBytes.toString("base64")}`,
            },
          ],
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "receipt_rows",
          strict: true,
          schema: receiptRowsSchema(),
        },
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `OpenAI VLM extraction failed with HTTP ${response.status}: ${sanitizeErrorBody(body)}`,
    );
  }

  const body = (await response.json()) as OpenAiVlmResponse;
  const text = extractResponseText(body);
  const parsed = JSON.parse(text) as StructuredReceiptExtraction;

  return {
    provider: "openai_responses",
    model,
    receiptType: parsed.receipt_type,
    storeName: parsed.store_name,
    rows: parsed.rows.map((row) => ({
      rowIndex: row.row_index,
      name: row.name_he,
      code: row.code,
      quantity: row.quantity,
      unitPrice: row.unit_price,
      lineTotal: row.line_total,
      confidence: row.confidence,
      rawText: row.raw_text,
      notes: row.notes,
    })),
    warnings: parsed.warnings,
    usage: body.usage,
  };
}

function buildPrompt(): string {
  return [
    "Extract product purchase rows from this Hebrew supermarket receipt image.",
    "Return only real purchased product rows. Ignore headers, addresses, customer details, payment rows, totals, subtotal rows, coupons/discount rows that do not name the purchased product, QR codes, page footers, and column labels.",
    "For each product row, preserve the Hebrew product name as printed, visible item code/barcode if present, quantity, unit price, and line total.",
    "If the receipt has separated columns, pair each product name/code row with its visual row's price/quantity columns.",
    "Use numbers as decimal values with dot separators. If a field is not visible, use null rather than guessing.",
    "Do not invent products that are not visible.",
  ].join("\n");
}

function extractResponseText(body: OpenAiVlmResponse): string {
  if (typeof body.output_text === "string" && body.output_text.trim()) {
    return body.output_text;
  }

  const text = body.output
    ?.flatMap((item) => item.content ?? [])
    .map((content) => content.text)
    .filter((value): value is string => typeof value === "string")
    .join("\n")
    .trim();

  if (!text) throw new Error("OpenAI response did not include text output.");
  return text;
}

function receiptRowsSchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["receipt_type", "store_name", "rows", "warnings"],
    properties: {
      receipt_type: {
        type: ["string", "null"],
      },
      store_name: {
        type: ["string", "null"],
      },
      rows: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "row_index",
            "name_he",
            "code",
            "quantity",
            "unit_price",
            "line_total",
            "confidence",
            "raw_text",
            "notes",
          ],
          properties: {
            row_index: {
              type: "integer",
              minimum: 1,
            },
            name_he: {
              type: "string",
            },
            code: {
              type: ["string", "null"],
            },
            quantity: {
              type: ["number", "null"],
            },
            unit_price: {
              type: ["number", "null"],
            },
            line_total: {
              type: ["number", "null"],
            },
            confidence: {
              type: ["number", "null"],
              minimum: 0,
              maximum: 1,
            },
            raw_text: {
              type: ["string", "null"],
            },
            notes: {
              type: ["string", "null"],
            },
          },
        },
      },
      warnings: {
        type: "array",
        items: {
          type: "string",
        },
      },
    },
  };
}

function mimeTypeForImagePath(imagePath: string): string {
  const ext = path.extname(imagePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function sanitizeErrorBody(value: string): string {
  return value.replace(/sk-[A-Za-z0-9_-]+/gu, "[redacted]").slice(0, 1_000);
}
